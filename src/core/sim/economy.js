// Économie niveau joueur : production passive des bâtiments, raffinage brut→finais,
// entretien (upkeep) et désertion, population, fuite du gibier, file de respawn.
// Pur. Spéc : docs/ECONOMY.md.

import {
  unitDef, buildingDef, defOf, emit, findAnchor, makeUnit, killEntity, dist,
} from '../entity.js';
import { nearestFreeTile } from '../pathfinding.js';

export function queuedPopulation(game,p) {
  let total=0;
  for(const b of game.entities.values()) if(b.owner===p.id && b.type==='building'&&!b.dead)
    total+=b.queue.reduce((sum,j)=>sum+(j.pop||0),0);
  return total;
}

export function computePop(game, p) {
  let used = 0, cap = 0;
  for (const e of game.entities.values()) {
    if (e.dead || e.owner !== p.id) continue;
    if (e.type === 'unit') {
      const def = unitDef(game, e);
      used += def.pop || 1;
    } else if (e.type === 'building' && e.built >= 1) {
      const def = buildingDef(game, e);
      cap += def.popCap || 0;
    }
  }
  p.popUsed = used;
  p.popCap = cap + (game.match?.front ? 30 : 0);
}

// Place une unité sur une tuile libre proche de (x,z)
export function nearestFreeSpot(game, x, z, maxRTiles = 6) {
  const ts = game.map.tileSize;
  const tx = Math.floor(x / ts), tz = Math.floor(z / ts);
  const free = nearestFreeTile(game.map, game.occupied, tx, tz, maxRTiles, false);
  if (!free) return { x, z };
  return { x: (free.tx + 0.5) * ts, z: (free.tz + 0.5) * ts };
}

function desertOne(game, p) {
  const candidates = [];
  for (const e of game.entities.values()) {
    if (e.type !== 'unit' || e.owner !== p.id || e.dead) continue;
    const def = unitDef(game, e);
    if ((def.tags || []).includes('worker')) continue;
    candidates.push(e);
  }
  if (candidates.length === 0) return;
  const u = candidates[game.rng.int(0, candidates.length - 1)];
  emit(game, 'desertion', { unitId: u.id, owner: p.id, x: u.x, z: u.z, defId: u.defId });
  killEntity(game, u, null);
}

function updateAnimals(game, dt) {
  const ts = game.map.tileSize;
  for (const n of game.resources) {
    if (!n.animal || !n.fleeTimer || n.fleeTimer <= 0 || n.amount <= 0) continue;
    n.fleeTimer -= dt;
    const dx = n.x - n.fleeFromX, dz = n.z - n.fleeFromZ;
    const d = Math.hypot(dx, dz) || 1;
    const speed = 3.2;
    const nx = n.x + (dx / d) * speed * dt;
    const nz = n.z + (dz / d) * speed * dt;
    const tx = Math.floor(nx / ts), tz = Math.floor(nz / ts);
    if (tx > 0 && tz > 0 && tx < game.map.w - 1 && tz < game.map.h - 1 && !game.map.blocked[tz * game.map.w + tx]) {
      n.x = nx; n.z = nz;
    } else {
      n.fleeTimer = 0;
    }
  }
}

export function updateEconomy(game, dt) {
  // Production passive + raffinage des bâtiments terminés
  for (const b of game.entities.values()) {
    if (b.type !== 'building' || b.dead || b.built < 1 || b.packed) continue;
    const def = buildingDef(game, b);
    const player = game.players[b.owner];
    if (!player) continue;
    if (def.produces) {
      player.resources[def.produces.resource] += def.produces.rate * dt;
    }
    if (def.refines) {
      const r = def.refines;
      b.refineAcc = (b.refineAcc || 0) + r.rate * dt;
      let guard = 0;
      while (b.refineAcc >= 1 && guard++ < 10) {
        if (player.resources[r.input] >= r.ratio) {
          player.resources[r.input] -= r.ratio;
          player.resources[r.output] += 1;
          b.refineAcc -= 1;
          emit(game, 'refined', { buildingId: b.id, output: r.output, owner: b.owner, x: b.x, z: b.z });
        } else {
          b.refineAcc = Math.min(b.refineAcc, 1);
          break;
        }
      }
    }
  }

  // Entretien (upkeep) — data-driven : toute unité avec `upkeep` en consomme
  for (const p of Object.values(game.players)) {
    let goldUp = 0, foodUp = 0;
    for (const e of game.entities.values()) {
      if (e.type !== 'unit' || e.owner !== p.id || e.dead) continue;
      const def = unitDef(game, e);
      if (def.upkeep) {
        goldUp += def.upkeep.gold || 0;
        foodUp += def.upkeep.food || 0;
      }
    }
    p.upkeepGoldPerMin = goldUp;
    if (goldUp > 0 || foodUp > 0) {
      p.resources.gold = Math.max(0, p.resources.gold - (goldUp / 60) * dt);
      p.resources.food = Math.max(0, p.resources.food - (foodUp / 60) * dt);
      const short = (goldUp > 0 && p.resources.gold <= 0.001) || (foodUp > 0 && p.resources.food <= 0.001);
      if (short) {
        p.starved = true;
        p.starveTime = (p.starveTime || 0) + dt;
        if (p.starveTime > 60) {
          p.desertTimer = (p.desertTimer || 0) + dt;
          if (p.desertTimer >= 5) { p.desertTimer = 0; desertOne(game, p); }
        }
      } else {
        p.starved = false;
        p.starveTime = 0;
      }
    } else {
      p.starved = false;
      p.starveTime = 0;
    }
  }

  // Population (1×/s)
  game.popTimer = (game.popTimer || 0) - dt;
  if (game.popTimer <= 0) {
    game.popTimer = 1;
    for (const p of Object.values(game.players)) computePop(game, p);
  }

  updateAnimals(game, dt);

  // File de respawn (Immortels)
  for (let i = game.respawnQueue.length - 1; i >= 0; i--) {
    const r = game.respawnQueue[i];
    r.time -= dt;
    if (r.time <= 0) {
      const anchor = findAnchor(game, r.owner);
      const def = defOf(game, r.factionId, r.defId);
      if (anchor && def) {
        const pos = nearestFreeSpot(game, anchor.x + 4, anchor.z + 4);
        const u = makeUnit(game, r.owner, r.factionId, def, pos.x, pos.z);
        u.hp = Math.max(1, Math.round(def.hp * r.hpPct));
        u.respawnUsed = true;
        if(r.company!==undefined) u.company=r.company;
        emit(game, 'respawn', { unitId: u.id, owner: r.owner, defId: r.defId, x: u.x, z: u.z });
      }
      game.respawnQueue.splice(i, 1);
    }
  }
}
