// Tests de la carte canonique M1 « Le Gué des Trois Lunes » (data/maps/trois_lunes.json).
// Topologie, hauteurs, blocages, ressources, spawns, stèles, connectivité, intégration createGame.
import { readFile } from 'node:fs/promises';
import { assert, assertEq, assertClose, loadFactionsFs } from './helpers.mjs';
import { loadMapM1, TERRAIN, terrainAt } from '../src/core/mapM1.js';
import { altAt, BIOME } from '../src/core/mapgen.js';
import { findPath, isBlockedTile } from '../src/core/pathfinding.js';
import { createGame } from '../src/core/game.js';
import { findAnchor } from '../src/core/entity.js';

async function loadM1() {
  const raw = await readFile(new URL('../data/maps/trois_lunes.json', import.meta.url), 'utf8');
  return loadMapM1(JSON.parse(raw));
}

const tileCenter = (map, tx, tz) => ({ x: (tx + 0.5) * map.tileSize, z: (tz + 0.5) * map.tileSize });

export const tests = [
  {
    name: 'm1: dimensions 121×121, cases de 2 m',
    fn: async () => {
      const map = await loadM1();
      assertEq(map.w, 121, 'w');
      assertEq(map.h, 121, 'h');
      assertEq(map.tileSize, 2, 'tileSize');
      assertEq(map.altitude.length, 121 * 121, 'altitude length');
      assertEq(map.id, 'trois_lunes', 'id');
    },
  },
  {
    name: 'm1: hauteurs — plaine 2 m, gué 1,8 m, eau profonde 1 m, surface 1,9 m',
    fn: async () => {
      const map = await loadM1();
      // case plaine (0,0) et case gué centrale (60,60) et eau profonde dans la rivière
      assertClose(altAt(map, 1, 1), 2.0, 1e-6, 'plaine (0,0)');
      const ford = tileCenter(map, 60, 60);
      assertEq(terrainAt(map, ford.x, ford.z), TERRAIN.FORD, 'terrain gué central');
      assertClose(altAt(map, ford.x, ford.z), 1.8, 1e-6, 'fond du gué');
      assertClose(map.waterLevel, 1.9, 1e-6, 'surface de l eau');
      // une case W de la rivière (colonne x=60 hors bandes de gué, ex. z=40)
      const deep = tileCenter(map, 60, 40);
      assertEq(terrainAt(map, deep.x, deep.z), TERRAIN.DEEP, 'terrain eau profonde');
      assertClose(altAt(map, deep.x, deep.z), 1.0, 1e-6, 'fond rivière');
      assert(altAt(map, deep.x, deep.z) < map.waterLevel, 'rivière submergée');
      assert(altAt(map, ford.x, ford.z) < map.waterLevel, 'gué submergé de 10 cm (shader le recouvre)');
    },
  },
  {
    name: 'm1: blocages — eau profonde et rochers bloquent, gués/prairies/forêts/collines passent',
    fn: async () => {
      const map = await loadM1();
      const deep = tileCenter(map, 60, 40);
      assertEq(isBlockedTile(map, null, 60, 40), true, 'eau profonde bloquée');
      assertEq(map.biome[40 * map.w + 60], BIOME.WATER, 'biome WATER');
      const ford = tileCenter(map, 60, 60);
      assertEq(isBlockedTile(map, null, 60, 60), false, 'gué franchissable');
      assertEq(map.biome[60 * map.w + 60], BIOME.SAND, 'biome SAND sur gué (coût fini)');
      // un rocher X : en trouver un dans la grille
      let rock = null;
      for (let z = 0; z < map.h && !rock; z++) {
        for (let x = 0; x < map.w; x++) {
          const c = tileCenter(map, x, z);
          if (terrainAt(map, c.x, c.z) === TERRAIN.ROCK) { rock = { x, z }; break; }
        }
      }
      assert(rock, 'au moins un rocher sur la carte');
      assertEq(isBlockedTile(map, null, rock.x, rock.z), true, 'rocher bloqué');
      assert(altAt(map, 1, 1) > map.waterLevel, 'plaine hors d eau');
    },
  },
  {
    name: 'm1: 24 sites de ressources convertis en nœuds (ids uniques, quantités, filons bloquants)',
    fn: async () => {
      const map = await loadM1();
      assertEq(map.resources.length, 24, 'nb nœuds');
      const ids = new Set(map.resources.map(n => n.id));
      assertEq(ids.size, 24, 'ids uniques');
      assertEq(Math.min(...ids), 1, 'ids démarrent à 1');
      const byType = {};
      for (const n of map.resources) byType[n.resType] = (byType[n.resType] || 0) + 1;
      assertEq(byType.food, 4, 'food');
      assertEq(byType.wood, 8, 'wood');
      assertEq(byType.ironOre, 6, 'ironOre');
      assertEq(byType.goldOre, 6, 'goldOre');
      const kindOf = { wood: 'tree', food: 'berry', ironOre: 'iron_vein', goldOre: 'gold_vein' };
      for (const n of map.resources) {
        assertEq(n.kind, kindOf[n.resType], 'kind de ' + n.resType);
        assert(n.amount > 0, 'quantité positive');
        if (n.kind === 'iron_vein' || n.kind === 'gold_vein') {
          assertEq(n.blocks, true, 'filon bloquant');
          const tx = Math.floor(n.x / map.tileSize), tz = Math.floor(n.z / map.tileSize);
          assertEq(isBlockedTile(map, null, tx, tz), true, 'case du filon bloquée');
        } else {
          assertEq(n.blocks, false, 'nœud non bloquant');
        }
      }
    },
  },
  {
    name: 'm1: spawns en mètres sur cases libres, stèles sur les gués',
    fn: async () => {
      const map = await loadM1();
      assertEq(map.spawns.length, 2, 'nb spawns');
      assertClose(map.spawns[0].x, 31, 1e-6, 'spawn A x');
      assertClose(map.spawns[0].z, 121, 1e-6, 'spawn A z');
      assertClose(map.spawns[1].x, 211, 1e-6, 'spawn B x');
      assertClose(map.spawns[1].z, 121, 1e-6, 'spawn B z');
      for (const s of map.spawns) {
        const tx = Math.floor(s.x / map.tileSize), tz = Math.floor(s.z / map.tileSize);
        assertEq(isBlockedTile(map, null, tx, tz), false, 'spawn sur case libre');
      }
      assertEq(map.steles.length, 3, 'nb stèles');
      for (const st of map.steles) {
        assertEq(terrainAt(map, st.x, st.z), TERRAIN.FORD, 'stèle posée sur un gué');
      }
    },
  },
  {
    name: 'm1: connectivité — spawn A ↔ spawn B et spawn A ↔ chaque stèle (A* réel)',
    fn: async () => {
      const map = await loadM1();
      const [a, b] = map.spawns;
      const pAB = findPath(map, null, a.x, a.z, b.x, b.z);
      assert(pAB && pAB.length > 0, 'chemin spawn A → spawn B');
      for (const st of map.steles) {
        const p = findPath(map, null, a.x, a.z, st.x, st.z);
        assert(p && p.length > 0, 'chemin spawn A → stèle (' + st.x + ',' + st.z + ')');
        const p2 = findPath(map, null, b.x, b.z, st.x, st.z);
        assert(p2 && p2.length > 0, 'chemin spawn B → stèle (' + st.x + ',' + st.z + ')');
      }
    },
  },
  {
    name: 'm1: distances cardinales spawn A → stèles = 158 / 90 / 158 m',
    fn: async () => {
      const map = await loadM1();
      const a = map.spawns[0];
      const manhattan = (p, q) => (Math.abs(p.x - q.x) + Math.abs(p.z - q.z));
      const d = map.steles.map(st => manhattan(a, st)).sort((x, y) => x - y);
      assertClose(d[0], 90, 1e-6, 'distance centrale');
      assertClose(d[1], 158, 1e-6, 'distance nord/sud');
      assertClose(d[2], 158, 1e-6, 'distance nord/sud');
    },
  },
  {
    name: 'm1: symétrie ponctuelle (x,z) → (120−x,120−z) sur le terrain',
    fn: async () => {
      const map = await loadM1();
      let checked = 0;
      for (let z = 0; z < map.h; z += 7) {
        for (let x = 0; x < map.w; x += 7) {
          const i = z * map.w + x;
          const j = (map.h - 1 - z) * map.w + (map.w - 1 - x);
          assertEq(map.terrain[i], map.terrain[j], `terrain symétrique en (${x},${z})`);
          assertClose(map.altitude[i], map.altitude[j], 1e-6, `altitude symétrique en (${x},${z})`);
          checked++;
        }
      }
      assert(checked > 100, 'échantillon de symétrie significatif');
    },
  },
  {
    name: 'm1: createGame avec mapData — ancres aux spawns, ressources copiées, ticks stables',
    fn: async () => {
      const raw = JSON.parse(await readFile(new URL('../data/maps/trois_lunes.json', import.meta.url), 'utf8'));
      const { factions } = await loadFactionsFs();
      const game = createGame({
        seed: 'm1-test', factions,
        playerFactionId: 'kingdom', enemyFactionId: 'empire',
        mapOpts: { mapData: raw },
      });
      assertEq(game.map.id, 'trois_lunes', 'carte M1 en jeu');
      assertEq(game.resources.length, 24, 'ressources copiées dans game');
      const a1 = findAnchor(game, 1), a2 = findAnchor(game, 2);
      assert(a1 && a2, 'deux ancres posées');
      assertClose(a1.x, game.map.spawns[0].x, 0.01, 'ancre 1 au spawn A');
      assertClose(a2.x, game.map.spawns[1].x, 0.01, 'ancre 2 au spawn B');
      // 20 ticks de simulation sans erreur
      const { tick } = await import('../src/core/game.js');
      for (let i = 0; i < 20; i++) tick(game, 0.1);
      assertEq(game.over, null, 'partie non terminée après 2 s');
      assert(game.time > 1.9, 'temps simulé avance');
    },
  },
];
