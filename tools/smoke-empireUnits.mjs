// Smoke test headless — src/render/rigs/empireUnits.js (lot 2, Empire Céleste).
//
// Usage : node tools/smoke-empireUnits.mjs
//
// Construit CHAQUE unité de la table EmpireUnitBuilders avec un ctx mocké,
// puis vérifie pour chaque builder :
//   1. group racine avec des enfants, compte de meshes > 0 ;
//   2. AUCUN NaN/Infinity dans les transforms (position/rotation/scale) ni
//      dans matrixWorld — parcours récursif, avant ET après animation ;
//   3. clés parts présentes (contrats entities.js / intégrateur) ;
//   4. rig.animate(rec, e, dt, time, moving, attacking) appelé en marche+attaque
//      puis à l'arrêt, sans erreur, sans NaN résiduel.
//
//_ctx mocké (champs minimaux documentés) :
//   - mat(h, opts) : mock qui ignore opts et retourne un MeshLambertMaterial
//     neuf (le vrai mat() de meshFactory.js est un cache partagé — les builders
//     ne doivent jamais le muter, ce que ce mock ne peut pas vérifier) ;
//   - pal : palette empire copiée de meshFactory.js (PALETTES.empire) ;
//   - teamCol : THREE.Color(0x2e6b34) ;
//   - game : {} — AUCUN builder de empireUnits.js (ni buildHumanoid) ne lit
//     ctx.game ; champ conservé pour respecter la signature du contrat ;
//   - u : { id: 1, owner: 1, x: 0, z: 0, facing: 0 } — seul u.id est lu
//     (phase d'animation) par les rigs ;
//   - def : la vraie def lue depuis data/factions/empire.json.
// rec minimal = { group, swingTimer } : rec.group.position (x/z) et
// rec.swingTimer sont lus par TOUS les rigs existants (humanoid.js, knight.js,
// ironGuard.js) et garantis en jeu par entities.js (rec = record de mesh,
// swingTimer posé à 0.25 dans onSwing() puis décrémenté avant chaque appel).
// e = u mocké (seul e.id est lu).

import * as THREE from '../vendor/three.module.js';
import { EmpireUnitBuilders } from '../src/render/rigs/empireUnits.js';
import { readFileSync } from 'node:fs';

// ---------- ctx mocké ----------
const mat = (h, opts = {}) => new THREE.MeshLambertMaterial({ color: h }); // opts ignorés (documenté ci-dessus)
const pal = { wood: 0x7a3b2e, woodDark: 0x5a2a20, stone: 0x8a8078, roof: 0x2e2a28, cloth: 0xb03a2e, accent: 0xe6c35c, metal: 0xb08a3a }; // PALETTES.empire (meshFactory.js)
const teamCol = new THREE.Color(0x2e6b34);
const game = {}; // aucun builder ne lit ctx.game (documenté dans empireUnits.js)
const u = { id: 1, owner: 1, x: 0, z: 0, facing: 0 };

const faction = JSON.parse(readFileSync(new URL('../data/factions/empire.json', import.meta.url), 'utf8'));
const defOf = (id) => faction.units.find((d) => d.id === id);

// clés parts attendues par famille (contrat entities.js / intégrateur)
const HUMANOID_KEYS = ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head'];
const QUADRUPED_KEYS = ['legFL', 'legFR', 'legBL', 'legBR', 'weapon', 'armR', 'torso', 'head'];
const EXPECTED_KEYS = {
  peasant: HUMANOID_KEYS,
  levy_archer: HUMANOID_KEYS,
  horse_scout: QUADRUPED_KEYS, // cavalier : quadrupède (branche beast/knight)
  engineer: HUMANOID_KEYS,
  mandarin: HUMANOID_KEYS,
  chu_ko_nu: HUMANOID_KEYS,
  samurai: HUMANOID_KEYS,
  ninja: HUMANOID_KEYS,
  warrior_monk: HUMANOID_KEYS,
};

// ---------- helpers de vérification ----------
function countMeshes(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) n++; });
  return n;
}

function checkFinite(root, label, errors) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    for (const name of ['position', 'rotation', 'scale']) {
      const v = o[name];
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) {
        errors.push(`${label}: ${name} non fini sur un ${o.type}`);
      }
    }
    if (o.matrixWorld && !o.matrixWorld.elements.every(Number.isFinite)) {
      errors.push(`${label}: matrixWorld non finie sur un ${o.type}`);
    }
  });
}

// ---------- programme ----------
const errors = [];
const rows = [];

const tableIds = Object.keys(EmpireUnitBuilders);
const expectedIds = Object.keys(EXPECTED_KEYS);
for (const id of expectedIds) {
  if (!tableIds.includes(id)) errors.push(`table: defId '${id}' absent de EmpireUnitBuilders`);
}
for (const id of tableIds) {
  if (!expectedIds.includes(id)) errors.push(`table: defId '${id}' inattendu dans EmpireUnitBuilders`);
  if (!defOf(id)) errors.push(`table: defId '${id}' absent de data/factions/empire.json`);
}

for (const id of tableIds) {
  const label = id.padEnd(14);
  const def = defOf(id);
  if (!def) continue;
  const buildFn = EmpireUnitBuilders[id];
  let built;
  try {
    built = buildFn({ game, u, def, mat, pal, teamCol });
  } catch (err) {
    errors.push(`${label}: build a levé une exception: ${err.message}`);
    rows.push({ id, status: 'BUILD FAIL', meshes: 0, parts: '0/0', anim: '—' });
    continue;
  }

  // 1. group + meshes
  if (!built.group || !built.group.isGroup) errors.push(`${label}: group racine absent ou pas un Group`);
  const childCount = built.group ? built.group.children.length : 0;
  if (childCount === 0) errors.push(`${label}: group sans enfants`);
  const meshes = built.group ? countMeshes(built.group) : 0;
  if (meshes === 0) errors.push(`${label}: aucun mesh`);

  // 2. NaN avant animation
  const finErrors = [];
  if (built.group) checkFinite(built.group, label, finErrors);
  errors.push(...finErrors);

  // 3. clés parts
  const keys = EXPECTED_KEYS[id] || HUMANOID_KEYS;
  const parts = built.parts || {};
  let partsOk = 0;
  for (const k of keys) {
    if (parts[k] && parts[k].isObject3D) partsOk++;
    else errors.push(`${label}: parts.${k} absent ou pas un Object3D`);
  }

  // 4. animation : marche+attaque puis arrêt (rec minimal documenté en tête)
  let animCalls = 0;
  try {
    if (!built.rig || typeof built.rig.animate !== 'function') throw new Error('rig.animate absent');
    const rec = { group: built.group, swingTimer: 0 };
    const e = u;
    // marche + attaque (swingTimer > 0 → branche d'attaque des rigs)
    rec.swingTimer = 0.12;
    built.rig.animate(rec, e, 0.016, 1.0, true, true); animCalls++;
    // marche indexée distance : on déplace le group entre les appels
    rec.swingTimer = 0;
    for (let i = 0; i < 3; i++) {
      built.group.position.x += 0.05;
      built.group.position.z += 0.02;
      built.rig.animate(rec, e, 0.016, 1.05 + i * 0.016, true, false); animCalls++;
    }
    // arrêt / idle
    built.rig.animate(rec, e, 0.016, 1.2, false, false); animCalls++;
    built.rig.animate(rec, e, 0.016, 1.3, false, false); animCalls++;
    // attaque à l'arrêt
    rec.swingTimer = 0.20;
    built.rig.animate(rec, e, 0.016, 1.4, false, true); animCalls++;
    rec.swingTimer = 0;
    built.rig.animate(rec, e, 0.016, 1.5, false, false); animCalls++;
  } catch (err) {
    errors.push(`${label}: rig.animate a levé une exception: ${err.message}`);
  }

  // 2bis. NaN après animation
  const finErrors2 = [];
  if (built.group) checkFinite(built.group, label + ' (post-anim)', finErrors2);
  errors.push(...finErrors2);

  const ok = finErrors.length === 0 && finErrors2.length === 0 && partsOk === keys.length && meshes > 0 && childCount > 0;
  rows.push({
    id,
    status: ok ? 'OK' : 'FAIL',
    meshes,
    parts: `${partsOk}/${keys.length}`,
    anim: `${animCalls} appels`,
  });
}

// ---------- rapport ----------
console.log('=== SMOKE TEST empireUnits.js — EmpireUnitBuilders ===');
console.log(`table: ${tableIds.length} builders — ${tableIds.join(', ')}`);
console.log('');
for (const r of rows) {
  console.log(`${r.status === 'OK' ? 'OK  ' : 'FAIL'} ${r.id.padEnd(14)} meshes=${String(r.meshes).padStart(3)}  parts=${r.parts}  animate=${r.anim}`);
}
console.log('');
if (errors.length > 0) {
  console.log(`ECHEC — ${errors.length} erreur(s) :`);
  for (const e of errors) console.log('  - ' + e);
  process.exit(1);
}
console.log(`SUCCES — ${rows.length}/${tableIds.length} unités construites, animées, sans NaN.`);
console.log('ctx mocké : mat=MeshLambertMaterial (opts ignorés), pal=palette empire de meshFactory.js,');
console.log('teamCol=0x2e6b34, game={} (illu par les builders), u={id:1,owner:1,x:0,z:0,facing:0},');
console.log('def=vraie def de data/factions/empire.json, rec={group,swingTimer} (champs lus par les rigs).');
