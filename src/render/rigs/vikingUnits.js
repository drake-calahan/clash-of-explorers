// Lot 2 — Unités VIKINGS (Jarls de la Grande Nef) : rigs articulés procéduraux.
// 14 builders + table exportée VikingUnitBuilders, câblables dans createUnitMesh
// (meshFactory.js) exactement comme sliceUnits.js / ironGuard.js / siegeEngines.js :
//   const built = VikingUnitBuilders[def.id]({ game, u, def, mat, pal, teamCol });
//   g.add(built.group); parts = built.parts; g.userData.rig = built.rig;
// (l'intégrateur câble — ce fichier ne modifie aucun autre fichier).
//
// Références art (planches Outremer/art/) — case par unité :
//   J1.png : thrall J11, bondir J12, axe_thrower J13, archer J14, seaxman J15,
//            ranger J16, war_hounds J17, hirdman J18, pierrier J19
//   J2.png : volva J21, huskarl J22, berserkr J23, valkyrie J24, jarl J25
// Identité clan : bleu #3a6ea5 / or #c9a227 (palette vikings de meshFactory.js),
// fourrures crème, fer brut, bois sculpté. Stats : data/factions/vikings.json.
//
// Contrat (identique aux rigs existants) :
// - buildXxx(ctx) → { group, parts, rig } ; ctx = { game, u, def, mat, pal, teamCol }.
//   AUCUN import de meshFactory.js (import circulaire) : seuls three vendorisé et
//   le rig sibling humanoid.js sont importés. ctx.game n'est lu par aucun builder.
// - Matériaux UNIQUEMENT via ctx.mat(hexNumber, opts?) (cache partagé) — jamais de
//   mutation d'un matériau partagé ; les teintes dérivées passent par
//   new THREE.Color(hex).multiplyScalar(k).getHex() avant mat().
// - Modèle face +Z, construit à taille standard (~1,5 m humanoïde) SANS échelle de
//   radius (appliquée par la file commune de createUnitMesh).
// - parts : clés lues par entities.js — humanoïdes : legL/legR, armL/armR, weapon,
//   torso, head (+ kneeL/kneeR, elbowL/elbowR, handL/handR du rig de base) ; tous des
//   Group pivots. Quadrupède (war_hounds) : legFL/legFR/legBL/legBR (+ head, tail,
//   torso). Machine (pierrier) : arm, sling, wheelFL/FR/BL/BR, frame, winch, banner.
// - rig.animate(rec, e, dt, time, moving, attacking) pilote TOUTE l'animation :
//   marche indexée sur la DISTANCE (pattern humanoid.js/knight.js), idle (respiration),
//   attaque propre à l'arme (préparation → frappe/lancer → récupération, lue sur
//   rec.swingTimer que entities.js pose à 0,25 dans onSwing). N'altère jamais la sim :
//   lecture de rec/e, écriture dans les groups Three.js + état rec._vk*.
// - VOLANTE (valkyrie) — consigne intégrateur : entities.js applique DÉJÀ le hover
//   (tag 'flying' → rec.group.position.y = alt + 1,6 + sin(time*2,2+id)*0,18) sur le
//   group racine. Ce builder construit dans y = 0..1,5 (repère sol), n'ajoute AUCUNE
//   translation verticale du root dans animate et ne pose pas userData.hover ; seuls
//   les éléments secondaires sont animés (ailes, manteau, bras, jambes traînantes).
//   Ses ailes ne sont PAS exposées sous les clés wingL/wingR (entities.js les
//   piloterait lui-même) : le rig garde la main mise sur tout.
//
// Écarts assumés vs références art (le mandat prime quand il diverge de la planche) :
// - thrall : mandat « haillons » → bleu de clan DÉLAVÉ (×0,62) + ceinture de corde,
//   alors que J11 montre une tunique bleue pleine.
// - bondir : mandat « casque simple » → heaume conique fer, alors que J12 montre un
//   headscarf de tissu.
// - seaxman : mandat « SEAX de jet + animation de lancer » suivi, alors que
//   data/factions/vikings.json déclare projectile 'spear' (les javelines de J15 sont
//   aussi modélisées, main gauche) — à arbitrer par l'intégrateur si besoin.
// - ranger : mandat « cape de fourrure » + J16 (cape de branchages) → cape mixte vert
//   mousse à pointes de sapin, capuche de tissu vert.
// - huskarl : mandat « heaume + bouclier rond » → heaume conique + bouclier sanglé
//   dans le dos (les deux mains tiennent la hache danoise), alors que J22 montre tête
//   nue sans bouclier visible.
// - jarl : mandat « heaume à ailes » + J25 (circle d'or) → bandeau d'or à ailerons d'or.
// - valkyrie : mandat « lance de jet » suivi, alors que vikings.json déclare
//   projectile 'magic' — même remarque que seaxman.
// - war_hounds : 2 chiens modélisés (J17), dans la fourchette « 2 à 3 » du mandat.

import * as THREE from '../../../vendor/three.module.js';
import { buildHumanoid } from './humanoid.js';

// ---------- helpers de construction locaux (pattern humanoid.js / knight.js) ----------
// pivot = origine du Group ; toutes les meshes projettent et reçoivent les ombres.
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
// Tube droit entre deux points — construction uniquement.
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
// Torus (jantes, cerclages, torque) avec ombres. Plan XY par défaut (face +Z).
function tor(r, t, material, x, y, z, parent, rSeg = 6, tSeg = 14) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, rSeg, tSeg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// ---------- helpers d'animation ----------
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth01(t) { return t * t * (3 - 2 * t); }
function damp(cur, target, dt, rate = 8) {
  return cur + (target - cur) * Math.min(1, dt * rate);
}
// k = swingTimer/0,25 décroît de 1 à 0 pendant la fenêtre d'attaque.
// Chop : s = sin(k·PI) (0 → pic à mi-fenêtre → 0).
function chopS(rec) {
  const k = Math.max(0, Math.min(1, (rec.swingTimer || 0) / 0.25));
  return Math.sin(k * Math.PI);
}
// Lancer en deux phases (même technique que l'arc de humanoid.js) :
// wind monte 0→1 pendant la préparation (k : 1→0,5), rel monte 0→1 pendant
// le relâchement (k : 0,5→0).
function throwPhases(rec) {
  const k = Math.max(0, Math.min(1, (rec.swingTimer || 0) / 0.25));
  return { k, wind: k > 0.5 ? (1 - k) * 2 : 1, rel: k > 0.5 ? 0 : (0.5 - k) * 2 };
}
// Enveloppe un rig de base (buildHumanoid) avec une couche spécifique :
// l'overlay s'exécute APRÈS le rig de base et écrit dans les mêmes pivots
// (nos valeurs gagnent) — même technique que ironGuard.js.
function withOverlay(built, overlay) {
  const base = built.rig.animate;
  function animate(rec, e, dt, time, moving, attacking) {
    base(rec, e, dt, time, moving, attacking);
    overlay(rec, e, dt, time, moving, attacking, built.parts);
  }
  return { group: built.group, parts: built.parts, rig: { animate } };
}

// ---------- corde dynamique (rappel de treuil du pierrier) ----------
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

// ---------- roue à rayons (pierrier) ----------
// pivot (position à l'axe) → roll (rotation.x animée = roulement) → geo
// (rotation.y = π/2 fixe ; roue construite dans le plan XY). Le bandage fer
// affleure exactement le rayon R (contact sol à y = 0).
function spokedWheel(R, w, woodMat, ironMat, x, y, z, parent) {
  const pivot = grp(x, y, z, parent);
  const roll = grp(0, 0, 0, pivot);
  const geo = grp(0, 0, 0, roll);
  geo.rotation.y = Math.PI / 2;
  tor(R - 0.022, 0.022, woodMat, 0, 0, 0, geo, 5, 12);        // jante bois (bord ext. = R)
  tor(R - 0.008, 0.008, ironMat, 0, 0, 0, geo, 4, 12);        // bandage fer (bord ext. = R)
  for (let i = 0; i < 3; i++) {                                // 3 traverses = 6 rayons
    const s = bx(0.022, (R - 0.044) * 2, 0.022, woodMat, 0, 0, 0, geo);
    s.rotation.z = i * Math.PI / 3;
  }
  const hub = cy(0.035, 0.035, w + 0.04, 8, ironMat, 0, 0, 0, geo);
  hub.rotation.x = Math.PI / 2;
  return { pivot, roll };
}

// ---------- palette viking fixe (meshFactory.js PALETTES.vikings + planches J1/J2) ----------
const VIKING = {
  cloth: 0x3a6ea5,        // bleu de clan
  gold: 0xc9a227,         // or accent
  iron: 0x9aa0a8,         // fer brut (pal.metal)
  ironDark: 0x6a7078,
  leather: 0x4a3620,      // pal.woodDark
  wood: 0x6b4f2e,         // pal.wood
  skin: 0xc9a07a,
  fur: 0xd8d2c0,          // fourrure crème (cols des planches)
  furDark: 0xa89f8a,      // fourrure grise (ours, chiens)
  hair: 0x1e1813,
  hairRed: 0x7a3a1e,
  hairGrey: 0xb8b0a0,
  hairBlond: 0xc8a85a,
  green: 0x2e4a2a,        // camouflage du ranger (J16)
  greenLight: 0x4a6a3a,
  rope: 0xb8a67e,
  stone: 0x7a7a80,        // pal.stone
  dark: 0x1e1813,
};
const CLOTH_DARK = new THREE.Color(VIKING.cloth).multiplyScalar(0.72).getHex();

// Matériaux partagés via ctx.mat (cache) — hex numbers uniquement.
function vikingMats(ctx) {
  const { mat, pal } = ctx;
  const P = pal || {};
  return {
    cloth: mat(VIKING.cloth, { roughness: 0.92 }),
    clothDark: mat(CLOTH_DARK, { roughness: 0.95 }),
    gold: mat(VIKING.gold, { metalness: 0.9, roughness: 0.35 }),
    goldDark: mat(0x9a7a1e, { metalness: 0.9, roughness: 0.5 }),
    iron: mat(P.metal || VIKING.iron, { metalness: 0.9, roughness: 0.32 }),
    ironDark: mat(VIKING.ironDark, { metalness: 0.9, roughness: 0.45 }),
    leather: mat(P.woodDark || VIKING.leather, { roughness: 0.9 }),
    wood: mat(P.wood || VIKING.wood, { roughness: 0.9 }),
    woodDark: mat(P.woodDark || VIKING.leather, { roughness: 0.9 }),
    skin: mat(VIKING.skin, { roughness: 0.85 }),
    fur: mat(VIKING.fur, { roughness: 0.95 }),
    furDark: mat(VIKING.furDark, { roughness: 0.95 }),
    hair: mat(VIKING.hair, { roughness: 0.95 }),
    hairRed: mat(VIKING.hairRed, { roughness: 0.95 }),
    hairGrey: mat(VIKING.hairGrey, { roughness: 0.95 }),
    hairBlond: mat(VIKING.hairBlond, { roughness: 0.95 }),
    green: mat(VIKING.green, { roughness: 0.95 }),
    greenLight: mat(VIKING.greenLight, { roughness: 0.95 }),
    greenDouble: mat(VIKING.green, { roughness: 0.95, side: THREE.DoubleSide }),
    rope: mat(VIKING.rope, { roughness: 0.95 }),
    stone: mat(P.stone || VIKING.stone, { roughness: 0.95 }),
    dark: mat(VIKING.dark, { roughness: 0.95 }),
    string: mat(0xd8c8a0, { roughness: 0.8 }),
    glowGold: mat(0xffd88a, { emissive: 0xffaa33, emissiveIntensity: 2.0, roughness: 0.4 }),
    capeCloth: mat(VIKING.cloth, { roughness: 0.92, side: THREE.DoubleSide }),
    capeGold: mat(VIKING.gold, { metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide }),
  };
}

// opts de buildHumanoid aux couleurs viking (surchargeables par builder).
function vikingHumanoidOpts(over = {}) {
  return {
    cloth: VIKING.cloth, clothDark: CLOTH_DARK,
    metal: VIKING.iron, metalDark: VIKING.ironDark,
    leather: VIKING.leather, skin: VIKING.skin,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
    ...over,
  };
}

// ---------- add-ons réutilisables (repères locales du rig humanoid : coffre
// centré y=0.20 dans l'espace torse, face avant z≈0.095, épaules y=0.30,
// pivot tête y=0.40 ; crâne r=0.105 en (0,0.08,0) dans l'espace tête) ----------

// Col de fourrure crème (toutes les planches J1/J2) : anneau + touffes.
function furCollar(M, torso, { y = 0.335, r = 0.135, tufts = 8, scale = 1 } = {}) {
  const g = grp(0, y, 0, torso);
  const ring = tor(r * scale, 0.042 * scale, M.fur, 0, 0, 0, g, 6, 12);
  ring.rotation.x = Math.PI / 2;      // anneau horizontal autour du cou
  ring.scale.y = 0.8;                 // ovale : plus large (X) que profond (Z)
  for (let i = 0; i < tufts; i++) {
    const a = (i / tufts) * Math.PI * 2;
    const t = sp(0.038 * scale, i % 2 ? M.fur : M.furDark,
      Math.cos(a) * r * scale, (i % 2 ? 0.012 : -0.008), Math.sin(a) * r * scale * 0.8, g, 6);
    t.scale.y = 0.7;
  }
  return g;
}

// Liseré d'or du bas de tunique + col en V (knotwork simplifié des planches).
function goldHem(M, torso, { y = 0.055, w = 0.315, d = 0.205 } = {}) {
  bx(w, 0.022, d, M.gold, 0, y, 0, torso);
  const vL = bx(0.02, 0.10, 0.02, M.gold, -0.045, 0.30, 0.098, torso);
  vL.rotation.z = 0.5;
  const vR = bx(0.02, 0.10, 0.02, M.gold, 0.045, 0.30, 0.098, torso);
  vR.rotation.z = -0.5;
}

// Cape simple sur pivot aux épaules (animée par l'overlay de chaque builder).
function simpleCape(M, torso, { w = 0.30, h = 0.46, y = 0.34, z = -0.10 } = {}) {
  const pivot = grp(0, y, z, torso);
  pivot.rotation.x = 0.15;
  bx(w, h, 0.02, M.capeCloth, 0, -h / 2, -0.02, pivot);
  bx(w + 0.02, 0.03, 0.025, M.capeGold, 0, -h + 0.015, -0.02, pivot);
  return pivot;
}

// Bouclier rond viking (J12/J18) : field bleu à lattes, jante or, knotwork or
// en S, bosse de fer à chapeau or. Attaché au poignet gauche ; l'overlay fixe
// le coude gauche vers -0,55 (le rig de base ne connaît pas ce bouclier custom).
function vikingShield(M, parent, { r = 0.21 } = {}) {
  const g = grp(0, 0, 0.06, parent);
  const face = cy(r, r, 0.028, 12, M.cloth, 0, 0, 0, g);
  face.rotation.x = Math.PI / 2;                 // disque face +Z
  bx(r * 1.7, 0.012, 0.010, M.clothDark, 0, r * 0.35, 0.016, g);   // lattes
  bx(r * 1.7, 0.012, 0.010, M.clothDark, 0, -r * 0.35, 0.016, g);
  tor(r, 0.016, M.gold, 0, 0, 0, g, 6, 16);      // jante or (plan XY, face +Z)
  const boss = sp(0.05, M.iron, 0, 0, 0.028, g, 8);
  boss.scale.z = 0.7;                            // bosse de fer
  sp(0.022, M.gold, 0, 0, 0.055, g, 6);          // chapeau de bosse or
  // knotwork « serpent » simplifié : cubes or en S sur le field
  const k1 = bx(0.05, 0.016, 0.012, M.gold, -0.06, 0.07, 0.018, g); k1.rotation.z = 0.6;
  const k2 = bx(0.05, 0.016, 0.012, M.gold, 0.0, 0.10, 0.018, g); k2.rotation.z = -0.6;
  const k3 = bx(0.05, 0.016, 0.012, M.gold, 0.06, 0.05, 0.018, g); k3.rotation.z = 0.6;
  const k4 = bx(0.05, 0.016, 0.012, M.gold, 0.02, -0.08, 0.018, g); k4.rotation.z = -0.5;
  return g;
}

// Cotte de mailles suggérée : jupe évasée à la taille + manches + aventail.
function mailSkirt(M, torso) {
  cy(0.17, 0.20, 0.20, 8, M.ironDark, 0, -0.045, 0, torso);
}
function mailSleeves(M, P) {
  for (const sh of [P.armL, P.armR]) cy(0.060, 0.062, 0.17, 8, M.ironDark, 0, -0.10, 0, sh);
  for (const el of [P.elbowL, P.elbowR]) cy(0.054, 0.057, 0.15, 8, M.ironDark, 0, -0.09, 0, el);
}
function mailAventail(M, torso) {
  cy(0.085, 0.125, 0.09, 8, M.ironDark, 0, 0.335, -0.005, torso);
}

// Barbe (menton + pointe + moustache) sur le pivot tête.
function beard(M, head, matHair, { y = -0.005, z = 0.095, w = 0.09, h = 0.055, len = 0.09 } = {}) {
  bx(w, h, 0.035, matHair, 0, y, z, head);
  const tip = cn(w * 0.32, len, 5, matHair, 0, y - h * 0.5 - len * 0.4, z + 0.005, head);
  tip.rotation.x = Math.PI;
  bx(w * 0.8, 0.014, 0.02, matHair, 0, y + h * 0.75, z + 0.012, head);
}

// Calotte de cheveux (+ queue de cheval / tresses optionnelles).
function hairCap(M, head, matHair, { ponytail = false, braids = false } = {}) {
  const cap = sp(0.112, matHair, 0, 0.10, -0.03, head);
  cap.scale.set(1, 0.75, 0.9);        // dégage le visage (yeux à z=0.095)
  if (ponytail) {
    const t = cn(0.03, 0.16, 5, matHair, 0, 0.10, -0.13, head);
    t.rotation.x = -0.9;
  }
  if (braids) {
    bx(0.025, 0.16, 0.025, matHair, -0.075, -0.02, 0.06, head);
    bx(0.025, 0.16, 0.025, matHair, 0.075, -0.02, 0.06, head);
  }
}

// Heaume à ailes : bandeau + dôme + ailerons aplatis (or pour le Jarl,
// blanc plume pour la valkyrie) + nasal.
function wingedHelm(M, head, { wingMat, bandMat, domeMat, span = 0.15 } = {}) {
  cy(0.115, 0.12, 0.05, 8, bandMat || M.gold, 0, 0.135, 0, head);
  const dome = sp(0.108, domeMat || M.iron, 0, 0.15, -0.01, head);
  dome.scale.y = 0.7;
  for (const s of [-1, 1]) {
    const w = cn(0.035, span, 4, wingMat || M.gold, s * 0.13, 0.19, -0.02, head);
    w.rotation.z = -s * 0.9;
    w.scale.z = 0.45;                 // ailerons aplatis (plumes)
    const w2 = cn(0.022, span * 0.7, 4, wingMat || M.gold, s * 0.16, 0.15, -0.03, head);
    w2.rotation.z = -s * 1.15;
    w2.scale.z = 0.45;
  }
  bx(0.02, 0.05, 0.02, bandMat || M.gold, 0, 0.10, 0.10, head);   // nasal
}

// =====================================================================
// J11 — THRALL (worker) : outil (hache de bûcheron), haillons, pas d'armure.
// Fagot de bûches sur le dos + col de fourrure. Attaque = coupe de bois.
// =====================================================================
export function buildThrall(ctx) {
  const M = vikingMats(ctx);
  // Haillons : bleu de clan DÉLAVÉ (×0,62) + ceinture de corde (écart assumé vs
  // J11, tunique pleine — mandat « haillons »).
  const ragHex = new THREE.Color(VIKING.cloth).multiplyScalar(0.62).getHex();
  const built = buildHumanoid(ctx, vikingHumanoidOpts({
    cloth: ragHex,
    clothDark: new THREE.Color(ragHex).multiplyScalar(0.8).getHex(),
  }));
  const P = built.parts;
  furCollar(M, P.torso, { scale: 0.9 });
  const belt = tor(0.17, 0.014, M.rope, 0, 0.03, 0, P.torso, 5, 12);
  belt.rotation.x = Math.PI / 2;
  belt.scale.y = 0.75;
  // fagot de bois sur le dos (J11) : 3 bûches + 2 sangles cuir
  const bundle = grp(0, 0.22, -0.17, P.torso);
  for (let i = 0; i < 3; i++) {
    const log = cy(0.042, 0.042, 0.52, 6, M.wood, (i - 1) * 0.075, 0, 0, bundle);
    log.rotation.z = (i - 1) * 0.12;
  }
  bx(0.24, 0.03, 0.03, M.leather, 0, 0.14, 0, bundle);
  bx(0.24, 0.03, 0.03, M.leather, 0, -0.12, 0, bundle);
  // hache de bûcheron (outil visible) dans la main droite — parts.weapon
  const axe = grp(0, 0, 0, P.handR);
  cy(0.018, 0.018, 0.62, 6, M.wood, 0, 0.16, 0, axe);            // manche (+Y)
  bx(0.05, 0.05, 0.05, M.ironDark, 0, 0.44, 0, axe);             // œil
  const blade = bx(0.14, 0.11, 0.025, M.iron, 0.09, 0.44, 0, axe);
  blade.rotation.z = -0.25;
  const edge = cn(0.055, 0.09, 4, M.iron, 0.165, 0.425, 0, axe);
  edge.rotation.z = -Math.PI / 2;
  edge.scale.z = 0.35;                                           // tranchant
  P.weapon = axe;
  // overlay : port bas de l'outil + coupe de bois (pas une frappe de mêlée)
  const REST = { shX: -0.10, shZ: 0.10, elX: -0.50, wX: 0.35 };
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    const st = rec._vkThrall || (rec._vkThrall = {
      rShX: REST.shX, rShZ: REST.shZ, rElX: REST.elX, wX: REST.wX,
    });
    const direct = attacking && rec.swingTimer > 0;
    let tShX = REST.shX, tElX = REST.elX, tWX = REST.wX, twist = 0;
    if (direct) {
      const s = chopS(rec);
      tShX = REST.shX - s * 1.5;        // levée puis abattage de la hache
      tElX = REST.elX + s * 0.35;
      tWX = REST.wX - s * 0.9;
      twist = s * 0.20;
    }
    const a = direct ? 1 : Math.min(1, dt * 10);
    st.rShX += (tShX - st.rShX) * a;
    st.rElX += (tElX - st.rElX) * a;
    st.wX += (tWX - st.wX) * a;
    parts.armR.rotation.x = st.rShX;
    parts.armR.rotation.z = REST.shZ;
    parts.elbowR.rotation.x = st.rElX;
    axe.rotation.x = st.wX;
    if (twist) parts.torso.rotation.y += twist;
    bundle.rotation.x = Math.sin(time * 2 + e.id) * 0.03 + (moving ? 0.06 : 0);
  });
}

// =====================================================================
// J12 — BONDIR (levée à lance) : lance + bouclier rond + casque simple.
// opt 'spear' → animation d'estoc du rig humanoid ; bouclier rond viking
// custom main gauche. Écart vs J12 (headscarf) : mandat « casque simple ».
// =====================================================================
export function buildBondir(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({
    helmet: 'conical', weapon: 'spear',
  }));
  const P = built.parts;
  goldHem(M, P.torso);
  furCollar(M, P.torso, { scale: 0.85, y: 0.34 });
  const shield = vikingShield(M, P.handL);
  P.shield = shield;
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    // bras bouclier : coude maintenu à -0,55 (shield:'none' dans les opts →
    // le rig de base ramènerait le coude à -0,35) ; épaule laissée au rig de base.
    parts.elbowL.rotation.x = damp(parts.elbowL.rotation.x, -0.55, dt, 8);
    shield.rotation.z = Math.sin(time * 1.5 + e.id) * 0.03;
  });
}

// =====================================================================
// J13 — AXE_THROWER (ranged 7) : hache de JET à la main + 2 haches de
// réserve (main gauche). Attaque = LANCER (préparation bras arrière →
// fouetté avant), pas une frappe de mêlée.
// =====================================================================
export function buildAxeThrower(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({}));
  const P = built.parts;
  hairCap(M, P.head, M.hair, { ponytail: true });
  beard(M, P.head, M.hair, { len: 0.07 });
  furCollar(M, P.torso);
  goldHem(M, P.torso);
  cy(0.05, 0.054, 0.12, 6, M.leather, 0, -0.09, 0, P.elbowL);   // bracehers
  cy(0.05, 0.054, 0.12, 6, M.leather, 0, -0.09, 0, P.elbowR);
  // hache de jet (petite hache à manche court)
  function throwingAxe(parent, s = 1) {
    const g = grp(0, 0, 0, parent);
    cy(0.015 * s, 0.015 * s, 0.42 * s, 6, M.wood, 0, 0.12 * s, 0, g);
    bx(0.04 * s, 0.05 * s, 0.04 * s, M.ironDark, 0, 0.32 * s, 0, g);
    const bl = bx(0.11 * s, 0.09 * s, 0.02 * s, M.iron, 0.07 * s, 0.32 * s, 0, g);
    bl.rotation.z = -0.2;
    return g;
  }
  const axe = throwingAxe(P.handR, 1);
  const spare1 = throwingAxe(P.handL, 0.85);
  spare1.rotation.z = 0.5; spare1.position.y = 0.02;
  const spare2 = throwingAxe(P.handL, 0.85);
  spare2.rotation.z = -0.3; spare2.position.set(-0.03, -0.04, 0);
  P.weapon = axe;
  const REST = { shX: -0.20, shZ: 0.15, elX: -0.60, wX: 0.40 };
  const REST_L = { shX: -0.30, shZ: -0.10, elX: -0.70 };
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    const st = rec._vkAxeThrower || (rec._vkAxeThrower = {
      rShX: REST.shX, rShZ: REST.shZ, rElX: REST.elX, wX: REST.wX,
      lShX: REST_L.shX, lShZ: REST_L.shZ, lElX: REST_L.elX,
    });
    const direct = attacking && rec.swingTimer > 0;
    let tShX = REST.shX, tShZ = REST.shZ, tElX = REST.elX, tWX = REST.wX;
    let tLShX = REST_L.shX, tLElX = REST_L.elX, twist = 0;
    if (direct) {
      const { wind, rel } = throwPhases(rec);
      tShX = REST.shX + wind * 1.5 - rel * 2.7;   // bras arrière puis fouetté avant
      tShZ = REST.shZ + wind * 0.35;
      tElX = REST.elX + wind * 0.5 - rel * 0.3;
      tWX = REST.wX + wind * 0.8 - rel * 1.6;     // la hache suit le fouetté
      tLShX = REST_L.shX - wind * 0.4 + rel * 0.3; // les réserves contrebalancent
      tLElX = REST_L.elX + wind * 0.2;
      twist = wind * 0.35 - rel * 0.5;            // torsion du buste
    }
    const a = direct ? 1 : Math.min(1, dt * 8);
    st.rShX += (tShX - st.rShX) * a; st.rShZ += (tShZ - st.rShZ) * a;
    st.rElX += (tElX - st.rElX) * a; st.wX += (tWX - st.wX) * a;
    st.lShX += (tLShX - st.lShX) * a; st.lElX += (tLElX - st.lElX) * a;
    parts.armR.rotation.x = st.rShX; parts.armR.rotation.z = st.rShZ;
    parts.elbowR.rotation.x = st.rElX;
    parts.armL.rotation.x = st.lShX; parts.armL.rotation.z = REST_L.shZ;
    parts.elbowL.rotation.x = st.lElX;
    axe.rotation.x = st.wX;
    if (twist) parts.torso.rotation.y += twist;
  });
}

// =====================================================================
// J14 — ARCHER (ranged 15) : arc + carquois + col/cape de fourrure, tête
// nue blonde. opt 'bow' → animation de TIR (armé → décoche) du rig humanoid.
// =====================================================================
export function buildArcher(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({ weapon: 'bow', quiver: true }));
  const P = built.parts;
  hairCap(M, P.head, M.hairBlond, { braids: true });
  furCollar(M, P.torso);
  goldHem(M, P.torso);
  // cape de fourrure courte sur le dos (pivot animé par l'overlay)
  const cape = grp(0, 0.33, -0.10, P.torso);
  cape.rotation.x = 0.18;
  bx(0.30, 0.34, 0.025, M.fur, 0, -0.17, -0.02, cape);
  for (let i = 0; i < 5; i++) {                 // bord inférieur en touffes
    const t = sp(0.035, i % 2 ? M.fur : M.furDark, (i - 2) * 0.065, -0.34, -0.02, cape, 6);
    t.scale.y = 0.8;
  }
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    cape.rotation.x = 0.18 + (moving ? 0.25 : 0) + Math.sin(time * 2.2 + e.id) * 0.04;
    cape.rotation.z = Math.sin(time * 1.6 + e.id) * 0.03;
  });
}

// =====================================================================
// J15 — SEAXMAN (ranged 6) : SEAX (long couteau) de jet main droite +
// 3 javelines main gauche, large mantule de fourrure. Attaque = LANCER
// du seax (mandat) — vikings.json déclare projectile 'spear' (écart signalé
// en tête de fichier).
// =====================================================================
export function buildSeaxman(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({}));
  const P = built.parts;
  hairCap(M, P.head, M.hair, { ponytail: true });       // topknot (J15)
  beard(M, P.head, M.hair, { len: 0.08 });
  furCollar(M, P.torso, { r: 0.16, scale: 1.15, tufts: 10 });  // large mantule
  const padL = sp(0.09, M.fur, -0.19, 0.33, 0, P.torso); padL.scale.set(1, 0.7, 1);
  const padR = sp(0.09, M.fur, 0.19, 0.33, 0, P.torso); padR.scale.set(1, 0.7, 1);
  goldHem(M, P.torso);
  bx(0.10, 0.09, 0.05, M.leather, 0.13, 0.0, 0.10, P.torso);   // besace
  // SEAX (long couteau à lame large) main droite — parts.weapon
  const seax = grp(0, 0, 0, P.handR);
  cy(0.016, 0.016, 0.10, 6, M.leather, 0, 0, 0, seax);         // poignée
  bx(0.045, 0.03, 0.035, M.ironDark, 0, 0.06, 0, seax);        // garde
  bx(0.038, 0.34, 0.012, M.iron, 0, 0.25, 0, seax);            // lame
  const tip = cn(0.024, 0.08, 4, M.iron, 0, 0.45, 0, seax);
  tip.scale.z = 0.35;                                          // pointe
  // 3 javelines dans la main gauche (J15)
  for (let i = 0; i < 3; i++) {
    const j = grp((i - 1) * 0.025, 0, (i % 2) * 0.02 - 0.01, P.handL);
    j.rotation.z = (i - 1) * 0.12;
    cy(0.010, 0.010, 0.85, 5, M.wood, 0, 0.30, 0, j);
    cn(0.018, 0.07, 4, M.iron, 0, 0.75, 0, j);
  }
  P.weapon = seax;
  const REST = { shX: -0.25, shZ: 0.15, elX: -0.55, wX: 0.30 };
  const REST_L = { shX: -0.35, shZ: -0.15, elX: -0.75 };
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    const st = rec._vkSeaxman || (rec._vkSeaxman = {
      rShX: REST.shX, rShZ: REST.shZ, rElX: REST.elX, wX: REST.wX,
      lShX: REST_L.shX, lShZ: REST_L.shZ, lElX: REST_L.elX,
    });
    const direct = attacking && rec.swingTimer > 0;
    let tShX = REST.shX, tShZ = REST.shZ, tElX = REST.elX, tWX = REST.wX;
    let tLShX = REST_L.shX, tLElX = REST_L.elX, twist = 0;
    if (direct) {
      const { wind, rel } = throwPhases(rec);
      tShX = REST.shX + wind * 1.2 - rel * 2.3;   // lancer du seax (fouetté)
      tShZ = REST.shZ + wind * 0.30;
      tElX = REST.elX + wind * 0.45 - rel * 0.25;
      tWX = REST.wX + wind * 0.7 - rel * 1.5;
      tLShX = REST_L.shX - wind * 0.3 + rel * 0.25;
      twist = wind * 0.30 - rel * 0.45;
    }
    const a = direct ? 1 : Math.min(1, dt * 8);
    st.rShX += (tShX - st.rShX) * a; st.rShZ += (tShZ - st.rShZ) * a;
    st.rElX += (tElX - st.rElX) * a; st.wX += (tWX - st.wX) * a;
    st.lShX += (tLShX - st.lShX) * a; st.lElX += (tLElX - st.lElX) * a;
    parts.armR.rotation.x = st.rShX; parts.armR.rotation.z = st.rShZ;
    parts.elbowR.rotation.x = st.rElX;
    parts.armL.rotation.x = st.lShX; parts.armL.rotation.z = REST_L.shZ;
    parts.elbowL.rotation.x = st.lElX;
    seax.rotation.x = st.wX;
    if (twist) parts.torso.rotation.y += twist;
  });
}

// =====================================================================
// J16 — RANGER (ranged 13, stealth, detector) : capuche + cape mixte
// fourrure/branchages vert mousse + arc + carquois. Silhouette de guetteur
// (léger en avant à l'arrêt, tête qui scrute). opt 'bow' → animation de TIR.
// =====================================================================
export function buildRanger(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({ weapon: 'bow', quiver: true }));
  const P = built.parts;
  // capuche : cône ouvert sur le devant (thetaStart/Length) pour laisser le visage
  const hood = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.26, 8, 1, true, 0.7, Math.PI * 2 - 1.4),
    M.greenDouble);
  hood.position.set(0, 0.13, -0.01);
  hood.castShadow = true;
  hood.receiveShadow = true;
  P.head.add(hood);
  // capelet d'épaules vert + cape de branchages sur le dos (pivot animé)
  cy(0.16, 0.20, 0.10, 8, M.green, 0, 0.30, 0, P.torso);
  const cape = grp(0, 0.32, -0.11, P.torso);
  cape.rotation.x = 0.20;
  bx(0.32, 0.40, 0.025, M.green, 0, -0.20, -0.02, cape);
  for (let i = 0; i < 6; i++) {                 // pointes de sapin vers le bas
    const t = cn(0.03, 0.14, 4, i % 2 ? M.greenLight : M.green,
      (i - 2.5) * 0.06, -0.44, -0.02, cape);
    t.rotation.x = Math.PI;
  }
  for (const s of [-1, 1]) {                    // branchages sur les épaules
    const b = cn(0.035, 0.16, 4, M.greenLight, s * 0.17, 0.36, -0.02, P.torso);
    b.rotation.z = -s * 0.5;
  }
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    cape.rotation.x = 0.20 + (moving ? 0.25 : 0) + Math.sin(time * 2.0 + e.id) * 0.04;
    if (!moving && !attacking) {
      parts.torso.rotation.x += 0.07;                       // posture de guetteur
      parts.head.rotation.y = Math.sin(time * 0.7 + e.id) * 0.25; // scrute l'horizon
    }
  });
}

// =====================================================================
// J17 — WAR_HOUNDS (beast) : MEUTE de 2 chiens de guerre quadrupèdes bas
// articulés (legFL/legFR/legBL/legBR — PAS un humanoïde), museau, queue,
// harnais aux couleurs d'équipe (teamCol, mandat). Trottinement indexé sur
// la distance (pattern knight.js) ; attaque = bond en avant gueule ouverte.
// =====================================================================
export function buildWarHounds(ctx) {
  const M = vikingMats(ctx);
  const teamHex = ctx.teamCol ? ctx.teamCol.getHex() : VIKING.cloth;
  const harnessMat = ctx.mat(teamHex, { roughness: 0.9 });
  const root = new THREE.Group();

  function dog(ox, oz, rotY) {
    const dogRoot = grp(ox, 0, oz, root);
    dogRoot.rotation.y = rotY;
    const body = grp(0, 0.40, 0, dogRoot);          // pivot bob/tangage
    bx(0.19, 0.19, 0.50, M.furDark, 0, 0, 0, body); // barillet
    sp(0.105, M.furDark, 0, 0.015, 0.25, body);     // poitrail
    sp(0.10, M.furDark, 0, 0.015, -0.25, body);     // hanches
    // harnais/couverture aux couleurs d'équipe + liseré et emblème or
    bx(0.21, 0.16, 0.30, harnessMat, 0, 0.02, -0.02, body);
    bx(0.215, 0.02, 0.31, M.gold, 0, -0.055, -0.02, body);
    bx(0.005, 0.05, 0.05, M.gold, -0.107, 0.02, -0.02, body);
    bx(0.005, 0.05, 0.05, M.gold, 0.107, 0.02, -0.02, body);
    // encolure + tête (pivots)
    const neck = grp(0, 0.07, 0.22, body);
    neck.rotation.x = -0.45;
    bx(0.09, 0.15, 0.11, M.furDark, 0, 0.05, 0.02, neck);
    const head = grp(0, 0.13, 0.05, neck);
    bx(0.10, 0.10, 0.13, M.furDark, 0, 0, 0.03, head);       // crâne
    bx(0.06, 0.055, 0.11, M.fur, 0, -0.025, 0.13, head);     // museau clair
    sp(0.016, M.dark, 0, -0.02, 0.19, head, 6);              // truffe
    for (const s of [-1, 1]) {
      const ear = cn(0.022, 0.06, 4, M.furDark, s * 0.035, 0.075, -0.01, head);
      ear.rotation.z = -s * 0.25;
      sp(0.011, M.dark, s * 0.032, 0.025, 0.085, head, 6);   // yeux
    }
    // queue (pivot)
    const tail = grp(0, 0.05, -0.26, body);
    tail.rotation.x = 0.6;
    const tm = cn(0.028, 0.24, 5, M.furDark, 0, -0.11, 0, tail);
    tm.rotation.x = Math.PI;
    // jambes articulées (hanche + genou), attachées au root (pas au body)
    function leg(x, z) {
      const hip = grp(x, 0.38, z, dogRoot);
      bx(0.05, 0.20, 0.06, M.furDark, 0, -0.10, 0, hip);
      const knee = grp(0, -0.20, 0, hip);
      bx(0.042, 0.15, 0.05, M.fur, 0, -0.075, 0, knee);
      bx(0.05, 0.035, 0.08, M.dark, 0, -0.155, 0.015, knee);  // patte
      return { hip, knee };
    }
    return {
      body, neck, head, tail,
      legFL: leg(-0.07, 0.18), legFR: leg(0.07, 0.18),
      legBL: leg(-0.07, -0.18), legBR: leg(0.07, -0.18),
    };
  }
  const dogA = dog(-0.15, 0.08, 0.06);    // chien de tête (légèrement devant)
  const dogB = dog(0.17, -0.10, -0.08);
  // parts : contrat quadrupède (branche beast d'entities.js) — chien de tête
  const parts = {
    legFL: dogA.legFL.hip, legFR: dogA.legFR.hip,
    legBL: dogA.legBL.hip, legBR: dogA.legBR.hip,
    head: dogA.head, tail: dogA.tail, torso: dogA.body,
  };

  // Trottinement indexé sur la DISTANCE (pattern knight.js) : paires
  // diagonales décalées d'un demi-cycle, genoux pliés sur la phase de vol.
  const STRIDE = 1.5; // mètres monde par cycle (post-échelle)
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._vkHounds || (rec._vkHounds = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0,
    });
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dist = Math.hypot(px - st.lx, pz - st.lz);
    st.lx = px; st.lz = pz;
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 6);
    const speedN = Math.min(1.3, st.spd / 4.6);
    if (moving && dist > 1e-5) st.phase = (st.phase + dist / STRIDE) % 1;
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 8);
    const b = st.blend;
    const dogs = [[dogA, 0], [dogB, 0.5]];
    for (const [d, off] of dogs) {
      const p = (st.phase + off) * Math.PI * 2;
      const sA = Math.sin(p) * 0.7 * b, sB = Math.sin(p + Math.PI) * 0.7 * b;
      d.legFL.hip.rotation.x = sA; d.legBR.hip.rotation.x = sA * 0.9;
      d.legFR.hip.rotation.x = sB; d.legBL.hip.rotation.x = sB * 0.9;
      d.legFL.knee.rotation.x = Math.max(0, Math.sin(p + 1.2)) * 0.8 * b;
      d.legBR.knee.rotation.x = Math.max(0, Math.sin(p + 1.2)) * 0.7 * b;
      d.legFR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.2)) * 0.8 * b;
      d.legBL.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.2)) * 0.7 * b;
      const bob = Math.abs(Math.sin(p)) * 0.035 * b;
      d.body.position.y = 0.40 + bob + (1 - b) * Math.sin(time * 1.8 + e.id + off * 6) * 0.006;
      d.body.rotation.x = Math.sin(p * 2) * 0.04 * b + speedN * 0.06;
      d.neck.rotation.x = -0.45 + Math.sin(p + 0.5) * 0.08 * b - speedN * 0.10;
      d.head.rotation.x = Math.sin(p + 1.0) * 0.05 * b;
      d.tail.rotation.z = Math.sin(time * 3 + e.id + off * 4) * 0.25;
      d.tail.rotation.x = 0.6 + speedN * 0.3;
      // attaque : bond en avant, tête projetée, antérieurs tendus
      if (attacking && rec.swingTimer > 0) {
        const s = chopS(rec);
        d.body.rotation.x += s * 0.18;
        d.neck.rotation.x -= s * 0.55;
        d.head.rotation.x -= s * 0.25;
        d.legFL.hip.rotation.x -= s * 0.7;
        d.legFR.hip.rotation.x -= s * 0.7;
        d.tail.rotation.x -= s * 0.4;
      }
    }
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// J18 — HIRDMAN (heavy) : épée + bouclier rond + heaume à nasal (opt
// 'conical') + cotte de mailles + cape bleue à liseré or + col de fourrure.
// opt 'sword' → animation de frappe du rig humanoid.
// =====================================================================
export function buildHirdman(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({
    helmet: 'conical', weapon: 'sword',
  }));
  const P = built.parts;
  mailSkirt(M, P.torso);
  mailSleeves(M, P);
  mailAventail(M, P.torso);
  furCollar(M, P.torso, { y: 0.35, scale: 0.95 });
  beard(M, P.head, M.hair, { len: 0.08 });
  const cape = simpleCape(M, P.torso, { w: 0.32, h: 0.50 });
  const shield = vikingShield(M, P.handL);
  P.shield = shield;
  sp(0.02, M.gold, 0, -0.055, 0, P.weapon, 6);   // pommeau or (P.weapon = poignet R)
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    parts.elbowL.rotation.x = damp(parts.elbowL.rotation.x, -0.55, dt, 8);
    cape.rotation.x = 0.15 + (moving ? 0.30 : 0) + Math.sin(time * 2.1 + e.id) * 0.05;
    cape.rotation.z = Math.sin(time * 1.4 + e.id) * 0.04;
  });
}

// =====================================================================
// J19 — PIERRIER (siege 20) : machine de jet de pierres LÉGÈRE (~1,2 m long /
// ~1,0 m haut à l'échelle 1, plus petite que le mangonel de siegeEngines.js) :
// châssis bois en A sur 4 petites roues à rayons, bras à cuiller + pierre,
// corde de rappel dynamique vers treuil arrière, caisse à pierres, fanion
// bleu/or. Chorégraphie de tir complète (horloge interne sur front montant
// d'attacking) — pattern siegeEngines.js recopié ici SANS modifier ce fichier.
// =====================================================================
export function buildPierrier(ctx) {
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const frame = grp(0, 0, 0, root);   // châssis : roulis/tangage/recul animés ici

  // châssis roulant : 2 longerons + 3 traverses + essieux + 4 roues R=0.16
  bx(0.08, 0.10, 1.15, M.wood, -0.20, 0.30, 0, frame);
  bx(0.08, 0.10, 1.15, M.wood, 0.20, 0.30, 0, frame);
  for (const z of [-0.45, 0, 0.45]) bx(0.48, 0.06, 0.08, M.woodDark, 0, 0.35, z, frame);
  bx(0.90, 0.06, 0.06, M.woodDark, 0, 0.17, -0.42, frame);
  bx(0.90, 0.06, 0.06, M.woodDark, 0, 0.17, 0.42, frame);
  const wheelFL = spokedWheel(0.16, 0.07, M.wood, M.ironDark, -0.32, 0.16, 0.42, frame);
  const wheelFR = spokedWheel(0.16, 0.07, M.wood, M.ironDark, 0.32, 0.16, 0.42, frame);
  const wheelBL = spokedWheel(0.16, 0.07, M.wood, M.ironDark, -0.32, 0.16, -0.42, frame);
  const wheelBR = spokedWheel(0.16, 0.07, M.wood, M.ironDark, 0.32, 0.16, -0.42, frame);

  // structure en A + palier de pivot
  const APEX_Y = 0.92, APEX_Z = -0.08;
  for (const s of [-1, 1]) {
    tube(s * 0.20, 0.36, 0.30, s * 0.20, APEX_Y, APEX_Z, 0.035, M.wood, frame);   // jambe avant
    tube(s * 0.20, 0.36, -0.46, s * 0.20, APEX_Y, APEX_Z, 0.035, M.wood, frame);  // jambe arrière
    bx(0.06, 0.08, 0.09, M.ironDark, s * 0.20, APEX_Y, APEX_Z, frame);            // palier fer
  }
  tube(-0.20, APEX_Y, APEX_Z, 0.20, APEX_Y, APEX_Z, 0.04, M.woodDark, frame);
  const armAxle = cy(0.035, 0.035, 0.48, 8, M.ironDark, 0, APEX_Y, APEX_Z, frame);
  armAxle.rotation.z = Math.PI / 2;

  // bras (parts.arm) : long brin +Z (cuiller), court brin -Z (corde de rappel)
  const ARM_LONG = 0.95;
  const ARMED = 0.75, RELEASED = -1.05;   // rotation.x : + = brin long vers le bas
  const arm = grp(0, APEX_Y, APEX_Z, frame);
  bx(0.06, 0.07, 1.10, M.wood, 0, 0, 0.40, arm);      // brin long (z -0.15..0.95)
  bx(0.05, 0.06, 0.34, M.wood, 0, 0, -0.30, arm);     // brin court
  for (const z of [-0.30, 0.20, 0.70]) bx(0.07, 0.08, 0.04, M.ironDark, 0, 0, z, arm);
  arm.rotation.x = ARMED;

  // cuiller + pierre (parts.sling, pendule springé comme le mangonel)
  const sling = grp(0, 0, ARM_LONG, arm);
  cy(0.10, 0.07, 0.08, 8, M.woodDark, 0, -0.06, 0, sling);
  const cupRim = tor(0.10, 0.012, M.ironDark, 0, -0.025, 0, sling, 4, 10);
  cupRim.rotation.x = Math.PI / 2;
  const stone = sp(0.075, M.stone, 0, 0.0, 0, sling, 8);
  sling.rotation.x = -ARMED;

  // treuil arrière + corde de rappel dynamique
  const winch = grp(0, 0.30, -0.58, frame);
  const drum = cy(0.06, 0.06, 0.30, 8, M.woodDark, 0, 0, 0, winch); drum.rotation.z = Math.PI / 2;
  const coil = cy(0.07, 0.07, 0.20, 8, M.rope, 0, 0, 0, winch); coil.rotation.z = Math.PI / 2;
  const wAxle = cy(0.015, 0.015, 0.44, 6, M.ironDark, 0, 0, 0, winch); wAxle.rotation.z = Math.PI / 2;
  bx(0.02, 0.12, 0.02, M.ironDark, 0.24, 0.05, 0, winch);          // manivelle
  for (const s of [-1, 1]) bx(0.05, 0.14, 0.06, M.wood, s * 0.19, 0.24, -0.58, frame);
  const recall = dynRope(0.012, M.rope, frame);

  // caisse à pierres (J19) fixée au châssis
  const crate = grp(0.34, 0.42, -0.30, frame);
  bx(0.22, 0.16, 0.22, M.wood, 0, 0, 0, crate);
  bx(0.23, 0.02, 0.23, M.woodDark, 0, 0.09, 0, crate);
  sp(0.05, M.stone, -0.04, 0.11, 0.03, crate, 6);
  sp(0.045, M.stone, 0.05, 0.11, -0.04, crate, 6);
  sp(0.04, M.stone, 0.0, 0.11, 0.06, crate, 6);

  // fanion bleu/or (parts.banner) sur hampe arrière
  cy(0.012, 0.012, 0.55, 5, M.woodDark, -0.20, 0.62, -0.46, frame);
  const banner = grp(-0.20, 0.86, -0.46, frame);
  bx(0.16, 0.10, 0.012, M.capeCloth, 0.08, -0.05, 0, banner);
  bx(0.17, 0.02, 0.014, M.capeGold, 0.08, -0.10, 0, banner);
  bx(0.04, 0.04, 0.014, M.capeGold, 0.08, -0.05, 0.002, banner);

  const parts = {
    arm, sling,
    wheelFL: wheelFL.roll, wheelFR: wheelFR.roll,
    wheelBL: wheelBL.roll, wheelBR: wheelBR.roll,
    frame, winch, banner,
  };

  // Chorégraphie de tir (horloge interne déclenchée au front montant de
  // `attacking`) : tension treuil (0–0,12 s) → fouetté armée→relâchée
  // (0,12–0,32 s, accélération en u²) → rebond sur butée (0,32–0,44 s) →
  // ré-armement treuil (0,44–1,6 s, smoothstep).
  const T_TOTAL = 1.6;
  function armAt(t) {
    if (t < 0.12) return ARMED + 0.08 * (t / 0.12);
    if (t < 0.32) { const u = (t - 0.12) / 0.20; return lerp(ARMED + 0.08, RELEASED, u * u); }
    if (t < 0.44) return RELEASED - 0.06 * Math.sin(Math.PI * (t - 0.32) / 0.12);
    const u = Math.min(1, (t - 0.44) / (T_TOTAL - 0.44));
    return lerp(RELEASED, ARMED, smooth01(u));
  }
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._vkPierrier || (rec._vkPierrier = {
      lx: rec.group.position.x, lz: rec.group.position.z,
      blend: 0, spd: 0, rollPhase: (e.id * 0.37) % 1,
      arm: ARMED, prevArm: ARMED, armVel: 0,
      fireT: -1, wasAttacking: false,
      sling: -ARMED, slingVel: 0, recoil: 0, winchSpin: 0,
    });
    if (attacking && !st.wasAttacking && st.fireT < 0) st.fireT = 0;
    st.wasAttacking = attacking;
    if (st.fireT >= 0) {
      st.fireT += dt;
      if (st.fireT >= T_TOTAL) st.fireT = -1;
    }
    if (st.fireT >= 0) st.arm = armAt(st.fireT);
    else st.arm += (ARMED - st.arm) * Math.min(1, dt * 4);
    st.armVel = clamp((st.arm - st.prevArm) / Math.max(dt, 1e-4), -30, 30);
    st.prevArm = st.arm;
    arm.rotation.x = st.arm;
    // cuiller : pendule amorti (cible = verticale monde + balancement idle)
    const slingTarget = -st.arm + Math.sin(time * 1.2 + e.id) * 0.05;
    st.slingVel += (slingTarget - st.sling) * 60 * dt;
    st.slingVel *= Math.exp(-7 * dt);
    st.slingVel = clamp(st.slingVel, -25, 25);
    st.sling = clamp(st.sling + st.slingVel * dt, -1.6, 2.8);
    sling.rotation.x = st.sling;
    // pierre : visible à l'armé/ré-armement, partie pendant le vol
    stone.visible = !(st.fireT >= 0.12 && st.fireT < 0.9);
    // roues indexées sur la distance parcourue (pattern knight.js/siegeEngines.js)
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dx = px - st.lx, dz = pz - st.lz;
    st.lx = px; st.lz = pz;
    const dist = Math.hypot(dx, dz);
    const scale = rec.baseScale || rec.group.scale.x || 1;
    if (moving && dist > 1e-5) {
      const facing = rec.group.rotation.y;
      const signed = dx * Math.sin(facing) + dz * Math.cos(facing); // + = vers l'avant
      const spin = signed / (0.16 * scale);
      wheelFL.roll.rotation.x += spin; wheelFR.roll.rotation.x += spin;
      wheelBL.roll.rotation.x += spin; wheelBR.roll.rotation.x += spin;
      st.rollPhase = (st.rollPhase + dist / (1.6 * scale)) % 1;
    }
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 5);
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 6);
    const b = st.blend, rp = st.rollPhase * Math.PI * 2;
    const recoilTarget = st.fireT >= 0 ? clamp(-st.armVel * 0.006, 0, 0.05) : 0;
    st.recoil += (recoilTarget - st.recoil) * Math.min(1, dt * 8);
    frame.rotation.z = Math.sin(rp) * 0.03 * b;
    frame.rotation.x = Math.sin(rp * 2) * 0.018 * b + st.recoil;
    if (st.fireT >= 0.44) st.winchSpin -= dt * 9;   // treuil pendant le ré-armement
    winch.rotation.x = st.winchSpin;
    // corde de rappel dynamique : treuil → attache du brin court
    // point local bras (0, -0.02, -0.30) projeté dans l'espace châssis
    const cs = Math.cos(st.arm), sn = Math.sin(st.arm);
    const ay = APEX_Y + (-0.02 * cs + 0.30 * sn);
    const az = APEX_Z + (-0.02 * sn - 0.30 * cs);
    setRope(recall, 0, 0.30, -0.58, 0, ay, az);
    banner.rotation.y = Math.sin(time * 2.2 + e.id) * 0.3;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// J21 — VOLVA (detector, ranged 10) : bâton de voyante orné (tête de dragon
// sculptée + pendeloques + lueur), manteau de fourrure, long manteau bleu à
// liseré or, amulettes, PAS de casque. Attaque = sort (bâton levé, lueur qui
// flare) — animation de TIR, pas de mêlée.
// =====================================================================
export function buildVolva(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({}));
  const P = built.parts;
  hairCap(M, P.head, M.hairGrey, { braids: true });
  furCollar(M, P.torso, { r: 0.15, scale: 1.1, tufts: 10 });
  // long manteau bleu à liseré or + knotwork (pivot animé)
  const cape = grp(0, 0.34, -0.10, P.torso);
  cape.rotation.x = 0.12;
  bx(0.34, 0.72, 0.022, M.capeCloth, 0, -0.36, -0.02, cape);
  bx(0.35, 0.03, 0.026, M.capeGold, 0, -0.71, -0.02, cape);
  for (let i = 0; i < 3; i++) {
    const k = bx(0.05, 0.016, 0.012, M.capeGold,
      (i - 1) * 0.07, -0.30 - Math.abs(i - 1) * 0.05, -0.035, cape);
    k.rotation.z = (i - 1) * 0.5;
  }
  // amulettes : collier de perles or + os + pendeloque
  for (let i = 0; i < 5; i++) {
    sp(0.012, M.gold, (i - 2) * 0.035, 0.30 - Math.abs(i - 2) * 0.008, 0.10, P.torso, 6);
  }
  bx(0.015, 0.05, 0.012, M.fur, 0.02, 0.26, 0.105, P.torso);
  sp(0.016, M.gold, -0.03, 0.25, 0.105, P.torso, 6);
  // bâton de voyante (main droite) — parts.weapon
  const staff = grp(0, 0, 0, P.handR);
  cy(0.016, 0.020, 1.05, 6, M.wood, 0, -0.025, 0, staff);       // hampe (-0.55..0.50)
  const gnarls = cy(0.019, 0.019, 0.30, 6, M.woodDark, 0.012, 0.62, 0, staff);
  gnarls.rotation.z = 0.08;                                      // portion noueuse
  const headG = grp(0, 0.80, 0, staff);                          // tête de dragon sculptée
  bx(0.05, 0.05, 0.09, M.woodDark, 0, 0, 0.02, headG);
  bx(0.035, 0.03, 0.06, M.woodDark, 0, -0.012, 0.09, headG);
  for (const s of [-1, 1]) {
    const horn = cn(0.012, 0.05, 4, M.gold, s * 0.02, 0.035, -0.01, headG);
    horn.rotation.z = -s * 0.4;
    sp(0.008, M.glowGold, s * 0.018, 0.012, 0.055, headG, 6);    // yeux lueur
  }
  for (let i = 0; i < 3; i++) {                                  // pendeloques
    const px = (i - 1) * 0.03;
    cy(0.004, 0.004, 0.10, 4, M.rope, px, 0.70, 0.03, staff);
    if (i === 1) sp(0.014, M.gold, px, 0.64, 0.03, staff, 6);
    else bx(0.012, 0.03, 0.008, M.fur, px, 0.645, 0.03, staff);
  }
  const glow = sp(0.03, M.glowGold, 0, 0.86, 0.02, staff, 8);    // lueur (scale animée)
  P.weapon = staff;
  // port du bâton : compensation de chaîne (gX = -(shX+elX) + tilt) comme
  // ironGuard.js → hampe verticale monde au repos et en marche.
  const REST = { shX: -0.15, shZ: 0.10, elX: -0.45, tilt: 0.05 };
  const REST_L = { shX: -0.25, shZ: -0.10, elX: -0.60 };
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    const st = rec._vkVolva || (rec._vkVolva = {
      rShX: REST.shX, rShZ: REST.shZ, rElX: REST.elX,
      gX: -(REST.shX + REST.elX) + REST.tilt,
      lShX: REST_L.shX, lShZ: REST_L.shZ, lElX: REST_L.elX,
      glow: 0.7,
    });
    const direct = attacking && rec.swingTimer > 0;
    let tShX = REST.shX, tElX = REST.elX;
    let tGX = -(REST.shX + REST.elX) + REST.tilt;
    let tLShX = REST_L.shX, tLElX = REST_L.elX;
    let tGlow = 0.7 + Math.sin(time * 2 + e.id) * 0.15, lean = 0;
    if (direct) {
      const s = chopS(rec);
      tShX = REST.shX - s * 1.1;                    // bâton levé vers l'avant
      tElX = REST.elX + s * 0.3;
      tGX = s * 0.9 - (tShX + tElX);                // bascule avant + compensation
      tLShX = REST_L.shX - s * 0.9;                 // main gauche tendue paume avant
      tLElX = REST_L.elX + s * 0.4;
      tGlow = 0.7 + s * 1.6;                        // flare de la lueur
      lean = -s * 0.08;
    }
    const a = direct ? 1 : Math.min(1, dt * 6);
    st.rShX += (tShX - st.rShX) * a; st.rElX += (tElX - st.rElX) * a;
    st.gX += (tGX - st.gX) * a;
    st.lShX += (tLShX - st.lShX) * a; st.lElX += (tLElX - st.lElX) * a;
    st.glow += (tGlow - st.glow) * Math.min(1, dt * 10);
    parts.armR.rotation.x = st.rShX; parts.armR.rotation.z = REST.shZ;
    parts.elbowR.rotation.x = st.rElX;
    parts.armL.rotation.x = st.lShX; parts.armL.rotation.z = REST_L.shZ;
    parts.elbowL.rotation.x = st.lElX;
    staff.rotation.x = st.gX;
    glow.scale.setScalar(st.glow);
    if (lean) parts.torso.rotation.x += lean;
    cape.rotation.x = 0.12 + (moving ? 0.20 : 0) + Math.sin(time * 1.8 + e.id) * 0.04;
  });
}

// =====================================================================
// J22 — HUSKARL (elite, heavy) : HACHE DANOISE à deux mains + heaume + mailles
// + bouclier rond sanglé dans le dos (les deux mains tiennent la hache) +
// cape bleue + fourrure. Écart vs J22 (tête nue) : mandat « heaume ».
// Attaque = grand coup deux mains (compensation de chaîne type ironGuard).
// =====================================================================
export function buildHuskarl(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({ helmet: 'conical' }));
  const P = built.parts;
  mailSkirt(M, P.torso);
  mailSleeves(M, P);
  mailAventail(M, P.torso);
  furCollar(M, P.torso, { r: 0.15, scale: 1.1, y: 0.35 });
  beard(M, P.head, M.hairRed, { len: 0.09, w: 0.10 });
  const cape = simpleCape(M, P.torso, { w: 0.26, h: 0.44 });
  // bouclier rond sanglé dans le dos, de biais sur la gauche (visible de profil)
  const backShield = vikingShield(M, P.torso);
  backShield.position.set(-0.14, 0.22, -0.13);
  backShield.rotation.y = Math.PI * 0.85;
  backShield.rotation.z = 0.15;
  backShield.scale.setScalar(0.85);
  const baldric = bx(0.025, 0.34, 0.02, M.leather, 0.02, 0.20, 0.10, P.torso);
  baldric.rotation.z = 0.55;                                  // baudrier du bouclier
  // HACHE DANOISE à deux mains (main droite) — parts.weapon
  const axe = grp(0, 0, 0, P.handR);
  cy(0.018, 0.018, 1.30, 6, M.wood, 0, 0.30, 0, axe);         // haft (-0.35..0.95)
  for (const y of [-0.20, 0.30, 0.75]) cy(0.021, 0.021, 0.03, 6, M.ironDark, 0, y, 0, axe);
  bx(0.05, 0.10, 0.05, M.ironDark, 0, 0.92, 0, axe);          // œil de la hache
  bx(0.20, 0.16, 0.022, M.iron, 0.11, 0.95, 0, axe);          // large lame
  const bTip = cn(0.09, 0.14, 4, M.iron, 0.24, 0.95, 0, axe); // tranchant
  bTip.rotation.z = -Math.PI / 2; bTip.scale.z = 0.25;
  const bTop = cn(0.05, 0.10, 4, M.iron, 0.11, 1.06, 0, axe); // corne haute
  bTop.scale.z = 0.25;
  const bBot = cn(0.05, 0.12, 4, M.iron, 0.11, 0.83, 0, axe); // corne basse (barbe)
  bBot.rotation.x = Math.PI; bBot.scale.z = 0.25;
  bx(0.10, 0.02, 0.026, M.gold, 0.11, 0.95, 0, axe);          // knotwork or sur la lame
  P.weapon = axe;
  // posture deux mains : les deux avant-bras convergent vers le haft
  const REST = { shX: -0.55, shZ: 0.30, elX: -0.85, tilt: -0.15 };
  const REST_L = { shX: -0.75, shZ: -0.45, elX: -0.95 };
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    const st = rec._vkHuskarl || (rec._vkHuskarl = {
      rShX: REST.shX, rShZ: REST.shZ, rElX: REST.elX,
      lShX: REST_L.shX, lShZ: REST_L.shZ, lElX: REST_L.elX,
      gX: -(REST.shX + REST.elX) + REST.tilt, gZ: -REST.shZ,
    });
    const direct = attacking && rec.swingTimer > 0;
    let tShX = REST.shX, tShZ = REST.shZ, tElX = REST.elX;
    let tLShX = REST_L.shX, tLShZ = REST_L.shZ, tLElX = REST_L.elX;
    let tGX = -(REST.shX + REST.elX) + REST.tilt, tGZ = -REST.shZ;
    let twist = 0, lean = 0;
    if (direct) {
      const s = chopS(rec);
      // grand coup d'épaule deux mains : bras montent, la hache bascule avant
      tShX = REST.shX - s * 1.35; tElX = REST.elX + s * 0.45;
      tLShX = REST_L.shX - s * 1.25; tLElX = REST_L.elX + s * 0.40;
      tGX = s * 1.7 - (tShX + tElX);       // bascule + compensation de chaîne
      tGZ = -tShZ + s * 0.2;
      twist = s * 0.35; lean = s * 0.12;
    }
    const a = direct ? 1 : Math.min(1, dt * 8);
    st.rShX += (tShX - st.rShX) * a; st.rShZ += (tShZ - st.rShZ) * a;
    st.rElX += (tElX - st.rElX) * a;
    st.lShX += (tLShX - st.lShX) * a; st.lShZ += (tLShZ - st.lShZ) * a;
    st.lElX += (tLElX - st.lElX) * a;
    st.gX += (tGX - st.gX) * a; st.gZ += (tGZ - st.gZ) * a;
    parts.armR.rotation.x = st.rShX; parts.armR.rotation.z = st.rShZ;
    parts.elbowR.rotation.x = st.rElX;
    parts.armL.rotation.x = st.lShX; parts.armL.rotation.z = st.lShZ;
    parts.elbowL.rotation.x = st.lElX;
    axe.rotation.x = st.gX; axe.rotation.z = st.gZ;
    if (twist) parts.torso.rotation.y += twist;
    if (lean) parts.torso.rotation.x += lean;
    cape.rotation.x = 0.15 + (moving ? 0.30 : 0) + Math.sin(time * 2.1 + e.id) * 0.05;
  });
}

// =====================================================================
// J23 — BERSERKR (elite, fear) : torse nu tatoué (cloth = peau dans les opts),
// fourrure d'ours sur les épaules avec tête d'ours en capuche, kilt bleu à
// liseré or, bottes de fourrure, HACHES JUMELLES, pas de heaume. Attaque =
// double abattage simultané, buste projeté (silhouette sauvagine).
// =====================================================================
export function buildBerserkr(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({
    cloth: VIKING.skin,                    // torse nu : le rig habille le buste
    clothDark: new THREE.Color(VIKING.skin).multiplyScalar(0.85).getHex(),
  }));
  const P = built.parts;
  hairCap(M, P.head, M.hairRed, {});
  beard(M, P.head, M.hairRed, { len: 0.09, w: 0.10 });
  // kilt bleu à liseré or par-dessus les hanches (jambes du rig « peau »)
  cy(0.17, 0.21, 0.24, 8, M.cloth, 0, -0.06, 0, P.torso);
  const kiltTrim = tor(0.21, 0.012, M.gold, 0, -0.175, 0, P.torso, 5, 12);
  kiltTrim.rotation.x = Math.PI / 2;
  // bottes de fourrure sur les tibias
  for (const knee of [P.kneeL, P.kneeR]) cy(0.055, 0.065, 0.20, 6, M.fur, 0, -0.16, 0, knee);
  // tatouages bleu de clan sur le torse nu et les bras
  const tat1 = bx(0.06, 0.012, 0.012, M.cloth, -0.06, 0.24, 0.098, P.torso); tat1.rotation.z = 0.5;
  const tat2 = bx(0.06, 0.012, 0.012, M.cloth, 0.05, 0.20, 0.098, P.torso); tat2.rotation.z = -0.4;
  const tat3 = bx(0.04, 0.012, 0.012, M.cloth, 0.0, 0.28, 0.098, P.torso); tat3.rotation.z = 0.9;
  bx(0.012, 0.05, 0.012, M.cloth, 0.0, -0.08, 0.042, P.armL);
  bx(0.012, 0.05, 0.012, M.cloth, 0.0, -0.08, 0.042, P.armR);
  // fourrure d'ours : masse sur les épaules + pèlerine dans le dos + pattes
  const furL = sp(0.11, M.furDark, -0.17, 0.34, -0.01, P.torso); furL.scale.set(1.1, 0.8, 1.2);
  const furR = sp(0.11, M.furDark, 0.17, 0.34, -0.01, P.torso); furR.scale.set(1.1, 0.8, 1.2);
  bx(0.30, 0.10, 0.20, M.furDark, 0, 0.36, -0.04, P.torso);
  bx(0.05, 0.16, 0.04, M.furDark, -0.07, 0.24, 0.10, P.torso);   // pattes sur la poitrine
  bx(0.05, 0.16, 0.04, M.furDark, 0.07, 0.24, 0.10, P.torso);
  // tête d'ours (capuche) au-dessus du crâne — le visage reste visible dessous
  const bearHead = grp(0, 0.20, -0.02, P.head);
  bx(0.13, 0.11, 0.14, M.furDark, 0, 0, 0, bearHead);
  bx(0.07, 0.05, 0.08, M.fur, 0, -0.03, 0.09, bearHead);         // museau d'ours
  sp(0.015, M.dark, 0, -0.02, 0.135, bearHead, 6);
  for (const s of [-1, 1]) {
    sp(0.025, M.furDark, s * 0.05, 0.07, -0.01, bearHead, 6);    // oreilles
    sp(0.010, M.dark, s * 0.035, 0.02, 0.07, bearHead, 6);       // yeux
  }
  // haches jumelles (une par main)
  function handAxe(parent) {
    const g = grp(0, 0, 0, parent);
    cy(0.015, 0.015, 0.50, 6, M.wood, 0, 0.14, 0, g);
    bx(0.04, 0.05, 0.04, M.ironDark, 0, 0.36, 0, g);
    const bl = bx(0.13, 0.10, 0.02, M.iron, 0.08, 0.37, 0, g);
    bl.rotation.z = -0.15;
    const edge = cn(0.05, 0.08, 4, M.iron, 0.155, 0.365, 0, g);
    edge.rotation.z = -Math.PI / 2; edge.scale.z = 0.3;
    return g;
  }
  const axeR = handAxe(P.handR);
  const axeL = handAxe(P.handL);
  axeL.rotation.y = Math.PI;               // lame vers l'extérieur à gauche
  P.weapon = axeR;
  P.weaponL = axeL;
  const REST = { shX: -0.25, shZ: 0.35, elX: -0.55, wX: 0.30 };
  const REST_L = { shX: -0.25, shZ: -0.35, elX: -0.55 };
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    const st = rec._vkBerserkr || (rec._vkBerserkr = {
      rShX: REST.shX, rShZ: REST.shZ, rElX: REST.elX, rWX: REST.wX,
      lShX: REST_L.shX, lShZ: REST_L.shZ, lElX: REST_L.elX, lWX: REST.wX,
    });
    const direct = attacking && rec.swingTimer > 0;
    let tShX = REST.shX, tElX = REST.elX, tRWX = REST.wX;
    let tLShX = REST_L.shX, tLElX = REST_L.elX, tLWX = REST.wX, lean = 0;
    if (direct) {
      const s = chopS(rec);
      // double abattage simultané, buste projeté en avant
      tShX = REST.shX - s * 1.6; tElX = REST.elX + s * 0.4; tRWX = REST.wX - s * 1.0;
      tLShX = REST_L.shX - s * 1.6; tLElX = REST_L.elX + s * 0.4; tLWX = REST.wX - s * 1.0;
      lean = s * 0.18;
    }
    const a = direct ? 1 : Math.min(1, dt * 8);
    st.rShX += (tShX - st.rShX) * a; st.rElX += (tElX - st.rElX) * a; st.rWX += (tRWX - st.rWX) * a;
    st.lShX += (tLShX - st.lShX) * a; st.lElX += (tLElX - st.lElX) * a; st.lWX += (tLWX - st.lWX) * a;
    parts.armR.rotation.x = st.rShX; parts.armR.rotation.z = REST.shZ;
    parts.elbowR.rotation.x = st.rElX;
    parts.armL.rotation.x = st.lShX; parts.armL.rotation.z = REST_L.shZ;
    parts.elbowL.rotation.x = st.lElX;
    axeR.rotation.x = st.rWX;
    axeL.rotation.x = st.lWX;
    if (lean) parts.torso.rotation.x += lean;
    if (!moving && !attacking) {
      parts.head.rotation.y = Math.sin(time * 0.9 + e.id) * 0.3;   // rage qui scanne
    }
  });
}

// =====================================================================
// J24 — VALKYRIE (elite, flying, ranged 9) : VOLANTE. Consigne intégrateur :
// entities.js applique le hover (tag 'flying') sur le group racine — CE
// BUILDER N'AJOUTE AUCUNE translation verticale du root dans animate et ne
// pose pas userData.hover. Base construite dans y = 0..1,5 (repère sol) ;
// seules les secondaires sont animées : battement d'ailes, flottement du
// manteau, jambes traînantes, balancement des bras, lancer de lance dorée.
// Heaume à ailes blanc/or, plastron d'esprit argenté, jupe bleu/or.
// Écart signalé : vikings.json déclare projectile 'magic', mandat « lance de
// jet » suivi pour l'animation.
// =====================================================================
export function buildValkyrie(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({}));
  const P = built.parts;
  // armure d'esprit : plastron argenté par-dessus le coffre + épaulières + liseré or
  bx(0.28, 0.22, 0.20, M.iron, 0, 0.20, 0, P.torso);
  bx(0.29, 0.02, 0.21, M.gold, 0, 0.10, 0, P.torso);
  const pauldL = sp(0.08, M.iron, -0.17, 0.32, 0, P.torso); pauldL.scale.set(1, 0.7, 1);
  const pauldR = sp(0.08, M.iron, 0.17, 0.32, 0, P.torso); pauldR.scale.set(1, 0.7, 1);
  // jupe bleu/or flottante + grille de fer sur les tibias
  cy(0.17, 0.22, 0.30, 8, M.cloth, 0, -0.10, 0, P.torso);
  const skirtTrim = tor(0.22, 0.012, M.gold, 0, -0.245, 0, P.torso, 5, 12);
  skirtTrim.rotation.x = Math.PI / 2;
  for (const knee of [P.kneeL, P.kneeR]) cy(0.05, 0.055, 0.18, 6, M.iron, 0, -0.15, 0, knee);
  hairCap(M, P.head, M.hairBlond, {});
  wingedHelm(M, P.head, { wingMat: M.fur, bandMat: M.gold, domeMat: M.iron, span: 0.15 });
  // AILES (pivots aux omoplates) — NON exposées dans parts (pas de clés
  // wingL/wingR : entities.js les piloterait lui-même ; le rig garde la main).
  function wing(side) {
    const pivot = grp(side * 0.10, 0.30, -0.09, P.torso);
    for (let i = 0; i < 3; i++) {
      const f = bx(0.46 - i * 0.08, 0.13, 0.02, i === 2 ? M.furDark : M.fur,
        side * (0.26 + i * 0.02), 0.06 - i * 0.10, -0.02 - i * 0.015, pivot);
      f.rotation.z = side * (0.25 + i * 0.30);   // éventail de plumes
    }
    return pivot;
  }
  const wingL = wing(-1), wingR = wing(1);
  // manteau flottant bleu/or (pivot animé)
  const cape = grp(0, 0.32, -0.10, P.torso);
  cape.rotation.x = 0.25;
  bx(0.30, 0.55, 0.02, M.capeCloth, 0, -0.27, -0.02, cape);
  bx(0.31, 0.025, 0.024, M.capeGold, 0, -0.54, -0.02, cape);
  // lance de jet dorée (main droite) — parts.weapon
  const spear = grp(0, 0, 0, P.handR);
  cy(0.014, 0.014, 1.50, 6, M.wood, 0, 0.35, 0, spear);       // hampe (-0.40..1.10)
  cy(0.017, 0.017, 0.10, 6, M.gold, 0, 0.0, 0, spear);        // poignées or
  const tip = cn(0.035, 0.20, 4, M.gold, 0, 1.18, 0, spear);  // lame feuille or
  tip.scale.z = 0.4;
  cy(0.018, 0.018, 0.04, 6, M.gold, 0, -0.38, 0, spear);      // fere or
  P.weapon = spear;
  const REST = { shX: -0.30, shZ: 0.20, elX: -0.50, tilt: 0.25 };
  const REST_L = { shX: -0.15, shZ: -0.25, elX: -0.45 };
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    // NOTE intégrateur : aucune écriture de rec.group.position.y ici — le
    // hover est appliqué par entities.js via le tag 'flying'.
    const st = rec._vkValkyrie || (rec._vkValkyrie = {
      rShX: REST.shX, rShZ: REST.shZ, rElX: REST.elX,
      gX: -(REST.shX + REST.elX) + REST.tilt,
      lShX: REST_L.shX, lShZ: REST_L.shZ, lElX: REST_L.elX,
      flap: 0,
    });
    // jambes traînantes (vol) : écrites CHAQUE frame après le rig de base
    const trail = 0.30 + Math.sin(time * 1.6 + e.id) * 0.06 + (moving ? 0.15 : 0);
    parts.legL.rotation.x = trail;
    parts.legR.rotation.x = trail * 0.85;
    parts.kneeL.rotation.x = 0.45 + Math.sin(time * 1.6 + e.id + 1) * 0.08;
    parts.kneeR.rotation.x = 0.40;
    const direct = attacking && rec.swingTimer > 0;
    let tShX = REST.shX, tElX = REST.elX;
    let tGX = -(REST.shX + REST.elX) + REST.tilt;
    let tLShX = REST_L.shX, tLElX = REST_L.elX, lean = 0;
    let flapAmp = 0.30, flapSpeed = 5.0;
    if (direct) {
      const { wind, rel } = throwPhases(rec);
      tShX = REST.shX + wind * 1.3 - rel * 2.4;   // lancer de lance (fouetté)
      tElX = REST.elX + wind * 0.4 - rel * 0.2;
      tGX = 0.4 + wind * 0.7 - rel * 1.5;
      tLShX = REST_L.shX - wind * 0.5 + rel * 0.4;
      lean = rel * 0.10 - wind * 0.06;
      flapAmp = 0.55; flapSpeed = 9.0;            // ailes qui battent fort
    }
    const a = direct ? 1 : Math.min(1, dt * 6);
    st.rShX += (tShX - st.rShX) * a; st.rElX += (tElX - st.rElX) * a;
    st.gX += (tGX - st.gX) * a;
    st.lShX += (tLShX - st.lShX) * a; st.lElX += (tLElX - st.lElX) * a;
    // battement d'ailes (oscillation libre, amplitude/vitesse selon l'état)
    st.flap += dt * flapSpeed;
    const flap = Math.sin(st.flap + e.id) * flapAmp;
    wingL.rotation.z = -0.15 - flap;
    wingR.rotation.z = 0.15 + flap;
    wingL.rotation.x = Math.sin(st.flap * 0.5 + e.id) * 0.08;
    wingR.rotation.x = wingL.rotation.x;
    parts.armR.rotation.x = st.rShX; parts.armR.rotation.z = REST.shZ;
    parts.elbowR.rotation.x = st.rElX;
    parts.armL.rotation.x = st.lShX; parts.armL.rotation.z = REST_L.shZ;
    parts.elbowL.rotation.x = st.lElX;
    spear.rotation.x = st.gX;
    parts.torso.rotation.x += lean + Math.sin(time * 1.4 + e.id) * 0.02;
    // manteau qui flotte
    cape.rotation.x = 0.25 + (moving ? 0.35 : 0) + Math.sin(time * 2.4 + e.id) * 0.08;
    cape.rotation.z = Math.sin(time * 1.8 + e.id) * 0.05;
  });
}

// =====================================================================
// J25 — JARL (hero, elite, heavy) : chef — épée ornée (garde/pommeau or sur
// la lame du rig 'sword'), grande cape bleu/or au serpent, heaume à ailes
// (compromis mandat « heaume à ailes » / J25 « circle d'or » : bandeau d'or
// à ailerons d'or), torque d'or, mailles fines, fourrure, barbe grise.
// opt 'sword' → animation de frappe du rig humanoid.
// =====================================================================
export function buildJarl(ctx) {
  const M = vikingMats(ctx);
  const built = buildHumanoid(ctx, vikingHumanoidOpts({ weapon: 'sword' }));
  const P = built.parts;
  mailSkirt(M, P.torso);
  mailSleeves(M, P);
  furCollar(M, P.torso, { r: 0.15, scale: 1.05, y: 0.35 });
  hairCap(M, P.head, M.hairGrey, {});
  beard(M, P.head, M.hairGrey, { len: 0.10, w: 0.10 });
  wingedHelm(M, P.head, { wingMat: M.gold, bandMat: M.gold, domeMat: M.iron, span: 0.13 });
  // torque d'or (col rigide)
  const torque = tor(0.10, 0.018, M.gold, 0, 0.335, 0.01, P.torso, 6, 12);
  torque.rotation.x = Math.PI / 2 + 0.15;
  // grande cape au serpent d'or (J25) — pivot animé par l'overlay
  const cape = grp(0, 0.35, -0.10, P.torso);
  cape.rotation.x = 0.12;
  bx(0.40, 0.78, 0.022, M.capeCloth, 0, -0.39, -0.02, cape);
  bx(0.41, 0.03, 0.026, M.capeGold, 0, -0.77, -0.02, cape);
  bx(0.41, 0.025, 0.026, M.capeGold, 0, -0.02, -0.02, cape);
  for (let i = 0; i < 5; i++) {                 // serpent d'or stylisé en S
    const k = bx(0.06, 0.018, 0.012, M.capeGold,
      Math.sin(i * 1.2) * 0.08, -0.20 - i * 0.09, -0.035, cape);
    k.rotation.z = Math.cos(i * 1.2) * 0.6;
  }
  // épée ornée : le rig 'sword' fournit lame + garde ; sur-habillage or/cuir
  // (P.weapon === poignet droit pour 'sword' ; la garde or couvre celle du rig)
  sp(0.022, M.gold, 0, -0.055, 0, P.weapon, 6);                 // pommeau or
  bx(0.15, 0.025, 0.035, M.gold, 0, 0.05, 0, P.weapon);         // garde or
  cy(0.019, 0.019, 0.07, 6, M.clothDark, 0, 0, 0, P.weapon);    // poignée bleue
  return withOverlay(built, (rec, e, dt, time, moving, attacking, parts) => {
    cape.rotation.x = 0.12 + (moving ? 0.35 : 0) + Math.sin(time * 2.0 + e.id) * 0.05;
    cape.rotation.z = Math.sin(time * 1.3 + e.id) * 0.04;
  });
}

// ---------- table exportée (câblage intégrateur : VikingUnitBuilders[def.id]) ----------
export const VikingUnitBuilders = {
  thrall: buildThrall,
  bondir: buildBondir,
  axe_thrower: buildAxeThrower,
  archer: buildArcher,
  seaxman: buildSeaxman,
  ranger: buildRanger,
  war_hounds: buildWarHounds,
  hirdman: buildHirdman,
  pierrier: buildPierrier,
  volva: buildVolva,
  huskarl: buildHuskarl,
  berserkr: buildBerserkr,
  valkyrie: buildValkyrie,
  jarl: buildJarl,
};
