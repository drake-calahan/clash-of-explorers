// Machines de siège articulées — phase 4 lot 1 (scène du gué) :
//   buildMangonel(ctx)  → R23 kingdom, mangonneau à contrepoids (planche art/R2.png case R23)
//   buildTrebuchet(ctx) → E23 empire, trébuchet à traction (planche art/E2.png case E23)
//
// Contrat d'intégration (identique à rigs/knight.js et rigs/sliceUnits.js) :
// - buildXxx(ctx) → { group, parts, rig } ; ctx = { game, u, def, mat, pal, teamCol }
//   (mat/palette passés en paramètre : aucun import circulaire avec meshFactory ;
//   seul import autorisé : three vendorisé).
// - group : THREE.Group racine, origine au sol entre les roues, +Z = avant
//   (direction de tir). Construit à ~1,9-2,0 m de long / ~1,4-1,6 m de haut à
//   l'échelle 1 ; createUnitMesh applique ensuite l'échelle commune (×1,7 pour
//   radius 0,9 → ~3 m de long en jeu).
// - parts : pivots nommés (arm, counterweight/ropes, sling, wheelFL/FR/BL/BR,
//   frame, winch, banner) — tous des THREE.Group.
// - rig.animate(rec, e, dt, time, moving, swinging) pilote TOUTE l'animation :
//   (a) idle     : léger balancement de la fronde (pendule amorti), roues immobiles ;
//   (b) moving   : rotation des roues indexée sur la distance parcourue (pattern
//                  knight.js : distance signée projetée sur le facing, divisée par
//                  le rayon monde = rayon builder × échelle) + roulis/tangage du
//                  châssis indexés sur la distance ;
//   (c) swinging : tir complet. entities.js pose rec.swingTimer = 0.25 dans
//                  onSwing() puis le décrémente AVANT chaque appel ; `swinging`
//                  est donc vrai pendant cette fenêtre. L'animation est déclenchée
//                  sur le front montant de `swinging` (horloge interne rec._siege*) :
//                  tension (cordes qui se tendent / détente du cran) → bascule du
//                  bras de la position armée à la position relâchée (pendant la
//                  fenêtre de swing) → rebond sur butée → retour à la position
//                  armée par le treuil (~1,1 s d'ease interne). NOTE : entities.js
//                  fige swingTimer à 0,25 s ; faire tenir AUSSI le ré-armement
//                  dans cette fenêtre serait une téléportation de 2 frames —
//                  le retour étendu est un choix assumé, À VALIDER visuellement.
// - animate ne mute jamais la sim : lecture de rec/e, écriture dans les groups
//   Three.js + état interne rec._siegeM / rec._siegeT uniquement.
// - Matériaux : uniquement via ctx.mat (cache partagé), couleurs en hex number,
//   jamais de mutation de matériau partagé. Couleurs = direction art slice fixe
//   (kingdom bois #8a6a3a/#4a3524 + vert #2e6b34 ; empire laque #b03a2e + or #e6c35c).
// - Orientation : +Z = direction de tir (rotation.y = facing de la sim).
//
// Choix de modélisation (références art) :
// - Mangonel R23 : châssis 4 roues (2 grandes arrière R=0.30, 2 petites avant
//   R=0.22), structure en A, long bras à cuillère + boulet à l'AVANT, caisse
//   lestée suspendue à l'ARRIÈRE (elle descend dans la rainure centrale du
//   plancher pendant le tir, comme sur une bricola réelle), mât arrière à
//   poulie + corde de rappel dynamique vers le treuil avant.
// - Trébuchet E23 : base en pierre (dalle de 3 blocs) sur 4 petites roues
//   (interprétation : la référence ne montre pas de roues mais le contrat
//   demande une rotation de roues au déplacement — à valider visuellement),
//   structure en A laquée rouge à ferrures dorées, long bras avec fronde à
//   filet et boulet, cordes de traction avec barre de traction vers l'arrière,
//   tambour/treuil au sol, bannière rouge au soleil doré sur mât arrière.

import * as THREE from '../../../vendor/three.module.js';

// ---------- helpers de construction locaux (pattern knight.js / sliceUnits.js) ----------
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
function grp(x, y, z, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
// Tube droit entre deux points (jambes de force, cordes) — construction uniquement.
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
// Torus (jantes, cerclages) avec ombres.
function tor(r, t, material, x, y, z, parent, rSeg = 6, tSeg = 14) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, rSeg, tSeg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth01(t) { return t * t * (3 - 2 * t); }

// ---------- roue à rayons ----------
// pivot (position à l'axe) → roll (rotation.x animée = roulement) → geo
// (rotation.y = π/2 fixe ; roue construite dans le plan XY, axe local Z → axe X).
// Le bandage fer affleure exactement le rayon R (contact sol à y = 0).
function spokedWheel(R, w, woodMat, ironMat, x, y, z, parent) {
  const pivot = grp(x, y, z, parent);
  const roll = grp(0, 0, 0, pivot);
  const geo = grp(0, 0, 0, roll);
  geo.rotation.y = Math.PI / 2;
  tor(R - 0.028, 0.028, woodMat, 0, 0, 0, geo);           // jante bois (bord ext. = R)
  tor(R - 0.010, 0.010, ironMat, 0, 0, 0, geo, 5, 14);    // bandage fer (bord ext. = R)
  for (let i = 0; i < 4; i++) {                            // 4 traverses = 8 rayons
    const s = bx(0.028, (R - 0.056) * 2, 0.028, woodMat, 0, 0, 0, geo);
    s.rotation.z = i * Math.PI / 4;
  }
  const hub = cy(0.05, 0.05, w + 0.05, 8, ironMat, 0, 0, 0, geo);
  hub.rotation.x = Math.PI / 2;                            // axe Y → Z (axe de roue dans geo)
  return { pivot, roll };
}

// ---------- corde dynamique (rappel treuil) ----------
// Cylindre de hauteur unitaire ré-orienté à chaque frame entre deux points
// (espace du parent). Temps partagés module — usage immédiat, mono-thread.
const _UP = new THREE.Vector3(0, 1, 0);
const _ra = new THREE.Vector3(), _rb = new THREE.Vector3(), _rd = new THREE.Vector3();
function dynRope(r, material, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 5), material);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function setRope(mesh, ax, ay, az, bx2, by2, bz2) {
  _ra.set(ax, ay, az); _rb.set(bx2, by2, bz2);
  _rd.subVectors(_rb, _ra);
  const len = _rd.length() || 1e-4;
  mesh.position.copy(_ra).add(_rb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_UP, _rd.normalize());
  mesh.scale.y = len;
}

// =====================================================================
// R23 — MANGONNEL kingdom, à contrepoids (bois brut clair, ferrures sombres)
// =====================================================================
export function buildMangonel(ctx) {
  const { mat } = ctx;

  // ---------- matériaux (cache partagé ctx.mat, hex fixes slice) ----------
  const wood = mat(0x8a6a3a, { roughness: 0.85 });                  // bois brut clair
  const woodDark = mat(0x4a3524, { roughness: 0.9 });               // bois sombre
  const iron = mat(0x3a3d42, { metalness: 0.8, roughness: 0.5 });   // ferrures sombres
  const rope = mat(0xb8a67e, { roughness: 0.95 });                  // cordage
  const stone = mat(0x8a8a90, { roughness: 0.95 });                 // boulet / lest
  const green = mat(0x2e6b34, { roughness: 0.92 });                 // fanion kingdom
  const white = mat(0xe8e8e0, { roughness: 0.7 });                  // emblème tour

  const root = new THREE.Group();
  const frame = grp(0, 0, 0, root);   // châssis : roulis/tangage/recul animés ici

  // ---------- châssis roulant ----------
  // Longerons + traverses + plancher à claire-voie : la rainure centrale
  // (x ∈ [-0.09, 0.09]) laisse descendre la caisse à contrepoids pendant le tir.
  bx(0.10, 0.12, 1.55, wood, -0.26, 0.40, 0.02, frame);
  bx(0.10, 0.12, 1.55, wood, 0.26, 0.40, 0.02, frame);
  for (const z of [-0.52, 0.0, 0.60]) bx(0.62, 0.08, 0.10, woodDark, 0, 0.47, z, frame);
  bx(0.16, 0.04, 1.40, woodDark, -0.17, 0.48, 0.02, frame);   // planche gauche
  bx(0.16, 0.04, 1.40, woodDark, 0.17, 0.48, 0.02, frame);    // planche droite
  // essieux : arrière grand R=0.30, avant petit R=0.22 (+ entretoises de rattrapage)
  bx(1.10, 0.08, 0.08, woodDark, 0, 0.30, -0.52, frame);
  bx(1.10, 0.07, 0.07, woodDark, 0, 0.22, 0.60, frame);
  for (const s of [-1, 1]) {
    bx(0.08, 0.16, 0.10, woodDark, s * 0.26, 0.36, -0.52, frame);
    bx(0.08, 0.24, 0.10, woodDark, s * 0.26, 0.32, 0.60, frame);
  }
  const wheelBL = spokedWheel(0.30, 0.10, wood, iron, -0.50, 0.30, -0.52, frame);
  const wheelBR = spokedWheel(0.30, 0.10, wood, iron, 0.50, 0.30, -0.52, frame);
  const wheelFL = spokedWheel(0.22, 0.09, wood, iron, -0.50, 0.22, 0.60, frame);
  const wheelFR = spokedWheel(0.22, 0.09, wood, iron, 0.50, 0.22, 0.60, frame);

  // ---------- structure en A + mât arrière à poulie ----------
  const APEX_Y = 1.12, APEX_Z = -0.08;
  for (const s of [-1, 1]) {
    tube(s * 0.26, 0.46, 0.42, s * 0.26, APEX_Y, APEX_Z, 0.045, wood, frame);    // jambe avant
    tube(s * 0.26, 0.46, -0.58, s * 0.26, APEX_Y, APEX_Z, 0.045, wood, frame);   // jambe arrière
    tube(s * 0.26, 0.75, 0.20, s * 0.26, 0.75, -0.36, 0.030, woodDark, frame);   // entretoise
    bx(0.07, 0.10, 0.12, iron, s * 0.26, APEX_Y, APEX_Z, frame);                 // palier fer
    tube(s * 0.26, 0.46, -0.62, s * 0.26, 1.30, -0.70, 0.038, wood, frame);      // mât arrière
  }
  tube(-0.26, APEX_Y, APEX_Z, 0.26, APEX_Y, APEX_Z, 0.05, woodDark, frame);      // traverse de pivot
  tube(-0.26, 1.30, -0.70, 0.26, 1.30, -0.70, 0.04, woodDark, frame);            // traverse haute
  const pulley = cy(0.07, 0.07, 0.05, 10, woodDark, 0, 1.30, -0.70, frame);      // poulie de rappel
  pulley.rotation.z = Math.PI / 2;
  const pulleyHub = cy(0.02, 0.02, 0.10, 6, iron, 0, 1.30, -0.70, frame);
  pulleyHub.rotation.z = Math.PI / 2;
  const armAxle = cy(0.05, 0.05, 0.64, 8, iron, 0, APEX_Y, APEX_Z, frame);       // essieu du bras (fixe)
  armAxle.rotation.z = Math.PI / 2;

  // ---------- bras (parts.arm) ----------
  // Long brin vers +Z (cuillère, avant), court brin vers -Z (contrepoids, arrière).
  const ARM_LONG = 1.35, ARM_SHORT = 0.55;
  const ARMED = 0.60, RELEASED = -1.15;   // rotation.x : + = brin long vers le bas
  const arm = grp(0, APEX_Y, APEX_Z, frame);
  bx(0.10, 0.12, 1.40, wood, 0, 0, 0.15, arm);        // talon → mi-bras (z -0.55..0.85)
  bx(0.07, 0.08, 0.50, wood, 0, 0, 1.10, arm);        // fuseau effilé (z 0.85..1.35)
  bx(0.12, 0.14, 0.06, iron, 0, 0, 0.85, arm);        // virole de raccord
  bx(0.12, 0.14, 0.05, iron, 0, 0, -0.30, arm);       // ferrures
  bx(0.12, 0.14, 0.05, iron, 0, 0, 0.30, arm);
  bx(0.11, 0.13, 0.06, iron, 0, 0, -0.55, arm);       // chape arrière
  arm.rotation.x = ARMED;

  // ---------- contrepoids suspendu (parts.counterweight) ----------
  // Pivot au bout court du bras ; la caisse (x ±0.08) descend dans la rainure
  // du plancher. Rotation springée pour rester verticale (pendule lent).
  const cw = grp(0, 0, -ARM_SHORT, arm);
  tube(-0.06, 0, 0, -0.07, -0.24, 0, 0.016, rope, cw);              // suspentes
  tube(0.06, 0, 0, 0.07, -0.24, 0, 0.016, rope, cw);
  bx(0.16, 0.30, 0.28, woodDark, 0, -0.39, 0, cw);                  // caisse lestée
  bx(0.18, 0.05, 0.30, iron, 0, -0.30, 0, cw);                      // cerclages fer
  bx(0.18, 0.05, 0.30, iron, 0, -0.48, 0, cw);
  sp(0.05, stone, -0.04, -0.235, 0.05, cw, 6);                      // pierres de lest
  sp(0.05, stone, 0.04, -0.235, -0.05, cw, 6);
  cw.rotation.x = -ARMED;   // suspendue verticale à l'armé

  // ---------- fronde / cuillère (parts.sling) ----------
  const sling = grp(0, 0, ARM_LONG, arm);
  cy(0.17, 0.11, 0.12, 10, woodDark, 0, -0.10, 0, sling);           // cuillère
  const cupRim = tor(0.17, 0.015, iron, 0, -0.04, 0, sling, 5, 12); // cerclage de cuillère
  cupRim.rotation.x = Math.PI / 2;
  sp(0.13, stone, 0, -0.02, 0, sling, 10);                          // boulet de pierre
  tube(-0.05, 0.02, -0.03, -0.13, -0.06, 0, 0.014, rope, sling);    // brides de fronde
  tube(0.05, 0.02, -0.03, 0.13, -0.06, 0, 0.014, rope, sling);
  sling.rotation.x = -ARMED;

  // ---------- treuil avant (parts.winch) ----------
  const winch = grp(0, 0.32, 0.74, frame);
  const drum = cy(0.09, 0.09, 0.40, 10, woodDark, 0, 0, 0, winch); drum.rotation.z = Math.PI / 2;
  const coil = cy(0.10, 0.10, 0.28, 10, rope, 0, 0, 0, winch); coil.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    const cap = cy(0.11, 0.11, 0.03, 10, iron, s * 0.21, 0, 0, winch); cap.rotation.z = Math.PI / 2;
  }
  const wAxle = cy(0.02, 0.02, 0.62, 6, iron, 0, 0, 0, winch); wAxle.rotation.z = Math.PI / 2;
  bx(0.025, 0.16, 0.025, iron, 0.30, 0.07, 0, winch);               // manivelle
  const grip = cy(0.022, 0.022, 0.09, 6, woodDark, 0.30, 0.14, 0, winch);
  grip.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) bx(0.05, 0.16, 0.07, wood, s * 0.28, 0.26, 0.74, frame); // supports fixes

  // ---------- cordage ----------
  const recall = dynRope(0.016, rope, frame);   // poulie → bout court du bras (animé)
  tube(0, 0.36, 0.74, 0, 0.38, -0.62, 0.016, rope, frame);          // treuil → pied du mât
  tube(0, 0.38, -0.62, 0, 1.30, -0.70, 0.016, rope, frame);         // pied du mât → poulie

  // ---------- fanion kingdom (parts.banner) ----------
  cy(0.015, 0.015, 0.26, 5, woodDark, 0, 1.43, -0.70, frame);       // hampe (sur le mât)
  sp(0.022, iron, 0, 1.57, -0.70, frame, 6);                        // pommeau
  const banner = grp(0, 1.52, -0.70, frame);
  bx(0.20, 0.12, 0.012, green, 0.10, -0.06, 0, banner);             // fanion vert
  bx(0.05, 0.05, 0.014, white, 0.10, -0.06, 0, banner);             // emblème tour (simplifié)

  // ---------- parts exposées ----------
  const parts = {
    arm, counterweight: cw, sling,
    wheelFL: wheelFL.roll, wheelFR: wheelFR.roll,
    wheelBL: wheelBL.roll, wheelBR: wheelBR.roll,
    frame, winch, banner,
  };

  // ---------- animation ----------
  // Chorégraphie de tir (horloge interne déclenchée au front montant de
  // `swinging`) : détente du cran (0–0,07 s) → bascule armée→relâchée
  // (0,07–0,30 s, accélération gravitaire en u²) → rebond sur butée
  // (0,30–0,42 s) → ré-armement treuil (0,42–1,5 s, smoothstep).
  const T_TOTAL = 1.5;
  function armAt(t) {
    if (t < 0.07) return ARMED + 0.05 * (t / 0.07);
    if (t < 0.30) { const u = (t - 0.07) / 0.23; return lerp(ARMED + 0.05, RELEASED, u * u); }
    if (t < 0.42) return RELEASED - 0.07 * Math.sin(Math.PI * (t - 0.30) / 0.12);
    const u = Math.min(1, (t - 0.42) / (T_TOTAL - 0.42));
    return lerp(RELEASED, ARMED, smooth01(u));
  }
  function animate(rec, e, dt, time, moving, swinging) {
    const st = rec._siegeM || (rec._siegeM = {
      lx: rec.group.position.x, lz: rec.group.position.z,
      blend: 0, spd: 0, rollPhase: (e.id * 0.37) % 1,
      arm: ARMED, prevArm: ARMED, armVel: 0,
      fireT: -1, wasSwinging: false,
      sling: -ARMED, slingVel: 0,
      cwA: -ARMED, cwVel: 0,
      recoil: 0, winchSpin: 0,
    });
    // --- horloge de tir : front montant de `swinging` (un tir à la fois) ---
    if (swinging && !st.wasSwinging && st.fireT < 0) st.fireT = 0;
    st.wasSwinging = swinging;
    if (st.fireT >= 0) {
      st.fireT += dt;
      if (st.fireT >= T_TOTAL) st.fireT = -1;
    }
    // --- bras : courbe directe pendant le tir, ease vers l'armé sinon ---
    if (st.fireT >= 0) st.arm = armAt(st.fireT);
    else st.arm += (ARMED - st.arm) * Math.min(1, dt * 4);
    st.armVel = clamp((st.arm - st.prevArm) / Math.max(dt, 1e-4), -30, 30);
    st.prevArm = st.arm;
    arm.rotation.x = st.arm;
    // --- fronde : pendule amorti (cible = verticale monde + balancement idle) ---
    const slingTarget = -st.arm + Math.sin(time * 1.1 + e.id) * 0.05;
    st.slingVel += (slingTarget - st.sling) * 60 * dt;
    st.slingVel *= Math.exp(-7 * dt);
    st.slingVel = clamp(st.slingVel, -25, 25);
    st.sling = clamp(st.sling + st.slingVel * dt, -1.6, 2.8);
    sling.rotation.x = st.sling;
    // --- contrepoids : reste vertical, pendule lent (il descend avec le bras) ---
    const cwTarget = -st.arm + Math.sin(time * 0.8 + e.id) * 0.03;
    st.cwVel += (cwTarget - st.cwA) * 30 * dt;
    st.cwVel *= Math.exp(-4.5 * dt);
    st.cwA = clamp(st.cwA + st.cwVel * dt, -2.2, 2.2);
    cw.rotation.x = st.cwA;
    // --- roues indexées sur la distance parcourue (pattern knight.js) ---
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dx = px - st.lx, dz = pz - st.lz;
    st.lx = px; st.lz = pz;
    const dist = Math.hypot(dx, dz);
    const scale = rec.baseScale || rec.group.scale.x || 1;
    if (moving && dist > 1e-5) {
      const facing = rec.group.rotation.y;
      const signed = dx * Math.sin(facing) + dz * Math.cos(facing); // + = vers l'avant
      wheelBL.roll.rotation.x += signed / (0.30 * scale);
      wheelBR.roll.rotation.x += signed / (0.30 * scale);
      wheelFL.roll.rotation.x += signed / (0.22 * scale);
      wheelFR.roll.rotation.x += signed / (0.22 * scale);
      st.rollPhase = (st.rollPhase + dist / (2.4 * scale)) % 1;
    }
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 5);
    const speedN = Math.min(1, st.spd / 3);
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 6);
    const b = st.blend, rp = st.rollPhase * Math.PI * 2;
    // recul de tir : le châssis plonge de l'avant quand le bras fouette
    const recoilTarget = st.fireT >= 0 ? clamp(-st.armVel * 0.006, 0, 0.05) : 0;
    st.recoil += (recoilTarget - st.recoil) * Math.min(1, dt * 8);
    frame.rotation.z = Math.sin(rp) * 0.035 * b;
    frame.rotation.x = Math.sin(rp * 2) * 0.02 * b + st.recoil;
    // --- treuil : tourne pendant le ré-armement ---
    if (st.fireT >= 0.42) st.winchSpin -= dt * 9;
    winch.rotation.x = st.winchSpin;
    // --- corde de rappel dynamique : poulie du mât → attache du bras ---
    // point d'attache local bras (0, -0.02, -0.50) projeté dans l'espace châssis
    const cs = Math.cos(st.arm), sn = Math.sin(st.arm);
    const ay = APEX_Y + (-0.02 * cs + 0.50 * sn);
    const az = APEX_Z + (-0.02 * sn - 0.50 * cs);
    setRope(recall, 0, 1.30, -0.70, 0, ay, az);
    // --- fanion ---
    banner.rotation.y = Math.sin(time * 2.2 + e.id) * 0.35 + speedN * 0.4;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// E23 — TRÉBUCHET empire, à traction (laque rouge #b03a2e, ferrures or #e6c35c)
// =====================================================================
export function buildTrebuchet(ctx) {
  const { mat } = ctx;

  // ---------- matériaux ----------
  const lacquer = mat(0xb03a2e, { roughness: 0.55 });               // bois laqué rouge
  const lacquerDark = mat(0x7e2a22, { roughness: 0.6 });            // laque sombre
  const gold = mat(0xe6c35c, { metalness: 0.9, roughness: 0.35 });  // ferrures dorées
  const rope = mat(0xc8b48a, { roughness: 0.95 });                  // cordage
  const stone = mat(0x8a8078, { roughness: 0.95 });                 // pierre (base, boulet)
  const stoneDark = mat(0x6e665e, { roughness: 0.95 });             // pierre sombre
  const woodDark = mat(0x4a3524, { roughness: 0.9 });               // tambour, hampe
  const clothRed = mat(0xb03a2e, { roughness: 0.9, side: THREE.DoubleSide }); // bannière

  const root = new THREE.Group();
  const frame = grp(0, 0, 0, root);

  // ---------- base roulante + dalle de pierre ----------
  // 4 petites roues R=0.15 sous une dalle de 3 blocs de pierre (référence E23 :
  // base en pierre ; les roues satisfont le contrat de déplacement — à valider).
  for (const s of [-1, 1]) bx(1.00, 0.06, 0.08, woodDark, 0, 0.17, s * 0.52, frame); // essieux
  const wheelBL = spokedWheel(0.15, 0.08, lacquerDark, gold, -0.46, 0.15, -0.52, frame);
  const wheelBR = spokedWheel(0.15, 0.08, lacquerDark, gold, 0.46, 0.15, -0.52, frame);
  const wheelFL = spokedWheel(0.15, 0.08, lacquerDark, gold, -0.46, 0.15, 0.52, frame);
  const wheelFR = spokedWheel(0.15, 0.08, lacquerDark, gold, 0.46, 0.15, 0.52, frame);
  bx(0.72, 0.10, 0.40, stone, 0, 0.25, -0.44, frame);               // dalle (3 blocs)
  bx(0.72, 0.10, 0.40, stoneDark, 0, 0.25, 0.0, frame);
  bx(0.72, 0.10, 0.40, stone, 0, 0.25, 0.44, frame);
  // dés de pierre sous les pieds de la structure, du treuil et de la hampe
  for (const s of [-1, 1]) {
    bx(0.14, 0.08, 0.14, stoneDark, s * 0.24, 0.34, 0.48, frame);
    bx(0.14, 0.08, 0.14, stoneDark, s * 0.24, 0.34, -0.32, frame);
    bx(0.12, 0.08, 0.12, stoneDark, s * 0.28, 0.34, -0.62, frame);
  }
  bx(0.10, 0.08, 0.10, stoneDark, -0.32, 0.34, -0.55, frame);

  // ---------- structure en A laquée à ferrures dorées ----------
  const APEX_Y = 1.02, APEX_Z = 0.08;
  for (const s of [-1, 1]) {
    tube(s * 0.24, 0.38, 0.48, s * 0.24, APEX_Y, APEX_Z, 0.042, lacquer, frame);   // jambe avant
    tube(s * 0.24, 0.38, -0.32, s * 0.24, APEX_Y, APEX_Z, 0.042, lacquer, frame);  // jambe arrière
    tube(s * 0.24, 0.66, 0.305, s * 0.24, 0.66, -0.145, 0.028, lacquerDark, frame); // entretoise
    bx(0.10, 0.05, 0.10, gold, s * 0.24, 0.405, 0.48, frame);                      // sabots dorés
    bx(0.10, 0.05, 0.10, gold, s * 0.24, 0.405, -0.32, frame);
    bx(0.07, 0.10, 0.11, gold, s * 0.24, APEX_Y, APEX_Z, frame);                   // paliers dorés
  }
  tube(-0.24, APEX_Y, APEX_Z, 0.24, APEX_Y, APEX_Z, 0.045, lacquerDark, frame);    // traverse de pivot
  const armAxle = cy(0.045, 0.045, 0.56, 8, gold, 0, APEX_Y, APEX_Z, frame);       // essieu doré
  armAxle.rotation.z = Math.PI / 2;

  // ---------- bras (parts.arm) ----------
  const ARM_LONG = 1.10, ARM_SHORT = 0.55;
  const ARMED = 0.42, RELEASED = -1.30;
  const arm = grp(0, APEX_Y, APEX_Z, frame);
  bx(0.08, 0.10, 1.65, lacquer, 0, 0, 0.275, arm);      // brin long +Z / court -Z
  for (const z of [-0.40, 0.15, 0.75]) bx(0.10, 0.12, 0.05, gold, 0, 0, z, arm);   // frettes dorées
  bx(0.09, 0.11, 0.06, gold, 0, 0, 1.10, arm);          // chape avant dorée
  bx(0.09, 0.11, 0.06, gold, 0, 0, -0.55, arm);         // chape arrière dorée
  arm.rotation.x = ARMED;

  // ---------- fronde à filet (parts.sling) ----------
  const sling = grp(0, 0, ARM_LONG, arm);
  tube(0, 0, 0, -0.10, -0.26, 0.04, 0.015, rope, sling);   // 3 cordes de fronde
  tube(0, 0, 0, 0.10, -0.26, 0.04, 0.015, rope, sling);
  tube(0, 0, 0, 0, -0.26, -0.10, 0.015, rope, sling);
  sp(0.15, stone, 0, -0.36, 0, sling, 10);                  // boulet de pierre
  tube(-0.13, -0.47, 0.06, 0.13, -0.47, -0.06, 0.013, rope, sling); // filet (croix sous le boulet)
  tube(-0.13, -0.47, -0.06, 0.13, -0.47, 0.06, 0.013, rope, sling);
  sling.rotation.x = -ARMED;

  // ---------- cordes de traction (parts.ropes) ----------
  // Pivot au bout court du bras ; 5 cordes + barre de traction vers l'arrière.
  // Springées (gravité partielle + lag) : elles se tendent pendant la phase de
  // traction puis fouettent au relâchement.
  const ropes = grp(0, 0, -ARM_SHORT, arm);
  for (const x of [-0.16, -0.08, 0, 0.08, 0.16]) {
    tube(0, 0, 0, x, -0.55, -0.26, 0.014, rope, ropes);
  }
  bx(0.42, 0.035, 0.035, woodDark, 0, -0.55, -0.26, ropes);   // barre de traction
  ropes.rotation.x = -ARMED * 0.9;

  // ---------- tambour / treuil au sol (parts.winch) ----------
  const winch = grp(0, 0.42, -0.62, frame);
  const drum = cy(0.10, 0.10, 0.46, 10, woodDark, 0, 0, 0, winch); drum.rotation.z = Math.PI / 2;
  const coil = cy(0.115, 0.115, 0.34, 10, rope, 0, 0, 0, winch); coil.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    const cap = cy(0.12, 0.12, 0.03, 10, gold, s * 0.24, 0, 0, winch); cap.rotation.z = Math.PI / 2;
  }
  const wAxle = cy(0.02, 0.02, 0.66, 6, gold, 0, 0, 0, winch); wAxle.rotation.z = Math.PI / 2;
  bx(0.025, 0.18, 0.025, gold, 0.32, 0.08, 0, winch);            // manivelle dorée
  const grip = cy(0.02, 0.02, 0.10, 6, woodDark, 0.32, 0.16, 0, winch);
  grip.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {                                      // supports fixes
    bx(0.06, 0.14, 0.08, woodDark, s * 0.28, 0.41, -0.62, frame);
    bx(0.07, 0.05, 0.09, gold, s * 0.28, 0.45, -0.62, frame);
  }
  tube(0, 0.52, -0.62, 0, 0.40, -0.34, 0.015, rope, frame);      // corde de rappel (fixe)

  // ---------- bannière rouge au soleil doré (parts.banner) ----------
  cy(0.018, 0.018, 1.08, 6, woodDark, -0.32, 0.84, -0.55, frame); // hampe arrière
  sp(0.03, gold, -0.32, 1.40, -0.55, frame, 8);                   // pommeau doré
  const crossarm = cy(0.012, 0.012, 0.30, 6, gold, -0.32, 1.34, -0.55, frame);
  crossarm.rotation.x = Math.PI / 2;                              // traverse le long de Z
  const banner = grp(-0.32, 1.32, -0.55, frame);
  bx(0.012, 0.40, 0.26, clothRed, 0, -0.22, 0, banner);           // champ rouge (plan YZ)
  const sun = cy(0.065, 0.065, 0.008, 12, gold, -0.010, -0.20, 0, banner);
  sun.rotation.z = Math.PI / 2;                                   // disque face à -X
  for (let i = 0; i < 8; i++) {                                   // rayons du soleil
    const a = i * Math.PI / 4;
    const ray = bx(0.008, 0.05, 0.012, gold, -0.010,
      -0.20 + Math.cos(a) * 0.10, Math.sin(a) * 0.10, banner);
    ray.rotation.x = a;
  }

  // ---------- parts exposées ----------
  const parts = {
    arm, ropes, sling,
    wheelFL: wheelFL.roll, wheelFR: wheelFR.roll,
    wheelBL: wheelBL.roll, wheelBR: wheelBR.roll,
    frame, winch, banner,
  };

  // ---------- animation ----------
  // Chorégraphie de tir : traction (0–0,22 s, les cordes se tendent, le bras
  // plonge un peu plus) → relâchement, bascule armée→relâchée (0,22–0,44 s,
  // u²) → rebond (0,44–0,56 s) → ré-armement treuil (0,56–1,7 s).
  const T_TOTAL = 1.7;
  function armAt(t) {
    if (t < 0.22) return ARMED + 0.10 * smooth01(t / 0.22);
    if (t < 0.44) { const u = (t - 0.22) / 0.22; return lerp(ARMED + 0.10, RELEASED, u * u); }
    if (t < 0.56) return RELEASED - 0.06 * Math.sin(Math.PI * (t - 0.44) / 0.12);
    const u = Math.min(1, (t - 0.56) / (T_TOTAL - 0.56));
    return lerp(RELEASED, ARMED, smooth01(u));
  }
  function animate(rec, e, dt, time, moving, swinging) {
    const st = rec._siegeT || (rec._siegeT = {
      lx: rec.group.position.x, lz: rec.group.position.z,
      blend: 0, spd: 0, rollPhase: (e.id * 0.37) % 1,
      arm: ARMED, prevArm: ARMED, armVel: 0,
      fireT: -1, wasSwinging: false,
      sling: -ARMED, slingVel: 0,
      ropesA: -ARMED * 0.9, ropesVel: 0,
      recoil: 0, winchSpin: 0,
    });
    // --- horloge de tir : front montant de `swinging` ---
    if (swinging && !st.wasSwinging && st.fireT < 0) st.fireT = 0;
    st.wasSwinging = swinging;
    if (st.fireT >= 0) {
      st.fireT += dt;
      if (st.fireT >= T_TOTAL) st.fireT = -1;
    }
    // --- bras ---
    if (st.fireT >= 0) st.arm = armAt(st.fireT);
    else st.arm += (ARMED - st.arm) * Math.min(1, dt * 4);
    st.armVel = clamp((st.arm - st.prevArm) / Math.max(dt, 1e-4), -30, 30);
    st.prevArm = st.arm;
    arm.rotation.x = st.arm;
    // --- fronde : pendule amorti léger (fouette fort au relâchement) ---
    const slingTarget = -st.arm + Math.sin(time * 1.2 + e.id) * 0.05;
    st.slingVel += (slingTarget - st.sling) * 90 * dt;
    st.slingVel *= Math.exp(-8 * dt);
    st.slingVel = clamp(st.slingVel, -25, 25);
    st.sling = clamp(st.sling + st.slingVel * dt, -1.8, 3.0);
    sling.rotation.x = st.sling;
    // --- cordes de traction : tendues pendant la traction, puis fouettent ---
    let taut = 0;
    if (st.fireT >= 0 && st.fireT < 0.32) {
      taut = st.fireT < 0.22 ? st.fireT / 0.22 : Math.max(0, 1 - (st.fireT - 0.22) / 0.10);
    }
    const ropesTarget = -st.arm * 0.9 + taut * 0.30 + Math.sin(time * 1.3 + e.id) * 0.04;
    st.ropesVel += (ropesTarget - st.ropesA) * 45 * dt;
    st.ropesVel *= Math.exp(-5.5 * dt);
    st.ropesA = clamp(st.ropesA + st.ropesVel * dt, -2.4, 2.4);
    ropes.rotation.x = st.ropesA;
    // --- roues indexées sur la distance + roulis du châssis ---
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dx = px - st.lx, dz = pz - st.lz;
    st.lx = px; st.lz = pz;
    const dist = Math.hypot(dx, dz);
    const scale = rec.baseScale || rec.group.scale.x || 1;
    if (moving && dist > 1e-5) {
      const facing = rec.group.rotation.y;
      const signed = dx * Math.sin(facing) + dz * Math.cos(facing);
      const spin = signed / (0.15 * scale);
      wheelFL.roll.rotation.x += spin;
      wheelFR.roll.rotation.x += spin;
      wheelBL.roll.rotation.x += spin;
      wheelBR.roll.rotation.x += spin;
      st.rollPhase = (st.rollPhase + dist / (2.0 * scale)) % 1;
    }
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 5);
    const speedN = Math.min(1, st.spd / 3);
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 6);
    const b = st.blend, rp = st.rollPhase * Math.PI * 2;
    const recoilTarget = st.fireT >= 0 ? clamp(-st.armVel * 0.006, 0, 0.05) : 0;
    st.recoil += (recoilTarget - st.recoil) * Math.min(1, dt * 8);
    frame.rotation.z = Math.sin(rp) * 0.035 * b;
    frame.rotation.x = Math.sin(rp * 2) * 0.02 * b + st.recoil;
    // --- treuil : tourne pendant le ré-armement ---
    if (st.fireT >= 0.56) st.winchSpin -= dt * 8;
    winch.rotation.x = st.winchSpin;
    // --- bannière : ballant + traîne à la vitesse ---
    banner.rotation.x = Math.sin(time * 1.6 + e.id) * 0.06 + speedN * 0.25;
    banner.rotation.z = Math.sin(time * 1.1 + e.id * 2) * 0.04;
  }

  return { group: root, parts, rig: { animate } };
}
