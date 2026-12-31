// Bruit de valeur 2D déterministe + fbm, pour la génération de terrain.
// Pur. Le bruit est indexé par (seed, x, z) — pas d'état mutable.

import { mulberry32 } from './rng.js';

function hash2(seed, x, z) {
  let h = seed >>> 0;
  h = Math.imul(h ^ (x | 0), 0x27d4eb2d);
  h = Math.imul(h ^ (z | 0), 0x165667b1);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

// Bruit de valeur sur une grille entière, interpolation lisse
export function valueNoise(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const v00 = hash2(seed, xi, zi);
  const v10 = hash2(seed, xi + 1, zi);
  const v01 = hash2(seed, xi, zi + 1);
  const v11 = hash2(seed, xi + 1, zi + 1);
  const u = smooth(xf), v = smooth(zf);
  return (v00 * (1 - u) + v10 * u) * (1 - v) + (v01 * (1 - u) + v11 * u) * v;
}

// fbm : somme d'octaves. Retourne 0..1
export function fbm(seed, x, z, octaves = 4, lacunarity = 2, gain = 0.5) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise((seed + i * 1013) >>> 0, x * freq, z * freq);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

// Bruit « ridged » pour les chaînes de montagnes
export function ridged(seed, x, z, octaves = 4) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise((seed + i * 7919) >>> 0, x * freq, z * freq) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export { mulberry32 };
