// Tick de moral : regen, auras (peur/moral/vitesse/furtivité), déroute,
// furtivité/détection, ravitaillement (supply, Empire). Pur.

import {
  unitDef, buildingDef, dist, emit, findAnchor,
} from '../entity.js';
import { moraleState } from '../combat.js';
import {
  fearAuraRate, friendlyAuraRate, findRefuge, fleeRegainRate, rallyCheck,
  fearResisted, CALM_REGEN_DELAY, CALM_REGEN_RATE, RALLY_FEAR_RESIST,
} from './moraleDetails.js';

export function updateMorale(game, dt) {
  // Pass 1 : auras des bâtiments — on COLLECTE les valeurs (peur / moral ami)
  // pour n'appliquer que la PLUS FORTE en passe 2 (01-REGLES.md « Peur »).
  for (const u of game.entities.values()) {
    if (u.type !== 'unit') continue;
    u.inStealthZone = false;
    u._fearValues = null;
    u._friendlyAuraValues = null;
  }
  for (const b of game.entities.values()) {
    if (b.type !== 'building' || b.dead || b.built < 1 || b.packed) continue;
    const bDef = buildingDef(game, b);
    const aura = bDef.aura;
    if (!aura) continue;
    const affected = game.spatial.queryCircle(b.x, b.z, aura.radius, o => o.type === 'unit' && !o.dead);
    for (const u of affected) {
      if (aura.type === 'morale' && u.owner === b.owner) {
        (u._friendlyAuraValues || (u._friendlyAuraValues = [])).push(aura.value);
      } else if (aura.type === 'stealth' && u.owner === b.owner) {
        u.inStealthZone = true;
      } else if (aura.type === 'fear' && u.owner !== b.owner && u.owner !== 0) {
        (u._fearValues || (u._fearValues = [])).push(aura.value);
      }
    }
  }

  // Pass 2 : par unité
  for (const u of game.entities.values()) {
    if (u.type !== 'unit' || u.dead) continue;
    const def = unitDef(game, u);
    u.inCombatTimer += dt;
    u.outOfMeleeTime = u.inCombatTimer; // phase 5 : temps hors mêlée (miroir)

    // minuteur de déroute (phase 5 : fuite vers refuge, regain, ralliement 30 %)
    if (u.routing > 0) {
      u.routing -= dt;
      u.routingTime = (u.routingTime || 0) + dt;
      // regain en fuite ≥ 3/s après 4 s de fuite ET 2 s hors mêlée, même sous peur
      const fr = fleeRegainRate(u, dt);
      if (fr > 0) u.morale = Math.min(u.moraleMax, u.morale + fr * dt);
      if (rallyCheck(u)) {
        // ralliement à 30 % du max → 5 s de résistance à la peur
        u.routing = 0;
        u.routingTime = 0;
        u.fearResistUntil = game.time + RALLY_FEAR_RESIST;
        u.order = null; u.path = null; u.targetId = null;
        emit(game, 'rally', { unitId: u.id, owner: u.owner });
      } else if (u.routing <= 0) {
        // filet de sécurité : fin du timer sans atteindre 30 % → reprise à 30 % du max
        u.morale = Math.max(u.morale, 0.3 * u.moraleMax);
        u.routingTime = 0;
        u.fearResistUntil = game.time + RALLY_FEAR_RESIST;
        u.order = null; u.path = null; u.targetId = null;
        emit(game, 'rally', { unitId: u.id, owner: u.owner });
      }
    }

    // regen de base hors combat (phase 5 : +4/s après 5 s sans perte)
    let regen = 0;
    if (u.inCombatTimer > CALM_REGEN_DELAY && u.routing <= 0) regen += CALM_REGEN_RATE;

    // auras des unités proches (peur / moral / vitesse)
    let speedAura = 0;
    const near = game.spatial.queryCircle(u.x, u.z, 15, o => o.type === 'unit' && o.id !== u.id && !o.dead);
    for (const o of near) {
      const oDef = unitDef(game, o);
      const auras = [oDef.aura, oDef.aura2].filter(Boolean);
      if (auras.length === 0) continue;
      const d = dist(u.x, u.z, o.x, o.z);
      for (const a of auras) {
        if (d > a.radius) continue;
        if (a.type === 'morale' && o.owner === u.owner) {
          // phase 5 : collectée, seule la plus forte s'appliquera (pas le cumul)
          (u._friendlyAuraValues || (u._friendlyAuraValues = [])).push(a.value);
        } else if (a.type === 'fear' && o.owner !== u.owner && o.owner !== 0) {
          if (!a.vsTag || (def.tags || []).includes(a.vsTag)) {
            (u._fearValues || (u._fearValues = [])).push(a.value);
          }
        } else if (a.type === 'speed' && o.owner === u.owner) {
          speedAura = Math.max(speedAura, a.value);
        }
      }
    }
    u.speedAuraBonus = speedAura;

    // Phase 5 : peur = −2 × plus forte aura applicable, seule ; ignorée pendant
    // la résistance post-ralliement. Aura amie = plus forte valeur (pas le cumul).
    const fearValues = u._fearValues || [];
    if (fearValues.length && !fearResisted(u, game.time)) {
      const rate = fearAuraRate(fearValues); // négatif
      u.morale = Math.max(0, u.morale + rate * dt);
      u.lastMoraleCause = 'fear';
    }
    regen += friendlyAuraRate(u._friendlyAuraValues || []);

    if (regen > 0 && u.supplied && u.routing <= 0) {
      u.morale = Math.min(u.moraleMax, u.morale + regen * dt);
    }

    // déclenchement de la déroute (phase 5 : fuite vers le refuge allié
    // accessible le plus proche via findRefuge, pas seulement l'Ancrage)
    if (u.morale <= 0 && !def.moraleImmune && u.routing <= 0) {
      u.routing = 8;
      u.routingTime = 0;
      const refuge = findRefuge(game, u);
      const hasRefuge = Math.hypot(refuge.x - u.x, refuge.z - u.z) > 0.01;
      if (hasRefuge) {
        u.order = { type: 'rout', x: refuge.x, z: refuge.z };
        u.path = null; u.targetId = null;
        u.leashX = u.x; u.leashZ = u.z;
        emit(game, 'rout', { unitId: u.id, owner: u.owner, x: u.x, z: u.z });
      } else {
        u.morale = 1;
      }
    }
    u.morale = Math.max(0, Math.min(u.moraleMax, u.morale));

    // furtivité / détection
    updateStealth(game, u, def, dt);

    // ravitaillement (recalculé 1×/s)
    u.supplyTimer = (u.supplyTimer || 0) - dt;
    if (u.supplyTimer <= 0) {
      u.supplyTimer = 1;
      updateSupply(game, u);
    }
  }
}

function updateStealth(game, u, def, dt) {
  if (u.revealedTimer > 0) u.revealedTimer -= dt;
  const hasTag = (def.tags || []).includes('stealth');
  const wasActive = u.stealthActive;
  u.stealthActive = (hasTag || u.inStealthZone) && u.revealedTimer <= 0 && u.routing <= 0;
  // Phase 5 : horodatage du début de furtivité (embuscade après ≥ 4 s caché)
  if (u.stealthActive && !wasActive) u.stealthSince = game.time;
  else if (!u.stealthActive && wasActive) u.stealthSince = null;
  if (!u.stealthActive) return;
  // révélée par un détecteur ennemi dans sa vision
  const detectors = game.spatial.queryCircle(u.x, u.z, 24, o =>
    o.type === 'unit' && o.owner !== u.owner && o.owner !== 0 && !o.dead &&
    (unitDef(game, o).tags || []).includes('detector'));
  for (const d of detectors) {
    const dDef = unitDef(game, d);
    if (dist(u.x, u.z, d.x, d.z) <= dDef.vision) {
      u.stealthActive = false;
      u.revealedTimer = 1.5;
      emit(game, 'detected', { unitId: u.id, byId: d.id });
      break;
    }
  }
}

// Ravitaillement : si la faction a la mécanique supply, l'unité doit être dans
// la zone d'une source de supply (Ancrage, poste, entrepôt, mandat à aura supply).
function updateSupply(game, u) {
  const mech = game.factionMechanics[u.factionId];
  if (!mech || !mech.supply) { u.supplied = true; return; }
  const sources = game.spatial.queryCircle(u.x, u.z, 45, o =>
    (o.type === 'building' || o.type === 'unit') && o.owner === u.owner && !o.dead);
  for (const s of sources) {
    let radius = 0;
    if (s.type === 'building') {
      if (s.built < 1 || s.packed) continue;
      const sDef = buildingDef(game, s);
      if (sDef.isAnchor) radius = 40;
      else if (sDef.aura && sDef.aura.type === 'supply') radius = sDef.aura.radius;
    } else {
      const sDef = unitDef(game, s);
      const a2 = sDef.aura2 || sDef.aura;
      if (a2 && a2.type === 'supply') radius = a2.radius;
    }
    if (radius > 0 && dist(u.x, u.z, s.x, s.z) <= radius) { u.supplied = true; return; }
  }
  u.supplied = false;
}

export { moraleState };
