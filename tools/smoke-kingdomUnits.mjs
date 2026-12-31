// Smoke test headless — phase 4 lot 2 : src/render/rigs/kingdomUnits.js
// (table KingdomUnitBuilders, 9 unités du Royaume des Marches).
//
// Rôle : vérifier SANS navigateur que chaque builder de la table :
//   1. construit un { group, parts, rig } valide (group avec enfants, meshes > 0) ;
//   2. expose les clés de parts lues par entities.js (humanoïdes : legL/legR,
//      armL/armR, weapon, torso, head — tous des Groups pivots ; cavaliers :
//      legFL/legFR/legBL/legBR, weapon, armR, torso, head) ;
//   3. ne produit AUCUN NaN dans les positions/rotations/échelles (parcours
//      récursif + matrixWorld), à la construction PUIS après animation ;
//   4. supporte rig.animate(rec, e, dt, time, moving, attacking) sans erreur,
//      y compris les deux appels du contrat (moving+attacking puis idle) et une
//      rafale de marche indexée sur la distance avec fenêtre d'attaque.
//
// ctx mocké (contrat des rigs) :
//   mat     = (h, opts) => new THREE.MeshLambertMaterial({ color: h, ...side })
//             (pas de cache ici : les builders ne doivent pas dépendre de
//             l'identité des matériaux ; h peut être un hex number ou un
//             THREE.Color — MeshLambertMaterial accepte les deux)
//   pal     = palette kingdom copiée de meshFactory.js (PALETTES.kingdom)
//   teamCol = new THREE.Color(0x2e6b34)
//   game    = {} — DOCUMENTATION : aucun builder du lot ne lit ctx.game
//             (même convention que knight.js) ; mock vide suffisant.
//   u       = { id: 1, owner: 1, x: 0, z: 0, facing: 0 } — seul e.id est lu
//             (déphasage de phase d'anim) ; rec.group porte la position.
//   def     = la vraie def lue depuis data/factions/kingdom.json
//
// Usage : node tools/smoke-kingdomUnits.mjs   (exit code 1 si un builder échoue)

import * as THREE from '../vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { KingdomUnitBuilders } from '../src/render/rigs/kingdomUnits.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// ---------- données réelles de la faction ----------
const faction = JSON.parse(readFileSync(join(root, 'data', 'factions', 'kingdom.json'), 'utf8'));
const defs = Object.fromEntries(faction.units.map((d) => [d.id, d]));

// palette kingdom copiée de src/render/meshFactory.js (PALETTES.kingdom)
const PAL_KINGDOM = {
  wood: 0x6a5a3a, woodDark: 0x4a3f28, stone: 0x9a9aa0, roof: 0x4a3a3a,
  cloth: 0x2e6b34, accent: 0xd8d8d8, metal: 0xc0c0c8,
};

function makeCtx(def) {
  const mat = (h, opts = {}) => new THREE.MeshLambertMaterial({
    color: h, // hex number ou THREE.Color — les deux acceptés
    ...(opts.side !== undefined ? { side: opts.side } : {}),
  });
  return {
    game: {}, // aucun builder du lot ne lit ctx.game (comme knight.js)
    u: { id: 1, owner: 1, x: 0, z: 0, facing: 0 },
    def,
    mat,
    pal: PAL_KINGDOM,
    teamCol: new THREE.Color(0x2e6b34),
  };
}

// ---------- vérifications ----------
const FOOT_KEYS = ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head'];
const CAVALRY_KEYS = ['legFL', 'legFR', 'legBL', 'legBR', 'weapon', 'armR', 'torso', 'head'];
const CAVALRY = new Set(['light_cavalry', 'marshal']);
const EXPECTED = ['serf', 'levy', 'man_at_arms', 'crossbowman', 'light_cavalry',
  'chaplain', 'military_engineer', 'mercenary', 'marshal'];

function countMeshes(g) {
  let n = 0;
  g.traverse((o) => { if (o.isMesh) n++; });
  return n;
}

// parcours récursif : aucun NaN dans position/rotation/scale ni dans matrixWorld
function findNaN(g) {
  const bad = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    for (const prop of ['position', 'rotation', 'scale']) {
      const v = o[prop];
      if ([v.x, v.y, v.z].some((x) => Number.isNaN(x))) bad.push(`${o.type}.${prop}`);
    }
    if (o.matrixWorld && o.matrixWorld.elements.some((x) => Number.isNaN(x))) {
      bad.push(`${o.type}.matrixWorld`);
    }
  });
  return bad;
}

// ---------- couverture de la table ----------
let failures = 0;
const tableKeys = Object.keys(KingdomUnitBuilders);
const missing = EXPECTED.filter((k) => !(k in KingdomUnitBuilders));
const extra = tableKeys.filter((k) => !EXPECTED.includes(k));
if (missing.length || extra.length) {
  console.log(`FAIL couverture table — manquantes: [${missing}] en trop: [${extra}]`);
  failures++;
} else {
  console.log(`Table KingdomUnitBuilders : ${tableKeys.length} builders, couverture exacte des 9 defId attendus.`);
}

console.log('');
for (const defId of EXPECTED) {
  const build = KingdomUnitBuilders[defId];
  if (!build) continue; // déjà compté dans la couverture
  const def = defs[defId];
  if (!def) {
    console.log(`FAIL ${defId} — def absente de data/factions/kingdom.json`);
    failures++;
    continue;
  }
  const ctx = makeCtx(def);
  const problems = [];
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
  if (meshes < 10) problems.push(`trop peu de meshes (${meshes})`);

  const keys = CAVALRY.has(defId) ? CAVALRY_KEYS : FOOT_KEYS;
  const missingKeys = keys.filter((k) => !built.parts || !built.parts[k] || !built.parts[k].isGroup);
  if (missingKeys.length) problems.push(`parts manquantes/non-Group : ${missingKeys.join(',')}`);

  if (!built.rig || typeof built.rig.animate !== 'function') problems.push('rig.animate manquant');

  const nanBuild = built.group ? findNaN(built.group) : ['pas de group'];
  if (nanBuild.length) problems.push(`NaN à la construction : ${nanBuild.slice(0, 3).join(',')}`);

  // ---------- animation : appels du contrat + rafale marche/attaque/idle ----------
  let animErr = null;
  if (built.rig && typeof built.rig.animate === 'function' && built.group) {
    const rec = { group: built.group, swingTimer: 0.25 };
    const e = ctx.u;
    try {
      // les deux appels exigés par le contrat de livraison
      built.rig.animate(rec, e, 0.016, 1.0, true, true);
      built.rig.animate(rec, e, 0.016, 1.05, false, false);
      // rafale supplémentaire : marche indexée sur la distance + fenêtre d'attaque
      // (mimeo entities.js : swingTimer décrémenté AVANT l'appel, attacking = swingTimer > 0)
      rec.swingTimer = 0.25;
      for (let i = 0; i < 8; i++) {
        built.group.position.x += 0.06; // distance parcourue
        if (rec.swingTimer > 0) rec.swingTimer -= 0.016;
        built.rig.animate(rec, e, 0.016, 1.1 + i * 0.016, true, rec.swingTimer > 0);
      }
      for (let i = 0; i < 4; i++) {
        built.rig.animate(rec, e, 0.016, 1.3 + i * 0.016, false, false);
      }
      // seconde fenêtre d'attaque à l'arrêt (teste les transitions d'état, ex. rechargement)
      rec.swingTimer = 0.25;
      for (let i = 0; i < 6; i++) {
        if (rec.swingTimer > 0) rec.swingTimer -= 0.016;
        built.rig.animate(rec, e, 0.016, 1.5 + i * 0.016, false, rec.swingTimer > 0);
      }
    } catch (err) {
      animErr = err;
    }
  }
  if (animErr) problems.push(`rig.animate a levé : ${animErr.message}`);

  const nanAnim = built.group ? findNaN(built.group) : [];
  if (nanAnim.length) problems.push(`NaN après animation : ${nanAnim.slice(0, 3).join(',')}`);

  const ok = problems.length === 0;
  if (!ok) failures++;
  console.log(
    `${ok ? 'OK  ' : 'FAIL'} ${defId.padEnd(20)} meshes=${String(meshes).padStart(4)}`
    + ` parts=${keys.length - missingKeys.length}/${keys.length}`
    + ` NaN=${nanBuild.length + nanAnim.length}`
    + ` animate=${animErr ? 'ERREUR' : 'ok'}`
    + (ok ? '' : `\n      → ${problems.join('\n      → ')}`),
  );
}

console.log('');
if (failures === 0) {
  console.log(`SMOKE TEST OK — ${EXPECTED.length}/${EXPECTED.length} builders valides (construction + parts + NaN + animate).`);
} else {
  console.log(`SMOKE TEST EN ÉCHEC — ${failures} problème(s).`);
}
process.exit(failures === 0 ? 0 : 1);
