// Tests du module Convergence / stèles — src/core/sim/convergence.js (phase 5,
// règles v1.0 « Les lignes de rupture »). Game mocké minimal et réalistes :
// carte 128×128 tuiles de 2 m (monde 256×256 m), stèles de trois_lunes en mètres
// [(121,53),(121,121),(121,189)] (tuiles [60,26],[60,60],[60,94]), colonne de gué
// en tx=60 (les stèles des gués) + tache de gué lointaine en tuiles 10..12 × 10..12
// pour canBuildAt. Les defs d'unités sont posées directement sur les entités
// (u.def) — unitDef() les utilise telles quelles, pas besoin de game.factions.
import { SpatialHash } from '../src/core/spatial.js';
import { TERRAIN } from '../src/core/mapM1.js';
import { BIOME } from '../src/core/mapgen.js';
import { assert, assertEq, assertClose } from './helpers.mjs';
import {
  initConvergence, updateConvergence, getConvergenceStatus, convergenceVictory,
  tiebreakAt35Min, canBuildAt, isEligiblePresence,
  STELE_AWAKEN_TIME, STELE_GAUGE_MAX, CONVERGENCE_GOAL,
} from '../src/core/sim/convergence.js';

const W = 128, H = 128, TS = 2;
const STELES = [{ x: 121, z: 53 }, { x: 121, z: 121 }, { x: 121, z: 189 }];

let mockId = 1;

function mockGame() {
  const n = W * H;
  const terrain = new Uint8Array(n); // TERRAIN.PRAIRIE (0) partout par défaut
  // Gué central : colonne de tuiles tx=60 (x = 120..122 m), là où se dressent les stèles.
  for (let tz = 0; tz < H; tz++) terrain[tz * W + 60] = TERRAIN.FORD;
  // Gué secondaire loin des stèles (tuiles 10..12 × 10..12 → mètres 20..26) pour canBuildAt.
  for (let tz = 10; tz <= 12; tz++) {
    for (let tx = 10; tx <= 12; tx++) terrain[tz * W + tx] = TERRAIN.FORD;
  }
  const map = {
    w: W, h: H, tileSize: TS,
    terrain,
    biome: new Uint8Array(n).fill(BIOME.GRASS),
    blocked: new Uint8Array(n),
    steles: STELES.map(s => ({ ...s })),
    resources: [],
    spawns: [{ x: 31, z: 121 }, { x: 211, z: 121 }],
  };
  return {
    time: 0,
    over: null,
    map,
    entities: new Map(),
    events: [],
    players: { 1: { id: 1 }, 2: { id: 2 } },
    spatial: new SpatialHash(8),
    factions: {},
  };
}

// Resynchronise le hash spatial avec les entités vivantes (le vrai tick() le
// reconstruit en tête de tick ; ici on le fait après chaque mutation du mock).
function syncSpatial(game) {
  if (!game.spatial) return;
  game.spatial.clear();
  for (const e of game.entities.values()) {
    if (!e.dead && (e.type === 'unit' || e.type === 'building')) game.spatial.insert(e);
  }
}

// Ajoute une unité mock. defOpts : champs de def (pop, tags, hp...) ; stateOpts :
// champs d'entité (routing, stealthActive, dead...).
function addUnit(game, owner, x, z, defOpts = {}, stateOpts = {}) {
  const def = { id: 'mock_unit', pop: 1, tags: [], hp: 100, moraleMax: 100, ...defOpts };
  const u = {
    id: mockId++, type: 'unit', owner, factionId: 'mock', defId: def.id, def,
    x, z, hp: def.hp, maxHp: def.hp, morale: def.moraleMax, moraleMax: def.moraleMax,
    routing: 0, stealthActive: false, dead: false,
    ...stateOpts,
  };
  game.entities.set(u.id, u);
  syncSpatial(game);
  return u;
}

function removeUnit(game, u) {
  game.entities.delete(u.id);
  syncSpatial(game);
}

function addAnchor(game, owner, hp, maxHp) {
  const b = {
    id: mockId++, type: 'building', owner, factionId: 'mock', defId: 'anchor',
    def: { id: 'anchor', isAnchor: true },
    x: 0, z: 0, wM: 4, hM: 4, hp, maxHp, built: 1, dead: false,
  };
  game.entities.set(b.id, b);
  syncSpatial(game);
  return b;
}

// Fait avancer game.time puis updateConvergence, comme tick() le ferait
// (game.time += dt en tête de tick, puis les updates).
function step(game, seconds, dt = 0.1) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    game.time += dt;
    updateConvergence(game, dt);
  }
}

// Avance jusqu'à ce que pred(game) soit vrai (garde-fou maxSeconds). Retourne bool.
function stepUntil(game, pred, maxSeconds, dt = 0.1) {
  const n = Math.round(maxSeconds / dt);
  for (let i = 0; i < n; i++) {
    game.time += dt;
    updateConvergence(game, dt);
    if (pred(game)) return true;
  }
  return false;
}

// Éveille les stèles sans faire avancer les jauges (dt = 0, aucune unité posée).
function awaken(game) {
  game.time = STELE_AWAKEN_TIME;
  updateConvergence(game, 0);
  assertEq(game.convergence.awakened, true, 'stèles éveillées à 480 s');
}

const eventsOf = (g, type) => g.events.filter(e => e.type === type);

export const tests = [
  {
    name: 'convergence: avant 480 s les stèles sont inertes (jauge, owner, events inchangés)',
    fn: () => {
      const game = mockGame();
      game.time = 100;
      // 2 combattants éligibles du joueur 1 dans le disque de la stèle 0
      addUnit(game, 1, 121, 53, { pop: 1 });
      addUnit(game, 1, 119, 53, { pop: 1 });
      step(game, 5); // game.time ~105 s, toujours avant l'éveil
      const c = game.convergence;
      assert(c, 'état convergence initialisé (init paresseuse)');
      assertEq(c.awakened, false, 'pas encore éveillées');
      for (const s of c.steles) {
        assertEq(s.gauge, 0, 'jauge inchangée');
        assertEq(s.owner, 0, 'propriétaire inchangé');
        assertEq(s.contested, false, 'non contestée');
        assertEq(s.neutralizing, false, 'pas en neutralisation');
      }
      assertEq(c.seconds[1], 0, 'pas de Convergence avant éveil');
      assertEq(c.seconds[2], 0, 'pas de Convergence avant éveil (joueur 2)');
      assertEq(game.events.length, 0, 'aucun événement émis avant 480 s');
    },
  },
  {
    name: 'convergence: éveil à 480 s — stele_awakened émis une seule fois',
    fn: () => {
      const game = mockGame();
      game.time = STELE_AWAKEN_TIME - 0.1; // 479,9 s
      updateConvergence(game, 0.1);
      assertEq(game.convergence.awakened, false, 'pas éveillé à 479,9 s');
      assertEq(eventsOf(game, 'stele_awakened').length, 0, 'pas d event avant 480 s');
      game.time = STELE_AWAKEN_TIME; // 480 s
      updateConvergence(game, 0.1);
      assertEq(game.convergence.awakened, true, 'éveillé à 480 s');
      assertEq(eventsOf(game, 'stele_awakened').length, 1, 'stele_awakened émis à 480 s');
      updateConvergence(game, 0.1);
      updateConvergence(game, 0.1);
      assertEq(eventsOf(game, 'stele_awakened').length, 1, 'émis une seule fois');
    },
  },
  {
    name: 'convergence: 2 combattants éligibles seuls dans le disque → jauge +1/s, capture à +10 (stele_captured owner 1)',
    fn: () => {
      const game = mockGame();
      awaken(game);
      addUnit(game, 1, 121, 53, { pop: 1 });
      addUnit(game, 1, 119, 53, { pop: 1 }); // 2 pop éligibles, camp 1 seul
      step(game, 1);
      let s = game.convergence.steles[0];
      assertClose(s.gauge, 1, 1e-6, 'jauge +1 après 1 s');
      assertEq(s.owner, 0, 'pas encore capturée');
      step(game, 4);
      assertClose(s.gauge, 5, 1e-6, 'jauge +5 après 5 s');
      const ok = stepUntil(game, g => eventsOf(g, 'stele_captured').length > 0, 10);
      assert(ok, 'capture atteinte (borne +10)');
      s = game.convergence.steles[0];
      assertEq(s.owner, 1, 'stèle capturée par le joueur 1');
      assertEq(s.gauge, STELE_GAUGE_MAX, 'jauge calée sur la borne +10');
      const caps = eventsOf(game, 'stele_captured');
      assertEq(caps.length, 1, 'un seul stele_captured');
      assertEq(caps[0].steleIndex, 0, 'steleIndex 0');
      assertEq(caps[0].owner, 1, 'owner 1');
      assertEq(eventsOf(game, 'stele_lost').length, 0, 'pas de stele_lost');
      // la présence reste : la jauge ne dépasse pas la borne, pas de double capture
      step(game, 2);
      assertEq(game.convergence.steles[0].gauge, STELE_GAUGE_MAX, 'jauge bornée à +10');
      assertEq(eventsOf(game, 'stele_captured').length, 1, 'pas de double capture');
    },
  },
  {
    name: 'convergence: exclusions de présence (ouvrier, machine, volant, fuyard, invisible, monture de bât) → jauge gelée',
    fn: () => {
      const game = mockGame();
      awaken(game);
      // Toutes dans le disque de la stèle 0 (rayon 7 m autour de 121,53), camp 1 :
      const worker = addUnit(game, 1, 121, 53, { pop: 1, tags: ['worker'] });
      const siege = addUnit(game, 1, 122, 53, { pop: 4, tags: ['siege'] });
      const flying = addUnit(game, 1, 123, 53, { pop: 3, tags: ['flying'] });
      const routing = addUnit(game, 1, 124, 53, { pop: 1 }, { routing: 5 });
      const stealth = addUnit(game, 1, 125, 53, { pop: 2 }, { stealthActive: true });
      const packBeast = addUnit(game, 1, 126, 53, { pop: 1, tags: ['packBeast'] });
      // vérifications unitaires de l'éligibilité
      assertEq(isEligiblePresence(game, worker), false, 'ouvrier exclu');
      assertEq(isEligiblePresence(game, siege), false, 'machine exclue');
      assertEq(isEligiblePresence(game, flying), false, 'volante exclue');
      assertEq(isEligiblePresence(game, routing), false, 'fuyard exclu');
      assertEq(isEligiblePresence(game, stealth), false, 'invisible exclu');
      assertEq(isEligiblePresence(game, packBeast), false, 'monture de bât exclue');
      step(game, 3);
      let s = game.convergence.steles[0];
      assertEq(s.gauge, 0, 'jauge gelée : aucune présence éligible');
      assertEq(s.contested, false, 'pas contestée');
      assertEq(eventsOf(game, 'stele_contested').length, 0, 'pas d event de contestation');
      assertEq(eventsOf(game, 'stele_captured').length, 0, 'pas de capture');
      // 2 combattants terrestres éligibles → ça avance
      const c1 = addUnit(game, 1, 121, 55, { pop: 1, tags: [] });
      const c2 = addUnit(game, 1, 119, 55, { pop: 1, tags: [] });
      assertEq(isEligiblePresence(game, c1), true, 'combattant terrestre éligible');
      assertEq(isEligiblePresence(game, c2), true, 'combattant terrestre éligible');
      step(game, 2);
      s = game.convergence.steles[0];
      assertClose(s.gauge, 2, 1e-6, 'jauge +2 après 2 s avec 2 combattants éligibles');
    },
  },
  {
    name: 'convergence: présences des deux camps → jauge gelée, stele_contested émis à la transition (une fois)',
    fn: () => {
      const game = mockGame();
      awaken(game);
      addUnit(game, 1, 121, 53, { pop: 1 });
      addUnit(game, 1, 119, 53, { pop: 1 }); // camp 1 suffisant (2 pop)
      const enemy = addUnit(game, 2, 123, 53, { pop: 1 }); // une seule présence ennemie suffit à contester
      step(game, 2);
      let s = game.convergence.steles[0];
      assertEq(s.gauge, 0, 'jauge gelée (contestée)');
      assertEq(s.contested, true, 'contestée');
      const cont = eventsOf(game, 'stele_contested');
      assertEq(cont.length, 1, 'stele_contested émis à la transition');
      assertEq(cont[0].steleIndex, 0, 'steleIndex 0');
      step(game, 2);
      assertEq(eventsOf(game, 'stele_contested').length, 1, 'pas de ré-émission tant que contesté');
      assertEq(game.convergence.steles[0].gauge, 0, 'toujours gelée');
      // départ de l'ennemi → camp 1 seul suffisant → la jauge avance
      removeUnit(game, enemy);
      step(game, 2);
      s = game.convergence.steles[0];
      assertEq(s.contested, false, 'plus contestée');
      assertClose(s.gauge, 2, 1e-6, 'jauge repart à +1/s');
    },
  },
  {
    name: 'convergence: point acquis reste acquis même vide (owner conserve, jauge figée, point actif)',
    fn: () => {
      const game = mockGame();
      awaken(game);
      const c = game.convergence;
      addUnit(game, 1, 121, 53, { pop: 2 }); // 1 unité de pop 2 = présence suffisante
      const ok = stepUntil(game, g => eventsOf(g, 'stele_captured').length > 0, 15);
      assert(ok, 'capture initiale');
      assertEq(c.steles[0].owner, 1, 'capturée par le joueur 1');
      // tout le monde sort du disque
      for (const u of [...game.entities.values()]) removeUnit(game, u);
      const g0 = c.steles[0].gauge;
      step(game, 5);
      const s = c.steles[0];
      assertEq(s.owner, 1, 'owner reste 1 même vide');
      assertEq(s.gauge, g0, 'jauge ne bouge pas');
      assertEq(s.contested, false, 'non contestée');
      assertEq(s.neutralizing, false, 'pas en neutralisation');
      assertEq(c.seconds[1], 0, '1 seul point actif → pas de Convergence');
      const st = getConvergenceStatus(game);
      assertEq(st.steles[0].active, true, 'point toujours actif (status HUD)');
      assertEq(st.steles[0].owner, 1, 'status owner 1');
      assertEq(st.players[1].activePoints, 1, 'status activePoints 1');
    },
  },
  {
    name: 'convergence: neutralisation — jauge −1/s contre le propriétaire, rendement suspendu, stele_lost à 0 puis stele_captured owner 2 à −10',
    fn: () => {
      const game = mockGame();
      awaken(game);
      const c = game.convergence;
      // Deux points du joueur 1 : stèle 0 (cible de la neutralisation) et stèle 1 (active, vide).
      c.steles[0].owner = 1; c.steles[0].gauge = STELE_GAUGE_MAX;
      c.steles[1].owner = 1; c.steles[1].gauge = STELE_GAUGE_MAX;
      // Sans présence ennemie : 2 points actifs → Convergence +1/s.
      step(game, 2);
      assertClose(c.seconds[1], 2, 1e-6, 'Convergence accrue avec 2 points actifs');
      // Présence seule du joueur 2 (2 pop) dans le disque de la stèle 0 → neutralisation.
      addUnit(game, 2, 121, 53, { pop: 1 });
      addUnit(game, 2, 119, 53, { pop: 1 });
      const sec0 = c.seconds[1];
      step(game, 3); // jauge 10 → 7
      let s0 = c.steles[0];
      assertClose(s0.gauge, 7, 1e-6, 'jauge descend à 1/s');
      assertEq(s0.neutralizing, true, 'en cours de neutralisation');
      assertEq(s0.owner, 1, 'owner conserve tant que la jauge est > 0');
      assertEq(c.seconds[1], sec0, 'rendement suspendu pendant la neutralisation');
      const st = getConvergenceStatus(game);
      assertEq(st.steles[0].active, false, 'point en neutralisation non actif');
      assertEq(st.steles[0].neutralizing, true, 'status neutralizing');
      assertEq(st.steles[1].active, true, 'autre point toujours actif');
      assertEq(st.players[1].activePoints, 1, '1 seul point actif');
      // descente jusqu'à zéro → stele_lost
      const lost = stepUntil(game, g => eventsOf(g, 'stele_lost').length > 0, 10);
      assert(lost, 'stele_lost émis à zéro');
      s0 = c.steles[0];
      assertEq(s0.owner, 0, 'point perdu → neutre');
      assertEq(s0.gauge, 0, 'jauge ramenée à zéro');
      const lostEv = eventsOf(game, 'stele_lost')[0];
      assertEq(lostEv.steleIndex, 0, 'steleIndex 0');
      assertEq(lostEv.oldOwner, 1, 'oldOwner 1');
      assertEq(c.seconds[1], sec0, 'toujours pas de rendement');
      // continuation vers la borne −10 → stele_captured owner 2
      const cap = stepUntil(game, g => eventsOf(g, 'stele_captured').length > 0, 15);
      assert(cap, 'stele_captured émis à −10');
      s0 = c.steles[0];
      assertEq(s0.owner, 2, 'capturée par le joueur 2');
      assertEq(s0.gauge, -STELE_GAUGE_MAX, 'jauge calée sur −10');
      const capEv = eventsOf(game, 'stele_captured')[0];
      assertEq(capEv.steleIndex, 0, 'steleIndex 0');
      assertEq(capEv.owner, 2, 'owner 2');
      // ordre des événements : stele_lost avant stele_captured
      const iLost = game.events.findIndex(e => e.type === 'stele_lost');
      const iCap = game.events.findIndex(e => e.type === 'stele_captured');
      assert(iLost >= 0 && iCap > iLost, 'stele_lost émis avant stele_captured');
      assertEq(c.seconds[2], 0, 'joueur 2 : 1 seul point → pas de Convergence');
    },
  },
  {
    name: 'convergence: rendement flat — 2 ou 3 points actifs → 1 s/s (pas par point), 1 seul point → 0',
    fn: () => {
      const game = mockGame();
      awaken(game);
      const c = game.convergence;
      c.steles[0].owner = 1; c.steles[0].gauge = STELE_GAUGE_MAX;
      c.steles[1].owner = 1; c.steles[1].gauge = STELE_GAUGE_MAX;
      step(game, 10);
      assertClose(c.seconds[1], 10, 1e-6, '2 points actifs → +10 s en 10 s');
      // 3 points actifs → toujours 1 s/s (flat, pas d'accélération)
      c.steles[2].owner = 1; c.steles[2].gauge = STELE_GAUGE_MAX;
      step(game, 10);
      assertClose(c.seconds[1], 20, 1e-6, '3 points actifs → toujours +1/s (flat)');
      // 1 seul point actif → plus rien
      c.steles[1].owner = 0; c.steles[1].gauge = 0;
      c.steles[2].owner = 0; c.steles[2].gauge = 0;
      const sec = c.seconds[1];
      step(game, 10);
      assertEq(c.seconds[1], sec, '1 seul point actif → pas de Convergence');
      // joueur 2 avec 2 points → ça accrue pour lui aussi
      c.steles[0].owner = 2; c.steles[0].gauge = -STELE_GAUGE_MAX;
      c.steles[1].owner = 2; c.steles[1].gauge = -STELE_GAUGE_MAX;
      step(game, 5);
      assertClose(c.seconds[2], 5, 1e-6, 'joueur 2 avec 2 points → +1/s');
    },
  },
  {
    name: 'convergence: objectif 240 s — alertes publiques 180 puis 220 (une fois chacune), convergenceVictory, status HUD',
    fn: () => {
      const game = mockGame();
      awaken(game);
      const c = game.convergence;
      c.steles[0].owner = 1; c.steles[0].gauge = STELE_GAUGE_MAX;
      c.steles[1].owner = 1; c.steles[1].gauge = STELE_GAUGE_MAX;
      // avance jusqu'à l'objectif (garde-fou 300 s)
      const reached = stepUntil(game, g => g.convergence.seconds[1] >= CONVERGENCE_GOAL, 300);
      assert(reached, 'objectif 240 s atteint');
      const alerts = eventsOf(game, 'convergence_alert');
      assertEq(alerts.length, 2, 'deux alertes émises');
      assertEq(alerts[0].threshold, 180, 'alerte 180 d abord');
      assertEq(alerts[0].owner, 1, 'alerte pour le joueur 1');
      assertEq(alerts[1].threshold, 220, 'puis alerte 220');
      assertEq(alerts[1].owner, 1, 'alerte 220 pour le joueur 1');
      // une seule fois chacune même en continuant au-delà
      step(game, 5);
      assertEq(eventsOf(game, 'convergence_alert').length, 2, 'alertes non ré-émises');
      // status HUD
      const st = getConvergenceStatus(game);
      assertEq(st.awakened, true, 'status awakened');
      assertEq(st.goal, CONVERGENCE_GOAL, 'status goal 240');
      assertClose(st.players[1].seconds, c.seconds[1], 1e-9, 'status seconds');
      assert(st.players[1].seconds >= CONVERGENCE_GOAL - 1e-9, 'seconds ≥ 240');
      assertEq(st.players[1].activePoints, 2, 'status activePoints 2');
      assertEq(st.players[1].goalReached, true, 'status goalReached');
      assertEq(st.steles[0].active, true, 'stèle 0 active');
      assertEq(st.steles[1].active, true, 'stèle 1 active');
      assertEq(st.steles[2].active, false, 'stèle 2 neutre non active');
      // helper pur de victoire (l'intégrateur branche game.over)
      const v = convergenceVictory(game);
      assertEq(v.winner, 1, 'victoire Convergence joueur 1');
      assertEq(v.reason, 'convergence', 'reason convergence');
      // 'convergence_progress' émis mais throttlé (~1×/s)
      const prog = eventsOf(game, 'convergence_progress');
      assert(prog.length > 0, 'convergence_progress émis');
      assert(prog.length <= Math.ceil(c.seconds[1]) + 2, 'progression throttlée (~1/s)');
      assertEq(prog[0].owner, 1, 'progress owner 1');
      // joueur 2 : aucune alerte
      assertEq(alerts.filter(e => e.owner === 2).length, 0, 'pas d alerte joueur 2');
      assertEq(convergenceVictory(mockGame()).winner, 0, 'pas de victoire sans objectif atteint');
    },
  },
  {
    name: 'convergence: tiebreakAt35Min — secondes de Convergence puis fraction de PV d Ancrage puis nul',
    fn: () => {
      const game = mockGame();
      awaken(game);
      const c = game.convergence;
      // Cas 1 : secondes différentes → la plus haute jauge gagne
      c.seconds[1] = 150; c.seconds[2] = 100;
      let r = tiebreakAt35Min(game);
      assertEq(r.winner, 1, 'gagne la plus haute jauge de Convergence');
      assertEq(r.reason, 'convergence_seconds', 'reason convergence_seconds');
      // Cas 2 : secondes égales → fraction de PV d'Ancrage (hp/maxHp)
      c.seconds[1] = 100; c.seconds[2] = 100;
      const a1 = addAnchor(game, 1, 50, 100); // fraction 0,5
      const a2 = addAnchor(game, 2, 80, 100); // fraction 0,8
      r = tiebreakAt35Min(game);
      assertEq(r.winner, 2, 'départage par fraction de PV d Ancrage');
      assertEq(r.reason, 'anchor_hp_fraction', 'reason anchor_hp_fraction');
      assertClose(r.anchorFraction[1], 0.5, 1e-9, 'fraction ancre 1');
      assertClose(r.anchorFraction[2], 0.8, 1e-9, 'fraction ancre 2');
      // Cas 3 : égalité parfaite (mêmes secondes, mêmes fractions) → nul
      a1.hp = 100; a2.hp = 100; // fractions 1 et 1
      r = tiebreakAt35Min(game);
      assertEq(r.winner, 0, 'égalité parfaite → nul');
      assertEq(r.reason, 'draw', 'reason draw');
      // Cas 4 : ancre adverse détruite/absente → fraction 0, l'autre camp gagne
      game.entities.delete(a2.id);
      r = tiebreakAt35Min(game);
      assertEq(r.winner, 1, 'ancre absente → fraction 0, le camp avec ancre gagne');
      assertEq(r.reason, 'anchor_hp_fraction', 'reason anchor_hp_fraction');
    },
  },
  {
    name: 'convergence: canBuildAt — empreinte à moins de 10 m d une stèle refusée, gué refusé, ailleurs ok',
    fn: () => {
      const game = mockGame();
      const hut = { id: 'hut', footprint: { w: 1, h: 1 } }; // empreinte 2 m × 2 m
      // à 5 m du centre de la stèle 0 (121,53) : rectangle [115..117]×[52..54] → bord à 4 m du centre
      let r = canBuildAt(game, 116, 53, hut);
      assertEq(r.ok, false, 'refusé près de la stèle');
      assertEq(r.reason, 'stele', 'raison stèle');
      // bord du rectangle à exactement 10 m du centre : autorisé (règle = « moins de 10 m »)
      r = canBuildAt(game, 132, 53, hut); // rectangle [131..133] → bord à 10 m du centre 121
      assertEq(r.ok, true, 'à exactement 10 m du centre : autorisé');
      // sur un gué (tuile FORD) loin des stèles : tache de gué en tuiles (10..12, 10..12)
      r = canBuildAt(game, 21, 21, hut); // tuile (10,10) = FORD
      assertEq(r.ok, false, 'refusé sur un gué');
      assertEq(r.reason, 'ford', 'raison gué');
      // ailleurs : prairie, loin des stèles et des gués → ok
      r = canBuildAt(game, 100, 100, hut);
      assertEq(r.ok, true, 'autorisé ailleurs');
      assertEq(r.reason, null, 'reason null si ok');
      // def invalide (pas d'empreinte)
      r = canBuildAt(game, 100, 100, null);
      assertEq(r.ok, false, 'def invalide refusé');
      assertEq(r.reason, 'def', 'raison def');
    },
  },
  {
    name: 'convergence: init paresseuse idempotente et repli sans game.spatial (balayage des entités)',
    fn: () => {
      const game = mockGame();
      delete game.spatial; // pas de hash spatial : repli sur game.entities
      game.time = STELE_AWAKEN_TIME;
      updateConvergence(game, 0); // init paresseuse + éveil
      const c = game.convergence;
      assert(c, 'init paresseuse depuis updateConvergence');
      assertEq(c.awakened, true, 'éveillé');
      // initConvergence idempotent : ne réinitialise pas l'état existant
      c.seconds[1] = 42;
      const c2 = initConvergence(game);
      assertEq(c2, c, 'initConvergence retourne le même état');
      assertEq(c2.seconds[1], 42, 'état préservé (pas de réinitialisation)');
      c.seconds[1] = 0;
      // présence détectée aussi sans hash spatial
      addUnit(game, 1, 121, 53, { pop: 1 });
      addUnit(game, 1, 119, 53, { pop: 1 });
      step(game, 1);
      assertClose(game.convergence.steles[0].gauge, 1, 1e-6, 'jauge +1/s aussi sans spatial');
    },
  },
];
