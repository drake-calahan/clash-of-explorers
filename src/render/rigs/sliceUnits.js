// Vertical-slice unit builders — each delegates to the reusable humanoid rig
// (rigs/humanoid.js) with faction-correct opts, plus specific add-ons.
// Integration contract identical to rigs/knight.js (R21):
//   buildXxx(ctx) → { group, parts, rig } ;
//   ctx = { game, u, def, mat, pal, teamCol } (mat passed as parameter, no
//   meshFactory import — only three vendorisé + the sibling humanoid rig).
// The integrator wires these into createUnitMesh exactly like buildHeavyKnight
// (g.add(built.group); parts = built.parts; g.userData.rig = built.rig) and the
// common queue applies the final scale afterwards.
//
// Colors are the fixed slice art direction (hex given by the art spec):
// kingdom = green #2e6b34 / silver #d8d8d8, empire = lacquer #b03a2e / gold
// #e6c35c. ctx.teamCol remains available in ctx if the integrator later wants
// team-tinted cloth (mirror matches) instead of the fixed slice colors.
//
// Weapon-hand convention (from buildHumanoid): parts.weapon points at the bow
// group in the LEFT hand for buildLongbowman (right arm draws the string), and
// at the right wrist group for buildConscript / buildFireLancer / buildPikeman;
// parts.armR is always the right shoulder pivot.

import * as THREE from '../../../vendor/three.module.js';
import { buildHumanoid } from './humanoid.js';

// ---------- local construction helpers (same pattern as knight.js) ----------
// Only what the specific add-ons below need.
function cy(rt, rb, h, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// ---------- faction color sets (fixed slice art direction) ----------
function kingdomColors() {
  return {
    cloth: 0x2e6b34,                                                // kingdom green
    clothDark: new THREE.Color(0x2e6b34).multiplyScalar(0.72).getHex(),
    metal: 0xd8d8d8, metalDark: 0x9aa0a8,                           // silver / steel
    leather: 0x4a3524, skin: 0xc9a07a,
  };
}
function empireColors() {
  return {
    cloth: 0xb03a2e,                                                // empire lacquer
    clothDark: new THREE.Color(0xb03a2e).multiplyScalar(0.72).getHex(),
    metal: 0xe6c35c, metalDark: 0xb08a3a,                           // gold
    leather: 0x4a3524, skin: 0xc9a07a,
  };
}

// R14 Longbowman — kingdom. Green capeline, longbow in the LEFT hand
// (parts.weapon = bow group), right arm draws the string, back quiver.
// Specific add-on: leather bracehers on both forearms.
export function buildLongbowman(ctx) {
  const built = buildHumanoid(ctx, {
    ...kingdomColors(),
    helmet: 'capeline', weapon: 'bow', shield: 'none',
    quiver: true, plume: false, lamellar: false,
  });
  // archer's bracehers: leather cuffs wrapped on both forearms
  const leather = ctx.mat(0x4a3524, { roughness: 0.9 });
  cy(0.048, 0.052, 0.13, 6, leather, 0, -0.09, 0, built.parts.elbowL);
  cy(0.048, 0.052, 0.13, 6, leather, 0, -0.09, 0, built.parts.elbowR);
  return built;
}

// E12 Conscript — empire. Conical helmet, lamellar armor, ~2.2-unit spear with
// leaf blade (right hand, parts.weapon = right wrist), small round lacquer
// shield with gold boss (left hand). All handled by buildHumanoid opts:
// shield face uses cloth (lacquer), boss uses metal (gold).
export function buildConscript(ctx) {
  return buildHumanoid(ctx, {
    ...empireColors(),
    helmet: 'conical', weapon: 'spear', shield: 'round',
    quiver: false, plume: false, lamellar: true,
  });
}

// E16 Fire Lancer — empire. Conscript base but powder weapon: flared-muzzle
// tube held two-handed, no shield; attack = torso recoil (weapon: 'firelance'
// drives both the geometry and the recoil animation inside the humanoid rig).
export function buildFireLancer(ctx) {
  return buildHumanoid(ctx, {
    ...empireColors(),
    helmet: 'conical', weapon: 'firelance', shield: 'none',
    quiver: false, plume: false, lamellar: true,
  });
}

// R16 Pikeman — kingdom. ~3.9-unit pike (thin shaft + steel tip → ~5 m after
// the ~1.28 queue scale). Posture is driven by the rig's animate: pike vertical
// while moving, lowered forward (rotation.x ~1.1, brace) when halted.
export function buildPikeman(ctx) {
  return buildHumanoid(ctx, {
    ...kingdomColors(),
    helmet: 'conical', weapon: 'pike', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
}
