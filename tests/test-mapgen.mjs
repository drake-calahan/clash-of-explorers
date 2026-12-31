// Tests de génération de carte : déterminisme, symétrie, connectivité, kit de départ.
import { generateMap, BIOME, altAt } from '../src/core/mapgen.js';
import { findPath } from '../src/core/pathfinding.js';
import { assert, assertEq } from './helpers.mjs';

function hashAlt(map) {
  let h = 0;
  for (let i = 0; i < map.altitude.length; i += 7) {
    h = (h * 31 + Math.round(map.altitude[i] * 100)) | 0;
  }
  return h;
}

export const tests = [
  {
    name: 'mapgen: déterminisme par seed',
    fn: () => {
      const a = generateMap('seed-A', { w: 96, h: 96 });
      const b = generateMap('seed-A', { w: 96, h: 96 });
      assertEq(hashAlt(a), hashAlt(b), 'même seed → même altitude');
      assertEq(a.resources.length, b.resources.length, 'même seed → mêmes ressources');
      const c = generateMap('seed-B', { w: 96, h: 96 });
      assert(hashAlt(a) !== hashAlt(c) || a.resources.length !== c.resources.length, 'seeds différentes → cartes différentes');
    },
  },
  {
    name: 'mapgen: symétrie ponctuelle (altitude + ressources)',
    fn: () => {
      const map = generateMap('sym-test', { w: 96, h: 96 });
      const W = map.w, H = map.h;
      for (let i = 0; i < 500; i++) {
        const x = (i * 37) % W, z = (i * 91) % H;
        const a = map.altitude[z * W + x];
        const b = map.altitude[(H - 1 - z) * W + (W - 1 - x)];
        assert(Math.abs(a - b) < 0.001, `symétrie altitude en (${x},${z})`);
      }
      // chaque ressource a son miroir
      const ts = map.tileSize;
      const keys = new Set(map.resources.map(n => `${Math.round(n.x * 10)},${Math.round(n.z * 10)},${n.kind}`));
      for (const n of map.resources) {
        const mx = Math.round((map.w * ts - n.x) * 10), mz = Math.round((map.h * ts - n.z) * 10);
        assert(keys.has(`${mx},${mz},${n.kind}`), `miroir manquant pour ${n.kind} en ${n.x},${n.z}`);
      }
    },
  },
  {
    name: 'mapgen: connectivité spawn A -> spawn B (pathfinding)',
    fn: () => {
      for (const seed of ['conn-1', 'conn-2', 'conn-3']) {
        const map = generateMap(seed, { w: 96, h: 96 });
        const path = findPath(map, null, map.spawns[0].x, map.spawns[0].z, map.spawns[1].x, map.spawns[1].z);
        assert(path !== null, 'chemin entre spawns pour seed ' + seed);
      }
    },
  },
  {
    name: 'mapgen: kit de départ garanti près de chaque spawn',
    fn: () => {
      const map = generateMap('kit-test', { w: 96, h: 96 });
      const ts = map.tileSize;
      for (const s of map.spawns) {
        const near = (pred, maxTiles) => map.resources.some(n =>
          pred(n) && Math.hypot(n.x - s.x, n.z - s.z) / ts <= maxTiles);
        assert(near(n => n.resType === 'wood', 12), 'forêt proche');
        assert(near(n => n.resType === 'ironOre', 14), 'fer proche');
        assert(near(n => n.resType === 'food', 12), 'nourriture proche');
        assert(near(n => n.resType === 'goldOre', 32), 'or à distance moyenne');
        // eau à <= 16 tuiles
        let water = false;
        const cx = Math.floor(s.x / ts), cz = Math.floor(s.z / ts);
        for (let dz = -16; dz <= 16 && !water; dz++) {
          for (let dx = -16; dx <= 16 && !water; dx++) {
            const tx = cx + dx, tz = cz + dz;
            if (tx < 0 || tz < 0 || tx >= map.w || tz >= map.h) continue;
            if (map.biome[tz * map.w + tx] === BIOME.WATER) water = true;
          }
        }
        assert(water, 'point d eau proche du spawn');
      }
    },
  },
  {
    name: 'mapgen: altitude variée (terrain tactique)',
    fn: () => {
      const map = generateMap('alt-test', { w: 96, h: 96 });
      let min = Infinity, max = -Infinity;
      for (const a of map.altitude) { if (a < min) min = a; if (a > max) max = a; }
      assert(max - min > 8, `amplitude d'altitude suffisante (${min.toFixed(1)}..${max.toFixed(1)})`);
      assert(altAt(map, map.spawns[0].x, map.spawns[0].z) > 1.5, 'spawn hors de l eau');
    },
  },
];
