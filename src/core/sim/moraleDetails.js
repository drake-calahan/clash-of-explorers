// Compléments « Peur, cohésion et contre-jeu » (01-REGLES.md, règles v1.0 — phase 5).
// Helpers PURS + constantes contractuelles que l'intégrateur câble dans
// entity.js, sim/morale.js, sim/combatTick.js et sim/charge.js. Ce module ne
// modifie aucun fichier existant, n'a aucun état mutable au niveau module et
// n'utilise aucun RNG : tout l'état vit dans les entités (champs u.*) ou game.
//
// CONTRAT DE CHAMPS (exhaustif) — champs lus par les helpers ci-dessous, à
// entretenir par l'intégrateur :
//   u.dorsalAt        (game.time | absent) — lu par dorsalPenaltyDue. Posé à
//                     `now` par l'intégrateur AU MOMENT où la pénalité dorsale
//                     (−DORSAL_PENALTY) est appliquée.
//   u.routingTime     (secondes) — lu par fleeRegainRate. Incrémenté de dt tant
//                     que l'unité fuit, remis à 0 au ralliement.
//   u.outOfMeleeTime  (secondes) — lu par fleeRegainRate. Incrémenté de dt hors
//                     mêlée, remis à 0 au contact corps-à-corps.
//   u.fearResistUntil (game.time | absent) — lu par fearResisted. Posé à
//                     now + RALLY_FEAR_RESIST lors du ralliement (reprise à 30 %).
//   u.lastChefRallyAt (game.time | absent) — lu par chefRallyAvailable. Posé à
//                     `now` lors d'un ralliement de chef (1 par unité / 25 s).
//   u.lastMoraleCause ('damage' | 'allyDeath' | 'chefDeath' | 'dorsal' | 'fear'
//                     | absent) — lu par dominantMoraleCause. Écrit par
//                     l'intégrateur à chaque perte de moral (cause de la dernière
//                     perte appliquée) pour « montrer la cause dominante du
//                     décrochage ».
//   u.chefDeathApplied (bool) OU set game-level (ex. u.chefDeathsApplied = Set
//                     d(ids de chefs), sérialisable en tableau) — « mort du chef
//                     une seule fois » : le caller filtré les chefs déjà appliqués
//                     AVANT d'appeler chefDeathMoraleHit. Ce module ne gère pas
//                     le « une seule fois », il fournit le helper pur.
//   u.morale, u.moraleMax — lus par rallyCheck et chargeForbidden.
//   u.owner, u.x, u.z, u.id, u.dead — lus par findRefuge et trappedUnitExit.
//   game.entities (Map), game.spatial (queryCircle) — lus par findRefuge et
//                     trappedUnitExit.
//
// ÉCARTS AVEC L'EXISTANT (constatés à la lecture, à aligner par l'intégrateur ;
// les chiffres de 01-REGLES.md sont contractuels) :
//   - entity.js applyDamage : morale −= dégâts × 0,1 (valeur absolue) → règle :
//     40 × fraction des PV max perdus (moraleLossOnDamage).
//   - entity.js killEntity : alliés à 10 m −8 → règle : 8 m −5 avec plafond
//     −15/s (allyDeathMoraleHit + ALLY_DEATH_CAP_PER_SEC, agrégation par le
//     caller) ; mort d'un héros : armée entière −20 → règle : chef à 16 m −18
//     une seule fois (chefDeathMoraleHit).
//   - sim/morale.js : peur appliquée −valeur×dt PAR aura, cumulée, sans ×2 ni
//     max-seul → fearAuraRate (−2 × la plus forte valeur applicable uniquement).
//   - sim/morale.js : aura morale amie cumulée (regen += valeur par aura) →
//     friendlyAuraRate (la plus forte valeur seule, pas le cumul).
//   - sim/morale.js : regen +1/s si inCombatTimer > 5 (et supplied, hors route) →
//     règle : +4/s après 5 s sans perte ni peur (CALM_REGEN_DELAY/CALM_REGEN_RATE).
//   - sim/morale.js : déroute fixe de 8 s puis morale = max(morale, 30) ABSOLU →
//     règles : fuite ×1,2 vers le refuge allié accessible le plus proche
//     (findRefuge, FLEE_SPEED_MULT), regain ≥ 3/s après 4 s de fuite ET 2 s hors
//     mêlée MÊME sous peur (fleeRegainRate), reprise à 30 % du max (rallyCheck)
//     avec 5 s de résistance à la peur (fearResisted / u.fearResistUntil).
//   - combat.js : seuils CONFORMES (≥60 % stable ; <60 % dégâts ×0,8 précision
//     −10 ; <30 % ×0,6/−20). L'état 'routing' (×0,4/−30) est une extension hors
//     texte — une unité en fuite n'attaque pas. Charge interdite <30 % non câblée
//     dans l'existant → chargeForbidden à brancher dans sim/charge.js.
//     movementSpeed(opts.routing) ×1,2 = FLEE_SPEED_MULT : conforme.
//   - Aucun contact dorsal, ni suivi routingTime/outOfMeleeTime/lastMoraleCause
//     dans l'existant : champs à ajouter (contrat ci-dessus).

import { findAnchor, dist } from '../entity.js';

// --- 1. Perte de PV → perte de moral : 40 × fraction des PV max perdus ---
export const MORALE_LOSS_PER_HP_FRACTION = 40;

export function moraleLossOnDamage(damage, maxHp) {
  if (!(maxHp > 0) || !(damage > 0)) return 0;
  return MORALE_LOSS_PER_HP_FRACTION * (damage / maxHp);
}

// --- 2. Mort d'un allié militaire à 8 m : −5, plafond −15 par seconde ---
// Le plafond (ALLY_DEATH_CAP_PER_SEC) est agréé par le caller sur une fenêtre
// d'1 s glissante ; ce helper ne fait que le hit unitaire.
export const ALLY_DEATH_RADIUS = 8;
export const ALLY_DEATH_HIT = -5;
export const ALLY_DEATH_CAP_PER_SEC = 15;

export function allyDeathMoraleHit(distMeters) {
  return distMeters <= ALLY_DEATH_RADIUS ? ALLY_DEATH_HIT : 0;
}

// --- 3. Mort du chef à 16 m : −18, UNE SEULE FOIS par chef ---
// Le « une seule fois » est géré par le caller (set d(ids de chefs déjà
// appliqués, ex. u.chefDeathsApplied) — voir contrat de champs en header).
export const CHEF_DEATH_RADIUS = 16;
export const CHEF_DEATH_HIT = -18;

export function chefDeathMoraleHit(distMeters) {
  return distMeters <= CHEF_DEATH_RADIUS ? CHEF_DEATH_HIT : 0;
}

// --- 4. Contact dorsal : −8, délai 6 s ---
// Interprétation retenue du « délai 6 s » : délai minimal ENTRE DEUX
// applications (au plus un −8 toutes les 6 s tant que le contact dorsal
// persiste), et non une application différée de 6 s. u.dorsalAt = game.time de
// la DERNIÈRE application (posée par le caller, voir header).
export const DORSAL_PENALTY = 8;
export const DORSAL_DELAY = 6;

export function dorsalPenaltyDue(u, now) {
  const t = u.dorsalAt;
  if (t === undefined || t === null) return true; // jamais appliquée → due
  return now - t >= DORSAL_DELAY;
}

// --- 5. Aura de peur : −2 × valeur par seconde, PLUS FORTE applicable seule ---
// auras : tableau des VALEURS POSITIVES des auras de peur actuellement
// applicables à l'unité (le caller a déjà filtré portée, visibilité, vsTag).
// Écart avec sim/morale.js (qui applique −valeur×dt par aura cumulée) documenté
// en header.
export const FEAR_AURA_MULT = 2;

export function fearAuraRate(auras) {
  let max = 0;
  for (const v of auras) if (v > max) max = v;
  return max > 0 ? -FEAR_AURA_MULT * max : 0;
}

// --- 6. Aura morale amie : la plus forte ajoute sa valeur par seconde ---
// (pas le cumul — écart avec sim/morale.js documenté en header).
export function friendlyAuraRate(auras) {
  let max = 0;
  for (const v of auras) if (v > max) max = v;
  return max;
}

// --- 7. Récupération de calme : après 5 s sans perte ni peur → +4/s ---
// Écart avec sim/morale.js (+1/s après inCombatTimer > 5) documenté en header.
export const CALM_REGEN_DELAY = 5;
export const CALM_REGEN_RATE = 4;

// --- 8. Seuils de moral ---
// Seuils déjà conformes dans combat.js (moraleState / moraleDamageMult /
// moralePrecisionPenalty) : ≥60 % stable ; <60 % dégâts ×0,8 précision −10 ;
// <30 % dégâts ×0,6 précision −20 ET charge interdite. Seule la charge interdite
// n'est pas câblée dans l'existant : d'où ce helper, à brancher dans
// sim/charge.js. « Sous 30 % » est strict : 30 % pile reste autorisé.
export const CHARGE_FORBIDDEN_PCT = 0.3;

export function chargeForbidden(morale, moraleMax) {
  return moraleMax > 0 && morale / moraleMax < CHARGE_FORBIDDEN_PCT;
}

// --- 9. Fuite à moral zéro : ×1,2 vers le refuge allié accessible le plus
// proche, aucune attaque ---
// FLEE_SPEED_MULT est DÉJÀ appliqué par movementSpeed(opts.routing) dans
// combat.js (×1,2) : conforme, ne pas doubler.
export const FLEE_SPEED_MULT = 1.2;

// Refuge allié accessible le plus proche : l'ancre alliée d'abord (findAnchor,
// qui ignore déjà les entités mortes), sinon le bâtiment allié vivant et construit
// (built ≥ 1) le plus proche — tri stable par distance puis identifiant. Sans
// aucun refuge accessible : la position actuelle de l'unité.
export function findRefuge(game, u) {
  const anchor = findAnchor(game, u.owner);
  if (anchor) return { x: anchor.x, z: anchor.z };
  let best = null;
  let bestD = Infinity;
  for (const e of game.entities.values()) {
    if (e.type !== 'building' || e.owner !== u.owner || e.dead) continue;
    if ((e.built ?? 0) < 1) continue;
    const d = dist(u.x, u.z, e.x, e.z);
    if (d < bestD || (d === bestD && (best === null || e.id < best.id))) {
      bestD = d;
      best = e;
    }
  }
  if (best) return { x: best.x, z: best.z };
  return { x: u.x, z: u.z };
}

// --- 10. Regain en fuite : après 4 s de fuite ET 2 s hors mêlée, regagner au
// moins 3/s MÊME sous peur ---
// Lit u.routingTime et u.outOfMeleeTime (secondes, entretenus par l'intégrateur
// — voir header). Retourne un TAUX par seconde : le caller applique rate × dt.
// Le paramètre dt est accepté pour symétrie d'appel mais n'intervient pas.
export const FLEE_REGEN_MIN_TIME = 4;
export const OUT_OF_MELEE_MIN_TIME = 2;
export const FLEE_REGEN_RATE = 3;

export function fleeRegainRate(u, dt) {
  const routingTime = u.routingTime ?? 0;
  const outOfMeleeTime = u.outOfMeleeTime ?? 0;
  if (routingTime >= FLEE_REGEN_MIN_TIME && outOfMeleeTime >= OUT_OF_MELEE_MIN_TIME) {
    return FLEE_REGEN_RATE;
  }
  return 0;
}

// --- 11. Ralliement : reprise à 30 % du max avec 5 s de résistance à la peur ---
// Au ralliement, l'intégrateur pose u.fearResistUntil = now + RALLY_FEAR_RESIST
// (voir header) ; fearResisted lit ce champ. Borne stricte : à now == until la
// résistance est terminée.
export const RALLY_THRESHOLD_PCT = 0.3;
export const RALLY_FEAR_RESIST = 5;

export function rallyCheck(u) {
  const max = u.moraleMax ?? 0;
  return max > 0 && u.morale >= RALLY_THRESHOLD_PCT * max;
}

export function fearResisted(u, now) {
  return now < (u.fearResistUntil ?? 0);
}

// --- 12. Ralliement de chef : UN SEUL par unité toutes les 25 s ---
// Lit u.lastChefRallyAt (game.time de la dernière utilisation, posé par
// l'intégrateur). ?? (et non ||) pour respecter lastChefRallyAt = 0.
export const CHEF_RALLY_CD = 25;

export function chefRallyAvailable(u, now) {
  return now >= (u.lastChefRallyAt ?? -Infinity) + CHEF_RALLY_CD;
}

// --- 13. Unité piégée : cherche une sortie et RESTE CIBLABLE ---
// Scan simple des 8 voisins à TRAPPED_EXIT_STEP_M (2 m), ordre stable
// (E, NE, N, NO, O, SO, S, SE). Une direction est libre si aucun ennemi vivant
// (owner différent et non neutre 0) n'occupe le point candidat (requête spatiale
// de rayon 0,75 × step). Seuls les ENNEMIS bloquent (les alliés sont gérés par
// la passe de séparation). Retourne la direction normalisée {dx, dz} de la
// première sortie libre, ou {dx: 0, dz: 0} si l'encerclement est complet.
// « Reste ciblable » = constat de règle : ne jamais passer l'unité piégée en
// furtivité/invisible pour la soustraire au ciblage (rien à coder ici).
// Hors périmètre de ce helper : les tuiles bloquées du terrain (à combiner par
// l'intégrateur avec le pathfinding si besoin).
export const TRAPPED_EXIT_STEP_M = 2;

const EXIT_DIRS = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];

export function trappedUnitExit(game, u, stepM = TRAPPED_EXIT_STEP_M) {
  for (const [dx, dz] of EXIT_DIRS) {
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const px = u.x + ux * stepM;
    const pz = u.z + uz * stepM;
    const blockers = game.spatial.queryCircle(px, pz, stepM * 0.75, o =>
      o.id !== u.id && o.type === 'unit' && !o.dead &&
      o.owner !== u.owner && o.owner !== 0);
    if (blockers.length === 0) return { dx: ux, dz: uz };
  }
  return { dx: 0, dz: 0 };
}

// --- 14. Cause dominante du décrochage (affichage) ---
// Lit u.lastMoraleCause, écrit par l'intégrateur à chaque perte de moral
// (contrat en header). Retourne la cause si elle est connue, null sinon.
export const MORALE_CAUSES = ['damage', 'allyDeath', 'chefDeath', 'dorsal', 'fear'];

export function dominantMoraleCause(u) {
  const c = u.lastMoraleCause;
  return MORALE_CAUSES.includes(c) ? c : null;
}
