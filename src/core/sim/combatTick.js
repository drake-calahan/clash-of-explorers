// Tick de combat : acquisition de cibles, exécutions d'attaques, projectiles
// (dégâts à l'impact), attaques de tours. Pur. Spéc : docs/COMBAT_SYSTEM.md.

import { biomeAt, BIOME } from '../mapgen.js';
import {
  unitDef, buildingDef, dist, emit, applyDamage, altOf, effectiveRange, nextId,
} from '../entity.js';
import {
  hitChance, computeDamage, moraleState, moralePrecisionPenalty, isFlanked,
} from '../combat.js';
import { updateMovement, setPath, isFlying } from './movement.js';
import { chargeContact } from './charge.js';
import {
  projectileSpec, missOffset, splashFalloff, zoneFriendFactor, isSiegeMachine,
  siegeFireDelay, siegeMinRange, edgeDistance, ambushEligible, consumeAmbush,
  chargeMultFor, AMBUSH_MULT,
} from './attackDetails.js';
import { dorsalPenaltyDue, DORSAL_PENALTY } from './moraleDetails.js';

export function canAttack(def) {
  return def.damage > 0 && def.attackRate > 0;
}

// Une cible furtive n'est visible que si le observateur la détecte
export function isVisibleTo(game, target, viewer, viewerDef) {
  if (!target.stealthActive) return true;
  const d = dist(viewer.x, viewer.z, target.x, target.z);
  if ((viewerDef.tags || []).includes('detector')) return d <= viewerDef.vision;
  return d <= 5;
}

function acquireTarget(game, u, def) {
  if (u.routing > 0) { u.targetId = null; return; }
  if (u.order && u.order.type === 'attack') { u.targetId = u.order.targetId; return; }
  if (u.order && (u.order.type === 'gather' || u.order.type === 'build' || u.order.type === 'move')) {
    // en déplacement/récolte : ne contre-attaque que si déjà engagé
    if (!u.targetId) return;
  }
  const aggro = Math.max(def.range + 3, 9);
  const candidates = game.spatial.queryCircle(u.x, u.z, aggro + 2, o =>
    (o.type === 'unit' || o.type === 'building') && o.owner !== u.owner && o.owner !== 0 && !o.dead &&
    (o.type !== 'building' || o.built > 0.3));
  let best = null, bestScore = Infinity;
  for (const c of candidates) {
    const cDef = c.type === 'unit' ? unitDef(game, c) : buildingDef(game, c);
    if (!isVisibleTo(game, c, u, def)) continue;
    const d = dist(u.x, u.z, c.x, c.z);
    if (d > aggro + (c.radius || Math.max(c.wM || 0, c.hM || 0) / 2)) continue;
    // légère préférence pour les unités militaires sur les ouvriers
    const score = d - ((cDef.tags || []).includes('worker') ? 2.5 : 0);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  if (best) {
    if (u.targetId !== best.id) { u.leashX = u.x; u.leashZ = u.z; }
    u.targetId = best.id;
  } else if (!u.order || u.order.type !== 'attack') {
    u.targetId = null;
  }
}

function doAttack(game, u, def, t) {
  u.attackCd = 1 / def.attackRate;
  const tDef = t.type === 'unit' ? unitDef(game, t) : buildingDef(game, t);
  // KI-06/07/08 : contact de charge (élan, arrêt de pique, chute) — résolu
  // AVANT le calcul des dégâts, dans le même tick que la frappe.
  chargeContact(game, u, def, t);
  const altDiff = altOf(game, u) - altOf(game, t);
  const d = dist(u.x, u.z, t.x, t.z);

  // débordement (flank) : angle entre le facing de la cible et la direction de l'attaquant
  let cos = 1;
  if (t.type === 'unit') {
    const dirX = u.x - t.x, dirZ = u.z - t.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    cos = (dirX * Math.sin(t.facing || 0) + dirZ * Math.cos(t.facing || 0)) / len;
  }
  const flanked = t.type === 'unit' && isFlanked(cos);

  // charge (cavalerie / bêtes)
  const tags = def.tags || [];
  const charging = (tags.includes('cavalry') || tags.includes('beast')) && u.chargeDist >= 5;
  let braceNegate = false;
  if (charging && t.type === 'unit') {
    const td = unitDef(game, t);
    const stationary = !t.path || t.state === 'holding' || t.state === 'idle' || t.state === 'attacking' || t.state === 'gathering';
    if ((td.tags || []).includes('brace') && stationary) {
      braceNegate = true;
      emit(game, 'brace', { x: t.x, z: t.z, attackerId: u.id });
      applyDamage(game, u, def.damage * 0.5, t, { dmgType: def.damageType });
    }
  }

  // embuscade (phase 5) : première frappe depuis la furtivité après ≥ 4 s
  // caché, recharge 15 s — ambushEligible lit u.stealthSince/u.ambushReadyAt.
  const ambush = ambushEligible(u, game.time) && d <= def.range + 1.5;

  // jet de touche
  const tState = t.type === 'unit' ? moraleState(t.morale, t.moraleMax) : 'stable';
  const uState = moraleState(u.morale, u.moraleMax);
  const inForest = biomeAt(game.map, t.x, t.z) === BIOME.FOREST;
  const melee = def.range <= 2.5;
  const longRange = def.range > 3 ? Math.max(0, Math.floor((d - def.range / 2) / 5)) : 0;
  const prec = def.precision - moralePrecisionPenalty(uState);
  const hc = hitChance(prec, tDef.agility || 0, {
    altBonus: altDiff > 2, inForest, melee, longRange,
    targetShaken: tState !== 'stable',
  });
  const hit = game.rng.float() < hc;

  const dmg = computeDamage(def, tDef, {
    altDiff,
    flankCos: t.type === 'unit' ? cos : undefined,
    // Phase 5 : multiplicateurs contractuels par defId (table charge) + plafond
    // de position 2,25 géré dans computeDamage via positionMultiplier.
    chargeMult: (charging && !braceNegate) ? chargeMultFor(def.id) : 0,
    ambushMult: ambush ? AMBUSH_MULT : 0,
    attackerMoraleState: uState,
    supplied: u.supplied,
    starved: game.players[u.owner] && game.players[u.owner].starved,
  });

  u.chargeDist = 0;
  if (ambush) {
    consumeAmbush(u, game.time); // recharge 15 s
    u.stealthActive = false;
    u.revealedTimer = 3;
    emit(game, 'ambush', { x: u.x, z: u.z, targetId: t.id });
  }
  // Phase 5 : contact dorsal −8 avec délai de 6 s entre applications
  // (remplace l'ancien −2 à chaque frappe en flank).
  if (flanked && dorsalPenaltyDue(t, game.time)) {
    t.morale = Math.max(0, t.morale - DORSAL_PENALTY);
    t.dorsalAt = game.time;
    t.lastMoraleCause = 'dorsal';
  }

  const ranged = def.range > 2.5 || tags.includes('ranged');
  if (ranged) {
    fireProjectile(game, u, def, t, { hit, dmg });
  } else {
    emit(game, 'swing', { x: u.x, z: u.z, targetId: t.id, owner: u.owner, sourceId: u.id });
    if (hit) applyDamage(game, t, dmg, u, { dmgType: def.damageType });
    else emit(game, 'miss', { x: t.x, z: t.z, targetId: t.id });
  }
}

export function fireProjectile(game, source, attackDef, target, opts = {}) {
  const kind = attackDef.projectile || 'arrow';
  // Phase 5 : specs contractuelles (vitesse/rayon par kind — 01-REGLES.md).
  const spec = projectileSpec(kind);
  const speed = spec.speed;
  const d = dist(source.x, source.z, target.x, target.z);
  const p = {
    id: nextId(),
    type: 'projectile',
    owner: source.owner,
    factionId: source.factionId,
    kind,
    radius: spec.radius,           // 0,12 m (0,45 m pierre de siège)
    isSiege: isSiegeMachine(attackDef), // tir ami de zone à 50 % pour le siège
    x: source.x, z: source.z,
    sx: source.x, sz: source.z,
    alt0: altOf(game, source) + 1.4,
    targetId: target.id,
    tx: target.x, tz: target.z,
    t: 0,
    duration: Math.max(0.08, d / speed),
    arc: Math.min(3.5, d * 0.12),
    hit: opts.hit !== undefined ? opts.hit : true,
    dmg: opts.dmg !== undefined ? opts.dmg : attackDef.damage,
    dmgType: attackDef.damageType,
    splash: attackDef.splash || 0,
    sourceId: source.id,
    dead: false,
  };
  game.entities.set(p.id, p);
  emit(game, 'shot', { x: source.x, z: source.z, kind, targetId: target.id, owner: source.owner, sourceId: source.id });
  return p;
}

function updateProjectiles(game, dt) {
  for (const p of game.entities.values()) {
    if (p.type !== 'projectile' || p.dead) continue;
    p.t += dt;
    const t = game.entities.get(p.targetId);
    if (t && !t.dead) { p.tx = t.x; p.tz = t.z; }
    const k = Math.min(1, p.t / p.duration);
    p.x = p.sx + (p.tx - p.sx) * k;
    p.z = p.sz + (p.tz - p.sz) * k;
    p.k = k;
    if (k >= 1) {
      // impact
      const src = game.entities.get(p.sourceId);
      let directHit = false;
      if (!p.hit) {
        // Phase 5 : tir raté décalé latéralement de 1,5 m + rayon de la cible
        // (signe au RNG) — le point d'impact (et la zone éventuelle) suit.
        const tRadius = t ? (t.radius || (t.wM ? Math.max(t.wM, t.hM) / 2 : 0.4)) : 0.4;
        const off = missOffset(game.rng, p.tx - p.sx, p.tz - p.sz, tRadius);
        p.x += off.dx; p.z += off.dz;
        emit(game, 'miss', { x: p.x, z: p.z, projectile: p.kind });
      } else if (t && !t.dead && dist(p.x, p.z, t.x, t.z) < p.radius + (t.radius || 0.5) + 0.5) {
        directHit = true;
        applyDamage(game, t, p.dmg, src, { dmgType: p.dmgType, projectile: p.kind });
      } else if (p.hit && !t) {
        // cible morte avant l'impact : le projectile touche le sol
      }
      if (p.splash > 0) {
        // Phase 5 : falloff de zone contractuel (plein ≤ R/3, 65 % ≤ 2R/3,
        // 30 % ≤ R) mesuré à la distance au BORD ; tir de siège : les amis
        // sont touchés à 50 % du brut de zone, autres zones sans tir ami.
        const victims = game.spatial.queryCircle(p.x, p.z, p.splash, o =>
          (o.type === 'unit' || o.type === 'building') && !o.dead && o.id !== p.targetId &&
          (o.owner !== p.owner || p.isSiege) && o.owner !== 0);
        for (const v of victims) {
          const vRadius = v.radius || (v.wM ? Math.max(v.wM, v.hM) / 2 : 0.4);
          const dEdge = edgeDistance(p.x, p.z, p.radius, v.x, v.z, vRadius);
          let zoneDmg = p.dmg * splashFalloff(dEdge, p.splash);
          if (v.owner === p.owner) zoneDmg *= zoneFriendFactor(true);
          if (zoneDmg > 0) applyDamage(game, v, zoneDmg, src, { dmgType: p.dmgType });
        }
      }
      emit(game, 'impact', { x: p.x, z: p.z, kind: p.kind, splash: p.splash, directHit });
      p.dead = true;
      game.entities.delete(p.id);
    }
  }
}

export function updateCombat(game, dt) {
  updateProjectiles(game, dt);

  for (const u of game.entities.values()) {
    if (u.type !== 'unit' || u.dead) continue;
    const def = unitDef(game, u);
    // KI-08 : chute, relevé ou interruption — l'unité ne peut pas agir ce tick.
    if (u.fallen > 0 || u.gettingUp > 0 || u.interrupted > 0) continue;
    u.attackCd = Math.max(0, u.attackCd - dt);
    u.acquireTimer -= dt;
    if (u.acquireTimer <= 0) {
      u.acquireTimer = 0.5;
      if (canAttack(def)) acquireTarget(game, u, def);
    }
    const t = u.targetId ? game.entities.get(u.targetId) : null;
    if (!t || t.dead) { if (u.targetId) u.targetId = null; continue; }
    if (!canAttack(def) || u.routing > 0) continue;
    const range = effectiveRange(game, u, def, t);
    const d = dist(u.x, u.z, t.x, t.z);
    const inRange = d <= range;
    const holding = u.order && u.order.type === 'hold';
    if (inRange) {
      u.facing = Math.atan2(t.x - u.x, t.z - u.z);
      if (u.attackCd <= 0) {
        // Phase 5 : contraintes de siège — machine immobile depuis
        // siegeFireDelay(def) ET cible à ≥ siegeMinRange(def) (entre bords).
        // Les bêtes sont exclues (isSiegeMachine, arbitrage intégrateur).
        if (isSiegeMachine(def)) {
          const movingNow = u.state === 'moving' || u.state === 'returning' || (u.path && u.pathIdx < u.path.length);
          u.siegeStillTimer = movingNow ? 0 : (u.siegeStillTimer || 0) + dt;
          const tRadius = t.radius || (t.wM ? Math.max(t.wM, t.hM) / 2 : 0.4);
          const dEdge = edgeDistance(u.x, u.z, def.radius || 0.45, t.x, t.z, tRadius);
          if (u.siegeStillTimer + 1e-9 < siegeFireDelay(def) || dEdge + 1e-9 < siegeMinRange(def)) continue;
        }
        doAttack(game, u, def, t);
      }
    } else if (!holding) {
      if (isSiegeMachine(def)) u.siegeStillTimer = 0; // en approche : pas immobile
      const explicit = u.order && u.order.type === 'attack';
      const idleOrAM = !u.order || u.order.type === 'attackMove';
      if (explicit) continue; // orders.js gère la poursuite
      if (idleOrAM) {
        const leashD = dist(u.x, u.z, u.leashX, u.leashZ);
        if (leashD < 14) {
          u.repathTimer -= dt;
          if (u.repathTimer <= 0 || !u.path) { setPath(game, u, t.x, t.z, true); u.repathTimer = 1; }
          updateMovement(game, u, dt);
        } else {
          u.targetId = null;
          u.path = null;
        }
      }
    }
  }

  // Tours et Ancrages armés
  for (const b of game.entities.values()) {
    if (b.type !== 'building' || b.dead || b.built < 1 || b.packed) continue;
    const bDef = buildingDef(game, b);
    if (!bDef.attack) continue;
    b.attackCd = Math.max(0, b.attackCd - dt);
    b.acquireTimer -= dt;
    if (b.acquireTimer <= 0) {
      b.acquireTimer = 0.5;
      const candidates = game.spatial.queryCircle(b.x, b.z, bDef.attack.range + 3, o =>
        o.type === 'unit' && o.owner !== b.owner && o.owner !== 0 && !o.dead);
      let best = null, bd = Infinity;
      for (const c of candidates) {
        const cDef = unitDef(game, c);
        if (!isVisibleTo(game, c, b, { tags: ['detector'], vision: bDef.vision })) continue;
        const d = dist(b.x, b.z, c.x, c.z);
        if (d < bd) { bd = d; best = c; }
      }
      b.targetId = best ? best.id : null;
    }
    const t = b.targetId ? game.entities.get(b.targetId) : null;
    if (t && !t.dead && b.attackCd <= 0) {
      const d = dist(b.x, b.z, t.x, t.z);
      if (d <= bDef.attack.range + 0.6) {
        b.attackCd = 1 / bDef.attack.attackRate;
        fireProjectile(game, b, { ...bDef.attack, projectile: bDef.projectile || 'arrow' }, t, {});
      } else {
        b.targetId = null;
      }
    }
  }
}
