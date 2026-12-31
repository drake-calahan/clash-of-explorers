// Tests du module « détails de résolution d'attaque » (phase 5 règles v1) —
// src/core/sim/attackDetails.js. Chiffres contractuels : 01-REGLES.md.
// L'exemple de contrôle du doc sert de test d'or (tests 1 à 3) : il simule le
// rewiring de computeDamage (combat.js) que l'intégrateur doit appliquer pour
// utiliser positionMultiplier (plafond 2,25 + table de charge par unité).
import {
  typeMultiplier, effectiveArmor, altitudeDamageMult, flankMultiplier,
  moraleDamageMult, computeDamage,
} from '../src/core/combat.js';
import {
  POSITION_MAX, CHARGE_MULT_BY_DEFID, chargeMultFor, positionMultiplier,
  PROJECTILE_SPECS, PROJECTILE_DEFAULT_SPEC, projectileSpec,
  MISS_LATERAL_BASE, missOffset, splashFalloff, zoneFriendFactor,
  AMBUSH_HIDDEN_MIN, AMBUSH_RECHARGE, AMBUSH_MULT, ambushEligible, consumeAmbush,
  SIEGE_HEAVY_FIRE_DELAY, SIEGE_HEAVY_MIN_RANGE,
  SIEGE_PIERRIER_FIRE_DELAY, SIEGE_PIERRIER_MIN_RANGE,
  isSiegeMachine, siegeFireDelay, siegeMinRange,
  ATTACK_ABORT_RECOVERY, abortedAttackRecovery, edgeDistance,
} from '../src/core/sim/attackDetails.js';
import { assert, assertEq, assertClose, loadFactionsFs } from './helpers.mjs';

// Reproduit computeDamage (combat.js) en remplaçant le bloc flank/charge/ambush
// par positionMultiplier (attackDetails.js) — simule le rewiring prévu pour
// l'intégrateur. Le reste de la formule (matrice de types, altitude, moral,
// supply, armure effective, plancher fortification) est strictement identique.
function rewiredDamage(attackerDef, defenderDef, opts = {}) {
  let raw = attackerDef.damage;
  raw *= typeMultiplier(attackerDef.damageType, defenderDef.armorClass);
  raw *= altitudeDamageMult(opts.altDiff || 0);
  raw *= positionMultiplier(
    opts.angleMult !== undefined ? opts.angleMult : 1,
    opts.chargeMult || 0,
    opts.ambushMult || 0,
    defenderDef.armorClass === 'fortification',
  );
  raw *= moraleDamageMult(opts.attackerMoraleState || 'stable');
  if (opts.supplied === false) raw *= 0.8;
  if (opts.starved) raw *= 0.7;
  const armor = effectiveArmor(defenderDef.armor || 0, attackerDef.damageType);
  let final = Math.max(1, raw - armor);
  if (defenderDef.armorClass === 'fortification') final = Math.max(final, raw * 0.2);
  return final;
}

let FACTIONS = null;
async function factions() {
  if (!FACTIONS) FACTIONS = (await loadFactionsFs()).factions;
  return FACTIONS;
}
function allDefs(f) {
  const defs = [];
  for (const fac of Object.values(f)) {
    for (const u of fac.units) defs.push(u);
    for (const b of fac.buildings) defs.push(b);
  }
  return defs;
}

// Exemple de contrôle du doc : chevalier lourd 26 de taille (slash) contre
// armure lourde 8, terrain plat (altitude ×1, moral stable ×1).
const DOC_ATTACKER = { damage: 26, damageType: 'slash' };
const DOC_DEFENDER = { armor: 8, armorClass: 'heavy' };

export const tests = [
  {
    name: 'position: exemple de contrôle du doc — charge frontale chevalier lourd → 31 PV',
    fn: () => {
      // Charge frontale : cos = 1 → flankMultiplier = 1 (ni dos ni côté).
      const angleMult = flankMultiplier(1);
      assertEq(angleMult, 1, 'angle frontal = 1');
      const pos = positionMultiplier(angleMult, chargeMultFor('heavy_knight'), 0, false);
      assertEq(pos, 2, 'position = min(2,25, 1 × 2) = 2');
      const dmg = rewiredDamage(DOC_ATTACKER, DOC_DEFENDER, {
        angleMult, chargeMult: chargeMultFor('heavy_knight'),
      });
      // 26 × 0,75 (slash contre lourd) × 2 − 8 = 39 − 8 = 31 PV
      assertClose(dmg, 31, 1e-9, 'brut 39 − armure 8 = 31 PV');
    },
  },
  {
    name: 'position: exemple du doc de dos → coefficient plafonné à 2,25 → 35,875 PV',
    fn: () => {
      // De dos : cos < −0,3 → flankMultiplier = 1,25.
      const angleMult = flankMultiplier(-1);
      assertEq(angleMult, 1.25, 'angle dos = 1,25');
      const pos = positionMultiplier(angleMult, 2, 0, false);
      assertEq(pos, 2.25, '1,25 × 2 = 2,5 plafonné à 2,25');
      const dmg = rewiredDamage(DOC_ATTACKER, DOC_DEFENDER, { angleMult, chargeMult: 2 });
      // 26 × 0,75 × 2,25 − 8 = 43,875 − 8 = 35,875 PV (valeur exacte testée)
      assertClose(dmg, 35.875, 1e-9, '26 × 0,75 × 2,25 − 8 = 35,875 PV');
      // Câblage intégrateur (2026-12-30) : computeDamage utilise désormais
      // positionMultiplier (plafond 2,25) — l'ancien comportement sans plafond
      // (40,75 PV) est corrigé. On vérifie que computeDamage donne bien la
      // valeur contractuelle plafonnée avec les opts legacy mappés.
      const wired = computeDamage(DOC_ATTACKER, DOC_DEFENDER, { flankCos: -1, charge: true });
      assertClose(wired, 35.875, 1e-9, 'computeDamage câblé : dos + charge plafonné à 2,25 → 35,875 PV');
    },
  },
  {
    name: 'position: arrêt de charge (brace) → position 1 → 11,5 PV (doc affiche « 11 »)',
    fn: () => {
      // Arrêt de charge : C annulé → chargeMult 0 → position = angle × max(1,1) = 1.
      const pos = positionMultiplier(1, 0, 0, false);
      assertEq(pos, 1, 'position = 1 sans charge ni embuscade');
      const dmg = rewiredDamage(DOC_ATTACKER, DOC_DEFENDER, { angleMult: 1, chargeMult: 0 });
      // 26 × 0,75 − 8 = 19,5 − 8 = 11,5 PV.
      // Le doc affiche « 11 PV avant contre-coup » : arrondissage d'affichage
      // uniquement — la règle impose de garder la précision interne (11,5) et
      // d'arrondir uniquement l'affichage.
      assertClose(dmg, 11.5, 1e-9, 'précision interne 11,5 conservée (doc : « 11 » à l affichage)');
    },
  },
  {
    name: 'position: positionMultiplier — plafond, ouvrage sans angle, max(charge, embuscade), défauts',
    fn: () => {
      assertEq(POSITION_MAX, 2.25);
      assertEq(positionMultiplier(1, 2, 0, false), 2, 'frontal + charge chevalier');
      assertEq(positionMultiplier(1.25, 2, 0, false), 2.25, 'dos + charge → plafond 2,25');
      assertClose(positionMultiplier(1.1, 2, 0, false), 2.2, 1e-12, 'côté + charge sous le plafond');
      assertEq(positionMultiplier(1.25, 2, 0, true), 2, 'ouvrage : angle forcé à 1');
      assertEq(positionMultiplier(1, 0, AMBUSH_MULT, false), 1.5, 'embuscade seule');
      assertEq(positionMultiplier(1, 0, 0, false), 1, 'ni charge ni embuscade → 1 (pas 0)');
      assertClose(positionMultiplier(1.25, 0, AMBUSH_MULT, false), 1.875, 1e-12, 'dos + embuscade');
      assertEq(positionMultiplier(1, 2, AMBUSH_MULT, false), 2, 'max(charge, embuscade) = charge');
      assertEq(positionMultiplier(1, 0, 0, true), 1, 'ouvrage sans bonus');
      assertEq(positionMultiplier(0, 0, 0, false), 1, 'angleMult absent/0 → 1 par défaut');
    },
  },
  {
    name: 'charge: chargeMultFor — table contractuelle par defId et défaut 0',
    fn: () => {
      assertEq(chargeMultFor('heavy_knight'), 2, 'chevalier 2');
      assertEq(chargeMultFor('marshal'), 1.6, 'connétable 1,6');
      assertEq(chargeMultFor('light_cavalry'), 1.35, 'éclaireur monté 1,35');
      assertEq(chargeMultFor('horse_scout'), 1.35, 'éclaireur monté 1,35');
      assertEq(chargeMultFor('satrap'), 1.35, 'satrap 1,35');
      assertEq(chargeMultFor('camel_rider'), 1.5, 'chamelier 1,5');
      assertEq(chargeMultFor('war_elephant'), 1.65, 'éléphant 1,65');
      assertEq(chargeMultFor('horse_archer'), 0, 'cavalier archer exclu');
      assertEq(chargeMultFor('conscript'), 0, 'défaut : pas de bonus de charge');
      assertEq(chargeMultFor('inconnu'), 0);
      assertEq(chargeMultFor(undefined), 0);
    },
  },
  {
    name: 'charge: cohérence des defId de la table avec les données de factions réelles',
    fn: async () => {
      const f = await factions();
      const byId = new Map(allDefs(f).map(d => [d.id, d]));
      for (const defId of Object.keys(CHARGE_MULT_BY_DEFID)) {
        assert(byId.has(defId), 'defId de la table de charge présent dans les data: ' + defId);
      }
      // L'exemple de contrôle du doc s'appuie sur les vraies stats du chevalier
      // lourd (kingdom.json) : 26 de dégâts slash.
      const hk = byId.get('heavy_knight');
      assertEq(hk.damage, 26, 'heavy_knight damage 26 (exemple du doc)');
      assertEq(hk.damageType, 'slash', 'heavy_knight damageType slash');
    },
  },
  {
    name: 'projectiles: projectileSpec — valeurs contractuelles par kind réel de combatTick.js',
    fn: () => {
      // Kinds réels trouvés dans PROJECTILE_SPEED (combatTick.js), alignés sur
      // PROJECTILES (src/data.js) : arrow, bolt, stone, fire, magic, axe, spear.
      assertEq(PROJECTILE_DEFAULT_SPEC.speed, 24);
      assertEq(PROJECTILE_DEFAULT_SPEC.radius, 0.12);
      const arrow = projectileSpec('arrow'); // flèche 32 m/s, 0,12 m
      assertEq(arrow.speed, 32); assertEq(arrow.radius, 0.12);
      const bolt = projectileSpec('bolt'); // carreau 44 m/s, 0,12 m
      assertEq(bolt.speed, 44); assertEq(bolt.radius, 0.12);
      // 'stone' est le kind réel utilisé pour les pierres de siège dans
      // combatTick.js et les data (mangonel, pierrier, trebuchet) : 16 m/s, 0,45 m.
      const stone = projectileSpec('stone');
      assertEq(stone.speed, 16); assertEq(stone.radius, 0.45);
      // « autre » : fire, magic, axe, spear et tout kind inconnu → 24 m/s, 0,12 m.
      for (const kind of ['fire', 'magic', 'axe', 'spear', 'inconnu', undefined]) {
        const s = projectileSpec(kind);
        assertEq(s.speed, 24, 'vitesse « autre »: ' + kind);
        assertEq(s.radius, 0.12, 'rayon « autre »: ' + kind);
      }
      // Écarts documentés avec PROJECTILE_SPEED existant (combatTick.js) :
      // arrow 30→32, bolt 38→44, stone 18→16, fire 22→24, magic 26→24,
      // axe 14→24, spear 16→24, défaut 25→24 m/s ; rayons inexistants avant.
    },
  },
  {
    name: 'projectiles: cohérence avec les kinds des données + copie fraîche + cas slinger documenté',
    fn: async () => {
      const f = await factions();
      const defs = allDefs(f);
      const kinds = new Set();
      for (const d of defs) {
        if (d.projectile) kinds.add(d.projectile);
        if (d.attack && d.attack.projectile) kinds.add(d.attack.projectile);
      }
      assert(kinds.has('stone'), 'les machines de siège utilisent le kind stone');
      for (const k of kinds) {
        const s = projectileSpec(k);
        assert(s.speed > 0 && s.radius > 0, 'spec valide pour le kind des data: ' + k);
      }
      // projectileSpec renvoie une copie : modifier le résultat ne touche pas
      // à la table exportée.
      const s1 = projectileSpec('arrow');
      s1.speed = 999;
      assertEq(projectileSpec('arrow').speed, 32);
      assertEq(PROJECTILE_SPECS.arrow.speed, 32);
      // Cas documenté (écart 3 du header) : « slinger » (desert.json) utilise
      // aussi le kind 'stone' sans être une machine de siège — projectileSpec
      // lui applique la spec pierre de siège (16 m/s, 0,45 m). À arbitrer par
      // l'intégrateur (renommer son kind dans les data + PROJECTILES de
      // src/data.js) s'il faut le distinguer.
      const slinger = defs.find(d => d.id === 'slinger');
      // Arbitrage intégrateur (2026-12-30) : le slinger utilise désormais le
      // kind 'sling' (spec « autre » 24 m/s / 0,12 m) au lieu de 'stone'.
      if (slinger) assertEq(slinger.projectile, 'sling', 'slinger utilise le kind sling (arbitrage intégrateur)');
    },
  },
  {
    name: 'miss: missOffset — amplitude 1,5 m + rayon, perpendiculaire au tir, signe au rng',
    fn: () => {
      assertEq(MISS_LATERAL_BASE, 1.5);
      const rngLow = { float: () => 0.3 };  // < 0,5 → signe −1
      const rngHigh = { float: () => 0.7 }; // ≥ 0,5 → signe +1
      const targetRadius = 0.6;
      const amp = MISS_LATERAL_BASE + targetRadius; // 2,1 m
      // Tir vers +x.
      const a = missOffset(rngLow, 1, 0, targetRadius);
      const b = missOffset(rngHigh, 1, 0, targetRadius);
      assertClose(Math.hypot(a.dx, a.dz), amp, 1e-9, 'amplitude = 1,5 + rayon de la cible');
      assertClose(Math.hypot(b.dx, b.dz), amp, 1e-9);
      // Perpendiculaire à la direction du tir : produit scalaire nul.
      assertClose(a.dx * 1 + a.dz * 0, 0, 1e-9, 'perpendiculaire (signe −)');
      assertClose(b.dx * 1 + b.dz * 0, 0, 1e-9, 'perpendiculaire (signe +)');
      // Signes opposés selon le jet du rng.
      assertClose(a.dx, -b.dx, 1e-9, 'signes opposés (dx)');
      assertClose(a.dz, -b.dz, 1e-9, 'signes opposés (dz)');
      assert(a.dz !== 0 && b.dz !== 0, 'décalage non nul');
      // Direction non normalisée en entrée : (2,0) ≡ (1,0).
      const c = missOffset(rngHigh, 2, 0, targetRadius);
      assertClose(c.dx, b.dx, 1e-9); assertClose(c.dz, b.dz, 1e-9);
      // Direction quelconque (3,4) : toujours perpendiculaire, amplitude 1,5.
      const d = missOffset(rngHigh, 3, 4, 0);
      assertClose(d.dx * 3 + d.dz * 4, 0, 1e-9, 'perpendiculaire à (3,4)');
      assertClose(Math.hypot(d.dx, d.dz), 1.5, 1e-9);
      // Direction nulle : convention (1,0), pas de NaN.
      const e = missOffset(rngHigh, 0, 0, 0.5);
      assertClose(Math.hypot(e.dx, e.dz), 2.0, 1e-9);
      assertClose(e.dx, 0, 1e-9);
      // Un seul jet rng par tir raté (précalcul dans un ordre stable).
      let calls = 0;
      const rngCount = { float: () => { calls++; return 0.7; } };
      missOffset(rngCount, 1, 0, 0.6);
      assertEq(calls, 1, 'un seul jet rng par missOffset');
    },
  },
  {
    name: 'zone: splashFalloff — paliers 1 / 0,65 / 0,30 / 0 et bornes incluses (R = 3,5 mangonel)',
    fn: () => {
      const R = 3.5; // splash du mangonel (kingdom.json)
      assertEq(splashFalloff(1, R), 1.0, 'd=1 ≤ R/3 ≈ 1,167 → plein');
      assertEq(splashFalloff(2, R), 0.65, 'd=2 ≤ 2R/3 ≈ 2,333 → 65 %');
      assertEq(splashFalloff(3, R), 0.30, 'd=3 ≤ R → 30 %');
      assertEq(splashFalloff(4, R), 0, 'd=4 > R → 0');
      // Bornes exactes incluses (R/3, 2R/3, R).
      assertEq(splashFalloff(R / 3, R), 1.0, 'borne R/3 incluse → 1,0');
      assertEq(splashFalloff((2 * R) / 3, R), 0.65, 'borne 2R/3 incluse → 0,65');
      assertEq(splashFalloff(R, R), 0.30, 'borne R incluse → 0,30');
      assertEq(splashFalloff(R + 1e-9, R), 0, 'juste au-delà de R → 0');
      // Centre de la zone : plein. Pas de zone (R ≤ 0) : 0.
      assertEq(splashFalloff(0, R), 1.0);
      assertEq(splashFalloff(0, 0), 0);
      assertEq(splashFalloff(1, 0), 0);
    },
  },
  {
    name: 'zone: zoneFriendFactor — 0,5 pour un tir de siège, 0 sinon (pas de tir ami)',
    fn: () => {
      assertEq(zoneFriendFactor(true), 0.5, 'tir de siège touche aussi les amis à 50 % du brut de zone');
      assertEq(zoneFriendFactor(false), 0, 'autres zones sans tir ami');
    },
  },
  {
    name: 'embuscade: ambushEligible — ≥ 4 s caché, recharge 15 s, furtivité requise',
    fn: () => {
      assertEq(AMBUSH_HIDDEN_MIN, 4);
      assertEq(AMBUSH_RECHARGE, 15);
      assertEq(AMBUSH_MULT, 1.5);
      const now = 100;
      const u = { stealthActive: true, stealthSince: now - 3 };
      assertEq(ambushEligible(u, now), false, 'caché depuis 3 s < 4 s');
      u.stealthSince = now - 3.999;
      assertEq(ambushEligible(u, now), false, 'juste sous 4 s');
      u.stealthSince = now - 4;
      assertEq(ambushEligible(u, now), true, '4 s pile : éligible (ambushReadyAt absent = prêt)');
      // Après utilisation : ambushReadyAt = now + 15 → inéligible pendant 15 s.
      const mult = consumeAmbush(u, now);
      assertEq(mult, AMBUSH_MULT, 'consumeAmbush renvoie le multiplicateur 1,5');
      assertEq(u.ambushReadyAt, now + 15);
      assertEq(ambushEligible(u, now), false, 'recharge en cours');
      assertEq(ambushEligible(u, now + 14.9), false, 'encore en recharge à 14,9 s');
      assertEq(ambushEligible(u, now + 15), true, 'recharge écoulée à 15 s, toujours caché');
      // Sortie de furtivité → plus d'embuscade.
      u.stealthActive = false;
      assertEq(ambushEligible(u, now + 15), false, 'plus furtif → plus d embuscade');
      // stealthSince absent → jamais éligible ; null → false.
      assertEq(ambushEligible({ stealthActive: true }, now), false, 'stealthSince absent');
      assertEq(ambushEligible(null, now), false);
      // ambushReadyAt déjà passé → prêt.
      assertEq(ambushEligible(
        { stealthActive: true, stealthSince: now - 10, ambushReadyAt: now - 1 }, now,
      ), true, 'recharge passée depuis longtemps');
    },
  },
  {
    name: 'siège: siegeFireDelay/siegeMinRange — pierrier 1 s/3 m, machines lourdes 2 s/6 m, défaut 0',
    fn: () => {
      assertEq(SIEGE_HEAVY_FIRE_DELAY, 2);
      assertEq(SIEGE_HEAVY_MIN_RANGE, 6);
      assertEq(SIEGE_PIERRIER_FIRE_DELAY, 1);
      assertEq(SIEGE_PIERRIER_MIN_RANGE, 3);
      const pierrier = { id: 'pierrier', tags: ['siege'] };
      const mangonel = { id: 'mangonel', tags: ['siege'] };
      const knight = { id: 'heavy_knight', tags: ['elite', 'cavalry'] };
      assertEq(siegeFireDelay(pierrier), 1); assertEq(siegeMinRange(pierrier), 3);
      assertEq(siegeFireDelay(mangonel), 2); assertEq(siegeMinRange(mangonel), 6);
      assertEq(siegeFireDelay(knight), 0); assertEq(siegeMinRange(knight), 0);
      assertEq(siegeFireDelay({ id: 'x' }), 0, 'sans tag siege → 0');
      assertEq(siegeMinRange({ id: 'x' }), 0);
      assertEq(siegeFireDelay(null), 0);
      assertEq(siegeMinRange(undefined), 0);
      assertEq(isSiegeMachine(pierrier), true);
      assertEq(isSiegeMachine(mangonel), true);
      assertEq(isSiegeMachine(knight), false);
      assertEq(isSiegeMachine(null), false);
    },
  },
  {
    name: 'siège: cohérence avec les defs réels (mangonel, pierrier, trebuchet) + cas war_elephant documenté',
    fn: async () => {
      const f = await factions();
      const byId = new Map(allDefs(f).map(d => [d.id, d]));
      const mangonel = byId.get('mangonel');
      const pierrier = byId.get('pierrier');
      const trebuchet = byId.get('trebuchet');
      assert(mangonel && pierrier && trebuchet, 'defs de siège présentes dans les data');
      assertEq(siegeFireDelay(mangonel), 2); assertEq(siegeMinRange(mangonel), 6);
      assertEq(siegeFireDelay(pierrier), 1); assertEq(siegeMinRange(pierrier), 3);
      assertEq(siegeFireDelay(trebuchet), 2); assertEq(siegeMinRange(trebuchet), 6);
      // Arbitrage intégrateur (2026-12-30) : war_elephant porte le tag 'siege'
      // dans desert.json alors que c'est une bête de mêlée → isSiegeMachine
      // exclut les bêtes, donc AUCUNE contrainte de siège ne lui est appliquée.
      const elephant = byId.get('war_elephant');
      assert(elephant.tags.includes('siege'), 'war_elephant porte le tag siege dans les data');
      assertEq(siegeFireDelay(elephant), 0, 'bête exclue des contraintes de siège (arbitrage)');
      assertEq(siegeMinRange(elephant), 0, 'bête exclue des contraintes de siège (arbitrage)');
    },
  },
  {
    name: 'abort: ATTACK_ABORT_RECOVERY = 0,4 s (attaque interrompue avant contact)',
    fn: () => {
      assertEq(ATTACK_ABORT_RECOVERY, 0.4, 'récupération 0,4 s contractuelle');
      assertEq(abortedAttackRecovery(), 0.4);
    },
  },
  {
    name: 'portée: edgeDistance — distance entre bords, plancher 0',
    fn: () => {
      // Deux unités à 5 m centre-à-centre, rayons 0,45 et 0,65 → 3,9 m entre bords.
      assertClose(edgeDistance(0, 0, 0.45, 5, 0, 0.65), 3.9, 1e-9);
      assertClose(edgeDistance(5, 0, 0.65, 0, 0, 0.45), 3.9, 1e-9, 'symétrique');
      // Plancher 0 quand les gabarits se chevauchent.
      assertEq(edgeDistance(0, 0, 0.45, 0.5, 0, 0.65), 0);
      assertEq(edgeDistance(0, 0, 1, 0, 0, 1), 0);
      // Diagonale 3-4-5 sans rayons ; rayons absents traités comme 0.
      assertClose(edgeDistance(0, 0, 0, 3, 4, 0), 5, 1e-9);
      assertClose(edgeDistance(0, 0, undefined, 10, 0, undefined), 10, 1e-9);
    },
  },
];
