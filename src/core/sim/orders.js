// Machine à ordres des unités : move, attackMove, attack, hold, gather, build, rout.
// Appelée à chaque tick pour chaque unité. Pur.

import { biomeAt, BIOME, altAt } from '../mapgen.js';
import { findPath } from '../pathfinding.js';
import {
  unitDef, buildingDef, defOf, dist, dist2, distToRect, emit, findAnchor, effectiveRange, altOf,
  approachPoint,
} from '../entity.js';
import { updateMovement, setPath, isFlying } from './movement.js';

// Dépile la file d'ordres (Shift+clic). Si la file est vide et resumeGather,
// l'ouvrier reprend sa dernière tâche de récolte.
export function popOrderQueue(game, u, opts = {}) {
  if (u.orderQueue && u.orderQueue.length > 0) {
    u.order = u.orderQueue.shift();
    u.path = null;
    u.repathTimer = 0;
    u.targetId = u.order.targetId || null;
    if (u.order.type === 'move' || u.order.type === 'attackMove') {
      u.leashX = u.x; u.leashZ = u.z;
      setPath(game, u, u.order.x, u.order.z);
    }
    return true;
  }
  if (opts.resumeGather && u.lastGather) {
    const node = game.resources.find(n => n.id === u.lastGather.nodeId && n.amount > 0);
    if (node) {
      u.order = { type: 'gather', nodeId: node.id, resType: node.resType };
      u.path = null; u.repathTimer = 0; u.targetId = null;
      return true;
    }
    // nœud épuisé : cherche un autre nœud du même type à proximité
    let best = null, bd = 30 * 30;
    for (const n of game.resources) {
      if (n.resType !== u.lastGather.resType || n.amount <= 0) continue;
      const d2 = dist2(u.x, u.z, n.x, n.z);
      if (d2 < bd) { bd = d2; best = n; }
    }
    if (best) {
      u.order = { type: 'gather', nodeId: best.id, resType: best.resType };
      u.lastGather = { nodeId: best.id, resType: best.resType };
      u.path = null; u.repathTimer = 0;
      return true;
    }
  }
  u.order = null;
  u.path = null;
  u.targetId = null;
  u.state = 'idle';
  return false;
}

export function updateUnitOrder(game, u, dt) {
  const def = unitDef(game, u);
  const o = u.order;
  if (!o) { u.state = 'idle'; return; }
  switch (o.type) {
    case 'move':
      u.state = 'moving';
      if (updateMovement(game, u, dt)) { popOrderQueue(game, u); }
      break;
    case 'attackMove':
      if (u.targetId) { u.state = 'attacking'; u.resumeMarch=true; break; }
      if(u.resumeMarch){setPath(game,u,o.x,o.z);u.resumeMarch=false;} // combatTick gère l'attaque
      u.state = 'moving';
      if (updateMovement(game, u, dt)) { popOrderQueue(game, u); }
      break;
    case 'attack': {
      const t = game.entities.get(o.targetId);
      if (!t || t.dead) { u.targetId = null; popOrderQueue(game, u); break; }
      u.targetId = t.id;
      const range = effectiveRange(game, u, def, t);
      const d = dist(u.x, u.z, t.x, t.z);
      if (d > range * 0.95) {
        u.repathTimer -= dt;
        if (u.repathTimer <= 0 || !u.path) {
          // allowBlockedGoal : on marche vers le centre de la cible (bâtiment
          // compris) ; la collision + le test de portée gèrent l'arrêt.
          setPath(game, u, t.x, t.z, true);
          u.repathTimer = 1;
        }
        u.state = 'moving';
        updateMovement(game, u, dt);
      } else {
        u.path = null;
        u.state = 'attacking';
        u.facing = Math.atan2(t.x - u.x, t.z - u.z);
      }
      break;
    }
    case 'hold':
      u.state = 'holding';
      u.path = null;
      break;
    case 'gather':
      updateGather(game, u, dt, def);
      break;
    case 'build':
      updateBuildOrder(game, u, dt, def);
      break;
    case 'repair':
      updateRepairOrder(game, u, dt, def);
      break;
    case 'rout':
      u.state = 'routing';
      if (updateMovement(game, u, dt)) { u.path = null; }
      break;
    default:
      u.order = null;
  }
}

// ---- Récolte ----

function findDropoff(game, u, resType) {
  let best = null, bd = Infinity;
  for (const e of game.entities.values()) {
    if (e.dead) continue;
    if (e.type === 'building') {
      if (e.owner !== u.owner || e.built < 1 || e.packed) continue;
      const def = buildingDef(game, e);
      if (!def.dropoff || !def.dropoff.includes(resType)) continue;
      const d = dist2(u.x, u.z, e.x, e.z);
      if (d < bd) { bd = d; best = e; }
    } else if (e.type === 'unit') {
      if (e.owner !== u.owner) continue;
      const def = unitDef(game, e);
      if (!def.mobileDropoff) continue;
      const d = dist2(u.x, u.z, e.x, e.z);
      if (d < bd) { bd = d; best = e; }
    }
  }
  return best;
}

function updateGather(game, u, dt, def) {
  const o = u.order;
  if (!def.gather) { u.order = null; return; }
  let node = game.resources.find(n => n.id === o.nodeId && n.amount > 0);
  if (!node) {
    // auto-reciblage : nœud le plus proche du même type dans 25 m
    let best = null, bd = 25 * 25;
    for (const n of game.resources) {
      if (n.resType !== o.resType || n.amount <= 0) continue;
      const d2 = dist2(u.x, u.z, n.x, n.z);
      if (d2 < bd) { bd = d2; best = n; }
    }
    if (best) { o.nodeId = best.id; node = best; }
    else { u.order = null; u.state = 'idle'; emit(game, 'gather_empty', { unitId: u.id }); return; }
  }
  const capacity = def.gather.capacity;
  // Retour au dépôt si chargé
  if (u.carry && u.carry.amount >= capacity - 0.001) {
    const drop = findDropoff(game, u, u.carry.res);
    if (!drop) { u.order = null; u.state = 'idle'; return; }
    const dropRange = drop.type === 'building' ? 2.2 : 2.2;
    const d = drop.type === 'building' ? distToRect(drop, u.x, u.z) : dist(u.x, u.z, drop.x, drop.z);
    if (d > dropRange) {
      u.repathTimer -= dt;
      if (u.repathTimer <= 0 || !u.path) {
        if (drop.type === 'building' && drop.wM) {
          const ap = approachPoint(game, drop, u.x, u.z);
          setPath(game, u, ap.x, ap.z);
        } else {
          setPath(game, u, drop.x, drop.z);
        }
        u.repathTimer = 1.5;
      }
      u.state = 'returning';
      updateMovement(game, u, dt);
    } else {
      game.players[u.owner].resources[u.carry.res] += u.carry.amount;
      emit(game, 'deposit', { unitId: u.id, res: u.carry.res, amount: Math.round(u.carry.amount * 10) / 10, x: u.x, z: u.z, owner: u.owner });
      u.carry = null;
      u.path = null;
      u.repathTimer = 0;
    }
    return;
  }
  // Aller récolter
  const gatherRange = 1.7 + node.radius + (node.inWater ? 1.6 : 0);
  const d = dist(u.x, u.z, node.x, node.z);
  if (d > gatherRange) {
    u.repathTimer -= dt;
    if (u.repathTimer <= 0 || !u.path) {
      setPath(game, u, node.x, node.z);
      u.repathTimer = node.animal ? 0.8 : 2;
    }
    u.state = 'moving';
    updateMovement(game, u, dt);
  } else {
    u.path = null;
    u.state = 'gathering';
    u.facing = Math.atan2(node.x - u.x, node.z - u.z);
    const space = capacity - (u.carry ? u.carry.amount : 0);
    const take = Math.min(def.gather.rate * dt, space, node.infinite ? Infinity : node.amount);
    if (take <= 0) return;
    if (!u.carry) u.carry = { res: node.resType, amount: 0 };
    u.carry.amount += take;
    if (!node.infinite) {
      node.amount -= take;
      if (node.animal) { node.fleeTimer = 2.5; node.fleeFromX = u.x; node.fleeFromZ = u.z; }
      if (node.amount <= 0) {
        node.amount = 0;
        emit(game, 'node_depleted', { nodeId: node.id, kind: node.kind, x: node.x, z: node.z });
      }
    }
  }
}

// ---- Construction ----

function updateBuildOrder(game, u, dt, def) {
  const o = u.order;
  const b = game.entities.get(o.buildingId);
  if (!b || b.dead) { popOrderQueue(game, u, { resumeGather: true }); return; }
  if (b.built >= 1) { popOrderQueue(game, u, { resumeGather: true }); return; }
  const bDef = buildingDef(game, b);
  const d = distToRect(b, u.x, u.z);
  if (d > 2.2) {
    u.repathTimer -= dt;
    if (u.repathTimer <= 0 || !u.path) {
      const ap = approachPoint(game, b, u.x, u.z);
      setPath(game, u, ap.x, ap.z);
      u.repathTimer = 1.5;
    }
    u.state = 'moving';
    updateMovement(game, u, dt);
  } else {
    u.path = null;
    u.state = 'building';
    u.facing = Math.atan2(b.x - u.x, b.z - u.z);
    const speed = def.buildSpeed || 1;
    b.built = Math.min(1, b.built + (speed * dt) / bDef.buildTime);
    b.hp = Math.max(b.hp, b.maxHp * (0.1 + 0.9 * b.built));
    if (b.built >= 1) {
      b.hp = b.maxHp;
      emit(game, 'building_complete', { buildingId: b.id, defId: b.defId, owner: b.owner, x: b.x, z: b.z });
      // chaque constructeur dépile sa file (ou reprend sa récolte)
      for (const e of game.entities.values()) {
        if (e.type === 'unit' && e.order && e.order.type === 'build' && e.order.buildingId === b.id) {
          popOrderQueue(game, e, { resumeGather: true });
        }
      }
    }
  }
}

// Réparation : restaure les pv d'un bâtiment ami endommagé
function updateRepairOrder(game, u, dt, def) {
  const o = u.order;
  const b = game.entities.get(o.targetId);
  if (!b || b.dead || b.built < 1) { popOrderQueue(game, u); return; }
  if (b.hp >= b.maxHp) {
    emit(game, 'repaired', { buildingId: b.id, owner: b.owner, x: b.x, z: b.z });
    popOrderQueue(game, u, { resumeGather: true });
    return;
  }
  const bDef = buildingDef(game, b);
  const d = distToRect(b, u.x, u.z);
  if (d > 2.2) {
    u.repathTimer -= dt;
    if (u.repathTimer <= 0 || !u.path) {
      const ap = approachPoint(game, b, u.x, u.z);
      setPath(game, u, ap.x, ap.z);
      u.repathTimer = 1.5;
    }
    u.state = 'moving';
    updateMovement(game, u, dt);
  } else {
    u.path = null;
    u.state = 'repairing';
    u.facing = Math.atan2(b.x - u.x, b.z - u.z);
    const isEngineer = !!def.repair;
    const rate = (b.maxHp / bDef.buildTime) * (def.buildSpeed || 1) * (isEngineer ? 1 : 0.5);
    b.hp = Math.min(b.maxHp, b.hp + rate * dt);
  }
}

export { findDropoff };
