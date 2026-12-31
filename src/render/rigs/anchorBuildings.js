// anchorBuildings.js — Les deux ANCRes héros de la vertical slice (phase 4, lot 1) :
//   - buildCastle(ctx)  : Château-Ancre (kingdom/castle, réf. planche R2.png case R25) —
//     pierre claire chaude, donjon rectangulaire crénelé à machicoulis et cordons,
//     tours rondes d'angle à toits coniques d'ardoise bleu-gris, courtine crénelée,
//     porte fortifiée à arche et pont-levis, multiples bannières vertes à tour blanche,
//     meurtrières/archères visibles (tir de flèches intégré, portée 15), bâtiments de
//     cour à toits à pignons, cheminée fumeuse.
//   - buildCitadel(ctx) : Citadelle Céleste (empire/citadel, réf. planche E2.png case E25) —
//     forteresse-observatoire terrassée (3 niveaux) aux murailles de pierre crénelées,
//     halls de laque rouge aux soleils dorés, toits PAGODE à tuiles sombres et coins
//     relevés dorés, escalier central monumental à balustres, lions de pierre gardiens,
//     cerisiers en fleurs, bannières nobori rouges au soleil, et au SOMMET une grande
//     SPHÈRE ARMILLAIRE DORÉE (anneaux astronomiques + axe incliné) flankée de dragons
//     dorés — presence verticale forte pour l'aura de ravitaillement (rayon 40).
//
// CONTRAT BÂTIMENT (à câbler par l'intégrateur dans createBuildingMesh, branche ancre
// statique — ce fichier ne modifie pas meshFactory.js) :
//   buildXxx(ctx) → { group, parts, rig }
//   ctx = { game, b, def, mat, pal, teamCol, w, d } avec w = d = 10 (encombrement monde
//   plafonné par meshFactory : w = min(wM, 10) ; footprint 6×6 tuiles de 2 m = 12 m).
//   - group : THREE.Group racine, origine au CENTRE de l'empreinte au sol (y = 0 au
//     sol), +Z = façade principale (entrée / escalier). Emprise construite ≤ ~9,4 × 9,4 m
//     (marge dans les 10 m) ; hauteur ~7,3 m au parapet du donjon (château, ~8,3 m au
//     mât) et ~8,4 m au sommet de la sphère (citadelle). Si l'intégrateur fournit un
//     encombrement plus petit que le dessin, la racine est mise à l'échelle pour tenir
//     dans (min(w, d) - 0,6).
//   - parts : pivots nommés des éléments animés —
//       château   : parts.flags [{ pivot, cloth, phase }] (drapeaux au vent),
//                   parts.banners [{ pivot, phase }] (bannières murales suspendues),
//                   parts.drawbridge (Group, pivot du pont-levis),
//                   parts.smoke { puffs, ox, oy, oz } (fumée de cheminée en meshes) ;
//       citadelle : parts.armillary / parts.armillaryInner (Group, sphère armillaire et
//                   son anneau intérieur à contre-rotation), parts.flags, parts.banners
//                   (nobori), parts.blossoms [{ pivot, phase }] (houppiers de cerisiers).
//   - rig : { animate(rec, e, dt, time) } — rec = { group, ... }, e = entité sim,
//     time = horloge render cumulative. Animation SANS ÉTAT (fonction pure de time +
//     e.id, aucune state par entité à initialiser) : drapeaux au vent (ondulation par
//     rotation + échelle de la toile, phase par drapeau), bannières en balancement,
//     sphère armillaire en rotation lente (anneau intérieur en contre-rotation +
//     oscillation d'écliptique), houppiers de cerisiers qui frémissent, fumée de
//     cheminée discrète en bouffées montantes (château), pont-levis qui grince
//     légèrement (château). On ne mute JAMAIS les matériaux partagés (cache ctx.mat) :
//     uniquement des transforms Three.js. Ne touche jamais à la sim.
//
// Couleurs : direction artistique slice FIXE (même convention que sliceUnits.js) —
// vert royaume #2e6b34 / tour blanche héraldique pour le château, laque #b03a2e /
// or #e6c35c pour la citadelle. ctx.teamCol reste disponible dans ctx si l'intégrateur
// veut plus tard des étoffes teintées équipe (mirror matches) ; ctx.pal n'est pas
// utilisé (palette fixe des planches de référence).
//
// Import autorisé : uniquement le three vendorisé. Helpers de construction LOCAUX
// (pattern bx/cy/cn/sp/tube de knight.js / humanoid.js, castShadow + receiveShadow
// systématiques). Matériaux uniquement via ctx.mat (MeshStandardMaterial du cache).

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
// Tube droit entre deux points (chaînes, arêtes de toit, branches) — construction only.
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
// Anneau (torus) — arches, armillaire, balustrades. arc = Math.PI pour une arche.
function tor(r, tubeR, material, x, y, z, parent, arc = Math.PI * 2) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tubeR, 6, 24, arc), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Disque plein (emblemes) — face +Z, matériau DoubleSide côté appelant.
function circ(r, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg), material);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}

// ---------- helpers architecturaux ----------
// Rang de merlons (créneaux) le long du segment (x0,z0)→(x1,z1), base à y.
// along = longueur du merlon le long du mur, across = épaisseur (travers).
function merlonsAlong(parent, x0, z0, x1, z1, y, step, along, h, across, material) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return;
  const n = Math.max(1, Math.round(len / step));
  const ang = Math.atan2(dx, dz); // aligne le +Z local sur la direction du mur
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const m = bx(across, h, along, material, x0 + dx * t, y + h / 2, z0 + dz * t, parent);
    m.rotation.y = ang;
  }
}
// Mur de parapet crénelé le long d'un segment : mur + cordon (léger débord) + merlons.
// M = { wall, trim, merlon }.
function parapet(parent, x0, z0, x1, z1, yBase, h, thick, M, opts = {}) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return;
  const ang = Math.atan2(dx, dz);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const wall = bx(thick, h, len, M.wall, cx, yBase + h / 2, cz, parent);
  wall.rotation.y = ang;
  const cor = bx(thick + 0.12, 0.08, len + 0.02, M.trim, cx, yBase + h + 0.04, cz, parent);
  cor.rotation.y = ang;
  merlonsAlong(parent, x0, z0, x1, z1, yBase + h + 0.08,
    opts.step || 0.62, opts.along || 0.34, opts.mh || 0.38, thick + 0.02, M.merlon);
}
// Toit à deux pans avec faîtage et fines lattes suggérant les rangs d'ardoises.
// Origine : centre de la base (y = 0 sous les pans). w = largeur (x), d = profondeur (z).
// M = { slate, slateD, slateL }.
function gableRoof(w, d, h, M) {
  const g = new THREE.Group();
  const slopeLen = Math.sqrt((w / 2) * (w / 2) + h * h);
  const angle = Math.atan2(h, w / 2);
  const left = bx(slopeLen, 0.07, d, M.slate, -w / 4, h / 2, 0, g);
  left.rotation.z = angle;
  const right = bx(slopeLen, 0.07, d, M.slate, w / 4, h / 2, 0, g);
  right.rotation.z = -angle;
  bx(0.1, 0.08, d + 0.06, M.slateL, 0, h + 0.03, 0, g);            // faîtage clair
  for (const s of [-1, 1]) for (const t of [0.35, 0.7]) {           // lattes d'ardoise
    const lat = bx(0.07, 0.025, d * 0.96, M.slateD, s * (w / 2) * (1 - t), h * t + 0.05, 0, g);
    lat.rotation.z = -s * angle;
  }
  return g;
}
// Toit PAGODE (signature Empire) : planche d'égout débordante à filet d'or + jupe
// évasée à 4 pans + pyramide sommitale, arêtes de hanche en 2 segments épousant les
// pans, coins relevés à perle d'or, finial optionnel. Origine : centre de la base
// (y = 0 sous l'égout). S = côté du carré hors débord, h = hauteur totale du toit.
// M = { tile, tileL, gold, goldD }.
function pagodaRoof(S, h, M, opts = {}) {
  const g = new THREE.Group();
  const eave = S + 0.5;                    // débord d'égout
  const hF = h * 0.42, hP = h * 0.58;      // hauteur jupe / pyramide
  const rJ = S * 0.34 * Math.SQRT1_2;      // demi-diagonale au raccord jupe/pyramide
  bx(eave, 0.06, eave, M.tile, 0, 0.03, 0, g);                       // planche d'égout
  if (opts.goldTrim !== false) {           // filet d'or sous l'égout (4 côtés)
    bx(eave + 0.04, 0.025, 0.05, M.goldD, 0, -0.012, eave / 2, g);
    bx(eave + 0.04, 0.025, 0.05, M.goldD, 0, -0.012, -eave / 2, g);
    bx(0.05, 0.025, eave + 0.04, M.goldD, eave / 2, -0.012, 0, g);
    bx(0.05, 0.025, eave + 0.04, M.goldD, -eave / 2, -0.012, 0, g);
  }
  const flare = cy(rJ, eave * 0.96 * Math.SQRT1_2, hF, 4, M.tile, 0, 0.06 + hF / 2, 0, g);
  flare.rotation.y = Math.PI / 4;          // jupe évasée (4 pans)
  const pyr = cn(rJ * 1.02, hP, 4, M.tile, 0, 0.06 + hF + hP / 2, 0, g);
  pyr.rotation.y = Math.PI / 4;            // pyramide sommitale
  const yJ = 0.06 + hF, yA = 0.06 + h;     // altitude raccord / apex
  const cJ = S * 0.17, cE = eave * 0.48;   // demi-côtés au raccord / à l'égout
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    // arêtes de hanche : 2 segments qui épousent les pans (ne flottent pas)
    tube(0, yA - 0.02, 0, sx * cJ, yJ, sz * cJ, 0.03, M.tileL, g, 4);
    tube(sx * cJ, yJ, sz * cJ, sx * cE, 0.07, sz * cE, 0.03, M.tileL, g, 4);
    // coin relevé : palette inclinée vers le haut + perle d'or à l'extrémité
    const corner = grp(sx * cE, 0.08, sz * cE, g);
    corner.rotation.y = Math.atan2(sx, sz); // +Z local vers l'extérieur (diagonale)
    const tip = bx(0.3, 0.05, 0.09, M.tileL, 0, 0.05, 0.14, corner);
    tip.rotation.x = -0.5;                  // relevance vers le haut
    sp(0.038, M.gold, 0, 0.12, 0.27, corner, 6);
  }
  if (opts.finial) {                       // finial doré : perle + fleur stylisée
    sp(0.09, M.gold, 0, yA + 0.05, 0, g, 8);
    cn(0.06, 0.16, 6, M.gold, 0, yA + 0.17, 0, g);
    sp(0.035, M.goldD, 0, yA + 0.27, 0, g, 6);
  }
  return g;
}
// Ouverture en retrait sombre avec encadrement : fenêtre (arc optionnel, barreau
// optionnel pour les archères) ou meurtrière (w très étroit). Face +Z, origine au
// centre de l'ouverture. mats = { recess, frame, iron }.
function windowUnit(w, h, mats, opts = {}) {
  const g = new THREE.Group();
  const frame = opts.frameMat || mats.frame;
  bx(w, h, 0.05, mats.recess, 0, 0, 0.005, g);                      // retrait sombre
  bx(w + 0.16, 0.07, 0.1, frame, 0, -h / 2 - 0.035, 0.03, g);       // appui
  bx(0.07, h + 0.07, 0.09, frame, -w / 2 - 0.035, 0.035, 0.025, g); // jambage G
  bx(0.07, h + 0.07, 0.09, frame, w / 2 + 0.035, 0.035, 0.025, g);  // jambage D
  if (opts.arch) {
    tor(w / 2 + 0.035, 0.045, frame, 0, h / 2, 0.025, g, Math.PI);  // arc de décharge
  } else {
    bx(w + 0.16, 0.07, 0.09, frame, 0, h / 2 + 0.035, 0.025, g);    // linteau
  }
  if (opts.bars) bx(0.022, h, 0.03, mats.iron || frame, 0, 0, 0.04, g); // barreau
  return g;
}

// ---------- emblèmes héraldiques ----------
// Emblème « tour blanche » (Royaume) — pattern repris de knight.js, avec porte sombre.
// Face +Z, relief léger. s = échelle (1 ≈ 5 cm de large). M = { white, recess }.
function towerEmblem(M, s = 1) {
  const g = new THREE.Group();
  bx(0.05 * s, 0.055 * s, 0.014, M.white, 0, 0, 0, g);             // corps de tour
  for (let i = -1; i <= 1; i++)                                     // 3 créneaux
    bx(0.013 * s, 0.018 * s, 0.014, M.white, i * 0.017 * s, 0.036 * s, 0, g);
  bx(0.014 * s, 0.02 * s, 0.016, M.recess, 0, -0.016 * s, 0.001, g); // porte
  return g;
}
// Emblème « soleil doré » (Empire) : disque + moyeu + 8 rayons. Face +Z.
// M = { sun, sunDark } (matériaux DoubleSide).
function sunEmblem(M, s = 1) {
  const g = new THREE.Group();
  circ(0.15 * s, 16, M.sun, 0, 0, 0.012, g);
  circ(0.055 * s, 10, M.sunDark, 0, 0, 0.016, g);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ray = bx(0.032 * s, 0.1 * s, 0.012, M.sun,
      Math.cos(a) * 0.235 * s, Math.sin(a) * 0.235 * s, 0.012, g);
    ray.rotation.z = a - Math.PI / 2;
  }
  return g;
}

// ---------- éléments animés (pivots exposés dans parts) ----------
// Drapeau au vent : mât + pommeau + pivot en tête + toile dont l'origine est au mât
// (s'étend en +X). Retourne { pivot, cloth, phase } — cloth est le groupe à onduler.
// M = { pole, cloth, trim }.
function wavingFlag(parent, x, yBase, z, poleH, clothW, clothH, M, emblemFn, phase) {
  cy(0.03, 0.035, poleH, 5, M.pole, x, yBase + poleH / 2, z, parent);
  sp(0.045, M.trim, x, yBase + poleH + 0.03, z, parent, 6);        // pommeau
  const pivot = grp(x, yBase + poleH - clothH * 0.55, z, parent);
  const cloth = grp(0, 0, 0, pivot);
  bx(clothW, clothH, 0.02, M.cloth, clothW / 2, 0, 0, cloth);      // toile
  bx(0.05, clothH, 0.024, M.trim, 0.025, 0, 0, cloth);             // guindant clair
  bx(clothW, 0.05, 0.024, M.trim, clothW / 2, -clothH / 2 + 0.025, 0, cloth); // bord bas
  if (emblemFn) {
    const em = emblemFn();
    em.position.set(clothW * 0.58, 0.02, 0.018);
    cloth.add(em);
  }
  return { pivot, cloth, phase };
}
// Bannière suspendue type nobori (Empire) : poteau + traverse + pivot + toile
// tombante à pointe héraldique (losange), emblème sur les deux faces.
// Retourne { pivot, phase }. faceAngle = rotation Y du montage (0 = face +Z).
function hangingBanner(parent, x, yBase, z, poleH, clothW, clothH, M, emblemFn, phase, faceAngle = 0) {
  cy(0.03, 0.035, poleH, 5, M.pole, x, yBase + poleH / 2, z, parent);
  const top = grp(x, yBase + poleH, z, parent);
  top.rotation.y = faceAngle;
  const arm = cy(0.022, 0.022, clothW + 0.18, 5, M.pole, 0, 0.02, 0, top);
  arm.rotation.z = Math.PI / 2;                                    // traverse
  sp(0.035, M.trim, clothW / 2 + 0.1, 0.02, 0, top, 6);            // embouts
  sp(0.035, M.trim, -clothW / 2 - 0.1, 0.02, 0, top, 6);
  const pivot = grp(0, 0, 0, top);
  const yBot = -clothH - 0.02;
  bx(clothW, clothH, 0.02, M.cloth, 0, -clothH / 2 - 0.02, 0, pivot); // toile
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, M.cloth, 0, yBot + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;                                    // pointe (losange)
  bx(clothW + 0.03, 0.045, 0.024, M.trim, 0, yBot + clothW * 0.45, 0, pivot); // liseré
  if (emblemFn) {
    const e1 = emblemFn(); e1.position.set(0, -clothH * 0.45, 0.016); pivot.add(e1);
    const e2 = emblemFn(); e2.position.set(0, -clothH * 0.45, -0.016); e2.rotation.y = Math.PI; pivot.add(e2);
  }
  return { pivot, phase };
}
// Bannière murale (château) : traverse horizontale sortant du mur sur consoles +
// toile suspendue à pointe + emblème deux faces. faceAngle : 0 = mur face +Z.
// Retourne { pivot, phase }.
function wallBanner(parent, x, y, z, faceAngle, clothW, clothH, M, emblemFn, phase) {
  const mount = grp(x, y, z, parent);
  mount.rotation.y = faceAngle;
  const arm = cy(0.024, 0.024, clothW + 0.2, 5, M.pole, 0, 0, 0.12, mount);
  arm.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1])                                        // consoles au mur
    tube(sx * (clothW / 2 + 0.08), -0.12, 0.0, sx * (clothW / 2 + 0.08), 0, 0.12, 0.018, M.pole, mount, 4);
  sp(0.032, M.trim, clothW / 2 + 0.1, 0, 0.12, mount, 6);
  sp(0.032, M.trim, -clothW / 2 - 0.1, 0, 0.12, mount, 6);
  const pivot = grp(0, -0.02, 0.12, mount);
  bx(clothW, clothH, 0.02, M.cloth, 0, -clothH / 2, 0, pivot);
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, M.cloth, 0, -clothH + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;                                    // pointe
  if (emblemFn) {
    const e1 = emblemFn(); e1.position.set(0, -clothH * 0.42, 0.016); pivot.add(e1);
    const e2 = emblemFn(); e2.position.set(0, -clothH * 0.42, -0.016); e2.rotation.y = Math.PI; pivot.add(e2);
  }
  return { pivot, phase };
}
// Lion gardien de pierre (Empire) : socle + lion stylisé couché face +Z (~13 meshes).
// rotY : légère orientation vers l'axe de l'escalier.
function stoneLion(parent, x, yBase, z, M, rotY = 0) {
  const g = grp(x, yBase, z, parent);
  g.rotation.y = rotY;
  bx(0.5, 0.5, 0.62, M.stoneM, 0, 0.25, 0, g);                     // socle
  bx(0.58, 0.08, 0.7, M.stoneL, 0, 0.54, 0, g);                    // chapiteau
  const L = grp(0, 0.58, 0, g);                                    // lion sur le socle
  bx(0.28, 0.24, 0.5, M.stoneL, 0, 0.14, -0.02, L);                // corps couché
  sp(0.15, M.stoneL, 0, 0.16, -0.24, L);                           // hanches
  sp(0.13, M.stoneL, 0, 0.2, 0.2, L);                              // poitrail
  bx(0.07, 0.2, 0.09, M.stoneL, -0.09, 0.1, 0.26, L);              // pattes avant
  bx(0.07, 0.2, 0.09, M.stoneL, 0.09, 0.1, 0.26, L);
  sp(0.16, M.stoneM, 0, 0.34, 0.2, L);                             // crinière (plus sombre)
  sp(0.115, M.stoneL, 0, 0.36, 0.26, L);                           // tête
  bx(0.09, 0.07, 0.1, M.stoneL, 0, 0.32, 0.36, L);                 // museau
  cn(0.025, 0.06, 4, M.stoneL, -0.06, 0.46, 0.24, L);              // oreilles
  cn(0.025, 0.06, 4, M.stoneL, 0.06, 0.46, 0.24, L);
  const tail = cn(0.03, 0.22, 5, M.stoneL, 0, 0.3, -0.34, L);      // queue relevée
  tail.rotation.x = -0.5;
  return g;
}
// Cerisier en fleurs : tronc incliné + 2 branches + houppier rose (pivot de vent).
// Retourne { group, canopy, phase } — canopy est le pivot à faire frémir.
function cherryTree(parent, x, yBase, z, M, s = 1, phase = 0) {
  const g = grp(x, yBase, z, parent);
  const tr = cy(0.06 * s, 0.09 * s, 0.75 * s, 6, M.trunk, 0, 0.375 * s, 0, g);
  tr.rotation.z = 0.08;
  tube(0, 0.6 * s, 0, 0.22 * s, 0.95 * s, 0.05 * s, 0.035 * s, M.trunk, g, 5);
  tube(0, 0.65 * s, 0, -0.2 * s, 1.0 * s, -0.06 * s, 0.03 * s, M.trunk, g, 5);
  const canopy = grp(0, 1.05 * s, 0, g);
  sp(0.34 * s, M.blossom, 0, 0.08 * s, 0, canopy);
  sp(0.26 * s, M.blossomD, 0.26 * s, 0.0, 0.08 * s, canopy);
  sp(0.24 * s, M.blossom, -0.24 * s, 0.02 * s, -0.06 * s, canopy);
  sp(0.2 * s, M.blossomD, 0.05 * s, 0.22 * s, -0.12 * s, canopy);
  sp(0.18 * s, M.blossom, -0.08 * s, -0.05 * s, 0.22 * s, canopy);
  canopy.scale.y = 0.85;                                           // houppier aplati
  return { group: g, canopy, phase };
}
// Dragon doré stylisé (Empire, ≈ 0,5 m) : corps en arc de 3 sphères, tête à cornes,
// crête dorsale, pattes et queue. Posé sur le tambour de la sphère armillaire.
function goldDragon(parent, x, y, z, M, faceAngle) {
  const g = grp(x, y, z, parent);
  g.rotation.y = faceAngle;
  sp(0.09, M.gold, 0, 0.06, -0.14, g);                             // corps arrière
  sp(0.075, M.gold, 0, 0.14, -0.02, g);                            // corps milieu (arc)
  sp(0.06, M.gold, 0, 0.2, 0.1, g);                                // poitrail
  bx(0.11, 0.09, 0.16, M.gold, 0, 0.26, 0.2, g);                   // tête
  bx(0.07, 0.05, 0.1, M.gold, 0, 0.23, 0.32, g);                   // museau
  cn(0.018, 0.09, 4, M.goldD, -0.04, 0.36, 0.16, g);               // cornes
  cn(0.018, 0.09, 4, M.goldD, 0.04, 0.36, 0.16, g);
  bx(0.03, 0.08, 0.03, M.goldD, -0.06, 0.02, 0.06, g);             // pattes
  bx(0.03, 0.08, 0.03, M.goldD, 0.06, 0.02, 0.06, g);
  const tail = cn(0.025, 0.2, 5, M.gold, 0, 0.1, -0.28, g);        // queue
  tail.rotation.x = 1.0;
  for (let i = 0; i < 3; i++)                                      // crête dorsale
    cn(0.015, 0.05, 4, M.goldD, 0, 0.14 + i * 0.05, -0.1 + i * 0.08, g);
  return g;
}

// =====================================================================
// CHÂTEAU-ANCRE (kingdom/castle, R25) — hp 3500, isAnchor, attack range 15
// (tir de flèches intégré → meurtrières/archères visibles), dropoff toutes
// ressources, trains serf.
// =====================================================================
export function buildCastle(ctx) {
  const { mat, w = 10, d = 10 } = ctx;

  // ---------- matériaux (cache partagé ctx.mat — ne jamais les muter) ----------
  const stoneL = mat(0xcfc4ae, { roughness: 0.95 });   // pierre claire chaude (murs)
  const stoneM = mat(0xb5a98f, { roughness: 0.95 });   // pierre moyenne (tours, cordons)
  const stoneD = mat(0x8a7f6a, { roughness: 1 });      // pierre sombre (socles, corbeaux)
  const recess = mat(0x17120d, { roughness: 1 });      // retrait sombre (ouvertures)
  const slate = mat(0x5a6b7a, { roughness: 0.85 });    // ardoise bleu-gris (toits)
  const slateD = mat(0x44525f, { roughness: 0.9 });    // ardoise sombre (lattes)
  const slateL = mat(0x72838f, { roughness: 0.8 });    // faîtages clairs
  const green = mat(0x2e6b34, { roughness: 0.92, side: THREE.DoubleSide }); // étoffe verte
  const white = mat(0xe8e8e0, { roughness: 0.7 });     // tour héraldique blanche
  const wood = mat(0x6a5a3a, { roughness: 0.9 });
  const woodD = mat(0x4a3f28, { roughness: 0.95 });
  const iron = mat(0x3a3d42, { metalness: 0.7, roughness: 0.5 });
  const grass = mat(0x5a7a3a, { roughness: 1, flat: true });
  const rock = mat(0x8a8578, { roughness: 1, flat: true });
  const smokeMat = mat(0x9a9a9a, { transparent: true, opacity: 0.32, roughness: 1 });

  // jeux de matériaux passés aux helpers
  const M = { stoneL, stoneM, stoneD, recess, slate, slateD, slateL, white, iron,
    pole: woodD, cloth: green, trim: white };
  const win = { recess, frame: stoneM, iron };

  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };

  // ---------- socle rocheux + plate-forme (réf. R25 : assise rocheuse et herbe) ----------
  bx(9.4, 0.45, 9.4, stoneD, 0, 0.225, 0, root);         // fondation (dessus 0,45)
  bx(8.6, 0.10, 8.6, stoneM, 0, 0.50, 0, root);          // dalle de la cour (dessus 0,55)
  const Y0 = 0.55;                                        // niveau de pose des murs
  // blocs rocheux posés sur le pourtour de la fondation (emprise ≤ 4,72 m)
  for (const [rx, rz, rr] of [[-4.3, 2.6, 0.42], [4.3, 1.8, 0.4], [-4.25, -2.2, 0.42],
    [4.25, -2.6, 0.4], [-2.4, 4.3, 0.4], [2.2, 4.3, 0.38], [-1.2, -4.3, 0.42], [3.1, -4.25, 0.4]]) {
    const r = sp(rr, rock, rx, 0.5, rz, root, 7);
    r.scale.y = 0.55;
  }
  for (const [gx, gz] of [[-4.1, 4.1], [4.1, 4.1], [-4.15, -4.0], [4.0, -4.15]]) {
    const t = sp(0.42, grass, gx, 0.52, gz, root, 7);
    t.scale.y = 0.3;
  }

  // ---------- courtine crénelée (enceinte carrée, demi-portée 3,7) ----------
  const H = 3.7, TH = 0.45, WH = 2.6; // demi-portée, épaisseur, hauteur de mur
  const wallM = { wall: stoneL, trim: stoneM, merlon: stoneL };
  const pOpts = { step: 0.72, along: 0.36, mh: 0.42 };
  parapet(root, -H, -H, H, -H, Y0, WH, TH, wallM, pOpts);       // arrière
  parapet(root, -H, -H, -H, H, Y0, WH, TH, wallM, pOpts);       // gauche
  parapet(root, H, -H, H, H, Y0, WH, TH, wallM, pOpts);         // droite
  parapet(root, -H, H, -0.85, H, Y0, WH, TH, wallM, pOpts);     // façade G (avant porte)
  parapet(root, 0.85, H, H, H, Y0, WH, TH, wallM, pOpts);       // façade D
  // remplissage au-dessus de la porte + cordon + merlons en continuité (sommet 3,15)
  bx(1.7, 0.9, TH, stoneL, 0, Y0 + 2.15, H, root);              // tympan maçonné (2,25→3,15)
  bx(1.7, 0.08, TH + 0.12, stoneM, 0, Y0 + 2.64, H, root);      // cordon au-dessus de la porte
  merlonsAlong(root, -0.85, H, 0.85, H, Y0 + 2.68, 0.72, 0.36, 0.42, TH + 0.02, stoneL);

  // meurtrières de la courtine (tir de flèches, portée 15) sur les faces externes
  const slit = (x, y, z, ry) => {
    const s = windowUnit(0.09, 0.44, win);
    s.position.set(x, y, z);
    s.rotation.y = ry;
    root.add(s);
  };
  slit(-2.3, Y0 + 1.55, H + TH / 2 + 0.01, 0);
  slit(2.3, Y0 + 1.55, H + TH / 2 + 0.01, 0);
  slit(-H - TH / 2 - 0.01, Y0 + 1.55, -1.5, -Math.PI / 2);
  slit(-H - TH / 2 - 0.01, Y0 + 1.55, 1.5, -Math.PI / 2);
  slit(H + TH / 2 + 0.01, Y0 + 1.55, -1.5, Math.PI / 2);
  slit(H + TH / 2 + 0.01, Y0 + 1.55, 1.5, Math.PI / 2);
  slit(-1.5, Y0 + 1.55, -H - TH / 2 - 0.01, Math.PI);
  slit(1.5, Y0 + 1.55, -H - TH / 2 - 0.01, Math.PI);

  // ---------- tours d'angle rondes à toit conique d'ardoise ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tx = sx * H, tz = sz * H;
    cy(0.95, 1.0, 0.5, 10, stoneD, tx, Y0 + 0.25, tz, root);           // talus (0,55→1,05)
    cy(0.78, 0.92, 3.3, 10, stoneM, tx, Y0 + 2.15, tz, root);          // fût (1,05→4,35)
    cy(0.95, 0.95, 0.14, 10, stoneL, tx, Y0 + 3.87, tz, root);         // cordon (4,35→4,49)
    cy(0.86, 0.88, 0.35, 10, stoneM, tx, Y0 + 4.115, tz, root);        // tambour (4,49→4,84)
    cy(1.02, 1.02, 0.08, 10, slateD, tx, Y0 + 4.33, tz, root);         // planche d'égout
    cn(0.98, 1.5, 10, slate, tx, Y0 + 5.12, tz, root);                 // toit conique (4,92→6,42)
    sp(0.06, iron, tx, Y0 + 5.92, tz, root, 6);                        // fleuron
    // meurtrières orientées vers l'extérieur (diagonale), à rayon adapté au fût
    const ox = sx * Math.SQRT1_2, oz = sz * Math.SQRT1_2;
    for (const [yy, rr] of [[2.0, 0.84], [3.2, 0.79]]) {
      const s = windowUnit(0.09, 0.42, win);
      s.position.set(tx + ox * rr, Y0 + yy, tz + oz * rr);
      s.rotation.y = Math.atan2(ox, oz);
      root.add(s);
    }
    // drapeau vert à tour blanche au sommet de chaque tour
    parts.flags.push(wavingFlag(root, tx, Y0 + 5.95, tz, 1.15, 0.62, 0.4, M,
      () => towerEmblem(M, 2.2), parts.flags.length * 1.7));
  }

  // ---------- porte fortifiée (façade +Z) : deux tours, arche, pont-levis ----------
  for (const sx of [-1, 1]) {
    const gx = sx * 1.5, gz = H; // tours écartées : le passage (x ±0,85) reste libre
    cy(0.6, 0.68, 0.4, 8, stoneD, gx, Y0 + 0.2, gz, root);             // talus (0,55→0,95)
    cy(0.5, 0.58, 2.9, 8, stoneM, gx, Y0 + 1.85, gz, root);            // fût (0,95→3,85)
    cy(0.62, 0.62, 0.1, 8, stoneL, gx, Y0 + 3.35, gz, root);           // cordon (3,85→3,95)
    cy(0.66, 0.66, 0.06, 8, slateD, gx, Y0 + 3.43, gz, root);          // planche d'égout
    cn(0.72, 1.1, 8, slate, gx, Y0 + 4.01, gz, root);                  // toit conique (4,01→5,11)
    sp(0.05, iron, gx, Y0 + 4.6, gz, root, 6);                         // fleuron
    const s = windowUnit(0.09, 0.4, win);                              // archère face avant
    s.position.set(gx, Y0 + 2.2, gz + 0.54);
    root.add(s);
    parts.flags.push(wavingFlag(root, gx, Y0 + 4.6, gz, 1.0, 0.5, 0.32, M,
      () => towerEmblem(M, 1.8), 2.2 + parts.flags.length * 1.3));
  }
  // double vantail bois ferraillé en retrait dans le passage (0,55→2,25)
  bx(1.5, 1.7, 0.12, woodD, 0, Y0 + 0.85, H - 0.18, root);
  for (let i = 0; i < 3; i++)                                          // ferrures
    bx(1.54, 0.07, 0.14, iron, 0, Y0 + 0.35 + i * 0.55, H - 0.18, root);
  bx(0.04, 1.7, 0.14, recess, 0, Y0 + 0.85, H - 0.17, root);           // joint central
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++)                // clous
    sp(0.028, iron, sx * 0.35, Y0 + 0.3 + i * 0.55, H - 0.11, root, 6);
  // arche de pierre (archivolte) + claveau + jambages, plaque héraldique au tympan
  tor(0.85, 0.09, stoneL, 0, Y0 + 1.7, H + 0.02, root, Math.PI);       // arche (sommet 3,10)
  bx(0.2, 0.2, 0.12, stoneL, 0, Y0 + 2.45, H + 0.03, root);            // claveau
  for (const sx of [-1, 1])                                            // jambages
    bx(0.18, 1.7, 0.12, stoneM, sx * 0.84, Y0 + 0.85, H + 0.02, root);
  bx(0.62, 0.42, 0.06, green, 0, Y0 + 2.15, H + TH / 2 + 0.03, root);  // plaque verte
  const plaque = towerEmblem(M, 2.6);                                  // tour blanche au tympan
  plaque.position.set(0, Y0 + 2.15, H + TH / 2 + 0.07);
  root.add(plaque);
  // pont-levis (pivot à la base de la porte) + culée maçonnée dans l'emprise
  const drawbridge = grp(0, Y0, H + 0.06, root);
  bx(1.5, 0.08, 0.72, wood, 0, 0.02, 0.36, drawbridge);                // tablier
  for (let i = 0; i < 3; i++)                                          // lattes
    bx(1.52, 0.02, 0.05, woodD, 0, 0.065, 0.12 + i * 0.24, drawbridge);
  for (const sx of [-1, 1]) {
    bx(0.08, 0.1, 0.72, iron, sx * 0.71, 0.02, 0.36, drawbridge);      // rives de fer
    tube(sx * 0.62, 0.06, 0.66, sx * 0.62, 1.9, 0.02, 0.018, iron, drawbridge, 4); // chaînes
  }
  drawbridge.rotation.x = -0.03;
  parts.drawbridge = drawbridge;
  bx(1.6, 0.53, 0.72, stoneD, 0, 0.265, H + 0.42, root);               // culée (z 3,76→4,48)
  for (const sx of [-1, 1])                                            // parapets de l'ouvrage
    bx(0.12, 0.5, 0.72, stoneM, sx * 0.74, 0.78, H + 0.42, root);

  // ---------- donjon central crénelé à machicoulis (centre 0 ; -0,5) ----------
  const KX = 0, KZ = -0.5;
  bx(3.3, 0.7, 3.1, stoneD, KX, Y0 + 0.35, KZ, root);                  // talus (0,55→1,25)
  bx(3.0, 5.35, 2.8, stoneL, KX, Y0 + 3.375, KZ, root);                // corps (1,25→6,60)
  bx(3.12, 0.12, 2.92, stoneM, KX, Y0 + 2.45, KZ, root);               // cordon bas (3,00)
  bx(3.12, 0.12, 2.92, stoneM, KX, Y0 + 4.25, KZ, root);               // cordon haut (4,80)
  // machicoulis : rang de corbeaux sous la dalle du parapet (4 faces)
  for (let i = -3; i <= 3; i++) {
    bx(0.16, 0.3, 0.22, stoneD, KX + i * 0.42, Y0 + 5.95, KZ + 1.48, root);  // face +Z
    bx(0.16, 0.3, 0.22, stoneD, KX + i * 0.42, Y0 + 5.95, KZ - 1.48, root);  // face -Z
    bx(0.22, 0.3, 0.16, stoneD, KX + 1.58, Y0 + 5.95, KZ + i * 0.38, root);  // face +X
    bx(0.22, 0.3, 0.16, stoneD, KX - 1.58, Y0 + 5.95, KZ + i * 0.38, root);  // face -X
  }
  bx(3.4, 0.22, 3.2, stoneM, KX, Y0 + 6.16, KZ, root);                 // dalle (6,60→6,82)
  const pY = Y0 + 6.27;                                                // dessus de dalle (6,82)
  merlonsAlong(root, KX - 1.7, KZ + 1.6, KX + 1.7, KZ + 1.6, pY, 0.56, 0.3, 0.45, 0.3, stoneL);
  merlonsAlong(root, KX - 1.7, KZ - 1.6, KX + 1.7, KZ - 1.6, pY, 0.56, 0.3, 0.45, 0.3, stoneL);
  merlonsAlong(root, KX - 1.7, KZ - 1.6, KX - 1.7, KZ + 1.6, pY, 0.56, 0.3, 0.45, 0.3, stoneL);
  merlonsAlong(root, KX + 1.7, KZ - 1.6, KX + 1.7, KZ + 1.6, pY, 0.56, 0.3, 0.45, 0.3, stoneL);
  // tourelles d'escalier sur les deux angles arrière du donjon (silhouette)
  for (const sx of [-1, 1]) {
    const tx = KX + sx * 1.35, tz = KZ - 1.35;
    cy(0.3, 0.34, 0.22, 8, stoneD, tx, pY + 0.11, tz, root);           // corbeau de départ
    cy(0.26, 0.3, 0.75, 8, stoneM, tx, pY + 0.595, tz, root);          // fût (7,04→7,79)
    cn(0.36, 0.48, 8, slate, tx, pY + 1.21, tz, root);                 // toit conique (→8,27)
    sp(0.05, iron, tx, pY + 1.48, tz, root, 6);                        // fleuron
  }
  // ouvertures du donjon — façade +Z : fenêtres à arc + meurtrières
  const kf = KZ + 1.4 + 0.01;                                          // face avant (0,91)
  const winA = windowUnit(0.42, 0.66, win, { arch: true });
  winA.position.set(KX - 0.75, Y0 + 3.9, kf); root.add(winA);
  const winB = windowUnit(0.42, 0.66, win, { arch: true });
  winB.position.set(KX + 0.75, Y0 + 3.9, kf); root.add(winB);
  const winC = windowUnit(0.5, 0.78, win, { arch: true, bars: true }); // archère haute
  winC.position.set(KX, Y0 + 5.35, kf); root.add(winC);
  for (const sx of [-1, 1]) {
    const s1 = windowUnit(0.09, 0.46, win);
    s1.position.set(KX + sx * 1.05, Y0 + 1.9, kf); root.add(s1);
  }
  // faces latérales : une fenêtre à arc + deux meurtrières chacune
  for (const sx of [-1, 1]) {
    const fx = KX + sx * 1.51, ry = sx * Math.PI / 2;
    const wSide = windowUnit(0.4, 0.62, win, { arch: true });
    wSide.position.set(fx, Y0 + 4.4, KZ); wSide.rotation.y = ry; root.add(wSide);
    for (const [yy, zz] of [[2.3, 0.6], [5.3, -0.5]]) {
      const s = windowUnit(0.09, 0.44, win);
      s.position.set(fx, Y0 + yy, KZ + zz); s.rotation.y = ry; root.add(s);
    }
  }
  // face arrière : deux meurtrières
  for (const sx of [-1, 1]) {
    const s = windowUnit(0.09, 0.44, win);
    s.position.set(KX + sx * 0.7, Y0 + 3.6, KZ - 1.41); s.rotation.y = Math.PI; root.add(s);
  }
  // porte du donjon (face avant du corps) + arche + 2 marches sur le talus
  bx(0.9, 1.3, 0.1, woodD, KX, Y0 + 1.35, KZ + 1.41, root);            // porte (1,25→2,55)
  tor(0.45, 0.06, stoneM, KX, Y0 + 2.0, KZ + 1.42, root, Math.PI);     // arche (sommet 3,00)
  for (const sx of [-1, 1])                                            // jambages
    bx(0.12, 1.3, 0.1, stoneM, KX + sx * 0.51, Y0 + 1.35, KZ + 1.41, root);
  bx(1.1, 0.35, 0.3, stoneM, KX, Y0 + 0.525, KZ + 1.6, root);          // marche haute (→1,25)
  bx(1.3, 0.35, 0.5, stoneM, KX, Y0 + 0.175, KZ + 1.85, root);         // marche basse (0,55→0,9)
  // bannières vertes à tour blanche suspendues aux faces du donjon
  parts.banners.push(wallBanner(root, KX - 0.95, Y0 + 5.5, KZ + 1.4, 0, 0.55, 1.05, M,
    () => towerEmblem(M, 3.2), 0.4));
  parts.banners.push(wallBanner(root, KX + 0.95, Y0 + 5.5, KZ + 1.4, 0, 0.55, 1.05, M,
    () => towerEmblem(M, 3.2), 1.9));
  parts.banners.push(wallBanner(root, KX - 1.5, Y0 + 5.5, KZ + 0.55, -Math.PI / 2, 0.5, 0.95, M,
    () => towerEmblem(M, 3.0), 3.1));
  parts.banners.push(wallBanner(root, KX + 1.5, Y0 + 5.5, KZ + 0.55, Math.PI / 2, 0.5, 0.95, M,
    () => towerEmblem(M, 3.0), 4.4));
  // grand drapeau vert au sommet du donjon (mât 6,82→8,32)
  parts.flags.push(wavingFlag(root, KX, pY, KZ, 1.5, 0.95, 0.6, M,
    () => towerEmblem(M, 3.4), 5.3));

  // ---------- bâtiments de la cour (toits à pignons, cheminée fumeuse) ----------
  // maison A (à gauche, cheminée fumeuse)
  bx(1.5, 1.5, 1.2, stoneL, -2.35, Y0 + 0.75, -2.75, root);            // murs (0,55→2,05)
  for (const sx of [-1, 1]) for (const sz of [-1, 1])                  // chaînages d'angle
    bx(0.1, 1.5, 0.1, woodD, -2.35 + sx * 0.72, Y0 + 0.75, -2.75 + sz * 0.57, root);
  const roofA = gableRoof(1.7, 1.4, 0.65, M);
  roofA.position.set(-2.35, Y0 + 1.5, -2.75); root.add(roofA);
  bx(0.22, 0.75, 0.22, stoneD, -1.9, Y0 + 1.9, -2.95, root);           // cheminée (sommet 2,83)
  bx(0.3, 0.08, 0.3, stoneM, -1.9, Y0 + 2.3, -2.95, root);             // chapeau
  bx(0.4, 0.55, 0.06, woodD, -2.35, Y0 + 0.28, -2.14, root);           // porte
  const wA = windowUnit(0.26, 0.3, { recess, frame: woodD, iron });
  wA.position.set(-2.8, Y0 + 0.95, -2.14); root.add(wA);
  // maison B (à droite)
  bx(1.3, 1.3, 1.1, stoneL, 2.25, Y0 + 0.65, -2.6, root);              // murs (0,55→1,85)
  const roofB = gableRoof(1.5, 1.3, 0.55, M);
  roofB.position.set(2.25, Y0 + 1.3, -2.6); root.add(roofB);
  bx(0.36, 0.5, 0.06, woodD, 2.25, Y0 + 0.25, -2.04, root);            // porte
  const wB = windowUnit(0.24, 0.28, { recess, frame: woodD, iron });
  wB.position.set(2.6, Y0 + 0.85, -2.04); root.add(wB);
  // tonneaux et caisse près de la porte (vie de la cour)
  for (const [bxX, bxZ] of [[1.7, 2.9], [2.05, 2.65]]) {
    cy(0.16, 0.19, 0.42, 8, wood, bxX, Y0 + 0.21, bxZ, root);
    cy(0.17, 0.17, 0.05, 8, iron, bxX, Y0 + 0.3, bxZ, root);           // cerclage
  }
  bx(0.4, 0.35, 0.4, wood, -1.8, Y0 + 0.175, 2.8, root);               // caisse

  // ---------- fumée de cheminée discrète (meshes animés par le rig) ----------
  const smoke = { puffs: [], ox: -1.9, oy: Y0 + 2.4, oz: -2.95 };
  for (let i = 0; i < 4; i++) {
    const p = sp(1, smokeMat, smoke.ox, smoke.oy, smoke.oz, root, 6);
    p.castShadow = false;
    smoke.puffs.push(p);
  }
  parts.smoke = smoke;

  // mise à l'échelle défensive si l'encombrement fourni est plus petit que le dessin
  const fit = Math.min(1, (Math.min(w, d) - 0.6) / 9.4);
  if (fit < 1) root.scale.setScalar(fit);

  // ---------- animation (sans état : fonction de time + e.id) ----------
  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    // drapeaux au vent : ondulation en rotation + étirement de la toile, phase par drapeau
    for (const f of parts.flags) {
      f.pivot.rotation.y = Math.sin(time * 2.3 + f.phase + idOff) * 0.32;
      f.pivot.rotation.z = Math.sin(time * 1.6 + f.phase * 1.3 + idOff) * 0.05;
      f.cloth.scale.x = 1 + Math.sin(time * 3.4 + f.phase * 1.7 + idOff) * 0.10;
      f.cloth.scale.y = 1 + Math.sin(time * 2.9 + f.phase + idOff) * 0.04;
    }
    // bannières suspendues : léger balancement
    for (const b of parts.banners) {
      b.pivot.rotation.x = Math.sin(time * 1.8 + b.phase + idOff) * 0.05;
      b.pivot.rotation.z = Math.sin(time * 1.2 + b.phase * 1.4 + idOff) * 0.035;
    }
    // pont-levis : grincement discret autour de sa position abaissée
    if (parts.drawbridge) parts.drawbridge.rotation.x = -0.03 + Math.sin(time * 0.7 + idOff) * 0.015;
    // fumée : bouffées montantes en boucle, grossissent puis s'effacent (échelle seule,
    // matériau partagé jamais muté)
    const sm = parts.smoke;
    if (sm) {
      for (let i = 0; i < sm.puffs.length; i++) {
        const t = (time * 0.22 + i / sm.puffs.length + idOff * 0.11) % 1;
        const p = sm.puffs[i];
        p.position.set(
          sm.ox + Math.sin(t * 5.0 + i * 2.1) * 0.07 + t * 0.18,
          sm.oy + t * 1.25,
          sm.oz + Math.cos(t * 4.0 + i * 1.7) * 0.05,
        );
        p.scale.setScalar(0.03 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.15);
      }
    }
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CITADELLE CÉLESTE (empire/citadel, E25) — hp 3200, isAnchor, aura supply
// radius 40 (rayonne → présence verticale forte : la sphère armillaire),
// pas d'attack.
// =====================================================================
export function buildCitadel(ctx) {
  const { mat, w = 10, d = 10 } = ctx;

  // ---------- matériaux (cache partagé ctx.mat — ne jamais les muter) ----------
  const stoneL = mat(0xb9b2a6, { roughness: 0.95 });   // pierre claire (murailles)
  const stoneM = mat(0x9a9288, { roughness: 0.95 });   // pierre moyenne (plate-formes)
  const stoneD = mat(0x6e675e, { roughness: 1 });      // pierre sombre (socles)
  const recess = mat(0x14100c, { roughness: 1 });      // retrait sombre
  const lacquer = mat(0xb03a2e, { roughness: 0.55 });  // laque rouge (légèrement brillante)
  const lacquerD = mat(0x8a2c23, { roughness: 0.6 });  // laque sombre (poutres, linteaux)
  const gold = mat(0xe6c35c, { metalness: 0.85, roughness: 0.3 });   // or
  const goldD = mat(0xb08a3a, { metalness: 0.8, roughness: 0.4 });   // or sombre
  const goldGlow = mat(0xe6c35c, { metalness: 0.6, roughness: 0.35, emissive: 0x6a4a00, emissiveIntensity: 0.7 });
  const tile = mat(0x2e2a28, { roughness: 0.8 });      // tuiles sombres (toits pagode)
  const tileL = mat(0x4a4440, { roughness: 0.85 });    // arêtes de hanche
  const woodD = mat(0x5a2a20, { roughness: 0.9 });     // bois rouge sombre
  const blossom = mat(0xe89ab0, { roughness: 0.9 });   // fleurs de cerisier
  const blossomD = mat(0xd87a98, { roughness: 0.9 });
  const trunk = mat(0x5a4632, { roughness: 0.95 });
  const grass = mat(0x5a7a3a, { roughness: 1, flat: true });
  const rock = mat(0x8a8578, { roughness: 1, flat: true });
  const bannerRed = mat(0xb03a2e, { roughness: 0.9, side: THREE.DoubleSide });
  const sunGold = mat(0xe6c35c, { metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide });
  const sunGoldD = mat(0xb08a3a, { metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide });

  const M = { stoneL, stoneM, stoneD, recess, lacquer, lacquerD, gold, goldD, tile, tileL,
    woodD, trunk, blossom, blossomD, pole: woodD, cloth: bannerRed, trim: gold,
    sun: sunGold, sunDark: sunGoldD };
  const win = { recess, frame: goldD, iron: goldD };

  const root = new THREE.Group();
  const parts = { flags: [], banners: [], blossoms: [] };

  // ---------- assise rocheuse et touffes d'herbe (emprise ≤ 4,7 m) ----------
  for (const [rx, rz, rr] of [[-4.3, 2.2, 0.4], [4.3, 2.6, 0.38], [-4.25, -2.4, 0.4],
    [4.3, -2.0, 0.4], [-2.6, 4.3, 0.38], [2.4, 4.3, 0.36], [-3.4, -4.3, 0.4],
    [3.3, -4.3, 0.38], [0.4, -4.35, 0.34], [-4.35, 0.2, 0.34], [4.35, -0.4, 0.34]]) {
    const r = sp(rr, rock, rx, 0.18, rz, root, 7); // légèrement noyés dans le sol (≤ 2 cm)
    r.scale.y = 0.5;
  }
  for (const [gx, gz] of [[-4.25, 3.9], [4.25, 3.7], [-4.2, -3.9], [4.2, -3.95]]) {
    const t = sp(0.38, grass, gx, 0.1, gz, root, 7);
    t.scale.y = 0.35;
  }

  // ---------- plate-formes terrassées (3 niveaux, channel central à l'avant +Z) ----------
  // T1 : y 0→1,0, demi-portée 4,1 — ailes + arrière + palier, channel x -1..1 à l'avant
  bx(3.1, 1.0, 8.2, stoneM, -2.55, 0.5, 0, root);            // aile G (x -4,1..-1,0)
  bx(3.1, 1.0, 8.2, stoneM, 2.55, 0.5, 0, root);             // aile D
  bx(2.0, 1.0, 6.2, stoneM, 0, 0.5, -1.0, root);             // arrière (z -4,1..2,1)
  bx(2.0, 1.0, 1.0, stoneM, 0, 0.5, 2.6, root);              // palier du channel (z 2,1..3,1)
  // T2 : y 1,0→2,2, demi-portée 3,0
  bx(2.0, 1.2, 6.0, stoneM, -2.0, 1.6, 0, root);             // aile G (x -3,0..-1,0)
  bx(2.0, 1.2, 6.0, stoneM, 2.0, 1.6, 0, root);              // aile D
  bx(2.0, 1.2, 4.0, stoneM, 0, 1.6, -1.0, root);             // arrière (z -3,0..1,0)
  bx(2.0, 1.2, 1.0, stoneM, 0, 1.6, 1.5, root);              // palier (z 1,0..2,0)
  // T3 : y 2,2→3,4, demi-portée 1,9 centré z -0,6 (plein, pas de channel)
  bx(3.8, 1.2, 3.8, stoneM, 0, 2.8, -0.6, root);             // (z -2,5..1,3)
  // bandes de laque + filet d'or sur les faces de retenue (réf. E25 : terrasses laquées)
  const band = (bw, x, y, z, ry) => {
    const g = grp(x, y, z, root);
    g.rotation.y = ry;
    bx(bw, 0.16, 0.05, lacquerD, 0, 0, 0, g);
    bx(bw, 0.05, 0.06, gold, 0, 0.13, 0.01, g);
  };
  band(3.1, -2.55, 0.72, 4.13, 0); band(3.1, 2.55, 0.72, 4.13, 0);   // T1 façade (ailes)
  band(8.2, -4.13, 0.72, 0, Math.PI / 2); band(8.2, 4.13, 0.72, 0, Math.PI / 2); // T1 côtés
  band(8.2, 0, 0.72, -4.13, 0);                                       // T1 arrière
  band(2.0, -2.0, 1.92, 3.03, 0); band(2.0, 2.0, 1.92, 3.03, 0);      // T2 façade
  band(6.0, -3.03, 1.92, 0, Math.PI / 2); band(6.0, 3.03, 1.92, 0, Math.PI / 2);
  band(6.0, 0, 1.92, -3.03, 0);
  band(3.8, 0, 3.0, 1.33, 0);                                         // T3 façade
  band(3.8, -1.93, 3.0, -0.6, Math.PI / 2); band(3.8, 1.93, 3.0, -0.6, Math.PI / 2);
  band(3.8, 0, 3.0, -2.53, 0);

  // ---------- murailles crénelées de chaque terrasse ----------
  // tracés rentrés d'une demi-épaisseur : la face externe du parapet affleure le bord
  // de la plate-forme (pas de porte-à-faux dans le vide).
  const pM = { wall: stoneL, trim: stoneM, merlon: stoneL };
  const pO = { step: 0.7, along: 0.32, mh: 0.34 };
  // T1 (base y 1,0, h 0,85, ép. 0,35 → tracés à ±3,925) — façade ouverte au channel
  parapet(root, -3.925, -3.925, 3.925, -3.925, 1.0, 0.85, 0.35, pM, pO);
  parapet(root, -3.925, -3.925, -3.925, 3.925, 1.0, 0.85, 0.35, pM, pO);
  parapet(root, 3.925, -3.925, 3.925, 3.925, 1.0, 0.85, 0.35, pM, pO);
  parapet(root, -3.925, 3.925, -1.0, 3.925, 1.0, 0.85, 0.35, pM, pO);
  parapet(root, 1.0, 3.925, 3.925, 3.925, 1.0, 0.85, 0.35, pM, pO);
  // T2 (base y 2,2, h 0,75, ép. 0,3 → tracés à ±2,85) — façade ouverte au channel
  parapet(root, -2.85, -2.85, 2.85, -2.85, 2.2, 0.75, 0.3, pM, pO);
  parapet(root, -2.85, -2.85, -2.85, 2.85, 2.2, 0.75, 0.3, pM, pO);
  parapet(root, 2.85, -2.85, 2.85, 2.85, 2.2, 0.75, 0.3, pM, pO);
  parapet(root, -2.85, 2.85, -1.0, 2.85, 2.2, 0.75, 0.3, pM, pO);
  parapet(root, 1.0, 2.85, 2.85, 2.85, 2.2, 0.75, 0.3, pM, pO);
  // T3 (base y 3,4, ép. 0,28 → tracés x ±1,76, z 1,16 / -2,36) — anneau complet ;
  // façade abaissée (h 0,35) pour laisser passer le toit pagode de la porte au-dessus
  parapet(root, -1.76, -2.36, 1.76, -2.36, 3.4, 0.7, 0.28, pM, pO);
  parapet(root, -1.76, -2.36, -1.76, 1.16, 3.4, 0.7, 0.28, pM, pO);
  parapet(root, 1.76, -2.36, 1.76, 1.16, 3.4, 0.7, 0.28, pM, pO);
  parapet(root, -1.76, 1.16, 1.76, 1.16, 3.4, 0.35, 0.28, pM, { step: 0.7, along: 0.32, mh: 0.3 });

  // ---------- escalier central monumental (axe +Z) ----------
  // volée 1 : sol → T1 (z 4,1→3,1, montée 1,0, 5 marches)
  for (let i = 0; i < 5; i++) {
    bx(1.9, 0.2 * (i + 1), 0.2, stoneL, 0, 0.1 * (i + 1), 4.0 - i * 0.2, root);
  }
  // volée 2 : T1 → T2 (z 3,0→2,0, montée 1,2, 6 marches)
  for (let i = 0; i < 6; i++) {
    bx(1.9, 0.2 * (i + 1), 1 / 6, stoneL, 0, 1.0 + 0.1 * (i + 1), 2.9167 - i / 6, root);
  }
  // balustrades inclinées + poteaux à chapiteau d'or, de part et d'autre des volées
  const rail = (x, y, z, len, ang) => {
    const r = bx(0.1, 0.26, len, stoneL, x, y, z, root);
    r.rotation.x = ang; // +Z local vers le bas de la pente
  };
  const post = (x, yBase, z, h) => {
    bx(0.14, h, 0.14, stoneL, x, yBase + h / 2, z, root);
    sp(0.08, gold, x, yBase + h + 0.04, z, root, 8);               // chapiteau doré
  };
  for (const sx of [-1, 1]) {
    rail(sx * 0.93, 0.78, 3.6, Math.SQRT2, Math.PI / 4);           // volée 1 (pose sur les marches)
    post(sx * 0.93, 0, 4.12, 0.75);
    post(sx * 0.93, 1.0, 3.08, 0.75);
    rail(sx * 0.93, 1.88, 2.5, 1.562, 0.876);                      // volée 2
    post(sx * 0.93, 1.0, 3.02, 0.7);
    post(sx * 0.93, 2.2, 1.98, 0.7);
  }
  // lions de pierre gardiens au pied de l'escalier (face à l'arrivant, +Z)
  stoneLion(root, -1.55, 0, 4.28, M, 0.12);
  stoneLion(root, 1.55, 0, 4.28, M, -0.12);

  // ---------- porte monumentale au sommet de la volée 2 (palier y 2,2, z ~2,0) ----------
  for (const sx of [-1, 1]) {
    cy(0.14, 0.16, 0.12, 8, goldD, sx * 0.85, 2.26, 2.05, root);   // base dorée
    cy(0.09, 0.11, 1.7, 8, lacquer, sx * 0.85, 3.05, 2.05, root);  // colonne laquée (2,2→3,9)
    cy(0.13, 0.11, 0.1, 8, gold, sx * 0.85, 3.85, 2.05, root);     // chapiteau doré
  }
  bx(1.5, 1.5, 0.08, lacquerD, 0, 2.95, 1.95, root);               // double vantail (2,2→3,7)
  bx(0.03, 1.5, 0.09, recess, 0, 2.95, 1.96, root);                // joint central
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++)            // clous dorés
    sp(0.025, gold, sx * 0.35, 2.45 + i * 0.35, 2.0, root, 6);
  for (const sx of [-1, 1])                                        // encadrement doré
    bx(0.06, 1.6, 0.1, goldD, sx * 0.78, 2.95, 1.97, root);
  bx(1.62, 0.06, 0.1, goldD, 0, 3.73, 1.97, root);
  bx(2.3, 0.28, 0.55, lacquerD, 0, 4.04, 2.05, root);              // linteau (3,9→4,18)
  bx(2.34, 0.05, 0.57, gold, 0, 3.93, 2.05, root);                 // filet d'or
  const gateSun = sunEmblem(M, 3.0);                               // grand soleil doré
  gateSun.position.set(0, 4.04, 2.34); root.add(gateSun);
  const gateRoof = pagodaRoof(2.7, 0.75, M, { finial: true });     // toit pagode de la porte
  gateRoof.position.set(0, 4.18, 2.05); root.add(gateRoof);

  // ---------- halls latéraux laqués sur T1 (toits pagode à coins relevés) ----------
  for (const sx of [-1, 1]) {
    const hx = sx * 2.55, hz = 0.6;
    bx(2.0, 0.15, 1.8, stoneL, hx, 1.075, hz, root);               // plinthe
    bx(1.7, 1.15, 1.5, lacquer, hx, 1.725, hz, root);              // corps laqué (1,15→2,3)
    for (const px of [-1, 1]) for (const pz of [-1, 1])            // poteaux d'angle
      bx(0.09, 1.15, 0.09, woodD, hx + px * 0.8, 1.725, hz + pz * 0.7, root);
    bx(1.8, 0.06, 1.6, goldD, hx, 2.33, hz, root);                 // bande d'or sous l'égout
    bx(0.5, 0.8, 0.05, woodD, hx, 1.55, hz + 0.76, root);          // porte
    for (const px of [-1, 1]) {                                    // fenêtres à cadre d'or
      const wH = windowUnit(0.28, 0.36, win);
      wH.position.set(hx + px * 0.55, 1.85, hz + 0.76); root.add(wH);
    }
    const hSun = sunEmblem(M, 1.9);                                // soleil sur le fronton
    hSun.position.set(hx, 2.12, hz + 0.78); root.add(hSun);
    const hRoof = pagodaRoof(2.2, 0.7, M, { finial: true });
    hRoof.position.set(hx, 2.36, hz); root.add(hRoof);
  }
  // ---------- pavillons sur T2 (rentrés à x ±1,7 : les égouts ne percent pas les merlons) ----------
  for (const sx of [-1, 1]) {
    const px = sx * 1.7, pz = -0.8;
    bx(1.0, 0.85, 1.0, lacquer, px, 2.625, pz, root);              // corps (2,2→3,05)
    for (const qx of [-1, 1]) for (const qz of [-1, 1])
      bx(0.07, 0.85, 0.07, woodD, px + qx * 0.45, 2.625, pz + qz * 0.45, root);
    bx(1.1, 0.05, 1.1, goldD, px, 3.08, pz, root);
    bx(0.34, 0.55, 0.05, woodD, px, 2.5, pz + 0.51, root);         // porte
    const pRoof = pagodaRoof(1.4, 0.5, M, { finial: true });
    pRoof.position.set(px, 3.11, pz); root.add(pRoof);
  }

  // ---------- tour-observatoire sur T3 + SPHÈRE ARMILLAIRE DORÉE au sommet ----------
  const TZ = -0.6;                                                  // axe de la tour
  cy(1.25, 1.35, 0.3, 12, stoneL, 0, 3.55, TZ, root);               // tambour de base (3,4→3,7)
  cy(1.05, 1.15, 1.5, 12, lacquer, 0, 4.45, TZ, root);              // fût laqué (3,7→5,2)
  cy(1.16, 1.16, 0.06, 12, gold, 0, 4.0, TZ, root);                 // bandes d'or
  cy(1.09, 1.09, 0.06, 12, gold, 0, 4.9, TZ, root);
  for (let k = 0; k < 4; k++) {                                     // 4 fenêtres à arc doré
    const a = (k / 4) * Math.PI * 2;
    const wT = windowUnit(0.3, 0.5, win, { arch: true });
    wT.position.set(Math.sin(a) * 1.1, 4.45, TZ + Math.cos(a) * 1.1);
    wT.rotation.y = a;
    root.add(wT);
  }
  const mainRoof = pagodaRoof(3.4, 1.1, M, { finial: false });      // grand toit pagode (5,2→6,3)
  mainRoof.position.set(0, 5.2, TZ); root.add(mainRoof);
  cy(0.85, 0.95, 0.35, 12, goldD, 0, 6.475, TZ, root);              // tambour d'or (6,3→6,65)
  for (let k = 0; k < 8; k++) {                                     // balustrade du tambour
    const a = (k / 8) * Math.PI * 2;
    cy(0.025, 0.025, 0.24, 4, gold, Math.sin(a) * 0.78, 6.77, TZ + Math.cos(a) * 0.78, root);
  }
  const rail2 = tor(0.78, 0.022, gold, 0, 6.89, TZ, root);
  rail2.rotation.x = Math.PI / 2;
  cy(0.15, 0.25, 0.3, 8, goldD, 0, 6.8, TZ, root);                  // piédestal de la sphère
  cy(0.05, 0.07, 0.25, 6, goldD, 0, 7.03, TZ, root);                // colonne de support
  // sphère armillaire : pivot central en rotation lente (parts.armillary)
  const armillary = grp(0, 7.35, TZ, root);
  sp(0.24, goldGlow, 0, 0, 0, armillary, 12);                       // sphère centrale luminée
  const rEq = tor(0.72, 0.04, gold, 0, 0, 0, armillary);            // équateur (horizontal)
  rEq.rotation.x = Math.PI / 2;
  tor(0.72, 0.04, gold, 0, 0, 0, armillary);                        // méridien (plan XY)
  const rOut = tor(0.88, 0.045, gold, 0, 0, 0, armillary);          // grand cercle perpendiculaire
  rOut.rotation.y = Math.PI / 2;
  const axis = cy(0.022, 0.022, 2.0, 6, goldD, 0, 0, 0, armillary); // axe incliné (23,5°)
  axis.rotation.z = 0.41;
  cn(0.045, 0.12, 6, gold, 0, 1.03, 0, axis);                       // pointes de l'axe
  const axisTipB = cn(0.045, 0.12, 6, gold, 0, -1.03, 0, axis);
  axisTipB.rotation.x = Math.PI;
  // anneau intérieur à contre-rotation (écliptique + petit cercle) — parts.armillaryInner
  const armillaryInner = grp(0, 0, 0, armillary);
  const rEcl = tor(0.6, 0.032, goldD, 0, 0, 0, armillaryInner);     // écliptique incliné
  rEcl.rotation.x = Math.PI / 2.4;
  const rSmall = tor(0.44, 0.026, gold, 0, 0, 0, armillaryInner);
  rSmall.rotation.set(Math.PI / 3, 0.5, 0);
  parts.armillary = armillary;
  parts.armillaryInner = armillaryInner;
  // dragons dorés flankant la sphère sur le tambour
  goldDragon(root, -0.62, 6.65, TZ + 0.45, M, 0.35);
  goldDragon(root, 0.62, 6.65, TZ + 0.45, M, -0.35);

  // ---------- bannières nobori rouges au soleil doré ----------
  // au pied de l'escalier, sur les ailes T1 (rentrées devant le parapet)
  parts.banners.push(hangingBanner(root, -1.35, 1.0, 3.5, 2.1, 0.4, 1.05, M,
    () => sunEmblem(M, 1.7), 0.6));
  parts.banners.push(hangingBanner(root, 1.35, 1.0, 3.5, 2.1, 0.4, 1.05, M,
    () => sunEmblem(M, 1.7), 2.1));
  // de part et d'autre de la porte, sur les ailes T2
  parts.banners.push(hangingBanner(root, -1.7, 2.2, 2.6, 1.9, 0.34, 0.9, M,
    () => sunEmblem(M, 1.5), 3.4));
  parts.banners.push(hangingBanner(root, 1.7, 2.2, 2.6, 1.9, 0.34, 0.9, M,
    () => sunEmblem(M, 1.5), 4.8));
  // drapeaux au vent aux angles avant de T2 (encadrent la porte, devant les parapets)
  parts.flags.push(wavingFlag(root, -2.5, 2.2, 2.4, 2.2, 0.55, 0.35, M,
    () => sunEmblem(M, 1.5), 1.2));
  parts.flags.push(wavingFlag(root, 2.5, 2.2, 2.4, 2.2, 0.55, 0.35, M,
    () => sunEmblem(M, 1.5), 3.9));

  // ---------- cerisiers en fleurs ----------
  for (const [tx, ty, tz, ts, ph] of [[-3.7, 0, 4.2, 1.05, 0.3], [3.7, 0, 4.2, 1.05, 1.8],
    [-3.3, 1.0, 2.6, 0.9, 3.2], [3.3, 1.0, 2.6, 0.9, 4.6]]) {
    const tree = cherryTree(root, tx, ty, tz, M, ts, ph);
    parts.blossoms.push({ pivot: tree.canopy, phase: ph });
  }

  // mise à l'échelle défensive si l'encombrement fourni est plus petit que le dessin
  const fit = Math.min(1, (Math.min(w, d) - 0.6) / 9.4);
  if (fit < 1) root.scale.setScalar(fit);

  // ---------- animation (sans état : fonction de time + e.id) ----------
  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    // sphère armillaire : rotation lente d'ensemble, anneau intérieur à contre-rotation
    // avec légère oscillation de l'écliptique (instrument astronomique vivant)
    if (parts.armillary) parts.armillary.rotation.y = time * 0.25 + idOff;
    if (parts.armillaryInner) {
      parts.armillaryInner.rotation.y = -time * 0.45;
      parts.armillaryInner.rotation.x = Math.sin(time * 0.18 + idOff) * 0.12;
    }
    // drapeaux au vent (même convention que le château)
    for (const f of parts.flags) {
      f.pivot.rotation.y = Math.sin(time * 2.3 + f.phase + idOff) * 0.32;
      f.pivot.rotation.z = Math.sin(time * 1.6 + f.phase * 1.3 + idOff) * 0.05;
      f.cloth.scale.x = 1 + Math.sin(time * 3.4 + f.phase * 1.7 + idOff) * 0.10;
      f.cloth.scale.y = 1 + Math.sin(time * 2.9 + f.phase + idOff) * 0.04;
    }
    // bannières nobori : balancement léger
    for (const b of parts.banners) {
      b.pivot.rotation.x = Math.sin(time * 1.8 + b.phase + idOff) * 0.05;
      b.pivot.rotation.z = Math.sin(time * 1.2 + b.phase * 1.4 + idOff) * 0.035;
    }
    // houppiers de cerisiers : frémissement discret
    for (const c of parts.blossoms) {
      c.pivot.rotation.z = Math.sin(time * 1.1 + c.phase + idOff) * 0.025;
      c.pivot.rotation.x = Math.sin(time * 0.9 + c.phase * 1.3 + idOff) * 0.02;
    }
  }

  return { group: root, parts, rig: { animate } };
}
