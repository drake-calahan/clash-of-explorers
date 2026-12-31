// Smoke test headless — src/render/rigs/buildings-empire.js (phase 4 lot 3, Empire Céleste).
//
// Usage : node tools/smoke-buildings-empire.mjs
//
// Construit CHAQUE bâtiment de la table EmpireBuildingBuilders avec un ctx mocké,
// puis vérifie pour chaque builder :
//   1. group racine avec des enfants, compte de meshes > 0 (budget visé 40-150,
//      au-delà = WARNING reporté, pas un échec) ;
//   2. AUCUN NaN/Infinity dans les transforms (position/rotation/scale/quaternion)
//      ni dans matrixWorld — parcours récursif après updateMatrixWorld, avant ET
//      après animation ;
//   3. parts présent (objet) ; rig.animate(rec, e, dt, time) appelable sans erreur
//      si présent (rec = { group: built.group }, e = b mocké), à plusieurs temps
//      et avec un e.id différent (phase d'animation), sans NaN résiduel ;
//   4. dimensions : Box3 PRÉCIS du group (setFromObject(group, true), mesuré avant
//      animation) — emprise au sol dans ~w × d (signal si dépassement > 20 %),
//      hauteur reportée (signal si > 10 m), rien sous le sol (box.min.y >= -0.05) ;
//   5. hooks génériques entities.js attendus sur le group racine (userData.ember /
//      userData.coin selon le bâtiment) ;
//   6. contrat mur (tags 'wall') : userData.damageParts taggés damageTier +
//      userData.wallBody — aucune de la liste n'est un mur, le contrôle est là
//      pour documenter le contrat (skip sinon).
//
// ctx mocké (champs minimaux documentés) :
//   - mat(h, opts) : mock qui retourne un MeshLambertMaterial neuf (le vrai mat()
//     de meshFactory.js est un cache partagé — les builders ne doivent jamais le
//     muter, ce que ce mock ne peut pas vérifier) ; transparent/opacity repris
//     d'opts, le reste (roughness/metalness/emissive/side/flat) ignoré ;
//   - pal : palette empire copiée de meshFactory.js (PALETTES.empire) ;
//   - teamCol : THREE.Color(0x2e6b34) ;
//   - game : {} — aucun builder de buildings-empire.js ne lit ctx.game ;
//   - def : la vraie def lue depuis data/factions/empire.json ;
//   - b : { id: 1, owner: 1, factionId: 'empire', x: 0, z: 0, built: 1, packed: false,
//     hp: def.hp, maxHp: def.hp, wM: def.footprint.w * 2, hM: def.footprint.h * 2 } ;
//   - w = Math.min(b.wM, 10), d = Math.min(b.hM, 10) (calcul de l'intégrateur).

import * as THREE from '../vendor/three.module.js';
import { EmpireBuildingBuilders } from '../src/render/rigs/buildings-empire.js';
import { readFileSync } from 'node:fs';

// ---------- ctx mocké ----------
const mat = (h, opts = {}) => new THREE.MeshLambertMaterial({
  color: h instanceof THREE.Color ? h : h,
  transparent: !!(opts && opts.transparent),
  opacity: (opts && opts.opacity) ?? 1,
});
const pal = { wood: 0x7a3b2e, woodDark: 0x5a2a20, stone: 0x8a8078, roof: 0x2e2a28, cloth: 0xb03a2e, accent: 0xe6c35c, metal: 0xb08a3a }; // PALETTES.empire (meshFactory.js)
const teamCol = new THREE.Color(0x2e6b34);
const game = {}; // aucun builder ne lit ctx.game

const faction = JSON.parse(readFileSync(new URL('../data/factions/empire.json', import.meta.url), 'utf8'));
const defOf = (id) => faction.buildings.find((d) => d.id === id);

// defId attendus (liste du lot 3) + hooks userData génériques attendus
const EXPECTED = ['pagoda', 'rice_paddy', 'conscript_barracks', 'archery_range',
  'engineering_academy', 'imperial_foundry', 'imperial_mint', 'supply_post',
  'warehouse', 'siege_workshop', 'dojo_temple', 'watchtower'];
const EXPECTED_HOOKS = { imperial_foundry: 'ember', imperial_mint: 'coin', dojo_temple: 'ember', watchtower: 'ember' };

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
    const q = o.quaternion;
    if (q && (!Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(q.z) || !Number.isFinite(q.w))) {
      errors.push(`${label}: quaternion non finie sur un ${o.type}`);
    }
    if (o.matrixWorld && !o.matrixWorld.elements.every(Number.isFinite)) {
      errors.push(`${label}: matrixWorld non finie sur un ${o.type}`);
    }
  });
}

// ---------- programme ----------
const errors = [];
const warnings = [];
const rows = [];

const tableIds = Object.keys(EmpireBuildingBuilders);
for (const id of EXPECTED) {
  if (!tableIds.includes(id)) errors.push(`table: defId '${id}' absent de EmpireBuildingBuilders`);
}
for (const id of tableIds) {
  if (!EXPECTED.includes(id)) errors.push(`table: defId '${id}' inattendu dans EmpireBuildingBuilders`);
  if (!defOf(id)) errors.push(`table: defId '${id}' absent de data/factions/empire.json (buildings)`);
}

for (const id of tableIds) {
  const label = id.padEnd(20);
  const def = defOf(id);
  if (!def) continue;
  const buildFn = EmpireBuildingBuilders[id];

  // b mocké + w/d calculés comme l'intégrateur (meshFactory.createBuildingMesh)
  const b = {
    id: 1, owner: 1, factionId: 'empire', x: 0, z: 0, built: 1, packed: false,
    hp: def.hp, maxHp: def.hp,
    wM: def.footprint.w * 2, hM: def.footprint.h * 2,
  };
  const w = Math.min(b.wM, 10), d = Math.min(b.hM, 10);

  let built;
  try {
    built = buildFn({ game, b, def, mat, pal, teamCol, w, d });
  } catch (err) {
    errors.push(`${label}: build a levé une exception: ${err.message}`);
    rows.push({ id, status: 'BUILD FAIL', meshes: 0, size: '—', anim: '—', hooks: '—' });
    continue;
  }

  // 1. group + meshes
  if (!built.group || !built.group.isGroup) errors.push(`${label}: group racine absent ou pas un Group`);
  const childCount = built.group ? built.group.children.length : 0;
  if (childCount === 0) errors.push(`${label}: group sans enfants`);
  const meshes = built.group ? countMeshes(built.group) : 0;
  if (meshes === 0) errors.push(`${label}: aucun mesh`);
  let budget = 'ok';
  if (meshes > 150) { budget = 'WARN'; warnings.push(`${label}: ${meshes} meshes (> 150, budget visé 40-150)`); }
  if (meshes < 40) { budget = 'WARN'; warnings.push(`${label}: ${meshes} meshes (< 40, détail insuffisant)`); }

  // 2. NaN avant animation
  const finErrors = [];
  if (built.group) checkFinite(built.group, label, finErrors);
  errors.push(...finErrors);

  // 2ter. dimensions : Box3 PRÉCIS (sommets réels, pas les AABB de géométries
  // tournées) mesuré AVANT animation — emprise au sol vs w × d (signal si
  // dépassement > 20 %), hauteur reportée (signal si > 10 m), rien sous le sol
  let sizeStr = '—';
  if (built.group) {
    built.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.group, true);
    const size = box.getSize(new THREE.Vector3());
    sizeStr = `${size.x.toFixed(2)}×${size.z.toFixed(2)}×h${size.y.toFixed(2)}`;
    if (size.x > w * 1.2) errors.push(`${label}: emprise X ${size.x.toFixed(2)} m > ${(w * 1.2).toFixed(2)} m (w=${w} +20%)`);
    if (size.z > d * 1.2) errors.push(`${label}: emprise Z ${size.z.toFixed(2)} m > ${(d * 1.2).toFixed(2)} m (d=${d} +20%)`);
    if (size.y > 10) warnings.push(`${label}: hauteur ${size.y.toFixed(2)} m (> 10 m, à vérifier)`);
    if (box.min.y < -0.05) errors.push(`${label}: géométrie sous le sol (min.y=${box.min.y.toFixed(3)})`);
  }

  // 3. parts présent
  if (!built.parts || typeof built.parts !== 'object') errors.push(`${label}: parts absent ou pas un objet`);

  // 4. animation : plusieurs temps + e.id différent (rec minimal documenté en tête)
  let animCalls = 0;
  try {
    if (!built.rig || typeof built.rig.animate !== 'function') throw new Error('rig.animate absent');
    const rec = { group: built.group };
    for (const t of [0, 0.5, 1.0, 2.3, 5.0]) {
      built.rig.animate(rec, b, 0.016, t); animCalls++;
    }
    built.rig.animate(rec, { ...b, id: 7 }, 0.016, 3.3); animCalls++;
    built.rig.animate(rec, { ...b, id: 7, built: 0.4, packed: true }, 0.016, 4.1); animCalls++;
  } catch (err) {
    errors.push(`${label}: rig.animate a levé une exception: ${err.message}`);
  }

  // 2bis. NaN après animation
  const finErrors2 = [];
  if (built.group) checkFinite(built.group, label + ' (post-anim)', finErrors2);
  errors.push(...finErrors2);

  // 6. hooks génériques attendus sur le group racine
  let hooksStr = '—';
  const hook = EXPECTED_HOOKS[id];
  if (hook) {
    const ud = built.group ? built.group.userData : {};
    if (ud[hook] && ud[hook].isObject3D) hooksStr = hook;
    else errors.push(`${label}: userData.${hook} absent ou pas un Object3D (hook générique entities.js)`);
  }

  // 7. contrat mur (aucun defId de la liste n'est taggé 'wall' — contrôle documenté)
  if ((def.tags || []).includes('wall')) {
    const ud = built.group ? built.group.userData : {};
    if (!Array.isArray(ud.damageParts) || ud.damageParts.length === 0
      || !ud.damageParts.every((p) => p.userData && p.userData.damageTier >= 1)) {
      errors.push(`${label}: mur sans userData.damageParts taggés damageTier`);
    }
    if (!ud.wallBody || !ud.wallBody.isMesh || ud.wallBody.userData.wallBody !== true) {
      errors.push(`${label}: mur sans userData.wallBody (mesh taggé wallBody)`);
    }
  }

  const ok = finErrors.length === 0 && finErrors2.length === 0 && meshes > 0 && childCount > 0
    && built.parts && typeof built.parts === 'object';
  rows.push({ id, status: ok ? 'OK' : 'FAIL', meshes, budget, size: sizeStr, anim: `${animCalls} appels`, hooks: hooksStr });
}

// ---------- rapport ----------
console.log('=== SMOKE TEST buildings-empire.js — EmpireBuildingBuilders ===');
console.log(`table: ${tableIds.length} builders — ${tableIds.join(', ')}`);
console.log('');
for (const r of rows) {
  console.log(`${r.status === 'OK' ? 'OK  ' : 'FAIL'} ${r.id.padEnd(20)} meshes=${String(r.meshes).padStart(3)} ${r.budget === 'WARN' ? 'WARN' : '    '} box=${r.size}  animate=${r.anim}  hooks=${r.hooks}`);
}
console.log('');
if (warnings.length > 0) {
  console.log(`AVERTISSEMENTS — ${warnings.length} :`);
  for (const w of warnings) console.log('  - ' + w);
  console.log('');
}
if (errors.length > 0) {
  console.log(`ECHEC — ${errors.length} erreur(s) :`);
  for (const e of errors) console.log('  - ' + e);
  process.exit(1);
}
console.log(`SUCCES — ${rows.length}/${tableIds.length} bâtiments construits, animés, sans NaN, dans leur emprise.`);
console.log('ctx mocké : mat=MeshLambertMaterial (transparent/opacity repris, reste ignoré),');
console.log('pal=palette empire de meshFactory.js, teamCol=0x2e6b34, game={} (illu par les builders),');
console.log('def=vraie def de data/factions/empire.json, b={id:1,owner:1,factionId:empire,built:1,...},');
console.log('w=min(wM,10), d=min(hM,10) (calcul intégrateur), rec={group: built.group}, e=b.');
