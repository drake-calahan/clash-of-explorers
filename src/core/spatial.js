// Hash spatial pour les requêtes de voisinage (combat, séparation, auras).
// Reconstruit à chaque tick (quelques centaines d'entités : coût négligeable).

export class SpatialHash {
  constructor(cellSize = 8) {
    this.cell = cellSize;
    this.map = new Map();
  }
  _key(cx, cz) { return cx + ',' + cz; }
  clear() { this.map.clear(); }
  insert(e) {
    const cx = Math.floor(e.x / this.cell), cz = Math.floor(e.z / this.cell);
    const k = this._key(cx, cz);
    let bucket = this.map.get(k);
    if (!bucket) { bucket = []; this.map.set(k, bucket); }
    bucket.push(e);
  }
  // Entités dans un cercle (x,z,r). Filtre optionnel.
  queryCircle(x, z, r, filter = null) {
    const out = [];
    const c = this.cell;
    const minx = Math.floor((x - r) / c), maxx = Math.floor((x + r) / c);
    const minz = Math.floor((z - r) / c), maxz = Math.floor((z + r) / c);
    for (let cx = minx; cx <= maxx; cx++) {
      for (let cz = minz; cz <= maxz; cz++) {
        const bucket = this.map.get(this._key(cx, cz));
        if (!bucket) continue;
        for (const e of bucket) {
          const dx = e.x - x, dz = e.z - z;
          if (dx * dx + dz * dz <= r * r) {
            if (!filter || filter(e)) out.push(e);
          }
        }
      }
    }
    return out;
  }
}
