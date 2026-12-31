// Smoke test headless — lot 2 vikings (src/render/rigs/vikingUnits.js).
// Usage : node tools/smoke-vikingUnits.mjs
//
// Construit CHAQUE unité de la table VikingUnitBuilders avec un ctx mocké
// (contrat du mandat) puis vérifie pour chaque builder :
//   1. group racine avec des enfants ;
//   2. compte de meshes (parcours récursif) ;
//   3. AUCUN NaN dans les positions/rotations/échelles (parcours récursif),
//      avant ET après les appels d'animation ;
//   4. clés parts requises présentes et étant des THREE.Group pivots ;
//   5. rig.animate(rec, e, 0.016, 1.0, true, true) puis (..., false, false)
//      sans erreur — plus une batterie de frames (marche indexée distance,
//      fenêtre d'attaque complète, retour idle) pour exercer tous les rigs,
//      y compris le cycle de tir complet du pierrier (1,6 s).
//
// ctx mocké (mandat) :
//   mat     = (h) => new THREE.MeshLambertMaterial({ color: h }) — ignore les
//             opts (roughness/metalness/emissive) : sans objet pour un test
//             géométrique et d'animation headless. Les builders ne mutent
//             jamais un matériau, donc l'absence de cache partagé est sans
//             conséquence ici.
//   pal     = palette vikings copiée de meshFactory.js (PALETTES.vikings).
//   teamCol = new THREE.Color(0x2e6b34).
//   game    = {} — Documenté : AUCUN builder de vikingUnits.js ne lit ctx.game
//             (vérifié à la construction : seul ctx.mat/pal/teamCol sont lus).
//   u       = { id: 1, owner: 1, x: 0, z: 0, facing: 0 } (seul e.id est lu).
//   def     = la vraie def lue depuis data/factions/vikings.json.
//   rec     = { group: built.group, swingTimer: 0 } —(rec ne contient QUE ce
//             que entities.js fournit à rig.animate : le group racine et
//             swingTimer ; tout l'état _vk* est créé par le rig lui-même.
//             rec.group est indispensable : la marche est indexée sur la
//             distance parcourue lue dans rec.group.position, comme dans
//             entities.js qui passe son propre rec.group.)

import * as THREE from '../vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VikingUnitBuilders } from '../src/render/rigs/vikingUnits.js';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..');

// ---------- ctx mocké ----------
const mat = (h) => new THREE.MeshLambertMaterial({ color: h instanceof THREE.Color ? h : h });
const pal = { wood: 0x6b4f2e, woodDark: 0x4a3620, stone: 0x7a7a80, roof: 0x3a2f28, cloth: 0x3a6ea5, accent: 0xc9a227, metal: 0x9aa0a8 };
const teamCol = new THREE.Color(0x2e6b34);
const game = {}; // aucun builder ne lit ctx.game (documenté en tête de fichier)
const u = { id: 1, owner: 1, x: 0, z: 0, facing: 0 };

// ---------- vraies defs depuis data/factions/vikings.json ----------
const faction = JSON.parse(readFileSync(join(repoRoot, 'data', 'factions', 'vikings.json'), 'utf8'));
const defs = Object.fromEntries(faction.units.map((d) => [d.id, d]));

// ---------- clés parts requises par type d'unité ----------
const HUMANOID_KEYS = ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head'];
const REQUIRED = {
  war_hounds: ['legFL', 'legFR', 'legBL', 'legBR', 'head', 'tail', 'torso'],
  pierrier: ['arm', 'sling', 'wheelFL', 'wheelFR', 'wheelBL', 'wheelBR', 'frame', 'winch', 'banner'],
};
const requiredFor = (id) => REQUIRED[id] || HUMANOID_KEYS;

// ---------- liste attendue (mandat lot 2) ----------
const EXPECTED = ['thrall', 'bondir', 'axe_thrower', 'archer', 'seaxman', 'ranger',
  'war_hounds', 'hirdman', 'pierrier', 'volva', 'huskarl', 'berserkr', 'valkyrie', 'jarl'];

// ---------- helpers de vérification ----------
let failures = 0;
function fail(msg) {
  failures++;
  console.log('  ECHEC: ' + msg);
}
function scanNaN(root, label) {
  let bad = 0;
  root.traverse((o) => {
    const pts = [o.position, o.rotation, o.scale];
    for (const p of pts) {
      if (!p) continue;
      for (const axis of ['x', 'y', 'z']) {
        const v = p[axis];
        if (typeof v === 'number' && !Number.isFinite(v)) {
          bad++;
          if (bad <= 3) console.log('  NaN détecté (' + label + ') sur ' + (o.name || o.type) + ' .' + axis);
        }
      }
    }
  });
  return bad;
}
function countMeshes(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) n++; });
  return n;
}

// ---------- contrôle de la table ----------
console.log('=== Smoke test vikingUnits.js — table VikingUnitBuilders ===');
const tableKeys = Object.keys(VikingUnitBuilders);
const missing = EXPECTED.filter((k) => !tableKeys.includes(k));
const extra = tableKeys.filter((k) => !EXPECTED.includes(k));
if (missing.length) fail('clés manquantes dans la table: ' + missing.join(', '));
if (extra.length) fail('clés inattendues dans la table: ' + extra.join(', '));
for (const id of EXPECTED) {
  if (!defs[id]) fail('def "' + id + '" absente de data/factions/vikings.json');
}
console.log('Table: ' + tableKeys.length + ' builders — attendus: ' + EXPECTED.length +
  (missing.length || extra.length ? ' (ÉCART)' : ' (correspondance exacte)'));

// ---------- construction + animation de chaque unité ----------
const results = [];
for (const id of EXPECTED) {
  const buildFn = VikingUnitBuilders[id];
  if (typeof buildFn !== 'function') { fail(id + ': builder absent'); continue; }
  const def = defs[id];
  if (!def) continue;
  console.log('\n--- ' + id + ' ("' + def.name + '") ---');
  const ctx = { game, u, def, mat, pal, teamCol };
  let built;
  try {
    built = buildFn(ctx);
  } catch (err) {
    fail(id + ': exception à la construction: ' + err.message);
    continue;
  }
  // 1. group avec enfants
  if (!built.group || !built.group.isGroup) { fail(id + ': group racine absent ou pas un Group'); continue; }
  if (built.group.children.length === 0) fail(id + ': group sans enfants');
  // 2. meshes
  const meshes = countMeshes(built.group);
  if (meshes === 0) fail(id + ': aucun mesh');
  // 3. NaN avant animation
  const nanBefore = scanNaN(built.group, id + '/build');
  if (nanBefore) fail(id + ': ' + nanBefore + ' NaN avant animation');
  // 4. clés parts
  const parts = built.parts || {};
  for (const key of requiredFor(id)) {
    if (!parts[key]) fail(id + ': parts.' + key + ' manquante');
    else if (!parts[key].isGroup) fail(id + ': parts.' + key + ' n\'est pas un Group pivot');
  }
  if (!built.rig || typeof built.rig.animate !== 'function') {
    fail(id + ': rig.animate absent');
    results.push({ id, meshes, children: built.group.children.length, ok: false });
    continue;
  }
  // 5. animation — rec ne contient que ce que entities.js fournit
  const rec = { group: built.group, swingTimer: 0 };
  const e = u;
  try {
    // frames de marche : le group avance → phase indexée sur la distance
    for (let i = 0; i < 5; i++) {
      rec.group.position.x += 0.03;
      built.rig.animate(rec, e, 0.016, 1.0 + i * 0.016, true, false);
    }
    // appels exacts du mandat : attacking puis idle
    rec.swingTimer = 0.25;
    built.rig.animate(rec, e, 0.016, 1.0, true, true);
    rec.swingTimer = 0.20;
    built.rig.animate(rec, e, 0.016, 1.016, true, true);
    rec.swingTimer = 0.10;
    built.rig.animate(rec, e, 0.016, 1.032, true, true);
    built.rig.animate(rec, e, 0.016, 1.0, false, false);
    // batterie longue : fenêtre d'attaque répétée (couvre le cycle de tir
    // complet du pierrier, 1,6 s = 100 frames) puis retour idle
    for (let i = 0; i < 120; i++) {
      if (i % 15 === 0) rec.swingTimer = 0.25; else if (rec.swingTimer > 0) rec.swingTimer -= 0.016;
      rec.group.position.x += 0.02;
      built.rig.animate(rec, e, 0.016, 1.1 + i * 0.016, true, rec.swingTimer > 0);
    }
    rec.swingTimer = 0;
    for (let i = 0; i < 60; i++) {
      built.rig.animate(rec, e, 0.016, 3.0 + i * 0.016, false, false);
    }
  } catch (err) {
    fail(id + ': exception dans rig.animate: ' + err.message);
    results.push({ id, meshes, children: built.group.children.length, ok: false });
    continue;
  }
  // 3 bis. NaN après animation
  const nanAfter = scanNaN(built.group, id + '/animate');
  if (nanAfter) fail(id + ': ' + nanAfter + ' NaN après animation');
  const ok = nanBefore === 0 && nanAfter === 0 && meshes > 0 && built.group.children.length > 0;
  results.push({ id, meshes, children: built.group.children.length, ok });
  console.log('  group children=' + built.group.children.length +
    ' meshes=' + meshes +
    ' parts=[' + requiredFor(id).join(',') + '] OK' +
    ' animate( marche + attack + idle ) OK' +
    ' NaN=0');
}

// ---------- rapport ----------
console.log('\n=== Rapport ===');
console.log('defId'.padEnd(14) + 'meshes'.padStart(8) + 'children'.padStart(10) + '  statut');
for (const r of results) {
  console.log(r.id.padEnd(14) + String(r.meshes).padStart(8) + String(r.children).padStart(10) + '  ' + (r.ok ? 'OK' : 'ECHEC'));
}
const totalMeshes = results.reduce((s, r) => s + r.meshes, 0);
console.log('\nTotal: ' + results.length + '/' + EXPECTED.length + ' unités construites, ' +
  totalMeshes + ' meshes au total, ' + failures + ' échec(s).');
if (failures > 0) {
  console.log('SMOKE TEST FAILED');
  process.exit(1);
} else {
  console.log('SMOKE TEST PASSED (14/14)');
}
