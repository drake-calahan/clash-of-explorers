// Convergence / stèles — règles v1.0 « Les lignes de rupture » (01-REGLES.md,
// sections « Gagner en contrôlant le moment de l'impact » et « Convergence »).
// Simulation pure, déterministe 10 Hz : aucun DOM, aucun three.js, aucun RNG
// (ce module n'en utilise pas), aucun état mutable au niveau module — tout
// l'état vit dans game.convergence.
//
// Règles implémentées (chiffres contractuels) :
//   - Stèles fournies par game.map.steles (mètres), disque de rayon 7 m non bloquant.
//   - Éveil à 8 min (480 s de game.time) ; avant : inertes (pas de capture, pas de jauge).
//   - Présence éligible : au moins 2 points de population de combattants TERRESTRES
//     dans le disque (def.pop || 1, même convention que computePop). Exclus : machines
//     (tag 'siege'), ouvriers ('worker'), fuyards (u.routing > 0), invisibles
//     (u.stealthActive), montures de bât ('packBeast'), volantes ('flying' —
//     « Vol ignore terrain, ne capture pas »).
//   - Une seule présence éligible ennemie suffit à contester. Par stèle, jauge signée
//     de −10 à +10 s (positif = progression joueur 1, négatif = joueur 2). Présence
//     suffisante d'un seul camp → 1 s/s vers la borne de ce camp ; tous les autres cas
//     (personne, présence insuffisante, ou les deux camps = contesté) → jauge gelée.
//   - À zéro l'ancien propriétaire perd le point (owner → 0, neutre) ; à la borne
//     (−10 ou +10) le nouveau camp prend le point. Un point acquis reste acquis même
//     vide. Un point contesté ou en cours de neutralisation (jauge qui bouge contre
//     son propriétaire) suspend son rendement.
//   - Posséder 2 ou 3 points ACTIFS (possédé, non contesté, pas en neutralisation)
//     donne 1 seconde de Convergence par seconde (flat, pas par point). Objectif :
//     240 s cumulées par joueur. Alertes publiques à 180 s puis 220 s.
//   - À 35 min (2100 s) : départage par secondes de Convergence, puis fraction de PV
//     d'Ancrage (hp/maxHp), puis nul — helper pur tiebreakAt35Min, l'intégrateur
//     branche la victoire (ce module ne touche jamais à game.over).
//   - Construction : aucune empreinte à moins de 10 m du centre d'une stèle, aucune
//     construction sur les gués (canBuildAt).
//
// Points d'accroche (unique et minimal) :
//   - initConvergence(game) : à la création de partie (appel paresseux toléré depuis
//     updateConvergence si game.convergence est absent).
//   - updateConvergence(game, dt) : dans game.tick(), APRÈS updateMorale (les champs
//     u.routing et u.stealthActive doivent être à jour pour l'éligibilité).
//   - canBuildAt(game, x, z, def) : dans commands.js case 'build', après snapToTile
//     et avant buildingTilesFree.
//   - getConvergenceStatus(game) : HUD. convergenceVictory(game) et
//     tiebreakAt35Min(game) : helpers purs pour brancher les conditions de victoire.
//
// Note d'interprétation (à valider par le responsable règles) : une présence ennemie
// SEULE et insuffisante (< 2 pop) dans le disque d'un point possédé ne conteste pas
// (contesté = présences des DEUX camps) et ne neutralise pas (jauge gelée) — le point
// reste donc actif. Seule une présence ennemie suffisante (≥ 2 pop) seule dans le
// disque met le point en neutralisation.

import { unitDef, emit, findAnchor, dist2, distToRect } from '../entity.js';
import { isFordTile } from './charge.js';

export const STELE_RADIUS_M = 7;           // disque de capture (non bloquant)
export const STELE_AWAKEN_TIME = 480;      // éveil à 8 min (s de game.time)
export const STELE_GAUGE_MAX = 10;         // bornes de la jauge signée (s)
export const STELE_POP_MIN = 2;            // pop requise pour faire avancer la jauge
export const CONVERGENCE_GOAL = 240;       // secondes cumulées pour la victoire
export const CONVERGENCE_ALERT_THRESHOLDS = [180, 220]; // alertes publiques (s)
export const CONVERGENCE_ACTIVE_POINTS_MIN = 2;         // 2 ou 3 points actifs requis
export const CONVERGENCE_RATE = 1;         // 1 s de Convergence par seconde (flat)
export const TIEBREAK_TIME = 2100;         // 35 min : départage (s)
export const BUILD_STELE_CLEARANCE_M = 10; // empreinte interdite à moins de 10 m d'une stèle
export const PROGRESS_EMIT_INTERVAL = 1;   // 'convergence_progress' au plus ~1×/s/joueur

// Tags de def qui excluent une unité de la présence éligible (règles v1).
export const PRESENCE_EXCLUDED_TAGS = ['siege', 'worker', 'packBeast', 'flying'];

// Tolérance d'accumulation flottante (dt = 0,1 s) pour les comparaisons de seuils
// (bornes de jauge, alertes, objectif) — les franchissements de zéro utilisent la
// logique de signe exacte, auto-correctrice à un tick près.
const EPS = 1e-9;

// --- Présence éligible -------------------------------------------------------

// Combattant terrestre éligible à la capture : unité vivante, non fuyarde, non
// invisible, sans tag exclu. Le camp est lu sur u.owner (1 ou 2).
export function isEligiblePresence(game, u) {
  if (!u || u.dead || u.type !== 'unit') return false;
  if (u.routing > 0) return false;   // fuyard
  if (u.stealthActive) return false; // invisible
  const def = unitDef(game, u);
  if (!def) return false;
  const tags = def.tags || [];
  for (const t of PRESENCE_EXCLUDED_TAGS) {
    if (tags.includes(t)) return false;
  }
  return true;
}

// Points de population apportés par une unité (même convention que computePop :
// def.pop || 1).
export function presencePop(game, u) {
  const def = unitDef(game, u);
  return (def && def.pop) || 1;
}

// Population éligible de chaque camp dans le disque d'une stèle → { 1: pop, 2: pop }.
// Utilise le hash spatial (reconstruit en tête de tick() : état initial du tick,
// conforme à « décisions par lots sur l'état initial du tick ») ; repli sur un
// balayage de game.entities si game.spatial est absent (tests, outils hors tick).
// La somme de populations entières est indépendante de l'ordre d'itération.
function presenceAt(game, x, z) {
  const pop = { 1: 0, 2: 0 };
  const consider = (u) => {
    if (u.owner !== 1 && u.owner !== 2) return;
    if (!isEligiblePresence(game, u)) return;
    pop[u.owner] += presencePop(game, u);
  };
  if (game.spatial && typeof game.spatial.queryCircle === 'function') {
    const near = game.spatial.queryCircle(x, z, STELE_RADIUS_M,
      o => o.type === 'unit' && !o.dead && (o.owner === 1 || o.owner === 2));
    for (const u of near) consider(u);
  } else {
    const r2 = STELE_RADIUS_M * STELE_RADIUS_M;
    for (const u of game.entities.values()) {
      if (u.type !== 'unit' || u.dead) continue;
      if (dist2(u.x, u.z, x, z) <= r2) consider(u);
    }
  }
  return pop;
}

// --- État --------------------------------------------------------------------

// Initialise game.convergence (idempotent : ne réinitialise pas un état existant).
// Forme : { awakened, steles: [{ x, z, gauge, owner, contested, neutralizing }],
//           seconds: { 1, 2 }, alerts: { 1: [], 2: [] }, lastProgressEmit: { 1, 2 } }.
export function initConvergence(game) {
  if (game.convergence) return game.convergence;
  const steles = (game.map && game.map.steles ? game.map.steles : []).map(s => ({
    x: s.x,
    z: s.z,
    gauge: 0,          // jauge signée −10..+10 (positif = progression joueur 1)
    owner: 0,          // 0 = neutre, 1 = joueur 1, 2 = joueur 2
    contested: false,  // présences éligibles des deux camps dans le disque
    neutralizing: false, // la jauge bouge contre le propriétaire
  }));
  game.convergence = {
    awakened: false,
    steles,
    seconds: { 1: 0, 2: 0 },          // secondes de Convergence cumulées par joueur
    alerts: { 1: [], 2: [] },         // seuils d'alerte déjà émis (180, 220)
    lastProgressEmit: { 1: 0, 2: 0 }, // game.time du dernier 'convergence_progress'
  };
  return game.convergence;
}

// Points ACTIFS d'un camp : possédés, non contestés, pas en neutralisation.
function countActivePoints(c, owner) {
  let n = 0;
  for (const s of c.steles) {
    if (s.owner === owner && !s.contested && !s.neutralizing) n++;
  }
  return n;
}

// --- Update ------------------------------------------------------------------

// Avance tout : éveil, présences, jauges, captures/pertes, rendement de
// Convergence, alertes. À appeler à chaque tick APRÈS updateMorale.
// N'émet que les événements listés en tête de fichier ; ne touche pas à game.over.
export function updateConvergence(game, dt) {
  const c = initConvergence(game); // init paresseuse tolérée
  if (game.over) return;

  // Éveil à 8 min : avant, les stèles sont inertes (pas de capture, pas de jauge).
  if (!c.awakened) {
    if (!c.steles.length || game.time < (game.match?.front ? 15 : STELE_AWAKEN_TIME)) return;
    c.awakened = true;
    emit(game, 'stele_awakened', { count: c.steles.length });
  }

  // Jauges, contestations, captures — ordre stable : index de stèle croissant.
  for (let i = 0; i < c.steles.length; i++) {
    const s = c.steles[i];
    const pres = presenceAt(game, s.x, s.z);
    const has1 = pres[1] > 0, has2 = pres[2] > 0;
    // Une seule présence éligible ennemie suffit à contester : contesté = les deux
    // camps ont au moins une présence éligible dans le disque.
    const contested = has1 && has2;
    if (contested && !s.contested) {
      emit(game, 'stele_contested', { steleIndex: i, x: s.x, z: s.z });
    }
    s.contested = contested;

    // Direction de la jauge : +1 vers la borne du joueur 1, −1 vers celle du joueur 2.
    // Présence suffisante D'UN SEUL camp uniquement ; tous les autres cas figent.
    let dir = 0;
    if (!contested) {
      if (pres[1] >= STELE_POP_MIN) dir = 1;
      else if (pres[2] >= STELE_POP_MIN) dir = -1;
    }
    // En cours de neutralisation : la jauge bouge contre le propriétaire.
    s.neutralizing = s.owner !== 0 &&
      ((s.owner === 1 && dir < 0) || (s.owner === 2 && dir > 0));

    if (dir === 0) continue; // jauge gelée (personne, présence insuffisante, contesté)

    const prev = s.gauge;
    s.gauge = Math.max(-STELE_GAUGE_MAX, Math.min(STELE_GAUGE_MAX, s.gauge + dir * dt));

    // Franchissement de zéro : l'ancien propriétaire perd le point (owner → neutre).
    // La jauge est ramenée à zéro à l'instant du franchissement.
    if (s.owner === 1 && prev > 0 && s.gauge <= 0) {
      const oldOwner = s.owner;
      s.owner = 0;
      s.gauge = 0;
      emit(game, 'stele_lost', { steleIndex: i, oldOwner, x: s.x, z: s.z });
    } else if (s.owner === 2 && prev < 0 && s.gauge >= 0) {
      const oldOwner = s.owner;
      s.owner = 0;
      s.gauge = 0;
      emit(game, 'stele_lost', { steleIndex: i, oldOwner, x: s.x, z: s.z });
    }
    // Arrivée à la borne : le nouveau camp prend le point (jauge calée sur la borne).
    if (s.gauge >= STELE_GAUGE_MAX - EPS && s.owner !== 1) {
      s.owner = 1;
      s.gauge = STELE_GAUGE_MAX;
      emit(game, 'stele_captured', { steleIndex: i, owner: 1, x: s.x, z: s.z });
    } else if (s.gauge <= -STELE_GAUGE_MAX + EPS && s.owner !== 2) {
      s.owner = 2;
      s.gauge = -STELE_GAUGE_MAX;
      emit(game, 'stele_captured', { steleIndex: i, owner: 2, x: s.x, z: s.z });
    }
  }

  // Rendement de Convergence : 2 ou 3 points actifs → 1 s/s (flat, pas par point,
  // pas d'accélération). Ordre stable : joueur 1 puis joueur 2.
  for (const p of [1, 2]) {
    if (countActivePoints(c, p) >= CONVERGENCE_ACTIVE_POINTS_MIN) {
      c.seconds[p] += dt * CONVERGENCE_RATE;
      // 'convergence_progress' throttlé à ~1×/s par joueur (anti-spam).
      if (game.time - c.lastProgressEmit[p] >= PROGRESS_EMIT_INTERVAL) {
        c.lastProgressEmit[p] = game.time;
        emit(game, 'convergence_progress', {
          owner: p,
          seconds: Math.round(c.seconds[p] * 10) / 10,
        });
      }
    }
    // Alertes publiques aux seuils, une fois chacune dès que le seuil est atteint.
    for (const T of CONVERGENCE_ALERT_THRESHOLDS) {
      if (c.seconds[p] >= T - EPS && !c.alerts[p].includes(T)) {
        c.alerts[p].push(T);
        emit(game, 'convergence_alert', { owner: p, threshold: T });
      }
    }
  }
}

// --- Requêtes (HUD, victoire, construction) ----------------------------------

// État lisible pour le HUD : par stèle { index, x, z, gauge, owner, contested,
// neutralizing, active }, par joueur { seconds, activePoints, alerts, goalReached },
// plus awakened, time et goal.
export function getConvergenceStatus(game) {
  const c = initConvergence(game);
  const steles = c.steles.map((s, i) => ({
    index: i,
    x: s.x,
    z: s.z,
    gauge: s.gauge,
    owner: s.owner,
    contested: s.contested,
    neutralizing: s.neutralizing,
    active: s.owner !== 0 && !s.contested && !s.neutralizing,
  }));
  const players = {};
  for (const p of [1, 2]) {
    players[p] = {
      seconds: c.seconds[p],
      activePoints: countActivePoints(c, p),
      alerts: c.alerts[p].slice(),
      goalReached: c.seconds[p] >= CONVERGENCE_GOAL - EPS,
    };
  }
  return {
    awakened: c.awakened,
    time: game.time,
    goal: CONVERGENCE_GOAL,
    steles,
    players,
  };
}

// Helper pur de victoire Convergence : retourne { winner, reason, seconds } avec
// winner = 1|2 si un joueur a atteint 240 s cumulées (0 sinon). Si les deux
// atteignent l'objectif le même tick, la plus haute jauge l'emporte, égalité → nul.
// L'intégrateur branche game.over = { winner, loser, reason: 'convergence', time }.
export function convergenceVictory(game) {
  const c = initConvergence(game);
  const seconds = { 1: c.seconds[1] || 0, 2: c.seconds[2] || 0 };
  const reached = [1, 2].filter(p => seconds[p] >= CONVERGENCE_GOAL - EPS);
  if (reached.length === 0) return { winner: 0, reason: null, seconds };
  if (reached.length === 1) return { winner: reached[0], reason: 'convergence', seconds };
  if (seconds[1] === seconds[2]) return { winner: 0, reason: 'convergence_draw', seconds };
  return { winner: seconds[1] > seconds[2] ? 1 : 2, reason: 'convergence', seconds };
}

// Fraction de PV de l'Ancrage d'un camp (hp/maxHp) ; 0 si l'ancre est absente.
function anchorHpFraction(game, owner) {
  const a = findAnchor(game, owner);
  if (!a || !a.maxHp) return 0;
  return a.hp / a.maxHp;
}

// Départage à 35 min (TIEBREAK_TIME = 2100 s), helper pur : 1) secondes de
// Convergence cumulées, 2) fraction de PV d'Ancrage, 3) nul.
// Retourne { winner: 0|1|2, reason, seconds, anchorFraction? } — reason vaut
// 'convergence_seconds' | 'anchor_hp_fraction' | 'draw'. L'intégrateur l'appelle
// quand game.time >= TIEBREAK_TIME et branche game.over (reason 'tiebreak_35min').
export function tiebreakAt35Min(game) {
  const c = initConvergence(game);
  const seconds = { 1: c.seconds[1] || 0, 2: c.seconds[2] || 0 };
  if (seconds[1] > seconds[2]) {
    return { winner: 1, reason: 'convergence_seconds', seconds };
  }
  if (seconds[2] > seconds[1]) {
    return { winner: 2, reason: 'convergence_seconds', seconds };
  }
  const anchorFraction = { 1: anchorHpFraction(game, 1), 2: anchorHpFraction(game, 2) };
  if (anchorFraction[1] > anchorFraction[2]) {
    return { winner: 1, reason: 'anchor_hp_fraction', seconds, anchorFraction };
  }
  if (anchorFraction[2] > anchorFraction[1]) {
    return { winner: 2, reason: 'anchor_hp_fraction', seconds, anchorFraction };
  }
  return { winner: 0, reason: 'draw', seconds, anchorFraction };
}

// Restrictions de construction liés aux stèles et aux gués (règles v1) :
//   - aucune empreinte à moins de BUILD_STELE_CLEARANCE_M (10 m) du centre d'une
//     stèle — distance mesurée du centre de la stèle au rectangle d'empreinte ;
//   - aucune construction sur les gués — aucune tuile de l'empreinte ne doit être
//     un gué (terrain FORD, ou biome sable sur les cartes procédurales sans terrain).
// Retourne { ok, reason, message? } avec reason = 'stele' | 'ford' | 'def' (codes
// stables pour branchement dans commands.js) ; { ok: true, reason: null } sinon.
// Ne remplace pas buildingTilesFree (hors carte, bloqué, occupé, ressources) :
// à combiner dans commands.js case 'build'.
export function canBuildAt(game, x, z, def) {
  if (!def || !def.footprint) {
    return { ok: false, reason: 'def', message: 'definition de batiment invalide' };
  }
  const map = game.map;
  const ts = map.tileSize;
  const wM = def.footprint.w * ts, hM = def.footprint.h * ts;
  const rect = { x, z, wM, hM };
  // 1) Empreinte à moins de 10 m du centre d'une stèle (strict : à exactement
  //    10 m c'est autorisé).
  for (const s of (map.steles || [])) {
    if (distToRect(rect, s.x, s.z) < BUILD_STELE_CLEARANCE_M) {
      return {
        ok: false,
        reason: 'stele',
        message: 'empreinte a moins de 10 m du centre d une stele',
        stele: { x: s.x, z: s.z },
      };
    }
  }
  // 2) Aucune tuile de l'empreinte sur un gué (mêmes bornes de tuiles que
  //    buildingTilesFree / occupyBuilding).
  const tx0 = Math.floor((x - wM / 2) / ts), tz0 = Math.floor((z - hM / 2) / ts);
  const tx1 = Math.floor((x + wM / 2 - 0.01) / ts), tz1 = Math.floor((z + hM / 2 - 0.01) / ts);
  for (let tz = tz0; tz <= tz1; tz++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (isFordTile(map, tx, tz)) {
        return {
          ok: false,
          reason: 'ford',
          message: 'construction interdite sur un gue',
          tx, tz,
        };
      }
    }
  }
  return { ok: true, reason: null };
}
