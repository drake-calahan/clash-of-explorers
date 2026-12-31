// Smoke test headless — phase 4 lot 3 : src/render/rigs/buildings-kingdom.js
// (table KingdomBuildingBuilders, 12 bâtiments courants du Royaume des Marches).
//
// Rôle : vérifier SANS navigateur que chaque builder de la table :
//   1. construit un { group, parts, rig } valide (group avec enfants, meshes > 0) ;
//   2. expose parts (objet) et un rig.animate appelable sans erreur
//      (rec = { group: built.group }, e = b — contrat entities.js branche building) ;
//   3. ne produit AUCUN NaN dans positions/rotations/échelles/quaternions ni dans
//      matrixWorld (parcours récursif après updateMatrixWorld), à la construction
//      PUIS après plusieurs appels d'animation ;
//   4. tient dans son emprise : Box3 PRECISE du group (setFromObject(group, true)
//      — bornes calculées sur les sommets réels ; le mode par défaut gonfle les
//      géométries tournées, ex. une pyramide à 45° y mesure √2 fois sa largeur
//      réelle) dans ~w × d (dépassement > 20 % = échec, débord léger > w ou > d
//      = avertissement), hauteur raisonnable signalée, rien sous le sol ;
//   5. pose les hooks génériques attendus (userData.ember pour blast_furnace et
//      royal_mint, userData.coin pour royal_mint) ;
//   6. pour un builder taggé 'wall' (aucun dans ce lot), exigerait
//      damageParts/wallBody — vérifié si présent, sinon N/A documenté.
//
// ctx mocké (contrat des builders, identique à la spec du lot) :
//   mat     = (h, opts) => new THREE.MeshLambertMaterial({ color: h, ... })
//             (pas de cache : les builders ne doivent pas dépendre de l'identité
//             des matériaux ; h peut être un hex number ou un THREE.Color)
//   pal     = palette kingdom copiée de meshFactory.js (PALETTES.kingdom)
//   teamCol = new THREE.Color(0x2e6b34)
//   game    = {} — aucun builder du lot ne lit ctx.game
//   def     = la vraie def lue depuis data/factions/kingdom.json
//   b       = { id: 1, owner: 1, factionId: 'kingdom', x: 0, z: 0, built: 1,
//               packed: false, hp: def.hp, maxHp: def.hp,
//               wM: def.footprint.w * 2, hM: def.footprint.h * 2 }
//   w = Math.min(b.wM, 10), d = Math.min(b.hM, 10)
//
// Usage : node tools/smoke-buildings-kingdom.mjs   (exit code 1 si un builder échoue)

import * as THREE from '../vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { KingdomBuildingBuilders } from '../src/render/rigs/buildings-kingdom.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// ---------- données réelles de la faction ----------
const faction = JSON.parse(readFileSync(join(root, 'data', 'factions', 'kingdom.json'), 'utf8'));
const defs = Object.fromEntries(faction.buildings.map((d) => [d.id, d]));

// palette kingdom copiée de src/render/meshFactory.js (PALETTES.kingdom)
const PAL_KINGDOM = {
  wood: 0x6a5a3a, woodDark: 0x4a3f28, stone: 0x9a9aa0, roof: 0x4a3a3a,
  cloth: 0x2e6b34, accent: 0xd8d8d8, metal: 0xc0c0c8,
};

const EXPECTED = ['farm', 'manor', 'lumber_camp', 'blast_furnace', 'royal_mint',
  'barracks', 'archery_range', 'stable', 'siege_workshop', 'chapel',
  'mercenary_market', 'stone_tower'];

// hooks génériques d'entities.js attendus sur le group racine
const EXPECTED_UD = {
  blast_furnace: ['ember'],
  royal_mint: ['ember', 'coin'],
};

function makeCtx(def) {
  const mat = (h, opts) => new THREE.MeshLambertMaterial({
    color: h instanceof THREE.Color ? h : h,
    transparent: !!(opts && opts.transparent),
    opacity: (opts && opts.opacity) ?? 1,
  });
  const b = {
    id: 1, owner: 1, factionId: 'kingdom', x: 0, z: 0, built: 1, packed: false,
    hp: def.hp, maxHp: def.hp,
    wM: def.footprint.w * 2, hM: def.footprint.h * 2,
  };
  return {
    game: {},
    b,
    def,
    mat,
    pal: PAL_KINGDOM,
    teamCol: new THREE.Color(0x2e6b34),
    w: Math.min(b.wM, 10),
    d: Math.min(b.hM, 10),
  };
}

// ---------- vérifications ----------
function countMeshes(g) {
  let n = 0;
  g.traverse((o) => { if (o.isMesh) n++; });
  return n;
}

// parcours récursif : aucun NaN dans position/rotation/scale/quaternion ni matrixWorld
function findNaN(g) {
  const bad = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    for (const prop of ['position', 'rotation', 'scale', 'quaternion']) {
      const v = o[prop];
      if (v && [v.x, v.y, v.z, v.w].some((x) => x !== undefined && Number.isNaN(x))) {
        bad.push(`${o.type}.${prop}`);
      }
    }
    if (o.matrixWorld && o.matrixWorld.elements.some((x) => Number.isNaN(x))) {
      bad.push(`${o.type}.matrixWorld`);
    }
  });
  return bad;
}

// ---------- couverture de la table ----------
let failures = 0;
const tableKeys = Object.keys(KingdomBuildingBuilders);
const missing = EXPECTED.filter((k) => !(k in KingdomBuildingBuilders));
const extra = tableKeys.filter((k) => !EXPECTED.includes(k));
if (missing.length || extra.length) {
  console.log(`FAIL couverture table — manquantes: [${missing}] en trop: [${extra}]`);
  failures++;
} else {
  console.log(`Table KingdomBuildingBuilders : ${tableKeys.length} builders, couverture exacte des ${EXPECTED.length} defId attendus.`);
}
console.log('');

const report = [];
for (const defId of EXPECTED) {
  const build = KingdomBuildingBuilders[defId];
  if (!build) continue; // déjà compté dans la couverture
  const def = defs[defId];
  if (!def) {
    console.log(`FAIL ${defId} — def absente de data/factions/kingdom.json`);
    failures++;
    continue;
  }
  const ctx = makeCtx(def);
  const { b, w, d } = ctx;
  const problems = [];
  const warnings = [];
  let built = null;
  try {
    built = build(ctx);
  } catch (err) {
    console.log(`FAIL ${defId} — build a levé : ${err.message}`);
    failures++;
    continue;
  }

  if (!built.group || !built.group.isGroup) problems.push('group manquant/non-Group');
  else if (built.group.children.length === 0) problems.push('group sans enfants');
  const meshes = built.group ? countMeshes(built.group) : 0;
  if (meshes === 0) problems.push('aucun mesh');
  if (meshes < 40 || meshes > 150) warnings.push(`hors budget 40-150 meshes (${meshes})`);

  if (!built.parts || typeof built.parts !== 'object') problems.push('parts manquant');
  if (!built.rig || typeof built.rig.animate !== 'function') problems.push('rig.animate manquant');

  // hooks génériques attendus sur le group racine
  for (const hook of EXPECTED_UD[defId] || []) {
    if (!built.group.userData[hook]) problems.push(`userData.${hook} manquant sur le group racine`);
  }

  // contrat wall (aucun builder wall dans ce lot — stone_wall reste au générique)
  const isWall = (def.tags || []).includes('wall');
  if (isWall) {
    if (!Array.isArray(built.group.userData.damageParts)) problems.push('wall: damageParts manquant');
    if (!built.group.userData.wallBody) problems.push('wall: wallBody manquant');
  }

  const nanBuild = built.group ? findNaN(built.group) : ['pas de group'];
  if (nanBuild.length) problems.push(`NaN à la construction : ${nanBuild.slice(0, 3).join(',')}`);

  // ---------- animation : appels du contrat entities.js (rec.group, e, dt, time) ----------
  let animErr = null;
  if (built.rig && typeof built.rig.animate === 'function' && built.group) {
    const rec = { group: built.group };
    try {
      for (const t of [0, 0.016, 1.0, 2.5, 10.0]) {
        built.rig.animate(rec, b, 0.016, t);
      }
      // variantes d'état lues par le rig (built / packed) — ne doit jamais lever
      built.rig.animate(rec, { ...b, built: 0.4 }, 0.016, 3.0);
      built.rig.animate(rec, { ...b, packed: true }, 0.016, 3.5);
    } catch (err) {
      animErr = err;
    }
  }
  if (animErr) problems.push(`rig.animate a levé : ${animErr.message}`);

  const nanAnim = built.group ? findNaN(built.group) : [];
  if (nanAnim.length) problems.push(`NaN après animation : ${nanAnim.slice(0, 3).join(',')}`);

  // ---------- dimensions : Box3 précise dans ~w × d, hauteur raisonnable, rien sous le sol ----------
  let size = null;
  if (built.group) {
    built.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.group, true); // bornes sur sommets réels
    size = box.getSize(new THREE.Vector3());
    const overX = size.x > w * 1.2;
    const overZ = size.z > d * 1.2;
    if (overX || overZ) {
      problems.push(`emprise ${size.x.toFixed(2)}×${size.z.toFixed(2)} m > ${w}×${d} m (+20 %)`);
    } else if (size.x > w || size.z > d) {
      warnings.push(`débord léger ${size.x.toFixed(2)}×${size.z.toFixed(2)} m vs ${w}×${d} m`);
    }
    if (size.y > 12) warnings.push(`hauteur ${size.y.toFixed(2)} m (> 12 m)`);
    if (box.min.y < -0.05) problems.push(`géométrie sous le sol (min.y = ${box.min.y.toFixed(3)})`);
  }

  const ok = problems.length === 0;
  if (!ok) failures++;
  const dims = size
    ? `${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} m (max ${w}×${d})`
    : 'n/a';
  console.log(
    `${ok ? 'OK  ' : 'FAIL'} ${defId.padEnd(18)} meshes=${String(meshes).padStart(4)}`
    + ` NaN=${nanBuild.length + nanAnim.length}`
    + ` animate=${animErr ? 'ERREUR' : 'ok'}`
    + ` box=${dims}`
    + (isWall ? ' wall=oui' : '')
    + (ok ? (warnings.length ? `  [${warnings.join(' ; ')}]` : '') : `\n      → ${problems.join('\n      → ')}`),
  );
  report.push({ defId, meshes, ok, dims });
}

console.log('');
console.log('Note : aucun builder taggé \'wall\' dans ce lot — stone_wall (R39) reste au générique de meshFactory (contrat damageParts/wallBody non applicable).');
console.log('');
if (failures === 0) {
  console.log(`SMOKE TEST OK — ${EXPECTED.length}/${EXPECTED.length} builders valides (construction + parts + NaN + animate + emprise + hooks).`);
} else {
  console.log(`SMOKE TEST EN ÉCHEC — ${failures} problème(s).`);
}
process.exit(failures === 0 ? 0 : 1);
