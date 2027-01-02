// API de commandes : validation + exécution des ordres joueur/IA.
// Tout passe par ici (règle d'or : le rendu ne modifie jamais l'état directement).
// Pur. Retourne {ok:true} ou {ok:false, error}.

import {
  defOf, unitDef, buildingDef, makeBuilding, occupyBuilding, buildingTilesFree,
  nearWater, emit, findAnchor, snapToTile,
} from './entity.js';
import { reserve } from './front.js';
import { setPath } from './sim/movement.js';
import { computePop, queuedPopulation } from './sim/economy.js';
import { canBuildAt } from './sim/convergence.js';
import {
  FORMATIONS, makeFormationState, computeSlots, breakFormation, changeFormation,
} from './sim/formations.js';

const SPENDABLE = ['food', 'wood', 'iron', 'gold'];

export function canAfford(p, cost) {
  for (const r of SPENDABLE) if ((cost[r] || 0) > p.resources[r] + 1e-9) return false;
  return true;
}
export function pay(p, cost) {
  for (const r of SPENDABLE) p.resources[r] = Math.max(0, p.resources[r] - (cost[r] || 0));
}
export function refund(p, cost) {
  for (const r of SPENDABLE) p.resources[r] += cost[r] || 0;
}

function err(error) { return { ok: false, error }; }

function ownedUnits(game, playerId, ids) {
  const out = [];
  for (const id of ids || []) {
    const e = game.entities.get(id);
    if (e && !e.dead && e.type === 'unit' && e.owner === playerId) out.push(e);
  }
  return out;
}

function ownedBuilding(game, playerId, id) {
  const e = game.entities.get(id);
  if (!e || e.dead || e.type !== 'building' || e.owner !== playerId) return null;
  return e;
}

export function hasCompletedBuilding(game, playerId, defId) {
  for (const e of game.entities.values()) {
    if (e.dead || e.type !== 'building' || e.owner !== playerId || e.built < 1) continue;
    if (e.defId === defId) return true;
  }
  return false;
}

export function execute(game, cmd, playerId) {
  const p = game.players[playerId];
  if (!p) return err('joueur inconnu');
  if (game.over) return err('partie terminée');
  const faction = game.factions[p.factionId];

  switch (cmd.type) {
    case 'reserve': {
      const result = reserve(game,p,cmd);
      if (!result.ok) return result;
      execute(game,{type:'attackMove',unitIds:result.unitIds,x:result.target.x,z:result.target.z},playerId);
      return result;
    }
    case 'move':
    case 'attackMove': {
      const units = ownedUnits(game, playerId, cmd.unitIds);
      if (!units.length) return err('aucune unité valide');
      for (const u of units) {
        if (u.routing > 0) continue;
        const newOrder = { type: cmd.type, x: cmd.x, z: cmd.z };
        if (cmd.queue && u.order) {
          u.orderQueue.push(newOrder); // Shift : file d'ordres
          continue;
        }
        u.resumeMarch=false;
        u.order = newOrder;
        u.orderQueue = cmd.queue ? u.orderQueue : [];
        u.targetId = null;
        u.leashX = u.x; u.leashZ = u.z;
        u.repathTimer = 0;
        setPath(game, u, cmd.x, cmd.z);
      }
      return { ok: true };
    }
    case 'attack': {
      const target = game.entities.get(cmd.targetId);
      if (!target || target.dead || target.owner === playerId || target.owner === 0) return err('cible invalide');
      const units = ownedUnits(game, playerId, cmd.unitIds);
      if (!units.length) return err('aucune unité valide');
      for (const u of units) {
        if (u.routing > 0) continue;
        const newOrder = { type: 'attack', targetId: target.id };
        if (cmd.queue && u.order) { u.orderQueue.push(newOrder); continue; }
        u.resumeMarch=false;
        u.order = newOrder;
        u.orderQueue = cmd.queue ? u.orderQueue : [];
        u.targetId = target.id;
        u.path = null;
        u.repathTimer = 0;
      }
      return { ok: true };
    }
    case 'stop': {
      for (const u of ownedUnits(game, playerId, cmd.unitIds)) {
        u.order = null; u.path = null; u.targetId = null; u.state = 'idle';
      }
      return { ok: true };
    }
    case 'hold': {
      for (const u of ownedUnits(game, playerId, cmd.unitIds)) {
        if (u.routing > 0) continue;
        u.order = { type: 'hold' }; u.path = null; u.state = 'holding';
      }
      return { ok: true };
    }
    case 'gather': {
      const node = game.resources.find(n => n.id === cmd.nodeId && n.amount > 0);
      if (!node) return err('nœud de ressource invalide');
      const units = ownedUnits(game, playerId, cmd.unitIds)
        .filter(u => unitDef(game, u).gather);
      if (!units.length) return err('aucun ouvrier valide');
      for (const u of units) {
        if (u.routing > 0) continue;
        u.order = { type: 'gather', nodeId: node.id, resType: node.resType };
        u.lastGather = { nodeId: node.id, resType: node.resType }; // reprise après chantier
        u.orderQueue = [];
        u.path = null; u.repathTimer = 0; u.targetId = null;
      }
      return { ok: true };
    }
    case 'assist': {
      // Clic droit sur un chantier ami : les ouvriers aident à construire
      const b = ownedBuilding(game, playerId, cmd.buildingId);
      if (!b) return err('bâtiment invalide');
      if (b.built >= 1) return err('bâtiment déjà terminé');
      const workers = ownedUnits(game, playerId, cmd.unitIds)
        .filter(u => (unitDef(game, u).tags || []).includes('worker'));
      if (!workers.length) return err('aucun ouvrier sélectionné');
      for (const w of workers) {
        if (w.routing > 0) continue;
        w.order = { type: 'build', buildingId: b.id };
        w.orderQueue = [];
        w.path = null; w.repathTimer = 0; w.targetId = null;
      }
      return { ok: true };
    }
    case 'repair': {
      // Clic droit sur un bâtiment ami endommagé : réparation par ouvriers/ingénieurs
      const b = ownedBuilding(game, playerId, cmd.targetId);
      if (!b) return err('bâtiment invalide');
      if (b.built < 1) return err('chantier en cours (utilisez l\'aide à la construction)');
      if (b.hp >= b.maxHp) return err('bâtiment déjà intact');
      const units = ownedUnits(game, playerId, cmd.unitIds)
        .filter(u => {
          const d = unitDef(game, u);
          return (d.tags || []).includes('worker') || d.repair;
        });
      if (!units.length) return err('aucun ouvrier ou ingénieur sélectionné');
      for (const u of units) {
        if (u.routing > 0) continue;
        u.order = { type: 'repair', targetId: b.id };
        u.orderQueue = [];
        u.path = null; u.repathTimer = 0; u.targetId = null;
      }
      return { ok: true };
    }
    case 'buildLine': {
      // Pose d'une LIGNE de bâtiments (murs) : points = [{x,z}...]
      const def = faction.buildings.find(b => b.id === cmd.defId);
      if (!def) return err('bâtiment inconnu');
      if (!(def.tags || []).includes('wall')) return err('buildLine réservé aux murs');
      const points = (cmd.points || []).slice(0, 60);
      if (points.length === 0) return err('ligne vide');
      for (const r of def.requires || []) {
        if (!hasCompletedBuilding(game, playerId, r)) return err('prérequis manquant : ' + r);
      }
      const workers = ownedUnits(game, playerId, cmd.unitIds)
        .filter(u => (unitDef(game, u).tags || []).includes('worker'));
      if (!workers.length) return err('aucun ouvrier sélectionné');
      // déduplique par tuile + valide chaque segment
      const ts = game.map.tileSize;
      const seen = new Set();
      const valid = [];
      for (const pt of points) {
        const s = snapToTile(game.map, pt.x, pt.z);
        const key = Math.floor(s.x / ts) + ',' + Math.floor(s.z / ts);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!buildingTilesFree(game, def, s.x, s.z)) continue;
        if (def.nearWater && !nearWater(game, s.x, s.z, 8)) continue;
        valid.push(s);
      }
      if (valid.length === 0) return err('aucun segment valide');
      const totalCost = {};
      for (const r of SPENDABLE) totalCost[r] = (def.cost[r] || 0) * valid.length;
      if (!canAfford(p, totalCost)) return err(`ressources insuffisantes (${valid.length} segments)`);
      pay(p, totalCost);
      const ids = [];
      for (const pt of valid) {
        const b = makeBuilding(game, playerId, p.factionId, def, pt.x, pt.z, { complete: false });
        occupyBuilding(game, b, true);
        ids.push(b.id);
        emit(game, 'building_placed', { buildingId: b.id, defId: def.id, owner: playerId, x: pt.x, z: pt.z });
      }
      // chaque ouvrier reçoit la file complète des chantiers (triés par distance)
      for (const w of workers) {
        const sorted = ids.slice().sort((a, b2) => {
          const ba = game.entities.get(a), bb = game.entities.get(b2);
          return (Math.hypot(w.x - ba.x, w.z - ba.z)) - (Math.hypot(w.x - bb.x, w.z - bb.z));
        });
        w.order = { type: 'build', buildingId: sorted[0] };
        w.orderQueue = sorted.slice(1).map(id => ({ type: 'build', buildingId: id }));
        w.path = null; w.repathTimer = 0; w.targetId = null;
      }
      return { ok: true, buildingIds: ids, count: ids.length };
    }
    case 'build': {
      const def = faction.buildings.find(b => b.id === cmd.defId);
      if (!def) return err('bâtiment inconnu');
      if (def.isAnchor) return err("l'Ancrage n'est pas constructible");
      for (const r of def.requires || []) {
        if (!hasCompletedBuilding(game, playerId, r)) return err('prérequis manquant : ' + r);
      }
      if (!canAfford(p, def.cost)) return err('ressources insuffisantes');
      const spot = snapToTile(game.map, cmd.x, cmd.z);
      // Phase 5 : pas d'empreinte à moins de 10 m d'une stèle, pas de
      // construction sur les gués (01-REGLES.md « Convergence »).
      const buildChk = canBuildAt(game, spot.x, spot.z, def);
      if (!buildChk.ok) return err(buildChk.message || ('construction interdite : ' + buildChk.reason));
      if (!buildingTilesFree(game, def, spot.x, spot.z)) return err('emplacement invalide');
      if (def.nearWater && !nearWater(game, spot.x, spot.z, 8)) return err("doit être construit près de l'eau");
      const workers = ownedUnits(game, playerId, cmd.unitIds)
        .filter(u => (unitDef(game, u).tags || []).includes('worker'));
      if (!workers.length) return err('aucun ouvrier sélectionné');
      pay(p, def.cost);
      const b = makeBuilding(game, playerId, p.factionId, def, spot.x, spot.z, { complete: false });
      occupyBuilding(game, b, true);
      for (const w of workers) {
        if (w.routing > 0) continue;
        w.order = { type: 'build', buildingId: b.id };
        w.path = null; w.repathTimer = 0; w.targetId = null;
      }
      emit(game, 'building_placed', { buildingId: b.id, defId: def.id, owner: playerId, x: spot.x, z: spot.z });
      return { ok: true, buildingId: b.id };
    }
    case 'train': {
      const b = ownedBuilding(game, playerId, cmd.buildingId);
      if (!b) return err('bâtiment invalide');
      if (b.built < 1) return err('bâtiment pas terminé');
      if (b.packed) return err('base empaquetée');
      const bDef = buildingDef(game, b);
      if (!(bDef.trains || []).includes(cmd.defId)) return err('unité non produisible ici');
      const uDef = defOf(game, p.factionId, cmd.defId);
      if (!uDef) return err('unité inconnue');
      for (const r of uDef.requires || []) {
        if (!hasCompletedBuilding(game, playerId, r)) return err('prérequis manquant : ' + r);
      }
      const count = Math.max(1, Math.min(10, cmd.count || 1));
      for (let i = 0; i < count; i++) {
        if (!canAfford(p, uDef.cost)) return err('ressources insuffisantes');
        computePop(game, p);
        const queuedPop = queuedPopulation(game,p);
        if (p.popUsed + queuedPop + (uDef.pop || 1) > p.popCap) return err('population maximale atteinte');
        pay(p, uDef.cost);
        b.queue.push({
          defId: cmd.defId, timeLeft: uDef.buildTime, total: uDef.buildTime,
          pop: uDef.pop || 1, cost: { ...uDef.cost },
        });
      }
      return { ok: true };
    }
    case 'cancelTrain': {
      const b = ownedBuilding(game, playerId, cmd.buildingId);
      if (!b) return err('bâtiment invalide');
      const job = b.queue[cmd.index];
      if (!job) return err('file invalide');
      refund(p, job.cost);
      b.queue.splice(cmd.index, 1);
      return { ok: true };
    }
    case 'setRally': {
      const b = ownedBuilding(game, playerId, cmd.buildingId);
      if (!b) return err('bâtiment invalide');
      b.rally = { x: cmd.x, z: cmd.z };
      return { ok: true };
    }
    case 'pack': {
      const b = ownedBuilding(game, playerId, cmd.buildingId);
      if (!b) return err('bâtiment invalide');
      const bDef = buildingDef(game, b);
      if (!bDef.mobile) return err('ce bâtiment ne est pas mobile');
      if (b.packed || b.packTarget === 'pack') return err('déjà empaqueté');
      b.packTarget = 'pack'; b.packTimer = 0; b.moveTarget = null;
      return { ok: true };
    }
    case 'unpack': {
      const b = ownedBuilding(game, playerId, cmd.buildingId);
      if (!b) return err('bâtiment invalide');
      const bDef = buildingDef(game, b);
      if (!bDef.mobile) return err("ce bâtiment n'est pas mobile");
      if (!b.packed && b.packTarget !== 'pack') return err('déjà dépaqueté');
      b.packTarget = 'unpack'; b.packTimer = 0; b.moveTarget = null;
      return { ok: true };
    }
    case 'moveBuilding': {
      const b = ownedBuilding(game, playerId, cmd.buildingId);
      if (!b) return err('bâtiment invalide');
      if (!b.packed) return err("il faut d'abord empaqueter la base");
      b.moveTarget = { x: cmd.x, z: cmd.z };
      return { ok: true };
    }
    case 'abandon': {
      // Phase 5 : abandon possible (01-REGLES.md) — l'adversaire gagne.
      const winner = playerId === 1 ? 2 : 1;
      game.over = { winner, loser: playerId, reason: 'abandon', time: game.time };
      emit(game, 'game_over', game.over);
      return { ok: true };
    }
    case 'formation': {
      // Phase 5 : ordre de formation (ligne/colonne/dispersion/coin).
      // Les unités recoivent un ordre de déplacement vers leur slot (marche
      // physique via le pathfinding existant — aucune téléportation) ; la
      // cohésion (vitesse du plus lent) est appliquée par le hook tick.
      if (!FORMATIONS[cmd.formationId]) return err('formation inconnue : ' + cmd.formationId);
      const units = ownedUnits(game, playerId, cmd.unitIds);
      if (!units.length) return err('aucune unité sélectionnée');
      if (!game.formations) game.formations = new Map();
      const facing = cmd.facing || 0;
      const previous=new Set(units.map(u=>u.formationGroup).filter(Boolean));
      for(const groupId of previous){
        const group=game.formations.get(groupId);
        if(group && (group.unitIds.length!==units.length || group.unitIds.some(id=>!cmd.unitIds.includes(id))))
          execute(game,{type:'formationBreak',groupId},playerId);
      }
      const cx = cmd.x !== undefined ? cmd.x : units.reduce((a, u) => a + u.x, 0) / units.length;
      const cz = cmd.z !== undefined ? cmd.z : units.reduce((a, u) => a + u.z, 0) / units.length;
      // Groupe existant (mêmes unités) → changement de formation sans reset
      // de délai ; sinon nouveau groupe.
      let state = null;
      const key = units.map(u => u.id).sort((a, b) => a - b).join(',');
      for (const [gid, st] of game.formations) {
        if (st.unitIds.join(',') === key) { state = st; break; }
      }
      const radiusOf = (u) => { const d = unitDef(game, u); return (d && d.radius) || 0.45; };
      if (state) {
        changeFormation(state, cmd.formationId); // aucun timer/cooldown touché
        state.cx = cx; state.cz = cz; state.facing = facing;
      } else {
        const gid = 'f' + units.map(u => u.id).join('-');
        state = makeFormationState({ id: gid, unitIds: units.map(u => u.id), formationId: cmd.formationId, cx, cz, facing });
        game.formations.set(gid, state);
      }
      state.slots = computeSlots(units, cmd.formationId, cx, cz, facing, { radiusOf });
      for (const u of units) {
        if (u.routing > 0) continue; // même garde que la commande move
        const slot = state.slots.find(s => s.unitId === u.id);
        if (!slot) continue;
        u.order = { type: cmd.attackMove?'attackMove':'move', x: slot.x, z: slot.z };
        u.resumeMarch=false;u.orderQueue=[];
        // Marche physique vers le slot : setPath est INDISPENSABLE. Sans lui
        // u.path resterait null, updateMovement rendrait la main immédiatement
        // et popOrderQueue dépilerait l'ordre sans aucun déplacement.
        u.leashX = u.x; u.leashZ = u.z;
        u.repathTimer = 0;
        setPath(game, u, slot.x, slot.z);
        u.formationGroup = state.id;
        u.targetId = null;
      }
      emit(game, 'formation_set', { groupId: state.id, formationId: cmd.formationId, count: units.length, owner: playerId });
      return { ok: true, groupId: state.id };
    }
    case 'formationBreak': {
      // Ordre « rompre » : fin de cohésion, vitesses individuelles rendues.
      const st = game.formations && game.formations.get(cmd.groupId);
      if (!st || st.unitIds.some(id=>game.entities.has(id)&&game.entities.get(id).owner!==playerId)) return err('groupe de formation inconnu');
      breakFormation(st);
      for (const id of st.unitIds) {
        const u = game.entities.get(id);
        if (u) { u.cohesionSpeedCap = 0; u.formationGroup = null; }
      }
      game.formations.delete(cmd.groupId);
      emit(game, 'formation_broken', { groupId: cmd.groupId });
      return { ok: true };
    }
    default:
      return err('commande inconnue : ' + cmd.type);
  }
}
