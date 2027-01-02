// Production : files d'entraînement des bâtiments, spawn à la rallye,
// bases mobiles (empaquetage / déplacement / dépaquetage). Pur.

import {
  buildingDef, defOf, emit, makeUnit, occupyBuilding,
} from '../entity.js';
import { nearestFreeSpot } from './economy.js';
import { findPath } from '../pathfinding.js';

// QoL : un nouvel ouvrier part récolter tout seul.
// - si le point de ralliement est sur/pres d'un nœud de ressource → récolter ce nœud ;
// - sinon → nœud le plus proche (dans 30 m), nourriture prioritaire si elle manque.
function autoAssignNewWorker(game, u, b) {
  if (!game.players[u.owner]?.isAI && game.settings?.autoAssignWorkers === false) return;
  const tryNode = (cx, cz, radius) => {
    let best = null, bd = radius * radius;
    const p = game.players[u.owner];
    const preferFood = p && p.resources.food < 120;
    for (const n of game.resources) {
      if (n.amount <= 0 || !n.resType) continue;
      const d2 = (n.x - cx) * (n.x - cx) + (n.z - cz) * (n.z - cz);
      // léger bonus à la nourriture si elle manque
      const score = d2 * (preferFood && n.resType === 'food' ? 0.6 : 1);
      if (score < bd) { bd = score; best = n; }
    }
    return best;
  };
  let node = null;
  if (b.rally) node = tryNode(b.rally.x, b.rally.z, 7);
  if (!node) node = tryNode(u.x, u.z, 30);
  if (node) {
    u.order = { type: 'gather', nodeId: node.id, resType: node.resType };
    u.lastGather = { nodeId: node.id, resType: node.resType };
    u.path = findPath(game.map, game.occupied, u.x, u.z, node.x, node.z, false);
    u.pathIdx = 0;
    u.targetId = null;
    emit(game, 'worker_auto_assigned', { unitId: u.id, owner: u.owner, resType: node.resType });
  }
}

function spawnTrainedUnit(game, b, bDef, defId) {
  const def = defOf(game, b.factionId, defId);
  if (!def) return;
  // The rally point is a destination. Always leave through the building perimeter.
  const cx=b.rally?.x ?? game.map.w*game.map.tileSize/2;
  const cz=b.rally?.z ?? game.map.h*game.map.tileSize/2;
  const angle=Math.atan2(cz-b.z,cx-b.x);
  const radius=Math.max(b.wM,b.hM)/2+1.5;
  const pos=nearestFreeSpot(game,b.x+Math.cos(angle)*radius,b.z+Math.sin(angle)*radius);
  const u = makeUnit(game, b.owner, b.factionId, def, pos.x, pos.z);
  if (b.rally) {
    u.order = { type: 'move', x: b.rally.x, z: b.rally.z };
    const p = findPath(game.map, game.occupied, u.x, u.z, b.rally.x, b.rally.z, (def.tags || []).includes('flying'));
    u.path = p; u.pathIdx = 0;
  }
  // QoL : auto-affectation des ouvriers (écrase l'ordre de ralliement si un nœud est trouvé)
  if ((def.tags || []).includes('worker')) autoAssignNewWorker(game, u, b);
  emit(game, 'unit_trained', { unitId: u.id, buildingId: b.id, defId, owner: b.owner, x: u.x, z: u.z });
}

// Base mobile : empaqueter → se déplacer → dépaqueter
function updateMobileBase(game, b, def, dt) {
  const m = def.mobile;
  if (b.packTarget === 'pack') {
    b.packTimer += dt;
    if (b.packTimer >= m.packTime) {
      b.packed = true;
      b.packTarget = null;
      b.packTimer = 0;
      occupyBuilding(game, b, false); // libère les tuiles pendant le transport
      emit(game, 'base_packed', { buildingId: b.id, owner: b.owner, x: b.x, z: b.z });
    }
  } else if (b.packTarget === 'unpack') {
    b.packTimer += dt;
    if (b.packTimer >= m.packTime) {
      b.packed = false;
      b.packTarget = null;
      b.packTimer = 0;
      occupyBuilding(game, b, true); // réoccupe à la nouvelle position
      emit(game, 'base_unpacked', { buildingId: b.id, owner: b.owner, x: b.x, z: b.z });
    }
  }
  // déplacement pendant le transport (ligne droite, s'arrête si bloqué)
  if (b.packed && b.moveTarget) {
    const dx = b.moveTarget.x - b.x, dz = b.moveTarget.z - b.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.5) {
      b.moveTarget = null;
      emit(game, 'base_arrived', { buildingId: b.id, owner:b.owner, x: b.x, z: b.z });
    } else {
      const step = Math.min(d, m.speed * dt);
      const nx = b.x + (dx / d) * step, nz = b.z + (dz / d) * step;
      const ts = game.map.tileSize;
      const tx = Math.floor(nx / ts), tz = Math.floor(nz / ts);
      if (tx <= 0 || tz <= 0 || tx >= game.map.w - 1 || tz >= game.map.h - 1) {
        b.moveTarget = null;
        emit(game, 'base_blocked', { buildingId: b.id, owner:b.owner, x: b.x, z: b.z });
        return;
      }
      const i = tz * game.map.w + tx;
      const blockedByOther = game.occupied[i] && game.occupied[i] !== b.id;
      if (!game.map.blocked[i] && !blockedByOther) {
        b.x = nx; b.z = nz;
      } else {
        b.moveTarget = null;
        emit(game, 'base_blocked', { buildingId: b.id, owner:b.owner, x: b.x, z: b.z });
      }
    }
  }
}

export function updateProduction(game, dt) {
  for (const b of game.entities.values()) {
    if (b.type !== 'building' || b.dead) continue;
    const def = buildingDef(game, b);
    if (def.mobile) updateMobileBase(game, b, def, dt);
    if (b.built < 1 || b.packed) continue;
    if (b.queue.length > 0) {
      const job = b.queue[0];
      job.timeLeft -= dt;
      if (job.timeLeft <= 0) {
        b.queue.shift();
        spawnTrainedUnit(game, b, def, job.defId);
      }
    }
  }
}
