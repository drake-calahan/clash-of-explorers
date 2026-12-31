// Détails de résolution d'attaque — compléments contractuels des règles v1.0
// (01-REGLES.md « Les lignes de rupture », sections « Résolution d'une attaque »,
// « Charge, contre-charge, chute », « Zones, terrain et renseignement ») qui
// manquent à src/core/combat.js et src/core/sim/combatTick.js.
//
// Helpers PURS : aucun état module-level mutable, aucun RNG interne (le rng est
// passé en paramètre), aucun DOM, aucun import de src/render/. Itération et
// calcul déterministes. Testable sous Node.
//
// CHAMPS D'ENTITÉ LUS PAR CE MODULE (entretenus par l'intégrateur) :
//   u.stealthActive (bool, existant — entity.js/morale.js) : furtivité active.
//   u.stealthSince  (number, game.time) : instant où la furtivité est devenue
//                   active. À poser dans updateStealth (sim/morale.js) à chaque
//                   transition stealthActive false → true. Absent → jamais
//                   éligible à l'embuscade.
//   u.ambushReadyAt (number, game.time) : instant à partir duquel une nouvelle
//                   embuscade est possible (recharge 15 s, posée par
//                   consumeAmbush après une embuscade). Absent → prêt.
//
// ÉCARTS DOCUMENTÉS AVEC L'EXISTANT (pour l'intégrateur) :
//   1. computeDamage (combat.js) multiplie flank × charge(×2 en dur) ×
//      ambush(×1.5) SANS plafond. La règle contractuelle est
//      position = min(2,25, angle × max(charge, embuscade)) avec une table de
//      charge par unité (CHARGE_MULT_BY_DEFID) — d'où positionMultiplier
//      ci-dessous, à utiliser dans le rewiring de computeDamage.
//   2. PROJECTILE_SPEED (combatTick.js) vs vitesses contractuelles
//      (projectileSpec) : arrow 30→32, bolt 38→44, stone 18→16, fire 22→24,
//      magic 26→24, axe 14→24, spear 16→24, défaut 25→24 m/s. Aucun rayon
//      n'existait : 0,12 m par défaut, 0,45 m pour la pierre de siège.
//   3. Le kind 'stone' est aussi utilisé par « slinger » (desert.json), qui
//      n'est PAS une machine de siège : projectileSpec('stone') lui applique
//      la spec pierre de siège (16 m/s, 0,45 m). Pour distinguer, renommer son
//      projectile dans les data (ex. 'sling_stone', retombé sur la spec
//      « autre » 24 m/s / 0,12 m) — la validation data (PROJECTILES dans
//      src/data.js) devra alors accepter ce nouveau kind.
//   4. « war_elephant » porte le tag 'siege' dans les data alors que c'est une
//      bête de mêlée (range 2,6, sans projectile) : avec la règle « tag siege
//      hors pierrier », siegeFireDelay/siegeMinRange lui renvoient 2 s / 6 m.
//      À arbitrer par l'intégrateur : retirer le tag 'siege' de war_elephant
//      dans desert.json, ou exclure les bêtes dans isSiegeMachine.

import { dist } from '../entity.js';

// ---------------------------------------------------------------------------
// 1. Position (débordement × charge/embuscade), plafond contractuel 2,25
// ---------------------------------------------------------------------------

export const POSITION_MAX = 2.25;

// Coefficients de charge C par defId (01-REGLES.md « Charge, contre-charge,
// chute » : chevalier 2, connétable 1,6, éclaireurs montés et satrap 1,35,
// chamelier 1,5, éléphant 1,65 ; cavalier archer exclu). 0 = pas de bonus de
// charge (unité non éligible ou charge annulée, ex. arrêt de pique).
export const CHARGE_MULT_BY_DEFID = {
  heavy_knight: 2,
  marshal: 1.6,
  light_cavalry: 1.35,
  horse_scout: 1.35,
  satrap: 1.35,
  camel_rider: 1.5,
  war_elephant: 1.65,
  horse_archer: 0, // cavalier archer exclu de la charge
};

export function chargeMultFor(defId) {
  return CHARGE_MULT_BY_DEFID[defId] ?? 0;
}

// Multiplicateur de position contractuel :
//   min(2,25, angleMult × max(chargeMult, ambushMult))
// - angleMult : flankMultiplier (combat.js) — dos 1,25, côté 1,10, sinon 1.
//   Forcé à 1 si le défenseur est une fortification (ouvrages sans angle).
// - chargeMult : chargeMultFor(defId) si l'attaquant charge, 0 sinon.
// - ambushMult : AMBUSH_MULT (1,5) si embuscade, 0 sinon.
// Une valeur ≤ 0 (ou absente) de chargeMult/ambushMult signifie « pas de
// bonus » et vaut 1 dans le max — sinon une attaque sans charge ni embuscade
// donnerait position 0. angleMult ≤ 0 est traité pareil (défaut 1).
export function positionMultiplier(angleMult, chargeMult, ambushMult, defenderIsFortification = false) {
  const angle = defenderIsFortification ? 1 : (angleMult > 0 ? angleMult : 1);
  const charge = chargeMult > 0 ? chargeMult : 1;
  const ambush = ambushMult > 0 ? ambushMult : 1;
  return Math.min(POSITION_MAX, angle * Math.max(charge, ambush));
}

// ---------------------------------------------------------------------------
// 2. Spécifications de projectiles (rayons et vitesses contractuels)
// ---------------------------------------------------------------------------

// Clés = kinds de projectile utilisés dans combatTick.js (PROJECTILE_SPEED) et
// validés par src/data.js (PROJECTILES) : arrow, bolt, stone, fire, magic,
// axe, spear. Seul 'stone' est une pierre de siège (0,45 m, 16 m/s) ; tout le
// reste retombe sur la spec « autre » (0,12 m, 24 m/s) — voir écart 3 en
// header pour le cas « slinger ».
export const PROJECTILE_SPECS = {
  arrow: { speed: 32, radius: 0.12 }, // flèche
  bolt: { speed: 44, radius: 0.12 },  // carreau
  stone: { speed: 16, radius: 0.45 }, // pierre de siège
  sling: { speed: 24, radius: 0.12 }, // fronde (slinger) — « autre » : 24 m/s, 0,12 m
  // Arbitrage intégrateur (2026-12-30) : le slinger utilisait le kind 'stone'
  // (spec siège 16 m/s / 0,45 m) — renommé en 'sling' dans desert.json +
  // src/data.js PROJECTILES pour hériter de la spec « autre » contractuelle.
};

export const PROJECTILE_DEFAULT_SPEC = { speed: 24, radius: 0.12 }; // autre

// Renvoie une COPIE (l'appelant peut modifier sans affecter la table).
export function projectileSpec(kind) {
  const spec = PROJECTILE_SPECS[kind] || PROJECTILE_DEFAULT_SPEC;
  return { speed: spec.speed, radius: spec.radius };
}

// ---------------------------------------------------------------------------
// 3. Décalage latéral d'un tir raté (1,5 m + rayon de la cible, signe au RNG)
// ---------------------------------------------------------------------------

export const MISS_LATERAL_BASE = 1.5;

// Décalage latéral à appliquer au point d'impact d'un tir raté : amplitude
// 1,5 m + rayon de la cible, direction perpendiculaire à (dirX, dirZ)
// (normalisée en interne), signe tiré par rng.float() (< 0,5 → −1, sinon +1).
// Renvoie { dx, dz } à ajouter au point visé. Si la direction est nulle,
// on utilise (1, 0) par convention.
export function missOffset(rng, dirX, dirZ, targetRadius) {
  const len = Math.hypot(dirX, dirZ);
  const nx = len > 0 ? dirX / len : 1;
  const nz = len > 0 ? dirZ / len : 0;
  // perpendiculaire = rotation de +90° : (-nz, nx)
  const px = -nz;
  const pz = nx;
  const sign = rng.float() < 0.5 ? -1 : 1;
  const amp = MISS_LATERAL_BASE + (targetRadius || 0);
  return { dx: px * sign * amp, dz: pz * sign * amp };
}

// ---------------------------------------------------------------------------
// 4. Zones (splash) : décroissance par distance au bord le plus proche
// ---------------------------------------------------------------------------

// Facteur de dégâts de zone selon la distance d au bord le plus proche de
// l'entité (le caller passe DÉJÀ cette distance, pas la distance au centre) :
//   d ≤ R/3 → 1,0 ; d ≤ 2R/3 → 0,65 ; d ≤ R → 0,30 ; au-delà → 0.
// Bornes incluses. R ≤ 0 → pas de zone → 0.
export function splashFalloff(d, R) {
  if (!(R > 0)) return 0;
  if (d <= R / 3) return 1.0;
  if (d <= (2 * R) / 3) return 0.65;
  if (d <= R) return 0.30;
  return 0;
}

export const ZONE_FRIEND_FACTOR_SIEGE = 0.5;

// Fraction du brut de zone appliquée aux amis dans la zone : 0,5 pour un tir
// de siège (touche aussi les amis), 0 sinon (pas de tir ami).
export function zoneFriendFactor(isSiege) {
  return isSiege ? ZONE_FRIEND_FACTOR_SIEGE : 0;
}

// ---------------------------------------------------------------------------
// 5. Embuscade (première frappe depuis la furtivité)
// ---------------------------------------------------------------------------

export const AMBUSH_HIDDEN_MIN = 4;  // secondes cachées requises
export const AMBUSH_RECHARGE = 15;   // secondes de recharge après une embuscade
export const AMBUSH_MULT = 1.5;      // multiplicateur d'embuscade

// Éligible à l'embuscade si : furtivité active, cachée depuis au moins
// AMBUSH_HIDDEN_MIN secondes (u.stealthSince), et recharge écoulée
// (u.ambushReadyAt ≤ now, absent = prêt). « now » = game.time.
export function ambushEligible(u, now) {
  if (!u || u.stealthActive !== true) return false;
  if (typeof u.stealthSince !== 'number') return false;
  if (now - u.stealthSince < AMBUSH_HIDDEN_MIN) return false;
  if (typeof u.ambushReadyAt === 'number' && now < u.ambushReadyAt) return false;
  return true;
}

// Consomme l'embuscade : pose u.ambushReadyAt = now + AMBUSH_RECHARGE et
// renvoie le multiplicateur à appliquer (AMBUSH_MULT). À appeler dans
// doAttack (combatTick.js) au moment où l'embuscade est résolue, en plus de
// sortir l'unité de furtivité (stealthActive = false, revealedTimer).
export function consumeAmbush(u, now) {
  u.ambushReadyAt = now + AMBUSH_RECHARGE;
  return AMBUSH_MULT;
}

// ---------------------------------------------------------------------------
// 6. Contraintes de tir des machines de siège
// ---------------------------------------------------------------------------

export const SIEGE_HEAVY_FIRE_DELAY = 2;   // machines lourdes : immobiles 2 s avant feu
export const SIEGE_HEAVY_MIN_RANGE = 6;    // machines lourdes : portée mini 6 m
export const SIEGE_PIERRIER_FIRE_DELAY = 1; // pierrier : 1 s
export const SIEGE_PIERRIER_MIN_RANGE = 3;  // pierrier : 3 m

// Machine de siège au sens des contraintes de tir : def.id 'pierrier'
// (contraintes allégées) ou tag 'siege' (machine lourde). Voir écart 4 en
// header pour le cas war_elephant (tag 'siege' porté par une bête de mêlée).
export function isSiegeMachine(def) {
  if (!def) return false;
  // Arbitrage intégrateur (2026-12-30) : war_elephant porte le tag 'siege'
  // alors que c'est une bête de mêlée — exclure les bêtes des contraintes de
  // siège (délai d'immobilité / portée min ne s'appliquent pas à elles).
  if ((def.tags || []).includes('beast')) return false;
  if (def.id === 'pierrier') return true;
  return (def.tags || []).includes('siege');
}

// Délai d'immobilité requis avant de faire feu (secondes). 0 = aucune
// contrainte (unité ordinaire).
export function siegeFireDelay(def) {
  if (!isSiegeMachine(def)) return 0; // arbitrrage intégrateur : bêtes exclues
  if (def.id === 'pierrier') return SIEGE_PIERRIER_FIRE_DELAY;
  return SIEGE_HEAVY_FIRE_DELAY;
}

// Portée minimale de tir en mètres (distance entre bords, voir edgeDistance).
// 0 = aucune contrainte.
export function siegeMinRange(def) {
  if (!isSiegeMachine(def)) return 0; // arbitrrage intégrateur : bêtes exclues
  if (def.id === 'pierrier') return SIEGE_PIERRIER_MIN_RANGE;
  return SIEGE_HEAVY_MIN_RANGE;
}

// ---------------------------------------------------------------------------
// 7. Attaque interrompue avant contact
// ---------------------------------------------------------------------------

// Récupération après une attaque interrompue avant contact (aucun dégât) :
// 0,4 s pendant lesquels l'unité ne peut pas réattaquer.
export const ATTACK_ABORT_RECOVERY = 0.4;

export function abortedAttackRecovery() {
  return ATTACK_ABORT_RECOVERY;
}

// ---------------------------------------------------------------------------
// 8. Portée mesurée entre bords
// ---------------------------------------------------------------------------

// Distance entre les bords de deux gabarits circulaires : distance centre à
// centre moins les deux rayons, plancher 0 (gabarits qui se chevauchent).
// À utiliser partout où la règle mesure une portée « entre bords »
// (portée d'attaque, portée mini de siège, intervals de formation…).
export function edgeDistance(ax, az, aRadius, bx, bz, bRadius) {
  return Math.max(0, dist(ax, az, bx, bz) - (aRadius || 0) - (bRadius || 0));
}
