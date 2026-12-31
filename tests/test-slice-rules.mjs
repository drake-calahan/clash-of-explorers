// Tests de la slice règles phase 2e — élan de charge (KI-06), arrêt de pique /
// brace (KI-07), chutes (KI-08) — src/core/sim/charge.js.
// Scénarios joués sur la carte canonique M1 (data/maps/trois_lunes.json) le long
// de la prairie plane de la ligne z=60 (tuiles), à l'ouest du gué central :
//   x = 60..113 m : prairie (herbe, altitude 2,0 m, pente nulle)
//   x = 114..127 m : gué (terrain FORD, altitude 1,8 m)
// Royaume des deux côtés (pas de mécanique supply → supplied toujours vrai),
// IA adverse coupée pour la déterminisme des scénarios.
import { readFile } from 'node:fs/promises';
import { assert, assertEq, assertClose, loadFactionsFs, runUntil } from './helpers.mjs';
import { createGame, tick, DT } from '../src/core/game.js';
import { execute } from '../src/core/commands.js';
import { makeUnit, unitDef, defOf } from '../src/core/entity.js';
import { TERRAIN, terrainAt } from '../src/core/mapM1.js';

let FACTIONS = null;
let M1_RAW = null;
async function factions() {
  if (!FACTIONS) FACTIONS = (await loadFactionsFs()).factions;
  return FACTIONS;
}
async function m1raw() {
  if (!M1_RAW) {
    M1_RAW = JSON.parse(await readFile(new URL('../data/maps/trois_lunes.json', import.meta.url), 'utf8'));
  }
  return M1_RAW;
}

async function newM1Game(seed) {
  const f = await factions();
  const game = createGame({
    seed, factions: f,
    playerFactionId: 'kingdom', enemyFactionId: 'kingdom',
    mapOpts: { mapData: await m1raw() },
  });
  game.players[2].isAI = false; // déterminisme : l'IA ne touche pas aux unités du test
  return game;
}

// Rend une unité passive : canAttack faux (attackRate 0) → elle n'acquiert
// jamais de cible, ne tourne plus le facing et ne contre-attaque pas. Les dégâts
// de base (def.damage) sont préservés — la riposte de pique les utilise.
function makePassive(game, u) {
  const def = unitDef(game, u);
  u.def = { ...def, attackRate: 0 };
  u.targetId = null;
}

const eventsOf = (g, type) => g.events.filter(e => e.type === type);

export const tests = [
  {
    name: 'slice KI-06: élan après 8 m rectilignes à ≥85 % de la vitesse nominale (+20 % vitesse, perte à l arrêt)',
    fn: async () => {
      const game = await newM1Game('slice-elan');
      const cavDef = defOf(game, 'kingdom', 'light_cavalry'); // speed 5,8
      const cav = makeUnit(game, 1, 'kingdom', cavDef, 89, 121); // prairie plane
      const res = execute(game, { type: 'move', unitIds: [cav.id], x: 99, z: 121 }, 1);
      assert(res.ok, 'move: ' + res.error);
      const i = runUntil(game, g => cav.chargeReady, 100, DT, tick);
      assert(i >= 0, 'élan acquis en cours de route');
      assert(cav.chargeRunDist >= 8, 'distance accumulée ≥ 8 m (' + cav.chargeRunDist + ')');
      assert(cav.x < 99, 'élan acquis avant la fin du déplacement (x=' + cav.x + ')');
      // +20 % de vitesse tant que lancée (prairie plane : 5,8 × 1,2 × 0,1 = 0,696 m/tick)
      const x0 = cav.x;
      tick(game, DT);
      assertClose(cav.x - x0, cavDef.speed * 1.2 * DT, 0.05, 'bonus de vitesse élan +20 %');
      // Arrivée puis arrêt : élan perdu (reason 'stop') + recharge 12 s
      const j = runUntil(game, g => eventsOf(g, 'charge_lost').length > 0, 100, DT, tick);
      assert(j >= 0, 'perte d élan à l arrêt');
      const lost = eventsOf(game, 'charge_lost')[0];
      assertEq(lost.reason, 'stop', 'reason stop');
      assertEq(lost.id, cav.id, 'id de l event');
      assertEq(cav.chargeReady, false, 'élan perdu');
      assert(cav.chargeCd > 11.5, 'recharge 12 s enclenchée (' + cav.chargeCd + ')');
    },
  },
  {
    name: 'slice KI-06: traversée d un gué sur carte M1 → charge_lost reason "ford"',
    fn: async () => {
      const game = await newM1Game('slice-gue');
      const cavDef = defOf(game, 'kingdom', 'light_cavalry');
      const cav = makeUnit(game, 1, 'kingdom', cavDef, 89, 121);
      const res = execute(game, { type: 'move', unitIds: [cav.id], x: 151, z: 121 }, 1);
      assert(res.ok, 'move: ' + res.error);
      const i = runUntil(game, g => cav.chargeReady, 200, DT, tick);
      assert(i >= 0, 'élan acquis avant le gué');
      assert(cav.x < 114, 'élan acquis sur la prairie, avant le gué (x=' + cav.x + ')');
      const j = runUntil(game, g => eventsOf(g, 'charge_lost').some(e => e.reason === 'ford'), 300, DT, tick);
      assert(j >= 0, 'perte d élan en entrant sur le gué');
      const lost = eventsOf(game, 'charge_lost').find(e => e.reason === 'ford');
      assertEq(lost.id, cav.id, 'id de l event');
      assertEq(cav.chargeReady, false, 'élan perdu');
      assert(cav.chargeCd > 11.5, 'recharge enclenchée (' + cav.chargeCd + ')');
      assertEq(terrainAt(game.map, cav.x, cav.z), TERRAIN.FORD, 'unité sur une case de gué');
    },
  },
  {
    name: 'slice KI-06: recharge — pas de nouvel élan avant 12 s après une perte',
    fn: async () => {
      const game = await newM1Game('slice-recharge');
      const cavDef = defOf(game, 'kingdom', 'light_cavalry');
      const cav = makeUnit(game, 1, 'kingdom', cavDef, 89, 121);
      execute(game, { type: 'move', unitIds: [cav.id], x: 99, z: 121 }, 1);
      const j = runUntil(game, g => eventsOf(g, 'charge_lost').length > 0, 100, DT, tick);
      assert(j >= 0, 'première perte (arrêt en fin de move)');
      const lossTime = game.time;
      assertEq(eventsOf(game, 'charge_lost')[0].reason, 'stop', 'reason stop');
      // Pendant la recharge l unité se déplace mais ne peut pas se réélancer
      execute(game, { type: 'move', unitIds: [cav.id], x: 69, z: 121 }, 1);
      const noLaunch = runUntil(game, g => cav.chargeReady, 40, DT, tick);
      assertEq(noLaunch, -1, 'pas d élan pendant la recharge');
      assert(cav.x < 85, 'l unité a bien bougé pendant la fenêtre (x=' + cav.x + ')');
      assert(cav.chargeCd > 6, 'recharge encore active (' + cav.chargeCd + ')');
      // Après expiration des 12 s, l élan se reconstitue normalement
      const cdDone = runUntil(game, g => cav.chargeCd === 0, 200, DT, tick);
      assert(cdDone >= 0, 'recharge expirée');
      execute(game, { type: 'move', unitIds: [cav.id], x: 83, z: 121 }, 1);
      const k = runUntil(game, g => cav.chargeReady, 100, DT, tick);
      assert(k >= 0, 'élan reconstitué après recharge');
      assert(game.time - lossTime >= 12 - 0.2,
        'élan reconstitué après ~12 s (' + (game.time - lossTime).toFixed(2) + ' s)');
    },
  },
  {
    name: 'slice KI-07: piquier en garde après 1,2 s immobile — chargeur frontal perd son élan et prend la riposte ×1,5',
    fn: async () => {
      const game = await newM1Game('slice-brace-front');
      const pikeDef = defOf(game, 'kingdom', 'pikeman'); // damage 12, tags ['brace']
      const cavDef = defOf(game, 'kingdom', 'light_cavalry'); // hp 120, damage 10
      // Piquier adverse passif (ne tournage plus le facing), ordre hold, face à
      // l ouest en direction du chargeur.
      const pike = makeUnit(game, 2, 'kingdom', pikeDef, 99, 121);
      makePassive(game, pike);
      pike.facing = -Math.PI / 2; // vecteur facing (sin, cos) = (-1, 0) = ouest
      let res = execute(game, { type: 'hold', unitIds: [pike.id] }, 2);
      assert(res.ok, 'hold: ' + res.error);
      // Chargeur à 14 m à l ouest, ordre d attaque → course rectiligne
      const cav = makeUnit(game, 1, 'kingdom', cavDef, 85, 121);
      res = execute(game, { type: 'attack', unitIds: [cav.id], targetId: pike.id }, 1);
      assert(res.ok, 'attack: ' + res.error);
      const i = runUntil(game, g => eventsOf(g, 'brace_riposte').length > 0, 100, DT, tick);
      assert(i >= 0, 'riposte déclenchée au contact frontal');
      // Garde établie avant le contact
      const setIdx = game.events.findIndex(e => e.type === 'brace_set' && e.id === pike.id);
      const ripIdx = game.events.findIndex(e => e.type === 'brace_riposte');
      assert(setIdx >= 0 && setIdx < ripIdx, 'brace_set émis avant brace_riposte');
      assertEq(pike.braced, true, 'piquier toujours en garde');
      // Élan annulé AVANT l impact : charge_lost reason 'brace', pas de charge_impact
      const lost = eventsOf(game, 'charge_lost').find(e => e.id === cav.id);
      assert(lost && lost.reason === 'brace', 'élan annulé par la garde (reason brace)');
      assertEq(eventsOf(game, 'charge_impact').filter(e => e.id === cav.id).length, 0, 'pas de charge_impact');
      assertEq(cav.chargeReady, false, 'élan annulé');
      assert(cav.chargeCd > 11.5, 'recharge enclenchée');
      // PV : riposte ×1,5 dégâts de base du piquier (12×1,5 = 18) + mécanique de
      // brace historique (0,5 × dégâts du chargeur = 5) — les deux s additionnent.
      const expected = cavDef.hp - pikeDef.damage * 1.5 - cavDef.damage * 0.5;
      assertClose(cav.hp, expected, 1e-9, 'PV du chargeur (riposte + brace historique)');
    },
  },
  {
    name: 'slice KI-07: chargeur hors arc frontal (>50°) — pas de riposte, élan consommé par l impact sans chute',
    fn: async () => {
      const game = await newM1Game('slice-brace-flank');
      const pikeDef = defOf(game, 'kingdom', 'pikeman');
      const cavDef = defOf(game, 'kingdom', 'light_cavalry');
      // Piquier face à l EST : le chargeur arrive de l ouest, hors arc frontal.
      const pike = makeUnit(game, 2, 'kingdom', pikeDef, 99, 121);
      makePassive(game, pike);
      pike.facing = Math.PI / 2; // (sin, cos) = (1, 0) = est
      execute(game, { type: 'hold', unitIds: [pike.id] }, 2);
      const cav = makeUnit(game, 1, 'kingdom', cavDef, 85, 121);
      execute(game, { type: 'attack', unitIds: [cav.id], targetId: pike.id }, 1);
      const i = runUntil(game, g => eventsOf(g, 'charge_impact').length > 0, 100, DT, tick);
      assert(i >= 0, 'contact avec élan (charge_impact)');
      const impact = eventsOf(game, 'charge_impact')[0];
      assertEq(impact.id, cav.id, 'id du chargeur');
      assertEq(impact.targetId, pike.id, 'cible');
      // force = masse 2 (medium) + 1 (dos) = 3 vs masse 3 (heavy) → écart 0 : simple choc
      assertEq(impact.fall, false, 'pas de chute (écart 0)');
      assertEq(eventsOf(game, 'brace_riposte').length, 0, 'pas de riposte hors arc frontal');
      assertEq(eventsOf(game, 'fall').length, 0, 'pas d event fall');
      assertEq(eventsOf(game, 'charge_lost').filter(e => e.reason === 'brace').length, 0,
        'élan non annulé par la garde (consommé par l impact)');
      assertEq(cav.chargeReady, false, 'élan consommé par le contact');
      assert(cav.chargeCd > 11.5, 'recharge enclenchée');
      // Seule la mécanique de brace historique s applique (0,5 × dégâts du chargeur)
      assertClose(cav.hp, cavDef.hp - cavDef.damage * 0.5, 1e-9, 'PV : brace historique uniquement');
    },
  },
  {
    name: 'slice KI-08: chargeur lourd (masse 3) contre cible légère (masse 1) de dos → chute (recul 1,5 m, fallen 1,2 s puis relevé 0,8 s)',
    fn: async () => {
      const game = await newM1Game('slice-chute');
      const knightDef = defOf(game, 'kingdom', 'heavy_knight'); // heavy → masse 3
      const levyDef = defOf(game, 'kingdom', 'levy'); // light → masse 1
      // Cible légère passive, dos tourné au chargeur (face à l est)
      const target = makeUnit(game, 2, 'kingdom', levyDef, 99, 121);
      makePassive(game, target);
      target.facing = Math.PI / 2; // est — attaque de dos (cos < -0,3)
      target.maxHp = 5000; target.hp = 5000; // survit à la fenêtre de test
      const knight = makeUnit(game, 1, 'kingdom', knightDef, 85, 121);
      const res = execute(game, { type: 'attack', unitIds: [knight.id], targetId: target.id }, 1);
      assert(res.ok, 'attack: ' + res.error);
      const i = runUntil(game, g => eventsOf(g, 'fall').length > 0, 100, DT, tick);
      assert(i >= 0, 'chute déclenchée au contact (force 3+1 dos = 4 vs masse 1 → écart 3)');
      const fallEv = eventsOf(game, 'fall')[0];
      assertEq(fallEv.id, target.id, 'id de la cible');
      assertEq(fallEv.duration, 1.2, 'durée 1,2 s');
      // charge_impact émis avant l event fall, avec fall: true
      const impIdx = game.events.findIndex(e => e.type === 'charge_impact');
      const fallIdx = game.events.findIndex(e => e.type === 'fall');
      assert(impIdx >= 0 && impIdx < fallIdx, 'charge_impact émis avant fall');
      assertEq(game.events[impIdx].fall, true, 'charge_impact fall: true');
      // Recul de 1,5 m dans l axe (prairie dégagée), timers de chute
      assertClose(target.x - 99, 1.5, 0.26, 'recul 1,5 m');
      assertClose(target.z - 121, 0, 0.26, 'recul dans l axe');
      assertClose(target.fallen, 1.2, 1e-9, 'fallen 1,2 s');
      assertClose(target.fallImmune, 6, 1e-9, 'immunité 6 s');
      assertEq(knight.chargeReady, false, 'élan consommé');
      assertClose(knight.chargeCd, 12, 1e-9, 'recharge 12 s');
      // Relevé : event getup à la fin de la chute, puis retour à la normale
      const g1 = runUntil(game, g => eventsOf(g, 'getup').some(e => e.id === target.id), 30, DT, tick);
      assert(g1 >= 0, 'event getup après 1,2 s de chute');
      assertEq(target.fallen, 0, 'chute terminée');
      assertClose(target.gettingUp, 0.8, 1e-9, 'relevé 0,8 s');
      assert(target.fallImmune < 6 && target.fallImmune > 3, 'immunité en cours de décrément');
      const g2 = runUntil(game, g => target.gettingUp === 0, 20, DT, tick);
      assert(g2 >= 0, 'relevé terminé');
      assertEq(target.fallen, 0, 'cible relevée');
    },
  },
  {
    name: 'slice KI-08: chargeur lourd contre cible lourde de dos → écart 1 : recul 0,6 m + interruption 0,3 s, PAS de chute',
    fn: async () => {
      const game = await newM1Game('slice-interrupt');
      const knightDef = defOf(game, 'kingdom', 'heavy_knight'); // masse 3
      const maaDef = defOf(game, 'kingdom', 'man_at_arms'); // heavy → masse 3, sans tag brace
      const target = makeUnit(game, 2, 'kingdom', maaDef, 99, 121);
      makePassive(game, target);
      target.facing = Math.PI / 2; // dos au chargeur
      target.maxHp = 5000; target.hp = 5000;
      const knight = makeUnit(game, 1, 'kingdom', knightDef, 85, 121);
      execute(game, { type: 'attack', unitIds: [knight.id], targetId: target.id }, 1);
      const i = runUntil(game, g => eventsOf(g, 'charge_impact').length > 0, 100, DT, tick);
      assert(i >= 0, 'contact avec élan');
      const impact = eventsOf(game, 'charge_impact')[0];
      // force = 3 + 1 (dos) = 4 vs masse 3 → écart 1 : interruption, pas de chute
      assertEq(impact.fall, false, 'pas de chute (écart 1)');
      assertEq(eventsOf(game, 'fall').length, 0, 'aucun event fall');
      assertEq(target.fallen, 0, 'cible non tombée');
      assertClose(target.interrupted, 0.3, 1e-9, 'interruption 0,3 s');
      assertClose(target.x - 99, 0.6, 0.26, 'recul 0,6 m');
      assertClose(knight.chargeCd, 12, 1e-9, 'recharge 12 s');
    },
  },
];
