// Smoke test headless — lot 3 vikings (src/render/rigs/buildings-vikings.js).
// Usage : node tools/smoke-buildings-vikings.mjs
//
// Construit CHAQUE bâtiment de la table VikingBuildingBuilders avec un ctx
// mocké (contrat du mandat) puis vérifie pour chaque builder :
//   1. group racine THREE.Group avec des enfants ;
//   2. compte de meshes (parcours récursif) ;
//   3. AUCUN NaN dans position/rotation/scale/quaternion + matrixWorld
//      (après updateMatrixWorld), AVANT et APRÈS les appels d'animation ;
//   4. parts présent (objet) ;
//   5. rig.animate(rec, e, dt, time) appelable sans erreur si présent —
//      batterie de frames, y compris e.packed = true (état replié de
//      l'ancre mobile) et e.built = 0.4 (construction en cours) ;
//   6. dimensions : Box3 du group tenant dans ~w × d (alerte si dépassement
//      > 20 % en emprise au sol) et hauteur raisonnable (< 12 m) ;
//   7. palissade : contrat de destruction — userData.damageParts taggés
//      damageTier 1/2/3 (les 3 tiers présents), userData.wallBody avec
//      mesh.userData.wallBody === true, userData.wallDebris cachés avec
//      debrisTier 2/3.
//
// ctx mocké (mandat) :
//   mat     = (h, opts) => new THREE.MeshLambertMaterial({ color: h,
//               transparent: !!(opts&&opts.transparent),
//               opacity: (opts&&opts.opacity) ?? 1 })
//             — pas de cache partagé ici : sans objet pour un test
//             géométrique/d'animation headless (les builders ne mutent
//             jamais un matériau ; le wallBody de la palissade est un
//             .clone(), testé comme tel à la construction).
//   pal     = palette vikings copiée de meshFactory.js (PALETTES.vikings).
//   teamCol = new THREE.Color(0x2e6b34).
//   game    = {} — aucun builder ne lit ctx.game.
//   def     = la vraie def lue depuis data/factions/vikings.json.
//   b       = { id: 1, owner: 1, factionId: 'vikings', x: 0, z: 0, built: 1,
//               packed: false, hp: def.hp, maxHp: def.hp,
//               wM: def.footprint.w * 2, hM: def.footprint.h * 2 }
//   w/d     = Math.min(b.wM, 10) / Math.min(b.hM, 10) (calcul intégrateur).
//   rec     = { group: built.group } — seul ce que entities.js fournit.

import * as THREE from '../vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VikingBuildingBuilders } from '../src/render/rigs/buildings-vikings.js';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..');

// ---------- ctx mocké ----------
const mat = (h, opts) => new THREE.MeshLambertMaterial({
  color: h instanceof THREE.Color ? h : h,
  transparent: !!(opts && opts.transparent),
  opacity: (opts && opts.opacity) ?? 1,
});
const pal = { wood: 0x6b4f2e, woodDark: 0x4a3620, stone: 0x7a7a80, roof: 0x3a2f28, cloth: 0x3a6ea5, accent: 0xc9a227, metal: 0x9aa0a8 };
const teamCol = new THREE.Color(0x2e6b34);
const game = {};

// ---------- vraies defs depuis data/factions/vikings.json ----------
const faction = JSON.parse(readFileSync(join(repoRoot, 'data', 'factions', 'vikings.json'), 'utf8'));
const defs = Object.fromEntries(faction.buildings.map((d) => [d.id, d]));

// ---------- liste attendue (mandat lot 3) ----------
const EXPECTED = ['great_nef', 'longhouse', 'fishing_hut', 'hunting_lodge', 'lumber_camp',
  'bloomery', 'fur_trade_post', 'warrior_hall', 'watchtower', 'shrine', 'ambush_cache',
  'jarl_hall', 'palisade'];

// ---------- helpers de vérification ----------
let failures = 0;
function fail(msg) {
  failures++;
  console.log('  ECHEC: ' + msg);
}
function scanNaN(root, label) {
  let bad = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    for (const v of [o.position, o.rotation, o.scale, o.quaternion]) {
      if (!v) continue;
      for (const axis of ['x', 'y', 'z', 'w']) {
        const val = v[axis];
        if (typeof val === 'number' && !Number.isFinite(val)) {
          bad++;
          if (bad <= 3) console.log('  NaN détecté (' + label + ') sur ' + (o.name || o.type) + ' .' + axis);
        }
      }
    }
    if (o.matrixWorld) {
      for (const el of o.matrixWorld.elements) {
        if (typeof el === 'number' && !Number.isFinite(el)) {
          bad++;
          if (bad <= 3) console.log('  NaN détecté (' + label + ') dans matrixWorld de ' + (o.name || o.type));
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
function boxSize(root) {
  root.updateMatrixWorld(true);
  // precise = true : mesure sommet par sommet. La Box3 conservatrice (défaut)
  // gonfle l'AABB des objets tournés (ex. cônes de toit rotatés de 45°) et
  // surestimerait l'emprise réelle.
  const box = new THREE.Box3().setFromObject(root, true);
  return box.getSize(new THREE.Vector3());
}

// ---------- contrôle de la table ----------
console.log('=== Smoke test buildings-vikings.js — table VikingBuildingBuilders ===');
const tableKeys = Object.keys(VikingBuildingBuilders);
const missing = EXPECTED.filter((k) => !tableKeys.includes(k));
const extra = tableKeys.filter((k) => !EXPECTED.includes(k));
if (missing.length) fail('clés manquantes dans la table: ' + missing.join(', '));
if (extra.length) fail('clés inattendues dans la table: ' + extra.join(', '));
const jsonIds = faction.buildings.map((d) => d.id);
const notInJson = EXPECTED.filter((k) => !jsonIds.includes(k));
const notCovered = jsonIds.filter((k) => !EXPECTED.includes(k));
if (notInJson.length) fail('defId du mandat absents de vikings.json: ' + notInJson.join(', '));
if (notCovered.length) fail('bâtiments de vikings.json non couverts par le mandat: ' + notCovered.join(', '));
console.log('Table: ' + tableKeys.length + ' builders — vikings.json: ' + jsonIds.length +
  ' bâtiments' + (missing.length || extra.length || notCovered.length ? ' (ÉCART)' : ' (correspondance exacte)'));

// ---------- construction + animation de chaque bâtiment ----------
const results = [];
for (const id of EXPECTED) {
  const buildFn = VikingBuildingBuilders[id];
  if (typeof buildFn !== 'function') { fail(id + ': builder absent'); continue; }
  const def = defs[id];
  if (!def) { fail(id + ': def absente de vikings.json'); continue; }
  console.log('\n--- ' + id + ' ("' + def.name + '") ---');
  const b = {
    id: 1, owner: 1, factionId: 'vikings', x: 0, z: 0, built: 1, packed: false,
    hp: def.hp, maxHp: def.hp,
    wM: def.footprint.w * 2, hM: def.footprint.h * 2,
  };
  const w = Math.min(b.wM, 10), d = Math.min(b.hM, 10);
  const ctx = { game, b, def, mat, pal, teamCol, w, d };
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
  // 4. parts présent
  if (!built.parts || typeof built.parts !== 'object') fail(id + ': parts absent');
  // 5. rig.animate si présent
  const rec = { group: built.group };
  const e = b;
  if (built.rig && typeof built.rig.animate === 'function') {
    try {
      for (const t of [0, 0.5, 1.0, 2.0, 5.0, 11.3]) built.rig.animate(rec, e, 0.016, t);
      // état packed (ancre mobile repliée) puis construction en cours
      e.packed = true;
      for (const t of [1.0, 2.0, 4.0]) built.rig.animate(rec, e, 0.016, t);
      e.packed = false;
      e.built = 0.4;
      for (const t of [1.0, 3.0]) built.rig.animate(rec, e, 0.016, t);
      e.built = 1;
      for (let i = 0; i < 60; i++) built.rig.animate(rec, e, 0.016, 6.0 + i * 0.016);
    } catch (err) {
      fail(id + ': exception dans rig.animate: ' + err.message);
    }
  } else {
    console.log('  (pas de rig — bâtiment statique)');
  }
  // 3 bis. NaN après animation
  const nanAfter = scanNaN(built.group, id + '/animate');
  if (nanAfter) fail(id + ': ' + nanAfter + ' NaN après animation');
  // 6. dimensions
  const size = boxSize(built.group);
  const overX = size.x > w * 1.2, overZ = size.z > d * 1.2;
  if (overX) fail(id + ': emprise X ' + size.x.toFixed(2) + ' m > ' + (w * 1.2).toFixed(2) + ' m (w=' + w + ', +20 %)');
  if (overZ) fail(id + ': emprise Z ' + size.z.toFixed(2) + ' m > ' + (d * 1.2).toFixed(2) + ' m (d=' + d + ', +20 %)');
  if (size.y > 12) fail(id + ': hauteur ' + size.y.toFixed(2) + ' m jugée excessive (> 12 m)');
  // 7. contrat de destruction (palissade)
  if (id === 'palisade') {
    const ud = built.group.userData;
    if (!Array.isArray(ud.damageParts) || ud.damageParts.length === 0) {
      fail('palisade: userData.damageParts absent ou vide');
    } else {
      const tiers = new Set();
      for (const p of ud.damageParts) {
        const t = p.userData && p.userData.damageTier;
        if (![1, 2, 3].includes(t)) fail('palisade: damagePart sans damageTier 1/2/3 (' + (p.type || '?') + ')');
        else tiers.add(t);
      }
      for (const t of [1, 2, 3]) if (!tiers.has(t)) fail('palisade: damageTier ' + t + ' absent');
      console.log('  damageParts: ' + ud.damageParts.length + ' meshes — tiers présents: [' +
        [...tiers].sort().join(', ') + ']');
    }
    if (!ud.wallBody) fail('palisade: userData.wallBody absent');
    else if (ud.wallBody.userData.wallBody !== true) fail('palisade: wallBody.userData.wallBody !== true');
    else console.log('  wallBody: OK (mesh taggé wallBody, matériau cloné dédié)');
    if (!Array.isArray(ud.wallDebris) || ud.wallDebris.length === 0) {
      fail('palisade: userData.wallDebris absent ou vide');
    } else {
      for (const dbr of ud.wallDebris) {
        if (dbr.visible !== false) fail('palisade: débris visible au repos');
        if (![2, 3].includes(dbr.userData && dbr.userData.debrisTier)) {
          fail('palisade: debrisTier invalide (attendu 2/3)');
        }
      }
      console.log('  wallDebris: ' + ud.wallDebris.length + ' débris cachés taggés debrisTier 2/3');
    }
  }
  const ok = nanBefore === 0 && nanAfter === 0 && meshes > 0 &&
    built.group.children.length > 0 && !overX && !overZ && size.y <= 12;
  results.push({ id, meshes, children: built.group.children.length, size, w, d, ok });
  console.log('  group children=' + built.group.children.length +
    ' meshes=' + meshes +
    ' parts=' + (built.parts ? 'OK' : 'ABSENT') +
    (built.rig ? ' rig.animate OK' : '') +
    ' NaN=0' +
    ' box=' + size.x.toFixed(2) + '×' + size.y.toFixed(2) + '×' + size.z.toFixed(2) +
    ' m (limites ' + w + '×' + d + ')');
}

// ---------- rapport ----------
console.log('\n=== Rapport ===');
console.log('defId'.padEnd(15) + 'meshes'.padStart(7) + 'children'.padStart(9) +
  '  box (x×y×z m)'.padStart(24) + '  limites'.padStart(12) + '  statut');
for (const r of results) {
  console.log(r.id.padEnd(15) + String(r.meshes).padStart(7) + String(r.children).padStart(9) +
    ('  ' + r.size.x.toFixed(2) + '×' + r.size.y.toFixed(2) + '×' + r.size.z.toFixed(2)).padStart(24) +
    ('  ' + r.w + '×' + r.d).padStart(12) + '  ' + (r.ok ? 'OK' : 'ECHEC'));
}
const totalMeshes = results.reduce((s, r) => s + r.meshes, 0);
console.log('\nTotal: ' + results.length + '/' + EXPECTED.length + ' bâtiments construits, ' +
  totalMeshes + ' meshes au total, ' + failures + ' échec(s).');
if (failures > 0) {
  console.log('SMOKE TEST FAILED');
  process.exit(1);
} else {
  console.log('SMOKE TEST PASSED (' + results.length + '/' + EXPECTED.length + ')');
}
