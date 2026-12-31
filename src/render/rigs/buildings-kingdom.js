// buildings-kingdom.js — Phase 4 lot 3 : bâtiments courants du Royaume des Marches
// (kingdom). Douze builders procéduraux articulés (low-poly « heroic hard fantasy »,
// cinematic realism), chacun avec une identité architecturale propre lue sur les
// planches de référence (art/R2.png, art/R3.png, grille 3×3, case = row/col) :
//   buildFarm           → farm            R2.png row 2 col 3 (R26) — champs de blé clos,
//                         grange à colombages et grand toit d'ardoise, appentis, meules,
//                         puits à toit, arbre.
//   buildManor          → manor           R2.png row 3 col 1 (R27) — maison de notable :
//                         rez-de-chaussée pierre, étage colombage, pignons d'ardoise à
//                         panneaux verts et tour blanche, cheminées fumantes, bannière.
//   buildLumberCamp     → lumber_camp     R2.png row 3 col 2 (R28) — cabane en rondins,
//                         cheminée de pierre fumante, appentis à bûches, billot + hache,
//                         stère, roue de charroi.
//   buildBlastFurnace   → blast_furnace   R2.png row 3 col 3 (R29) — fourneau de pierre
//                         taluté à gueulard arqué incandescent (ud.ember), rigole de
//                         fonte vers les moules de sable, roue hydraulique, soufflets,
//                         tas de charbon, fumée.
//   buildRoyalMint      → royal_mint      R3.png row 1 col 1 (R31) — hôtel des Monnaies :
//                         pierre à pilastres, fronton à balance d'or, portail arqué à
//                         colonnes et marches, bannières teamCol, aile de forge braisée
//                         (ud.ember), lingots d'or, pièce qui tourne (ud.coin).
//   buildBarracks       → barracks        R3.png row 1 col 2 (R32) — halle longue à
//                         colombages, toit d'ardoise à lucarnes et cheminées, appentis
//                         d'armes (lances, écus à tour blanche), bannière de pignon,
//                         mannequin d'entraînement, bannières teamCol.
//   buildArcheryRange   → archery_range   R3.png row 1 col 3 (R33) — butte de tir en
//                         terre, 3 cibles à anneaux sur trépieds, drapeau vert, 2
//                         bannières à tour blanche, abri ouvert aux arcs, carquois,
//                         clôtures.
//   buildStable         → stable          R3.png row 2 col 1 (R34) — écurie pierre +
//                         colombage, grand toit d'ardoise à lucarne, travée ouverte à
//                         cheval caparaçonné teamCol, lanterne, abreuvoir, foin.
//   buildSiegeWorkshop  → siege_workshop  R3.png row 2 col 2 (R35) — hangar ouvert à
//                         charpente, grue de chantier à roue suspendue (animée), moteur
//                         de siège en construction, roues de charroi, établi, madriers.
//   buildChapel         → chapel          R3.png row 2 col 3 (R36) — nef de pierre à
//                         toit d'ardoise, mur-clocher à cloche dorée (animée) et croix,
//                         portail arqué à lanternes, grand vitrail, contreforts,
//                         clos à tombes (interprétation du brief, voir Écarts).
//   buildMercenaryMarket→ mercenary_market R3.png row 3 col 1 (R37) — halle à auvent de
//                         toile teamCol à passementerie dorée, bannière à tour blanche,
//                         étal d'armes d'hast, table d'épées, armure sur pied, casques.
//   buildStoneTower     → stone_tower     R3.png row 3 col 2 (R38) — def.attack : tour
//                         ronde de pierre talutée, mâchicoulis, parapet crénelé, galerie
//                         bois à toit pyramidal d'ardoise, drapeau teamCol, bannière,
//                         porte arquée à marches et lanterne, archères. Silhouette haute
//                         (~8,4 m) lisible à 42 m.
//
// CONTRAT BUILDER (câblé par l'intégrateur dans createBuildingMesh, lookup
// TABLES[b.factionId][def.id] — ce fichier ne modifie pas meshFactory.js) :
//   buildXxx(ctx) → { group, parts, rig? }
//   ctx = { game, b, def, mat, pal, teamCol, w, d } avec w = min(b.wM, 10),
//   d = min(b.hM, 10) (b.wM = footprint.w * 2, tuile = 2 m). Le bâtiment tient dans
//   w × d (débords de toit légers), racine au sol (y = 0), façade principale +Z.
//   - AUCUN import de meshFactory.js (import circulaire) : seul import autorisé,
//     le three vendorisé. Matériaux UNIQUEMENT via ctx.mat(hexNumber, opts?) — cache
//     partagé, jamais muté ; teintes dérivées via
//     new THREE.Color(hex).multiplyScalar(k).getHex() (toujours .getHex() : la clé de
//     cache de mat() concatène la couleur).
//   - parts : pivots animés (flags[], banners[], smoke, wheel, craneHook, bell,
//     flames[], wheat[], awning, horseTail, engineArm, coin...).
//   - rig : { animate(rec, e, dt, time) } — transforms UNIQUEMENT, sans état
//     (fonction pure de time + e.id) ; on lit e.id/e.built/e.packed, on ne mute
//     jamais la sim ni les matériaux partagés.
//   - Hooks génériques gratuits d'entities.js posés sur le group racine :
//     root.userData.ember (braise qui pulse) pour blast_furnace / royal_mint,
//     root.userData.coin (pièce qui tourne) pour royal_mint. Le rig les anime
//     aussi en absolu (au pire les deux pulses se recouvrent sans dérive).
//   - Mise à l'échelle défensive par axe si l'intégrateur fournit un encombrement
//     plus petit que le dessin (fit borné [0.25, 1]).
//
// Palette : tons de direction artistique alignés sur l'ancre château
// (anchorBuildings.js) — calcaire chaud 0xcfc4ae / 0xb5a98f / 0x8a7f6a, ardoise
// bleu-gris 0x5a6b7a, chêne pal.wood / pal.woodDark, étoffe teamCol (vert
// #2e6b34 en solo), tour héraldique blanche pal.accent, or pour la Monnaie et la
// chapelle. ctx.pal et ctx.teamCol sont utilisés (mirror matches gérés par
// l'intégrateur via teamCol).
//
// Écarts assumés vs références art (le brief du lot prime sur la case) :
// - chapel : le brief demande un « cimetière clos » absent de la case R36 →
//   3 tombes + closure basse en fer à droite de la nef (discret, dans l'emprise).
// - farm : le brief demande un puits (peu visible sur R26) → puits à toit ajouté ;
//   la clôture est en bois (piquets-lisse) comme sur les autres cases.
// - royal_mint : la pièce qui tourne sur son support est un ajout du brief
//   (ud.coin) ; le médaillon d'or du fronton de la case est conservé (fixe).
// - stable : le cheval de la case (PBR réaliste) est traduit en low-poly articulé
//   (corps, encolure, tête, 4 jambes, queue animée, caparaçon teamCol à tour blanche).
// - mercenary_market : l'auvent de la case est vert uni ; il est teinté teamCol
//   (exigence d'enseigne d'équipe) avec passementerie dorée comme sur la case.
// - Tous : traduction PBR réaliste → low-poly procédural articulé (direction
//   artistique du projet), silhouettes, toits, matériaux et enseignes respectés.
//
// Aucun bâtiment taggé 'wall' dans ce lot : stone_wall (R39) reste au générique
// de meshFactory (contrat damageParts/wallBody non applicable ici).

import * as THREE from '../../../vendor/three.module.js';

// ---------- helpers de construction (pivot = origine du Group) ----------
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
// Cylindre ouvert (parapets annulaires).
function cyOpen(rt, rb, h, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, true), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function cn(r, h, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), material);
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
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function grp(x, y, z, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
// Tube droit entre deux points (len 0 → null, jamais de NaN).
function tube(ax, ay, az, bx2, by2, bz2, r, material, parent, seg = 5) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx2, by2, bz2);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-6) return null;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Anneau (torus) — arches (arc = Math.PI), cerclages, roues.
function tor(r, tubeR, material, x, y, z, parent, arc = Math.PI * 2) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tubeR, 6, 24, arc), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Disque plein (cibles, médaillons) — face +Z.
function circ(r, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg), material);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
// Patch de sol (herbe, terre, pavé) — ne projette pas d'ombre.
function ground(parent, w, d, material, x, z, y = 0.04, h = 0.08) {
  const m = bx(w, h, d, material, x, y, z, parent);
  m.castShadow = false;
  return m;
}

// ---------- helpers architecturaux ----------
// Anneau de merlons (tour ronde) : n merlons à rayon r, base y.
function merlonRing(parent, cx, cz, r, n, y, w, h, d, material, phase = 0) {
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    const m = bx(w, h, d, material, cx + Math.sin(a) * r, y + h / 2, cz + Math.cos(a) * r, parent);
    m.rotation.y = a;
  }
}
// Anneau de corbeaux (mâchicoulis) sous une plateforme ronde.
function corbelRing(parent, cx, cz, r, n, y, material, phase = 0) {
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    const m = bx(0.14, 0.24, 0.2, material, cx + Math.sin(a) * r, y, cz + Math.cos(a) * r, parent);
    m.rotation.y = a;
  }
}
// Toit à deux pans avec faîtage et fines lattes d'ardoise. Origine : centre de la
// base (y = 0 sous les pans). w = largeur (x), d = longueur du faîtage (z) ;
// les pignons (triangles) regardent ±Z. Pour un faîtage along X : rotation.y = π/2.
function gableRoof(w, d, h, K) {
  const g = new THREE.Group();
  const slopeLen = Math.sqrt((w / 2) * (w / 2) + h * h);
  const angle = Math.atan2(h, w / 2);
  const left = bx(slopeLen, 0.07, d, K.slate, -w / 4, h / 2, 0, g);
  left.rotation.z = angle;
  const right = bx(slopeLen, 0.07, d, K.slate, w / 4, h / 2, 0, g);
  right.rotation.z = -angle;
  bx(0.1, 0.08, d + 0.06, K.slateL, 0, h + 0.03, 0, g);
  for (const s of [-1, 1]) for (const t of [0.35, 0.7]) {
    const lat = bx(0.07, 0.025, d * 0.96, K.slateD, s * (w / 2) * (1 - t), h * t + 0.05, 0, g);
    lat.rotation.z = -s * angle;
  }
  return g;
}
// Ouverture en retrait sombre avec encadrement (face +Z, origine au centre).
// mats = { recess, frame, iron } ; opts.arch (arc), opts.bars (barreau).
function windowUnit(w, h, mats, opts = {}) {
  const g = new THREE.Group();
  bx(w, h, 0.05, mats.recess, 0, 0, 0.005, g);
  bx(w + 0.16, 0.07, 0.1, mats.frame, 0, -h / 2 - 0.035, 0.03, g);
  bx(0.07, h + 0.07, 0.09, mats.frame, -w / 2 - 0.035, 0.035, 0.025, g);
  bx(0.07, h + 0.07, 0.09, mats.frame, w / 2 + 0.035, 0.035, 0.025, g);
  if (opts.arch) {
    tor(w / 2 + 0.035, 0.045, mats.frame, 0, h / 2, 0.025, g, Math.PI);
  } else {
    bx(w + 0.16, 0.07, 0.09, mats.frame, 0, h / 2 + 0.035, 0.025, g);
  }
  if (opts.bars) bx(0.022, h, 0.03, mats.iron || mats.frame, 0, 0, 0.04, g);
  return g;
}
// Archère simplifiée (3 meshes) : retrait + 2 jambages. Face +Z.
function arrowSlit(parent, x, y, z, ry, mats) {
  const g = grp(x, y, z, parent);
  g.rotation.y = ry;
  bx(0.08, 0.4, 0.04, mats.recess, 0, 0, 0.01, g);
  bx(0.03, 0.46, 0.05, mats.frame, -0.055, 0, 0.02, g);
  bx(0.03, 0.46, 0.05, mats.frame, 0.055, 0, 0.02, g);
  return g;
}
// Clôture piquets-lisse le long d'un segment (2 lisses + piquets).
function fenceLine(parent, x0, z0, x1, z1, K, opts = {}) {
  const h = opts.h || 0.55;
  const step = opts.step || 1.1;
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return;
  const n = Math.max(1, Math.round(len / step));
  const ang = Math.atan2(dx, dz);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    cy(0.045, 0.055, h, 5, K.woodD, x0 + dx * t, h / 2 + 0.08, z0 + dz * t, parent);
  }
  for (const ry of [h * 0.35, h * 0.78]) {
    const r = bx(0.05, 0.06, len, K.wood, (x0 + x1) / 2, ry + 0.08, (z0 + z1) / 2, parent);
    r.rotation.y = ang;
  }
}
// Cheminée de pierre (+ fumée optionnelle). Retourne l'altitude du sommet.
function chimney(parent, x, yBase, z, h, K, parts, withSmoke, smokeN = 4, smokeS = 1) {
  bx(0.3, h, 0.3, K.stoneM, x, yBase + h / 2, z, parent);
  bx(0.4, 0.1, 0.4, K.stoneD, x, yBase + h + 0.05, z, parent);
  const top = yBase + h + 0.1;
  if (withSmoke && parts) parts.smoke = smokeSet(parent, x, top + 0.1, z, smokeN, K.smoke, smokeS);
  return top;
}
// Lucarne sur un pan de toit (face +Z) : corps enduit + toit à 2 pans + retrait.
function dormer(parent, x, y, z, K, s = 1) {
  const g = grp(x, y, z, parent);
  bx(0.5 * s, 0.45 * s, 0.4 * s, K.plaster, 0, 0.1 * s, 0, g);
  bx(0.3 * s, 0.26 * s, 0.05, K.recess, 0, 0.1 * s, 0.21 * s, g);
  const rl = bx(0.42 * s, 0.05, 0.5 * s, K.slate, -0.14 * s, 0.36 * s, 0, g);
  rl.rotation.z = 0.62;
  const rr = bx(0.42 * s, 0.05, 0.5 * s, K.slate, 0.14 * s, 0.36 * s, 0, g);
  rr.rotation.z = -0.62;
  return g;
}
// Lanterne murale (potence + cage + flamme). Retourne la mesh de flamme.
function lanternWall(parent, x, y, z, faceAngle, K) {
  const g = grp(x, y, z, parent);
  g.rotation.y = faceAngle;
  bx(0.05, 0.05, 0.26, K.iron, 0, 0.12, 0.13, g);
  bx(0.14, 0.2, 0.14, K.iron, 0, -0.02, 0.26, g);
  cn(0.1, 0.08, 4, K.iron, 0, 0.12, 0.26, g);
  const flame = sp(0.05, K.flame, 0, -0.02, 0.26, g, 6);
  flame.castShadow = false;
  return flame;
}
// Baril (3 meshes), caisse (3), botte de foin rectangulaire (3), meule ronde (2).
function barrel(parent, x, y, z, K, s = 1) {
  cy(0.16 * s, 0.19 * s, 0.42 * s, 8, K.wood, x, y + 0.21 * s, z, parent);
  cy(0.175 * s, 0.175 * s, 0.05 * s, 8, K.iron, x, y + 0.3 * s, z, parent);
  cy(0.175 * s, 0.175 * s, 0.05 * s, 8, K.iron, x, y + 0.12 * s, z, parent);
}
function crate(parent, x, y, z, K, s = 1) {
  bx(0.4 * s, 0.35 * s, 0.4 * s, K.wood, x, y + 0.175 * s, z, parent);
  bx(0.42 * s, 0.05 * s, 0.06 * s, K.woodD, x, y + 0.3 * s, z, parent);
  bx(0.06 * s, 0.05 * s, 0.42 * s, K.woodD, x, y + 0.3 * s, z, parent);
}
function hayBale(parent, x, y, z, K, rotY = 0) {
  const g = grp(x, y, z, parent);
  g.rotation.y = rotY;
  bx(0.7, 0.4, 0.45, K.hay, 0, 0.2, 0, g);
  bx(0.72, 0.42, 0.06, K.woodD, 0, 0.2, 0.14, g);
  bx(0.72, 0.42, 0.06, K.woodD, 0, 0.2, -0.14, g);
}
function hayStack(parent, x, y, z, K, s = 1) {
  cy(0.3 * s, 0.36 * s, 0.45 * s, 8, K.hay, x, y + 0.225 * s, z, parent);
  cn(0.34 * s, 0.32 * s, 8, K.hayD, x, y + 0.61 * s, z, parent);
}
// Arbre feuillu : tronc + houppier pivot (vent). Retourne { pivot, phase }.
function tree(parent, x, y, z, K, s = 1, phase = 0) {
  const g = grp(x, y, z, parent);
  cy(0.07 * s, 0.1 * s, 0.8 * s, 6, K.trunk, 0, 0.4 * s, 0, g);
  const canopy = grp(0, 0.85 * s, 0, g);
  sp(0.34 * s, K.leaf, 0, 0.1 * s, 0, canopy);
  sp(0.26 * s, K.leafD, 0.24 * s, 0.0, 0.08 * s, canopy);
  sp(0.24 * s, K.leaf, -0.22 * s, 0.04 * s, -0.08 * s, canopy);
  canopy.scale.y = 0.9;
  return { pivot: canopy, phase };
}
function bush(parent, x, y, z, K, r = 0.22) {
  const b = sp(r, K.leafD, x, y + r * 0.5, z, parent, 7);
  b.scale.y = 0.7;
  return b;
}
function rock(parent, x, y, z, K, r = 0.25) {
  const m = sp(r, K.rock, x, y + r * 0.3, z, parent, 7);
  m.scale.y = 0.55;
  return m;
}
// Cible de tir : botte de paille + 3 anneaux + trépied. Face +Z.
function target(parent, x, y, z, K, r = 0.3) {
  const g = grp(x, y, z, parent);
  const boss = cy(r, r, 0.16, 12, K.hay, 0, 0.78, 0, g);
  boss.rotation.x = Math.PI / 2;
  circ(r * 0.85, 16, K.targetW, 0, 0.78, 0.09, g);
  circ(r * 0.55, 14, K.targetR, 0, 0.78, 0.095, g);
  circ(r * 0.26, 12, K.targetY, 0, 0.78, 0.1, g);
  for (const [lx, lz, rx] of [[-0.18, 0.12, 0.28], [0.18, 0.12, -0.28], [0, -0.2, 0]]) {
    const leg = bx(0.05, 0.8, 0.05, K.woodD, lx, 0.4, lz, g);
    leg.rotation.x = rx;
    leg.rotation.z = lx * 1.2;
  }
  return g;
}
// Écu rond teamCol à tour blanche (caserne). Face +Z via faceAngle.
function shield(parent, x, y, z, faceAngle, K, r = 0.2) {
  const g = grp(x, y, z, parent);
  g.rotation.y = faceAngle;
  const disc = cy(r, r, 0.05, 12, K.cloth, 0, 0, 0, g);
  disc.rotation.x = Math.PI / 2;
  sp(0.045, K.steel, 0, 0, 0.04, g, 6);
  const em = towerEmblem(K, r * 11);
  em.position.set(0, 0, 0.035);
  g.add(em);
  return g;
}
// Lance (hampe + pointe), épée couchée (lame + garde + poignée), halebarde.
function spear(parent, x, y, z, len, K, tiltX = 0) {
  const g = grp(x, y, z, parent);
  g.rotation.x = tiltX;
  cy(0.016, 0.016, len, 4, K.wood, 0, len / 2, 0, g);
  cn(0.028, 0.1, 4, K.steel, 0, len + 0.05, 0, g);
  return g;
}
function swordFlat(parent, x, y, z, rotY, K) {
  const g = grp(x, y, z, parent);
  g.rotation.y = rotY;
  bx(0.035, 0.012, 0.42, K.steel, 0, 0, 0.1, g);
  bx(0.13, 0.02, 0.025, K.goldD, 0, 0, -0.12, g);
  const grip = cy(0.015, 0.015, 0.12, 5, K.woodD, 0, 0, -0.2, g);
  grip.rotation.x = Math.PI / 2;
  return g;
}
function polearm(parent, x, y, z, K, tiltZ = 0) {
  const g = grp(x, y, z, parent);
  g.rotation.z = tiltZ;
  cy(0.018, 0.018, 1.6, 5, K.wood, 0, 0.8, 0, g);
  bx(0.14, 0.1, 0.02, K.steel, 0.06, 1.5, 0, g);
  cn(0.022, 0.14, 4, K.steel, 0, 1.67, 0, g);
  return g;
}
// Cheval low-poly caparaçonné (écurie). Retourne { group, tail, head }.
function horse(parent, x, y, z, rotY, K) {
  const g = grp(x, y, z, parent);
  g.rotation.y = rotY;
  bx(0.42, 0.42, 0.95, K.coat, 0, 0.95, 0, g);
  sp(0.24, K.coat, 0, 0.95, 0.42, g);
  sp(0.25, K.coat, 0, 0.95, -0.45, g);
  const neck = bx(0.18, 0.5, 0.22, K.coat, 0, 1.22, 0.42, g);
  neck.rotation.x = -0.5;
  const head = grp(0, 1.45, 0.6, g);
  head.rotation.x = 0.35;
  bx(0.16, 0.18, 0.3, K.coat, 0, 0, 0.06, head);
  bx(0.12, 0.12, 0.14, K.coat, 0, -0.04, 0.24, head);
  cn(0.025, 0.07, 4, K.coat, -0.05, 0.12, 0.0, head);
  cn(0.025, 0.07, 4, K.coat, 0.05, 0.12, 0.0, head);
  bx(0.05, 0.34, 0.2, K.mane, 0, 1.3, 0.32, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.09, 0.75, 0.09, K.coat, sx * 0.15, 0.375, sz * 0.35, g);
  const tail = grp(0, 1.05, -0.55, g);
  const tm = cn(0.05, 0.5, 5, K.mane, 0, -0.2, -0.06, tail);
  tm.rotation.x = 0.5;
  // caparaçon teamCol + tour blanche sur le flanc droit
  bx(0.02, 0.3, 0.7, K.cloth, 0.22, 0.88, 0, g);
  bx(0.02, 0.3, 0.7, K.cloth, -0.22, 0.88, 0, g);
  bx(0.46, 0.28, 0.02, K.cloth, 0, 0.88, -0.5, g);
  const em = towerEmblem(K, 2.4);
  em.position.set(0.235, 0.9, 0.05);
  em.rotation.y = Math.PI / 2;
  g.add(em);
  return { group: g, tail, head };
}
// Puits à toit (ferme). Retourne le pivot du seau.
function well(parent, x, y, z, K) {
  const g = grp(x, y, z, parent);
  cy(0.42, 0.46, 0.5, 10, K.stoneM, 0, 0.25, 0, g);
  cy(0.34, 0.34, 0.05, 10, K.water, 0, 0.46, 0, g);
  for (const sx of [-1, 1]) bx(0.07, 0.95, 0.07, K.woodD, sx * 0.38, 0.95, 0, g);
  const bar = cy(0.035, 0.035, 0.9, 5, K.wood, 0, 1.38, 0, g);
  bar.rotation.z = Math.PI / 2;
  const rl = bx(0.62, 0.05, 0.75, K.slate, -0.17, 1.62, 0, g);
  rl.rotation.z = 0.6;
  const rr = bx(0.62, 0.05, 0.75, K.slate, 0.17, 1.62, 0, g);
  rr.rotation.z = -0.6;
  const bucket = grp(0, 1.36, 0, g);
  bx(0.02, 0.3, 0.02, K.woodD, 0, -0.15, 0, bucket);
  cy(0.09, 0.07, 0.14, 6, K.woodD, 0, -0.36, 0, bucket);
  return bucket;
}

// ---------- emblèmes et étoffes ----------
// Emblème « tour blanche » (Royaume) — face +Z, relief léger. s = échelle (1 ≈ 5 cm).
function towerEmblem(K, s = 1) {
  const g = new THREE.Group();
  bx(0.05 * s, 0.055 * s, 0.014, K.white, 0, 0, 0, g);
  for (let i = -1; i <= 1; i++)
    bx(0.013 * s, 0.018 * s, 0.014, K.white, i * 0.017 * s, 0.036 * s, 0, g);
  bx(0.014 * s, 0.02 * s, 0.016, K.recess, 0, -0.016 * s, 0.001, g);
  return g;
}
// Drapeau au vent : mât + pommeau + pivot + toile (origine au mât, s'étend en +X).
// emblemFn optionnel. Retourne { pivot, cloth, phase }.
function wavingFlag(parent, x, yBase, z, poleH, clothW, clothH, K, emblemFn, phase) {
  cy(0.03, 0.035, poleH, 5, K.woodD, x, yBase + poleH / 2, z, parent);
  sp(0.045, K.white, x, yBase + poleH + 0.03, z, parent, 6);
  const pivot = grp(x, yBase + poleH - clothH * 0.55, z, parent);
  const cloth = grp(0, 0, 0, pivot);
  bx(clothW, clothH, 0.02, K.cloth, clothW / 2, 0, 0, cloth);
  bx(0.05, clothH, 0.024, K.white, 0.025, 0, 0, cloth);
  bx(clothW, 0.05, 0.024, K.white, clothW / 2, -clothH / 2 + 0.025, 0, cloth);
  if (emblemFn) {
    const em = emblemFn();
    em.position.set(clothW * 0.58, 0.02, 0.018);
    cloth.add(em);
  }
  return { pivot, cloth, phase };
}
// Bannière murale légère : traverse sur potence + pivot + toile à pointe + emblème
// simple face. faceAngle : 0 = mur face +Z. Retourne { pivot, phase }.
function bannerLight(parent, x, y, z, faceAngle, clothW, clothH, K, emblemS, phase) {
  const mount = grp(x, y, z, parent);
  mount.rotation.y = faceAngle;
  const arm = cy(0.024, 0.024, clothW + 0.16, 5, K.woodD, 0, 0, 0.1, mount);
  arm.rotation.z = Math.PI / 2;
  const pivot = grp(0, -0.02, 0.1, mount);
  bx(clothW, clothH, 0.02, K.cloth, 0, -clothH / 2, 0, pivot);
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, K.cloth, 0, -clothH + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  bx(clothW + 0.03, 0.04, 0.024, K.white, 0, -clothH + clothW * 0.42, 0, pivot);
  if (emblemS > 0) {
    const em = towerEmblem(K, emblemS);
    em.position.set(0, -clothH * 0.42, 0.016);
    pivot.add(em);
  }
  return { pivot, phase };
}
// Toile suspendue sous une traverse (halle du marché, bannières de poteau) :
// pivot en haut, toile tombante à pointe + emblème double face.
// Retourne { pivot, phase }.
function hangingCloth(parent, x, y, z, clothW, clothH, K, emblemS, phase) {
  const arm = cy(0.022, 0.022, clothW + 0.16, 5, K.woodD, x, y, z, parent);
  arm.rotation.z = Math.PI / 2;
  const pivot = grp(x, y - 0.02, z, parent);
  bx(clothW, clothH, 0.02, K.cloth, 0, -clothH / 2, 0, pivot);
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, K.cloth, 0, -clothH + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  if (emblemS > 0) {
    const e1 = towerEmblem(K, emblemS);
    e1.position.set(0, -clothH * 0.42, 0.016);
    pivot.add(e1);
    const e2 = towerEmblem(K, emblemS);
    e2.position.set(0, -clothH * 0.42, -0.016);
    e2.rotation.y = Math.PI;
    pivot.add(e2);
  }
  return { pivot, phase };
}
// Fumée de cheminée : n bouffées semi-transparentes (échelle initiale discrète,
// animée par animSmoke). s = échelle globale des bouffées.
function smokeSet(parent, ox, oy, oz, n, smokeMat, s = 1) {
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const p = sp(1, smokeMat, ox, oy, oz, parent, 6);
    p.castShadow = false;
    p.scale.setScalar(0.05 * s);
    puffs.push(p);
  }
  return { puffs, ox, oy, oz, s, rise: 1.25 };
}

// ---------- animation partagée (sans état : fonction de time + e.id) ----------
function animFlags(flags, time, idOff) {
  for (const f of flags) {
    f.pivot.rotation.y = Math.sin(time * 2.3 + f.phase + idOff) * 0.32;
    f.pivot.rotation.z = Math.sin(time * 1.6 + f.phase * 1.3 + idOff) * 0.05;
    f.cloth.scale.x = 1 + Math.sin(time * 3.4 + f.phase * 1.7 + idOff) * 0.10;
    f.cloth.scale.y = 1 + Math.sin(time * 2.9 + f.phase + idOff) * 0.04;
  }
}
function animBanners(banners, time, idOff) {
  for (const b of banners) {
    b.pivot.rotation.x = Math.sin(time * 1.8 + b.phase + idOff) * 0.05;
    b.pivot.rotation.z = Math.sin(time * 1.2 + b.phase * 1.4 + idOff) * 0.035;
  }
}
function animSmoke(sm, time, idOff) {
  if (!sm) return;
  const n = sm.puffs.length;
  for (let i = 0; i < n; i++) {
    const t = (time * 0.22 + i / n + idOff * 0.11) % 1;
    const p = sm.puffs[i];
    p.position.set(
      sm.ox + Math.sin(t * 5.0 + i * 2.1) * 0.07 + t * 0.18,
      sm.oy + t * sm.rise,
      sm.oz + Math.cos(t * 4.0 + i * 1.7) * 0.05,
    );
    p.scale.setScalar((0.03 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.15) * sm.s);
  }
}
// Flammes de lanternes / braises : pulse d'échelle autour de la taille de base.
function animFlames(flames, time, idOff) {
  for (const f of flames) {
    f.mesh.scale.setScalar(f.base * (1 + Math.sin(time * 9 + f.phase + idOff * 3) * 0.18));
  }
}
// Mise à l'échelle défensive par axe (fit borné) si l'encombrement fourni est
// plus petit que le dessin.
function fitRoot(root, w, d, designX, designZ) {
  const fit = Math.max(0.25, Math.min(1, (w - 0.05) / designX, (d - 0.05) / designZ));
  if (fit < 1) root.scale.setScalar(fit);
}

// ---------- matériaux partagés du lot (via ctx.mat uniquement) ----------
function kingdomMats(mat, pal, teamCol) {
  const K = {
    stoneL: mat(0xcfc4ae, { roughness: 0.95 }),   // calcaire clair (murs)
    stoneM: mat(0xb5a98f, { roughness: 0.95 }),   // pierre moyenne (cordons, encadrements)
    stoneD: mat(0x8a7f6a, { roughness: 1 }),      // pierre sombre (socles, soubassements)
    recess: mat(0x17120d, { roughness: 1 }),      // retrait sombre (ouvertures)
    slate: mat(0x5a6b7a, { roughness: 0.85 }),    // ardoise bleu-gris (toits)
    slateD: mat(0x44525f, { roughness: 0.9 }),    // ardoise sombre (lattes)
    slateL: mat(0x72838f, { roughness: 0.8 }),    // faîtages clairs
    wood: mat(pal.wood, { roughness: 0.9 }),      // chêne
    woodD: mat(pal.woodDark, { roughness: 0.95 }),// chêne sombre (charpente)
    plaster: mat(0xd9d2bd, { roughness: 0.95 }),  // enduit des colombages
    iron: mat(0x3a3d42, { metalness: 0.7, roughness: 0.5 }),
    steel: mat(pal.metal, { metalness: 0.75, roughness: 0.35 }),
    white: mat(pal.accent, { roughness: 0.7 }),   // tour héraldique blanche / argent
    gold: mat(0xe6c35c, { metalness: 0.85, roughness: 0.3 }),
    goldD: mat(0xb08a3a, { metalness: 0.8, roughness: 0.4 }),
    cloth: mat(teamCol.getHex(), { roughness: 0.92, side: THREE.DoubleSide }),
    clothD: mat(new THREE.Color(teamCol).multiplyScalar(0.72).getHex(),
      { roughness: 0.95, side: THREE.DoubleSide }),
    ember: mat(0xff7a2a, { emissive: 0xff5a1a, emissiveIntensity: 2.2, roughness: 0.6 }),
    flame: mat(0xffc04a, { emissive: 0xff8a1a, emissiveIntensity: 2.6, roughness: 0.5 }),
    smoke: mat(0x9a9a9a, { transparent: true, opacity: 0.32, roughness: 1 }),
    grass: mat(0x5a7a3a, { roughness: 1, flat: true }),
    grassD: mat(0x46602c, { roughness: 1, flat: true }),
    dirt: mat(0x8a7a5a, { roughness: 1, flat: true }),
    cobble: mat(0x8f8b84, { roughness: 1, flat: true }),
    wheat: mat(0xc9b04a, { roughness: 1, flat: true }),
    wheatL: mat(0xdcc45e, { roughness: 1, flat: true }),
    hay: mat(0xbfa04a, { roughness: 1, flat: true }),
    hayD: mat(0xa8893c, { roughness: 1, flat: true }),
    leaf: mat(0x4a6a2a, { roughness: 1, flat: true }),
    leafD: mat(0x3a541f, { roughness: 1, flat: true }),
    trunk: mat(0x5a4632, { roughness: 0.95 }),
    rock: mat(0x8a8578, { roughness: 1, flat: true }),
    coal: mat(0x2a2a2e, { roughness: 1, flat: true }),
    water: mat(0x4a7a8a, { roughness: 0.4, metalness: 0.1 }),
    coat: mat(0x7a5a3a, { roughness: 0.9 }),      // robe du cheval
    mane: mat(0x3a2a1a, { roughness: 0.95 }),
    targetW: mat(0xe8e0d0, { roughness: 0.9 }),
    targetR: mat(0xa03a2a, { roughness: 0.9 }),
    targetY: mat(0xd8b04a, { roughness: 0.9 }),
    flowerR: mat(0xb04a5a, { roughness: 0.9 }),
    flowerW: mat(0xe0d8c8, { roughness: 0.9 }),
    glassB: mat(0x3a5a9a, { emissive: 0x1a2a5a, emissiveIntensity: 0.6, roughness: 0.4 }),
    glassR: mat(0x9a3a3a, { emissive: 0x5a1a1a, emissiveIntensity: 0.6, roughness: 0.4 }),
    glassG: mat(0xd8b04a, { emissive: 0x6a4a00, emissiveIntensity: 0.6, roughness: 0.4 }),
    glassGr: mat(0x3a7a4a, { emissive: 0x1a4a2a, emissiveIntensity: 0.6, roughness: 0.4 }),
  };
  K.win = { recess: K.recess, frame: K.stoneM, iron: K.iron };
  K.winW = { recess: K.recess, frame: K.woodD, iron: K.iron };
  return K;
}

// =====================================================================
// FERME DE BLÉ (farm, R26) — produces food. 3×3 tuiles → w × d = 6 × 6 m.
// Champs de blé clos de piquets-lisse, grange à colombages et grand toit
// d'ardoise à portes ouvertes sur le foin, appentis à bois, meules, puits à
// toit, arbre. Animation : blé et houppier au vent, drapeau, seau du puits.
// =====================================================================
export function buildFarm(ctx) {
  const { mat, pal, teamCol, w = 6, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], wheat: [], canopies: [] };
  const Y0 = 0.08;

  ground(root, 5.8, 5.8, K.grass, 0, 0);
  ground(root, 1.2, 2.4, K.dirt, 1.3, 1.7, Y0 + 0.01, 0.02); // chemin vers la grange

  // ---------- champ de blé (avant-gauche) ----------
  ground(root, 2.8, 2.3, K.dirt, -1.3, 1.55, Y0 + 0.02, 0.1);
  for (let i = 0; i < 5; i++) {
    const rowG = grp(-1.3, Y0 + 0.12, 0.62 + i * 0.46, root);
    bx(2.6, 0.12, 0.16, K.wheat, 0, 0, 0, rowG);
    for (const tx of [-0.9, 0, 0.9]) cn(0.07, 0.24, 5, K.wheatL, tx, 0.14, 0, rowG);
    parts.wheat.push({ pivot: rowG, phase: i * 0.9 });
  }
  fenceLine(root, -2.75, 0.35, -2.75, 2.75, K);
  fenceLine(root, -2.75, 2.75, -0.9, 2.75, K);
  fenceLine(root, -0.3, 2.75, 0.15, 2.75, K);
  fenceLine(root, 0.15, 2.75, 0.15, 0.35, K);

  // ---------- grange (arrière-droit, centre 1.35 / -1.15) ----------
  const BX = 1.35, BZ = -1.15;
  bx(2.7, 0.45, 2.3, K.stoneD, BX, Y0 + 0.225, BZ, root);
  bx(2.5, 1.5, 2.1, K.wood, BX, Y0 + 0.45 + 0.75, BZ, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.12, 1.5, 0.12, K.woodD, BX + sx * 1.19, Y0 + 1.2, BZ + sz * 0.99, root);
  // colombages de façade (+Z)
  const fz = BZ + 1.06;
  bx(2.5, 0.1, 0.06, K.woodD, BX, Y0 + 1.85, fz, root);
  for (const sx of [-1, 1]) {
    const br = bx(0.09, 1.2, 0.06, K.woodD, BX + sx * 0.62, Y0 + 1.2, fz, root);
    br.rotation.z = sx * 0.5;
  }
  const roof = gableRoof(2.9, 2.5, 1.05, K);
  roof.position.set(BX, Y0 + 1.95, BZ);
  root.add(roof);
  const diamond = bx(0.9, 0.9, 0.08, K.woodD, BX, Y0 + 2.35, BZ + 1.26, root);
  diamond.rotation.z = Math.PI / 4; // pignon plein
  // grandes portes ouvertes sur le foin
  bx(1.3, 1.2, 0.08, K.woodD, BX, Y0 + 1.05, BZ + 1.06, root);
  for (const sx of [-1, 1]) {
    const panel = bx(0.58, 1.1, 0.06, K.wood, BX + sx * 0.34, Y0 + 1.0, BZ + 1.14, root);
    panel.rotation.y = -sx * 0.35;
    bx(0.5, 0.06, 0.02, K.iron, BX + sx * 0.34, Y0 + 1.25, BZ + 1.18, root);
  }
  bx(1.0, 0.5, 0.3, K.hay, BX, Y0 + 0.7, BZ + 0.85, root);
  // appentis à bois à gauche de la grange
  const LX = -0.55, LZ = -1.3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.08, 1.1, 0.08, K.woodD, LX + sx * 0.55, Y0 + 0.55, LZ + sz * 0.45, root);
  const lean = bx(1.3, 0.06, 1.2, K.woodD, LX, Y0 + 1.22, LZ, root);
  lean.rotation.x = -0.18;
  for (let i = 0; i < 3; i++) {
    const log = cy(0.07, 0.07, 0.9, 5, K.wood, LX, Y0 + 0.18 + i * 0.15, LZ + 0.1, root);
    log.rotation.z = Math.PI / 2;
  }
  // meules
  hayStack(root, 2.5, Y0, 0.9, K, 1);
  hayStack(root, 2.6, Y0, -0.15, K, 0.85);

  // ---------- puits (avant-droit) ----------
  parts.wellBucket = well(root, 2.1, Y0, 2.0, K);

  // ---------- arbre, tonneau, caisse, rochers ----------
  const t = tree(root, -2.2, Y0, -2.1, K, 1.05, 0.4);
  parts.canopies.push(t);
  barrel(root, 0.35, Y0, 0.9, K);
  crate(root, 0.6, Y0, 0.3, K, 0.9);
  rock(root, -2.5, Y0, 0.1, K, 0.22);
  rock(root, 2.5, Y0, 2.5, K, 0.2);
  bush(root, -2.4, Y0, -0.9, K, 0.2);

  // pennon teamCol au faîtage de la grange
  parts.flags.push(wavingFlag(root, BX, Y0 + 3.0, BZ + 0.9, 0.9, 0.42, 0.26, K, null, 0.8));

  fitRoot(root, w, d, 5.8, 5.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    for (const r of parts.wheat) {
      r.pivot.rotation.z = Math.sin(time * 1.2 + r.phase + idOff) * 0.035;
      r.pivot.rotation.x = Math.sin(time * 0.9 + r.phase * 1.3 + idOff) * 0.02;
    }
    for (const c of parts.canopies) {
      c.pivot.rotation.z = Math.sin(time * 1.1 + c.phase + idOff) * 0.03;
      c.pivot.rotation.x = Math.sin(time * 0.8 + c.phase * 1.2 + idOff) * 0.022;
    }
    if (parts.wellBucket) parts.wellBucket.rotation.x = Math.sin(time * 0.8 + idOff) * 0.06;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// MANOIR (manor, R27) — popCap 10, tags house. 3×3 → 6 × 6 m.
// Rez-de-chaussée de calcaire, étage à colombages, toit d'ardoise à
// cross-gable saillant à panneau vert et tour blanche, cheminées fumantes,
// porte arquée à marches et balustrades, bannières teamCol, drapeau.
// =====================================================================
export function buildManor(ctx) {
  const { mat, pal, teamCol, w = 6, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };
  const Y0 = 0.08;

  ground(root, 5.6, 5.6, K.grass, 0, 0);
  ground(root, 1.4, 1.6, K.cobble, 0, 2.0, Y0 + 0.01, 0.02);
  for (const sx of [-1, 1]) {
    bx(0.9, 0.15, 0.5, K.leafD, sx * 1.7, Y0 + 0.07, 2.3, root); // plates-bandes
    sp(0.05, K.flowerR, sx * 1.7 - 0.2, Y0 + 0.18, 2.3, root, 6);
    sp(0.05, K.flowerW, sx * 1.7 + 0.15, Y0 + 0.18, 2.35, root, 6);
  }

  // ---------- corps de logis (centre 0 / -0.9) ----------
  const HZ = -0.9;
  bx(3.6, 0.3, 2.9, K.stoneD, 0, Y0 + 0.15, HZ, root);
  bx(3.4, 1.4, 2.7, K.stoneL, 0, Y0 + 0.3 + 0.7, HZ, root);       // rez-de-chaussée (→1,78)
  bx(3.42, 0.04, 2.72, K.stoneD, 0, Y0 + 0.85, HZ, root);          // joints d'appareil
  bx(3.42, 0.04, 2.72, K.stoneD, 0, Y0 + 1.35, HZ, root);
  bx(3.2, 1.2, 2.5, K.plaster, 0, Y0 + 1.7 + 0.6, HZ, root);       // étage (→2,98)
  // colombages de l'étage
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.14, 1.2, 0.14, K.woodD, sx * 1.53, Y0 + 2.3, HZ + sz * 1.18, root);
  const ufz = HZ + 1.26;
  bx(3.2, 0.12, 0.08, K.woodD, 0, Y0 + 1.78, ufz, root);
  bx(3.2, 0.12, 0.08, K.woodD, 0, Y0 + 2.9, ufz, root);
  for (const sx of [-1, 1]) {
    const br = bx(0.1, 0.9, 0.06, K.woodD, sx * 0.85, Y0 + 2.34, ufz, root);
    br.rotation.z = sx * 0.55;
    const br2 = bx(0.1, 0.9, 0.06, K.woodD, sx * 1.35, Y0 + 2.34, ufz, root);
    br2.rotation.z = -sx * 0.55;
  }
  // toit principal (faîtage along Z, pignon face +Z)
  const roof = gableRoof(3.7, 3.0, 1.5, K);
  roof.position.set(0, Y0 + 2.9, HZ);
  root.add(roof);
  // cross-gable saillant à panneau vert + tour blanche
  bx(1.3, 0.9, 1.0, K.plaster, 0, Y0 + 2.15, 0.95, root);
  const cross = gableRoof(1.6, 1.2, 0.8, K);
  cross.position.set(0, Y0 + 2.6, 0.95);
  root.add(cross);
  bx(0.9, 0.55, 0.06, K.cloth, 0, Y0 + 2.85, 1.57, root);          // panneau vert du pignon
  const em = towerEmblem(K, 3.0);
  em.position.set(0, Y0 + 2.85, 1.61);
  root.add(em);
  sp(0.05, K.white, 0, Y0 + 3.44, 1.55, root, 6);                  // fleuron du faîtage
  // cheminées (celle de gauche fume)
  chimney(root, -1.3, Y0 + 2.9, HZ - 0.7, 1.1, K, parts, true, 4, 1.1);
  chimney(root, 1.3, Y0 + 2.9, HZ + 0.7, 0.9, K, parts, false);
  // porte arquée + marches + balustrades (façade +Z, z = 0,45)
  const dz = HZ + 1.36;
  tor(0.42, 0.06, K.stoneM, 0, Y0 + 1.3, dz, root, Math.PI);
  bx(0.8, 1.0, 0.08, K.woodD, 0, Y0 + 0.8, dz, root);
  for (const sx of [-1, 1]) bx(0.12, 1.0, 0.1, K.stoneM, sx * 0.46, Y0 + 0.8, dz, root);
  bx(1.2, 0.12, 0.4, K.stoneM, 0, Y0 + 0.06, dz + 0.3, root);
  bx(1.0, 0.12, 0.3, K.stoneM, 0, Y0 + 0.18, dz + 0.15, root);
  for (const sx of [-1, 1]) {
    bx(0.15, 0.5, 0.9, K.stoneL, sx * 0.78, Y0 + 0.25, dz + 0.45, root);
    bx(0.19, 0.07, 0.94, K.stoneM, sx * 0.78, Y0 + 0.53, dz + 0.45, root);
  }
  // fenêtres
  for (const sx of [-1, 1]) {
    const wg = windowUnit(0.34, 0.44, K.winW);
    wg.position.set(sx * 1.1, Y0 + 1.1, dz);
    root.add(wg);
  }
  for (const sx of [-1, 1]) {
    const wu = windowUnit(0.3, 0.4, K.winW);
    wu.position.set(sx * 0.9, Y0 + 2.35, ufz);
    root.add(wu);
  }
  // bannières teamCol à tour blanche de part et d'autre de la porte
  parts.banners.push(bannerLight(root, -0.95, Y0 + 1.95, dz, 0, 0.4, 0.8, K, 2.2, 0.5));
  parts.banners.push(bannerLight(root, 0.95, Y0 + 1.95, dz, 0, 0.4, 0.8, K, 2.2, 1.9));
  // arbustes coniques
  for (const sx of [-1, 1]) cn(0.22, 0.6, 7, K.leaf, sx * 1.95, Y0 + 0.3, 1.9, root);
  bush(root, -2.3, Y0, 0.6, K, 0.2);
  bush(root, 2.3, Y0, 0.4, K, 0.22);
  // drapeau au faîtage
  parts.flags.push(wavingFlag(root, 0, Y0 + 4.4, HZ, 1.1, 0.5, 0.32, K,
    () => towerEmblem(K, 2.0), 2.6));

  fitRoot(root, w, d, 5.6, 5.6);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animSmoke(parts.smoke, time, idOff);
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CAMP DE BUCHERONS (lumber_camp, R28) — dropoff wood. 2×2 → 4 × 4 m.
// Cabane en rondins à cheminée de pierre fumante, appentis à bûches empilées,
// billot + hache, stère, roue de charroi, tonneau, clôture. Animation : fumée,
// pennon teamCol.
// =====================================================================
export function buildLumberCamp(ctx) {
  const { mat, pal, teamCol, w = 4, d = 4 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };
  const Y0 = 0.08;

  ground(root, 3.8, 3.8, K.grassD, 0, 0);
  ground(root, 1.0, 1.4, K.dirt, 0.4, 1.2, Y0 + 0.01, 0.02);

  // ---------- cabane en rondins (arrière-gauche, centre -0.7 / -0.7) ----------
  const CX = -0.7, CZ = -0.7;
  bx(1.8, 1.2, 1.6, K.woodD, CX, Y0 + 0.6, CZ, root);               // âme de la cabane
  for (let i = 0; i < 5; i++) {                                      // rondins façade +Z
    const log = cy(0.09, 0.09, 1.9, 6, K.wood, CX, Y0 + 0.14 + i * 0.24, CZ + 0.83, root);
    log.rotation.z = Math.PI / 2;
  }
  for (let i = 0; i < 4; i++) {                                      // rondins pignon +X
    const log = cy(0.09, 0.09, 1.7, 6, K.wood, CX + 0.93, Y0 + 0.14 + i * 0.24, CZ, root);
    log.rotation.x = Math.PI / 2;
  }
  const roof = gableRoof(2.2, 2.0, 0.7, K);
  roof.position.set(CX, Y0 + 1.2, CZ);
  root.add(roof);
  const dg = bx(0.7, 0.7, 0.08, K.woodD, CX, Y0 + 1.45, CZ + 1.01, root);
  dg.rotation.z = Math.PI / 4;                                       // pignon
  chimney(root, CX - 0.55, Y0 + 1.2, CZ - 0.45, 1.3, K, parts, true, 4, 1.0);
  bx(0.5, 0.9, 0.07, K.woodD, CX + 0.35, Y0 + 0.53, CZ + 0.86, root); // porte
  const win = windowUnit(0.26, 0.28, K.winW);
  win.position.set(CX - 0.45, Y0 + 0.75, CZ + 0.86);
  root.add(win);

  // ---------- appentis à bûches (droite) ----------
  const SX = 1.15, SZ = -0.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.08, 1.2, 0.08, K.woodD, SX + sx * 0.55, Y0 + 0.6, SZ + sz * 0.5, root);
  const lean = bx(1.3, 0.06, 1.2, K.woodD, SX, Y0 + 1.3, SZ, root);
  lean.rotation.x = -0.2;
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) {          // bûches, bouts face +Z
    const log = cy(0.09, 0.09, 0.8, 6, K.wood, SX - 0.3 + i * 0.3, Y0 + 0.16 + r * 0.2, SZ, root);
    log.rotation.x = Math.PI / 2;
  }

  // ---------- billot + hache (avant-centre) ----------
  cy(0.22, 0.26, 0.35, 7, K.trunk, 0.3, Y0 + 0.175, 1.2, root);
  const axeH = bx(0.04, 0.5, 0.04, K.wood, 0.3, Y0 + 0.55, 1.2, root);
  axeH.rotation.z = 0.5;
  bx(0.14, 0.09, 0.03, K.steel, 0.42, Y0 + 0.75, 1.2, root);
  // stère (avant-gauche)
  for (let i = 0; i < 3; i++) {
    const log = cy(0.08, 0.08, 1.0, 6, K.wood, -1.2, Y0 + 0.12 + (i % 2) * 0.16, 1.1 + Math.floor(i / 2) * 0.18, root);
    log.rotation.z = Math.PI / 2;
  }
  for (let i = 0; i < 2; i++) {
    const log = cy(0.08, 0.08, 1.0, 6, K.woodD, -1.2, Y0 + 0.44, 1.15 + i * 0.18, root);
    log.rotation.z = Math.PI / 2;
  }
  // roue de charroi adossée à la cabane
  const wheel = grp(-1.35, Y0 + 0.42, -0.1, root);
  wheel.rotation.y = 0.5;
  wheel.rotation.z = 0.14;
  tor(0.34, 0.05, K.woodD, 0, 0, 0, wheel);
  bx(0.62, 0.05, 0.04, K.woodD, 0, 0, 0, wheel);
  bx(0.05, 0.62, 0.04, K.woodD, 0, 0, 0, wheel);
  const hub = cy(0.06, 0.06, 0.08, 8, K.iron, 0, 0, 0, wheel);
  hub.rotation.x = Math.PI / 2;
  barrel(root, 0.9, Y0, 0.9, K, 0.9);
  crate(root, -0.2, Y0, 1.7, K, 0.8);
  fenceLine(root, 1.9, 1.9, 1.9, 0.2, K, { h: 0.5 });
  rock(root, 1.6, Y0, 1.6, K, 0.18);
  bush(root, -1.7, Y0, 1.7, K, 0.18);
  // pennon teamCol à l'appentis
  parts.flags.push(wavingFlag(root, SX + 0.45, Y0 + 1.3, SZ + 0.5, 0.8, 0.36, 0.24, K, null, 1.4));

  fitRoot(root, w, d, 3.8, 3.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animSmoke(parts.smoke, time, idOff);
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// HAUT FOURNEAU (blast_furnace, R29) — refines ironOre→iron, dropoff.
// 2×2 → 4 × 4 m. Fourneau de pierre taluté à gueulard arqué incandescent
// (root.userData.ember + pulse du rig), rigole de fonte vers les moules de
// sable, roue hydraulique animée, appentis à soufflets, tas de charbon,
// fumée au gueulard. Animation : fumée, braise, roue, pennon.
// =====================================================================
export function buildBlastFurnace(ctx) {
  const { mat, pal, teamCol, w = 4, d = 4 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], flames: [] };
  const Y0 = 0.08;

  ground(root, 3.8, 3.8, K.dirt, 0, 0);
  ground(root, 2.2, 1.2, K.cobble, 0.3, 1.2, Y0 + 0.01, 0.02);      // aire de coulée

  // ---------- fourneau taluté (centre -0.3 / -0.8) ----------
  const FX = -0.3, FZ = -0.8;
  cy(0.75, 0.95, 1.0, 8, K.stoneD, FX, Y0 + 0.5, FZ, root);
  cy(0.6, 0.75, 0.9, 8, K.stoneM, FX, Y0 + 1.45, FZ, root);
  cy(0.5, 0.6, 0.8, 8, K.stoneL, FX, Y0 + 2.3, FZ, root);
  cy(0.56, 0.56, 0.12, 8, K.stoneD, FX, Y0 + 2.76, FZ, root);        // couronnement
  parts.smoke = smokeSet(root, FX, Y0 + 2.95, FZ, 5, K.smoke, 1.2);
  // gueulard arqué incandescent (face +Z)
  const gz = FZ + 0.82;
  tor(0.3, 0.06, K.stoneD, FX, Y0 + 0.62, gz, root, Math.PI);
  bx(0.5, 0.5, 0.06, K.recess, FX, Y0 + 0.42, gz, root);
  const ember = bx(0.36, 0.24, 0.05, K.ember, FX, Y0 + 0.36, gz + 0.03, root);
  ember.castShadow = false;
  root.userData.ember = ember;                                       // hook générique entities.js
  parts.ember = ember;
  parts.flames.push({ mesh: ember, base: 1, phase: 0.7 });
  // rigole de fonte vers les moules de sable (avant-droit)
  for (let i = 0; i < 3; i++)
    bx(0.16, 0.1, 0.3, K.stoneD, FX + 0.35 + i * 0.28, Y0 + 0.05, gz + 0.25 + i * 0.22, root);
  const flow = bx(0.07, 0.03, 0.9, K.ember, FX + 0.62, Y0 + 0.11, gz + 0.55, root);
  flow.rotation.y = -0.5;
  flow.castShadow = false;
  bx(0.7, 0.12, 0.5, K.hayD, 1.0, Y0 + 0.06, 1.35, root);            // lit de sable
  for (let i = 0; i < 3; i++)
    bx(0.12, 0.08, 0.2, K.recess, 0.75 + i * 0.22, Y0 + 0.14, 1.35, root); // moules
  for (let i = 0; i < 2; i++)
    bx(0.1, 0.06, 0.18, K.steel, 0.85 + i * 0.22, Y0 + 0.15, 1.6, root);   // lingots frais

  // ---------- appentis à soufflets (gauche) ----------
  const LX = -1.45, LZ = 0.3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.07, 1.0, 0.07, K.woodD, LX + sx * 0.4, Y0 + 0.5, LZ + sz * 0.4, root);
  const leanL = bx(1.0, 0.06, 1.0, K.woodD, LX, Y0 + 1.08, LZ, root);
  leanL.rotation.x = -0.2;
  bx(0.5, 0.3, 0.35, K.wood, LX, Y0 + 0.3, LZ, root);                // soufflet
  bx(0.4, 0.06, 0.3, K.woodD, LX, Y0 + 0.5, LZ, root);
  tube(LX + 0.25, Y0 + 0.3, LZ, FX - 0.55, Y0 + 0.5, FZ + 0.5, 0.03, K.iron, root, 4);

  // ---------- appentis + roue hydraulique (droite) ----------
  const RX = 1.3, RZ = -0.9;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.08, 1.3, 0.08, K.woodD, RX + sx * 0.45, Y0 + 0.65, RZ + sz * 0.45, root);
  const roofR = gableRoof(1.2, 1.2, 0.45, K);
  roofR.position.set(RX, Y0 + 1.3, RZ);
  root.add(roofR);
  bx(0.7, 0.5, 0.5, K.wood, RX, Y0 + 0.33, RZ, root);                // coffre du mécanisme
  const wheelPivot = grp(RX + 0.52, Y0 + 0.62, RZ, root);            // roue dans le plan YZ
  parts.wheel = wheelPivot;
  const rim = tor(0.42, 0.055, K.woodD, 0, 0, 0, wheelPivot);
  rim.rotation.y = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const sp1 = bx(0.04, 0.8, 0.05, K.woodD, 0, 0, 0, wheelPivot);
    sp1.rotation.x = (i / 3) * Math.PI;
  }
  const hubW = cy(0.07, 0.07, 0.14, 8, K.iron, 0, 0, 0, wheelPivot);
  hubW.rotation.z = Math.PI / 2;
  tube(RX + 0.2, Y0 + 0.62, RZ, RX + 0.52, Y0 + 0.62, RZ, 0.04, K.iron, root, 4); // arbre

  // ---------- tas de charbon (avant-gauche) ----------
  cn(0.32, 0.3, 7, K.coal, -1.3, Y0 + 0.15, 1.5, root);
  sp(0.14, K.coal, -1.05, Y0 + 0.1, 1.65, root, 6);
  sp(0.12, K.coal, -1.5, Y0 + 0.09, 1.7, root, 6);
  bx(0.9, 0.25, 0.08, K.stoneM, -1.3, Y0 + 0.12, 1.85, root);        // muret du parc
  bx(0.08, 0.25, 0.5, K.stoneM, -1.72, Y0 + 0.12, 1.6, root);
  barrel(root, 0.2, Y0, 0.6, K, 0.85);
  rock(root, 1.7, Y0, 1.7, K, 0.18);
  bush(root, -1.7, Y0, -1.5, K, 0.18);
  // pennon teamCol à l'appentis droit
  parts.flags.push(wavingFlag(root, RX - 0.45, Y0 + 1.3, RZ + 0.45, 0.8, 0.36, 0.24, K, null, 2.2));

  fitRoot(root, w, d, 3.8, 3.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animSmoke(parts.smoke, time, idOff);
    animFlames(parts.flames, time, idOff);
    if (parts.wheel) parts.wheel.rotation.x = time * 0.7 + idOff;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// HOTEL DES MONNAIES ROYAL (royal_mint, R31) — refines goldOre→gold,
// produces gold, dropoff. 2×2 → 4 × 4 m. Bâtiment de calcaire à pilastres,
// fronton à balance d'or et médaillon, portail arqué à colonnes et marches,
// bannières teamCol, aile de forge braisée, table de lingots, pièce dorée
// qui tourne sur son support (ud.coin). Animation : fumée, bannières,
// braise, pièce, drapeau.
// =====================================================================
export function buildRoyalMint(ctx) {
  const { mat, pal, teamCol, w = 4, d = 4 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], flames: [] };
  const Y0 = 0.08;

  ground(root, 3.8, 3.8, K.cobble, 0, 0);
  ground(root, 3.8, 0.4, K.grassD, 0, -1.7, Y0 + 0.005, 0.05);

  // ---------- corps principal (centre 0.25 / -0.55) ----------
  const MX = 0.25, MZ = -0.55;
  bx(2.7, 0.22, 2.3, K.stoneD, MX, Y0 + 0.11, MZ, root);
  bx(2.5, 1.9, 2.1, K.stoneL, MX, Y0 + 0.22 + 0.95, MZ, root);       // (→2,20)
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.16, 1.9, 0.16, K.stoneM, MX + sx * 1.17, Y0 + 1.17, MZ + sz * 0.97, root);
  const mfz = MZ + 1.06;
  for (const sx of [-1, 1])
    bx(0.14, 1.9, 0.1, K.stoneM, MX + sx * 0.55, Y0 + 1.17, mfz, root); // pilastres de façade
  bx(2.7, 0.16, 2.3, K.stoneM, MX, Y0 + 2.28, MZ, root);              // entablement
  // fronton : rampants + tympan + balance d'or dans une couronne
  for (const sx of [-1, 1]) {
    const rake = bx(1.5, 0.1, 0.3, K.stoneL, MX + sx * 0.42, Y0 + 2.62, mfz, root);
    rake.rotation.z = -sx * 0.52;
  }
  bx(1.1, 0.5, 0.06, K.recess, MX, Y0 + 2.5, mfz - 0.02, root);
  tor(0.26, 0.035, K.goldD, MX, Y0 + 2.52, mfz + 0.04, root);
  cy(0.02, 0.02, 0.4, 5, K.gold, MX, Y0 + 2.52, mfz + 0.07, root);    // fléau de la balance
  bx(0.5, 0.03, 0.03, K.gold, MX, Y0 + 2.66, mfz + 0.07, root);
  for (const sx of [-1, 1]) {
    bx(0.015, 0.12, 0.015, K.goldD, MX + sx * 0.22, Y0 + 2.6, mfz + 0.07, root);
    cy(0.07, 0.05, 0.03, 8, K.gold, MX + sx * 0.22, Y0 + 2.52, mfz + 0.07, root);
  }
  circ(0.09, 12, K.gold, MX, Y0 + 2.95, mfz - 0.06, root);            // médaillon du fronton
  // toit en pavillon d'ardoise + boules d'angle + cheminée fumante
  bx(2.9, 0.06, 2.5, K.slateD, MX, Y0 + 2.4, MZ, root);
  const hip = cn(1.75, 0.85, 4, K.slate, MX, Y0 + 2.86, MZ, root);
  hip.rotation.y = Math.PI / 4;
  hip.scale.z = 0.88;
  for (const sx of [-1, 1]) sp(0.07, K.stoneL, MX + sx * 1.3, Y0 + 2.5, mfz + 0.12, root, 6);
  chimney(root, MX - 1.1, Y0 + 2.4, MZ - 0.75, 1.0, K, parts, true, 4, 1.0);
  // portail arqué à colonnes + marches (façade +Z)
  tor(0.5, 0.07, K.stoneM, MX, Y0 + 1.5, mfz + 0.03, root, Math.PI);
  bx(0.9, 1.1, 0.08, K.woodD, MX, Y0 + 0.95, mfz + 0.03, root);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++)
    sp(0.025, K.gold, MX + sx * 0.2, Y0 + 0.6 + i * 0.5, mfz + 0.08, root, 6);
  for (const sx of [-1, 1]) {
    cy(0.1, 0.12, 1.5, 8, K.stoneL, MX + sx * 0.78, Y0 + 0.97, mfz + 0.14, root);
    bx(0.26, 0.1, 0.26, K.stoneM, MX + sx * 0.78, Y0 + 0.27, mfz + 0.14, root);
    bx(0.26, 0.1, 0.26, K.stoneM, MX + sx * 0.78, Y0 + 1.72, mfz + 0.14, root);
  }
  bx(1.6, 0.12, 0.35, K.stoneM, MX, Y0 + 0.06, mfz + 0.3, root);
  bx(1.4, 0.12, 0.3, K.stoneM, MX, Y0 + 0.18, mfz + 0.18, root);
  bx(1.2, 0.12, 0.25, K.stoneM, MX, Y0 + 0.3, mfz + 0.08, root);
  // bannières teamCol à tour blanche encadrant le portail
  parts.banners.push(bannerLight(root, MX - 1.05, Y0 + 1.95, mfz, 0, 0.38, 0.75, K, 2.2, 0.9));
  parts.banners.push(bannerLight(root, MX + 1.05, Y0 + 1.95, mfz, 0, 0.38, 0.75, K, 2.2, 2.4));

  // ---------- aile de forge (gauche) à gueule braisée ----------
  const WX = -1.3, WZ = -0.7;
  bx(1.1, 1.2, 1.5, K.stoneM, WX, Y0 + 0.6, WZ, root);
  const wingRoof = gableRoof(1.3, 1.7, 0.5, K);
  wingRoof.position.set(WX, Y0 + 1.2, WZ);
  root.add(wingRoof);
  const wfz = WZ + 0.76;
  tor(0.3, 0.05, K.stoneD, WX, Y0 + 0.72, wfz, root, Math.PI);
  bx(0.5, 0.5, 0.06, K.recess, WX, Y0 + 0.5, wfz, root);
  const forge = bx(0.34, 0.22, 0.05, K.ember, WX, Y0 + 0.44, wfz + 0.03, root);
  forge.castShadow = false;
  root.userData.ember = forge;                                       // hook générique entities.js
  parts.ember = forge;
  parts.flames.push({ mesh: forge, base: 1, phase: 2.1 });

  // ---------- table de lingots d'or (avant-droit) ----------
  const TX = 1.35, TZ = 1.5;
  bx(0.9, 0.06, 0.5, K.wood, TX, Y0 + 0.75, TZ, root);
  for (const sx of [-1, 1]) bx(0.08, 0.7, 0.45, K.woodD, TX + sx * 0.35, Y0 + 0.37, TZ, root);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++)
    bx(0.16, 0.07, 0.09, K.gold, TX - 0.24 + i * 0.24, Y0 + 0.82 + r * 0.08, TZ, root);
  crate(root, 0.85, Y0, 1.75, K, 0.9);
  barrel(root, -0.65, Y0, 1.7, K, 0.9);

  // ---------- pièce dorée qui tourne sur son support (avant-gauche) ----------
  const CX2 = -1.5, CZ2 = 1.6;
  cy(0.03, 0.05, 1.0, 5, K.woodD, CX2, Y0 + 0.5, CZ2, root);
  bx(0.3, 0.04, 0.04, K.woodD, CX2, Y0 + 1.0, CZ2, root);
  const coin = cy(0.2, 0.2, 0.05, 16, K.gold, CX2, Y0 + 1.18, CZ2, root);
  coin.rotation.x = Math.PI / 2;
  root.userData.coin = coin;                                         // hook générique entities.js
  parts.coin = coin;
  rock(root, 1.7, Y0, -1.6, K, 0.18);
  bush(root, -1.75, Y0, 0.9, K, 0.18);
  bush(root, 1.7, Y0, 0.6, K, 0.16);
  // drapeau au sommet du pavillon
  parts.flags.push(wavingFlag(root, MX, Y0 + 3.3, MZ, 0.8, 0.4, 0.26, K, null, 1.7));

  fitRoot(root, w, d, 3.8, 3.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animSmoke(parts.smoke, time, idOff);
    animFlames(parts.flames, time, idOff);
    if (parts.coin) parts.coin.rotation.z = time * 2 + idOff;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CASERNE (barracks, R32) — trains levy/man_at_arms/pikeman/engineer.
// 3×3 → 6 × 6 m. Halle longue : rez-de-chaussée de pierre à porte arquée,
// étage à colombages, grand toit d'ardoise à 2 lucarnes et 2 cheminées
// (une fume), bannière de pignon teamCol, appentis d'armes (lances, écus à
// tour blanche), mannequin d'entraînement, 2 drapeaux teamCol.
// =====================================================================
export function buildBarracks(ctx) {
  const { mat, pal, teamCol, w = 6, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };
  const Y0 = 0.08;

  ground(root, 5.8, 5.8, K.cobble, 0, 0);
  ground(root, 5.8, 0.5, K.grassD, 0, 2.7, Y0 + 0.005, 0.05);
  ground(root, 5.8, 0.5, K.grassD, 0, -2.7, Y0 + 0.005, 0.05);

  // ---------- halle (centre -0.5 / -1.3, grand axe along X) ----------
  const HX = -0.5, HZ = -1.3;
  bx(3.6, 0.2, 2.3, K.stoneD, HX, Y0 + 0.1, HZ, root);
  bx(3.4, 1.2, 2.1, K.stoneL, HX, Y0 + 0.2 + 0.6, HZ, root);         // (→1,48)
  const hfz = HZ + 1.06;
  tor(0.35, 0.06, K.stoneM, HX - 0.8, Y0 + 1.0, hfz, root, Math.PI); // porte arquée
  bx(0.66, 0.85, 0.08, K.woodD, HX - 0.8, Y0 + 0.62, hfz, root);
  for (const sx of [-1, 1]) bx(0.1, 0.85, 0.1, K.stoneM, HX - 0.8 + sx * 0.38, Y0 + 0.62, hfz, root);
  bx(3.2, 1.1, 1.9, K.plaster, HX, Y0 + 1.4 + 0.55, HZ, root);       // étage (→2,58)
  for (const px of [-1.5, 0, 1.5]) for (const sz of [-1, 1])
    bx(0.12, 1.1, 0.12, K.woodD, HX + px, Y0 + 1.95, HZ + sz * 0.9, root);
  bx(3.2, 0.1, 0.07, K.woodD, HX, Y0 + 1.45, HZ + 0.96, root);
  bx(3.2, 0.1, 0.07, K.woodD, HX, Y0 + 2.5, HZ + 0.96, root);
  for (const sx of [-1, 1]) {
    const br = bx(0.09, 0.8, 0.06, K.woodD, HX + sx * 0.75, Y0 + 1.97, HZ + 0.97, root);
    br.rotation.z = sx * 0.5;
  }
  const roof = gableRoof(2.5, 3.8, 1.15, K);                          // faîtage along X
  roof.rotation.y = Math.PI / 2;
  roof.position.set(HX, Y0 + 2.5, HZ);
  root.add(roof);
  // bannière de pignon (extrémité -X)
  parts.banners.push(bannerLight(root, HX - 1.91, Y0 + 2.9, HZ, -Math.PI / 2, 0.45, 0.85, K, 2.4, 1.2));
  // lucarnes sur le pan +Z
  dormer(root, HX - 0.7, Y0 + 2.75, HZ + 0.75, K, 1);
  dormer(root, HX + 0.9, Y0 + 2.75, HZ + 0.75, K, 1);
  chimney(root, HX - 1.1, Y0 + 2.5, HZ - 0.6, 1.0, K, parts, true, 4, 1.0);
  chimney(root, HX + 1.3, Y0 + 2.5, HZ - 0.6, 0.8, K, parts, false);

  // ---------- appentis d'armes (avant-droit) ----------
  const AX = 1.7, AZ = 0.8;
  for (const px of [-0.8, 0.8]) for (const pz of [-0.5, 0.5])
    bx(0.1, 1.5, 0.1, K.woodD, AX + px, Y0 + 0.75, AZ + pz, root);
  const lean = bx(1.9, 0.07, 1.3, K.slate, AX, Y0 + 1.62, AZ, root);
  lean.rotation.x = -0.22;
  bx(1.7, 0.08, 0.08, K.woodD, AX, Y0 + 1.35, AZ + 0.55, root);
  // ratelier de lances
  for (const sx of [-1, 1]) {
    const af = bx(0.06, 0.9, 0.06, K.woodD, AX + sx * 0.5, Y0 + 0.45, AZ + 0.1, root);
    af.rotation.z = sx * 0.35;
  }
  bx(1.2, 0.06, 0.06, K.woodD, AX, Y0 + 0.85, AZ + 0.1, root);
  for (let i = 0; i < 5; i++)
    spear(root, AX - 0.44 + i * 0.22, Y0 + 0.12, AZ + 0.18, 1.5, K, -0.12);
  // écus teamCol à tour blanche suspendus à la poutre de l'appentis
  shield(root, AX - 0.4, Y0 + 1.05, AZ + 0.58, 0, K, 0.2);
  shield(root, AX + 0.4, Y0 + 1.05, AZ + 0.58, 0, K, 0.2);

  // ---------- cour d'entraînement (avant-gauche) ----------
  const DX = -1.8, DZ = 1.6;
  cy(0.05, 0.06, 1.2, 5, K.woodD, DX, Y0 + 0.6, DZ, root);           // mannequin
  bx(0.7, 0.06, 0.06, K.wood, DX, Y0 + 1.05, DZ, root);
  cy(0.16, 0.18, 0.5, 7, K.hay, DX, Y0 + 0.9, DZ, root);
  sp(0.11, K.hay, DX, Y0 + 1.3, DZ, root, 7);
  barrel(root, -2.35, Y0, 0.9, K);
  crate(root, -1.0, Y0, 2.1, K, 0.9);
  rock(root, 2.5, Y0, 2.4, K, 0.2);
  bush(root, -2.5, Y0, 2.4, K, 0.2);
  bush(root, 2.6, Y0, -0.4, K, 0.18);
  // 2 drapeaux teamCol aux coins de la cour
  parts.flags.push(wavingFlag(root, -2.4, Y0, 2.4, 2.2, 0.55, 0.35, K,
    () => towerEmblem(K, 2.0), 0.3));
  parts.flags.push(wavingFlag(root, 2.3, Y0, 2.3, 2.0, 0.5, 0.32, K, null, 2.9));

  fitRoot(root, w, d, 5.8, 5.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animSmoke(parts.smoke, time, idOff);
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CHAMP DE TIR (archery_range, R33) — trains longbowman/crossbowman.
// 3×3 → 6 × 6 m. Butte de tir en terre engazonnée, 3 cibles à anneaux sur
// trépieds, grand drapeau vert, 2 bannières à tour blanche, abri ouvert aux
// arcs longs, carquois de flèches, banc, clôtures piquets-lisse, botte de
// foin. Animation : drapeaux et bannières au vent.
// =====================================================================
export function buildArcheryRange(ctx) {
  const { mat, pal, teamCol, w = 6, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };
  const Y0 = 0.08;

  ground(root, 5.8, 5.8, K.grass, 0, 0);
  ground(root, 4.6, 0.5, K.dirt, 0, 1.2, Y0 + 0.01, 0.02);           // ligne de tir

  // ---------- butte de tir (arrière) ----------
  bx(3.8, 0.85, 0.9, K.dirt, 0, Y0 + 0.42, -2.1, root);
  bx(3.8, 0.14, 0.9, K.grass, 0, Y0 + 0.92, -2.1, root);
  for (const tx of [-1.2, 0, 1.2]) bx(1.1, 0.5, 0.06, K.hay, tx, Y0 + 0.5, -1.64, root);
  rock(root, -2.0, Y0, -2.1, K, 0.24);
  rock(root, 2.0, Y0, -2.1, K, 0.24);
  // 3 cibles sur trépieds devant la butte
  target(root, -1.3, Y0, -1.15, K, 0.3);
  target(root, 0, Y0, -1.15, K, 0.3);
  target(root, 1.3, Y0, -1.15, K, 0.3);
  // grand drapeau vert au sommet de la butte
  parts.flags.push(wavingFlag(root, 0, Y0 + 0.95, -2.3, 2.4, 0.7, 0.42, K, null, 1.1));

  // ---------- 2 bannières à tour blanche sur poteaux (avant) ----------
  cy(0.03, 0.035, 2.0, 5, K.woodD, -2.5, Y0 + 1.0, 1.9, root);
  parts.banners.push(hangingCloth(root, -2.5, Y0 + 2.0, 1.9, 0.45, 0.8, K, 2.2, 0.6));
  cy(0.03, 0.035, 2.0, 5, K.woodD, 2.5, Y0 + 1.0, 1.9, root);
  parts.banners.push(hangingCloth(root, 2.5, Y0 + 2.0, 1.9, 0.45, 0.8, K, 2.2, 2.2));

  // ---------- abri ouvert aux arcs (gauche) ----------
  const SX = -1.9, SZ = 0.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.09, 1.3, 0.09, K.woodD, SX + sx * 0.6, Y0 + 0.65, SZ + sz * 0.8, root);
  const roof = gableRoof(1.5, 2.0, 0.5, K);
  roof.position.set(SX, Y0 + 1.3, SZ);
  root.add(roof);
  bx(0.08, 1.2, 1.9, K.wood, SX - 0.65, Y0 + 0.6, SZ, root);          // fond de l'abri
  for (const bz of [0.3, 0.9]) {                                      // arcs longs au mur
    const bow = tor(0.3, 0.018, K.wood, SX - 0.55, Y0 + 0.95, SZ - 0.6 + bz, root, Math.PI);
    bow.rotation.y = Math.PI / 2;
    bow.rotation.z = Math.PI / 2;
    bx(0.01, 0.6, 0.01, K.white, SX - 0.55, Y0 + 0.95, SZ - 0.6 + bz, root);
  }
  bx(0.9, 0.06, 0.3, K.wood, SX + 0.1, Y0 + 0.45, SZ + 0.5, root);    // banc
  for (const sx of [-1, 1]) bx(0.06, 0.4, 0.25, K.woodD, SX + 0.1 + sx * 0.35, Y0 + 0.22, SZ + 0.5, root);

  // ---------- carquois de flèches (avant-centre) ----------
  const QX = 0.3, QZ = 1.9;
  for (const sx of [-1, 1]) {
    const af = bx(0.06, 0.55, 0.06, K.woodD, QX + sx * 0.2, Y0 + 0.27, QZ, root);
    af.rotation.z = sx * 0.25;
  }
  bx(0.5, 0.06, 0.08, K.woodD, QX, Y0 + 0.5, QZ, root);
  for (let i = 0; i < 6; i++) {
    const ar = cy(0.012, 0.012, 0.7, 4, K.wood, QX - 0.15 + (i % 3) * 0.15, Y0 + 0.62, QZ + Math.floor(i / 3) * 0.08 - 0.04, root);
    ar.rotation.z = 0.06 * (i - 2.5);
  }
  // clôtures (façade à portail + côtés)
  fenceLine(root, -2.75, 2.75, -0.7, 2.75, K);
  fenceLine(root, 0.7, 2.75, 2.75, 2.75, K);
  fenceLine(root, 2.75, 2.75, 2.75, 0.5, K);
  fenceLine(root, -2.75, 2.75, -2.75, 1.6, K);
  hayBale(root, -2.2, Y0, -1.5, K, 0.3);
  bush(root, 2.4, Y0, -2.3, K, 0.22);
  bush(root, -2.5, Y0, -2.4, K, 0.2);
  rock(root, 2.5, Y0, 1.0, K, 0.18);

  fitRoot(root, w, d, 5.8, 5.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// ECURIE (stable, R34) — trains light_cavalry/heavy_knight. 3×3 → 6 × 6 m.
// Bâtiment pierre + colombage à grand toit d'ardoise et lucarne, bannière de
// pignon teamCol, travée ouverte à poteaux avec cheval caparaçonné teamCol
// (queue et tête animées), lanterne, harnais au mur, bottes de foin,
// abreuvoir, seau, clôture. Animation : bannière, flamme, cheval.
// =====================================================================
export function buildStable(ctx) {
  const { mat, pal, teamCol, w = 6, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], flames: [] };
  const Y0 = 0.08;

  ground(root, 5.8, 5.8, K.dirt, 0, 0);
  ground(root, 1.6, 1.2, K.grassD, -2.0, 2.2, Y0 + 0.005, 0.05);
  ground(root, 1.4, 1.0, K.grassD, 2.1, -2.3, Y0 + 0.005, 0.05);
  bx(1.2, 0.03, 0.8, K.hay, 0.9, Y0 + 0.02, 0.9, root);               // paille éparse

  // ---------- corps de l'écurie (centre -0.9 / -1.2) ----------
  const HX = -0.9, HZ = -1.2;
  bx(2.8, 0.2, 2.4, K.stoneD, HX, Y0 + 0.1, HZ, root);
  bx(2.6, 1.1, 2.2, K.stoneL, HX, Y0 + 0.2 + 0.55, HZ, root);         // (→1,38)
  bx(2.4, 0.9, 2.0, K.plaster, HX, Y0 + 1.3 + 0.45, HZ, root);        // étage (→2,28)
  for (const px of [-1.1, 0, 1.1]) for (const sz of [-1, 1])
    bx(0.12, 0.9, 0.12, K.woodD, HX + px, Y0 + 1.75, HZ + sz * 0.95, root);
  bx(2.4, 0.1, 0.07, K.woodD, HX, Y0 + 1.35, HZ + 1.01, root);
  bx(2.4, 0.1, 0.07, K.woodD, HX, Y0 + 2.2, HZ + 1.01, root);
  const roof = gableRoof(2.6, 3.0, 1.05, K);                          // faîtage along X
  roof.rotation.y = Math.PI / 2;
  roof.position.set(HX, Y0 + 2.2, HZ);
  root.add(roof);
  dormer(root, HX, Y0 + 2.5, HZ + 0.85, K, 1);
  parts.banners.push(bannerLight(root, HX - 1.51, Y0 + 2.6, HZ, -Math.PI / 2, 0.45, 0.85, K, 2.4, 0.8));
  // harnais au mur de pierre (façade +Z)
  const hfz = HZ + 1.11;
  for (const sx of [-1, 1]) {
    bx(0.05, 0.5, 0.03, K.woodD, HX + sx * 0.3 - 0.4, Y0 + 0.75, hfz, root);
    tor(0.05, 0.015, K.iron, HX + sx * 0.3 - 0.4, Y0 + 0.5, hfz + 0.02, root);
  }

  // ---------- travée ouverte (droite) ----------
  for (const px of [0.3, 1.7]) for (const pz of [-0.15, -2.1])
    bx(0.12, 1.9, 0.12, K.woodD, px, Y0 + 0.95, pz, root);
  const bayRoof = bx(1.9, 0.07, 2.4, K.slate, 1.15, Y0 + 2.05, HZ, root);
  bayRoof.rotation.z = -0.16;
  bx(1.9, 0.1, 0.1, K.woodD, 1.15, Y0 + 1.9, -0.15, root);
  bx(1.6, 1.6, 0.1, K.stoneM, 1.1, Y0 + 0.8, -2.25, root);            // fond de la travée
  for (const px of [0.5, 1.7]) bx(0.08, 0.9, 1.6, K.wood, px, Y0 + 0.45, HZ, root); // boxes
  bx(0.7, 0.35, 0.3, K.woodD, 1.1, Y0 + 0.55, -2.0, root);            // mangeoire
  bx(0.6, 0.15, 0.22, K.hay, 1.1, Y0 + 0.78, -2.0, root);
  // cheval caparaçonné
  const horseParts = horse(root, 1.05, Y0, -1.0, 0.35, K);
  parts.horseTail = horseParts.tail;
  parts.horseHead = horseParts.head;
  // lanterne à la poutre de la travée
  const fl = lanternWall(root, 1.7, Y0 + 1.75, -0.15, 0, K);
  parts.flames.push({ mesh: fl, base: 1, phase: 1.3 });

  // ---------- abords ----------
  hayBale(root, -2.2, Y0, 1.2, K, 0.2);
  hayBale(root, -1.5, Y0, 1.7, K, -0.15);
  hayStack(root, 2.3, Y0, 1.5, K, 0.9);
  // abreuvoir + seau
  bx(0.9, 0.28, 0.4, K.wood, -0.4, Y0 + 0.22, 2.1, root);
  bx(0.8, 0.05, 0.3, K.water, -0.4, Y0 + 0.32, 2.1, root);
  for (const sx of [-1, 1]) bx(0.08, 0.2, 0.35, K.woodD, -0.4 + sx * 0.35, Y0 + 0.1, 2.1, root);
  cy(0.1, 0.08, 0.16, 7, K.woodD, 0.3, Y0 + 0.08, 2.2, root);
  tor(0.09, 0.012, K.iron, 0.3, Y0 + 0.18, 2.2, root, Math.PI);
  fenceLine(root, 1.2, 2.75, 2.75, 2.75, K, { h: 0.5 });
  fenceLine(root, 2.75, 2.75, 2.75, 1.2, K, { h: 0.5 });
  rock(root, -2.5, Y0, -0.2, K, 0.2);
  bush(root, 2.5, Y0, 0.4, K, 0.2);
  bush(root, -2.4, Y0, 0.3, K, 0.18);

  fitRoot(root, w, d, 5.8, 5.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animFlames(parts.flames, time, idOff);
    if (parts.horseTail) {
      parts.horseTail.rotation.x = Math.sin(time * 1.6 + idOff) * 0.12;
      parts.horseTail.rotation.z = Math.sin(time * 1.1 + idOff * 1.3) * 0.08;
    }
    if (parts.horseHead) parts.horseHead.rotation.x = 0.35 + Math.sin(time * 0.7 + idOff) * 0.05;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// ATELIER DE SIEGE (siege_workshop, R35) — trains mangonel. 3×3 → 6 × 6 m.
// Hangar ouvert à charpente et toit d'ardoise, cheminée fumante, moteur de
// siège en construction (bras animé), grue de chantier à roue suspendue
// (balance + rotation), roues de charroi, établi à outils, madriers sur
// tréteaux, tonneaux, bannière et drapeau teamCol.
// =====================================================================
export function buildSiegeWorkshop(ctx) {
  const { mat, pal, teamCol, w = 6, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };
  const Y0 = 0.08;

  ground(root, 5.8, 5.8, K.dirt, 0, 0);
  ground(root, 2.4, 1.6, K.cobble, 0.6, 1.6, Y0 + 0.01, 0.02);
  bx(1.4, 0.04, 0.2, K.wood, -0.6, Y0 + 0.03, 1.9, root);             // planches éparses
  bx(1.2, 0.04, 0.18, K.woodD, 1.6, Y0 + 0.03, 0.9, root);

  // ---------- hangar ouvert (centre -1.0 / -1.2) ----------
  const HX = -1.0, HZ = -1.2;
  for (const px of [-1.2, 0, 1.2]) for (const pz of [-1.0, 1.0])
    bx(0.14, 2.1, 0.14, K.woodD, HX + px, Y0 + 1.05, HZ + pz, root);
  for (const pz of [-1.0, 1.0]) bx(2.6, 0.12, 0.12, K.woodD, HX, Y0 + 2.16, HZ + pz, root);
  for (const sx of [-1, 1]) {
    const br = bx(0.1, 0.8, 0.08, K.woodD, HX + sx * 1.2, Y0 + 1.7, HZ + 1.02, root);
    br.rotation.z = sx * 0.6;
  }
  const roof = gableRoof(2.6, 3.0, 1.1, K);                           // faîtage along X
  roof.rotation.y = Math.PI / 2;
  roof.position.set(HX, Y0 + 2.26, HZ);
  root.add(roof);
  bx(2.4, 1.8, 0.08, K.wood, HX, Y0 + 0.9, HZ - 1.05, root);          // fond
  bx(0.08, 1.8, 2.0, K.wood, HX - 1.25, Y0 + 0.9, HZ, root);          // côté
  chimney(root, HX - 1.0, Y0 + 2.3, HZ - 0.7, 1.3, K, parts, true, 5, 1.15);

  // ---------- moteur de siège en construction (sous le hangar) ----------
  const EX = HX, EZ = HZ;
  for (const sz of [-1, 1]) bx(1.6, 0.12, 0.14, K.woodD, EX, Y0 + 0.14, EZ + sz * 0.35, root);
  for (const sx of [-1, 1]) {
    const af = bx(0.12, 1.3, 0.12, K.wood, EX + sx * 0.5, Y0 + 0.7, EZ, root);
    af.rotation.z = sx * 0.45;
  }
  bx(1.2, 0.1, 0.1, K.woodD, EX, Y0 + 1.22, EZ, root);
  const armPivot = grp(EX, Y0 + 1.3, EZ, root);                       // bras animé
  parts.engineArm = armPivot;
  const arm = bx(0.1, 0.1, 1.8, K.wood, 0, 0.35, 0.35, armPivot);
  arm.rotation.x = -0.5;
  bx(0.35, 0.35, 0.35, K.stoneD, 0, 0.1, -0.45, armPivot);            // contrepoids
  bx(0.02, 0.5, 0.02, K.iron, 0, 0.75, 1.0, armPivot);                // corde
  for (const sx of [-1, 1]) {
    const wh = cy(0.18, 0.18, 0.08, 8, K.woodD, EX + sx * 0.7, Y0 + 0.26, EZ + 0.35, root);
    wh.rotation.z = Math.PI / 2;
  }

  // ---------- grue de chantier (avant-droit) ----------
  const CX = 1.3, CZ = -0.1;
  bx(1.0, 0.15, 0.8, K.woodD, CX, Y0 + 0.15, CZ, root);
  for (const sx of [-1, 1]) {
    const up = bx(0.12, 1.6, 0.12, K.wood, CX + sx * 0.35, Y0 + 0.95, CZ, root);
    up.rotation.z = -sx * 0.25;
  }
  bx(0.9, 0.1, 0.1, K.woodD, CX, Y0 + 1.5, CZ, root);
  cy(0.09, 0.11, 2.4, 6, K.wood, CX, Y0 + 1.4, CZ, root);             // mât
  const jib = grp(CX, Y0 + 2.5, CZ, root);                            // flèche inclinée +Z
  jib.rotation.x = -0.7;
  bx(0.1, 0.1, 2.0, K.wood, 0, 0, 0.9, jib);
  bx(0.3, 0.25, 0.3, K.stoneD, 0, 0, -0.35, jib);                     // contrepoids de flèche
  const pulley = tor(0.1, 0.03, K.iron, 0, 0, 1.85, jib);
  pulley.rotation.y = Math.PI / 2;
  const hook = grp(0, 0, 1.85, jib);                                  // crochet suspendu (balance)
  parts.craneHook = hook;
  cy(0.015, 0.015, 1.1, 4, K.iron, 0, -0.55, 0, hook);
  bx(0.12, 0.15, 0.08, K.iron, 0, -1.15, 0, hook);
  const hWheel = grp(0, -1.6, 0, hook);                               // roue suspendue (tourne)
  parts.hangingWheel = hWheel;
  tor(0.38, 0.055, K.woodD, 0, 0, 0, hWheel);
  bx(0.72, 0.05, 0.04, K.woodD, 0, 0, 0, hWheel);
  const sp2 = bx(0.72, 0.05, 0.04, K.woodD, 0, 0, 0, hWheel);
  sp2.rotation.z = Math.PI / 2;
  const hubH = cy(0.07, 0.07, 0.08, 8, K.iron, 0, 0, 0, hWheel);
  hubH.rotation.x = Math.PI / 2;

  // ---------- roues de charroi adossées (gauche) ----------
  for (const [wx, wz, ry] of [[-2.3, 0.9, 0.4], [-2.0, 1.35, 0.7]]) {
    const g = grp(wx, Y0 + 0.5, wz, root);
    g.rotation.y = ry;
    g.rotation.z = 0.12;
    tor(0.5, 0.06, K.woodD, 0, 0, 0, g);
    bx(0.94, 0.05, 0.04, K.woodD, 0, 0, 0, g);
    const s2 = bx(0.94, 0.05, 0.04, K.woodD, 0, 0, 0, g);
    s2.rotation.z = Math.PI / 2;
    const hb = cy(0.07, 0.07, 0.09, 8, K.iron, 0, 0, 0, g);
    hb.rotation.x = Math.PI / 2;
  }

  // ---------- établi à outils (avant-centre) ----------
  const WX = 0.1, WZ = 1.9;
  bx(1.1, 0.07, 0.55, K.wood, WX, Y0 + 0.85, WZ, root);
  for (const sx of [-1, 1]) bx(0.08, 0.8, 0.5, K.woodD, WX + sx * 0.45, Y0 + 0.42, WZ, root);
  cy(0.02, 0.02, 0.3, 5, K.woodD, WX - 0.3, Y0 + 0.95, WZ, root);     // marteau
  bx(0.12, 0.06, 0.06, K.iron, WX - 0.3, Y0 + 1.1, WZ, root);
  bx(0.4, 0.02, 0.12, K.steel, WX + 0.1, Y0 + 0.9, WZ + 0.1, root);   // scie
  bx(0.15, 0.05, 0.1, K.steel, WX + 0.35, Y0 + 0.91, WZ - 0.1, root); // ébauches
  bx(0.12, 0.05, 0.1, K.steel, WX + 0.35, Y0 + 0.91, WZ + 0.08, root);
  bx(0.1, 0.12, 0.1, K.iron, WX - 0.45, Y0 + 0.94, WZ + 0.15, root);  // étau
  // madriers sur tréteaux (avant-droit)
  for (const sx of [-1, 1]) bx(0.1, 0.4, 0.5, K.woodD, 2.0 + sx * 0.5, Y0 + 0.2, 1.7, root);
  for (let i = 0; i < 3; i++) bx(1.4, 0.08, 0.22, K.wood, 2.0, Y0 + 0.44 + i * 0.09, 1.6, root);
  for (let i = 0; i < 2; i++) bx(1.4, 0.08, 0.22, K.woodD, 2.0, Y0 + 0.72 + i * 0.09, 1.75, root);
  barrel(root, -0.3, Y0, 0.9, K);
  barrel(root, 0.45, Y0, 0.55, K, 0.85);
  crate(root, 2.4, Y0, 0.4, K, 0.9);
  rock(root, -2.5, Y0, 2.3, K, 0.2);
  bush(root, 2.6, Y0, -1.6, K, 0.18);
  // bannière + drapeau teamCol
  parts.banners.push(bannerLight(root, HX - 1.2, Y0 + 1.95, HZ + 1.02, 0, 0.45, 0.85, K, 2.4, 1.6));
  parts.flags.push(wavingFlag(root, HX, Y0 + 3.36, HZ, 1.0, 0.5, 0.32, K,
    () => towerEmblem(K, 2.0), 0.9));

  fitRoot(root, w, d, 5.8, 5.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animSmoke(parts.smoke, time, idOff);
    if (parts.craneHook) {
      parts.craneHook.rotation.z = Math.sin(time * 0.9 + idOff) * 0.06;
      parts.craneHook.rotation.x = Math.sin(time * 0.7 + idOff * 1.4) * 0.04;
    }
    if (parts.hangingWheel) parts.hangingWheel.rotation.z = time * 0.5 + idOff;
    if (parts.engineArm) parts.engineArm.rotation.x = Math.sin(time * 0.7 + idOff) * 0.03;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CHAPELLE (chapel, R36) — aura morale, trains chaplain. 2×3 → 4 × 6 m.
// Nef de calcaire à contreforts et toit d'ardoise, mur-clocher à cloche
// dorée animée et croix, portail arqué à marches et lanternes, grand
// vitrail, croix de faîtage, clos à tombes (brief) à droite. Animation :
// cloche (pendule), flammes des lanternes.
// =====================================================================
export function buildChapel(ctx) {
  const { mat, pal, teamCol, w = 4, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], flames: [] };
  const Y0 = 0.08;

  ground(root, 3.8, 5.8, K.grass, 0, 0);
  ground(root, 1.1, 1.6, K.cobble, 0, 2.0, Y0 + 0.01, 0.02);          // chemin du portail

  // ---------- nef (centre 0 / -0.6) ----------
  const NZ = -0.6;
  bx(2.6, 0.25, 3.8, K.stoneD, 0, Y0 + 0.125, NZ, root);
  bx(2.4, 2.0, 3.6, K.stoneL, 0, Y0 + 0.25 + 1.0, NZ, root);          // (→2,33)
  for (const sx of [-1, 1]) for (const bz of [-1.5, 0.3])              // contreforts
    bx(0.25, 1.6, 0.4, K.stoneM, sx * 1.3, Y0 + 0.8, NZ + bz, root);
  const roof = gableRoof(2.8, 4.0, 1.3, K);                           // faîtage along Z
  roof.position.set(0, Y0 + 2.25, NZ);
  root.add(roof);
  // croix de faîtage arrière (-Z)
  bx(0.06, 0.3, 0.06, K.gold, 0, Y0 + 3.72, NZ - 1.95, root);
  bx(0.2, 0.06, 0.06, K.gold, 0, Y0 + 3.78, NZ - 1.95, root);

  // ---------- mur-clocher sur le pignon avant (+Z) ----------
  const BZ = NZ + 2.0;
  for (const sx of [-1, 1]) bx(0.22, 0.95, 0.22, K.stoneM, sx * 0.28, Y0 + 3.65, BZ - 0.25, root);
  tor(0.3, 0.05, K.stoneL, 0, Y0 + 4.12, BZ - 0.25, root, Math.PI);
  const capL = bx(0.5, 0.05, 0.5, K.slate, -0.14, Y0 + 4.42, BZ - 0.25, root);
  capL.rotation.z = 0.62;
  const capR = bx(0.5, 0.05, 0.5, K.slate, 0.14, Y0 + 4.42, BZ - 0.25, root);
  capR.rotation.z = -0.62;
  bx(0.05, 0.3, 0.05, K.gold, 0, Y0 + 4.72, BZ - 0.25, root);         // croix sommitale
  bx(0.18, 0.05, 0.05, K.gold, 0, Y0 + 4.78, BZ - 0.25, root);
  const bellPivot = grp(0, Y0 + 4.08, BZ - 0.25, root);               // cloche (pendule)
  parts.bell = bellPivot;
  bx(0.3, 0.06, 0.08, K.woodD, 0, 0, 0, bellPivot);
  cy(0.1, 0.17, 0.2, 8, K.gold, 0, -0.16, 0, bellPivot);
  sp(0.035, K.goldD, 0, -0.28, 0, bellPivot, 6);

  // ---------- portail arqué + marches + lanternes (façade +Z) ----------
  const fz = NZ + 1.81;
  tor(0.42, 0.06, K.stoneM, 0, Y0 + 1.25, fz, root, Math.PI);
  bx(0.8, 0.95, 0.08, K.woodD, 0, Y0 + 0.73, fz, root);
  for (const sx of [-1, 1]) {
    bx(0.12, 0.95, 0.1, K.stoneM, sx * 0.46, Y0 + 0.73, fz, root);
    bx(0.5, 0.06, 0.02, K.iron, 0, Y0 + 0.5 + (sx + 1) * 0.2, fz + 0.05, root);
  }
  bx(1.2, 0.12, 0.35, K.stoneM, 0, Y0 + 0.06, fz + 0.28, root);
  bx(1.0, 0.12, 0.3, K.stoneM, 0, Y0 + 0.18, fz + 0.16, root);
  const fl1 = lanternWall(root, -0.62, Y0 + 1.5, fz, 0, K);
  parts.flames.push({ mesh: fl1, base: 1, phase: 0.4 });
  const fl2 = lanternWall(root, 0.62, Y0 + 1.5, fz, 0, K);
  parts.flames.push({ mesh: fl2, base: 1, phase: 2.6 });

  // ---------- grand vitrail (face +X) ----------
  const vg = grp(1.21, Y0 + 1.35, NZ - 0.2, root);
  vg.rotation.y = Math.PI / 2;
  bx(0.7, 1.1, 0.05, K.recess, 0, 0, 0, vg);
  tor(0.35, 0.05, K.stoneM, 0, 0.55, 0.02, vg, Math.PI);
  for (const sx of [-1, 1]) bx(0.08, 1.1, 0.08, K.stoneM, sx * 0.39, 0, 0.02, vg);
  bx(0.2, 0.3, 0.03, K.glassB, -0.14, 0.25, 0.04, vg);
  bx(0.2, 0.3, 0.03, K.glassR, 0.14, 0.25, 0.04, vg);
  bx(0.2, 0.3, 0.03, K.glassG, -0.14, -0.15, 0.04, vg);
  bx(0.2, 0.3, 0.03, K.glassGr, 0.14, -0.15, 0.04, vg);
  circ(0.14, 10, K.glassB, 0, 0.62, 0.04, vg);
  bx(0.04, 1.1, 0.04, K.stoneD, 0, 0, 0.05, vg);                      // meneau
  bx(0.7, 0.04, 0.04, K.stoneD, 0, 0.05, 0.05, vg);
  // petite fenêtre arkée côté -X
  const sw = windowUnit(0.26, 0.5, K.win, { arch: true });
  sw.position.set(-1.21, Y0 + 1.4, NZ - 0.2);
  sw.rotation.y = -Math.PI / 2;
  root.add(sw);
  // oculus arrière
  const oc = grp(0, Y0 + 2.6, NZ - 1.81, root);
  oc.rotation.y = Math.PI;
  circ(0.14, 12, K.recess, 0, 0, 0.01, oc);
  tor(0.15, 0.03, K.stoneM, 0, 0, 0.02, oc);

  // ---------- clos à tombes (brief) à droite de la nef ----------
  for (let i = 0; i < 3; i++) {
    bx(0.2, 0.3, 0.06, K.stoneM, 1.55, Y0 + 0.15, 0.7 + i * 0.55, root);
    bx(0.26, 0.05, 0.12, K.stoneD, 1.55, Y0 + 0.03, 0.7 + i * 0.55, root);
  }
  for (let i = 0; i < 4; i++)
    cy(0.02, 0.02, 0.4, 4, K.iron, 1.85, Y0 + 0.2, 0.45 + i * 0.6, root);
  bx(0.03, 0.04, 1.9, K.iron, 1.85, Y0 + 0.32, 1.35, root);
  bx(0.03, 0.04, 1.9, K.iron, 1.85, Y0 + 0.14, 1.35, root);
  bush(root, -1.6, Y0, 1.9, K, 0.22);
  bush(root, 1.6, Y0, 2.4, K, 0.2);
  bush(root, -1.6, Y0, -2.2, K, 0.24);
  rock(root, 1.5, Y0, -2.4, K, 0.22);
  rock(root, -1.4, Y0, 2.6, K, 0.18);

  fitRoot(root, w, d, 3.8, 5.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animFlames(parts.flames, time, idOff);
    if (parts.bell) {
      parts.bell.rotation.z = Math.sin(time * 1.4 + idOff) * 0.18;
      parts.bell.rotation.x = Math.sin(time * 1.1 + idOff * 1.3) * 0.06;
    }
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// MARCHE AUX MERCENAIRES (mercenary_market, R37) — trains mercenary/marshal.
// 3×3 → 6 × 6 m. Halle à auvent de toile teamCol à passementerie dorée et
// fleurons, bannière à tour blanche suspendue, étal d'armes d'hast, table
// d'épées, armure sur pied, casques sur drap teamCol, tonneaux, coffre,
// lanterne, 2 pennons. Animation : auvent qui ondule, bannière, pennons,
// flamme.
// =====================================================================
export function buildMercenaryMarket(ctx) {
  const { mat, pal, teamCol, w = 6, d = 6 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], flames: [] };
  const Y0 = 0.08;

  ground(root, 5.8, 5.8, K.cobble, 0, 0);
  bx(1.2, 0.02, 0.8, K.clothD, 0.9, Y0 + 0.02, 2.0, root);            // tapis
  bx(1.24, 0.015, 0.06, K.goldD, 0.9, Y0 + 0.03, 1.62, root);
  bx(1.24, 0.015, 0.06, K.goldD, 0.9, Y0 + 0.03, 2.38, root);

  // ---------- halle (centre 0 / -1.1) ----------
  for (let i = 0; i < 3; i++) bx(2.6, 0.55, 0.08, K.wood, 0, Y0 + 0.35 + i * 0.55, -2.0, root);
  for (const px of [-1.4, 0, 1.4]) for (const pz of [-2.0, -0.2])
    bx(0.12, 2.3, 0.12, K.woodD, px, Y0 + 1.15, pz, root);
  for (const px of [-1.4, 1.4]) sp(0.06, K.woodD, px, Y0 + 2.36, -0.2, root, 6);
  for (const pz of [-2.0, -0.2]) bx(3.0, 0.1, 0.1, K.woodD, 0, Y0 + 2.32, pz, root);
  // auvent de toile (pivot d'ondulation)
  const awning = grp(0, Y0 + 2.4, -1.1, root);
  parts.awning = awning;
  const slopeF = bx(3.2, 0.04, 1.5, K.cloth, 0, 0.12, 0.65, awning);
  slopeF.rotation.x = 0.38;
  const slopeB = bx(3.2, 0.04, 1.2, K.clothD, 0, 0.1, -0.55, awning);
  slopeB.rotation.x = -0.3;
  const ridge = cy(0.04, 0.04, 3.2, 5, K.woodD, 0, 0.35, 0, awning);
  ridge.rotation.z = Math.PI / 2;
  for (const vx of [-1.05, 0, 1.05]) bx(1.0, 0.18, 0.03, K.cloth, vx, -0.08, 1.32, awning);
  bx(3.2, 0.02, 0.02, K.goldD, 0, 0.32, 0.65, awning);
  bx(3.2, 0.02, 0.02, K.goldD, 0, 0.28, -0.55, awning);
  for (const sx of [-1, 1]) {
    const flap = bx(0.04, 0.5, 1.4, K.clothD, sx * 1.6, 0.0, 0, awning);
    flap.rotation.z = sx * 0.2;
  }
  // bannière à tour blanche suspendue sous le faîtage
  parts.banners.push(hangingCloth(root, 0, Y0 + 2.3, -0.2, 0.5, 0.9, K, 2.6, 1.0));

  // ---------- étal d'armes d'hast (gauche) ----------
  const RX = -1.7, RZ = 0.9;
  for (const sx of [-1, 1]) {
    const af = bx(0.06, 0.9, 0.06, K.woodD, RX + sx * 0.45, Y0 + 0.45, RZ, root);
    af.rotation.z = sx * 0.35;
  }
  bx(1.1, 0.06, 0.06, K.woodD, RX, Y0 + 0.85, RZ, root);
  for (let i = 0; i < 3; i++) polearm(root, RX - 0.3 + i * 0.3, Y0 + 0.1, RZ + 0.12, K, 0.08 * (i - 1));

  // ---------- table d'épées + coffre (avant-centre) ----------
  const TX = 0.0, TZ = 1.5;
  bx(1.0, 0.06, 0.5, K.wood, TX, Y0 + 0.8, TZ, root);
  for (const sx of [-1, 1]) bx(0.08, 0.75, 0.45, K.woodD, TX + sx * 0.4, Y0 + 0.4, TZ, root);
  for (let i = 0; i < 4; i++) swordFlat(root, TX - 0.3 + i * 0.2, Y0 + 0.85, TZ, 0.15 * (i - 1.5), K);
  bx(0.45, 0.3, 0.32, K.wood, TX, Y0 + 0.15, TZ + 0.05, root);        // coffre dessous
  bx(0.47, 0.08, 0.34, K.woodD, TX, Y0 + 0.34, TZ + 0.05, root);
  for (const sx of [-1, 1]) bx(0.05, 0.32, 0.34, K.iron, TX + sx * 0.15, Y0 + 0.17, TZ + 0.05, root);

  // ---------- armure sur pied (droite) ----------
  const AX = 1.6, AZ = 0.7;
  cy(0.04, 0.05, 1.3, 5, K.woodD, AX, Y0 + 0.65, AZ, root);
  bx(0.3, 0.06, 0.3, K.woodD, AX, Y0 + 0.03, AZ, root);
  bx(0.34, 0.4, 0.2, K.steel, AX, Y0 + 1.25, AZ, root);               // cuirasse
  for (const sx of [-1, 1]) sp(0.09, K.steel, AX + sx * 0.2, Y0 + 1.42, AZ, root, 6);
  bx(0.3, 0.18, 0.18, K.steel, AX, Y0 + 1.0, AZ, root);               // jupe de mailles
  const helm = sp(0.12, K.steel, AX, Y0 + 1.58, AZ, root, 8);
  helm.scale.y = 0.85;
  bx(0.16, 0.05, 0.05, K.iron, AX, Y0 + 1.56, AZ + 0.1, root);
  // table aux casques (avant-droite)
  const HX2 = 2.1, HZ2 = 1.6;
  bx(0.8, 0.06, 0.45, K.wood, HX2, Y0 + 0.75, HZ2, root);
  for (const sx of [-1, 1]) bx(0.07, 0.7, 0.4, K.woodD, HX2 + sx * 0.3, Y0 + 0.37, HZ2, root);
  bx(0.5, 0.02, 0.4, K.cloth, HX2, Y0 + 0.79, HZ2, root);             // drap teamCol
  for (let i = 0; i < 3; i++) {
    const h = sp(0.1, K.steel, HX2 - 0.22 + i * 0.22, Y0 + 0.88, HZ2, root, 8);
    h.scale.y = 0.8;
    bx(0.13, 0.04, 0.04, K.iron, HX2 - 0.22 + i * 0.22, Y0 + 0.86, HZ2 + 0.08, root);
  }
  barrel(root, -2.3, Y0, 1.9, K);
  barrel(root, -2.0, Y0, 2.3, K, 0.85);
  const sack = sp(0.16, K.hay, -1.2, Y0 + 0.2, 2.2, root, 7);
  sack.scale.y = 1.2;
  crate(root, 1.0, Y0, 2.3, K, 0.9);
  // lanterne suspendue à l'auvent
  bx(0.02, 0.25, 0.02, K.iron, 0.8, Y0 + 2.2, 0.3, root);
  bx(0.12, 0.18, 0.12, K.iron, 0.8, Y0 + 2.0, 0.3, root);
  const fl = sp(0.045, K.flame, 0.8, Y0 + 2.0, 0.3, root, 6);
  fl.castShadow = false;
  parts.flames.push({ mesh: fl, base: 1, phase: 1.9 });
  // 2 pennons teamCol aux poteaux avant
  parts.flags.push(wavingFlag(root, -1.4, Y0 + 2.36, -0.2, 0.7, 0.35, 0.24, K, null, 0.5));
  parts.flags.push(wavingFlag(root, 1.4, Y0 + 2.36, -0.2, 0.7, 0.35, 0.24, K, null, 2.0));
  rock(root, -2.5, Y0, -1.2, K, 0.2);
  bush(root, 2.5, Y0, -1.8, K, 0.2);

  fitRoot(root, w, d, 5.8, 5.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animFlames(parts.flames, time, idOff);
    if (parts.awning) {
      parts.awning.rotation.x = Math.sin(time * 1.1 + idOff) * 0.02;
      parts.awning.rotation.z = Math.sin(time * 0.8 + idOff * 1.2) * 0.012;
    }
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// TOUR DE PIERRE (stone_tower, R38) — def.attack (range 18, flèches).
// 2×2 → 4 × 4 m. Tour ronde de calcaire talutée (~8,4 m au drapeau),
// mâchicoulis à corbeaux, plateforme, parapet annulaire crénelé, galerie
// bois à toit pyramidal d'ardoise, drapeau teamCol à tour blanche,
// bannière murale, porte arquée à marches et lanterne, 4 archères, rochers.
// Silhouette haute et défensive lisible à 42 m. Animation : drapeau,
// bannière, flamme de la lanterne.
// =====================================================================
export function buildStoneTower(ctx) {
  const { mat, pal, teamCol, w = 4, d = 4 } = ctx;
  const K = kingdomMats(mat, pal, teamCol);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], flames: [] };
  const Y0 = 0.08;
  const TZ = -0.2;                                                     // axe de la tour

  ground(root, 3.8, 3.8, K.grassD, 0, 0);
  ground(root, 1.2, 0.8, K.dirt, 0, 1.5, Y0 + 0.01, 0.02);

  // ---------- fût taluté ----------
  cy(1.35, 1.55, 1.1, 12, K.stoneD, 0, Y0 + 0.55, TZ, root);          // talus (→1,18)
  cy(1.18, 1.35, 2.7, 12, K.stoneL, 0, Y0 + 1.1 + 1.35, TZ, root);    // fût bas (→3,88)
  cy(1.36, 1.36, 0.07, 12, K.stoneM, 0, Y0 + 1.14, TZ, root);         // cordon bas
  cy(1.12, 1.18, 1.6, 12, K.stoneL, 0, Y0 + 3.8 + 0.8, TZ, root);     // fût haut (→5,48)
  cy(1.19, 1.19, 0.07, 12, K.stoneM, 0, Y0 + 3.84, TZ, root);         // cordon haut
  // ---------- mâchicoulis + plateforme + parapet crénelé ----------
  corbelRing(root, 0, TZ, 1.3, 12, Y0 + 5.58, K.stoneD);
  cy(1.5, 1.5, 0.16, 12, K.stoneM, 0, Y0 + 5.78, TZ, root);           // plateforme (→5,94)
  cy(1.34, 1.34, 0.08, 12, K.stoneD, 0, Y0 + 5.9, TZ, root);          // dallage
  cyOpen(1.42, 1.42, 0.5, 12, K.stoneL, 0, Y0 + 6.21, TZ, root);      // parapet annulaire
  merlonRing(root, 0, TZ, 1.32, 10, Y0 + 6.46, 0.26, 0.34, 0.2, K.stoneL);
  // ---------- galerie bois à toit pyramidal ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.09, 0.9, 0.09, K.woodD, sx * 0.44, Y0 + 6.39, TZ + sz * 0.44, root);
  cy(0.78, 0.78, 0.08, 8, K.wood, 0, Y0 + 6.88, TZ, root);
  const pyr = cn(0.95, 0.5, 4, K.slate, 0, Y0 + 7.17, TZ, root);
  pyr.rotation.y = Math.PI / 4;
  sp(0.05, K.iron, 0, Y0 + 7.45, TZ, root, 6);
  // drapeau teamCol à tour blanche au sommet
  parts.flags.push(wavingFlag(root, 0, Y0 + 7.4, TZ, 1.0, 0.5, 0.32, K,
    () => towerEmblem(K, 2.0), 1.5));

  // ---------- porte arquée à marches (façade +Z) ----------
  const dz = TZ + 1.24;
  tor(0.4, 0.06, K.stoneM, 0, Y0 + 2.0, dz, root, Math.PI);
  bx(0.72, 0.95, 0.08, K.woodD, 0, Y0 + 1.55, dz, root);
  for (let i = 0; i < 2; i++) bx(0.76, 0.06, 0.1, K.iron, 0, Y0 + 1.3 + i * 0.45, dz + 0.02, root);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++)
    sp(0.025, K.iron, sx * 0.22, Y0 + 1.35 + i * 0.4, dz + 0.05, root, 6);
  bx(1.1, 0.3, 0.25, K.stoneM, 0, Y0 + 0.23, dz + 0.18, root);
  bx(0.95, 0.3, 0.25, K.stoneM, 0, Y0 + 0.53, dz + 0.06, root);
  bx(0.8, 0.28, 0.22, K.stoneM, 0, Y0 + 0.8, dz - 0.04, root);
  for (const sx of [-1, 1]) bx(0.12, 0.9, 0.7, K.stoneM, sx * 0.55, Y0 + 0.53, dz + 0.15, root);
  const fl = lanternWall(root, 0.66, Y0 + 1.85, dz + 0.05, 0, K);
  parts.flames.push({ mesh: fl, base: 1, phase: 0.9 });
  // ---------- archères ----------
  arrowSlit(root, 0, Y0 + 2.7, TZ + 1.27, 0, K.win);
  arrowSlit(root, -1.27, Y0 + 2.7, TZ, -Math.PI / 2, K.win);
  arrowSlit(root, 1.27, Y0 + 2.7, TZ, Math.PI / 2, K.win);
  arrowSlit(root, 0, Y0 + 3.6, TZ - 1.19, Math.PI, K.win);
  // ---------- bannière murale teamCol au-dessus de la porte ----------
  parts.banners.push(bannerLight(root, 0, Y0 + 3.35, TZ + 1.2, 0, 0.5, 0.9, K, 2.6, 2.8));
  // ---------- rochers et buissons au pied ----------
  for (const [rx, rz, rr] of [[-1.55, 0.9, 0.28], [1.55, 0.7, 0.26], [-1.4, -1.3, 0.24],
    [1.45, -1.2, 0.28], [0.3, 1.6, 0.22], [-0.9, 1.55, 0.2]]) {
    rock(root, rx, Y0, TZ + rz, K, rr);
  }
  bush(root, -1.45, Y0, TZ + 1.3, K, 0.22);
  bush(root, 1.5, Y0, TZ + 1.2, K, 0.2);
  bush(root, 0.9, Y0, TZ - 1.5, K, 0.18);

  fitRoot(root, w, d, 3.8, 3.8);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animFlags(parts.flags, time, idOff);
    animBanners(parts.banners, time, idOff);
    animFlames(parts.flames, time, idOff);
  }
  return { group: root, parts, rig: { animate } };
}

// ============================================================================
// TABLE DES BUILDERS — câblée par l'intégrateur dans createBuildingMesh
// (meshFactory.js) : lookup TABLES[b.factionId][def.id]. Couvre EXACTEMENT
// les 12 defId du lot 3 kingdom (castle → anchorBuildings.js, stone_wall →
// générique wall de meshFactory, hors lot).
// ============================================================================
export const KingdomBuildingBuilders = {
  farm: buildFarm,
  manor: buildManor,
  lumber_camp: buildLumberCamp,
  blast_furnace: buildBlastFurnace,
  royal_mint: buildRoyalMint,
  barracks: buildBarracks,
  archery_range: buildArcheryRange,
  stable: buildStable,
  siege_workshop: buildSiegeWorkshop,
  chapel: buildChapel,
  mercenary_market: buildMercenaryMarket,
  stone_tower: buildStoneTower,
};
