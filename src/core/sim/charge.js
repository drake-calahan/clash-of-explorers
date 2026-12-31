// Élan de charge (KI-06), arrêt de pique / brace (KI-07) et chutes (KI-08).
// Slice « règles » phase 2e — simulation pure, déterministe 10 Hz, aucun tirage RNG
// (le déterminisme des scénarios existants est préservé : mêmes seeds → mêmes résultats).
//
// Points d'accroche (unique et minimal) :
//   - updateCharge(game, dt) : appelé dans game.tick() après separationPass et
//     AVANT updateCombat. Mesure le déplacement réel par tick, fait vivre les
//     compteurs d'élan / de garde et décrémente tous les timers de la slice
//     (chargeCd, braceRiposteCd, fallen, gettingUp, fallImmune, interrupted).
//   - chargeContact(game, u, def, t) : appelé en tête de doAttack (combatTick.js),
//     AVANT le calcul des dégâts, au moment où un coup corps-à-corps est résolu.
//
// Note : l'accumulateur d'élan utilise un champ dédié (u.chargeRunDist) et non
// u.chargeDist, déjà utilisé par la mécanique de charge historique (×2 dégâts au
//-delà de 5 m, remis à zéro après chaque attaque dans combatTick.js). Écrire dans
// u.chargeDist casserait ce comportement existant.

import { BIOME } from '../mapgen.js';
import { TERRAIN } from '../mapM1.js';
import {
  unitDef, emit, applyDamage, dist, altOf, effectiveRange,
} from '../entity.js';
import { chargeForbidden } from './moraleDetails.js';

export const CHARGE_RUN_M = 8;                    // mètres consécutifs pour être « lancée »
export const CHARGE_SPEED_PCT = 0.85;             // fraction minimale de la vitesse nominale
export const CHARGE_TURN_MAX = 25 * Math.PI / 180; // virage cumulé max sur la course
export const CHARGE_SPEED_BONUS = 1.2;            // +20 % de vitesse tant que chargeReady
export const CHARGE_CD = 12;                      // recharge après perte ou contact (s)
export const BRACE_TIME = 1.2;                    // immobilité requise pour la garde (s)
export const BRACE_TURN_MAX = 15 * Math.PI / 180; // rotation cumulée qui rompt la garde
export const BRACE_ARC_COS = Math.cos(50 * Math.PI / 180); // demi-angle frontal de garde
export const BRACE_RIPOSTE_MULT = 1.5;            // riposte perforante ×1,5 dégâts de base
export const BRACE_RIPOSTE_CD = 1;                // une riposte spéciale par seconde (s)
export const FALL_TIME = 1.2;                     // durée de chute (s)
export const GETUP_TIME = 0.8;                    // durée de relevé (s)
export const FALL_IMMUNE = 6;                     // immunité au contrôle forcé (s)
export const INTERRUPT_TIME = 0.3;                // durée d'interruption (s)
export const FALL_RECUL_M = 1.5;                  // recul en cas de chute (m)
export const INTERRUPT_RECUL_M = 0.6;             // recul en cas d'interruption (m)

// Déplacement en dessous duquel l'unité est considérée immobile (m/tick, soit
// 0,2 m/s à 10 Hz — sous le plancher de vitesse de 0,4 m/s de movementSpeed).
const MOVE_EPS = 0.02;
const EPS = 1e-9;

// Case de gué : terrain fin M1 si présent, sinon biome sable (cartes procédurales).
export function isFordTile(map, tx, tz) {
  if (tx < 0 || tz < 0 || tx >= map.w || tz >= map.h) return false;
  const i = tz * map.w + tx;
  return map.terrain ? map.terrain[i] === TERRAIN.FORD : map.biome[i] === BIOME.SAND;
}

// Masse d'une unité : def.mass explicite, sinon défaut par armorClass.
export function massOf(def) {
  if (def && def.mass !== undefined) return def.mass;
  switch (def && def.armorClass) {
    case 'light': return 1;
    case 'medium': return 2;
    case 'heavy': return 3;
    case 'beast': return 2;
    default: return 2;
  }
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Décrémente un timer en le calant exactement à 0 (évite les résidus flottants
// qui maintiendraient les gardes `> 0` actives indéfiniment).
function decTimer(u, field, dt) {
  if (u[field] > 0) {
    u[field] -= dt;
    if (u[field] <= EPS) u[field] = 0;
  }
}

function resetChargeRun(u) {
  u.chargeRunDist = 0;
  u.chargeTurn = 0;
  u.chargeDir = null;
}

// Perte de l'élan : reset des compteurs + recharge 12 s + event (si élan détenu).
function loseCharge(game, u, reason) {
  const held = u.chargeReady || u.chargeRunDist > 0;
  u.chargeReady = false;
  resetChargeRun(u);
  if (!held) return;
  u.chargeCd = CHARGE_CD;
  emit(game, 'charge_lost', { id: u.id, x: u.x, z: u.z, reason });
}

// Ennemi vivant à portée de corps-à-corps : l'arrêt n'est pas « volontaire »,
// le premier contact consommera l'élan au prochain coup porté.
function engagedInMelee(game, u, def) {
  const t = u.targetId ? game.entities.get(u.targetId) : null;
  if (!t || t.dead || t.owner === u.owner || t.owner === 0) return false;
  const range = effectiveRange(game, u, def, t);
  return dist(u.x, u.z, t.x, t.z) <= range + 0.5;
}

// KI-06 : accumulation et perte de l'élan pour une unité taguée 'cavalry'.
function updateChargeRun(game, u, def, dt, step, moving, dx, dz) {
  const map = game.map;
  const ts = map.tileSize;
  const onFord = isFordTile(map, Math.floor(u.x / ts), Math.floor(u.z / ts));

  // Gué : perte immédiate, et pas d'accumulation sur une case de gué.
  if (onFord) {
    if (u.chargeReady || u.chargeRunDist > 0) loseCharge(game, u, 'ford');
    return;
  }

  // Virage cumulé sur la course (direction du déplacement réel, pas le facing).
  if (moving) {
    const dir = Math.atan2(dx, dz);
    const runActive = u.chargeReady || u.chargeRunDist > 0;
    if (runActive && u.chargeDir !== null && u.chargeDir !== undefined) {
      u.chargeTurn += Math.abs(angDiff(dir, u.chargeDir));
      if (u.chargeTurn > CHARGE_TURN_MAX) {
        loseCharge(game, u, 'turn');
        return;
      }
    }
    u.chargeDir = dir;
  }

  // Arrêt : perte, sauf si l'unité est engagée au corps-à-corps (le contact
  // consommera l'élan au prochain coup porté).
  if (!moving && (u.chargeReady || u.chargeRunDist > 0) && !engagedInMelee(game, u, def)) {
    loseCharge(game, u, 'stop');
    return;
  }

  if (u.chargeReady) return;  // élan actif : plus d'accumulation
  if (u.chargeCd > 0) return; // recharge en cours : l'élan ne se reconstitue pas
  if (!moving) return;

  // Accumulation : vitesse instantanée ≥ 85 % de la vitesse nominale.
  const instSpeed = step / dt;
  if (instSpeed + EPS < CHARGE_SPEED_PCT * def.speed) {
    // Sous le seuil (forêt, pente, hors ravitaillement…) : série rompue.
    // Reset silencieux : l'élan n'était pas encore acquis (pas d'event).
    resetChargeRun(u);
    return;
  }
  if (u.chargeRunDist === 0) u.chargeTurn = 0; // nouvelle fenêtre de 8 m
  u.chargeRunDist += step;
  if (u.chargeRunDist >= CHARGE_RUN_M && u.chargeTurn <= CHARGE_TURN_MAX) {
    // Phase 5 (01-REGLES.md) : charge interdite sous 30 % de moral.
    if (chargeForbidden(u.morale, u.moraleMax)) { resetChargeRun(u); return; }
    u.chargeReady = true; // « lancée » — chargeRunDist conserve la distance accumulée
  }
}

// KI-07 : machine à états de la garde (piquier immobile et orienté).
function updateBrace(game, u, dt, moving) {
  let turnDelta = 0;
  if (u.bracePrevFacing !== null && u.bracePrevFacing !== undefined) {
    turnDelta = Math.abs(angDiff(u.facing || 0, u.bracePrevFacing));
  }
  u.bracePrevFacing = u.facing || 0;

  const stationaryState = u.state === 'idle' || u.state === 'holding';
  const down = u.fallen > 0 || u.gettingUp > 0;

  // Déplacement, chute/relevé ou état non stationnaire : posture rompue.
  if (moving || down || !stationaryState) {
    if (u.braced) {
      u.braced = false;
      emit(game, 'brace_broken', { id: u.id, x: u.x, z: u.z });
    }
    u.braceTimer = 0;
    u.braceTurn = 0;
    return;
  }

  // Rotation cumulée > 15° : posture rompue.
  u.braceTurn += turnDelta;
  if (u.braceTurn > BRACE_TURN_MAX) {
    if (u.braced) {
      u.braced = false;
      emit(game, 'brace_broken', { id: u.id, x: u.x, z: u.z });
    }
    u.braceTimer = 0;
    u.braceTurn = 0;
    return;
  }

  if (!u.braced) {
    u.braceTimer += dt;
    if (u.braceTimer >= BRACE_TIME - EPS) {
      u.braced = true;
      u.braceFacing = u.facing || 0;
      emit(game, 'brace_set', { id: u.id, x: u.x, z: u.z });
    }
  }
}

// Point d'accroche tick : timers + élan + garde, appelé AVANT updateCombat.
export function updateCharge(game, dt) {
  for (const u of game.entities.values()) {
    if (u.type !== 'unit' || u.dead) continue;

    // Timers de la slice (point de décrément unique, documenté).
    decTimer(u, 'chargeCd', dt);
    decTimer(u, 'braceRiposteCd', dt);
    decTimer(u, 'fallImmune', dt);
    decTimer(u, 'interrupted', dt);
    if (u.fallen > 0) {
      u.fallen -= dt;
      if (u.fallen <= EPS) {
        u.fallen = 0;
        u.gettingUp = GETUP_TIME;
        emit(game, 'getup', { id: u.id, x: u.x, z: u.z });
      }
    } else {
      decTimer(u, 'gettingUp', dt);
    }

    // Déplacement réel depuis le tick précédent (toutes sources confondues).
    if (u.chargePrevX === undefined) { u.chargePrevX = u.x; u.chargePrevZ = u.z; }
    const dx = u.x - u.chargePrevX, dz = u.z - u.chargePrevZ;
    u.chargePrevX = u.x; u.chargePrevZ = u.z;
    const step = Math.hypot(dx, dz);
    const moving = step > MOVE_EPS;

    const def = unitDef(game, u);
    if (!def) continue;
    const tags = def.tags || [];
    if (tags.includes('cavalry')) updateChargeRun(game, u, def, dt, step, moving, dx, dz);
    if (tags.includes('brace')) updateBrace(game, u, dt, moving);
  }
}

// KI-08 : décision chute / interruption selon l'écart force − masse.
function evaluateFall(game, u, def, t, tDef) {
  const tTags = tDef.tags || [];
  // Pas de chute pour machines, volants et éléphants (bâtiments filtrés en amont).
  if (tTags.includes('siege') || tTags.includes('flying') || tDef.id === 'war_elephant') {
    return { chute: false, interrupt: false };
  }
  let force = massOf(def);
  // Descente de 10 à 20 % entre la position du chargeur et la cible.
  const d = dist(u.x, u.z, t.x, t.z);
  const drop = altOf(game, u) - altOf(game, t);
  const slopePct = d > 0.001 ? (drop / d) * 100 : 0;
  if (slopePct >= 10 && slopePct <= 20) force += 1;
  // Attaque de dos : produit scalaire (facing cible · direction de l'attaque) < -0,3
  // (même convention que le calcul de débordement de combatTick.js).
  const dirX = u.x - t.x, dirZ = u.z - t.z;
  const len = Math.hypot(dirX, dirZ) || 1;
  const cos = (dirX * Math.sin(t.facing || 0) + dirZ * Math.cos(t.facing || 0)) / len;
  if (cos < -0.3) force += 1;
  const gap = force - massOf(tDef);
  if (gap >= 2) return { chute: true, interrupt: false };
  if (gap === 1) return { chute: false, interrupt: true };
  return { chute: false, interrupt: false };
}

// Recul immédiat borné : pas hors carte, pas sur case bloquée (roche, eau
// profonde), pas sur case occupée (bâtiment). Avance par pas de 0,25 m et
// s'arrête à la première case invalide (collision contre roche ou mur).
function knockback(game, u, t, maxDist) {
  const dx = t.x - u.x, dz = t.z - u.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.001 || maxDist <= 0) return;
  const nx = dx / d, nz = dz / d;
  const map = game.map;
  const ts = map.tileSize;
  const W = map.w * ts, H = map.h * ts;
  const STEP = 0.25;
  let moved = 0;
  while (moved < maxDist - EPS) {
    const s = Math.min(STEP, maxDist - moved);
    const cx = t.x + nx * s, cz = t.z + nz * s;
    if (cx < 0.5 || cz < 0.5 || cx > W - 0.5 || cz > H - 0.5) break;
    const tx = Math.floor(cx / ts), tz = Math.floor(cz / ts);
    if (tx < 0 || tz < 0 || tx >= map.w || tz >= map.h) break;
    const i = tz * map.w + tx;
    if (map.blocked[i] || game.occupied[i]) break;
    t.x = cx; t.z = cz;
    moved += s;
  }
}

function applyFall(game, u, t) {
  knockback(game, u, t, FALL_RECUL_M);
  t.fallen = FALL_TIME;
  t.gettingUp = 0;
  t.fallImmune = FALL_IMMUNE;
  if (t.braced) { // tomber interrompt la posture
    t.braced = false;
    emit(game, 'brace_broken', { id: t.id, x: t.x, z: t.z });
  }
  emit(game, 'fall', { id: t.id, x: t.x, z: t.z, duration: FALL_TIME });
}

function applyInterrupt(game, u, t) {
  knockback(game, u, t, INTERRUPT_RECUL_M);
  t.interrupted = INTERRUPT_TIME;
}

// Hook de contact corps-à-corps, appelé en tête de doAttack AVANT le calcul des
// dégâts. Consomme l'élan au premier contact (même si le coup rate), applique
// l'arrêt de pique (KI-07) et résout la chute éventuelle (KI-08).
export function chargeContact(game, u, def, t) {
  if (!u || !def || !t || t.dead) return;
  const tags = def.tags || [];
  // Contact = corps-à-corps uniquement (même définition que combatTick.js).
  const melee = !(def.range > 2.5 || tags.includes('ranged'));
  if (!melee) return;
  if (t.owner === u.owner || t.owner === 0) return;

  // Bâtiment : le contact consomme l'élan, sans chute (KI-08).
  if (t.type !== 'unit') {
    if (u.chargeReady) {
      u.chargeReady = false;
      u.chargeCd = CHARGE_CD;
      resetChargeRun(u);
      emit(game, 'charge_impact', { id: u.id, targetId: t.id, x: u.x, z: u.z, fall: false });
    }
    return;
  }

  const tDef = unitDef(game, t);
  if (!tDef) return;
  const tTags = tDef.tags || [];

  // KI-07 : arrêt de pique — chargeur dans l'arc frontal d'un piquier en garde.
  if (u.chargeReady && tTags.includes('brace') && t.braced) {
    const dirX = u.x - t.x, dirZ = u.z - t.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    const cos = (dirX * Math.sin(t.facing || 0) + dirZ * Math.cos(t.facing || 0)) / len;
    if (cos >= BRACE_ARC_COS) {
      loseCharge(game, u, 'brace'); // élan annulé AVANT le calcul des dégâts
      // Riposte perforante automatique ×1,5, une par seconde et par piquier,
      // résolue dans le même tick que les autres frappes.
      if ((t.braceRiposteCd || 0) <= 0) {
        t.braceRiposteCd = BRACE_RIPOSTE_CD;
        emit(game, 'brace_riposte', { id: t.id, targetId: u.id, x: t.x, z: t.z });
        applyDamage(game, u, tDef.damage * BRACE_RIPOSTE_MULT, t, { dmgType: 'pierce' });
      }
      return; // élan annulé : pas de charge_impact, pas de chute
    }
  }

  // KI-06 : premier contact corps-à-corps consomme l'élan (même si le coup rate).
  if (!u.chargeReady) return;
  u.chargeReady = false;
  u.chargeCd = CHARGE_CD;
  resetChargeRun(u);

  // KI-08 : chute / interruption selon l'écart force − masse.
  const impact = evaluateFall(game, u, def, t, tDef);
  emit(game, 'charge_impact', { id: u.id, targetId: t.id, x: u.x, z: u.z, fall: impact.chute });
  if (impact.chute) applyFall(game, u, t);
  else if (impact.interrupt) applyInterrupt(game, u, t);
}
