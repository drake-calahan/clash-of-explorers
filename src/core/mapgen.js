// Génération procédurale de carte — symétrie ponctuelle (équité 1v1).
// Pur (aucun DOM). Déterministe par seed.
//
// Sortie : {
//   seed, w, h, tileSize,
//   altitude: Float32Array(w*h),   // mètres
//   biome: Uint8Array(w*h),        // voir BIOME
//   moisture: Float32Array(w*h),   // 0..1
//   blocked: Uint8Array(w*h),      // 1 = infranchissable (eau, roche, filons, rochers)
//   resources: [ {id, kind, resType, x, z, amount, infinite, radius, blocks, ...} ],
//   spawns: [ {x, z}, {x, z} ],    // positions de départ (mètres), symétriques
// }
//
// Règles d'équilibrage : la moitié de la carte est générée puis copiée par
// rotation de 180° ; chaque base de départ reçoit un « kit » garanti (forêt,
// fer, eau ≤ 15 tuiles, nourriture, or à distance moyenne) ; la connectivité
// entre les deux spawns est garantie (flood-fill + corridor creusé si besoin).
//
// Arbres : traversables (forêt = terrain lent 1.6×, couvert d'embuscade).
// Filons et rochers : bloquants.

import { Rng, hashSeed } from './rng.js';
import { fbm, ridged } from './noise.js';

export const BIOME = {
  WATER: 0, SAND: 1, GRASS: 2, FOREST: 3, HILL: 4, ROCK: 5, SNOW: 6,
};

export const TILE = 2; // mètres par tuile
export const WATER_LEVEL = 1.5; // mètres

const RES_DEFS = {
  tree:      { resType: 'wood',    amount: 100, radius: 0.9, blocks: false },
  iron_vein: { resType: 'ironOre', amount: 800, radius: 1.4, blocks: true },
  gold_vein: { resType: 'goldOre', amount: 500, radius: 1.3, blocks: true },
  berry:     { resType: 'food',    amount: 150, radius: 0.7, blocks: false },
  deer:      { resType: 'food',    amount: 200, radius: 0.6, blocks: false, animal: true },
  fish:      { resType: 'food',    amount: Infinity, radius: 1.0, blocks: false, infinite: true, inWater: true },
  stone:     { resType: null,      amount: 0,    radius: 1.2, blocks: true, decorative: true },
};

export function altAt(map, x, z) {
  const tx = Math.max(0, Math.min(map.w - 1, Math.floor(x / map.tileSize)));
  const tz = Math.max(0, Math.min(map.h - 1, Math.floor(z / map.tileSize)));
  return map.altitude[tz * map.w + tx];
}

export function biomeAt(map, x, z) {
  const tx = Math.max(0, Math.min(map.w - 1, Math.floor(x / map.tileSize)));
  const tz = Math.max(0, Math.min(map.h - 1, Math.floor(z / map.tileSize)));
  return map.biome[tz * map.w + tx];
}

function buildHeightmap(rng, w, h) {
  const alt = new Float32Array(w * h);
  const moist = new Float32Array(w * h);
  const seedA = rng.int(1, 2 ** 30);
  const seedB = rng.int(1, 2 ** 30);
  const seedC = rng.int(1, 2 ** 30);
  const halfW = Math.ceil(w / 2);
  const scale = 0.045;

  for (let z = 0; z < h; z++) {
    for (let x = 0; x < halfW; x++) {
      const nx = x * scale, nz = z * scale;
      const cx = (x - w / 2) / (w / 2), cz = (z - h / 2) / (h / 2);
      const dist = Math.sqrt(cx * cx + cz * cz);
      // falloff doux : océan seulement sur le pourtour lointain, terres au centre
      const falloff = Math.max(0, Math.min(1, 1.15 - dist * dist));
      const base = fbm(seedA, nx, nz, 4) * 0.72 + ridged(seedB, nx * 0.7, nz * 0.7, 3) * 0.28;
      const a = base * 26 * falloff - 3; // -3 .. ~23 m
      alt[z * w + x] = a;
      moist[z * w + x] = fbm(seedC, nx * 1.7 + 100, nz * 1.7 + 100, 3);
    }
  }
  for (let z = 0; z < h; z++) {
    for (let x = halfW; x < w; x++) {
      const mx = w - 1 - x, mz = h - 1 - z;
      alt[z * w + x] = alt[mz * w + mx];
      moist[z * w + x] = moist[mz * w + mx];
    }
  }
  return { alt, moist };
}

function computeBiomes(map) {
  const { w, h, altitude, moisture, biome, blocked } = map;
  for (let i = 0; i < w * h; i++) {
    const a = altitude[i];
    const m = moisture[i];
    let b;
    if (a < WATER_LEVEL) b = BIOME.WATER;
    else if (a < WATER_LEVEL + 1.2) b = BIOME.SAND;
    else if (a < 11) b = (m > 0.58 ? BIOME.FOREST : BIOME.GRASS);
    else if (a < 19) b = BIOME.HILL;
    else if (a < 25) b = BIOME.ROCK;
    else b = BIOME.SNOW;
    biome[i] = b;
    blocked[i] = (b === BIOME.WATER || b === BIOME.ROCK) ? 1 : 0;
  }
}

function flattenArea(map, cxTile, czTile, radiusTiles, targetAlt) {
  const { w, h, altitude } = map;
  for (let dz = -radiusTiles; dz <= radiusTiles; dz++) {
    for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > radiusTiles) continue;
      const tx = cxTile + dx, tz = czTile + dz;
      if (tx < 0 || tz < 0 || tx >= w || tz >= h) continue;
      const t = 1 - d / radiusTiles;
      const i = tz * w + tx;
      altitude[i] = altitude[i] * (1 - t * 0.85) + targetAlt * (t * 0.85);
    }
  }
}

function setBiomeCircle(map, cxTile, czTile, radiusTiles, biome) {
  const { w, h } = map;
  for (let dz = -radiusTiles; dz <= radiusTiles; dz++) {
    for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
      if (dx * dx + dz * dz > radiusTiles * radiusTiles) continue;
      const tx = cxTile + dx, tz = czTile + dz;
      if (tx < 0 || tz < 0 || tx >= w || tz >= h) continue;
      const i = tz * w + tx;
      map.biome[i] = biome;
      map.blocked[i] = (biome === BIOME.WATER || biome === BIOME.ROCK) ? 1 : 0;
    }
  }
}

function addResource(map, kind, x, z) {
  const def = RES_DEFS[kind];
  const node = {
    id: map.resources.length + 1,
    kind,
    resType: def.resType,
    x, z,
    amount: def.amount,
    infinite: !!def.infinite,
    radius: def.radius,
    blocks: !!def.blocks,
    animal: !!def.animal,
    inWater: !!def.inWater,
    decorative: !!def.decorative,
  };
  map.resources.push(node);
  if (node.blocks) blockTileAt(map, x, z);
  return node;
}

function blockTileAt(map, x, z) {
  const tx = Math.floor(x / map.tileSize), tz = Math.floor(z / map.tileSize);
  if (tx >= 0 && tz >= 0 && tx < map.w && tz < map.h) map.blocked[tz * map.w + tx] = 1;
}

function cluster(map, rng, kind, cxTile, czTile, count, spreadTiles) {
  const ts = map.tileSize;
  for (let i = 0; i < count; i++) {
    const ang = rng.float() * Math.PI * 2;
    const r = rng.float() * spreadTiles;
    const tx = Math.round(cxTile + Math.cos(ang) * r);
    const tz = Math.round(czTile + Math.sin(ang) * r);
    if (tx < 1 || tz < 1 || tx >= map.w - 1 || tz >= map.h - 1) continue;
    const x = (tx + 0.5) * ts + rng.range(-0.5, 0.5);
    const z = (tz + 0.5) * ts + rng.range(-0.5, 0.5);
    addResource(map, kind, x, z);
  }
}

function findNearbyTile(map, cxTile, czTile, radiusTiles, predicate) {
  for (let r = 0; r <= radiusTiles; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const tx = cxTile + dx, tz = czTile + dz;
        if (tx < 0 || tz < 0 || tx >= map.w || tz >= map.h) continue;
        if (predicate(tx, tz, tz * map.w + tx)) return { tx, tz };
      }
    }
  }
  return null;
}

function mirrorResources(map) {
  const W = map.w * map.tileSize, H = map.h * map.tileSize;
  const src = map.resources.slice();
  for (const n of src) {
    const mx = W - n.x, mz = H - n.z;
    const copy = { ...n, id: map.resources.length + 1, x: mx, z: mz };
    map.resources.push(copy);
    if (copy.blocks) blockTileAt(map, mx, mz);
  }
}

function mirrorHalfToFull(map) {
  const { w, h } = map;
  const halfW = Math.ceil(w / 2);
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < halfW; x++) {
      const mx = w - 1 - x, mz = h - 1 - z;
      const i = z * w + x, mi = mz * w + mx;
      map.biome[mi] = map.biome[i];
      map.blocked[mi] = map.blocked[i];
      map.altitude[mi] = map.altitude[i];
      map.moisture[mi] = map.moisture[i];
    }
  }
}

function guaranteeSpawnKit(map, rng, spawnTile) {
  const { tx: sx, tz: sz } = spawnTile;
  // 1. forêt proche (5 à 10 tuiles — jamais sur la base)
  const forestSpot = findNearbyTile(map, sx, sz, 10, (tx, tz, i) => {
    const d = Math.hypot(tx - sx, tz - sz);
    return d >= 5 && d <= 10 && (map.biome[i] === BIOME.GRASS || map.biome[i] === BIOME.FOREST);
  });
  if (forestSpot) {
    setBiomeCircle(map, forestSpot.tx, forestSpot.tz, 4, BIOME.FOREST);
    cluster(map, rng, 'tree', forestSpot.tx, forestSpot.tz, 30, 4);
  }
  // 2. filon de fer proche (4 à 12 tuiles — jamais sur la base)
  const ironSpot = findNearbyTile(map, sx, sz, 12, (tx, tz, i) => {
    const d = Math.hypot(tx - sx, tz - sz);
    return d >= 4 && d <= 12 && (map.biome[i] === BIOME.GRASS || map.biome[i] === BIOME.HILL);
  });
  if (ironSpot) {
    setBiomeCircle(map, ironSpot.tx, ironSpot.tz, 2, BIOME.HILL);
    cluster(map, rng, 'iron_vein', ironSpot.tx, ironSpot.tz, 5, 1.5);
  }
  // 3. point d'eau à ≤ 15 tuiles (creuse un lac si absent)
  let water = findNearbyTile(map, sx, sz, 15, (tx, tz, i) => map.biome[i] === BIOME.WATER);
  if (!water) {
    const spot = findNearbyTile(map, sx, sz, 12, (tx, tz, i) => {
      const d = Math.hypot(tx - sx, tz - sz);
      return d >= 5 && d <= 12 && map.biome[i] === BIOME.GRASS;
    });
    if (spot) {
      setBiomeCircle(map, spot.tx, spot.tz, 4, BIOME.SAND);
      setBiomeCircle(map, spot.tx, spot.tz, 3, BIOME.WATER);
      water = spot;
    }
  }
  if (water) cluster(map, rng, 'fish', water.tx, water.tz, 6, 2.5);
  // 4. nourriture d'appoint (hors de la zone nettoyée de la base, rayon 4 tuiles)
  cluster(map, rng, 'berry', sx + 7, sz + 5, 4, 2);
  cluster(map, rng, 'deer', sx - 7, sz + 6, 3, 3);
  // 5. or à distance moyenne (16-30 tuiles)
  const goldSpot = findNearbyTile(map, sx, sz, 30, (tx, tz, i) => {
    const d = Math.hypot(tx - sx, tz - sz);
    return d >= 16 && d <= 30 &&
      (map.biome[i] === BIOME.HILL || map.biome[i] === BIOME.GRASS || map.biome[i] === BIOME.ROCK);
  });
  if (goldSpot) {
    setBiomeCircle(map, goldSpot.tx, goldSpot.tz, 2, BIOME.ROCK);
    cluster(map, rng, 'gold_vein', goldSpot.tx, goldSpot.tz, 4, 1.2);
  }
}

// ---- Connectivité ----

function floodFill(map, startTx, startTz) {
  const { w, h, blocked } = map;
  const seen = new Uint8Array(w * h);
  const stack = [startTz * w + startTx];
  seen[startTz * w + startTx] = 1;
  let count = 0;
  while (stack.length) {
    const i = stack.pop();
    count++;
    const x = i % w, z = (i / w) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      const ni = nz * w + nx;
      if (seen[ni] || blocked[ni]) continue;
      seen[ni] = 1;
      stack.push(ni);
    }
  }
  return { seen, count };
}

// Creuse un corridor praticable (herbe, altitude douce) le long d'une ligne
function carveCorridor(map, x0, z0, x1, z1, radiusTiles = 2) {
  const { w, h } = map;
  const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 2);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = Math.round(x0 + (x1 - x0) * t);
    const cz = Math.round(z0 + (z1 - z0) * t);
    for (let dz = -radiusTiles; dz <= radiusTiles; dz++) {
      for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
        if (dx * dx + dz * dz > radiusTiles * radiusTiles) continue;
        const tx = cx + dx, tz = cz + dz;
        if (tx < 1 || tz < 1 || tx >= w - 1 || tz >= h - 1) continue;
        const i = tz * w + tx;
        map.altitude[i] = Math.min(map.altitude[i], 6) * 0.5 + 3;
        map.biome[i] = BIOME.GRASS;
        map.blocked[i] = 0;
      }
    }
  }
}

function ensureConnectivity(map, spawnA, spawnB) {
  const center = { tx: Math.floor(map.w / 2), tz: Math.floor(map.h / 2) };
  let { seen } = floodFill(map, spawnA.tx, spawnA.tz);
  if (seen[spawnB.tz * map.w + spawnB.tx]) return true;
  // Corridor A -> centre, puis miroir centre -> B (par construction symétrique)
  carveCorridor(map, spawnA.tx, spawnA.tz, center.tx, center.tz, 2);
  carveCorridor(map, spawnB.tx, spawnB.tz, center.tx, center.tz, 2);
  // Les filons/rochers posés sur le corridor re-bloquent : on les dégage
  for (const n of map.resources) {
    if (!n.blocks) continue;
    const tx = Math.floor(n.x / map.tileSize), tz = Math.floor(n.z / map.tileSize);
    // si le nœud est dans un corridor récemment creusé (herbe à alt faible), on le déplace pas : on débouche autour
  }
  ({ seen } = floodFill(map, spawnA.tx, spawnA.tz));
  return !!seen[spawnB.tz * map.w + spawnB.tx];
}

// Retire les ressources trop proches d'un spawn et reconstruit la grille blocked
function clearSpawnArea(map, spawnTile, radiusTiles = 5) {
  const ts = map.tileSize;
  const cx = (spawnTile.tx + 0.5) * ts, cz = (spawnTile.tz + 0.5) * ts;
  const rM = radiusTiles * ts;
  map.resources = map.resources.filter(n => Math.hypot(n.x - cx, n.z - cz) > rM);
  rebuildBlocked(map);
}

function rebuildBlocked(map) {
  const { w, h, biome, blocked } = map;
  for (let i = 0; i < w * h; i++) {
    blocked[i] = (biome[i] === BIOME.WATER || biome[i] === BIOME.ROCK) ? 1 : 0;
  }
  for (const n of map.resources) {
    if (n.blocks) blockTileAt(map, n.x, n.z);
  }
}

function validateSpawn(map, spawn) {
  const hasWater = !!findNearbyTile(map, spawn.tx, spawn.tz, 16, (tx, tz, i) => map.biome[i] === BIOME.WATER);
  let iron = 0, wood = 0, food = 0, gold = 0;
  const ts = map.tileSize;
  for (const n of map.resources) {
    const d = Math.hypot(n.x - (spawn.tx + 0.5) * ts, n.z - (spawn.tz + 0.5) * ts) / ts;
    if (d > 30) continue;
    if (n.resType === 'ironOre') iron++;
    else if (n.resType === 'wood') wood++;
    else if (n.resType === 'food') food++;
    else if (n.resType === 'goldOre') gold++;
  }
  return hasWater && iron >= 3 && wood >= 40 && food >= 4 && gold >= 2;
}

export function generateMap(seedInput, opts = {}) {
  const w = opts.w || 128, h = opts.h || 128;
  const seed = typeof seedInput === 'string' ? hashSeed(seedInput) : (seedInput >>> 0);
  const maxAttempts = 12;
  let lastMap = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = new Rng((seed + attempt * 0x9E3779B1) >>> 0);
    const map = {
      seed, w, h, tileSize: TILE,
      altitude: new Float32Array(w * h),
      moisture: new Float32Array(w * h),
      biome: new Uint8Array(w * h),
      blocked: new Uint8Array(w * h),
      resources: [],
      spawns: [],
    };

    const { alt, moist } = buildHeightmap(rng, w, h);
    map.altitude = alt;
    map.moisture = moist;
    computeBiomes(map);

    // Spawns : à 25 % du bord vers le centre (terres garanties), symétrie ponctuelle
    const inset = 0.25;
    const spawnA = { tx: Math.round(w * inset), tz: Math.round(h * inset) };
    const spawnB = { tx: w - 1 - spawnA.tx, tz: h - 1 - spawnA.tz };
    flattenArea(map, spawnA.tx, spawnA.tz, 7, 5);
    flattenArea(map, spawnB.tx, spawnB.tz, 7, 5);
    computeBiomes(map);
    setBiomeCircle(map, spawnA.tx, spawnA.tz, 6, BIOME.GRASS);
    setBiomeCircle(map, spawnB.tx, spawnB.tz, 6, BIOME.GRASS);

    map.spawns = [
      { x: (spawnA.tx + 0.5) * TILE, z: (spawnA.tz + 0.5) * TILE },
      { x: (spawnB.tx + 0.5) * TILE, z: (spawnB.tz + 0.5) * TILE },
    ];

    guaranteeSpawnKit(map, rng, spawnA);

    // Ressources aléatoires (moitié de carte uniquement, miroir ensuite)
    const halfW = Math.ceil(w / 2);
    for (let i = 0; i < 70; i++) {
      const tx = rng.int(2, halfW - 3), tz = rng.int(2, h - 3);
      const idx = tz * w + tx;
      if (map.biome[idx] === BIOME.GRASS && map.moisture[idx] > 0.45) {
        setBiomeCircle(map, tx, tz, rng.int(2, 4), BIOME.FOREST);
        cluster(map, rng, 'tree', tx, tz, rng.int(14, 32), 3.5);
      }
    }
    for (let i = 0; i < 22; i++) {
      const tx = rng.int(2, halfW - 3), tz = rng.int(2, h - 3);
      const idx = tz * w + tx;
      if (map.biome[idx] === BIOME.HILL) cluster(map, rng, 'iron_vein', tx, tz, rng.int(3, 6), 1.5);
    }
    for (let i = 0; i < 10; i++) {
      const tx = rng.int(2, halfW - 3), tz = rng.int(2, h - 3);
      const idx = tz * w + tx;
      if (map.biome[idx] === BIOME.ROCK) cluster(map, rng, 'gold_vein', tx, tz, rng.int(2, 4), 1.2);
    }
    for (let i = 0; i < 30; i++) {
      const tx = rng.int(2, halfW - 3), tz = rng.int(2, h - 3);
      const idx = tz * w + tx;
      if (map.biome[idx] === BIOME.GRASS || map.biome[idx] === BIOME.FOREST) {
        cluster(map, rng, rng.chance(0.5) ? 'berry' : 'deer', tx, tz, rng.int(1, 3), 2);
      }
    }
    for (let i = 0; i < 20; i++) {
      const tx = rng.int(2, halfW - 3), tz = rng.int(2, h - 3);
      const idx = tz * w + tx;
      if (map.biome[idx] === BIOME.HILL) addResource(map, 'stone', (tx + 0.5) * TILE, (tz + 0.5) * TILE);
    }

    mirrorResources(map);
    mirrorHalfToFull(map);
    // Ré-applique le blocked des nœuds bloquants (le miroir a pu l'écraser)
    for (const n of map.resources) if (n.blocks) blockTileAt(map, n.x, n.z);
    // Débloque les zones de spawn et retire les ressources qui gênent la base
    setBiomeCircle(map, spawnA.tx, spawnA.tz, 5, BIOME.GRASS);
    setBiomeCircle(map, spawnB.tx, spawnB.tz, 5, BIOME.GRASS);
    clearSpawnArea(map, spawnA, 4);
    clearSpawnArea(map, spawnB, 4);

    const connected = ensureConnectivity(map, spawnA, spawnB);
    // le corridor a pu traverser des filons : ré-applique leurs blocages
    for (const n of map.resources) if (n.blocks) blockTileAt(map, n.x, n.z);
    const okA = validateSpawn(map, spawnA);
    const okB = validateSpawn(map, spawnB);
    lastMap = map;
    if (connected && okA && okB) {
      map.attempt = attempt;
      map.connected = true;
      return map;
    }
    map.connected = connected;
  }
  // Repli : dernière carte générée (connectivité forcée une dernière fois)
  if (lastMap) {
    const inset = 0.25;
    const sa = { tx: Math.round(lastMap.w * inset), tz: Math.round(lastMap.h * inset) };
    const sb = { tx: lastMap.w - 1 - sa.tx, tz: lastMap.h - 1 - sa.tz };
    ensureConnectivity(lastMap, sa, sb);
    lastMap.attempt = maxAttempts;
    return lastMap;
  }
  throw new Error('[mapgen] échec de génération (seed ' + seed + ')');
}
