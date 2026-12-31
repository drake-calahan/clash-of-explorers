// Tests de src/core/sim/moraleDetails.js — compléments « Peur, cohésion et
// contre-jeu » (01-REGLES.md, règles v1.0 phase 5). Helpers purs vérifiés sur
// mocks minimaux (game factice + vrai SpatialHash de src/core/spatial.js) ;
// conformité des seuils de combat.js vérifiée par import direct. Aucun fichier
// existant n'est modifié.
import {
  MORALE_LOSS_PER_HP_FRACTION, moraleLossOnDamage,
  ALLY_DEATH_RADIUS, ALLY_DEATH_HIT, ALLY_DEATH_CAP_PER_SEC, allyDeathMoraleHit,
  CHEF_DEATH_RADIUS, CHEF_DEATH_HIT, chefDeathMoraleHit,
  DORSAL_PENALTY, DORSAL_DELAY, dorsalPenaltyDue,
  FEAR_AURA_MULT, fearAuraRate, friendlyAuraRate,
  CALM_REGEN_DELAY, CALM_REGEN_RATE,
  CHARGE_FORBIDDEN_PCT, chargeForbidden,
  FLEE_SPEED_MULT, findRefuge,
  FLEE_REGEN_MIN_TIME, OUT_OF_MELEE_MIN_TIME, FLEE_REGEN_RATE, fleeRegainRate,
  RALLY_THRESHOLD_PCT, RALLY_FEAR_RESIST, rallyCheck, fearResisted,
  CHEF_RALLY_CD, chefRallyAvailable,
  TRAPPED_EXIT_STEP_M, trappedUnitExit,
  MORALE_CAUSES, dominantMoraleCause,
} from '../src/core/sim/moraleDetails.js';
import {
  moraleState, moraleDamageMult, moralePrecisionPenalty, movementSpeed,
} from '../src/core/combat.js';
import { SpatialHash } from '../src/core/spatial.js';
import { assert, assertEq, assertClose } from './helpers.mjs';

// --- Fabriques de mock minimales ---
// game factice : seuls les champs lus par le module sont présents. Les entités
// mockées portent leur `def` en direct → defOf (game.factions) n'est jamais
// appelé. Le hash spatial est le vrai SpatialHash (même comportement que tick).
function mockGame() {
  return {
    time: 0,
    entities: new Map(),
    spatial: new SpatialHash(8),
    factions: {},
    nextId: 1,
  };
}

function addUnit(game, owner, x, z, extra = {}) {
  const u = {
    id: game.nextId++, type: 'unit', owner, factionId: 'kingdom', defId: 'levy',
    x, z, hp: 100, maxHp: 100, morale: 100, moraleMax: 100,
    dead: false, routing: 0, def: { id: 'levy' },
    ...extra,
  };
  game.entities.set(u.id, u);
  game.spatial.insert(u);
  return u;
}

function addBuilding(game, owner, x, z, extra = {}) {
  const b = {
    id: game.nextId++, type: 'building', owner, factionId: 'kingdom', defId: 'house',
    x, z, built: 1, dead: false, def: { id: 'house', isAnchor: false },
    ...extra,
  };
  game.entities.set(b.id, b);
  game.spatial.insert(b);
  return b;
}

// Les 8 directions de trappedUnitExit, dans le même ordre stable que le module.
const EXIT_DIRS = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];

export const tests = [
  {
    name: 'moraleDetails: moraleLossOnDamage = 40 × fraction des PV max perdus',
    fn: () => {
      assertEq(MORALE_LOSS_PER_HP_FRACTION, 40);
      assertClose(moraleLossOnDamage(50, 200), 10, 1e-9, '50/200 → 10');
      assertClose(moraleLossOnDamage(200, 200), 40, 1e-9, '200/200 → 40');
      assertEq(moraleLossOnDamage(0, 200), 0, 'zéro dégât → zéro perte');
      assertEq(moraleLossOnDamage(50, 0), 0, 'maxHp nul → protégé');
    },
  },
  {
    name: 'moraleDetails: mort d un allié militaire à 8 m = −5 (plafond −15/s exporté), au-delà 0',
    fn: () => {
      assertEq(ALLY_DEATH_RADIUS, 8);
      assertEq(ALLY_DEATH_HIT, -5);
      assertEq(ALLY_DEATH_CAP_PER_SEC, 15, 'plafond contractuel −15 par seconde');
      assertEq(allyDeathMoraleHit(7.9), -5);
      assertEq(allyDeathMoraleHit(8), -5, 'borne 8 m incluse (≤ 8 m)');
      assertEq(allyDeathMoraleHit(8.1), 0);
    },
  },
  {
    name: 'moraleDetails: mort du chef à 16 m = −18 (une seule fois, gérée par le caller), au-delà 0',
    fn: () => {
      assertEq(CHEF_DEATH_RADIUS, 16);
      assertEq(CHEF_DEATH_HIT, -18);
      assertEq(chefDeathMoraleHit(15.9), -18);
      assertEq(chefDeathMoraleHit(16), -18, 'borne 16 m incluse (≤ 16 m)');
      assertEq(chefDeathMoraleHit(16.1), 0);
    },
  },
  {
    name: 'moraleDetails: contact dorsal −8 avec délai 6 s entre deux applications (dorsalPenaltyDue)',
    fn: () => {
      assertEq(DORSAL_PENALTY, 8);
      assertEq(DORSAL_DELAY, 6);
      assertEq(dorsalPenaltyDue({}, 100), true, 'jamais appliquée → due');
      assertEq(dorsalPenaltyDue({ dorsalAt: 95 }, 100), false, 'appliquée il y a 5 s → pas encore');
      assertEq(dorsalPenaltyDue({ dorsalAt: 94 }, 100), true, 'appliquée il y a 6 s → due');
      assertEq(dorsalPenaltyDue({ dorsalAt: 0 }, 5.9), false, 'dorsalAt = 0 respecté');
      assertEq(dorsalPenaltyDue({ dorsalAt: 0 }, 6), true, 'borne 6 s incluse');
    },
  },
  {
    name: 'moraleDetails: peur = −2 × plus forte aura applicable seule ; aura amie = plus forte valeur (pas le cumul)',
    fn: () => {
      assertEq(FEAR_AURA_MULT, 2);
      assertEq(fearAuraRate([2, 5, 3]), -10, 'max 5 × −2, pas le cumul (−20)');
      assertEq(fearAuraRate([4]), -8);
      assertEq(fearAuraRate([]), 0, 'tableau vide → 0');
      assertEq(friendlyAuraRate([2, 5, 3]), 5, 'max seul, pas le cumul (10)');
      assertEq(friendlyAuraRate([7]), 7);
      assertEq(friendlyAuraRate([]), 0, 'tableau vide → 0');
    },
  },
  {
    name: 'moraleDetails: récupération de calme +4/s après 5 s sans perte ni peur (constantes contractuelles)',
    fn: () => {
      assertEq(CALM_REGEN_DELAY, 5);
      assertEq(CALM_REGEN_RATE, 4);
    },
  },
  {
    name: 'moraleDetails: charge interdite sous 30 % du moral (30 % pile autorisé)',
    fn: () => {
      assertEq(CHARGE_FORBIDDEN_PCT, 0.3);
      assertEq(chargeForbidden(29, 100), true);
      assertEq(chargeForbidden(30, 100), false, '30 % pile : « sous 30 % » est strict');
      assertEq(chargeForbidden(0, 0), false, 'moraleMax nul → protégé');
      assertEq(chargeForbidden(0, 100), true);
    },
  },
  {
    name: 'moraleDetails: fuite ×1,2 — findRefuge : ancre prioritaire, sinon bâtiment allié accessible le plus proche, sinon position',
    fn: () => {
      assertEq(FLEE_SPEED_MULT, 1.2);
      // Ancre alliée prioritaire, même lointaine : unité (100,100), ancre (31,121)
      const g1 = mockGame();
      const u1 = addUnit(g1, 1, 100, 100);
      addBuilding(g1, 1, 31, 121, { defId: 'anchor', def: { id: 'anchor', isAnchor: true } });
      const r1 = findRefuge(g1, u1);
      assertClose(r1.x, 31, 1e-9, 'refuge = position de l ancre');
      assertClose(r1.z, 121, 1e-9, 'refuge = position de l ancre');
      // Sans ancre : bâtiment allié accessible (vivant, built ≥ 1) le plus proche
      const g2 = mockGame();
      const u2 = addUnit(g2, 1, 100, 100);
      addBuilding(g2, 1, 120, 100); // 20 m
      addBuilding(g2, 1, 110, 100); // 10 m → le plus proche
      addBuilding(g2, 1, 105, 100, { built: 0.5 }); // chantier : ignoré
      addBuilding(g2, 1, 102, 100, { dead: true }); // mort : ignoré
      addBuilding(g2, 2, 101, 100); // ennemi : ignoré
      const r2 = findRefuge(g2, u2);
      assertClose(r2.x, 110, 1e-9, 'bâtiment allié accessible le plus proche');
      assertClose(r2.z, 100, 1e-9);
      // Aucun refuge accessible → position actuelle de l'unité
      const g3 = mockGame();
      const u3 = addUnit(g3, 1, 100, 100);
      const r3 = findRefuge(g3, u3);
      assertClose(r3.x, 100, 1e-9, 'sans refuge → position de l unité');
      assertClose(r3.z, 100, 1e-9);
    },
  },
  {
    name: 'moraleDetails: regain en fuite ≥ 3/s après 4 s de fuite ET 2 s hors mêlée, même sous peur',
    fn: () => {
      assertEq(FLEE_REGEN_MIN_TIME, 4);
      assertEq(OUT_OF_MELEE_MIN_TIME, 2);
      assertEq(FLEE_REGEN_RATE, 3);
      assertEq(fleeRegainRate({ routingTime: 3.9, outOfMeleeTime: 5 }, 0.1), 0, 'fuite < 4 s');
      assertEq(fleeRegainRate({ routingTime: 4, outOfMeleeTime: 2 }, 0.1), 3, 'bornes 4 s / 2 s incluses');
      assertEq(fleeRegainRate({ routingTime: 10, outOfMeleeTime: 1.9 }, 0.1), 0, 'hors mêlée < 2 s');
      assertEq(fleeRegainRate({}, 0.1), 0, 'champs absents → 0');
    },
  },
  {
    name: 'moraleDetails: ralliement à 30 % du max avec 5 s de résistance à la peur',
    fn: () => {
      assertEq(RALLY_THRESHOLD_PCT, 0.3);
      assertEq(RALLY_FEAR_RESIST, 5);
      assertEq(rallyCheck({ morale: 29, moraleMax: 100 }), false);
      assertEq(rallyCheck({ morale: 30, moraleMax: 100 }), true, '30 % pile : repris');
      assertEq(rallyCheck({ morale: 30, moraleMax: 0 }), false, 'moraleMax nul → protégé');
      const now = 1000;
      const u = { fearResistUntil: now + RALLY_FEAR_RESIST }; // posé par l intégrateur au ralliement
      assertEq(fearResisted(u, now + 4), true, 'à now+4 : peur résistée');
      assertEq(fearResisted(u, now + 5), false, 'borne exacte : résistance terminée');
      assertEq(fearResisted(u, now + 6), false);
      assertEq(fearResisted({}, now), false, 'jamais rallié → pas de résistance');
    },
  },
  {
    name: 'moraleDetails: un seul ralliement de chef par unité toutes les 25 s',
    fn: () => {
      assertEq(CHEF_RALLY_CD, 25);
      const now = 1000;
      assertEq(chefRallyAvailable({ lastChefRallyAt: now - 24 }, now), false);
      assertEq(chefRallyAvailable({ lastChefRallyAt: now - 25 }, now), true, 'borne 25 s incluse');
      assertEq(chefRallyAvailable({}, now), true, 'jamais utilisé → disponible');
      assertEq(chefRallyAvailable({ lastChefRallyAt: 0 }, 24), false, 'lastChefRallyAt = 0 respecté (?? et non ||)');
      assertEq(chefRallyAvailable({ lastChefRallyAt: 0 }, 25), true);
    },
  },
  {
    name: 'moraleDetails: unité piégée — trappedUnitExit pointe vers la seule direction libre et reste ciblable',
    fn: () => {
      assertEq(TRAPPED_EXIT_STEP_M, 2);
      // Unité entourée de 7 ennemies à 2 m (7 premières directions) ; la 8e
      // direction (dx > 0, dz < 0) est libre.
      const g = mockGame();
      const u = addUnit(g, 1, 100, 100);
      for (let k = 0; k < 7; k++) {
        const [dx, dz] = EXIT_DIRS[k];
        const len = Math.hypot(dx, dz);
        addUnit(g, 2, u.x + (dx / len) * 2, u.z + (dz / len) * 2);
      }
      const exit = trappedUnitExit(g, u);
      assert(exit.dx > 0 && exit.dz < 0,
        'direction vers le côté libre (dx=' + exit.dx + ', dz=' + exit.dz + ')');
      assertClose(Math.hypot(exit.dx, exit.dz), 1, 1e-9, 'direction normalisée');
      assertClose(exit.dx, Math.SQRT1_2, 1e-9);
      assertClose(exit.dz, -Math.SQRT1_2, 1e-9);
      // Encerclement complet (8 ennemies) → pas de sortie {0,0} ; l unité RESTE
      // ciblable (constat de règle documenté dans le module, rien à coder).
      const g2 = mockGame();
      const u2 = addUnit(g2, 1, 100, 100);
      for (const [dx, dz] of EXIT_DIRS) {
        const len = Math.hypot(dx, dz);
        addUnit(g2, 2, u2.x + (dx / len) * 2, u2.z + (dz / len) * 2);
      }
      const none = trappedUnitExit(g2, u2);
      assertEq(none.dx, 0, 'encerclement complet → dx 0');
      assertEq(none.dz, 0, 'encerclement complet → dz 0');
    },
  },
  {
    name: 'moraleDetails: cause dominante du décrochage (u.lastMoraleCause)',
    fn: () => {
      assertEq(MORALE_CAUSES.length, 5);
      assertEq(dominantMoraleCause({ lastMoraleCause: 'fear' }), 'fear');
      assertEq(dominantMoraleCause({ lastMoraleCause: 'damage' }), 'damage');
      assertEq(dominantMoraleCause({ lastMoraleCause: 'allyDeath' }), 'allyDeath');
      assertEq(dominantMoraleCause({ lastMoraleCause: 'chefDeath' }), 'chefDeath');
      assertEq(dominantMoraleCause({ lastMoraleCause: 'dorsal' }), 'dorsal');
      assertEq(dominantMoraleCause({}), null, 'champ absent → null');
      assertEq(dominantMoraleCause({ lastMoraleCause: 'inconnu' }), null, 'valeur inconnue → null');
    },
  },
  {
    name: 'moraleDetails: seuils de combat.js conformes à 01-REGLES.md (≥60 % stable, <60 % ×0,8/−10, <30 % ×0,6/−20 + charge interdite)',
    fn: () => {
      // Bornes exactes du texte : « à 60 % ou plus, stable », « en dessous de
      // 60 % », « sous 30 % » (strict).
      assertEq(moraleState(100, 100), 'stable');
      assertEq(moraleState(60, 100), 'stable', '60 % pile → stable');
      assertEq(moraleState(59.9, 100), 'shaken');
      assertEq(moraleState(30, 100), 'shaken', '30 % pile → pas encore « sous 30 % »');
      assertEq(moraleState(29.9, 100), 'wavering');
      assertEq(moraleState(0, 100), 'routing');
      assertEq(moraleDamageMult('stable'), 1);
      assertEq(moraleDamageMult('shaken'), 0.8, '<60 % : dégâts ×0,8');
      assertEq(moraleDamageMult('wavering'), 0.6, '<30 % : dégâts ×0,6');
      assertEq(moralePrecisionPenalty('stable'), 0);
      assertEq(moralePrecisionPenalty('shaken'), 10, '<60 % : précision −10');
      assertEq(moralePrecisionPenalty('wavering'), 20, '<30 % : précision −20');
      // Cohérence chargeForbidden ↔ moraleState : interdite exactement quand
      // l état est 'wavering' ou 'routing' (sous 30 %).
      for (const m of [0, 15, 29.9, 30, 45, 59.9, 60, 100]) {
        const st = moraleState(m, 100);
        assertEq(chargeForbidden(m, 100), st === 'wavering' || st === 'routing',
          'chargeForbidden(' + m + ') cohérent avec moraleState=' + st);
      }
      // Fuite ×1,2 déjà appliquée par movementSpeed(opts.routing) — conforme
      // à FLEE_SPEED_MULT (ne pas doubler au câblage).
      assertClose(movementSpeed(5, { routing: true }), 5 * FLEE_SPEED_MULT, 1e-9, 'fuite ×1,2');
      // Écarts documentés (extensions hors texte, à trancher par l intégrateur —
      // une unité en fuite n attaque pas) : état 'routing' ×0,4 / −30.
      assertEq(moraleDamageMult('routing'), 0.4);
      assertEq(moralePrecisionPenalty('routing'), 30);
    },
  },
];
