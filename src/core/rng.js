// RNG déterministe (mulberry32) + helpers. Pur, testable sous Node.
// La simulation utilise UN rng seedé (game.rng) pour tous les jets aléatoires :
// condition de déterminisme (replays, futur multijoueur).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.seed = seed >>> 0;
    this._next = mulberry32(this.seed);
    this.calls = 0;
  }
  float() { this.calls++; return this._next(); }
  range(min, max) { return min + this.float() * (max - min); }
  int(min, max) { return Math.floor(this.range(min, max + 1)); } // inclus
  chance(p) { return this.float() < p; }
  pick(arr) { return arr[Math.floor(this.float() * arr.length)]; }
  // Dérive un nouveau rng déterministe (ex: mapgen tente plusieurs seeds)
  fork(salt) { return new Rng((this.seed ^ Math.imul(salt + 1, 0x9E3779B1)) >>> 0); }
}

export function hashSeed(str) {
  // FNV-1a 32 bits — transforme une seed texte en entier
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
