// Carte canonique M1 « Le Gué des Trois Lunes » — chargeur pur (aucun DOM/fetch).
// Source de vérité : data/maps/trois_lunes.json (paquet production-v2, carte.json).
// Conventions (champ "axis" du JSON) : [x,z] en cases, base 0, origine nord-ouest,
// x → est, z → sud ; centre d'une case en mètres = (index + 0.5) × tileMeters.
// L'objet produit est compatible avec la forme de src/core/mapgen.js (mêmes champs
// lus par pathfinding.js, terrain.js, game.js) + champs propres à M1 :
//   - terrain: Uint8Array (TERRAIN_*) — type de sol fin (gué distinct de la prairie)
//   - waterLevel: niveau de la surface de l'eau en mètres (03-PRODUCTION.md : 1,9 m)
//   - steles: [{x,z}] en mètres (mécanique Convergence, phase 5)
//   - id/name: identifiants de la carte
import { BIOME, TILE } from './mapgen.js';
import { hashSeed } from './rng.js';

export const TERRAIN = {
  PRAIRIE: 0, FOREST: 1, FORD: 2, HILL: 3, ROCK: 4, DEEP: 5,
};

// Caractère de grille → { biome (pathfinding), terrain (sol fin), blocked }
const CHAR_MAP = {
  '.': { biome: BIOME.GRASS,  terrain: TERRAIN.PRAIRIE, blocked: 0 },
  'F': { biome: BIOME.FOREST, terrain: TERRAIN.FOREST,  blocked: 0 },
  'G': { biome: BIOME.SAND,   terrain: TERRAIN.FORD,    blocked: 0 }, // gué franchissable
  'H': { biome: BIOME.HILL,   terrain: TERRAIN.HILL,    blocked: 0 },
  'X': { biome: BIOME.ROCK,   terrain: TERRAIN.ROCK,    blocked: 1 }, // rocher infranchissable
  'W': { biome: BIOME.WATER,  terrain: TERRAIN.DEEP,    blocked: 1 }, // eau profonde infranchissable
};

// Site de ressource → kind de nœud (formats de mapgen.js / terrain.js)
const SITE_KIND = {
  wood: 'tree', food: 'berry', ironOre: 'iron_vein', goldOre: 'gold_vein',
};
const KIND_RADIUS = { tree: 0.9, berry: 0.7, iron_vein: 1.4, gold_vein: 1.3 };

export function terrainAt(map, x, z) {
  const tx = Math.max(0, Math.min(map.w - 1, Math.floor(x / map.tileSize)));
  const tz = Math.max(0, Math.min(map.h - 1, Math.floor(z / map.tileSize)));
  return map.terrain ? map.terrain[tz * map.w + tx] : -1;
}

/**
 * Construit la carte M1 depuis l'objet JSON parsé (data/maps/trois_lunes.json).
 * @param {object} data - JSON de la carte (grid: string[], height: number[][]).
 * @returns {object} carte compatible mapgen + champs M1.
 */
export function loadMapM1(data) {
  if (!data || !Array.isArray(data.grid) || !Array.isArray(data.height)) {
    throw new Error('loadMapM1: données de carte invalides (grid/height manquants)');
  }
  const h = data.grid.length;
  const w = data.grid[0].length;
  if (data.height.length !== h || data.height.some(r => !Array.isArray(r) || r.length !== w)) {
    throw new Error('loadMapM1: height doit être un tableau h×w aligné sur grid');
  }
  const tileSize = data.tileMeters || TILE;
  const n = w * h;

  const altitude = new Float32Array(n);
  const biome = new Uint8Array(n);
  const terrain = new Uint8Array(n);
  const blocked = new Uint8Array(n);
  const moisture = new Float32Array(n).fill(0.5);

  for (let tz = 0; tz < h; tz++) {
    const row = data.grid[tz];
    if (typeof row !== 'string' || row.length !== w) {
      throw new Error(`loadMapM1: grid[${tz}] doit être une chaîne de ${w} caractères`);
    }
    for (let tx = 0; tx < w; tx++) {
      const ch = row[tx];
      const m = CHAR_MAP[ch];
      if (!m) throw new Error(`loadMapM1: caractère de grille inconnu « ${ch} » en (${tx},${tz})`);
      const i = tz * w + tx;
      altitude[i] = data.height[tz][tx];
      biome[i] = m.biome;
      terrain[i] = m.terrain;
      blocked[i] = m.blocked;
    }
  }

  // Niveau de l'eau : surface entre le fond des gués et la plaine (03-PRODUCTION.md :
  // « surface de l'eau à 1,9 m, fond des gués 1,8 m, plaine à 2 m »). Déduit des
  // données pour rester fidèle à la carte : moyenne (altitude gué, altitude plaine).
  let fordAlt = null, plainAlt = null;
  for (let i = 0; i < n; i++) {
    if (terrain[i] === TERRAIN.FORD && fordAlt === null) fordAlt = altitude[i];
    if (terrain[i] === TERRAIN.PRAIRIE && plainAlt === null) plainAlt = altitude[i];
  }
  const waterLevel = (fordAlt !== null && plainAlt !== null)
    ? (fordAlt + plainAlt) / 2
    : 1.5;

  // Sites de ressources → nœuds (format mapgen.js). x,z du JSON en cases → mètres.
  const resources = [];
  const sites = Array.isArray(data.sites) ? data.sites : [];
  for (let k = 0; k < sites.length; k++) {
    const s = sites[k];
    const kind = SITE_KIND[s.type];
    if (!kind) throw new Error(`loadMapM1: type de site inconnu « ${s.type} »`);
    const x = (s.x + 0.5) * tileSize;
    const z = (s.z + 0.5) * tileSize;
    const blocks = kind === 'iron_vein' || kind === 'gold_vein';
    const node = {
      id: k + 1,
      kind,
      resType: s.type,
      x, z,
      amount: s.qty,
      infinite: false,
      radius: KIND_RADIUS[kind],
      blocks,
      animal: false,
      inWater: false,
      decorative: false,
    };
    resources.push(node);
    if (blocks) {
      const tx = Math.max(0, Math.min(w - 1, s.x));
      const tz = Math.max(0, Math.min(h - 1, s.z));
      blocked[tz * w + tx] = 1;
    }
  }

  const toMeters = (p) => ({ x: (p[0] + 0.5) * tileSize, z: (p[1] + 0.5) * tileSize });
  const spawns = (data.spawns || []).map(toMeters);
  const steles = (data.steles || []).map(toMeters);
  if (spawns.length < 2) throw new Error('loadMapM1: il faut au moins 2 spawns');

  return {
    id: data.id || 'trois_lunes',
    name: data.name || 'Le Gué des Trois Lunes',
    seed: hashSeed(String(data.id || 'trois_lunes')),
    w, h,
    tileSize,
    altitude,
    moisture,
    biome,
    terrain,
    blocked,
    waterLevel,
    resources,
    spawns,
    steles,
    attempt: 1,
    connected: true, // validé par tests/test-mapM1.mjs (connectivité spawn↔spawn↔stèles)
  };
}
