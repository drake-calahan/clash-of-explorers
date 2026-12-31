// IA adverse (solo). Crédible sans être parfaite : économie -> armée -> vagues
// d'attaque. Utilise la MÊME API de commandes que le joueur (fair-play).
// Appelée toutes les 2 s par game.tick. Pur.

import { execute, canAfford, hasCompletedBuilding } from '../commands.js';
import {
  defOf, unitDef, buildingDef, findAnchor, dist, buildingTilesFree, nearWater, emit,
} from '../entity.js';

function costSum(cost) {
  return (cost.food || 0) + (cost.wood || 0) + (cost.iron || 0) * 2 + (cost.gold || 0) * 2;
}

function aiState(game, playerId) {
  if (!game.aiState) game.aiState = {};
  if (!game.aiState[playerId]) {
    game.aiState[playerId] = {
      builtCounts: {},
      lastAttack: -999,
      wave: 0,
      buildAttempts: 0,
    };
  }
  return game.aiState[playerId];
}

function myEntities(game, playerId, type) {
  const out = [];
  for (const e of game.entities.values()) {
    if (!e.dead && e.owner === playerId && e.type === type) out.push(e);
  }
  return out;
}

// Assigne un ouvrier à une ressource précise (nœud le plus proche)
function assignWorkerTo(game, p, w, resType) {
  let best = null, bd = Infinity;
  for (const n of game.resources) {
    if (n.resType !== resType || n.amount <= 0) continue;
    const d = dist(w.x, w.z, n.x, n.z);
    if (d < bd) { bd = d; best = n; }
  }
  if (!best) return false;
  const res = execute(game, { type: 'gather', unitIds: [w.id], nodeId: best.id }, p.id);
  return res.ok;
}

// Besoins en ouvriers selon les bâtiments présents
function workerDesires(game, p, workers, buildings) {
  const hasIronRef = buildings.some(b => b.built >= 1 && (buildingDef(game, b).refines || {}).input === 'ironOre');
  const hasGoldRef = buildings.some(b => b.built >= 1 && (buildingDef(game, b).refines || {}).input === 'goldOre');
  const total = Math.max(1, workers.length);
  return {
    food: Math.max(2, Math.round(total * 0.3)),
    wood: Math.max(2, Math.round(total * 0.45)),
    ironOre: hasIronRef ? Math.max(1, Math.round(total * 0.15)) : 0,
    goldOre: hasGoldRef ? Math.max(1, Math.round(total * 0.1)) : 0,
  };
}

function countWorkersByRes(game, p, workers) {
  const counts = { food: 0, wood: 0, ironOre: 0, goldOre: 0 };
  const byRes = { food: [], wood: [], ironOre: [], goldOre: [] };
  for (const w of workers) {
    const res = (w.order && w.order.resType) || (w.carry && w.carry.res);
    if (res && counts[res] !== undefined) { counts[res]++; byRes[res].push(w); }
  }
  return { counts, byRes };
}

// Assigne un ouvrier idle à la ressource au plus grand déficit
function assignWorker(game, p, w, buildings, workers) {
  const desired = workerDesires(game, p, workers, buildings);
  const { counts } = countWorkersByRes(game, p, workers);
  const order = ['wood', 'food', 'ironOre', 'goldOre']
    .filter(r => desired[r] > 0)
    .sort((a, b) => (desired[b] - counts[b]) - (desired[a] - counts[a]));
  for (const res of order) {
    if (counts[res] >= desired[res]) continue;
    if (assignWorkerTo(game, p, w, res)) return;
  }
  // repli : n'importe quelle ressource disponible
  for (const res of ['food', 'wood', 'ironOre', 'goldOre']) {
    if (assignWorkerTo(game, p, w, res)) return;
  }
}

// Rééquilibre périodiquement les ouvriers entre ressources (évite la famine de bois)
function rebalanceWorkers(game, p, workers, buildings) {
  const desired = workerDesires(game, p, workers, buildings);
  const { counts, byRes } = countWorkersByRes(game, p, workers);
  for (const res of Object.keys(desired)) {
    let guard = 0;
    while (counts[res] > desired[res] && guard++ < 20) {
      const need = Object.keys(desired)
        .filter(r => counts[r] < desired[r])
        .sort((a, b) => (desired[b] - counts[b]) - (desired[a] - counts[a]))[0];
      if (!need) break;
      const w = byRes[res].pop();
      if (!w) break;
      if (assignWorkerTo(game, p, w, need)) {
        counts[res]--;
        counts[need]++;
        byRes[need].push(w);
      } else break;
    }
  }
}

// Séquence de construction désirée, dérivée des données de la faction
function desiredSequence(faction) {
  const foodB = faction.buildings.find(b => b.produces && b.produces.resource === 'food');
  const houseB = faction.buildings.find(b => (b.popCap || 0) > 0 && (b.tags || []).includes('house'));
  const barracksB = faction.buildings.find(b =>
    (b.trains || []).some(t => {
      const u = faction.units.find(x => x.id === t);
      return u && !(u.tags || []).includes('worker') && !(u.tags || []).includes('elite');
    }));
  const ironRef = faction.buildings.find(b => b.refines && b.refines.input === 'ironOre');
  const goldRef = faction.buildings.find(b => b.refines && b.refines.input === 'goldOre');
  const towerB = faction.buildings.find(b => b.attack && !b.isAnchor);
  const seq = [
    { def: foodB, count: 1 },
    { def: houseB, count: 1 },
    { def: barracksB, count: 1 },
    { def: foodB, count: 2 },
    { def: houseB, count: 2 },
    { def: ironRef, count: 1 },
    { def: goldRef, count: 1 },
    { def: houseB, count: 3 },
    { def: towerB, count: 2 },
  ];
  // bâtiments de production avancée (élites, siège, soutien)
  for (const b of faction.buildings) {
    if (b.isAnchor || (b.tags || []).includes('wall' || 'house')) continue;
    if (seq.some(s => s.def === b)) continue;
    if ((b.trains || []).length > 0) seq.push({ def: b, count: 1 });
  }
  return seq.filter(s => s.def);
}

function tryBuild(game, p, faction, def, workers, anchor) {
  if (!canAfford(p, def.cost)) return false;
  for (const r of def.requires || []) {
    if (!hasCompletedBuilding(game, p.id, r)) return false;
  }
  const worker = workers.find(w => !w.order) || workers[0];
  if (!worker) return false;
  const ts = game.map.tileSize;
  for (let attempt = 0; attempt < 24; attempt++) {
    const ang = game.rng.float() * Math.PI * 2;
    const r = 8 + game.rng.float() * 14;
    const x = anchor.x + Math.cos(ang) * r;
    const z = anchor.z + Math.sin(ang) * r;
    if (x < 4 || z < 4 || x > game.map.w * ts - 4 || z > game.map.h * ts - 4) continue;
    if (!buildingTilesFree(game, def, x, z)) continue;
    if (def.nearWater && !nearWater(game, x, z, 8)) continue;
    const res = execute(game, { type: 'build', unitIds: [worker.id], defId: def.id, x, z }, p.id);
    if (res.ok) return true;
  }
  return false;
}

function updateBuildOrder(game, p, faction, buildings, workers, anchor, ai) {
  const underConstruction = buildings.some(b => b.built < 1);
  if (underConstruction) return;
  const seq = desiredSequence(faction);
  for (const item of seq) {
    const built = buildings.filter(b => b.defId === item.def.id && b.built >= 1).length
      + buildings.filter(b => b.defId === item.def.id && b.built < 1).length;
    const count = ai.builtCounts[item.def.id] || 0;
    if (count >= item.count) continue;
    if (built >= item.count) { ai.builtCounts[item.def.id] = item.count; continue; }
    if (tryBuild(game, p, faction, item.def, workers, anchor)) {
      ai.builtCounts[item.def.id] = count + 1;
    }
    return; // une construction à la fois
  }
}

function produceArmy(game, p, faction, buildings) {
  for (const b of buildings) {
    if (b.built < 1 || b.packed || b.queue.length > 0) continue;
    const bDef = buildingDef(game, b);
    if (!(bDef.trains || []).length) continue;
    if (b.defId === faction.anchor) continue; // l'ancre ne produit que les ouvriers (géré ailleurs)
    // unité la plus chère affordable (élite d'abord)
    const options = bDef.trains
      .map(id => defOf(game, p.factionId, id))
      .filter(u => u && canAfford(p, u.cost))
      .filter(u => (u.requires || []).every(r => hasCompletedBuilding(game, p.id, r)))
      .sort((a, b2) => costSum(b2.cost) - costSum(a.cost));
    if (options.length === 0) continue;
    execute(game, { type: 'train', buildingId: b.id, defId: options[0].id }, p.id);
  }
}

function updateAttack(game, p, army, enemyAnchor, ai) {
  if (!enemyAnchor) return;
  const armyValue = army.reduce((s, u) => s + costSum(unitDef(game, u).cost), 0);
  const threshold = 250 + game.time * 0.5;
  if (army.length >= 4 && armyValue >= threshold && game.time - ai.lastAttack > 30) {
    ai.lastAttack = game.time;
    ai.wave++;
    const shuffled = army.slice().sort(() => game.rng.float() - 0.5);
    const attackers = shuffled.slice(0, Math.max(4, Math.ceil(army.length * 0.7)));
    execute(game, {
      type: 'attackMove',
      unitIds: attackers.map(u => u.id),
      x: enemyAnchor.x, z: enemyAnchor.z,
    }, p.id);
    emit(game, 'ai_wave', { owner: p.id, wave: ai.wave, size: attackers.length });
  }
}

function updateDefense(game, p, army, anchor) {
  const threats = [];
  for (const e of game.entities.values()) {
    if (e.dead || e.owner === p.id || e.owner === 0) continue;
    if (e.type !== 'unit') continue;
    if (dist(e.x, e.z, anchor.x, anchor.z) < 35) threats.push(e);
  }
  if (threats.length === 0) return;
  const defenders = army.filter(u => !u.order || (u.order.type === 'move' && dist(u.x, u.z, anchor.x, anchor.z) > 40));
  if (defenders.length === 0) return;
  const t = threats[0];
  execute(game, { type: 'attack', unitIds: defenders.map(u => u.id), targetId: t.id }, p.id);
}

export function updateAI(game, playerId) {
  const p = game.players[playerId];
  if (!p || game.over) return;
  const faction = game.factions[p.factionId];
  const ai = aiState(game, playerId);
  const units = myEntities(game, playerId, 'unit');
  const buildings = myEntities(game, playerId, 'building');
  const anchor = findAnchor(game, playerId);
  if (!anchor) return;
  const enemyAnchor = findAnchor(game, playerId === 1 ? 2 : 1);

  const workers = units.filter(u => (unitDef(game, u).tags || []).includes('worker'));
  const army = units.filter(u => !(unitDef(game, u).tags || []).includes('worker'));

  // 1. production d'ouvriers (via l'Ancrage)
  const workerDef = faction.units.find(u =>
    (u.tags || []).includes('worker') && (u.trainsAt || []).includes(faction.anchor));
  const targetWorkers = 14;
  if (workerDef && workers.length < targetWorkers && anchor.queue.length === 0 && anchor.built >= 1 && !anchor.packed) {
    execute(game, { type: 'train', buildingId: anchor.id, defId: workerDef.id }, playerId);
  }

  // 2. assignment des ouvriers idle + rééquilibrage périodique
  for (const w of workers) {
    if (!w.order) assignWorker(game, p, w, buildings, workers);
  }
  rebalanceWorkers(game, p, workers, buildings);

  // 3. construction
  updateBuildOrder(game, p, faction, buildings, workers, anchor, ai);

  // 4. production militaire
  produceArmy(game, p, faction, buildings);

  // 5. attaque / défense
  updateAttack(game, p, army, enemyAnchor, ai);
  updateDefense(game, p, army, anchor);
}
