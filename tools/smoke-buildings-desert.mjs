// Smoke test headless — src/render/rigs/buildings-desert.js (lot 3, faction desert).
// Usage : node tools/smoke-buildings-desert.mjs
//
// Mock ctx (contrat des builders de bâtiments, calqué sur le brief de lot et sur
// tools/smoke-desertUnits.mjs) :
//   mat = (h, opts) => new THREE.MeshLambertMaterial({ color: h, transparent, opacity })
//       — les opts roughness/metalness/emissive/side/flat sont ignorées par le mock ;
//   pal = palette desert copiée de meshFactory.js (PALETTES.desert) ;
//   teamCol = new THREE.Color(0x2e6b34) ;
//   game = {} — aucun builder ne lit ctx.game (sinon le test planterait) ;
//   def = vraie def lue depuis data/factions/desert.json ;
//   b = { id: 1, owner: 1, factionId: 'desert', x: 0, z: 0, built: 1, packed: false,
//         hp: def.hp, maxHp: def.hp, wM: def.footprint.w * 2, hM: def.footprint.h * 2 } ;
//   w = Math.min(b.wM, 10), d = Math.min(b.hM, 10).
//
// Vérifications par builder :
//   - group racine THREE.Group avec enfants, compte de meshes > 0 ;
//   - AUCUN NaN dans positions/rotations/échelles/quaternions + elements de
//     matrixWorld après updateMatrixWorld (avant ET après les appels d'animation) ;
//   - parts présent (objet) ; rig.animate présent et appelable sans erreur avec
//     rec = { group: built.group }, e = b, sur plusieurs frames (time/dt variés) ;
//   - mother_caravan : animate aussi exercé en packed=true (30 frames pour laisser
//     converger le repli des étendards) puis built=0.5, sans NaN ;
//   - l'entité de sim e n'est PAS mutée par animate (JSON avant/après identique) ;
//   - dimensions : Box3 du group (avant et après anim) tenant dans w × d à +20 %
//     près en emprise au sol (échec au-delà), hauteur raisonnable (0,3 m … 12 m) ;
//   - dune_palisade (tag wall) : userData.damageParts non vide, chaque entrée taggée
//     damageTier ∈ {1,2,3} ; userData.wallBody = mesh avec mesh.userData.wallBody
//     === true ; userData.wallDebris (si présent) : tous visible = false au build,
//     debrisTier ∈ {2,3} ;
//   - hooks génériques : root.userData.crystal / .ember / .coin, quand présents,
//     sont des Object3D (à recopier par l'intégrateur sur le group de meshFactory) ;
//   - la table couvre exactement les 13 defId buildings de desert.json.

import * as THREE from '../vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { DesertBuildingBuilders } from '../src/render/rigs/buildings-desert.js';

const PAL_DESERT = {
  wood: 0x8a6a3a, woodDark: 0x6a4f28, stone: 0xc2a878,
  roof: 0x7b3fa0, cloth: 0xc98a2b, accent: 0x7b3fa0, metal: 0xd8b04a,
};

const defsRaw = JSON.parse(
  readFileSync(new URL('../data/factions/desert.json', import.meta.url), 'utf8'));
const defs = Object.fromEntries(defsRaw.buildings.map((d) => [d.id, d]));

const mat = (h, opts) => new THREE.MeshLambertMaterial({
  color: h instanceof THREE.Color ? h : h,
  transparent: !!(opts && opts.transparent),
  opacity: (opts && opts.opacity) ?? 1,
});
const teamCol = new THREE.Color(0x2e6b34);
const game = {};

function countMeshes(root) {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) n++; });
  return n;
}

function findNaN(root) {
  const bad = [];
  root.traverse((o) => {
    const check = (v, label) => {
      if (typeof v === 'number' && Number.isNaN(v)) bad.push(`${o.type}.${label}`);
    };
    check(o.position.x, 'position.x'); check(o.position.y, 'position.y'); check(o.position.z, 'position.z');
    check(o.rotation.x, 'rotation.x'); check(o.rotation.y, 'rotation.y'); check(o.rotation.z, 'rotation.z');
    check(o.scale.x, 'scale.x'); check(o.scale.y, 'scale.y'); check(o.scale.z, 'scale.z');
    check(o.quaternion.x, 'quaternion.x'); check(o.quaternion.y, 'quaternion.y');
    check(o.quaternion.z, 'quaternion.z'); check(o.quaternion.w, 'quaternion.w');
    for (let i = 0; i < 16; i++) check(o.matrixWorld.elements[i], `matrixWorld[${i}]`);
  });
  return bad;
}

function boxSize(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  return { size, min: box.min.clone(), max: box.max.clone() };
}

let failures = 0;
const rows = [];
const tableIds = Object.keys(DesertBuildingBuilders);
const jsonIds = defsRaw.buildings.map((d) => d.id);
const missingInTable = jsonIds.filter((id) => !tableIds.includes(id));
const extraInTable = tableIds.filter((id) => !jsonIds.includes(id));

for (const defId of tableIds) {
  const def = defs[defId];
  const errors = [];
  let meshes = 0;
  let dims = '';
  try {
    if (!def) errors.push('def absente de data/factions/desert.json');
    const b = {
      id: 1, owner: 1, factionId: 'desert', x: 0, z: 0, built: 1, packed: false,
      hp: def.hp, maxHp: def.hp,
      wM: def.footprint.w * 2, hM: def.footprint.h * 2,
    };
    const w = Math.min(b.wM, 10), d = Math.min(b.hM, 10);
    const ctx = { game, b, def, mat, pal: PAL_DESERT, teamCol, w, d };
    const built = DesertBuildingBuilders[defId](ctx);
    if (!built || !built.group) {
      errors.push('pas de group racine');
    } else {
      if (!built.group.isGroup) errors.push('racine n’est pas un THREE.Group');
      if (built.group.children.length === 0) errors.push('group sans enfants');
      meshes = countMeshes(built.group);
      if (meshes === 0) errors.push('0 mesh');
      // parts présent
      if (!built.parts || typeof built.parts !== 'object') errors.push('parts manquant');
      // NaN au build (avec matrixWorld)
      built.group.updateMatrixWorld(true);
      const nan1 = findNaN(built.group);
      if (nan1.length) errors.push('NaN au build: ' + [...new Set(nan1)].slice(0, 5).join(', '));
      // dimensions au build
      const s1 = boxSize(built.group);
      dims = `${s1.size.x.toFixed(2)}×${s1.size.z.toFixed(2)}×h${s1.size.y.toFixed(2)} (max ${w}×${d})`;
      if (s1.size.x > w * 1.2) errors.push(`emprise X ${s1.size.x.toFixed(2)} > ${w}*1.2`);
      if (s1.size.z > d * 1.2) errors.push(`emprise Z ${s1.size.z.toFixed(2)} > ${d}*1.2`);
      if (!(s1.size.y > 0.3 && s1.size.y < 12)) errors.push(`hauteur ${s1.size.y.toFixed(2)} hors [0,3 ; 12]`);
      // hooks génériques userData (à recopier par l'intégrateur)
      for (const hook of ['crystal', 'ember', 'coin']) {
        const h = built.group.userData[hook];
        if (h !== undefined && !(h && h.isObject3D)) errors.push(`userData.${hook} n’est pas un Object3D`);
      }
      // contrat MUR
      if ((def.tags || []).includes('wall')) {
        const dp = built.group.userData.damageParts;
        if (!Array.isArray(dp) || dp.length === 0) {
          errors.push('wall: userData.damageParts manquant ou vide');
        } else {
          for (const p of dp) {
            const t = p.userData && p.userData.damageTier;
            if (![1, 2, 3].includes(t)) errors.push('wall: damagePart sans damageTier ∈ {1,2,3}');
          }
        }
        const wb = built.group.userData.wallBody;
        if (!wb || !wb.isMesh) errors.push('wall: userData.wallBody manquant ou pas un mesh');
        else if (wb.userData.wallBody !== true) errors.push('wall: mesh wallBody sans userData.wallBody === true');
        const wd = built.group.userData.wallDebris;
        if (wd !== undefined) {
          if (!Array.isArray(wd)) errors.push('wall: wallDebris n’est pas un tableau');
          else for (const dbg of wd) {
            if (dbg.visible !== false) errors.push('wall: débris visible au build (doit être caché)');
            if (![2, 3].includes(dbg.userData && dbg.userData.debrisTier)) {
              errors.push('wall: débris sans debrisTier ∈ {2,3}');
            }
          }
        }
      }
      // rig.animate : plusieurs frames, time/dt variés
      if (!built.rig || typeof built.rig.animate !== 'function') {
        errors.push('rig.animate manquant');
      } else {
        const rec = { group: built.group };
        const eBefore = JSON.stringify(b);
        const times = [0, 0.016, 1.5, 10.3, 100.7];
        for (let i = 0; i < times.length; i++) {
          built.rig.animate(rec, b, 0.016, times[i]);
        }
        // mother_caravan : état packed (repli des étendards) puis construction
        if (defId === 'mother_caravan') {
          b.packed = true;
          for (let i = 0; i < 30; i++) built.rig.animate(rec, b, 0.016, 2 + i * 0.016);
          b.packed = false;
          b.built = 0.5;
          for (let i = 0; i < 5; i++) built.rig.animate(rec, b, 0.016, 3 + i * 0.016);
          b.built = 1;
        }
        const eAfter = JSON.stringify(b);
        if (eBefore !== eAfter) errors.push('animate a MUTÉ l’entité de sim (e)');
        built.group.updateMatrixWorld(true);
        const nan2 = findNaN(built.group);
        if (nan2.length) errors.push('NaN après anim: ' + [...new Set(nan2)].slice(0, 5).join(', '));
        // dimensions après anim (fumées déployées, étendards repliés…)
        const s2 = boxSize(built.group);
        if (s2.size.x > w * 1.2) errors.push(`emprise X après anim ${s2.size.x.toFixed(2)} > ${w}*1.2`);
        if (s2.size.z > d * 1.2) errors.push(`emprise Z après anim ${s2.size.z.toFixed(2)} > ${d}*1.2`);
        if (!(s2.size.y > 0.3 && s2.size.y < 12)) errors.push(`hauteur après anim ${s2.size.y.toFixed(2)} hors bornes`);
      }
    }
  } catch (err) {
    errors.push('exception: ' + (err && err.message));
  }
  if (errors.length) failures++;
  rows.push({ defId, meshes, errors, dims });
}

// ---------- rapport ----------
console.log('=== SMOKE TEST buildings-desert.js — DesertBuildingBuilders ===');
console.log(`bâtiments dans la table : ${tableIds.length} / defs buildings du JSON : ${jsonIds.length}`);
if (missingInTable.length) console.log('MANQUANTS dans la table : ' + missingInTable.join(', '));
if (extraInTable.length) console.log('EN TROP dans la table : ' + extraInTable.join(', '));
for (const r of rows) {
  const status = r.errors.length ? 'ÉCHEC' : 'OK';
  const detail = r.errors.length ? ' — ' + r.errors.join(' | ') : '';
  console.log(`- ${r.defId.padEnd(15)} meshes=${String(r.meshes).padStart(3)}  ${r.dims}  : ${status}${detail}`);
}
const totalMeshes = rows.reduce((s, r) => s + r.meshes, 0);
console.log(`total meshes : ${totalMeshes}`);
const pass = failures === 0 && missingInTable.length === 0 && extraInTable.length === 0;
console.log(pass ? 'RÉSULTAT : TOUS LES BUILDERS PASSENT' : `RÉSULTAT : ${failures} builder(s) en échec`);
process.exit(pass ? 0 : 1);
