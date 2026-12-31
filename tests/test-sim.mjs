// Tests d'intégration de la simulation : économie, construction, production,
// combat, mécaniques signatures, condition de victoire.
import { createGame, tick, DT, myUnits, myBuildings, anchorOf } from '../src/core/game.js';
import { execute } from '../src/core/commands.js';
import { applyDamage, makeUnit, defOf, findAnchor, dist } from '../src/core/entity.js';
import { assert, assertEq, loadFactionsFs, runUntil } from './helpers.mjs';

let FACTIONS = null;
async function factions() {
  if (!FACTIONS) FACTIONS = (await loadFactionsFs()).factions;
  return FACTIONS;
}

async function newGame(playerFaction = 'vikings', enemyFaction = 'empire', seed = 'sim-test') {
  const f = await factions();
  return createGame({ seed, factions: f, playerFactionId: playerFaction, enemyFactionId: enemyFaction, mapOpts: { w: 96, h: 96 } });
}

function giveResources(game, playerId, res) {
  Object.assign(game.players[playerId].resources, res);
}

// Essaie plusieurs positions autour de l'ancre jusqu'à ce que le build soit accepté
function tryBuildAt(game, worker, defId, anchor) {
  const offsets = [[12, 12], [14, -12], [-14, 12], [16, 0], [0, 16], [-16, -14], [10, -16], [-10, 16]];
  for (const [dx, dz] of offsets) {
    const res = execute(game, {
      type: 'build', unitIds: [worker.id], defId,
      x: anchor.x + dx, z: anchor.z + dz,
    }, 1);
    if (res.ok) return res;
  }
  return { ok: false, error: 'aucune position libre trouvée' };
}

export const tests = [
  {
    name: 'sim: création de partie et 10 s de tick sans erreur',
    fn: async () => {
      const game = await newGame();
      assert(game.entities.size > 0, 'entités créées');
      assert(anchorOf(game, 1) && anchorOf(game, 2), 'deux ancres');
      for (let i = 0; i < 100; i++) tick(game, DT);
      assertEq(game.over, null, 'pas de fin prematuree');
      assert(game.time > 9.9, 'temps écoulé');
    },
  },
  {
    name: 'sim: récolte -> dépôt augmente les ressources',
    fn: async () => {
      const game = await newGame();
      const worker = myUnits(game, 1).find(u => u.defId === 'thrall');
      assert(worker, 'ouvrier présent');
      const tree = game.resources.filter(n => n.resType === 'wood')
        .sort((a, b) => dist(a.x, a.z, worker.x, worker.z) - dist(b.x, b.z, worker.x, worker.z))[0];
      const wood0 = game.players[1].resources.wood;
      const res = execute(game, { type: 'gather', unitIds: [worker.id], nodeId: tree.id }, 1);
      assert(res.ok, 'ordre gather accepté: ' + res.error);
      const ticks = runUntil(game, g => g.players[1].resources.wood > wood0, 3000, DT, tick);
      assert(ticks >= 0, 'du bois a été déposé en ' + ticks + ' ticks');
    },
  },
  {
    name: 'sim: construction d un bâtiment par un ouvrier',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { food: 500, wood: 1000, iron: 200, gold: 200 });
      const worker = myUnits(game, 1).find(u => u.defId === 'thrall');
      const anchor = anchorOf(game, 1);
      const res = tryBuildAt(game, worker, 'longhouse', anchor);
      assert(res.ok, 'build accepté: ' + res.error);
      const b = game.entities.get(res.buildingId);
      assert(b && b.built < 1, 'chantier créé');
      const ticks = runUntil(game, g => g.entities.get(res.buildingId)?.built >= 1, 2000, DT, tick);
      assert(ticks >= 0, 'bâtiment terminé');
      assertEq(game.entities.get(res.buildingId).hp, game.entities.get(res.buildingId).maxHp, 'hp complet à la fin');
    },
  },
  {
    name: 'sim: entraînement d une unité via file de production',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { food: 500, wood: 500, iron: 100, gold: 100 });
      const anchor = anchorOf(game, 1);
      const before = myUnits(game, 1).length;
      const res = execute(game, { type: 'train', buildingId: anchor.id, defId: 'thrall' }, 1);
      assert(res.ok, 'train accepté: ' + res.error);
      const ticks = runUntil(game, g => myUnits(g, 1).length > before, 500, DT, tick);
      assert(ticks >= 0, 'unité produite');
    },
  },
  {
    name: 'sim: raffinage brut -> fer par un bâtiment',
    fn: async () => {
      const game = await newGame();
      giveResources(game, 1, { food: 500, wood: 1000, ironOre: 100, iron: 0, gold: 100 });
      const worker = myUnits(game, 1).find(u => u.defId === 'thrall');
      const anchor = anchorOf(game, 1);
      const res = tryBuildAt(game, worker, 'bloomery', anchor);
      assert(res.ok, 'bloomery: ' + res.error);
      runUntil(game, g => g.entities.get(res.buildingId)?.built >= 1, 2000, DT, tick);
      const iron0 = game.players[1].resources.iron;
      const ticks = runUntil(game, g => g.players[1].resources.iron > iron0, 600, DT, tick);
      assert(ticks >= 0, 'du fer a été raffiné');
      assert(game.players[1].resources.ironOre < 100, 'le minerai brut a été consommé');
    },
  },
  {
    name: 'sim: combat — une unité attaque et tue une cible',
    fn: async () => {
      const game = await newGame('vikings', 'empire');
      const f = await factions();
      const attacker = myUnits(game, 1).find(u => u.defId === 'bondir');
      const enemyDef = defOf(game, 'empire', 'conscript');
      const enemy = makeUnit(game, 2, 'empire', enemyDef, attacker.x + 3, attacker.z);
      const res = execute(game, { type: 'attack', unitIds: [attacker.id], targetId: enemy.id }, 1);
      assert(res.ok, 'attack: ' + res.error);
      const ticks = runUntil(game, g => !g.entities.get(enemy.id) || g.entities.get(enemy.id).dead, 600, DT, tick);
      assert(ticks >= 0, 'cible tuée en ' + ticks + ' ticks');
    },
  },
  {
    name: 'sim: victoire par destruction de l ancre adverse',
    fn: async () => {
      const game = await newGame();
      const enemyAnchor = anchorOf(game, 2);
      applyDamage(game, enemyAnchor, 999999, null, {});
      // Phase 5 (01-REGLES.md) : la victoire est évaluée EN FIN DE TICK —
      // un tick est nécessaire après la destruction pour poser game.over.
      assert(!game.over, 'pas de victoire avant la fin du tick');
      tick(game, DT);
      assert(game.over, 'partie terminée en fin de tick');
      assertEq(game.over.winner, 1, 'le joueur 1 gagne');
      assertEq(game.over.reason, 'anchor_destroyed');
    },
  },
  {
    name: 'sim: destruction simultanée des deux ancres = nul (phase 5)',
    fn: async () => {
      const game = await newGame();
      applyDamage(game, anchorOf(game, 1), 999999, null, {});
      applyDamage(game, anchorOf(game, 2), 999999, null, {});
      tick(game, DT);
      assert(game.over, 'partie terminée');
      assertEq(game.over.winner, 0, 'destruction simultanée = nul');
      assertEq(game.over.reason, 'anchor_simultaneous');
    },
  },
  {
    name: 'sim: ordre de formation déplace réellement les unités vers leurs slots (régression setPath, phase 5)',
    fn: async () => {
      const game = await newGame('kingdom', 'empire');
      const anchor = anchorOf(game, 1);
      const levyDef = defOf(game, 'kingdom', 'levy');
      // 4 unités fraîches dans la zone dégagée autour de l'ancre
      const units = [
        makeUnit(game, 1, 'kingdom', levyDef, anchor.x + 6, anchor.z - 3),
        makeUnit(game, 1, 'kingdom', levyDef, anchor.x + 6, anchor.z + 3),
        makeUnit(game, 1, 'kingdom', levyDef, anchor.x + 10, anchor.z - 3),
        makeUnit(game, 1, 'kingdom', levyDef, anchor.x + 10, anchor.z + 3),
      ];
      const before = units.map(u => ({ x: u.x, z: u.z }));
      // Centres candidats autour de l'ancre jusqu'à ce que tous les slots
      // soient atteignables (même patron que tryBuildAt ; graine fixe).
      const centers = [[16, 0], [0, 16], [-16, 0], [0, -16], [12, 12], [-12, 12], [12, -12], [-12, -12]];
      let res = null;
      for (const [dx, dz] of centers) {
        res = execute(game, {
          type: 'formation', unitIds: units.map(u => u.id),
          formationId: 'line', x: anchor.x + dx, z: anchor.z + dz, facing: 0,
        }, 1);
        if (res.ok && units.every(u => u.path && u.path.length > 0)) break;
      }
      assert(res && res.ok, 'ordre formation accepté: ' + (res && res.error));
      // Le correctif : setPath est appelé à l'émission de l'ordre. Avant lui,
      // u.path restait null, updateMovement rendait la main au 1er tick et
      // popOrderQueue dépilait l'ordre sans aucun déplacement.
      for (const u of units) {
        assert(u.order && u.order.type === 'move', 'ordre move posé pour l unité ' + u.id);
        assert(u.path && u.path.length > 0, 'chemin calculé vers le slot pour l unité ' + u.id);
      }
      let moved = 0;
      for (let i = 0; i < 50; i++) {
        tick(game, DT);
        for (let k = 0; k < units.length; k++) {
          moved = Math.max(moved, dist(units[k].x, units[k].z, before[k].x, before[k].z));
        }
      }
      assert(moved > 1, 'les unités marchent physiquement vers leurs slots (max ' + moved.toFixed(2) + ' m en 5 s)');
    },
  },
  {
    name: 'sim: supply — unité empire loin des sources = non ravitaillée',
    fn: async () => {
      const game = await newGame('empire', 'vikings');
      const f = await factions();
      const conscriptDef = defOf(game, 'empire', 'conscript');
      // loin de tout : coin opposé de la carte
      const far = makeUnit(game, 2, 'empire', conscriptDef, game.map.w * 2 - 10, 10);
      // le joueur 2 est l'IA empire ici ? non : player 1 = empire. Utilisons le joueur 1.
      const p1unit = makeUnit(game, 1, 'empire', conscriptDef, game.map.w * 2 - 10, game.map.h * 2 - 10);
      for (let i = 0; i < 30; i++) tick(game, DT); // 3 s -> supply recalculé
      assertEq(p1unit.supplied, false, 'unité isolée non ravitaillée');
      const anchor = anchorOf(game, 1);
      const near = makeUnit(game, 1, 'empire', conscriptDef, anchor.x + 3, anchor.z + 3);
      for (let i = 0; i < 30; i++) tick(game, DT);
      assertEq(near.supplied, true, 'unité près de l ancre ravitaillée');
    },
  },
  {
    name: 'sim: upkeep — l armée du royaume draine l or',
    fn: async () => {
      const game = await newGame('kingdom', 'vikings');
      const f = await factions();
      const knightDef = defOf(game, 'kingdom', 'heavy_knight');
      const anchor = anchorOf(game, 1);
      makeUnit(game, 1, 'kingdom', knightDef, anchor.x + 4, anchor.z);
      makeUnit(game, 1, 'kingdom', knightDef, anchor.x + 6, anchor.z);
      game.players[1].resources.gold = 10;
      const gold0 = game.players[1].resources.gold;
      for (let i = 0; i < 100; i++) tick(game, DT); // 10 s
      assert(game.players[1].resources.gold < gold0, 'or drainé par l entretien');
    },
  },
  {
    name: 'sim: immortel ressuscite une fois',
    fn: async () => {
      const game = await newGame('desert', 'vikings');
      const f = await factions();
      const immortalDef = defOf(game, 'desert', 'immortal');
      const anchor = anchorOf(game, 1);
      const imm = makeUnit(game, 1, 'desert', immortalDef, anchor.x + 4, anchor.z + 4);
      applyDamage(game, imm, 999999, null, {});
      assertEq(game.respawnQueue.length, 1, 'respawn programmée');
      const ticks = runUntil(game, g => myUnits(g, 1).some(u => u.defId === 'immortal' && u.id !== imm.id), 400, DT, tick);
      assert(ticks >= 0, 'immortel revenu');
      const imm2 = myUnits(game, 1).find(u => u.defId === 'immortal' && u.id !== imm.id);
      applyDamage(game, imm2, 999999, null, {});
      assertEq(game.respawnQueue.length, 0, 'pas de seconde respawn');
    },
  },
  {
    name: 'sim: base mobile — empaqueter, déplacer, dépaqueter',
    fn: async () => {
      const game = await newGame('vikings', 'empire');
      const anchor = anchorOf(game, 1);
      let res = execute(game, { type: 'pack', buildingId: anchor.id }, 1);
      assert(res.ok, 'pack: ' + res.error);
      runUntil(game, g => anchorOf(g, 1).packed, 100, DT, tick);
      assert(anchorOf(game, 1).packed, 'base empaquetée');
      const x0 = anchor.x;
      res = execute(game, { type: 'moveBuilding', buildingId: anchor.id, x: anchor.x + 15, z: anchor.z }, 1);
      assert(res.ok, 'moveBuilding: ' + res.error);
      runUntil(game, g => Math.abs(anchorOf(g, 1).x - x0) > 3, 400, DT, tick);
      assert(Math.abs(anchorOf(game, 1).x - x0) > 3, 'la base a bougé');
      res = execute(game, { type: 'unpack', buildingId: anchor.id }, 1);
      assert(res.ok, 'unpack: ' + res.error);
      runUntil(game, g => !anchorOf(g, 1).packed, 100, DT, tick);
      assert(!anchorOf(game, 1).packed, 'base dépaquetée');
    },
  },
  {
    name: 'sim: l IA joue toute seule (économie + armée) sans erreur',
    fn: async () => {
      const game = await newGame('kingdom', 'desert', 'ai-test');
      // laisse l'IA (joueur 2) jouer 60 s simulées
      let errors = 0;
      for (let i = 0; i < 600; i++) {
        tick(game, DT);
        for (const e of game.events) if (e.type === 'ai_error') errors++;
        game.events.length = 0;
      }
      assertEq(errors, 0, 'pas d erreur IA');
      const aiUnits = myUnits(game, 2).length;
      const aiBuildings = myBuildings(game, 2).length;
      assert(aiUnits > 8, 'IA a produit des unités (' + aiUnits + ')');
      assert(aiBuildings > 1, 'IA a construit (' + aiBuildings + ' bâtiments)');
    },
  },
];
