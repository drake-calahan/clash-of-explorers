// Mouvement des unités : suivi de chemin, vitesse modulée par terrain/pente/supply,
// séparation locale, collision avec les bâtiments. Pur.

import { altAt, biomeAt, BIOME } from '../mapgen.js';
import { findPath } from '../pathfinding.js';
import { movementSpeed, BIOME_SPEED } from '../combat.js';
import { unitDef, dist } from '../entity.js';
import { CHARGE_SPEED_BONUS } from './charge.js';

export function isFlying(def) { return (def.tags || []).includes('flying'); }

// Facteur de pente : monte = ralentit
export function slopeFactorAt(game, x, z, tx, tz) {
  const a0 = altAt(game.map, x, z);
  const a1 = altAt(game.map, tx, tz);
  const d = a1 - a0;
  if (d > 0.4) return Math.max(0.45, 1 - d * 0.25);
  if (d < -0.4) return 1.05; // descente légèrement plus rapide
  return 1;
}

// Avance l'unité le long de son chemin. Retourne true si arrivée au bout.
export function updateMovement(game, u, dt) {
  const def = unitDef(game, u);
  // KI-08 : pendant la chute et le relevé, pas de déplacement (l'ordre et le
  // chemin sont conservés : l'unité reprend après s'être relevée).
  if (u.fallen > 0 || u.gettingUp > 0) return false;
  if (!u.path || u.pathIdx >= u.path.length) return true;
  const flying = isFlying(def);
  const wp = u.path[u.pathIdx];
  const biome = biomeAt(game.map, u.x, u.z);
  const biomeFactor = flying ? 1 : (BIOME_SPEED[biome] ?? 1);
  const slope = flying ? 1 : slopeFactorAt(game, u.x, u.z, wp.x, wp.z);
  const player = game.players[u.owner];
  // KI-06 : élan de charge — +20 % sur la vitesse de base, AVANT les
  // modificateurs de terrain (biome, pente, supply…).
  const baseSpeed = u.chargeReady ? def.speed * CHARGE_SPEED_BONUS : def.speed;
  const speed = movementSpeed(baseSpeed, {
    biomeFactor, slopeFactor: slope,
    supplied: u.supplied,
    routing: u.routing > 0,
    speedAura: u.speedAuraBonus || 0,
    starved: player && player.starved,
  });
  // Phase 5 : cohésion de formation — le groupe avance à la vitesse du plus
  // lent tant que l'unité n'a pas rejoint son slot (plafond posé par le hook
  // updateFormationGroups de game.js ; 0 = pas de plafond).
  const effectiveSpeed = u.cohesionSpeedCap ? Math.min(speed, u.cohesionSpeedCap) : speed;
  const dx = wp.x - u.x, dz = wp.z - u.z;
  const d = Math.hypot(dx, dz);
  const step = effectiveSpeed * dt;
  if (d <= step + 0.05) {
    u.chargeDist += d;
    u.x = wp.x; u.z = wp.z;
    u.pathIdx++;
  } else {
    u.x += (dx / d) * step;
    u.z += (dz / d) * step;
    u.chargeDist += step;
    u.facing = Math.atan2(dx, dz);
  }
  if (!flying) {
    resolveBuildingCollision(game, u);
  }
  // bornage carte
  const W = game.map.w * game.map.tileSize, H = game.map.h * game.map.tileSize;
  u.x = Math.max(0.5, Math.min(W - 0.5, u.x));
  u.z = Math.max(0.5, Math.min(H - 0.5, u.z));
  return u.pathIdx >= u.path.length;
}

// Séparation douce entre unités proches — REMPLACÉE par separationPass (symétrique,
// appelée à chaque tick dans game.tick). Conservée pour référence.
function applySeparation(game, u, dt) {
  const def = unitDef(game, u);
  const r = def.radius || 0.45;
  const near = game.spatial.queryCircle(u.x, u.z, r * 2 + 0.6, o =>
    o.type === 'unit' && o.id !== u.id && !o.dead);
  for (const o of near) {
    const oDef = unitDef(game, o);
    const minD = r + (oDef.radius || 0.45);
    const dx = u.x - o.x, dz = u.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.0001 && d < minD) {
      const push = (minD - d) * 0.5;
      u.x += (dx / d) * push;
      u.z += (dz / d) * push;
    }
  }
}

// Passe de séparation SYMÉTRIQUE pour toutes les unités (y compris idle) :
// sans cela, une unité immobile au milieu d'un chemin agit comme un mur et
// bloque indéfiniment celles qui passent (équilibre poussée/pas).
// Chaque paire n'est traitée qu'une fois (o.id > u.id), poussée max bornée.
export function separationPass(game) {
  const MAX_PUSH = 0.35; // mètres par tick max
  for (const u of game.entities.values()) {
    if (u.type !== 'unit' || u.dead) continue;
    const uDef = unitDef(game, u);
    if ((uDef.tags || []).includes('flying')) continue;
    const rU = uDef.radius || 0.45;
    const near = game.spatial.queryCircle(u.x, u.z, rU * 2 + 1.2, o =>
      o.type === 'unit' && o.id > u.id && !o.dead);
    for (const o of near) {
      const oDef = unitDef(game, o);
      if ((oDef.tags || []).includes('flying')) continue;
      const minD = rU + (oDef.radius || 0.45);
      let dx = u.x - o.x, dz = u.z - o.z;
      let d = Math.hypot(dx, dz);
      if (d >= minD) continue;
      if (d < 0.0001) { dx = 0.01; dz = 0; d = 0.01; }
      const overlap = Math.min(MAX_PUSH * 2, minD - d);
      const push = overlap / 2;
      u.x += (dx / d) * push;
      u.z += (dz / d) * push;
      o.x -= (dx / d) * push;
      o.z -= (dz / d) * push;
    }
  }
}

// Empêche une unité de rester dans l'empreinte d'un bâtiment
function resolveBuildingCollision(game, u) {
  const ts = game.map.tileSize;
  const tx = Math.floor(u.x / ts), tz = Math.floor(u.z / ts);
  if (tx < 0 || tz < 0 || tx >= game.map.w || tz >= game.map.h) return;
  const occ = game.occupied[tz * game.map.w + tx];
  if (!occ) return;
  const b = game.entities.get(occ);
  if (!b || b.type !== 'building') return;
  // point le plus proche hors de l'empreinte
  const halfW = b.wM / 2, halfH = b.hM / 2;
  const cx = Math.max(b.x - halfW, Math.min(b.x + halfW, u.x));
  const cz = Math.max(b.z - halfH, Math.min(b.z + halfH, u.z));
  let dx = u.x - cx, dz = u.z - cz;
  let d = Math.hypot(dx, dz);
  if (d < 0.001) { dx = u.x - b.x; dz = u.z - b.z; d = Math.hypot(dx, dz) || 1; }
  const push = 0.6;
  u.x = cx + (dx / d) * (push + 0.3);
  u.z = cz + (dz / d) * (push + 0.3);
}

// Recalcule un chemin vers (x,z) et le stocke sur l'unité.
// allowBlockedGoal : voir findPath (approches d'attaque sur bâtiments).
export function setPath(game, u, x, z, allowBlockedGoal = false) {
  const def = unitDef(game, u);
  const p = findPath(game.map, game.occupied, u.x, u.z, x, z, isFlying(def), allowBlockedGoal);
  u.path = p;
  u.pathIdx = 0;
  return p !== null;
}

export { dist };
