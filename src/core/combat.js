// Mathématiques de combat PURES (aucun état, aucun RNG interne — le rng est passé
// en paramètre). Spécification : docs/COMBAT_SYSTEM.md. Testable sous Node.

import { positionMultiplier, AMBUSH_MULT } from './sim/attackDetails.js';

export const TYPE_MULT = {
  slash: { light: 1.25, medium: 1.0, heavy: 0.75, fortification: 0.8, beast: 1.0, spirit: 0.5 },
  pierce: { light: 1.0, medium: 1.0, heavy: 1.25, fortification: 0.75, beast: 0.75, spirit: 0.25 },
  blunt: { light: 0.75, medium: 1.0, heavy: 1.25, fortification: 1.5, beast: 1.25, spirit: 0.5 },
  fire: { light: 1.25, medium: 1.0, heavy: 0.75, fortification: 1.0, beast: 1.5, spirit: 1.5 },
  magic: { light: 1.0, medium: 1.0, heavy: 1.0, fortification: 0.5, beast: 1.0, spirit: 1.25 },
};

export function typeMultiplier(damageType, armorClass) {
  const row = TYPE_MULT[damageType];
  if (!row) return 1;
  return row[armorClass] ?? 1;
}

// Armure efficace selon le type de dégâts
export function effectiveArmor(armor, damageType) {
  if (damageType === 'magic') return 0;
  if (damageType === 'pierce' || damageType === 'fire') return armor * 0.5;
  return armor;
}

// Chance de toucher (0..1). mods : { altBonus, inForest, longRange, targetShaken }
export function hitChance(precision, agility, mods = {}) {
  let p = precision / Math.max(1, precision + agility);
  if (mods.targetShaken) p += 0.10;
  if (mods.altBonus) p += 0.10;
  if (mods.inForest && !mods.melee) p -= 0.15;
  if (mods.longRange) p -= 0.05 * mods.longRange; // par tranche de 5 m au-delà de la moitié de portée
  return Math.max(0.05, Math.min(0.95, p));
}

// Bonus de dégâts d'altitude (attaquant au-dessus)
export function altitudeDamageMult(altDiff) {
  if (altDiff > 2) return 1.15;
  if (altDiff < -2) return 0.85;
  return 1;
}

// Multiplicateur de débordement selon l'angle (cos entre facing défenseur et direction attaquant)
export function flankMultiplier(cosAngle) {
  if (cosAngle < -0.3) return 1.25; // dos
  if (Math.abs(cosAngle) <= 0.3) return 1.1; // flank
  return 1;
}

export function isFlanked(cosAngle) { return cosAngle < -0.3; }

// État de moral
export function moraleState(morale, moraleMax) {
  const pct = moraleMax > 0 ? morale / moraleMax : 1;
  if (morale <= 0) return 'routing';
  if (pct < 0.3) return 'wavering';
  if (pct < 0.6) return 'shaken';
  return 'stable';
}

export function moraleDamageMult(state) {
  if (state === 'shaken') return 0.8;
  if (state === 'wavering') return 0.6;
  if (state === 'routing') return 0.4;
  return 1;
}

export function moralePrecisionPenalty(state) {
  if (state === 'shaken') return 10;
  if (state === 'wavering') return 20;
  if (state === 'routing') return 30;
  return 0;
}

// Dégâts finaux d'une attaque qui touche.
// opts : { altDiff, flankCos, chargeMult, ambushMult, attackerMoraleState, supplied, starved }
// Rétrocompat : opts.charge / opts.ambush (booléens historiques) sont mappés sur
// chargeMult 2 / ambushMult 1,5 ; opts.braceNegate annule la charge.
// Phase 5 (01-REGLES.md) : le multiplicateur de position est PLAFONNÉ à 2,25
// via positionMultiplier (angle × max(charge, embuscade)) — remplace l'ancien
// flank × charge(×2) × ambush(×1,5) sans plafond.
export function computeDamage(attackerDef, defenderDef, opts = {}) {
  let raw = attackerDef.damage;
  raw *= typeMultiplier(attackerDef.damageType, defenderDef.armorClass);
  raw *= altitudeDamageMult(opts.altDiff || 0);
  const chargeMult = opts.chargeMult !== undefined ? opts.chargeMult
    : (opts.charge && !opts.braceNegate ? 2 : 0);
  const ambushMult = opts.ambushMult !== undefined ? opts.ambushMult
    : (opts.ambush ? AMBUSH_MULT : 0);
  const angleMult = opts.flankCos !== undefined ? flankMultiplier(opts.flankCos) : 1;
  raw *= positionMultiplier(angleMult, chargeMult, ambushMult, defenderDef.armorClass === 'fortification');
  raw *= moraleDamageMult(opts.attackerMoraleState || 'stable');
  if (opts.supplied === false) raw *= 0.8; // Empire hors ravitaillement
  if (opts.starved) raw *= 0.7; // Royaume trésor vide
  const armor = effectiveArmor(defenderDef.armor || 0, attackerDef.damageType);
  let final = Math.max(1, raw - armor);
  // Plancher de grignotage contre les fortifications : même une armée sans siège
  // finit par entamer un bâtiment (20 % des dégâts bruts minimum).
  if (defenderDef.armorClass === 'fortification') {
    final = Math.max(final, raw * 0.2);
  }
  return final;
}

// Vitesse de déplacement modifiée (terrain, pente, supply, moral, aura)
// biomeCost : multiplicateur du biome (forêt 0.75…), slope : 0..1 (1 = plat)
export function movementSpeed(baseSpeed, opts = {}) {
  let s = baseSpeed;
  if (opts.biomeFactor) s *= opts.biomeFactor;
  if (opts.slopeFactor) s *= opts.slopeFactor;
  if (opts.supplied === false) s *= 0.75;
  if (opts.routing) s *= 1.2;
  if (opts.speedAura) s *= 1 + opts.speedAura;
  if (opts.starved) s *= 0.9;
  return Math.max(0.4, s);
}

export const BIOME_SPEED = {
  0: 0.5,  // eau (gué — normalement bloquée)
  1: 0.95, // sable
  2: 1,    // herbe
  3: 0.75, // forêt
  4: 0.85, // colline
  5: 0.7,  // roche (normalement bloquée)
  6: 0.8,  // neige
};
