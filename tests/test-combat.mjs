// Tests des mathématiques de combat pures (docs/COMBAT_SYSTEM.md).
import {
  typeMultiplier, effectiveArmor, hitChance, altitudeDamageMult, flankMultiplier,
  moraleState, moraleDamageMult, computeDamage, movementSpeed, BIOME_SPEED,
} from '../src/core/combat.js';
import { assert, assertEq, assertClose } from './helpers.mjs';

const light = { armorClass: 'light', armor: 0, agility: 40 };
const heavy = { armorClass: 'heavy', armor: 10, agility: 20 };

export const tests = [
  {
    name: 'combat: matrice de types (blunt anti-fortification, pierce anti-heavy…)',
    fn: () => {
      assertEq(typeMultiplier('blunt', 'fortification'), 1.5);
      assertEq(typeMultiplier('pierce', 'heavy'), 1.25);
      assertEq(typeMultiplier('slash', 'heavy'), 0.75);
      assertEq(typeMultiplier('fire', 'spirit'), 1.5);
      assertEq(typeMultiplier('magic', 'fortification'), 0.5);
    },
  },
  {
    name: 'combat: armure efficace (pierce/feu ÷2, magie ignore)',
    fn: () => {
      assertEq(effectiveArmor(10, 'slash'), 10);
      assertEq(effectiveArmor(10, 'pierce'), 5);
      assertEq(effectiveArmor(10, 'fire'), 5);
      assertEq(effectiveArmor(10, 'magic'), 0);
    },
  },
  {
    name: 'combat: chance de toucher bornée 0.05..0.95 et sensible precision/agilité',
    fn: () => {
      const p1 = hitChance(90, 10);
      const p2 = hitChance(10, 90);
      assert(p1 > p2, 'précision élevée > agilité élevée');
      assert(hitChance(0, 100) >= 0.05, 'plancher 0.05');
      assert(hitChance(100, 0) <= 0.95, 'plafond 0.95');
      assert(hitChance(60, 40, { inForest: true, melee: false }) < hitChance(60, 40), 'couvert forêt réduit la touche à distance');
      assertClose(hitChance(60, 40, { inForest: true, melee: true }), hitChance(60, 40), 1e-9, 'pas de malus forêt au cac');
    },
  },
  {
    name: 'combat: altitude et débordement',
    fn: () => {
      assertEq(altitudeDamageMult(3), 1.15);
      assertEq(altitudeDamageMult(-3), 0.85);
      assertEq(altitudeDamageMult(0), 1);
      assertEq(flankMultiplier(-0.5), 1.25, 'attaque de dos');
      assertEq(flankMultiplier(0), 1.1, 'flank');
      assertEq(flankMultiplier(0.9), 1, 'face');
    },
  },
  {
    name: 'combat: états de moral et modificateurs',
    fn: () => {
      assertEq(moraleState(100, 100), 'stable');
      assertEq(moraleState(50, 100), 'shaken');
      assertEq(moraleState(20, 100), 'wavering');
      assertEq(moraleState(0, 100), 'routing');
      assertEq(moraleDamageMult('shaken'), 0.8);
      assertEq(moraleDamageMult('wavering'), 0.6);
    },
  },
  {
    name: 'combat: computeDamage (armure, charge, embuscade, supply, starved)',
    fn: () => {
      const atk = { damage: 20, damageType: 'slash' };
      const base = computeDamage(atk, heavy, {});
      assertClose(base, Math.max(1, 20 * 0.75 - 10), 1e-9, 'slash vs heavy avec armure 10');
      const charged = computeDamage(atk, heavy, { charge: true });
      assertClose(charged, Math.max(1, 20 * 0.75 * 2 - 10), 1e-9, 'charge ×2');
      const braced = computeDamage(atk, heavy, { charge: true, braceNegate: true });
      assertClose(braced, base, 1e-9, 'brace annule la charge');
      const ambush = computeDamage(atk, heavy, { ambush: true });
      assertClose(ambush, Math.max(1, 20 * 0.75 * 1.5 - 10), 1e-9, 'embuscade ×1.5');
      const unsupplied = computeDamage(atk, heavy, { supplied: false });
      assert(unsupplied < base, 'hors supply = moins de dégâts');
      const starved = computeDamage(atk, heavy, { starved: true });
      assert(starved < base, 'trésor vide = moins de dégâts');
      const minDmg = computeDamage({ damage: 1, damageType: 'slash' }, { armorClass: 'heavy', armor: 50 }, {});
      assertEq(minDmg, 1, 'dégâts minimum 1');
      // plancher de grignotage contre fortification
      const chip = computeDamage({ damage: 20, damageType: 'slash' }, { armorClass: 'fortification', armor: 30 }, {});
      assertClose(chip, 20 * 0.8 * 0.2, 1e-9, 'fortification : plancher 20% du brut');
      const chipBig = computeDamage({ damage: 100, damageType: 'blunt' }, { armorClass: 'fortification', armor: 5 }, {});
      assert(chipBig > 100, 'siège contondant perce les fortifications');
    },
  },
  {
    name: 'combat: movementSpeed (terrain, pente, supply, déroute, aura)',
    fn: () => {
      assertClose(movementSpeed(3, {}), 3, 1e-9);
      assertClose(movementSpeed(3, { biomeFactor: BIOME_SPEED[3] }), 2.25, 1e-9, 'forêt 0.75');
      assert(movementSpeed(3, { slopeFactor: 0.6 }) < 3, 'montée ralentit');
      assertClose(movementSpeed(3, { supplied: false }), 2.25, 1e-9, 'hors supply ×0.75');
      assertClose(movementSpeed(3, { routing: true }), 3.6, 1e-9, 'déroute ×1.2');
      assertClose(movementSpeed(3, { speedAura: 0.15 }), 3.45, 1e-9, 'aura de vitesse');
      assert(movementSpeed(0.1, {}) >= 0.4, 'plancher de vitesse');
    },
  },
];
