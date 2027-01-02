// Synchronisation état de simulation -> meshes Three.js.
// Interpolation entre ticks (rendu 60 fps / sim 10 Hz), animations procédurales,
// barres de vie/moral, anneaux de sélection, visibilité fog/furtivité, cadavres.

import * as THREE from '../../vendor/three.module.js';
import { createUnitMesh, createBuildingMesh, teamColor, mat } from './meshFactory.js';
import { altAt } from '../core/mapgen.js';
import { unitDef, buildingDef } from '../core/entity.js';
import { groundHeight } from './ground.js';

const PROJECTILE_STYLE = {
  arrow: { geo: new THREE.BoxGeometry(0.04, 0.04, 0.55), color: 0xd8c8a0 },
  bolt: { geo: new THREE.BoxGeometry(0.05, 0.05, 0.35), color: 0x8a7a5a },
  stone: { geo: new THREE.DodecahedronGeometry(0.22, 0), color: 0x8a8a90 },
  fire: { geo: new THREE.SphereGeometry(0.18, 6, 6), color: 0xff7a2a, emissive: 0xff5a1a },
  magic: { geo: new THREE.SphereGeometry(0.16, 6, 6), color: 0x9ad8ff, emissive: 0x4a9ad8 },
  axe: { geo: new THREE.BoxGeometry(0.16, 0.2, 0.05), color: 0x9aa0a8 },
  spear: { geo: new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4), color: 0xa08a5a },
};

export class EntityRenderer {
  constructor(game, scene, camera, terrain) {
    this.game = game;
    this.scene = scene;
    this.camera = camera;
    this.terrain = terrain;
    this.meshes = new Map(); // entityId -> record
    this.projectiles = new Map();
    this.corpses = [];
    this.selection = new Set();
    this.time = 0;
    this.prevPos = new Map();
    this.group = new THREE.Group();
    scene.add(this.group);

    // géométries partagées pour barres/anneaux
    this.barBgGeo = new THREE.PlaneGeometry(1, 0.14);
    this.barFillGeo = new THREE.PlaneGeometry(1, 0.1);
    this.ringGeo = new THREE.RingGeometry(0.42, 0.55, 20);
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  // Appelé AVANT chaque tick de sim : mémorise les positions pour l'interpolation
  snapshotPositions() {
    for (const e of this.game.entities.values()) {
      if (e.type === 'projectile') continue;
      this.prevPos.set(e.id, { x: e.x, z: e.z });
    }
  }

  _makeBar(width, color, y) {
    const g = new THREE.Group();
    const bg = new THREE.Mesh(this.barBgGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65, depthWrite: false }));
    bg.scale.x = width + 0.08;
    const fill = new THREE.Mesh(this.barFillGeo, new THREE.MeshBasicMaterial({ color, transparent:true, depthWrite: false }));
    fill.scale.x = width;
    fill.position.z = 0.001;
    fill.renderOrder = 1;
    g.add(bg, fill);
    g.position.y = y;
    g.renderOrder = 20;
    return { group: g, fill, width };
  }

  _addEntity(e) {
    const game = this.game;
    if (e.type === 'unit') {
      const def = unitDef(game, e);
      const mesh = createUnitMesh(game, e, def);
      // clone les matériaux : l'opacité/teinte par entité ne doit pas affecter
      // les autres entités partageant le cache de matériaux. onBeforeCompile
      // est préservé explicitement (three ne le copie pas) — indispensable
      // pour les matériaux « forge » du stack Codex (shader projeté).
      mesh.traverse(o => {
        if (o.isMesh && o.material) {
          const m = o.material.clone();
          m.onBeforeCompile = o.material.onBeforeCompile;
          o.material = m;
        }
      });
      const alt = altAt(game.map, e.x, e.z);
      mesh.position.set(e.x, alt, e.z);
      // KI-22 : ordre 'YXZ' pour que la bascule de chute (rotation.x) soit
      // relative au facing (rotation.y) — l'unité tombe vers SON arrière.
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y=e.facing||0;
      this.group.add(mesh);

      // barre de vie + moral
      // Hauteur des barres dérivée de la bounding box RÉELLE du modèle
      // (les unités Codex ont des gabarits très variables — pierrier bas et
      // large, éléphant haut — : def.radius ne suffit plus). Repli sur
      // l'ancienne formule si la box est vide.
      const bbox = mesh.userData.parts?.geometry ? new THREE.Box3().setFromBufferAttribute(mesh.userData.parts.geometry.attributes.position) : new THREE.Box3().setFromObject(mesh);
      const modelH = (bbox.isEmpty() ? 0 : bbox.max.y - bbox.min.y);
      const barY = modelH > 0.3 ? bbox.max.y + 0.35 : 2.1 * Math.max(0.8, (def.radius || 0.45) / 0.45);
      const hpBar = this._makeBar(0.9, 0x5abf3a, barY);
      const moraleBar = this._makeBar(0.9, 0x5a8ac0, barY - 0.15);
      moraleBar.fill.material.color.setHex(0x5a8ac0);
      mesh.add(hpBar.group, moraleBar.group);

      // anneau de sélection — couleur du champ de faction (direction artistique)
      const ringCol = e.owner===1 ? 0xffdc83 : 0xff755a;
      const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
      const rScale = Math.max(0.8, (def.radius || 0.45) / 0.45);
      ring.scale.setScalar(rScale);
      ring.position.y = 0.15;
      ring.material.toneMapped=false;
      ring.visible = false;
      ring.renderOrder = 6;
      mesh.add(ring);

      this.meshes.set(e.id, {
        kind: 'unit', group: mesh, def, hpBar, moraleBar, ring,
        swingTimer: 0, walkPhase: Math.random() * Math.PI * 2, dead: false,
        baseScale: mesh.scale.x, owner: e.owner, factionId: e.factionId,
        corpseSpawned: false,
      });
    } else if (e.type === 'building') {
      const def = buildingDef(game, e);
      const mesh = createBuildingMesh(game, e, def);
      mesh.traverse(o => { if (o.isMesh && o.material) o.material = o.material.clone(); });
      const alt = altAt(game.map, e.x, e.z);
      mesh.position.set(e.x, alt, e.z);
      this.group.add(mesh);

      const barW = Math.min(3.2, Math.max(e.wM, e.hM) * 0.5);
      const hpBar = this._makeBar(barW, 0x5abf3a, this._buildingBarHeight(def, e));
      mesh.add(hpBar.group);

      // barre de file de production
      const queueBar = this._makeBar(barW, 0xc9a227, this._buildingBarHeight(def, e) - 0.22);
      queueBar.group.visible = false;
      mesh.add(queueBar.group);

      // anneau de sélection (rectangle) — couleur du champ de faction
      const ringColB = teamColor(game, e.owner, e.factionId).getHex();
      const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: ringColB, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
      ring.scale.set(e.wM / 1.1, 1, e.hM / 1.1);
      ring.position.y = 0.06;
      ring.visible = false;
      ring.renderOrder = 6;
      mesh.add(ring);

      this.meshes.set(e.id, {
        kind: 'building', group: mesh, def, hpBar, queueBar, ring, heading:0,
        dead: false, baseScaleY: 1, owner: e.owner, factionId: e.factionId,
        corpseSpawned: false,
      });
    } else if (e.type === 'projectile') {
      const style = PROJECTILE_STYLE[e.kind] || PROJECTILE_STYLE.arrow;
      const material = new THREE.MeshStandardMaterial({
        color: style.color, emissive: style.emissive || 0x000000,
        emissiveIntensity: style.emissive ? 2 : 0, roughness: 0.6,
      });
      const mesh = new THREE.Mesh(style.geo, material);
      mesh.castShadow = false;
      this.group.add(mesh);
      this.projectiles.set(e.id, { mesh, prev: { x: e.x, z: e.z } });
    }
  }

  _buildingBarHeight(def, e) {
    if (def.isAnchor) return 8.5;
    if (def.attack) return 6.5;
    return Math.max(2.6, Math.min(5, Math.max(e.wM, e.hM) * 0.45 + 1.6));
  }

  _removeEntity(id, spawnCorpse) {
    const rec = this.meshes.get(id);
    if (rec) {
      if (spawnCorpse) this._spawnCorpse(rec);
      if(!rec.fallenModel)this.group.remove(rec.group);
      rec.group.traverse(o => {
        if (o.isMesh && o.geometry && !o.geometry.userData?.shared) {
          // géométries partagées (barres/anneaux) : ne pas disposer
        }
      });
      this.meshes.delete(id);
    }
    const p = this.projectiles.get(id);
    if (p) {
      this.group.remove(p.mesh);
      this.projectiles.delete(id);
    }
    this.prevPos.delete(id);
  }

  _spawnCorpse(rec) {
    const {x,z}=rec.group.position;
    if (!rec.group.visible || !inSight(this.game,x,z)) return;
    const g = new THREE.Group();
    const col = rec.kind === 'unit' ? 0x3a2f28 : 0x4a4a50;
    if (rec.kind === 'unit') {
      if (!rec.group.visible) return;
      rec.fallenModel=true;
      rec.ring.visible=rec.hpBar.group.visible=rec.moraleBar.group.visible=false;
      const model=rec.group, joints=model.userData.parts;
      const alt=altAt(this.game.map,model.position.x,model.position.z);
      this.corpses.push({group:model,life:5,maxLife:5,fall:0,alt,pose:joints,dir:Math.cos(model.rotation.y)>0?1:-1});
      return;
    } else {
      const fw = rec.group.userData.footprint?.w || 2;
      const fh = rec.group.userData.footprint?.h || 2;
      for (let i = 0; i < 5; i++) {
        const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + Math.random() * 0.4, 0), mat(col).clone());
        rubble.position.set((Math.random() - 0.5) * fw, 0.2, (Math.random() - 0.5) * fh);
        rubble.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        rubble.castShadow = true;
        g.add(rubble);
      }
    }
    const alt = altAt(this.game.map, rec.group.position.x, rec.group.position.z);
    g.position.set(rec.group.position.x, alt, rec.group.position.z);
    this.group.add(g);
    this.corpses.push({ group: g, life: rec.kind === 'unit' ? 4 : 7, maxLife: rec.kind === 'unit' ? 4 : 7, fall: 0 });
  }

  setSelection(ids) {
    this.selection = new Set(ids);
    for (const [id, rec] of this.meshes) {
      if (rec.ring) rec.ring.visible = this.selection.has(id);
    }
  }

  // Synchronise tout : appel à chaque frame de rendu
  sync(alpha, dt) {
    this.time += dt;
    const game = this.game;
    const camQ = this.camera.quaternion;

    // suppressions (entités mortes disparues de la sim)
    for (const id of [...this.meshes.keys()]) {
      if (!game.entities.has(id)) {
        const rec = this.meshes.get(id);
        this._removeEntity(id, rec && !rec.corpseSpawned);
      }
    }
    for (const id of [...this.projectiles.keys()]) {
      if (!game.entities.has(id)) {
        const p = this.projectiles.get(id);
        this.group.remove(p.mesh);
        this.projectiles.delete(id);
      }
    }
    // ajouts
    for (const e of game.entities.values()) {
      if (e.type === 'projectile') {
        if (!this.projectiles.has(e.id)) this._addEntity(e);
      } else if (!this.meshes.has(e.id)) {
        this._addEntity(e);
      }
    }

    // mise à jour des unités et bâtiments
    for (const e of game.entities.values()) {
      if (e.type === 'projectile') continue;
      const rec = this.meshes.get(e.id);
      if (!rec) continue;
      const prev = this.prevPos.get(e.id);
      const px = prev ? prev.x + (e.x - prev.x) * alpha : e.x;
      const pz = prev ? prev.z + (e.z - prev.z) * alpha : e.z;
      const alt = altAt(game.map, px, pz);
      rec.group.position.x = px;
      rec.group.position.z = pz;

      if (rec.kind === 'unit') {
        const def = rec.def;
        const flying = (def.tags || []).includes('flying');
        const hover = flying ? 1.6 + Math.sin(this.time * 2.2 + e.id) * 0.18 : 0;
        rec.group.position.y = groundHeight(game.map,px,pz) + hover;
        rec.ground=game.map;
        // facing
        const targetFacing = e.facing || 0;
        let df = targetFacing - rec.group.rotation.y;
        while (df > Math.PI) df -= Math.PI * 2;
        while (df < -Math.PI) df += Math.PI * 2;
        rec.group.rotation.y += df * Math.min(1, dt * 12);

        // KI-22 : pose couchée pendant la chute (fallen) et le relevé
        // (gettingUp) — constantes de sim/charge.js : FALL_TIME 1,2 s,
        // GETUP_TIME 0,8 s. Bascule arrière autour de l'axe local X (ordre
        // 'YXZ' posé dans _addEntity : relative au facing) + affaissement au
        // sol ; transition lissée pour éviter les pops.
        let fallTarget = 0;
        const rigFall = rec.group.userData.rig;
        if (rigFall && rigFall.handlesFall) {
          // Stack Codex : la chute est animée par pose() (downUntil) — on
          // neutralise la pose KI-22 pour éviter un double basculement.
          rec.fallPose = 0;
          if (rec.group.rotation.x !== 0) rec.group.rotation.x = 0;
        } else {
        if (e.fallen > 0) fallTarget = Math.min(1, (1.2 - e.fallen) / 0.3 + 0.15);
        else if (e.gettingUp > 0) fallTarget = Math.min(1, e.gettingUp / 0.8);
        rec.fallPose = rec.fallPose === undefined ? fallTarget
          : rec.fallPose + (fallTarget - rec.fallPose) * Math.min(1, dt * 8);
        if (rec.fallPose > 0.002) {
          rec.group.rotation.x = -rec.fallPose * Math.PI * 0.42; // ~75° vers l'arrière
          rec.group.position.y -= rec.fallPose * 0.30;           // s'affaisse au sol
        } else if (rec.group.rotation.x !== 0) {
          rec.group.rotation.x = 0;
          rec.fallPose = 0;
        }
        } // fin du bloc KI-22 (guardé par rig.handlesFall)

        // animation de marche / attaque : déléguée au rig si le mesh en fournit un
        // (ex. R21 chevalier : galop indexé distance), sinon code générique historique.
        const parts = rec.group.userData.parts || {};
        const moving = e.state === 'moving' || e.state === 'returning' || e.state === 'routing';
        const rig = rec.group.userData.rig;
        if (rig && rig.animate) {
          // rig.ownsSwingTimer (stack Codex) : pose() décrémente lui-même
          // son cycle d'attaque — ne pas double-décrémenter ici.
          if (rec.swingTimer > 0 && !rig.ownsSwingTimer) rec.swingTimer -= dt;
          rig.animate(rec, e, dt, this.time, moving, rec.swingTimer > 0);
          // LOD stack Codex : les petites pièces sont rangées en fin d'index
          // (parts.coarse = nombre d'indices principaux). Au-delà de 29 m on
          // ne dessine que le gros œuvre ; rétablissement sous 26 m (hystérésis).
          if (rig.codexLOD) {
            const cp = rec.group.userData.parts;
            if (cp && cp.geometry && cp.coarse) {
              const d = Math.hypot(e.x - this.camera.position.x, e.z - this.camera.position.z);
              if (cp._lodFull !== false && d > 29) { cp.geometry.setDrawRange(0, cp.coarse); cp._lodFull = false; }
              else if (cp._lodFull === false && d < 26) { cp.geometry.setDrawRange(0, Infinity); cp._lodFull = true; }
            }
          }
        } else if (moving) {
          rec.walkPhase += dt * 9;
          const swing = Math.sin(rec.walkPhase) * 0.5;
          if (parts.legL) parts.legL.rotation.x = swing;
          if (parts.legR) parts.legR.rotation.x = -swing;
          if (parts.legFL) { parts.legFL.rotation.x = swing; parts.legBR.rotation.x = swing; }
          if (parts.legFR) { parts.legFR.rotation.x = -swing; parts.legBL.rotation.x = -swing; }
          rec.group.position.y += Math.abs(Math.sin(rec.walkPhase)) * 0.05;
        } else {
          if (parts.legL) parts.legL.rotation.x *= 0.8;
          if (parts.legR) parts.legR.rotation.x *= 0.8;
        }
        // animation d'attaque (générique ; les rigs la gèrent dans animate)
        if (!rig || !rig.animate) {
          if (rec.swingTimer > 0) {
            rec.swingTimer -= dt;
            const k = Math.max(0, rec.swingTimer / 0.25);
            if (parts.weapon) parts.weapon.rotation.x = -Math.sin(k * Math.PI) * 1.6;
            if (parts.armR) parts.armR.rotation.x = -Math.sin(k * Math.PI) * 1.2;
            if (parts.armPivot) parts.armPivot.rotation.x = -0.5 - Math.sin(k * Math.PI) * 1.2;
          } else {
            if (parts.weapon) parts.weapon.rotation.x *= 0.85;
            if (parts.armR) parts.armR.rotation.x *= 0.85;
          }
        }
        // ailes qui battent
        if (parts.wingL) {
          const flap = Math.sin(this.time * 8 + e.id) * 0.35;
          parts.wingL.rotation.z = 0.5 + flap;
          parts.wingR.rotation.z = -0.5 - flap;
        }
        // furtivité : transparence pour le joueur, invisibilité ennemie gérée plus bas
        const stealth = e.stealthActive;
        if (e.owner === 1) {
          rec.group.visible = true;
          setOpacity(rec.group, stealth ? 0.45 : 1);
        } else {
          // görünür si tuile visible ET (pas furtif ou détecté/proche)
          const ts = game.map.tileSize;
          const tx = Math.floor(px / ts), tz = Math.floor(pz / ts);
          const vis = tx >= 0 && tz >= 0 && tx < game.map.w && tz < game.map.h && game.fog.visible[tz * game.map.w + tx];
          let visible = !!vis;
          if (visible && stealth) {
            // furtif ennemi : visible seulement si un détecteur ou une unité proche le voit
            visible = this._enemyStealthVisible(e, px, pz);
          }
          rec.group.visible = visible;
          setOpacity(rec.group, 1);
        }
        // déroute : teinte
        if (e.routing > 0) setTint(rec.group, 0x8a6aff); else setTint(rec.group, null);

        // barres
        const hpPct = Math.max(0, e.hp / e.maxHp);
        rec.hpBar.fill.scale.x = rec.hpBar.width * hpPct;
        rec.hpBar.fill.material.color.setHex(hpPct > 0.5 ? 0x5abf3a : (hpPct > 0.25 ? 0xd8a02a : 0xc04a3a));
        rec.hpBar.group.quaternion.copy(rec.group.quaternion).invert().multiply(camQ);
        rec.hpBar.fill.position.x=(rec.hpBar.fill.scale.x-rec.hpBar.width)*.5;
        const moralePct = e.moraleMax > 0 ? e.morale / e.moraleMax : 1;
        rec.moraleBar.fill.scale.x = rec.moraleBar.width * moralePct;
        rec.moraleBar.fill.material.color.setHex(moralePct > 0.6 ? 0x5a8ac0 : (moralePct > 0.3 ? 0xd8a02a : 0xc04a3a));
        rec.moraleBar.group.quaternion.copy(rec.group.quaternion).invert().multiply(camQ);
        rec.moraleBar.fill.position.x=(rec.moraleBar.fill.scale.x-rec.moraleBar.width)*.5;
        const selected=this.selection.has(e.id);
        const showBars = !this.focus && (selected || hpPct < .999);
        if(this.focus && e.id!==this.focus && rec.group.visible){
          const hero=game.entities.get(this.focus),cam=this.camera.position;
          if(hero){
            const dx=hero.x-cam.x,dz=hero.z-cam.z;
            const t=((px-cam.x)*dx+(pz-cam.z)*dz)/(dx*dx+dz*dz+.001);
            if(t>0 && t<(e.owner===hero.owner?.97:.865) && Math.hypot(px-cam.x-t*dx,pz-cam.z-t*dz)<(parts.mount?1.26:e.owner===hero.owner?.95:.77)) rec.group.visible=false;
          }
        }
        rec.ring.visible=!this.focus&&this.selection.has(e.id);
        rec.hpBar.group.visible = showBars && rec.group.visible;
        rec.moraleBar.group.visible = showBars && (selected || moralePct < .6) && rec.group.visible && !(def.tags || []).includes('worker');
      } else if (rec.kind === 'building') {
        rec.group.position.y = alt;
        // construction : échelle progressive
        if (e.built < 1) {
          const s = 0.15 + 0.85 * e.built;
          rec.group.scale.y = s;
          setOpacity(rec.group, 0.55 + 0.45 * e.built);
        } else {
          rec.group.scale.y = 1;
          setOpacity(rec.group, 1);
        }
        // cristaux d'Ancrage qui tournoient, braises qui pulsent
        const ud = rec.group.userData;
        if(rec.def.mobile){
          const progress=Math.min(1,(e.packTimer||0)/rec.def.mobile.packTime);
          rec.fold=e.packTarget==='pack'?progress:e.packTarget==='unpack'?1-progress:Number(!!e.packed);
          const dx=px-(rec.anchorX??px),dz=pz-(rec.anchorZ??pz);
          rec.anchorX=px;rec.anchorZ=pz;
          const distance=Math.hypot(dx,dz);
          if(distance>.00001 && dt>0){
            const turn=Math.atan2(dx,dz)-rec.heading;
            rec.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*5));
          }
          const travel=dx*Math.sin(rec.heading)+dz*Math.cos(rec.heading);
          rec.odometer=(rec.odometer||0)+travel;
          rec.rolling=(rec.rolling||0)+(Math.min(1,distance/Math.max(.0001,dt))-(rec.rolling||0))*(1-Math.exp(-dt*7));
          const chassis=rec.group.children[0];
          chassis.rotation.y=rec.heading;
          chassis.rotation.z=.017*rec.rolling*Math.sin(rec.odometer*3);
          rec.group.position.y=groundHeight(game.map,px,pz);
        }
        // animation des builders dédiés (phase 4 lot 1 : ancres héros —
        // drapeaux au vent, sphère armillaire en rotation, fumée de cheminée).
        // Contrat : rig.animate(rec, e, dt, time), transforms uniquement.
        if (ud.rig && ud.rig.animate) ud.rig.animate(rec, e, dt, this.time);
        if (ud.crystal) {
          ud.crystal.rotation.y += dt * 1.5;
          rec.crystalY ??= ud.crystal.position.y;
          ud.crystal.position.y = rec.crystalY+Math.sin(this.time*2+e.id)*.06;
        }
        if (ud.ember) {
          const s = 1 + Math.sin(this.time * 9 + e.id * 3) * 0.15;
          ud.ember.scale.setScalar(s);
        }
        if (ud.coin) ud.coin.rotation.z += dt * 2;
        // Fortification destructible (mandat phase 2) : ruine PROGRESSIVE selon
        // hp/maxHp — éléments taggés damageTier révélés/disparus par seuil
        // (meshFactory branche wall), corps qui s'affaisse et s'assombrit,
        // débris au sol révélés. Render only : la sim gère hp et la destruction.
        const hpPctD = Math.max(0, e.hp / e.maxHp);
        if (ud.damageParts) {
          for (const p of ud.damageParts) {
            const tier = p.userData.damageTier || 3;
            const threshold = tier === 1 ? 0.75 : tier === 2 ? 0.5 : 0.25;
            p.visible = hpPctD >= threshold;
          }
        }
        if (ud.wallDebris) {
          for (const d of ud.wallDebris) {
            const tier = d.userData.debrisTier || 3;
            d.visible = hpPctD < (tier === 2 ? 0.5 : 0.25);
          }
        }
        if (ud.wallBody) {
          const wb = ud.wallBody;
          if (wb.userData.baseY === undefined) {
            // KI-29 : cloner le matériau AVANT de le teinter — sinon la ruine
            // assombrit le matériau PARTAGÉ du cache mat() et tous les
            // bâtiments de même teinte s'assombriraient avec ce mur.
            if (wb.material && !wb.userData.matCloned) {
              wb.material = wb.material.clone();
              wb.userData.matCloned = true;
            }
            wb.userData.baseY = wb.position.y;
            wb.userData.baseColor = wb.material && wb.material.color ? wb.material.color.getHex() : null;
          }
          const dmgK = 1 - hpPctD;
          const squash = 1 - dmgK * 0.35;
          wb.scale.y = squash;
          wb.position.y = wb.userData.baseY * squash; // le bas reste au sol
          wb.rotation.z = dmgK * 0.05 * ((e.id % 3) - 1); // léger devers
          if (wb.userData.baseColor !== null && wb.material && wb.material.color) {
            wb.material.color.setHex(wb.userData.baseColor).multiplyScalar(1 - dmgK * 0.35);
          }
        }
        // barre de vie
        const hpPct = Math.max(0, e.hp / e.maxHp);
        rec.hpBar.fill.scale.x = rec.hpBar.width * hpPct;
        rec.hpBar.fill.material.color.setHex(hpPct > 0.5 ? 0x5abf3a : (hpPct > 0.25 ? 0xd8a02a : 0xc04a3a));
        rec.hpBar.group.quaternion.copy(rec.group.quaternion).invert().multiply(camQ);
        rec.hpBar.fill.position.x=(rec.hpBar.fill.scale.x-rec.hpBar.width)*.5;
        rec.hpBar.group.visible = !this.focus && (this.selection.has(e.id) || hpPct < 0.999 || e.built < 1);
        // file de production
        if (!this.focus && e.owner===1 && e.queue && e.queue.length > 0) {
          const job = e.queue[0];
          const pct = 1 - job.timeLeft / job.total;
          rec.queueBar.group.visible = true;
          rec.queueBar.fill.scale.x = rec.queueBar.width * Math.max(0, Math.min(1, pct));
          rec.queueBar.group.quaternion.copy(rec.group.quaternion).invert().multiply(camQ);
        rec.queueBar.fill.position.x=(rec.queueBar.fill.scale.x-rec.queueBar.width)*.5;
        } else {
          rec.queueBar.group.visible = false;
        }
        if (e.owner !== 1) rec.group.visible = inSight(game,px,pz);
      }
    }

    // projectiles
    for (const e of game.entities.values()) {
      if (e.type !== 'projectile') continue;
      const p = this.projectiles.get(e.id);
      if (!p) continue;
      const k = e.k !== undefined ? e.k : Math.min(1, e.t / e.duration);
      const targetAlt = altAt(game.map, e.tx, e.tz);
      const y = e.alt0 + (targetAlt - e.alt0) * k + Math.sin(k * Math.PI) * (e.arc || 0);
      p.mesh.position.set(e.x, y + 0.4, e.z);
      const tx=Math.floor(e.x/game.map.tileSize),tz=Math.floor(e.z/game.map.tileSize);
      p.mesh.visible=tx>=0 && tz>=0 && tx<game.map.w && tz<game.map.h && !!game.fog.visible[tz*game.map.w+tx];
      // orientation selon la vélocité
      const dx = e.x - p.prev.x, dz = e.z - p.prev.z;
      if (dx * dx + dz * dz > 0.0001) {
        p.mesh.rotation.y = Math.atan2(dx, dz);
        p.mesh.rotation.x = Math.atan2(y - (p.prevY ?? y), Math.hypot(dx, dz) + 0.001);
      }
      p.prev.x = e.x; p.prev.z = e.z; p.prevY = y;
      if (e.kind === 'axe' || e.kind === 'stone') {
        p.mesh.rotation.z += dt * 12;
      }
    }

    // cadavres : chute + fondu
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.group.visible=inSight(game,c.group.position.x,c.group.position.z);
      c.life -= dt;
      if(c.pose){
        const p=c.pose, t=c.fall=Math.min(1,c.fall+dt*1.52);
        const sink=Math.max(0,1-c.life);
        const fall=t*t*(3-2*t);
        c.group.position.y=c.alt+fall*(p.mount?.52:.22)-sink*.63;
        c.group.rotation.z=c.dir*(1.55*fall+.13*Math.sin(t*4*Math.PI)*t);
        c.group.rotation.x=-.24*Math.sin(t*Math.PI);
        if(p.chest){
          p.chest.rotation.x+=dt*(1-t)*1.67;
          if(!p.mount)for(const l of p.feet){
            l.shin.rotation.x+=dt*(1-t)*1.85;
            l.leg.rotation.x-=dt*(1-t)*(l.s<0?1.27:2.55);
          }
        }
      } else setOpacity(c.group,Math.max(0,c.life/c.maxLife));
      if (c.life <= 0) {
        this.group.remove(c.group);
        c.group.traverse(o=>{if(o.isSkinnedMesh){o.geometry.dispose();o.skeleton.dispose();o.material.dispose();}});
        this.corpses.splice(i, 1);
      }
    }
  }

  _enemyStealthVisible(e, px, pz) {
    // un furtif ennemi n'est rendu que si une unité du joueur est proche (≤ 6 m)
    // ou si un détecteur du joueur le couvre
    for (const o of this.game.entities.values()) {
      if (o.type !== 'unit' || o.owner !== 1 || o.dead) continue;
      const d = Math.hypot(o.x - px, o.z - pz);
      const oDef = unitDef(this.game, o);
      if ((oDef.tags || []).includes('detector') && d <= oDef.vision) return true;
      if (d <= 6) return true;
    }
    return false;
  }

  // déclenché par les events de sim
  onSwing(entityId) {
    const rec = this.meshes.get(entityId);
    if (rec && !rec.group.userData.rig?.ownsSwingTimer) rec.swingTimer = 0.25;
  }

  // déclenché par l'event 'death' : fait apparaître le cadavre tout de suite
  notifyDeath(entityId) {
    const rec = this.meshes.get(entityId);
    if (rec && !rec.corpseSpawned) {
      this._spawnCorpse(rec);
      rec.corpseSpawned = true;
    }
  }

  // projection écran (pour la sélection rectangle)
  projectToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      visible: v.z < 1,
    };
  }

  dispose() {
    // Projectiles may have left the scene before the last frame.
    for (const style of Object.values(PROJECTILE_STYLE)) style.geo.dispose();
    this.scene.remove(this.group);
    this.meshes.clear();
    this.projectiles.clear();
    this.corpses.length = 0;
  }
}

// helpers de matière (transparence/teinte) — clonage paresseux par mesh
function eachMaterial(group, fn) {
  group.traverse(o => {
    if (o.isMesh && o.material) {
      if (Array.isArray(o.material)) o.material.forEach(fn);
      else fn(o.material, o);
    }
  });
}

function inSight(game,x,z) {
  const {tileSize,w,h}=game.map;
  const i=Math.floor(x/tileSize),j=Math.floor(z/tileSize);
  return i>=0 && j>=0 && i<w && j<h && !!game.fog.visible[j*w+i];
}
function setOpacity(group, op) {
  eachMaterial(group, (m, o) => {
    if (op >= 0.999) {
      if (m.userData._origOpacity !== undefined) {
        m.opacity = m.userData._origOpacity;
        m.transparent = m.userData._origTransparent;
      }
      return;
    }
    if (m.userData._origOpacity === undefined) {
      m.userData._origOpacity = m.opacity;
      m.userData._origTransparent = m.transparent;
    }
    m.transparent = true;
    m.opacity = op * (m.userData._origOpacity ?? 1);
  });
}

const tintCache = new WeakMap();
function setTint(group, hex) {
  eachMaterial(group, (m) => {
    if (hex === null) {
      if (m.userData._origColor !== undefined) {
        m.color.setHex(m.userData._origColor);
        delete m.userData._origColor;
      }
      return;
    }
    if (m.userData._origColor === undefined) m.userData._origColor = m.color.getHex();
    m.color.setHex(hex);
  });
}
