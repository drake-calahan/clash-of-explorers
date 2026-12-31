// Textures procédurales Canvas2D pour le rendu Three.js (terrain, arbres, eau).
// Module navigateur uniquement, zéro dépendance, AUCUN import : chaque peintre
// crée son canvas via makeCanvas et retourne un HTMLCanvasElement prêt pour
// THREE.CanvasTexture (RepeatWrapping côté terrain.js).
//
// Garanties :
// - Déterminisme : tout l'aléa passe par mulberry32(seed) — jamais Math.random.
//   Même seed → même texture, pixel pour pixel.
// - Tuilage sans couture : les motifs dessinés (taches, brins, galets, touffes)
//   sont répétés 9 fois aux offsets -size/0/+size en x et y (forEachTileOffset) ;
//   les bruits par pixel bouclent sur les bords (makeTileableNoise / makeFbm) ou
//   utilisent des ondes à nombre d'onde entier. Le grain blanc par pixel est
//   par nature sans couture.
// - Performance : passes par pixel via createImageData/putImageData (256×256 max)
//   et motifs vectoriels tracés au contexte 2D.
//
// API publique : mulberry32, makeCanvas, grassTexture, dirtTexture, rockTexture,
// sandTexture, riverbedTexture, barkTexture, foliageTexture, grassBladeTexture,
// waterNormalTexture. Consommé par ./terrain.js (TD-001).

// ---------------------------------------------------------------------------
// Deterministic RNG (mulberry32). Returns a function producing floats in [0, 1).
// Same seed → same sequence, on every run.
// ---------------------------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Canvas factory: returns { canvas, ctx } with ctx = canvas.getContext('2d').
// ---------------------------------------------------------------------------
export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

// ---------------------------------------------------------------------------
// Internal helpers (not exported).
// ---------------------------------------------------------------------------

// Rounds and clamps a color channel to [0, 255].
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

// Parses '#rrggbb' into an [r, g, b] triplet.
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Invokes fn(offsetX, offsetY) for the 9 tile offsets (-size, 0, +size) on both
// axes. Any shape drawn through this wrapper reappears on the opposite edge
// when it overflows → seamless tiling. Draw all random parameters of a shape
// BEFORE calling this so the 9 copies stay identical.
function forEachTileOffset(size, fn) {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      fn(ox * size, oy * size);
    }
  }
}

// Tileable value noise: a lattice of cellsX × cellsY random values that wraps
// on both axes, sampled with smoothstep interpolation. The returned sampler
// s(x, y) is periodic with period `size` in x and y → seamless once tiled.
function makeTileableNoise(size, cellsX, cellsY, rand) {
  const grid = new Float32Array(cellsX * cellsY);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const at = (ix, iy) => {
    const wx = ((ix % cellsX) + cellsX) % cellsX;
    const wy = ((iy % cellsY) + cellsY) % cellsY;
    return grid[wy * cellsX + wx];
  };
  return function (x, y) {
    const fx = (x / size) * cellsX;
    const fy = (y / size) * cellsY;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx); // smoothstep fade
    const sy = ty * ty * (3 - 2 * ty);
    const v00 = at(ix, iy);
    const v10 = at(ix + 1, iy);
    const v01 = at(ix, iy + 1);
    const v11 = at(ix + 1, iy + 1);
    const a = v00 + (v10 - v00) * sx;
    const b = v01 + (v11 - v01) * sx;
    return a + (b - a) * sy;
  };
}

// Fractal Brownian motion: normalized weighted sum of tileable noise octaves.
// `octaves` is an array of [cellsX, cellsY, amplitude]; sampler returns [0, 1].
function makeFbm(size, rand, octaves) {
  const layers = octaves.map(([cx, cy, amp]) => ({
    sample: makeTileableNoise(size, cx, cy, rand),
    amp,
  }));
  let total = 0;
  for (const layer of layers) total += layer.amp;
  return function (x, y) {
    let v = 0;
    for (const layer of layers) v += layer.sample(x, y) * layer.amp;
    return v / total;
  };
}

// ---------------------------------------------------------------------------
// Grass: natural green base (~#5d7f3f), fine blade strokes (light/dark green),
// a few yellowish and earthy patches. Dense sward seen from above.
// ---------------------------------------------------------------------------
export function grassTexture(size = 256, seed = 11) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  // Pass 1 — per-pixel base: tileable mottling + fine grain.
  const base = hexToRgb('#5d7f3f');
  const mottle = makeFbm(size, rand, [
    [4, 4, 0.5],
    [8, 8, 0.3],
    [16, 16, 0.2],
  ]);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const m = mottle(x, y) - 0.5;
      const grain = (rand() - 0.5) * 18;
      data[i] = clamp255(base[0] + m * 26 + grain);
      data[i + 1] = clamp255(base[1] + m * 30 + grain);
      data[i + 2] = clamp255(base[2] + m * 14 + grain * 0.6);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Pass 2 — fine blade strokes: tiny 1px-wide, 2-4px-tall lines, slightly
  // tilted, half light green / half dark green, drawn at the 9 tile offsets.
  const strokeCount = Math.floor(size * size * 0.03);
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  for (let s = 0; s < strokeCount; s++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 2 + rand() * 2.5;
    const tilt = (rand() - 0.5) * 1.4;
    const alpha = 0.25 + rand() * 0.35;
    ctx.strokeStyle = rand() < 0.5
      ? `rgba(122, 154, 78, ${alpha})`
      : `rgba(56, 80, 38, ${alpha})`;
    forEachTileOffset(size, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + tilt, y + oy - len);
      ctx.stroke();
    });
  }

  // Pass 3 — yellowish / earthy patches: soft radial blobs, drawn tiled.
  const patchCount = 5 + Math.floor(rand() * 5);
  for (let p = 0; p < patchCount; p++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.08 + rand() * 0.12);
    const alpha = 0.1 + rand() * 0.1;
    const rgb = rand() < 0.55 ? '154, 154, 74' : '107, 83, 53'; // straw / earth
    forEachTileOffset(size, (ox, oy) => {
      const grad = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      grad.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return canvas;
}

// ---------------------------------------------------------------------------
// Dirt: packed brown earth (#6b5335), fine grains, small gray pebbles,
// dark moisture patches.
// ---------------------------------------------------------------------------
export function dirtTexture(size = 256, seed = 22) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  // Pass 1 — per-pixel base: tileable mottling + fine grain.
  const base = hexToRgb('#6b5335');
  const mottle = makeFbm(size, rand, [
    [4, 4, 0.6],
    [12, 12, 0.4],
  ]);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const m = mottle(x, y) - 0.5;
      const grain = (rand() - 0.5) * 22;
      data[i] = clamp255(base[0] + m * 24 + grain);
      data[i + 1] = clamp255(base[1] + m * 20 + grain);
      data[i + 2] = clamp255(base[2] + m * 14 + grain * 0.8);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Pass 2 — dark moisture patches: large soft dark blobs, drawn tiled.
  const patchCount = 4 + Math.floor(rand() * 4);
  for (let p = 0; p < patchCount; p++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.1 + rand() * 0.14);
    const alpha = 0.12 + rand() * 0.1;
    forEachTileOffset(size, (ox, oy) => {
      const grad = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      grad.addColorStop(0, `rgba(38, 28, 18, ${alpha})`);
      grad.addColorStop(1, 'rgba(38, 28, 18, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Pass 3 — small gray pebbles with a lighter top, drawn tiled.
  const pebbleCount = Math.floor(size * 0.5);
  for (let p = 0; p < pebbleCount; p++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 2.2;
    const squash = 0.6 + rand() * 0.5;
    const rot = rand() * Math.PI;
    const tone = Math.floor(120 + rand() * 50);
    forEachTileOffset(size, (ox, oy) => {
      ctx.fillStyle = `rgb(${tone}, ${tone}, ${clamp255(tone + 4)})`;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, r, r * squash, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(205, 205, 210, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x + ox - r * 0.2, y + oy - r * squash * 0.35, r * 0.55, r * squash * 0.4, rot, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return canvas;
}

// ---------------------------------------------------------------------------
// Rock: gray (#7d7d82), light horizontal strata, thin dark cracks, grain.
// Fully per-pixel: strata are integer-frequency sines (periodic over `size`)
// and cracks are the ridged iso-line of a tileable fBm → seamless.
// ---------------------------------------------------------------------------
export function rockTexture(size = 256, seed = 33) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  const base = hexToRgb('#7d7d82');
  const tone = makeFbm(size, rand, [
    [3, 3, 0.5],
    [6, 6, 0.3],
    [12, 12, 0.2],
  ]);
  const crackField = makeFbm(size, rand, [
    [4, 4, 0.6],
    [9, 9, 0.4],
  ]);
  // Integer wave numbers keep the strata periodic over `size` on both axes.
  const strataWaves = 5 + Math.floor(rand() * 3); // 5-7 horizontal bands
  const warpWaves = 2 + Math.floor(rand() * 2); // 2-3 undulations along x
  const warpAmp = 2 + rand() * 3; // vertical wobble of the strata, in px
  const phase = rand() * Math.PI * 2;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // Light horizontal strata, gently warped along x.
      const warp = Math.sin((2 * Math.PI * warpWaves * x) / size + phase) * warpAmp;
      const strata = Math.sin((2 * Math.PI * strataWaves * (y + warp)) / size);
      // Thin dark cracks: ridged noise around the 0.5 iso-line.
      const ridge = Math.abs(crackField(x, y) - 0.5);
      const crack = ridge < 0.012 ? 1 - ridge / 0.012 : 0;
      const t = tone(x, y) - 0.5;
      const grain = (rand() - 0.5) * 16;
      const v = strata * 7 + t * 26 + grain - crack * 30;
      data[i] = clamp255(base[0] + v - crack * 4);
      data[i + 1] = clamp255(base[1] + v - crack * 2);
      data[i + 2] = clamp255(base[2] + v + crack * 3);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---------------------------------------------------------------------------
// Sand: light sand (#d8c48f), very fine grain, light wavy ripples,
// a few dark mineral grains. Per-pixel with periodic ripples → seamless.
// ---------------------------------------------------------------------------
export function sandTexture(size = 256, seed = 44) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  const base = hexToRgb('#d8c48f');
  const tone = makeFbm(size, rand, [
    [4, 4, 0.6],
    [10, 10, 0.4],
  ]);
  // Integer wave numbers → ripples periodic over `size` on both axes.
  const rippleWaves = 3 + Math.floor(rand() * 3); // 3-5 ripple crests
  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // Wavy ripples: a sine in y warped by a sine in x, plus a faint
      // diagonal train crossed with it.
      const warp = Math.sin((2 * Math.PI * 2 * x) / size + phaseB) * 3;
      const r1 = Math.sin((2 * Math.PI * rippleWaves * (y + warp)) / size + phaseA);
      const r2 = Math.sin((2 * Math.PI * (2 * x + y)) / size + phaseB);
      const t = tone(x, y) - 0.5;
      const grain = (rand() - 0.5) * 12;
      // Sparse dark mineral grains.
      const dark = rand() < 0.015 ? 20 + rand() * 30 : 0;
      const v = r1 * 6 + r2 * 3 + t * 16 + grain - dark;
      data[i] = clamp255(base[0] + v);
      data[i + 1] = clamp255(base[1] + v * 0.95);
      data[i + 2] = clamp255(base[2] + v * 0.8);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---------------------------------------------------------------------------
// Riverbed: wet dark blue-green bottom (#3a4a4e) with rounded gray-green
// pebbles (#4a5a5e), each with a light wet reflection on top. Pebbles are
// drawn at the 9 tile offsets.
// ---------------------------------------------------------------------------
export function riverbedTexture(size = 256, seed = 55) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  // Pass 1 — per-pixel wet background: tileable mottling + fine grain.
  const base = hexToRgb('#3a4a4e');
  const mottle = makeFbm(size, rand, [
    [4, 4, 0.6],
    [9, 9, 0.4],
  ]);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const m = mottle(x, y) - 0.5;
      const grain = (rand() - 0.5) * 14;
      data[i] = clamp255(base[0] + m * 18 + grain);
      data[i + 1] = clamp255(base[1] + m * 20 + grain);
      data[i + 2] = clamp255(base[2] + m * 20 + grain);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Pass 2 — rounded pebbles: contact shadow, body, top specular highlight.
  const pebbleCount = Math.floor((size * size) / 450);
  for (let p = 0; p < pebbleCount; p++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 7;
    const squash = 0.55 + rand() * 0.35;
    const rot = (rand() - 0.5) * 0.6;
    const shift = Math.floor((rand() - 0.5) * 24);
    const pr = clamp255(0x4a + shift);
    const pg = clamp255(0x5a + shift);
    const pb = clamp255(0x5e + shift);
    forEachTileOffset(size, (ox, oy) => {
      // Contact shadow.
      ctx.fillStyle = 'rgba(18, 26, 28, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x + ox + 1, y + oy + r * squash * 0.3, r * 1.05, r * squash * 0.95, rot, 0, Math.PI * 2);
      ctx.fill();
      // Pebble body.
      ctx.fillStyle = `rgb(${pr}, ${pg}, ${pb})`;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, r, r * squash, rot, 0, Math.PI * 2);
      ctx.fill();
      // Wet reflection on the top.
      ctx.fillStyle = 'rgba(170, 192, 192, 0.30)';
      ctx.beginPath();
      ctx.ellipse(x + ox - r * 0.15, y + oy - r * squash * 0.45, r * 0.6, r * squash * 0.35, rot, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return canvas;
}

// ---------------------------------------------------------------------------
// Bark: brown (#5a4632) with dark VERTICAL grooves and fibres. Per-pixel
// anisotropic tileable noise (many cells in x, few in y) → vertical streaks
// that wrap seamlessly.
// ---------------------------------------------------------------------------
export function barkTexture(size = 128, seed = 66) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  const base = hexToRgb('#5a4632');
  // Anisotropic octaves, stretched vertically → grooves and ridges.
  const grooves = makeFbm(size, rand, [
    [20, 3, 0.6],
    [34, 5, 0.4],
  ]);
  // Very elongated field: its 0.5 iso-line forms long vertical cracks.
  const crackField = makeTileableNoise(size, 12, 2, rand);
  // Fine vertical fibres.
  const fibres = makeTileableNoise(size, 40, 6, rand);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const g = grooves(x, y);
      // Dark grooves where the field dips, slight lightening on the ridges.
      const groove = g < 0.45 ? (0.45 - g) * 80 : 0;
      const ridge = g > 0.62 ? (g - 0.62) * 40 : 0;
      // Thin dark vertical cracks on the 0.5 iso-line of the elongated field.
      const c = Math.abs(crackField(x, y) - 0.5);
      const crack = c < 0.02 ? 1 - c / 0.02 : 0;
      const fibre = (fibres(x, y) - 0.5) * 14;
      const grain = (rand() - 0.5) * 10;
      const v = -groove + ridge - crack * 26 + fibre + grain;
      data[i] = clamp255(base[0] + v);
      data[i + 1] = clamp255(base[1] + v * 0.92);
      data[i + 2] = clamp255(base[2] + v * 0.8);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---------------------------------------------------------------------------
// Foliage: dense canopy seen from above — dark green / olive tufts (#46603a,
// #3a5230, #55703f) painted as clusters of small blobs over a grained dark
// green base. Every blob is drawn at the 9 tile offsets.
// ---------------------------------------------------------------------------
export function foliageTexture(size = 128, seed = 77) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  // Pass 1 — per-pixel dark green base with fine grain.
  const base = hexToRgb('#3a5230');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grain = (rand() - 0.5) * 16;
      data[i] = clamp255(base[0] + grain);
      data[i + 1] = clamp255(base[1] + grain);
      data[i + 2] = clamp255(base[2] + grain * 0.8);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Pass 2 — tufts: clusters of small overlapping blobs in the palette.
  const palette = [
    [0x46, 0x60, 0x3a],
    [0x3a, 0x52, 0x30],
    [0x55, 0x70, 0x3f],
  ];
  const clusterCount = Math.floor((size * size) / 110);
  for (let c = 0; c < clusterCount; c++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const color = palette[Math.floor(rand() * palette.length)];
    const blobCount = 3 + Math.floor(rand() * 4);
    for (let b = 0; b < blobCount; b++) {
      const bx = cx + (rand() - 0.5) * 10;
      const by = cy + (rand() - 0.5) * 10;
      const r = 2 + rand() * 4;
      const shift = Math.floor((rand() - 0.5) * 18);
      const alpha = 0.75 + rand() * 0.25;
      const rr = clamp255(color[0] + shift);
      const gg = clamp255(color[1] + shift);
      const bb = clamp255(color[2] + shift);
      forEachTileOffset(size, (ox, oy) => {
        ctx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(bx + ox, by + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // Pass 3 — sparse light leaf glints for the tufted look.
  const glintCount = Math.floor(size * 1.5);
  for (let g = 0; g < glintCount; g++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.2;
    const alpha = 0.15 + rand() * 0.2;
    forEachTileOffset(size, (ox, oy) => {
      ctx.fillStyle = `rgba(126, 156, 92, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return canvas;
}

// ---------------------------------------------------------------------------
// Grass blade tuft v2 (transparency, lighter/lusher): fully transparent
// background, 5-9 slightly curved blades rooted at the bottom centre, 2-4 px
// wide, filled with a base (#4a6b32) → tip gradient. Tip hue varies per blade
// (separate RNG stream → geometry identical to v1): default #a8c86a,
// yellowish #b5c86a, bluish #7aa85a. Blades drawn at the 9 tile offsets.
// ---------------------------------------------------------------------------
export function grassBladeTexture(size = 128, seed = 88) {
  const rand = mulberry32(seed);
  // Separate stream for the per-blade hue variation: the geometry rand()
  // sequence is untouched, so blade shapes stay identical to v1 — only the
  // colors change. Deterministic for a given seed.
  const hueRand = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const { canvas, ctx } = makeCanvas(size, size);

  // Fully transparent background.
  ctx.clearRect(0, 0, size, size);

  const bladeCount = 5 + Math.floor(rand() * 5); // 5-9 blades
  for (let b = 0; b < bladeCount; b++) {
    // Blade rooted near the bottom centre, tip fanning out upwards.
    const baseX = size / 2 + (rand() - 0.5) * size * 0.35;
    const baseY = size - 1 - rand() * 3;
    const tipX = size / 2 + (rand() - 0.5) * size * 0.85;
    const tipY = size * (0.06 + rand() * 0.3);
    // Control point offset sideways → slight curve.
    const ctrlX = (baseX + tipX) / 2 + (rand() - 0.5) * size * 0.3;
    const ctrlY = (baseY + tipY) / 2 + size * (0.05 + rand() * 0.15);
    const width = 2 + rand() * 2; // 2-4 px wide
    // Per-blade tip hue: 50% default #a8c86a, 25% yellowish #b5c86a,
    // 25% bluish #7aa85a (drawn from the separate hue stream).
    const hue = hueRand();
    const tipColor = hue < 0.5 ? '#a8c86a' : hue < 0.75 ? '#b5c86a' : '#7aa85a';

    // Draw the blade at the 9 tile offsets (gradients are positioned in canvas
    // space, so one gradient per offset).
    forEachTileOffset(size, (ox, oy) => {
      const grad = ctx.createLinearGradient(baseX + ox, baseY + oy, tipX + ox, tipY + oy);
      grad.addColorStop(0, '#4a6b32'); // base
      grad.addColorStop(1, tipColor); // tip (per-blade hue variant)
      ctx.fillStyle = grad;

      // Tapered ribbon along the quadratic Bézier: sample both edges of the
      // curve and fill the polygon. Full width along most of the blade,
      // sharpened over the last 30% toward the tip.
      const STEPS = 10;
      const left = [];
      const right = [];
      for (let s = 0; s <= STEPS; s++) {
        const t = s / STEPS;
        const u = 1 - t;
        const px = u * u * baseX + 2 * u * t * ctrlX + t * t * tipX;
        const py = u * u * baseY + 2 * u * t * ctrlY + t * t * tipY;
        // Tangent → unit normal.
        const dx = 2 * u * (ctrlX - baseX) + 2 * t * (tipX - ctrlX);
        const dy = 2 * u * (ctrlY - baseY) + 2 * t * (tipY - ctrlY);
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const taper = t < 0.7 ? 1 : 1 - ((t - 0.7) / 0.3) * 0.9;
        const halfW = (width * taper) / 2;
        left.push([px + nx * halfW + ox, py + ny * halfW + oy]);
        right.push([px - nx * halfW + ox, py - ny * halfW + oy]);
      }
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (let s = 1; s < left.length; s++) ctx.lineTo(left[s][0], left[s][1]);
      for (let s = right.length - 1; s >= 0; s--) ctx.lineTo(right[s][0], right[s][1]);
      ctx.closePath();
      ctx.fill();
    });
  }

  return canvas;
}

// ---------------------------------------------------------------------------
// Water normal map: tileable tangent-space normal map for soft crossed waves.
// Classic RGB encoding — flat = (128, 128, 255); R/G stay within 128 ± 20,
// blue dominant. Two sine trains with integer wave numbers (periodic over
// `size` on both axes) → perfectly seamless.
// ---------------------------------------------------------------------------
export function waterNormalTexture(size = 256, seed = 99) {
  const rand = mulberry32(seed);
  const { canvas, ctx } = makeCanvas(size, size);

  // Two crossed swell trains: [dirX, dirY, amplitude, phase].
  // Integer directions make each train periodic with period `size`.
  const waves = [
    [2, 1, 1.0, rand() * Math.PI * 2],
    [-1, 3, 0.8, rand() * Math.PI * 2],
  ];
  // Worst-case |slope| per axis (triangle inequality): |dh/dx| never exceeds
  // slopeX. Dividing by the largest bound scaled by HEADROOM keeps
  // nx² + ny² < 1 everywhere → unit normals, R/G within 128 ± AMPLITUDE,
  // and B strictly dominant over R/G at every pixel (blue-dominant map).
  const HEADROOM = 0.7;
  let slopeX = 0;
  let slopeY = 0;
  for (const [dx, dy, amp] of waves) {
    slopeX += (amp * 2 * Math.PI * Math.abs(dx)) / size;
    slopeY += (amp * 2 * Math.PI * Math.abs(dy)) / size;
  }
  const invSlope = HEADROOM / Math.max(slopeX, slopeY);
  const AMPLITUDE = 20; // max deviation around 128 on R and G

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // Analytic gradient of h = Σ amp·sin(2π(dx·x + dy·y)/size + phase).
      let dhdx = 0;
      let dhdy = 0;
      for (const [dx, dy, amp, phase] of waves) {
        const arg = (2 * Math.PI * (dx * x + dy * y)) / size + phase;
        const c = (Math.cos(arg) * amp * 2 * Math.PI) / size;
        dhdx += c * dx;
        dhdy += c * dy;
      }
      // Surface normal ∝ (-dh/dx, -dh/dy, 1), slopes scaled to [-1, 1].
      let nx = -dhdx * invSlope;
      let ny = -dhdy * invSlope;
      // Safety net if the wave trains are ever edited: renormalise when the
      // combined slope exceeds 1 (never triggers with the default trains).
      const len = Math.hypot(nx, ny);
      if (len > 1) {
        nx /= len;
        ny /= len;
      }
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      data[i] = clamp255(128 + nx * AMPLITUDE);
      data[i + 1] = clamp255(128 + ny * AMPLITUDE);
      data[i + 2] = clamp255(128 + nz * 127);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
