// État de partie + orchestration du tick. Pur (aucun DOM, aucun three).
// Déterministe : même seed + mêmes commandes → même déroule (objectif LAN/replay).

import { generateMap } from './mapgen.js';
import { loadMapM1 } from './mapM1.js';
import { Rng, hashSeed } from './rng.js';
import { SpatialHash } from './spatial.js';
import {
  resetIds, makeUnit, makeBuilding, defOf, buildingDef, unitDef, emit, findAnchor, dist,
} from './entity.js';
import { updateProduction } from './sim/production.js';
import { updateEconomy, computePop, nearestFreeSpot } from './sim/economy.js';
import { updateUnitOrder } from './sim/orders.js';
import { updateCombat } from './sim/combatTick.js';
import { updateCharge } from './sim/charge.js';
import { updateMorale } from './sim/morale.js';
import { separationPass } from './sim/movement.js';
import { execute } from './commands.js';
import { deploy } from './front.js';
import { updateAI } from './sim/ai.js';
import {
  initConvergence, updateConvergence, convergenceVictory, tiebreakAt35Min, TIEBREAK_TIME,
} from './sim/convergence.js';
import { cohesionSpeed } from './sim/formations.js';

export const DT = 0.1; // pas de simulation fixe : 10 Hz

function makePlayer(id, factionId, faction, isAI) {
  return {
    id,
    factionId,
    isAI,
    color: faction.color,
    accent: faction.accent,
    resources: { ...faction.startResources },
    popUsed: 0,
    popCap: 0,
    starved: false,
    starveTime: 0,
    desertTimer: 0,
    upkeepGoldPerMin: 0,
  };
}

function spawnStart(game, owner, spawn) {
  const p = game.players[owner];
  const faction = game.factions[p.factionId];
  const anchorDef = defOf(game, p.factionId, faction.anchor);
  // Ancre centrée sur le spawn
  const anchor = makeBuilding(game, owner, p.factionId, anchorDef, spawn.x, spawn.z, { complete: true });
  // unités de départ autour de l'ancre
  let i = 0;
  for (const s of (faction.startUnits || [])) {
    const def = defOf(game, p.factionId, s.defId);
    if (!def) continue;
    for (let k = 0; k < s.count; k++) {
      const ang = (i / 8) * Math.PI * 2;
      const r = Math.max(anchor.wM, anchor.hM) / 2 + 2.5;
      const pos = nearestFreeSpot(game, spawn.x + Math.cos(ang) * r, spawn.z + Math.sin(ang) * r);
      makeUnit(game, owner, p.factionId, def, pos.x, pos.z);
      i++;
    }
  }
  computePop(game, p);
  return anchor;
}

export function createGame({ seed, factions, playerFactionId, enemyFactionId, mapOpts = {}, front = false, difficulty = 1 }) {
  resetIds();
  // Carte canonique M1 si mapOpts.mapData est fourni (JSON pré-chargé hors core),
  // sinon carte procédurale historique.
  const map = mapOpts.mapData ? loadMapM1(mapOpts.mapData) : generateMap(seed, mapOpts);
  if (mapOpts.mapData && mapOpts.east) map.spawns.reverse();
  const game = {
    seed: String(seed),
    map,
    factions,
    time: 0,
    over: null,
    entities: new Map(),
    resources: map.resources.map(n => ({ ...n })),
    players: {},
    rng: new Rng((hashSeed(String(seed)) ^ 0x5bd1e995) >>> 0),
    events: [],
    occupied: new Uint8Array(map.w * map.h),
    spatial: new SpatialHash(8),
    respawnQueue: [],
    fog: {
      visible: new Uint8Array(map.w * map.h),
      explored: new Uint8Array(map.w * map.h),
    },
    factionMechanics: {},
    aiState: {},
    formations: new Map(), // phase 5 : groupes de formation (commandes.js)
    settings: { autoAssignWorkers: true }, // QoL : auto-affectation des nouveaux ouvriers
    popTimer: 0,
    fogTimer: 0,
    aiTimer: 0,
    mapOpts,
  };

  // Détection des mécaniques de faction (data-driven)
  for (const f of Object.values(factions)) {
    const all = [...f.buildings, ...f.units];
    const usesSupply = all.some(d =>
      (d.aura && d.aura.type === 'supply') || (d.aura2 && d.aura2.type === 'supply'));
    game.factionMechanics[f.id] = { supply: usesSupply };
  }

  game.players[1] = makePlayer(1, playerFactionId, factions[playerFactionId], false);
  game.players[2] = makePlayer(2, enemyFactionId, factions[enemyFactionId], true);

  spawnStart(game, 1, map.spawns[0]);
  spawnStart(game, 2, map.spawns[1]);
  initConvergence(game); // phase 5 : état des stèles / Convergence
  const opening = front && game.convergence.steles.length === 3;
  game.match = { front: opening, difficulty: [0,1,2].includes(difficulty) ? difficulty : 1 };
  if (opening) {
    const mid = game.convergence.steles[1];
    for (const p of Object.values(game.players)) {
      p.reserveAt = 25;
      for (let i=0;i<3;i++) {
        const unitIds = deploy(game,p,i,true);
        const flank=map.spawns[p.id-1].x<mid.x?2:0;
        const point=i===2?game.convergence.steles[flank]:mid;
        execute(game,{type:'attackMove',unitIds,x:point.x,z:point.z},p.id);
      }
    }
  }
  updateFog(game);
  emit(game, 'game_start', { seed: game.seed, map: { w: map.w, h: map.h } });
  return game;
}

export function updateFog(game) {
  // MVP : brouillard calculé pour le joueur 1 uniquement (l'IA ignore le fog)
  const { visible, explored } = game.fog;
  visible.fill(0);
  const ts = game.map.tileSize;
  for (const e of game.entities.values()) {
    if (e.owner !== 1 || e.dead) continue;
    if (e.type !== 'unit' && e.type !== 'building') continue; // projectiles exclus
    if (e.type === 'building' && e.built < 1) continue;
    const def = e.type === 'unit' ? unitDef(game, e) : buildingDef(game, e);
    if (!def) continue; // garde défensive : entité sans définition valide
    const vision = def.vision || 12;
    const cx = Math.floor(e.x / ts), cz = Math.floor(e.z / ts);
    const r = Math.ceil(vision / ts);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r * r) continue;
        const tx = cx + dx, tz = cz + dz;
        if (tx < 0 || tz < 0 || tx >= game.map.w || tz >= game.map.h) continue;
        const i = tz * game.map.w + tx;
        visible[i] = 1;
        explored[i] = 1;
      }
    }
  }
}

export function tick(game, dt = DT) {
  if (game.over) return;
  game.time += dt;

  // reconstruction du hash spatial
  game.spatial.clear();
  for (const e of game.entities.values()) {
    if (e.dead) continue;
    if (e.type === 'unit' || e.type === 'building') game.spatial.insert(e);
  }

  updateProduction(game, dt);
  updateEconomy(game, dt);

  updateFormationGroups(game, dt); // phase 5 : cohésion (plafonds de vitesse) AVANT les ordres

  for (const u of game.entities.values()) {
    if (u.type === 'unit' && !u.dead) updateUnitOrder(game, u, dt);
  }
  separationPass(game); // résolution symétrique des chevauchements (toutes unités)
  updateCharge(game, dt); // KI-06/07/08 : élan de charge, garde, chutes — AVANT le combat du tick

  updateCombat(game, dt);
  updateMorale(game, dt);
  updateConvergence(game, dt); // phase 5 : stèles / Convergence (lit routing + stealthActive)

  game.fogTimer -= dt;
  if (game.fogTimer <= 0) {
    game.fogTimer = 0.5;
    updateFog(game);
  }

  const ai = game.players[2];
  if (ai && ai.isAI && !game.over) {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0) {
      game.aiTimer = 2;
      try {
        updateAI(game, 2);
      } catch (err) {
        emit(game, 'ai_error', { message: String(err && err.message || err) });
      }
    }
  }

  // Phase 5 : conditions de victoire évaluées EN FIN DE TICK (01-REGLES.md) :
  // priorité destruction d'Ancrage > jauge de Convergence > chronomètre 35 min.
  checkVictory(game);
}

// Victoire (phase 5, 01-REGLES.md) : destruction d'Ancrage (simultanée = nul),
// puis objectif de Convergence (240 s), puis départage à 35 min (secondes de
// Convergence, puis fraction de PV d'Ancrage, puis nul).
function checkVictory(game) {
  if (game.over) return;
  const a1 = findAnchor(game, 1);
  const a2 = findAnchor(game, 2);
  const finish = (winner, reason) => {
    game.over = { winner, loser: winner === 1 ? 2 : (winner === 2 ? 1 : 0), reason, time: game.time };
    emit(game, 'game_over', game.over);
  };
  if (!a1 && !a2) { finish(0, 'anchor_simultaneous'); return; } // destruction simultanée = nul
  if (!a1) { finish(2, 'anchor_destroyed'); return; }
  if (!a2) { finish(1, 'anchor_destroyed'); return; }
  const v = convergenceVictory(game);
  if (v.winner) { finish(v.winner, 'convergence'); return; }
  if (game.time >= TIEBREAK_TIME) {
    const t = tiebreakAt35Min(game);
    finish(t.winner, 'tiebreak_35min_' + t.reason);
  }
}

// Cohésion de formation (phase 5) : pendant qu'une unité n'a pas rejoint son
// slot, sa vitesse est plafonnée à celle du plus lent du groupe (cohesionSpeed).
// Appelé AVANT la boucle d'ordres pour que movement.js lise le plafond du tick.
function updateFormationGroups(game, dt) {
  if (!game.formations || game.formations.size === 0) return;
  for (const [gid, st] of game.formations) {
    const members = st.unitIds
      .map(id => game.entities.get(id))
      .filter(u => u && !u.dead && u.type === 'unit');
    if (!members.length) { game.formations.delete(gid); continue; }
    if (!st.cohesive) {
      for (const u of members) u.cohesionSpeedCap = 0;
      continue;
    }
    const cap = cohesionSpeed(members, (u) => unitDef(game, u));
    for (const u of members) {
      const slot = (st.slots || []).find(s => s.unitId === u.id);
      if (!slot) { u.cohesionSpeedCap = 0; continue; }
      const d = Math.hypot(u.x - slot.x, u.z - slot.z);
      u.cohesionSpeedCap = d > 0.3 ? cap : 0; // arrivé au slot → vitesse individuelle
    }
  }
}

// ---- Helpers de requête (utilisés par le rendu, l'UI, l'IA, les tests) ----

export function getEntity(game, id) { return game.entities.get(id); }

export function entitiesOf(game, owner, type = null) {
  const out = [];
  for (const e of game.entities.values()) {
    if (e.dead || e.owner !== owner) continue;
    if (type && e.type !== type) continue;
    out.push(e);
  }
  return out;
}

export function myUnits(game, owner) { return entitiesOf(game, owner, 'unit'); }
export function myBuildings(game, owner) { return entitiesOf(game, owner, 'building'); }

export function anchorOf(game, owner) { return findAnchor(game, owner); }

// Snapshot sérialisable (debug, futur LAN). Strip les références `def`.
export function serialize(game) {
  const entities = [];
  for (const e of game.entities.values()) {
    const { def, ...rest } = e;
    entities.push(rest);
  }
  return JSON.stringify({
    seed: game.seed,
    time: game.time,
    over: game.over,
    players: game.players,
    entities,
    resources: game.resources,
    respawnQueue: game.respawnQueue,
  });
}
