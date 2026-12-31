// Tests QoL : ligne de murs, file d'ordres (Shift), réparation, auto-affectation
// des ouvriers, aide à la construction, reprise de récolte après chantier.
import { createGame, tick, DT, myUnits, anchorOf } from '../src/core/game.js';
import { execute } from '../src/core/commands.js';
import { applyDamage, defOf, dist, distToRect } from '../src/core/entity.js';
import { isBlockedTile, tileOf } from '../src/core/pathfinding.js';
import { assert, assertEq, loadFactionsFs, runUntil } from './helpers.mjs';

let FACTIONS = null;
async function factions() {
  if (!FACTIONS) FACTIONS = (await loadFactionsFs()).factions;
  return FACTIONS;
}
async function newGame(playerFaction = 'vikings', enemyFaction = 'empire', seed = 'qol-test') {
  const f = await factions();
  return createGame({ seed, factions: f, playerFactionId: playerFaction, enemyFactionId: enemyFaction, mapOpts: { w: 96, h: 96 } });
}
function giveResources(game, playerId, res) {
  Object.assign(game.players[playerId].resources, res);
}
function ff(game, ticks) {
  for (let i = 0; i < ticks; i++) tick(game, DT);
}
// Centre d'une tuile libre proche de (x,z) — garantit une cible atteignable
// (une cible dans l'empreinte d'un bâtiment est redirigée par le pathfinding).
function freeTileCenterNear(game, x, z, maxR = 10) {
  const t0 = tileOf(game.map, x, z);
  for (let r = 0; r <= maxR; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const tx = t0.tx + dx, tz = t0.tz + dz;
        if (tx < 0 || tz < 0 || tx >= game.map.w || tz >= game.map.h) continue;
        if (!isBlockedTile(game.map, game.occupied, tx, tz, false)) {
          const ts = game.map.tileSize;
          return { x: (tx + 0.5) * ts, z: (tz + 0.5) * ts };
        }
      }
    }
  }
  throw new Error('aucune tuile libre trouvée près de ' + x + ',' + z);
}

export const tests = [
  {
    name: 'qol: buildLine pose une ligne de murs et facture le total',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { food: 500, wood: 1000, iron: 100, gold: 100 });
      const worker = myUnits(game, 1).find(u => u.defId === 'thrall');
      const anchor = anchorOf(game, 1);
      const wood0 = game.players[1].resources.wood;
      const points = [];
      for (let i = 0; i < 6; i++) points.push({ x: anchor.x + 14 + i * 2, z: anchor.z + 14 });
      const res = execute(game, { type: 'buildLine', unitIds: [worker.id], defId: 'palisade', points }, 1);
      assert(res.ok, 'buildLine accepté: ' + res.error);
      assertEq(res.count, 6, '6 segments créés');
      const spent = wood0 - game.players[1].resources.wood;
      assertEq(spent, 15 * 6, 'coût total = 6 × 15 bois');
      assert(worker.orderQueue.length === 5, 'l ouvrier a une file de 5 chantiers');
      // fast-forward : tous les segments doivent être construits
      const ticks = runUntil(game, g => {
        const walls = [...g.entities.values()].filter(e => e.type === 'building' && e.defId === 'palisade' && e.owner === 1);
        return walls.length === 6 && walls.every(w => w.built >= 1);
      }, 3000, DT, tick);
      assert(ticks >= 0, 'tous les murs construits en ' + ticks + ' ticks');
    },
  },
  {
    name: 'qol: buildLine refuse si ressources insuffisantes',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { wood: 20 }); // 6 murs = 90 bois
      const worker = myUnits(game, 1).find(u => u.defId === 'thrall');
      const anchor = anchorOf(game, 1);
      const points = [];
      for (let i = 0; i < 6; i++) points.push({ x: anchor.x + 14 + i * 2, z: anchor.z + 14 });
      const res = execute(game, { type: 'buildLine', unitIds: [worker.id], defId: 'palisade', points }, 1);
      assert(!res.ok, 'buildLine refusé sans ressources');
      assert(/ressources/i.test(res.error), 'message explicite: ' + res.error);
    },
  },
  {
    name: 'qol: file d ordres Shift — deux déplacements successifs',
    fn: async () => {
      const game = await newGame();
      const u = myUnits(game, 1).find(x => x.defId === 'bondir');
      const anchor = anchorOf(game, 1);
      // direction qui s'éloigne de l'ancre (cible garantie hors empreinte)
      let dx = u.x - anchor.x, dz = u.z - anchor.z;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const p1 = freeTileCenterNear(game, u.x + dx * 12, u.z + dz * 12);
      const p2 = freeTileCenterNear(game, p1.x + dx * 10, p1.z + dz * 10);
      let r = execute(game, { type: 'move', unitIds: [u.id], x: p1.x, z: p1.z }, 1);
      assert(r.ok);
      r = execute(game, { type: 'move', unitIds: [u.id], x: p2.x, z: p2.z, queue: true }, 1);
      assert(r.ok, 'second ordre mis en file: ' + r.error);
      assertEq(u.orderQueue.length, 1, 'un ordre en file');
      // l'unité doit passer par p1 PUIS atteindre p2 et devenir idle
      let minD1 = Infinity, done = -1;
      for (let i = 0; i < 2000; i++) {
        tick(game, DT);
        const e = game.entities.get(u.id);
        if (!e) break;
        minD1 = Math.min(minD1, dist(e.x, e.z, p1.x, p1.z));
        if (!e.order && dist(e.x, e.z, p2.x, p2.z) < 1.0) { done = i; break; }
      }
      assert(minD1 < 1.5, 'le premier point a été atteint (minD1=' + minD1.toFixed(2) + ')');
      assert(done >= 0, 'le second point a été atteint puis l unité est idle');
    },
  },
  {
    name: 'qol: ordre vers un point bloqué (dans un bâtiment) ne gèle pas l unité',
    fn: async () => {
      const game = await newGame();
      const u = myUnits(game, 1).find(x => x.defId === 'bondir');
      const anchor = anchorOf(game, 1);
      // cible volontairement au centre de l'ancre : tuile bloquée
      const r = execute(game, { type: 'move', unitIds: [u.id], x: anchor.x, z: anchor.z }, 1);
      assert(r.ok);
      const ticks = runUntil(game, g => {
        const e = g.entities.get(u.id);
        return e && !e.order;
      }, 600, DT, tick);
      assert(ticks >= 0, 'l unité termine son ordre (redirigée vers une tuile libre) au lieu de geler');
      const e = game.entities.get(u.id);
      assert(distToRect(anchor, e.x, e.z) > 0.5, 'l unité termine hors de l empreinte du bâtiment');
    },
  },
  {
    name: 'qol: réparation d un bâtiment endommagé par un ouvrier',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { food: 500, wood: 1000 });
      const worker = myUnits(game, 1).find(x => x.defId === 'thrall');
      const anchor = anchorOf(game, 1);
      // construit une longhouse rapidement via buildLine-like: build simple + ff
      const offsets = [[12, 12], [14, -12], [-14, 12], [16, 0]];
      let site = null;
      for (const [dx, dz] of offsets) {
        const r = execute(game, { type: 'build', unitIds: [worker.id], defId: 'longhouse', x: anchor.x + dx, z: anchor.z + dz }, 1);
        if (r.ok) { site = r.buildingId; break; }
      }
      assert(site, 'chantier créé');
      runUntil(game, g => g.entities.get(site)?.built >= 1, 2000, DT, tick);
      const b = game.entities.get(site);
      assert(b && b.built >= 1, 'bâtiment terminé');
      applyDamage(game, b, b.maxHp * 0.6, null, {});
      const hp0 = b.hp;
      const r = execute(game, { type: 'repair', unitIds: [worker.id], targetId: site }, 1);
      assert(r.ok, 'ordre repair accepté: ' + r.error);
      const ticks = runUntil(game, g => g.entities.get(site).hp >= g.entities.get(site).maxHp, 3000, DT, tick);
      assert(ticks >= 0, 'bâtiment réparé à pleine vie');
      assert(game.entities.get(site).hp > hp0, 'pv restaurés');
    },
  },
  {
    name: 'qol: auto-affectation d un nouvel ouvrier (setting on/off)',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { food: 500, wood: 500 });
      const anchor = anchorOf(game, 1);
      // setting ON (défaut) : le nouvel ouvrier part récolter
      game.settings.autoAssignWorkers = true;
      let r = execute(game, { type: 'train', buildingId: anchor.id, defId: 'thrall' }, 1);
      assert(r.ok);
      let ticks = runUntil(game, g => myUnits(g, 1).filter(x => x.defId === 'thrall').length >= 6, 500, DT, tick);
      assert(ticks >= 0, 'ouvrier formé');
      const newWorker = myUnits(game, 1).filter(x => x.defId === 'thrall').sort((a, b) => b.id - a.id)[0];
      assert(newWorker.order && newWorker.order.type === 'gather', 'auto-affecté à une récolte (setting ON)');
      // setting OFF : le nouvel ouvrier reste idle
      game.settings.autoAssignWorkers = false;
      r = execute(game, { type: 'train', buildingId: anchor.id, defId: 'thrall' }, 1);
      assert(r.ok);
      const before = myUnits(game, 1).length;
      ticks = runUntil(game, g => myUnits(g, 1).length > before, 500, DT, tick);
      assert(ticks >= 0, 'second ouvrier formé');
      const w2 = myUnits(game, 1).sort((a, b) => b.id - a.id)[0];
      assert(!w2.order || w2.order.type !== 'gather', 'pas d auto-affectation (setting OFF)');
    },
  },
  {
    name: 'qol: aide à la construction (assist) puis reprise de récolte',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { food: 500, wood: 1000 });
      const workers = myUnits(game, 1).filter(x => x.defId === 'thrall');
      const w1 = workers[0], w2 = workers[1];
      const anchor = anchorOf(game, 1);
      // w1 récoltage d'abord (pour lastGather)
      const tree = game.resources.filter(n => n.resType === 'wood')
        .sort((a, b) => dist(a.x, a.z, w1.x, w1.z) - dist(b.x, b.z, w1.x, w1.z))[0];
      execute(game, { type: 'gather', unitIds: [w1.id], nodeId: tree.id }, 1);
      ff(game, 30);
      assert(w1.lastGather, 'lastGather mémorisé');
      // w1 pose un chantier
      const offsets = [[12, 12], [14, -12], [-14, 12], [16, 0], [0, 16]];
      let site = null;
      for (const [dx, dz] of offsets) {
        const r = execute(game, { type: 'build', unitIds: [w1.id], defId: 'longhouse', x: anchor.x + dx, z: anchor.z + dz }, 1);
        if (r.ok) { site = r.buildingId; break; }
      }
      assert(site, 'chantier posé par w1');
      // w2 aide via assist
      const r2 = execute(game, { type: 'assist', unitIds: [w2.id], buildingId: site }, 1);
      assert(r2.ok, 'assist accepté: ' + r2.error);
      assertEq(w2.order.type, 'build', 'w2 en ordre build');
      // ff jusqu'à completion
      const ticks = runUntil(game, g => g.entities.get(site)?.built >= 1, 3000, DT, tick);
      assert(ticks >= 0, 'chantier terminé à deux');
      // w1 doit avoir repris sa récolte (resumeGather)
      assert(w1.order && w1.order.type === 'gather', 'w1 a repris sa récolte après le chantier');
    },
  },
];
