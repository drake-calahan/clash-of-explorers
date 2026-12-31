// Smoke test headless — src/render/rigs/desertUnits.js (lot 2, faction desert).
// Usage : node tools/smoke-desertUnits.mjs
//
// Mock ctx (contrat des rigs, identique aux autres smoke tests de rigs) :
//   mat = (h) => new THREE.MeshLambertMaterial({ color: h }) — les opts
//       (roughness/metalness/emissive/transparent…) sont ignorés par le mock ;
//   pal = palette desert copiée de meshFactory.js (PALETTES.desert) ;
//   teamCol = new THREE.Color(0x2e6b34) ;
//   game = {} — AUCUN builder de desertUnits.js ne lit ctx.game (vérifié à la
//       lecture du source : seuls ctx.mat / ctx.pal / ctx.teamCol sont lus) ;
//   u = { id: 1, owner: 1, x: 0, z: 0, facing: 0 } ;
//   def = vraie def lue depuis data/factions/desert.json.
//
// ÉCART documenté vs consigne « rec = {} » : rig.animate lit rec.group.position
// (humanoid.js et knight.js le font aussi — rec est le render record d'entities.js,
// pas l'entité de sim). Le mock reproduit donc le record minimal réel :
//   rec = { group: built.group, swingTimer: 0.25 }.
// swingTimer > 0 est nécessaire pour exercer la branche d'attaque de chaque rig
// (condition attaquante = attacking && rec.swingTimer > 0, comme dans entities.js).
//
// Vérifications par builder :
//   - group racine THREE.Group avec enfants, compte de meshes > 0 ;
//   - AUCUN NaN dans positions/rotations/échelles/quaternions (parcours récursif,
//     avant ET après les appels d'animation) ;
//   - clés parts attendues présentes et Object3D (liste par unité ci-dessous) ;
//   - rig.animate appelé en marche+attaque (3 frames avec déplacement simulé,
//     swingTimer = 0.25) puis idle (2 frames, swingTimer = 0) sans erreur ;
//   - djinn : root.position.y MUST rester à 0 (précision intégrateur — le hover
//     des unités 'flying' est appliqué par entities.js, pas par le rig) ;
//   - la table couvre exactement les 13 defId d'unités de desert.json.

import * as THREE from '../vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { DesertUnitBuilders } from '../src/render/rigs/desertUnits.js';

const PAL_DESERT = {
  wood: 0x8a6a3a, woodDark: 0x6a4f28, stone: 0xc2a878,
  roof: 0x7b3fa0, cloth: 0xc98a2b, accent: 0x7b3fa0, metal: 0xd8b04a,
};

const defsRaw = JSON.parse(
  readFileSync(new URL('../data/factions/desert.json', import.meta.url), 'utf8'));
const defs = Object.fromEntries(defsRaw.units.map((d) => [d.id, d]));

const mat = (h) => new THREE.MeshLambertMaterial({ color: h instanceof THREE.Color ? h : h });
const teamCol = new THREE.Color(0x2e6b34);
const game = {};

// Clés parts attendues par unité (contrat entities.js + pivots spécifiques).
// djinn : volontairement SANS legL/legR (esprit volant sans jambes — queue de
// fumée), documenté dans l'en-tête de desertUnits.js.
const EXPECTED_PARTS = {
  nomad: ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head'],
  desert_spear: ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head', 'shield', 'cape'],
  foot_archer: ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head', 'bowString'],
  slinger: ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head'],
  horse_archer: ['legFL', 'legFR', 'legBL', 'legBR', 'weapon', 'armL', 'armR', 'torso', 'head'],
  camel_rider: ['legFL', 'legFR', 'legBL', 'legBR', 'weapon', 'armR', 'torso', 'head', 'shield'],
  pack_camel: ['legFL', 'legFR', 'legBL', 'legBR', 'weapon', 'torso', 'head', 'neck', 'tail'],
  sand_assassin: ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head', 'bladeL'],
  fire_priest: ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head', 'censer'],
  satrap: ['legFL', 'legFR', 'legBL', 'legBR', 'weapon', 'armR', 'torso', 'head', 'cape'],
  immortal: ['legL', 'legR', 'armL', 'armR', 'weapon', 'torso', 'head', 'shield'],
  djinn: ['armL', 'armR', 'weapon', 'torso', 'head', 'tail'],
  war_elephant: ['legFL', 'legFR', 'legBL', 'legBR', 'weapon', 'trunk', 'torso', 'head', 'tail'],
};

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
  });
  return bad;
}

let failures = 0;
const rows = [];
const tableIds = Object.keys(DesertUnitBuilders);
const jsonIds = defsRaw.units.map((d) => d.id);
const missingInTable = jsonIds.filter((id) => !tableIds.includes(id));
const extraInTable = tableIds.filter((id) => !jsonIds.includes(id));

for (const defId of tableIds) {
  const def = defs[defId];
  const errors = [];
  let meshes = 0;
  let tailInfo = '';
  try {
    if (!def) errors.push('def absente de data/factions/desert.json');
    const u = { id: 1, owner: 1, x: 0, z: 0, facing: 0 };
    const ctx = { game, u, def, mat, pal: PAL_DESERT, teamCol };
    const built = DesertUnitBuilders[defId](ctx);
    if (!built || !built.group) {
      errors.push('pas de group racine');
    } else {
      if (!built.group.isGroup) errors.push('racine n’est pas un THREE.Group');
      if (built.group.children.length === 0) errors.push('group sans enfants');
      meshes = countMeshes(built.group);
      if (meshes === 0) errors.push('0 mesh');
      const nan1 = findNaN(built.group);
      if (nan1.length) errors.push('NaN avant anim: ' + [...new Set(nan1)].slice(0, 5).join(', '));
      // parts
      const parts = built.parts || {};
      for (const key of (EXPECTED_PARTS[defId] || [])) {
        if (!parts[key]) { errors.push(`parts.${key} manquant`); continue; }
        // bowString est une paire de pivots { top, bot } — même forme que humanoid.js
        if (key === 'bowString') {
          if (!parts.bowString.top || !parts.bowString.top.isObject3D
            || !parts.bowString.bot || !parts.bowString.bot.isObject3D) {
            errors.push('parts.bowString n’a pas la forme { top, bot } Object3D');
          }
          continue;
        }
        if (!parts[key].isObject3D) errors.push(`parts.${key} n’est pas un Object3D`);
      }
      // retouche djinn (lot2c) : le bas de la queue doit descendre SOUS l'origine
      // du groupe (y négatif dans l'espace du groupe). Box3 en espace monde = espace
      // du groupe ici (racine à l'origine, matrice identité) après updateMatrixWorld.
      if (defId === 'djinn' && built.parts.tail) {
        built.group.updateMatrixWorld(true);
        const tailBox = new THREE.Box3().setFromObject(built.parts.tail);
        tailInfo = `queue min y local = ${tailBox.min.y.toFixed(3)}`;
        if (tailBox.min.y > -0.4) {
          errors.push(`djinn: bas de queue à y=${tailBox.min.y.toFixed(3)} — ne descend pas sous l’origine (attendu ≤ -0,4)`);
        }
        if (tailBox.min.y < -1.5) {
          errors.push(`djinn: queue trop longue (y=${tailBox.min.y.toFixed(3)})`);
        }
        // estimation monde : hover entities.js (1,6) + échelle de la file commune
        // de createUnitMesh (radius/0.45*1.15 borné, ×1.12 car tag elite)
        const scale = Math.max(0.9, Math.min(1.7, ((def && def.radius) || 0.45) / 0.45 * 1.15)) * 1.12;
        const worldTip = 1.6 + tailBox.min.y * scale;
        tailInfo += ` → pointe monde ≈ ${worldTip.toFixed(2)} m (hover 1,6, scale ×${scale.toFixed(3)})`;
        if (worldTip < 0.05) {
          errors.push(`djinn: pointe monde ≈ ${worldTip.toFixed(2)} m — risque de clipping au sol`);
        }
      }
      // rig.animate : marche+attaque (3 frames avec déplacement) puis idle (2 frames)
      if (!built.rig || typeof built.rig.animate !== 'function') {
        errors.push('rig.animate manquant');
      } else {
        const rec = { group: built.group, swingTimer: 0.25 };
        const e = u;
        for (let i = 0; i < 3; i++) {
          built.group.position.x += 0.04;   // simule la distance parcourue
          built.group.position.z += 0.02;
          built.rig.animate(rec, e, 0.016, 1.0 + i * 0.016, true, true);
        }
        rec.swingTimer = 0;
        built.rig.animate(rec, e, 0.016, 1.1, false, false);
        built.rig.animate(rec, e, 0.016, 1.2, false, false);
        const nan2 = findNaN(built.group);
        if (nan2.length) errors.push('NaN après anim: ' + [...new Set(nan2)].slice(0, 5).join(', '));
        // précision intégrateur : le rig du djinn ne doit PAS écrire root.position.y
        if (defId === 'djinn' && Math.abs(built.group.position.y) > 1e-9) {
          errors.push('djinn: root.position.y modifié (hover dupliqué ?)');
        }
      }
    }
  } catch (err) {
    errors.push('exception: ' + (err && err.message));
  }
  if (errors.length) failures++;
  rows.push({ defId, meshes, errors, extra: tailInfo });
}

// ---------- rapport ----------
console.log('=== SMOKE TEST desertUnits.js — DesertUnitBuilders ===');
console.log(`unités dans la table : ${tableIds.length} / defs unités du JSON : ${jsonIds.length}`);
if (missingInTable.length) console.log('MANQUANTES dans la table : ' + missingInTable.join(', '));
if (extraInTable.length) console.log('EN TROP dans la table : ' + extraInTable.join(', '));
for (const r of rows) {
  const status = r.errors.length ? 'ÉCHEC' : 'OK';
  const detail = r.errors.length ? ' — ' + r.errors.join(' | ') : '';
  const extra = r.extra ? `  [${r.extra}]` : '';
  console.log(`- ${r.defId.padEnd(14)} meshes=${String(r.meshes).padStart(3)}  parts+anim : ${status}${detail}${extra}`);
}
const totalMeshes = rows.reduce((s, r) => s + r.meshes, 0);
console.log(`total meshes : ${totalMeshes}`);
const pass = failures === 0 && missingInTable.length === 0 && extraInTable.length === 0;
console.log(pass ? 'RÉSULTAT : TOUS LES BUILDERS PASSENT' : `RÉSULTAT : ${failures} builder(s) en échec`);
process.exit(pass ? 0 : 1);
