// Pathfinding A* sur grille de tuiles + lissage (string pulling).
// La carte fournit : w, h (tuiles), tileSize (m), altitude Float32Array,
// biome Uint8Array, blocked Uint8Array (eau/roche), et `occupied` (bâtiments,
// grille dynamique maintenue par la simulation).
//
// Coûts de terrain (multiplicateurs) : herbe 1, sable 1.1, forêt 1.6 (traversable
// mais lent — covered pour l'embuscade), colline 1.4, neige 1.5. Eau et roche :
// infranchissables (sauf unités volantes : ligne droite).

import { BIOME } from './mapgen.js';

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142],
];

const TERRAIN_COST = {
  [BIOME.WATER]: Infinity,
  [BIOME.SAND]: 1.1,
  [BIOME.GRASS]: 1,
  [BIOME.FOREST]: 1.6,
  [BIOME.HILL]: 1.4,
  [BIOME.ROCK]: Infinity,
  [BIOME.SNOW]: 1.5,
};

class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(node, f) {
    const a = this.a;
    a.push({ node, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

export function tileOf(map, x, z) {
  return {
    tx: Math.max(0, Math.min(map.w - 1, Math.floor(x / map.tileSize))),
    tz: Math.max(0, Math.min(map.h - 1, Math.floor(z / map.tileSize))),
  };
}

export function isBlockedTile(map, occupied, tx, tz, flying = false) {
  if (tx < 0 || tz < 0 || tx >= map.w || tz >= map.h) return true;
  const i = tz * map.w + tx;
  if (flying) return false; // les volants survolent tout (hors bâtiments? non : ils survolent aussi)
  if (map.blocked[i]) return true;
  if (occupied && occupied[i]) return true;
  return false;
}

// Tuile libre la plus proche (recherche en spirale)
export function nearestFreeTile(map, occupied, tx, tz, maxR = 8, flying = false) {
  if (!isBlockedTile(map, occupied, tx, tz, flying)) return { tx, tz };
  for (let r = 1; r <= maxR; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = tx + dx, nz = tz + dz;
        if (!isBlockedTile(map, occupied, nx, nz, flying)) return { tx: nx, tz: nz };
      }
    }
  }
  return null;
}

function terrainCostAt(map, tx, tz, fromAlt) {
  const i = tz * map.w + tx;
  const b = map.biome[i];
  let c = TERRAIN_COST[b] ?? 1;
  if (c === Infinity) return Infinity;
  // Pénalité de pente à la montée
  const alt = map.altitude[i];
  if (fromAlt !== undefined) {
    const d = alt - fromAlt;
    if (d > 0) c *= 1 + Math.min(1.5, d * 0.35);
  }
  return c;
}

// A* : retourne un tableau de tuiles [{tx,tz}...] (sans le point de départ) ou null
export function findPathTiles(map, occupied, sx, sz, tx, tz, flying = false) {
  const start = tileOf(map, sx, sz);
  let goal = tileOf(map, tx, tz);
  if (isBlockedTile(map, occupied, goal.tx, goal.tz, flying)) {
    const nf = nearestFreeTile(map, occupied, goal.tx, goal.tz, 8, flying);
    if (!nf) return null;
    goal = nf;
  }
  if (isBlockedTile(map, occupied, start.tx, start.tz, flying)) {
    const nf = nearestFreeTile(map, occupied, start.tx, start.tz, 4, flying);
    if (!nf) return null;
    start.tx = nf.tx; start.tz = nf.tz;
  }
  if (start.tx === goal.tx && start.tz === goal.tz) return [];

  const W = map.w, H = map.h;
  const size = W * H;
  const gScore = new Float32Array(size).fill(Infinity);
  const cameFrom = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const startI = start.tz * W + start.tx;
  const goalI = goal.tz * W + goal.tx;
  const heap = new MinHeap();
  const h = (tx2, tz2) => {
    const dx = Math.abs(tx2 - goal.tx), dz = Math.abs(tz2 - goal.tz);
    return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz);
  };
  gScore[startI] = 0;
  heap.push(startI, h(start.tx, start.tz));

  let iterations = 0;
  const MAX_ITER = 20000;
  while (heap.size > 0 && iterations++ < MAX_ITER) {
    const { node: cur } = heap.pop();
    if (cur === goalI) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % W, cz = (cur / W) | 0;
    const curAlt = map.altitude[cur];
    for (const [dx, dz, base] of DIRS) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const ni = nz * W + nx;
      if (closed[ni]) continue;
      if (isBlockedTile(map, occupied, nx, nz, flying)) continue;
      // pas de coupe de coin en diagonale
      if (dx !== 0 && dz !== 0) {
        if (isBlockedTile(map, occupied, cx + dx, cz, flying)) continue;
        if (isBlockedTile(map, occupied, cx, cz + dz, flying)) continue;
      }
      const tc = terrainCostAt(map, nx, nz, curAlt);
      if (tc === Infinity) continue;
      const ng = gScore[cur] + base * tc;
      if (ng < gScore[ni]) {
        gScore[ni] = ng;
        cameFrom[ni] = cur;
        heap.push(ni, ng + h(nx, nz));
      }
    }
  }
  if (cameFrom[goalI] === -1 && goalI !== startI) return null;

  // Reconstruction
  const tiles = [];
  let cur = goalI;
  let guard = 0;
  while (cur !== startI && cur !== -1 && guard++ < size) {
    tiles.push({ tx: cur % W, tz: (cur / W) | 0 });
    cur = cameFrom[cur];
  }
  tiles.reverse();
  return tiles;
}

// Ligne de vue (supercover simplifié) sur grille bloquée
export function hasLineOfSight(map, occupied, x0, z0, x1, z1, flying = false) {
  const ts = map.tileSize;
  let tx0 = Math.floor(x0 / ts), tz0 = Math.floor(z0 / ts);
  const tx1 = Math.floor(x1 / ts), tz1 = Math.floor(z1 / ts);
  const dx = Math.abs(tx1 - tx0), dz = Math.abs(tz1 - tz0);
  const sx = tx0 < tx1 ? 1 : -1, sz = tz0 < tz1 ? 1 : -1;
  let err = dx - dz;
  let guard = 0;
  while (guard++ < 512) {
    if (isBlockedTile(map, occupied, tx0, tz0, flying)) return false;
    if (tx0 === tx1 && tz0 === tz1) return true;
    const e2 = 2 * err;
    if (e2 > -dz) { err -= dz; tx0 += sx; }
    if (e2 < dx) { err += dx; tz0 += sz; }
  }
  return false;
}

// Chemin lissé en mètres : string pulling par ligne de vue
// allowBlockedGoal : ne pas rediriger la destination si sa tuile est bloquée.
// Utilisé par les approaches d'attaque : l'unité marche vers le centre de la
// cible, la collision la stoppe au bord du bâtiment et le test de portée
// (effectiveRange, qui inclut la taille de la cible) déclenche l'attaque.
export function findPath(map, occupied, sx, sz, tx, tz, flying = false, allowBlockedGoal = false) {
  if (flying) return [{ x: tx, z: tz }];
  const ts = map.tileSize;
  // Si la tuile d'arrivée est bloquée (bâtiment, rocher...), on redirige la
  // destination exacte vers le centre de la tuile libre la plus proche.
  // Sans cela le dernier waypoint resterait dans le bâtiment : l'unité
  // buterait contre la collision pour toujours (gel observé sur les ordres
  // de déplacement).
  let goalX = tx, goalZ = tz;
  if (!allowBlockedGoal) {
    const g = tileOf(map, tx, tz);
    if (isBlockedTile(map, occupied, g.tx, g.tz, false)) {
      const nf = nearestFreeTile(map, occupied, g.tx, g.tz, 8, false);
      if (nf) { goalX = (nf.tx + 0.5) * ts; goalZ = (nf.tz + 0.5) * ts; }
    }
  }
  const tiles = findPathTiles(map, occupied, sx, sz, goalX, goalZ, false);
  if (tiles === null) return null;
  // points en mètres (centre de tuile), + destination exacte en fin
  const pts = tiles.map(t => ({ x: (t.tx + 0.5) * ts, z: (t.tz + 0.5) * ts }));
  pts.push({ x: goalX, z: goalZ });
  if (pts.length <= 2) return pts;

  // String pulling
  const out = [];
  let anchorX = sx, anchorZ = sz;
  let i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    // chercher le point le plus lointain visible depuis l'ancre
    for (; j > i; j--) {
      if (hasLineOfSight(map, occupied, anchorX, anchorZ, pts[j].x, pts[j].z, false)) break;
    }
    out.push(pts[j]);
    anchorX = pts[j].x; anchorZ = pts[j].z;
    i = j + 1;
  }
  return out;
}
