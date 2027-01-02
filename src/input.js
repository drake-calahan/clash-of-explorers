// Contrôleur d'input : sélection (clic, rectangle, double-clic), ordres contextuels
// clic droit, placement de bâtiments avec fantôme valide/invalide, groupes de contrôle,
// raccourcis clavier. Traduit les gestes en commandes via core/commands.js.

import * as THREE from '../vendor/three.module.js';
import { execute, canAfford, hasCompletedBuilding } from './core/commands.js';
import { buildingTilesFree, nearWater, unitDef, buildingDef, defOf, dist } from './core/entity.js';
import { createGhostMesh, setGhostValid } from './render/meshFactory.js';

export class InputController {
  constructor(opts) {
    this.canvas = opts.canvas;
    this.camera = opts.camera;
    this.game = opts.game;
    this.entities = opts.entityRenderer;
    this.terrain = opts.terrain;
    this.hud = opts.hud;
    this.scene = opts.scene;
    this.actions = opts.actions; // { onSelectionChange, onPause, onMute, onCenter, onSpeedChange }
    this.help = opts.help || null;       // HelpOverlay (F1)
    this.buildMenu = opts.buildMenu || null; // BuildMenu (B)
    this.raycaster = new THREE.Raycaster();

    this.selection = new Set();
    this.groups = {};
    this.placementDefId = null;
    this.ghost = null;
    this.ghostValid = false;
    this.moveBaseMode = null;
    this.attackMoveMode = false;
    this.mouse = { x: 0, y: 0 };
    this.drag = null;
    this.lastClick = { time: 0, id: null };
    this.lastGroupKey = { key: null, time: 0 };
    this._listeners = [];
    // QoL : tracé de ligne de murs
    this.lineDrag = null;
    this.lineGhosts = [];
    // QoL : infobulle de survol + cyclage ouvriers inactifs
    this._lastHover = 0;
    this._idleIdx = -1;
    this._buildSelBox();
    this._buildHoverTip();
    this._bind();
  }

  // une modale (aide F1 / menu B) est-elle ouverte ?
  _modalOpen() {
    return (this.help && this.help.isOpen) || (this.buildMenu && this.buildMenu.isOpen);
  }

  _on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._listeners.push([target, type, fn, opts]);
  }

  detach() {
    for (const [t, type, fn, opts] of this._listeners) t.removeEventListener(type, fn, opts);
    this._listeners = [];
    if (this.selBox) this.selBox.remove();
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
    this._clearLineGhosts();
    this._hideHoverTip();
  }

  _buildSelBox() {
    this.selBox = document.createElement('div');
    this.selBox.style.cssText = 'position:absolute;border:1px solid #4aff6a;background:rgba(74,255,106,0.08);pointer-events:none;z-index:20;display:none;';
    document.getElementById('app').appendChild(this.selBox);
  }

  _buildHoverTip() {
    this.hoverTip = document.getElementById('hover-tip');
    if (!this.hoverTip) {
      this.hoverTip = document.createElement('div');
      this.hoverTip.id = 'hover-tip';
      this.hoverTip.className = 'hidden';
      document.getElementById('app').appendChild(this.hoverTip);
    }
  }

  _bind() {
    const c = this.canvas;
    this._on(c, 'mousedown', (e) => this._onMouseDown(e));
    this._on(window, 'mousemove', (e) => this._onMouseMove(e));
    this._on(window, 'mouseup', (e) => this._onMouseUp(e));
    this._on(c, 'contextmenu', (e) => e.preventDefault());
    this._on(c, 'mousedown', (e) => { if (e.button === 2) this._onRightClick(e); });
    this._on(window, 'keydown', (e) => this._onKeyDown(e));
  }

  _ndc(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: -((e.clientY - rect.top) / rect.height) * 2 + 1,
    };
  }

  _pickEntity(e) {
    const ndc = this._ndc(e);
    this.raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), this.camera.camera);
    // Three.js raycasting includes invisible descendants. Only pick live, visible models.
    const models=[];
    for(const rec of this.entities.meshes.values())if(rec.group.visible)models.push(rec.group);
    const hits = this.raycaster.intersectObjects(models, true);
    for (const h of hits) {
      let o = h.object;
      while (o) {
        if (o.userData && o.userData.entityId !== undefined) {
          const ent = this.game.entities.get(o.userData.entityId);
          if (ent && !ent.dead) return ent;
        }
        o = o.parent;
      }
    }
    return null;
  }

  _pickResource(e) {
    const ndc = this._ndc(e);
    this.raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), this.camera.camera);
    const meshes = this.terrain.resourceMeshes.filter(m => m.visible);
    const hits = this.raycaster.intersectObjects(meshes, false);
    for (const h of hits) {
      if (h.instanceId === undefined) continue;
      const nodeIds = h.object.userData.nodeIds;
      if (!nodeIds) continue;
      const node = this.game.resources.find(n => n.id === nodeIds[h.instanceId] && n.amount > 0);
      if (node && !this.terrain.nodeInstance.get(node.id)?.fogHidden) return node;
    }
    return null;
  }

  _groundPoint(e) {
    const ndc = this._ndc(e);
    return this.camera.screenToGround(ndc.x, ndc.y, (x, z) => this.terrain.altitudeAt(x, z));
  }

  // ---------- souris ----------
  _onMouseDown(e) {
    if (this._modalOpen()) return;
    if (e.button !== 0) return;
    if (this.placementDefId) {
      if (this._isWallMode()) { this._beginLineDrag(e); return; }
      this._tryPlace(e); return;
    }
    this.drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, moved: false };
  }

  _onMouseMove(e) {
    this.overField=e.target===this.canvas;
    this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    this.camera.setMouse(e.clientX, e.clientY);
    if (this.lineDrag) { this._updateLineDrag(e); return; }
    if (this.drag) {
      this.drag.x1 = e.clientX; this.drag.y1 = e.clientY;
      if (Math.abs(this.drag.x1 - this.drag.x0) + Math.abs(this.drag.y1 - this.drag.y0) > 6) this.drag.moved = true;
      if (this.drag.moved) {
        const x = Math.min(this.drag.x0, this.drag.x1), y = Math.min(this.drag.y0, this.drag.y1);
        const w = Math.abs(this.drag.x1 - this.drag.x0), h = Math.abs(this.drag.y1 - this.drag.y0);
        Object.assign(this.selBox.style, { display: 'block', left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      }
    }
    if (this.ghost) this._updateGhost(e);
    if(!this.overField)this._hideHoverTip();
  }

  _onMouseUp(e) {
    if (e.button !== 0) return;
    if (this.lineDrag) { this._endLineDrag(e); return; }
    if (this._modalOpen()) return;
    if (!this.drag) return;
    const drag = this.drag;
    this.drag = null;
    this.selBox.style.display = 'none';
    if (drag.moved) this._boxSelect(drag, e.shiftKey);
    else this._clickSelect(e);
  }

  _clickSelect(e) {
    const ent = this._pickEntity(e);
    const now = performance.now();
    if (ent && ent.owner === 1) {
      // double-clic : tout le même type à l'écran
      if (now - this.lastClick.time < 350 && this.lastClick.id === ent.defId && ent.type === 'unit') {
        this._selectAllOfTypeOnScreen(ent.defId, e.shiftKey);
      } else if (e.shiftKey) {
        if (this.selection.has(ent.id)) this.selection.delete(ent.id);
        else this.selection.add(ent.id);
        this._selectionChanged();
      } else {
        this.selection = new Set([ent.id]);
        this._selectionChanged();
      }
      this.lastClick = { time: now, id: ent.defId };
    } else if (ent) {
      // entité ennemie/neutre : sélection simple pour inspection
      this.selection = new Set([ent.id]);
      this._selectionChanged();
    } else if (!e.shiftKey) {
      this.selection.clear();
      this._selectionChanged();
    }
  }

  _selectAllOfTypeOnScreen(defId, additive) {
    const ids = additive ? new Set(this.selection) : new Set();
    for (const u of this.game.entities.values()) {
      if (u.type !== 'unit' || u.owner !== 1 || u.dead || u.defId !== defId) continue;
      const alt = this.terrain.altitudeAt(u.x, u.z);
      const p = this.entities.projectToScreen(u.x, alt + 1, u.z);
      if (p.visible && p.x >= 0 && p.x <= window.innerWidth && p.y >= 0 && p.y <= window.innerHeight) {
        ids.add(u.id);
      }
    }
    this.selection = ids;
    this._selectionChanged();
  }

  _boxSelect(drag, additive) {
    const x0 = Math.min(drag.x0, drag.x1), x1 = Math.max(drag.x0, drag.x1);
    const y0 = Math.min(drag.y0, drag.y1), y1 = Math.max(drag.y0, drag.y1);
    const ids = additive ? new Set(this.selection) : new Set();
    for (const u of this.game.entities.values()) {
      if (u.type !== 'unit' || u.owner !== 1 || u.dead) continue;
      const alt = this.terrain.altitudeAt(u.x, u.z);
      const p = this.entities.projectToScreen(u.x, alt + 0.8, u.z);
      if (p.visible && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) ids.add(u.id);
    }
    this.selection = ids;
    this._selectionChanged();
  }

  _selectionChanged() {
    // nettoie les ids morts
    for (const id of [...this.selection]) {
      const e = this.game.entities.get(id);
      if (!e || e.dead) this.selection.delete(id);
    }
    this.actions.onSelectionChange([...this.selection]);
  }

  // ---------- clic droit : ordres contextuels ----------
  _onRightClick(e) {
    e.preventDefault();
    if (this._modalOpen()) return;
    if (this.placementDefId) { this.cancelPlacement(); return; }
    const pt = this._groundPoint(e);
    if (this.moveBaseMode) {
      const res = execute(this.game, { type: 'moveBuilding', buildingId: this.moveBaseMode, x: pt.x, z: pt.z }, 1);
      if (!res.ok) this.hud.message(res.error, 'error');
      this.moveBaseMode = null;
      this.canvas.style.cursor = 'default';
      return;
    }
    const g = this.game;
    const sel = [...this.selection].map(id => g.entities.get(id)).filter(en => en && !en.dead && en.owner === 1);
    const units = sel.filter(en => en.type === 'unit');
    const buildings = sel.filter(en => en.type === 'building');

    // --- bâtiment de production sélectionné (pas d'unité) : point de ralliement ---
    if (units.length === 0 && buildings.length > 0) {
      const producers = buildings.filter(b => (buildingDef(g, b).trains || []).length > 0);
      if (producers.length > 0) {
        const node = this._pickResource(e);
        const target = node ? { x: node.x, z: node.z } : pt;
        let okCount = 0;
        for (const b of producers) {
          const res = execute(g, { type: 'setRally', buildingId: b.id, x: target.x, z: target.z }, 1);
          if (res.ok) okCount++;
        }
        if (okCount > 0) {
          this.hud.message(node
            ? `Point de ralliement sur la ressource — les nouvelles unités iront récolter (${{ wood: 'bois', food: 'nourriture', ironOre: 'minerai de fer', goldOre: "minerai d'or" }[node.resType] || node.resType})`
            : 'Point de ralliement défini', '', 2.5);
        }
        return;
      }
    }

    if (units.length === 0) return;
    const unitIds = units.map(u => u.id);
    const queue = !!e.shiftKey;

    // cible entité ?
    const target = this._pickEntity(e);
    if (target && target.owner !== 1 && target.owner !== 0) {
      const res = execute(g, { type: 'attack', unitIds, targetId: target.id, queue }, 1);
      if (!res.ok) this.hud.message(res.error, 'error');
      else if (queue) this.hud.message('Attaque ajoutée à la file d\'ordres', '', 1.2);
      this.attackMoveMode = false;
      this.canvas.style.cursor = 'default';
      return;
    }
    // bâtiment ami : assister un chantier ou réparer
    if (target && target.owner === 1 && target.type === 'building') {
      const workers = units.filter(u => (unitDef(g, u).tags || []).includes('worker'));
      const repairers = units.filter(u => unitDef(g, u).repair || (unitDef(g, u).tags || []).includes('worker'));
      if (target.built < 1 && workers.length > 0) {
        const res = execute(g, { type: 'assist', unitIds: workers.map(w => w.id), buildingId: target.id }, 1);
        if (!res.ok) this.hud.message(res.error, 'error');
        else this.hud.message('Assistance au chantier', '', 1.5);
        return;
      }
      if (target.built >= 1 && target.hp < target.maxHp && repairers.length > 0) {
        const res = execute(g, { type: 'repair', unitIds: repairers.map(w => w.id), targetId: target.id }, 1);
        if (!res.ok) this.hud.message(res.error, 'error');
        else this.hud.message('Réparation en cours', '', 1.5);
        return;
      }
      // bâtiment ami sain : on tombe through -> déplacement à proximité
    }
    // nœud de ressource ?
    const node = this._pickResource(e);
    const workers = units.filter(u => unitDef(g, u).gather);
    if (node && workers.length > 0) {
      const res = execute(g, { type: 'gather', unitIds: workers.map(w => w.id), nodeId: node.id }, 1);
      if (!res.ok) this.hud.message(res.error, 'error');
      this.attackMoveMode = false;
      return;
    }
    // sol : déplacement ou attaque-déplacement (Maj = file d'ordres)
    const type = this.attackMoveMode ? 'attackMove' : 'move';
    const res = this.march(unitIds,type,pt.x,pt.z,queue);
    if (!res.ok) this.hud.message(res.error, 'error');
    else if (queue) this.hud.message('Ordre ajouté à la file', '', 1.2);
    this.attackMoveMode = false;
    this.canvas.style.cursor = 'default';
  }

  // ordre de déplacement depuis la minimap (clic droit)
  march(unitIds,type,x,z,queue) {
    if(!this.formation || queue || unitIds.length<2)
      return execute(this.game,{type,unitIds,x,z,queue},1);
    const origin=unitIds.reduce((v,id)=>{
      const u=this.game.entities.get(id);v.x+=u.x/unitIds.length;v.z+=u.z/unitIds.length;return v;
    },{x:0,z:0});
    return execute(this.game,{type:'formation',formationId:this.formation,unitIds,x,z,
      attackMove:type==='attackMove',facing:Math.atan2(x-origin.x,z-origin.z)},1);
  }

  orderMoveAt(x, z, queue) {
    if (this._modalOpen()) return;
    const g = this.game;
    const units = [...this.selection].map(id => g.entities.get(id))
      .filter(en => en && !en.dead && en.owner === 1 && en.type === 'unit');
    if (units.length === 0) return;
    const type = this.attackMoveMode ? 'attackMove' : 'move';
    const res = this.march(units.map(u=>u.id),type,x,z,!!queue);
    if (!res.ok) this.hud.message(res.error, 'error');
    this.attackMoveMode = false;
    this.canvas.style.cursor = 'default';
  }

  // ---------- placement de bâtiments ----------
  startPlacement(defId) {
    this.cancelPlacement();
    const faction = this.game.factions[this.game.players[1].factionId];
    const def = faction.buildings.find(b => b.id === defId);
    if (!def) return;
    this.placementDefId = defId;
    this.ghost = createGhostMesh(this.game, def, this.game.players[1].factionId);
    this.scene.add(this.ghost);
    if ((def.tags || []).includes('wall')) {
      this.hud.setPlacementHint(def.name, { count: 0, cost: '—' });
      this.hud.message('Mode mur : glissez pour tracer une ligne, clic simple pour un segment', '', 3);
    } else {
      this.hud.setPlacementHint(def.name);
    }
    this.canvas.style.cursor = 'cell';
  }

  _isWallMode() {
    if (!this.placementDefId) return false;
    const faction = this.game.factions[this.game.players[1].factionId];
    const def = faction.buildings.find(b => b.id === this.placementDefId);
    return !!def && (def.tags || []).includes('wall');
  }

  _placementDef() {
    const faction = this.game.factions[this.game.players[1].factionId];
    return faction.buildings.find(b => b.id === this.placementDefId);
  }

  cancelPlacement() {
    this._clearLineDrag();
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
    this.placementDefId = null;
    this.hud.setPlacementHint(null);
    this.canvas.style.cursor = 'default';
  }

  // ---------- QoL : ligne de murs par glisser ----------
  _tileCenter(pt) {
    const ts = this.game.map.tileSize;
    return { x: (Math.floor(pt.x / ts) + 0.5) * ts, z: (Math.floor(pt.z / ts) + 0.5) * ts };
  }

  // points (centres de tuiles) entre deux tuiles, algorithme de Bresenham
  _linePoints(a, b) {
    const ts = this.game.map.tileSize;
    let x0 = Math.floor(a.x / ts), z0 = Math.floor(a.z / ts);
    const x1 = Math.floor(b.x / ts), z1 = Math.floor(b.z / ts);
    const pts = [];
    const dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0);
    const sx = x0 < x1 ? 1 : -1, sz = z0 < z1 ? 1 : -1;
    let err = dx - dz;
    for (let guard = 0; guard < 120; guard++) {
      pts.push({ x: (x0 + 0.5) * ts, z: (z0 + 0.5) * ts });
      if (x0 === x1 && z0 === z1) break;
      const e2 = 2 * err;
      if (e2 > -dz) { err -= dz; x0 += sx; }
      if (e2 < dx) { err += dx; z0 += sz; }
    }
    return pts.slice(0, 60);
  }

  _beginLineDrag(e) {
    const pt = this._groundPoint(e);
    if (!pt) return;
    const start = this._tileCenter(pt);
    this.lineDrag = { start, current: start, points: [start] };
    if (this.ghost) this.ghost.visible = false;
    this._updateLineDrag(e);
  }

  _updateLineDrag(e) {
    const pt = this._groundPoint(e);
    if (!pt || !this.lineDrag) return;
    const cur = this._tileCenter(pt);
    this.lineDrag.current = cur;
    this.lineDrag.points = this._linePoints(this.lineDrag.start, cur);
    this._refreshLineGhosts();
  }

  _refreshLineGhosts() {
    const g = this.game;
    const def = this._placementDef();
    if (!def || !this.lineDrag) return;
    const pts = this.lineDrag.points;
    const p = g.players[1];
    // pool de fantômes réutilisable
    while (this.lineGhosts.length < pts.length) {
      const gh = createGhostMesh(g, def, p.factionId);
      this.scene.add(gh);
      this.lineGhosts.push(gh);
    }
    let validCount = 0;
    for (let i = 0; i < this.lineGhosts.length; i++) {
      const gh = this.lineGhosts[i];
      if (i >= pts.length) { gh.visible = false; continue; }
      gh.visible = true;
      const pt = pts[i];
      gh.position.set(pt.x, this.terrain.altitudeAt(pt.x, pt.z), pt.z);
      const ok = buildingTilesFree(g, def, pt.x, pt.z)
        && (!def.nearWater || nearWater(g, pt.x, pt.z, 8));
      if (ok) validCount++;
      setGhostValid(gh, ok);
    }
    // coût total + affordability
    const total = {};
    for (const r of ['food', 'wood', 'iron', 'gold']) total[r] = (def.cost[r] || 0) * validCount;
    const afford = canAfford(p, total);
    const costParts = [];
    for (const r of ['food', 'wood', 'iron', 'gold']) {
      if (total[r]) costParts.push(`${total[r]} ${{ food: '🌾', wood: '🪵', iron: '⚙', gold: '🪙' }[r]}`);
    }
    const costTxt = (costParts.join(' ') || 'gratuit') + (afford ? '' : ' (insuffisant)');
    this.hud.setPlacementHint(def.name, { count: validCount, cost: costTxt });
    this._lineValidCount = validCount;
  }

  _endLineDrag(e) {
    const drag = this.lineDrag;
    this.lineDrag = null;
    const pts = drag ? drag.points : [];
    this._clearLineGhosts();
    if (!pts.length) { this.hud.setPlacementHint(this._placementDef()?.name, { count: 0, cost: '—' }); return; }
    const g = this.game;
    const workers = [...this.selection]
      .map(id => g.entities.get(id))
      .filter(en => en && !en.dead && en.type === 'unit' && en.owner === 1 && (unitDef(g, en).tags || []).includes('worker'));
    if (workers.length === 0) {
      this.hud.message('Sélectionnez d\'abord un ouvrier', 'error');
      return;
    }
    const res = execute(g, {
      type: 'buildLine', unitIds: workers.map(w => w.id),
      defId: this.placementDefId, points: pts,
    }, 1);
    if (!res.ok) {
      this.hud.message(res.error, 'error');
      return;
    }
    this.hud.message(`Ligne de ${res.count} mur${res.count > 1 ? 's' : ''} commandée`, 'good', 2);
    if (!e.shiftKey) this.cancelPlacement();
    else this.hud.setPlacementHint(this._placementDef()?.name, { count: 0, cost: '—' });
  }

  _clearLineGhosts() {
    for (const gh of this.lineGhosts) this.scene.remove(gh);
    this.lineGhosts = [];
  }

  _clearLineDrag() {
    this.lineDrag = null;
    this._clearLineGhosts();
    if (this.ghost) this.ghost.visible = true;
  }

  _updateGhost(e) {
    const pt = this._groundPoint(e);
    const ts = this.game.map.tileSize;
    const faction = this.game.factions[this.game.players[1].factionId];
    const def = faction.buildings.find(b => b.id === this.placementDefId);
    if (!def) return;
    // snap sur la grille de tuiles
    const wM = def.footprint.w * ts, hM = def.footprint.h * ts;
    const x = Math.round((pt.x - wM / 2) / ts) * ts + wM / 2;
    const z = Math.round((pt.z - hM / 2) / ts) * ts + hM / 2;
    this.ghost.position.set(x, this.terrain.altitudeAt(x, z), z);
    const p = this.game.players[1];
    const missing = (def.requires || []).filter(r => !hasCompletedBuilding(this.game, 1, r));
    this.ghostValid = buildingTilesFree(this.game, def, x, z)
      && (!def.nearWater || nearWater(this.game, x, z, 8))
      && canAfford(p, def.cost)
      && missing.length === 0;
    setGhostValid(this.ghost, this.ghostValid);
    this._ghostPos = { x, z };
  }

  _tryPlace(e) {
    if (!this._ghostPos || !this.ghostValid) {
      this.hud.message('Emplacement invalide', 'error');
      return;
    }
    const workers = [...this.selection]
      .map(id => this.game.entities.get(id))
      .filter(en => en && !en.dead && en.type === 'unit' && en.owner === 1 && (unitDef(this.game, en).tags || []).includes('worker'));
    if (workers.length === 0) {
      this.hud.message('Sélectionnez d\'abord un ouvrier', 'error');
      return;
    }
    const res = execute(this.game, {
      type: 'build', unitIds: workers.map(w => w.id),
      defId: this.placementDefId, x: this._ghostPos.x, z: this._ghostPos.z,
    }, 1);
    if (!res.ok) {
      this.hud.message(res.error, 'error');
      return;
    }
    if (!e.shiftKey) this.cancelPlacement();
  }

  startMoveBase(buildingId) {
    this.moveBaseMode = buildingId;
    this.canvas.style.cursor = 'crosshair';
    this.hud.message('Clic droit sur le sol pour déplacer la base empaquetée', '', 3);
  }

  // ---------- clavier ----------
  _onKeyDown(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    const g = this.game;

    // modales : le menu B consomme tout ; l'aide ne laisse que F1/Échap
    if (this.buildMenu && this.buildMenu.isOpen) {
      if (this.buildMenu.handleKey(e)) { e.preventDefault(); return; }
    }
    if (this.help && this.help.isOpen) {
      if (e.code === 'F1' || e.code === 'Escape') { e.preventDefault(); this.help.close(); }
      return;
    }
    if (e.code === 'F1') { e.preventDefault(); if (this.help) this.help.toggle(); return; }

    const sel = [...this.selection].map(id => g.entities.get(id)).filter(en => en && !en.dead && en.owner === 1);
    const unitIds = sel.filter(en => en.type === 'unit').map(en => en.id);

    switch (e.code) {
      case 'KeyA':
        if (unitIds.length) { this.attackMoveMode = true; this.canvas.style.cursor = 'crosshair'; }
        break;
      case 'KeyS':
        if (unitIds.length) execute(g, { type: 'stop', unitIds }, 1);
        break;
      case 'KeyH':
        if (unitIds.length) execute(g, { type: 'hold', unitIds }, 1);
        break;
      case 'KeyB': {
        const hasWorker = sel.some(en => en.type === 'unit' && (unitDef(g, en).tags || []).includes('worker'));
        if (hasWorker) { if (this.buildMenu) this.buildMenu.open(); }
        else this.hud.message('Sélectionnez d\'abord un ouvrier (F4 = tous les ouvriers).', '', 2.5);
        break;
      }
      case 'Period': // '.' : ouvrier inactif suivant
        e.preventDefault();
        this.selectNextIdleWorker();
        break;
      case 'F2': // toute l'armée
        e.preventDefault();
        this._selectAll(u => !(unitDef(g, u).tags || []).includes('worker'));
        break;
      case 'F4': // tous les ouvriers
        e.preventDefault();
        this._selectAll(u => (unitDef(g, u).tags || []).includes('worker'));
        break;
      case 'Minus':
      case 'NumpadSubtract':
        e.preventDefault();
        if (this.actions.onSpeedChange) this.actions.onSpeedChange(-1);
        break;
      case 'Equal':
      case 'NumpadAdd':
        e.preventDefault();
        if (this.actions.onSpeedChange) this.actions.onSpeedChange(1);
        break;
      case 'Space': {
        e.preventDefault();
        const anchor = [...g.entities.values()].find(en => en.type === 'building' && en.owner === 1 && buildingDef(g, en).isAnchor);
        if (anchor) this.actions.onCenter(anchor.x, anchor.z);
        break;
      }
      case 'KeyP': this.actions.onPause(); break;
      case 'KeyM': this.actions.onMute(); break;
      case 'Escape':
        if (this.lineDrag) this._clearLineDrag();
        else if (this.placementDefId) this.cancelPlacement();
        else if (this.moveBaseMode) { this.moveBaseMode = null; this.canvas.style.cursor = 'default'; }
        else if (this.attackMoveMode) { this.attackMoveMode = false; this.canvas.style.cursor = 'default'; }
        else { this.selection.clear(); this._selectionChanged(); }
        break;
      default: {
        // groupes de contrôle : Ctrl+1..9 assigne, 1..9 rappelle
        const m = e.code.match(/^Digit([1-9])$/);
        if (m) {
          const n = m[1];
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            this.groups[n] = [...this.selection];
            this.hud.message(`Groupe ${n} assigné (${this.groups[n].length})`, '', 1.5);
          } else if (this.groups[n] && this.groups[n].length) {
            const now = performance.now();
            this.selection = new Set(this.groups[n].filter(id => {
              const en = g.entities.get(id);
              return en && !en.dead;
            }));
            this._selectionChanged();
            if (this.lastGroupKey.key === n && now - this.lastGroupKey.time < 350) {
              // double-tap : centrer la caméra sur le groupe
              const ents = [...this.selection].map(id => g.entities.get(id)).filter(Boolean);
              if (ents.length) {
                const cx = ents.reduce((s, en) => s + en.x, 0) / ents.length;
                const cz = ents.reduce((s, en) => s + en.z, 0) / ents.length;
                this.actions.onCenter(cx, cz);
              }
            }
            this.lastGroupKey = { key: n, time: now };
          }
        }
      }
    }
  }

  // ---------- QoL : sélections rapides ----------
  _selectAll(pred) {
    const g = this.game;
    const ids = new Set();
    for (const u of g.entities.values()) {
      if (u.type !== 'unit' || u.owner !== 1 || u.dead) continue;
      if (pred(u)) ids.add(u.id);
    }
    this.selection = ids;
    this._selectionChanged();
    if (ids.size === 0) this.hud.message('Aucune unité correspondante', '', 1.5);
  }

  // ouvrier inactif suivant (touche . ou bouton topbar) + centrage caméra
  selectNextIdleWorker() {
    const g = this.game;
    const idle = [...g.entities.values()]
      .filter(e => e.type === 'unit' && e.owner === 1 && !e.dead
        && (unitDef(g, e).tags || []).includes('worker') && !e.order && e.routing <= 0)
      .sort((a, b) => a.id - b.id);
    if (idle.length === 0) {
      this.hud.message('Aucun ouvrier inactif', '', 1.5);
      return;
    }
    // repart de l'ouvrier actuellement sélectionné s'il est dans la liste
    let idx = 0;
    if (this.selection.size === 1) {
      const cur = [...this.selection][0];
      const i = idle.findIndex(u => u.id === cur);
      if (i >= 0) idx = (i + 1) % idle.length;
    }
    const u = idle[idx];
    this.selection = new Set([u.id]);
    this._selectionChanged();
    this.actions.onCenter(u.x, u.z);
  }

  // ---------- QoL : infobulle de survol ----------
  refreshInspection(){
    let changed=false;
    for(const id of this.selection){
      const e=this.game.entities.get(id);
      if(!e||e.dead||(e.owner!==1&&!this.entities.meshes.get(id)?.group.visible)){
        this.selection.delete(id);changed=true;
      }
    }
    if(changed)this._selectionChanged();
    if(this.overField && !this.entities.focus && document.hasFocus()){
      this._updateHoverTip({clientX:this.mouse.x,clientY:this.mouse.y});
    }else this._hideHoverTip();
  }
  _updateHoverTip(e) {
    const now = performance.now();
    if (now - this._lastHover < 120) return;
    this._lastHover = now;
    if (this.drag || this.placementDefId || this._modalOpen()) { this._hideHoverTip(); return; }
    const g = this.game;
    const ent = this._pickEntity(e);
    let html = null;
    if (ent) {
      const def = ent.type === 'unit' ? unitDef(g, ent) : buildingDef(g, ent);
      if (def) {
        const owner = ent.owner === 1 ? 'Vous' : (ent.owner === 2 ? 'Ennemi' : 'Neutre');
        const hp = `${Math.ceil(ent.hp)}/${ent.maxHp}`;
        if (ent.type === 'unit') {
          const stateLabels = { idle: 'en attente', moving: 'en déplacement', attacking: 'au combat', gathering: 'récolte', returning: 'retour au dépôt', building: 'construction', holding: 'position tenue', repairing: 'réparation' };
          html = `<div class="ht-name">${def.name}</div><div class="ht-sub">${owner} · PV ${hp} · ${stateLabels[ent.state] || ent.state}${ent.routing > 0 ? ' · <span class="ht-warn">DÉROUTE</span>' : ''}</div>`;
        } else {
          html = `<div class="ht-name">${def.name}</div><div class="ht-sub">${owner} · PV ${hp}${ent.built < 1 ? ` · chantier ${Math.floor(ent.built * 100)}%` : ''}${ent.hp < ent.maxHp ? ' · <span class="ht-warn">endommagé (clic droit = réparer)</span>' : ''}</div>`;
        }
      }
    } else {
      const node = this._pickResource(e);
      if (node) {
        const labels = { wood: 'Bois', food: 'Nourriture', ironOre: 'Minerai de fer', goldOre: "Minerai d'or", iron: 'Fer', gold: 'Or' };
        const kindLabels = { tree: 'Arbre', iron: 'Filon de fer', gold: 'Filon d\'or', berry: 'Baies', deer: 'Gibier', fish: 'Poissons', wheat: 'Blé', goat: 'Troupeau', rice: 'Rizière sauvage' };
        html = `<div class="ht-name">${kindLabels[node.kind] || node.kind}</div><div class="ht-sub">${labels[node.resType] || node.resType} · reste ${Math.ceil(node.amount)}${node.infinite ? ' (inépuisable)' : ''}</div>`;
      }
    }
    if (!html) { this._hideHoverTip(); return; }
    this.hoverTip.innerHTML = html;
    this.hoverTip.classList.remove('hidden');
    const w = this.hoverTip.offsetWidth, h = this.hoverTip.offsetHeight;
    let x = e.clientX + 16, y = e.clientY + 16;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 12;
    if (y + h > window.innerHeight - 8) y = e.clientY - h - 12;
    this.hoverTip.style.left = Math.max(8,x) + 'px';
    this.hoverTip.style.top = Math.max(8,y) + 'px';
  }

  _hideHoverTip() {
    if (this.hoverTip) this.hoverTip.classList.add('hidden');
  }
}
