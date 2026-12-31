// Reusable articulated humanoid rig (procedural, low-poly) — foot soldiers,
// archers, powder troops. Reference pattern: rigs/knight.js (R21), same
// integration contract:
// - buildHumanoid(ctx, opts) → { group, parts, rig } ;
//   ctx = { game, u, def, mat, pal, teamCol } (mat/palette passed as parameters
//   to avoid any circular import with meshFactory).
// - parts exposes at least the keys read by entities.js and the slice builders
//   (legL/legR, armL/armR, weapon, torso, head) — all pivots are Groups;
// - rig.animate(rec, e, dt, time, moving, attacking) drives ALL animation of the
//   mesh (distance-indexed walk, idle breathing, weapon-specific attack) —
//   entities.js delegates via userData.rig and no longer touches this mesh's
//   parts. animate never mutates the sim entity: it only reads rec/e and writes
//   to Three.js groups plus its own rec._humanoid state (never delays the sim).
// - Orientation: the model faces +Z (rotation.y = facing of the sim).
// - Materials: only via ctx.mat (shared cache) — _addEntity clones per entity,
//   never mutate a shared material here. Colors are always passed to mat() as
//   hex numbers (the cache key stringifies its first argument).
// - Built ~1.5 units tall at scale 1; the common createUnitMesh queue applies
//   the final scale afterwards.
//
// opts = {
//   cloth, clothDark, metal, metalDark, leather, skin : hex number or THREE.Color,
//   helmet:  'none' | 'capeline' | 'conical' | 'great',
//   weapon:  'none' | 'sword' | 'spear' | 'bow' | 'firelance' | 'pike',
//   shield:  'none' | 'round' | 'heater',
//   quiver: bool, plume: bool, lamellar: bool,
// }
//
// Weapon hand convention: sword/spear/pike/firelance are built in the RIGHT
// hand (parts.weapon = right wrist group, parts.armR = right shoulder pivot);
// the bow is built in the LEFT hand (parts.weapon = bow group under the left
// wrist) while the right arm draws the string.

import * as THREE from '../../../vendor/three.module.js';

// ---------- construction helpers (pivot = Group origin) ----------
function bx(w, h, d, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function cy(rt, rb, h, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function sp(r, material, x, y, z, parent, seg = 8) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
function cn(r, h, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
function grp(x, y, z, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
// Straight tube between two points (bow limbs) — construction-time only.
function tube(ax, ay, az, bx2, by2, bz2, r, material, parent, seg = 5) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx2, by2, bz2);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// Accepts a hex number or a THREE.Color, always returns a hex number
// (mat() cache keys stringify their color argument).
function hexOf(c, fallback) {
  if (c === undefined || c === null) return fallback;
  return (c && c.isColor) ? c.getHex() : c;
}

export function buildHumanoid(ctx, opts = {}) {
  const { mat, pal, teamCol } = ctx;
  const teamHex = teamCol ? teamCol.getHex() : 0x888888;

  // ---------- colors ----------
  const clothHex = hexOf(opts.cloth, teamHex);
  const clothDarkHex = hexOf(opts.clothDark, new THREE.Color(clothHex).multiplyScalar(0.72).getHex());
  const metalHex = hexOf(opts.metal, (pal && pal.metal) || 0x9aa0a8);
  const metalDarkHex = hexOf(opts.metalDark, new THREE.Color(metalHex).multiplyScalar(0.7).getHex());
  const leatherHex = hexOf(opts.leather, (pal && pal.woodDark) || 0x4a3524);
  const skinHex = hexOf(opts.skin, 0xc9a07a);

  // ---------- materials (shared cache only, never mutated) ----------
  const cloth = mat(clothHex, { roughness: 0.92 });
  const clothDark = mat(clothDarkHex, { roughness: 0.95 });
  const metal = mat(metalHex, { metalness: 0.9, roughness: 0.32 });
  const metalDark = mat(metalDarkHex, { metalness: 0.9, roughness: 0.45 });
  const leather = mat(leatherHex, { roughness: 0.9 });
  const skin = mat(skinHex, { roughness: 0.85 });
  const wood = mat((pal && pal.wood) || 0x6b4f2e, { roughness: 0.9 });
  const stringMat = mat(0xd8c8a0, { roughness: 0.8 });   // bow string / fletching
  const dark = mat(0x1e1813, { roughness: 0.95 });       // eyes, vision slit

  const HELMET = opts.helmet || 'none';
  const WEAPON = opts.weapon || 'none';
  const SHIELD = opts.shield || 'none';

  const root = new THREE.Group();

  // ================= LEGS (hip pivots + articulated knees) =================
  const HIP_Y = 0.70;
  function leg(side) {
    const hip = grp(side * 0.11, HIP_Y, 0, root);
    bx(0.10, 0.34, 0.11, clothDark, 0, -0.17, 0, hip);        // thigh
    const knee = grp(0, -0.34, 0, hip);
    bx(0.085, 0.30, 0.095, clothDark, 0, -0.15, 0, knee);     // shin
    bx(0.095, 0.07, 0.19, leather, 0, -0.315, 0.045, knee);   // foot
    return { hip, knee };
  }
  const legL = leg(-1);
  const legR = leg(1);
  bx(0.24, 0.12, 0.16, clothDark, 0, HIP_Y - 0.02, 0, root);  // pelvis (fixed)

  // ================= TORSO (waist pivot) =================
  const TORSO_Y = HIP_Y + 0.04;
  const torso = grp(0, TORSO_Y, 0, root);
  bx(0.26, 0.10, 0.17, leather, 0, 0.02, 0, torso);           // belt
  bx(0.30, 0.30, 0.19, cloth, 0, 0.20, 0, torso);             // chest
  bx(0.32, 0.06, 0.21, clothDark, 0, 0.045, 0, torso);        // waist wrap
  sp(0.075, cloth, -0.17, 0.32, 0, torso);                    // shoulder caps
  sp(0.075, cloth, 0.17, 0.32, 0, torso);

  // lamellar armor: 4 thin horizontal bands over the chest
  if (opts.lamellar) {
    for (let i = 0; i < 4; i++) {
      bx(0.315, 0.045, 0.205, i % 2 === 0 ? metal : metalDark, 0, 0.10 + i * 0.055, 0, torso);
    }
  }

  // ================= HEAD (neck pivot) + helmet variants =================
  const head = grp(0, 0.40, 0, torso);
  sp(0.105, skin, 0, 0.08, 0, head);                          // skull
  bx(0.09, 0.09, 0.09, skin, 0, 0.03, 0.06, head);            // jaw (faces +Z)
  sp(0.012, dark, -0.04, 0.09, 0.095, head, 6);               // eyes
  sp(0.012, dark, 0.04, 0.09, 0.095, head, 6);

  if (HELMET === 'capeline') {
    sp(0.115, cloth, 0, 0.10, -0.01, head);                   // fabric hood
    cy(0.17, 0.17, 0.022, 10, clothDark, 0, 0.055, 0, head);  // wide brim
  } else if (HELMET === 'conical') {
    cy(0.115, 0.12, 0.05, 8, metalDark, 0, 0.13, 0, head);    // head band
    cy(0.15, 0.15, 0.018, 10, metalDark, 0, 0.145, 0, head);  // brim disk
    cn(0.105, 0.17, 8, metal, 0, 0.235, 0, head);             // cone
    bx(0.02, 0.06, 0.02, metalDark, 0, 0.09, 0.10, head);     // nasal guard
  } else if (HELMET === 'great') {
    cy(0.10, 0.105, 0.17, 8, metal, 0, 0.13, 0, head);        // cylinder
    cn(0.105, 0.08, 8, metal, 0, 0.255, 0, head);             // conical top
    bx(0.13, 0.016, 0.02, dark, 0, 0.15, 0.098, head);        // vision slit
  }
  if (opts.plume) {
    const plume = cn(0.035, 0.24, 5, cloth, 0, 0.36, -0.03, head);
    plume.rotation.x = -0.35;
  }

  // ================= ARMS (shoulder pivots + elbows + wrists) =================
  function arm(side) {
    const shoulder = grp(side * 0.19, 0.30, 0, torso);
    bx(0.07, 0.20, 0.08, cloth, 0, -0.10, 0, shoulder);       // upper arm
    const elbow = grp(0, -0.20, 0, shoulder);
    bx(0.06, 0.18, 0.07, clothDark, 0, -0.09, 0, elbow);      // forearm
    const hand = grp(0, -0.18, 0, elbow);                     // wrist pivot
    return { shoulder, elbow, hand };
  }
  const armL = arm(-1);
  const armR = arm(1);

  // ---------- rest pose per weapon (captured below for the animator) ----------
  armL.elbow.rotation.x = SHIELD !== 'none' ? -0.55 : -0.35;
  armR.elbow.rotation.x = -0.35;
  if (WEAPON === 'bow') {
    // left arm extends the bow forward, right hand rests near the string
    armL.shoulder.rotation.x = -1.25;
    armL.elbow.rotation.x = -0.10;
    armR.shoulder.rotation.x = -0.35;
    armR.elbow.rotation.x = -0.90;
  } else if (WEAPON === 'firelance') {
    // two-handed hold: both hands forward on the tube
    armR.shoulder.rotation.x = -0.85;
    armR.elbow.rotation.x = -0.55;
    armL.shoulder.rotation.x = -1.15;
    armL.shoulder.rotation.z = 0.45;
    armL.elbow.rotation.x = -0.55;
    armL.elbow.rotation.z = 0.25;
  }

  // ================= WEAPON (right wrist, or left wrist for the bow) =================
  let weapon = armR.hand;         // default: right wrist is the weapon pivot
  let bowString = null;

  if (WEAPON === 'sword') {
    cy(0.016, 0.016, 0.09, 6, leather, 0, 0, 0, weapon);      // grip
    bx(0.13, 0.02, 0.03, metal, 0, 0.05, 0, weapon);          // guard
    bx(0.035, 0.46, 0.012, metal, 0, 0.29, 0, weapon);        // blade
    cn(0.024, 0.07, 4, metal, 0, 0.55, 0, weapon);            // tip
  } else if (WEAPON === 'spear') {
    // ~2.2-unit shaft, butt near the ground at rest + leaf-shaped blade
    cy(0.022, 0.022, 2.2, 5, wood, 0, 0.45, 0, weapon);
    bx(0.03, 0.05, 0.03, metalDark, 0, 1.48, 0, weapon);      // socket
    const blade = cn(0.05, 0.24, 4, metal, 0, 1.62, 0, weapon);
    blade.scale.z = 0.4;                                      // leaf blade (flattened)
  } else if (WEAPON === 'pike') {
    // ~3.9-unit pike: thin shaft + steel tip (→ ~5 m after the ~1.28 queue scale)
    cy(0.016, 0.016, 3.7, 5, wood, 0, 1.20, 0, weapon);
    bx(0.025, 0.06, 0.025, metalDark, 0, 3.06, 0, weapon);    // socket
    cn(0.03, 0.24, 4, metal, 0, 3.20, 0, weapon);             // steel tip
  } else if (WEAPON === 'firelance') {
    // powder tube with flared muzzle, held two-handed (slightly recentered)
    const gx = -0.08;
    bx(0.05, 0.07, 0.24, wood, gx, -0.01, -0.20, weapon);     // stock
    const barrel = cy(0.032, 0.038, 0.75, 8, metalDark, gx, 0.02, 0.22, weapon);
    barrel.rotation.x = Math.PI / 2;                          // along +Z
    const band = cy(0.042, 0.042, 0.03, 8, metal, gx, 0.02, 0.30, weapon);
    band.rotation.x = Math.PI / 2;
    const muzzle = cy(0.075, 0.035, 0.14, 8, metal, gx, 0.02, 0.66, weapon);
    muzzle.rotation.x = Math.PI / 2;                          // flared toward +Z
    sp(0.018, dark, gx + 0.035, 0.05, 0.05, weapon, 6);       // touch hole
  } else if (WEAPON === 'bow') {
    // longbow in the LEFT hand: angled limb segments + fine tensioned string.
    // The string is split in two pivoted halves so the draw can bend it back.
    weapon = grp(0, 0, 0, armL.hand);
    cy(0.022, 0.022, 0.16, 6, leather, 0, 0, 0, weapon);      // grip
    tube(0, 0.08, 0, 0, 0.32, 0.08, 0.016, wood, weapon);     // upper limb
    tube(0, 0.32, 0.08, 0, 0.55, 0.03, 0.014, wood, weapon);
    tube(0, -0.08, 0, 0, -0.32, 0.08, 0.016, wood, weapon);   // lower limb
    tube(0, -0.32, 0.08, 0, -0.55, 0.03, 0.014, wood, weapon);
    const stringTop = grp(0, 0.55, 0.03, weapon);
    cy(0.006, 0.006, 0.55, 4, stringMat, 0, -0.275, 0, stringTop);
    const stringBot = grp(0, -0.55, 0.03, weapon);
    cy(0.006, 0.006, 0.55, 4, stringMat, 0, 0.275, 0, stringBot);
    bowString = { top: stringTop, bot: stringBot };
  }

  // ================= SHIELD (left wrist) =================
  if (SHIELD === 'round') {
    const shield = grp(0, 0, 0.06, armL.hand);
    const rim = cy(0.20, 0.20, 0.025, 12, metalDark, 0, 0, 0, shield);
    rim.rotation.x = Math.PI / 2;                             // flat disk facing +Z
    const face = cy(0.17, 0.17, 0.03, 12, cloth, 0, 0, 0.012, shield);
    face.rotation.x = Math.PI / 2;
    sp(0.045, metal, 0, 0, 0.045, shield, 8);                 // boss
  } else if (SHIELD === 'heater') {
    // same construction as knight.js (R21 heater shield)
    const shield = grp(0, 0, 0.06, armL.hand);
    bx(0.22, 0.24, 0.03, cloth, 0, 0, 0, shield);
    cn(0.11, 0.10, 4, cloth, 0, -0.16, 0, shield).rotation.x = Math.PI; // point
    bx(0.24, 0.03, 0.035, metal, 0, 0.11, 0, shield);         // top rim
    bx(0.03, 0.24, 0.035, metal, -0.11, 0, 0, shield);
    bx(0.03, 0.24, 0.035, metal, 0.11, 0, 0, shield);
    sp(0.035, metal, 0, -0.06, 0.025, shield, 8);             // boss
  }

  // ================= QUIVER (back, arrows sticking out) =================
  if (opts.quiver) {
    const quiver = grp(0.09, 0.24, -0.13, torso);
    quiver.rotation.z = -0.35;                                // top toward right shoulder
    quiver.rotation.x = -0.25;                                // top tilted backward
    cy(0.045, 0.038, 0.34, 6, leather, 0, 0, 0, quiver);
    for (let i = 0; i < 3; i++) {
      const ax = (i - 1) * 0.018, az = (i % 2) * 0.015 - 0.007;
      cy(0.006, 0.006, 0.22, 4, wood, ax, 0.24, az, quiver);  // arrow shaft
      bx(0.02, 0.05, 0.008, cloth, ax, 0.33, az, quiver);     // fletching
    }
  }

  // ---------- exposed parts (entities.js / slice builders contract) ----------
  const parts = {
    legL: legL.hip, legR: legR.hip,
    kneeL: legL.knee, kneeR: legR.knee,
    armL: armL.shoulder, armR: armR.shoulder,
    elbowL: armL.elbow, elbowR: armR.elbow,
    handL: armL.hand, handR: armR.hand,
    weapon, torso, head,
  };
  if (bowString) parts.bowString = bowString;

  // ---------- rest pose capture (basis for all damped returns) ----------
  const pose = {
    armLX: armL.shoulder.rotation.x, armLZ: armL.shoulder.rotation.z,
    armRX: armR.shoulder.rotation.x, armRZ: armR.shoulder.rotation.z,
    elbowLX: armL.elbow.rotation.x, elbowLZ: armL.elbow.rotation.z,
    elbowRX: armR.elbow.rotation.x, elbowRZ: armR.elbow.rotation.z,
    weaponX: weapon.rotation.x, weaponZ: weapon.position.z,
  };
  // walk-swing weights per arm (weapon-holding arms swing less or not at all)
  const swingW = { L: 1, R: 1 };
  if (WEAPON === 'bow') { swingW.L = 0; swingW.R = 0.4; }
  else if (WEAPON === 'firelance') { swingW.L = 0; swingW.R = 0; }
  else if (WEAPON === 'pike') { swingW.R = 0.3; }
  else if (WEAPON === 'spear') { swingW.R = 0.6; }

  // ---------- animation ----------
  // Walk indexed on DISTANCE traveled (mandate, same technique as knight.js):
  // the phase advances by dist/STRIDE per frame; when halted, a damped blend
  // returns to idle (breathing). Attacks are driven by rec.swingTimer
  // (k = swingTimer/0.25) and never delay the sim.
  const STRIDE = 1.7; // world meters per walk cycle (post-scale)
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._humanoid || (rec._humanoid = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0, draw: 0,
    });
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dist = Math.hypot(px - st.lx, pz - st.lz);
    st.lx = px; st.lz = pz;
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 6);
    const speedN = Math.min(1.4, st.spd / 2.4);
    if (moving && dist > 1e-5) st.phase = (st.phase + dist / STRIDE) % 1;
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 8);
    const b = st.blend;
    const p = st.phase * Math.PI * 2;

    // ---- legs: alternating swing indexed on distance, knees bend on the
    // back swing; the blend b dampens everything back to rest when halted ----
    const sw = Math.sin(p) * 0.55 * b;
    legL.hip.rotation.x = sw;
    legR.hip.rotation.x = -sw;
    legL.knee.rotation.x = Math.max(0, Math.sin(p)) * 0.65 * b;
    legR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI)) * 0.65 * b;

    // ---- torso: walk bob + forward lean + idle breathing ----
    const bob = Math.abs(Math.cos(p)) * 0.025 * b;
    const breathe = (1 - b) * Math.sin(time * 1.6 + e.id) * 0.008;
    torso.position.y = TORSO_Y + bob + breathe;
    torso.rotation.x = speedN * 0.10 + Math.sin(p * 2) * 0.025 * b;
    torso.rotation.y = Math.sin(p) * 0.04 * b;
    head.rotation.x = -speedN * 0.06 + (1 - b) * Math.sin(time * 1.6 + e.id + 1) * 0.02;

    // ---- arms: walk swing blended around the weapon rest pose ----
    const armSw = Math.sin(p) * 0.30 * b;
    const tArmLX = pose.armLX - armSw * swingW.L;
    const tArmRX = pose.armRX + armSw * swingW.R;

    // ---- weapon posture: pike held vertical while moving, braced (lowered
    // forward, rotation.x ~1.1) when halted ----
    let tWeaponX = pose.weaponX;
    if (WEAPON === 'pike') tWeaponX = moving ? 0 : 1.1;

    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      if (WEAPON === 'sword') {
        // overhead chop with the sword arm (same technique as knight.js)
        const s = Math.sin(k * Math.PI);
        armR.shoulder.rotation.x = pose.armRX - s * 1.7;
        armR.shoulder.rotation.z = pose.armRZ - s * 0.3;
        weapon.rotation.x = pose.weaponX - s * 0.9;
        torso.rotation.y += s * 0.35;
      } else if (WEAPON === 'spear' || WEAPON === 'pike') {
        // forward thrust: arm extends, wrist drives the shaft ahead, blade levels
        const s = Math.sin(k * Math.PI);
        const baseX = WEAPON === 'pike' ? 1.1 : pose.weaponX;
        const level = WEAPON === 'pike' ? 0.25 : 1.15;
        armR.shoulder.rotation.x = pose.armRX - s * 0.95;
        armR.elbow.rotation.x = pose.elbowRX + s * 0.40;
        weapon.rotation.x = baseX + s * level;
        weapon.position.z = pose.weaponZ + s * 0.32;
        torso.rotation.x += s * 0.12;
      } else if (WEAPON === 'bow') {
        // two-phase on k: draw (k: 1→0.5, right hand pulls to the cheek)
        // then loose (k: 0.5→0, hand snaps back, string released)
        let draw;
        if (k > 0.5) {
          const d = (1 - k) * 2;
          armR.shoulder.rotation.x = pose.armRX + d * 0.75;
          armR.shoulder.rotation.z = pose.armRZ - d * 0.20;
          armR.elbow.rotation.x = pose.elbowRX - d * 1.30;
          draw = d;
        } else {
          const r = (0.5 - k) * 2;
          armR.shoulder.rotation.x = pose.armRX + 0.75 - r * 1.35;
          armR.elbow.rotation.x = pose.elbowRX - 1.30 + r * 0.70;
          draw = 1 - r;
        }
        armL.shoulder.rotation.x = pose.armLX; // bow arm stays extended
        st.draw = draw;
        if (bowString) {
          bowString.top.rotation.x = draw * 0.5;
          bowString.bot.rotation.x = -draw * 0.5;
        }
      } else if (WEAPON === 'firelance') {
        // recoil: torso rocks back then returns
        const s = Math.sin(k * Math.PI);
        torso.rotation.x -= s * 0.28;
        head.rotation.x += s * 0.14;
        weapon.position.z = pose.weaponZ - s * 0.10;
        armR.shoulder.rotation.x = pose.armRX + s * 0.18;
        armL.shoulder.rotation.x = pose.armLX + s * 0.18;
      }
    } else {
      // damped return to the rest pose (+ walk swing); pike brace target above
      const a = Math.min(1, dt * 8);
      armL.shoulder.rotation.x += (tArmLX - armL.shoulder.rotation.x) * a;
      armR.shoulder.rotation.x += (tArmRX - armR.shoulder.rotation.x) * a;
      armL.shoulder.rotation.z += (pose.armLZ - armL.shoulder.rotation.z) * a;
      armR.shoulder.rotation.z += (pose.armRZ - armR.shoulder.rotation.z) * a;
      armL.elbow.rotation.x += (pose.elbowLX - armL.elbow.rotation.x) * a;
      armR.elbow.rotation.x += (pose.elbowRX - armR.elbow.rotation.x) * a;
      armL.elbow.rotation.z += (pose.elbowLZ - armL.elbow.rotation.z) * a;
      armR.elbow.rotation.z += (pose.elbowRZ - armR.elbow.rotation.z) * a;
      weapon.rotation.x += (tWeaponX - weapon.rotation.x) * a;
      weapon.position.z += (pose.weaponZ - weapon.position.z) * a;
      if (bowString) {
        st.draw += (0 - st.draw) * a;
        bowString.top.rotation.x = st.draw * 0.5;
        bowString.bot.rotation.x = -st.draw * 0.5;
      }
    }
  }

  return { group: root, parts, rig: { animate } };
}
