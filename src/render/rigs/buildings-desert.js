// buildings-desert.js — Bâtiments de la faction « desert » (Les Tribus des Perles).
// Lot 3 de production : 13 builders + table DesertBuildingBuilders.
//
// Références art (planches <paquet-ref-V2>\art) :
//   P2.png : P25 mother_caravan (r2c2), P26 tent (r2c3), P27 oasis_garden (r3c1),
//            P28 goat_pen (r3c2), P29 campement (r3c3).
//   P3.png : P31 smelting_pit (r1c1), P32 souk (r1c2), P33 training_camp (r1c3),
//            P34 nomad_stable (r2c1), P35 fire_temple (r2c2), P36 sand_palace (r2c3),
//            P37 light_tower (r3c1), P38 dune_palisade (r3c2).
// Identité désert : sable/or #c98a2b, violet #7b3fa0, laiton #d8b04a, perle nacrée,
// tissus tissés rayés/drapés, terre cuite, eau rare. Stats : data/factions/desert.json.
//
// CONTRAT BUILDER (à câbler par l'intégrateur dans createBuildingMesh — ce fichier
// ne modifie ni meshFactory.js ni entities.js) :
//   buildXxx(ctx) → { group, parts, rig } avec ctx = { game, b, def, mat, pal, teamCol, w, d }.
//   w = min(b.wM, 10), d = min(b.hM, 10) (b.wM = footprint.w * 2, tuile = 2 m).
//   - group : THREE.Group racine, origine au CENTRE de l'empreinte au sol (y = 0 au
//     sol), +Z = façade principale (entrée). Chaque builder est paramétré par w et d
//     et dessine dans ~0,9 × w / d (débords de toits/enseignes légers assumés).
//   - parts : pivots animés exposés (flags, banners, smoke, wheels, bellows...).
//   - rig : { animate(rec, e, dt, time) } — transforms UNIQUEMENT sur les groups du
//     builder, jamais de mutation de l'entité de sim (e se lit : id, built, packed,
//     hp, maxHp). Animation sans état dédié : fonction de time + e.id + transforms
//     courants (lerp vers cible pour les transitions packed/dépacké).
//
// PRÉCISIONS INTÉGRATEUR (hooks génériques d'entities.js branche building) :
//   entities.js lit rec.group.userData (le group RACINE de meshFactory, pas celui-ci).
//   Les builders posent donc les hooks SUR built.group.userData ET les exposent dans
//   parts ; l'intégrateur doit les recopier au câblage, comme parts/rig :
//     g.userData.crystal = built.group.userData.crystal  (mother_caravan : Perle du Djinn)
//     g.userData.ember   = built.group.userData.ember    (tent, campement, smelting_pit,
//                                                          fire_temple, light_tower)
//     g.userData.coin    = built.group.userData.coin     (souk : enseigne pièce d'or)
//   Règle tenue ici : rig.animate ne touche JAMAIS l'échelle/rotation de ces objets
//   (entities.js les anime après le rig : ember = pulse d'échelle, crystal = rotation
//   + micro-fluctuation y, coin = rotation z).
//
// CONTRAT MUR (dune_palisade, tag 'wall') : userData.damageParts (meshes/groups taggés
//   userData.damageTier : 1 = sommet — cordage/pennons/embouts, 2 = médians, 3 = bords),
//   userData.wallBody = mesh du corps (mesh.userData.wallBody = true), userData.wallDebris
//   (meshes cachés visible=false taggés debrisTier). entities.js fait disparaître les
//   tiers aux seuils 75/50/25 % de hp, révèle les débris et affaisse le corps.
//   Le matériau du wallBody est un CLONE local (mat(...).clone()) : entities.js
//   assombrit wb.material.color avec les dégâts — le clone protège le cache partagé
//   ctx.mat (seule entorse au « matériaux via ctx.mat », documentée et sans effet de bord).
//
// The platform retains its proportions. Wheel and camel motion follow travel.
//
// Matériaux : UNIQUEMENT via ctx.mat (cache partagé), couleurs en hex number
//   (teamCol.getHex(), jamais l'objet Color — la clé de cache de mat() est string).
//   Pour dériver une teinte : new THREE.Color(hex).multiplyScalar(k).getHex().
//   Jamais de mutation d'un matériau partagé (lueurs animées par ÉCHELLE de mesh).
//   Import autorisé : uniquement le three vendorisé. Helpers LOCAUX (pattern
//   anchorBuildings.js / knight.js), castShadow + receiveShadow systématiques
//   (sauf fumées/flammes/luers : castShadow = false).
//
// Écarts assumés vs références art (détaillés dans le rapport de lot) :
//   - tent : le griffon de P26 est sur le panneau latéral ; il est posé sur le pignon
//     de façade (+Z) pour la lisibilité à distance de jeu.
//   - mother_caravan : P25 montre des chameaux porteurs ; le brief demande « plateforme
//     à roues OU train de chameaux » → les deux sont combinés (plateforme à 4 roues +
//     2 chameaux de bât attelés à l'avant) pour lire « mobile » à 42 m.
//   - Les personnages des cases (marchands P32, guetteur P37) ne sont pas modélisés :
//     bâtiments seuls, comme les ancres de anchorBuildings.js.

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
// Cylindre OUVERT (toile retombante, tambour) — DoubleSide côté matériau.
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
function dod(r, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), material);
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
// Tube droit entre deux points (cordages, nervures, entretoises) — construction only.
function tube(ax, ay, az, bx2, by2, bz2, r, material, parent, seg = 5) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx2, by2, bz2);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(len, 1e-4), seg), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  if (len > 1e-6) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Anneau (torus) — arches, croissants, cerclages. arc = Math.PI pour une arche.
function tor(r, tubeR, material, x, y, z, parent, arc = Math.PI * 2) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tubeR, 6, 24, arc), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Disque plein (emblèmes) — face +Z, matériau DoubleSide côté appelant.
function circ(r, seg, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg), material);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
// Triangle isocèle (base w, hauteur h) dans le plan XY face +Z — pignons de tente.
function tri(w, h, material, x, y, z, parent) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.lineTo(-w / 2, 0);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Teinte dérivée (hex number pour la clé de cache de ctx.mat).
function shade(hex, k) { return new THREE.Color(hex).multiplyScalar(k).getHex(); }

// ---------- matériaux communs de la faction (cache partagé ctx.mat) ----------
function desertMats(ctx) {
  const { mat, pal, teamCol } = ctx;
  const teamHex = teamCol.getHex();
  return {
    wood: mat(pal.wood), woodDark: mat(pal.woodDark), woodL: mat(shade(pal.wood, 1.18)),
    stone: mat(pal.stone), stoneD: mat(shade(pal.stone, 0.72)), stoneL: mat(shade(pal.stone, 1.12)),
    sand: mat(0xd9c49a, { roughness: 1 }), sandD: mat(0xbfa87e, { roughness: 1 }),
    violet: mat(pal.accent, { side: THREE.DoubleSide, roughness: 0.85 }),
    violetD: mat(shade(pal.accent, 0.75), { side: THREE.DoubleSide, roughness: 0.9 }),
    amber: mat(pal.cloth, { side: THREE.DoubleSide, roughness: 0.85 }),
    amberD: mat(shade(pal.cloth, 0.78), { side: THREE.DoubleSide, roughness: 0.9 }),
    team: mat(teamHex, { side: THREE.DoubleSide, roughness: 0.85 }),
    teamD: mat(shade(teamHex, 0.75), { side: THREE.DoubleSide, roughness: 0.9 }),
    gold: mat(pal.metal, { metalness: 0.75, roughness: 0.35 }),
    goldD: mat(shade(pal.metal, 0.68), { metalness: 0.7, roughness: 0.45 }),
    goldDS: mat(pal.metal, { metalness: 0.75, roughness: 0.35, side: THREE.DoubleSide }),
    goldDDS: mat(shade(pal.metal, 0.68), { metalness: 0.7, roughness: 0.45, side: THREE.DoubleSide }),
    pearl: mat(0xf2ecdc, { roughness: 0.25, metalness: 0.15 }),
    pearlGlow: mat(0xe9dcff, { emissive: 0x7b3fa0, emissiveIntensity: 0.9, roughness: 0.2 }),
    rope: mat(0xb59a68, { roughness: 1 }),
    straw: mat(0xc9a84a, { roughness: 1, flat: true }),
    strawD: mat(0xa8883a, { roughness: 1, flat: true }),
    leather: mat(0x7a4a2a, { roughness: 0.9 }),
    terra: mat(0xa9714a, { roughness: 0.95 }),
    recess: mat(0x17120d, { roughness: 1 }),
    water: mat(0x3f7f9f, { transparent: true, opacity: 0.72, roughness: 0.25 }),
    leaf: mat(0x4f7f3a, { roughness: 1, flat: true }),
    leafD: mat(0x3c6230, { roughness: 1, flat: true }),
    trunk: mat(0x8a6a45, { roughness: 1 }),
    ember: mat(0xff7a2a, { emissive: 0xff5a1a, emissiveIntensity: 2.2 }),
    flame: mat(0xffc04a, { emissive: 0xff8a1a, emissiveIntensity: 2.6 }),
    flameD: mat(0xff6a1a, { emissive: 0xff4a0a, emissiveIntensity: 2.2 }),
    smoke: mat(0x9a9a9a, { transparent: true, opacity: 0.3, roughness: 1 }),
    white: mat(0xe8e0d0, { roughness: 0.9 }),
    black: mat(0x3a3430, { roughness: 0.95 }),
    brown: mat(0x8a6a4a, { roughness: 0.95 }),
    coat: mat(0xa8885a, { roughness: 0.95 }),
    iron: mat(0x4a4d52, { metalness: 0.7, roughness: 0.5 }),
    mosaic: mat(0x5a3f8a, { side: THREE.DoubleSide, roughness: 0.6 }),
    mosaicB: mat(0x3f5f9a, { side: THREE.DoubleSide, roughness: 0.6 }),
    rock: mat(0x8a8578, { roughness: 1, flat: true }),
  };
}

// ---------- helpers architecturaux désert ----------
// Gland (frange) : petite sphère + cône pointé bas.
function tassel(parent, x, y, z, M, s = 1, matBody) {
  sp(0.028 * s, matBody || M.gold, x, y, z, parent, 6);
  const c = cn(0.022 * s, 0.07 * s, 5, matBody || M.goldD, x, y - 0.05 * s, z, parent);
  c.rotation.x = Math.PI;
  return c;
}
// Guirlande de perles en swag entre deux points (creux parabolique). Construite dans
// un group pivot (origine au point milieu haut) pour oscillation. Retourne le pivot.
function pearlSwag(parent, x0, y0, z0, x1, y1, z1, drop, n, M, r = 0.035) {
  const mx = (x0 + x1) / 2, my = Math.max(y0, y1), mz = (z0 + z1) / 2;
  const pivot = grp(mx, my, mz, parent);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const px = (x0 + (x1 - x0) * t) - mx;
    const pz = (z0 + (z1 - z0) * t) - mz;
    const py = (y0 + (y1 - y0) * t) - my - Math.sin(t * Math.PI) * drop;
    sp(r, M.pearl, px, py, pz, pivot, 6);
  }
  return pivot;
}
// Drapeau au vent : mât + pommeau + pivot en tête + toile (origine au mât, +X).
// M = { pole, cloth, trim }. Retourne { pivot, cloth, phase }.
function wavingFlag(parent, x, yBase, z, poleH, clothW, clothH, M, emblemFn, phase) {
  cy(0.03, 0.035, poleH, 5, M.pole, x, yBase + poleH / 2, z, parent);
  sp(0.045, M.trim, x, yBase + poleH + 0.03, z, parent, 6);
  const pivot = grp(x, yBase + poleH - clothH * 0.55, z, parent);
  const cloth = grp(0, 0, 0, pivot);
  bx(clothW, clothH, 0.02, M.cloth, clothW / 2, 0, 0, cloth);
  bx(0.05, clothH, 0.024, M.trim, 0.025, 0, 0, cloth);
  bx(clothW, 0.05, 0.024, M.trim, clothW / 2, -clothH / 2 + 0.025, 0, cloth);
  if (emblemFn) {
    const em = emblemFn();
    em.position.set(clothW * 0.58, 0.02, 0.018);
    cloth.add(em);
  }
  return { pivot, cloth, phase };
}
// Bannière suspendue à pointe héraldique (losange) : poteau + traverse + pivot.
// Retourne { pivot, phase }. faceAngle = rotation Y du montage (0 = face +Z).
function hangingBanner(parent, x, yBase, z, poleH, clothW, clothH, M, emblemFn, phase, faceAngle = 0) {
  cy(0.03, 0.035, poleH, 5, M.pole, x, yBase + poleH / 2, z, parent);
  const top = grp(x, yBase + poleH, z, parent);
  top.rotation.y = faceAngle;
  const arm = cy(0.022, 0.022, clothW + 0.18, 5, M.pole, 0, 0.02, 0, top);
  arm.rotation.z = Math.PI / 2;
  sp(0.035, M.trim, clothW / 2 + 0.1, 0.02, 0, top, 6);
  sp(0.035, M.trim, -clothW / 2 - 0.1, 0.02, 0, top, 6);
  const pivot = grp(0, 0, 0, top);
  bx(clothW, clothH, 0.02, M.cloth, 0, -clothH / 2 - 0.02, 0, pivot);
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, M.cloth, 0, -clothH - 0.02 + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  bx(clothW + 0.03, 0.045, 0.024, M.trim, 0, -clothH - 0.02 + clothW * 0.45, 0, pivot);
  if (emblemFn) {
    const e1 = emblemFn(); e1.position.set(0, -clothH * 0.45, 0.016); pivot.add(e1);
  }
  return { pivot, phase };
}
// Bannière murale : traverse sur consoles + toile suspendue à pointe, emblème 2 faces.
function wallBanner(parent, x, y, z, faceAngle, clothW, clothH, M, emblemFn, phase) {
  const mount = grp(x, y, z, parent);
  mount.rotation.y = faceAngle;
  const arm = cy(0.024, 0.024, clothW + 0.2, 5, M.pole, 0, 0, 0.12, mount);
  arm.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    tube(sx * (clothW / 2 + 0.08), -0.12, 0, sx * (clothW / 2 + 0.08), 0, 0.12, 0.018, M.pole, mount, 4);
    sp(0.032, M.trim, sx * (clothW / 2 + 0.1), 0, 0.12, mount, 6);
  }
  const pivot = grp(0, -0.02, 0.12, mount);
  bx(clothW, clothH, 0.02, M.cloth, 0, -clothH / 2, 0, pivot);
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, M.cloth, 0, -clothH + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  if (emblemFn) {
    const e1 = emblemFn(); e1.position.set(0, -clothH * 0.42, 0.016); pivot.add(e1);
    const e2 = emblemFn(); e2.position.set(0, -clothH * 0.42, -0.016); e2.rotation.y = Math.PI; pivot.add(e2);
  }
  return { pivot, phase };
}
// Coffre à ferrures dorées (~6 meshes). s = échelle.
function chest(parent, x, yBase, z, rotY, s, M) {
  const g = grp(x, yBase, z, parent);
  g.rotation.y = rotY;
  bx(0.5 * s, 0.3 * s, 0.34 * s, M.wood, 0, 0.15 * s, 0, g);
  bx(0.52 * s, 0.1 * s, 0.36 * s, M.woodDark, 0, 0.34 * s, 0, g);
  for (const sx of [-1, 1]) bx(0.05 * s, 0.32 * s, 0.36 * s, M.goldD, sx * 0.18 * s, 0.17 * s, 0, g);
  bx(0.07 * s, 0.08 * s, 0.03 * s, M.gold, 0, 0.24 * s, 0.18 * s, g);
  return g;
}
// Jarre en terre cuite (~4 meshes). s = échelle.
function jar(parent, x, yBase, z, s, M) {
  const g = grp(x, yBase, z, parent);
  cy(0.13 * s, 0.19 * s, 0.32 * s, 8, M.terra, 0, 0.16 * s, 0, g);
  cy(0.07 * s, 0.11 * s, 0.1 * s, 8, M.terra, 0, 0.36 * s, 0, g);
  for (const sx of [-1, 1]) {
    const h = tor(0.05 * s, 0.014 * s, M.terra, sx * 0.13 * s, 0.3 * s, 0, g, Math.PI);
    h.rotation.z = sx * Math.PI / 2;
  }
  return g;
}
// Palmier-dattier : tronc annelé + couronne de palmes en éventail + grappes de dattes.
// Retourne { group, canopy, phase } — canopy est le pivot de frémissement.
function datePalm(parent, x, yBase, z, s, M, phase = 0) {
  const g = grp(x, yBase, z, parent);
  const trunkH = 1.45 * s;
  const tr = cy(0.075 * s, 0.11 * s, trunkH, 6, M.trunk, 0, trunkH / 2, 0, g);
  tr.rotation.z = 0.05;
  for (let i = 1; i <= 3; i++) {
    const ring = tor((0.105 - i * 0.008) * s, 0.012 * s, M.woodDark, 0.02 * s * i, trunkH * (i / 4), 0, g);
    ring.rotation.x = Math.PI / 2;
  }
  const canopy = grp(0.07 * s, trunkH, 0, g);
  cn(0.1 * s, 0.14 * s, 6, M.leafD, 0, 0.02 * s, 0, canopy);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const pivot = grp(0, 0.06 * s, 0, canopy);
    pivot.rotation.y = a;
    const palm = bx(0.62 * s, 0.03 * s, 0.13 * s, i % 2 ? M.leaf : M.leafD, 0.3 * s, 0, 0, pivot);
    palm.rotation.z = -0.38;
  }
  for (const sx of [-1, 1]) {
    sp(0.05 * s, M.amberD, sx * 0.08 * s, -0.06 * s, 0.06 * s, canopy, 6);
    sp(0.04 * s, M.amber, sx * 0.1 * s, -0.12 * s, 0.02 * s, canopy, 6);
  }
  return { group: g, canopy, phase };
}
// Cyprès élancé (2 cones + tronc).
function cypress(parent, x, yBase, z, s, M) {
  const g = grp(x, yBase, z, parent);
  cy(0.04 * s, 0.05 * s, 0.3 * s, 5, M.trunk, 0, 0.15 * s, 0, g);
  cn(0.16 * s, 0.9 * s, 6, M.leafD, 0, 0.75 * s, 0, g);
  cn(0.11 * s, 0.6 * s, 6, M.leaf, 0, 1.25 * s, 0, g);
  return g;
}
// Chèvre (silhouette simple) : corps, tête à cornes sur pivot, jambes, queue sur pivot.
// Retourne { group, head, tail }. couched = couchée (jambes repliées).
function goat(parent, x, yBase, z, rotY, M, coat, couched) {
  const g = grp(x, yBase, z, parent);
  g.rotation.y = rotY;
  const bodyY = couched ? 0.17 : 0.36;
  bx(0.2, 0.19, 0.4, coat, 0, bodyY, 0, g);
  const head = grp(0, bodyY + 0.13, 0.22, g);
  bx(0.11, 0.12, 0.15, coat, 0, 0, 0.05, head);
  bx(0.07, 0.06, 0.08, coat, 0, -0.03, 0.14, head);
  for (const sx of [-1, 1]) {
    const horn = cn(0.018, 0.1, 4, M.rope, sx * 0.035, 0.1, -0.01, head);
    horn.rotation.x = -0.5;
    bx(0.05, 0.03, 0.02, coat, sx * 0.07, 0.02, 0.02, head);
  }
  if (!couched) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bx(0.045, 0.3, 0.045, coat, sx * 0.065, 0.15, sz * 0.13, g);
    }
  }
  const tail = grp(0, bodyY + 0.08, -0.2, g);
  const t = cn(0.022, 0.1, 4, coat, 0, 0.03, -0.03, tail);
  t.rotation.x = 0.7;
  return { group: g, head, tail };
}
// Cheval de selle : corps, encolure, tête sur pivot, crinière, jambes, queue sur pivot,
// harnachement + caparaçon violet à glands dorés optionnel. Retourne { group, head, tail }.
function horse(parent, x, yBase, z, rotY, M, coat, caparison) {
  const g = grp(x, yBase, z, parent);
  g.rotation.y = rotY;
  bx(0.4, 0.48, 1.0, coat, 0, 0.85, 0, g);
  const neck = bx(0.19, 0.44, 0.25, coat, 0, 1.12, 0.46, g);
  neck.rotation.x = -0.5;
  const head = grp(0, 1.3, 0.66, g);
  bx(0.15, 0.17, 0.32, coat, 0, 0, 0.08, head);
  bx(0.09, 0.09, 0.12, coat, 0, -0.04, 0.25, head);
  for (const sx of [-1, 1]) cn(0.025, 0.09, 4, coat, sx * 0.045, 0.12, 0, head);
  const mane = bx(0.05, 0.3, 0.1, M.black, 0, 1.24, 0.4, g);
  mane.rotation.x = -0.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bx(0.09, 0.6, 0.09, coat, sx * 0.14, 0.3, sz * 0.36, g);
  }
  const tail = grp(0, 0.95, -0.52, g);
  const t = bx(0.06, 0.34, 0.06, M.black, 0, -0.14, -0.03, tail);
  t.rotation.x = 0.35;
  bx(0.42, 0.06, 0.2, M.leather, 0, 1.06, 0.30, g);
  bx(0.1, 0.05, 0.05, M.gold, 0.21, 1.06, 0.30, g);
  bx(0.28, 0.09, 0.3, M.leather, 0, 1.12, -0.05, g);
  if (caparison) {
    bx(0.44, 0.34, 0.86, M.violet, 0, 0.72, -0.05, g);
    bx(0.46, 0.05, 0.88, M.goldD, 0, 0.56, -0.05, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      tassel(g, sx * 0.2, 0.52, sz * 0.38 - 0.05, M, 0.9, M.gold);
    }
  }
  return { group: g, head, tail };
}
// Chameau de bât : corps, bosse, encolure, tête sur pivot, jambes, queue sur pivot,
// caparaçon violet à glands + bât (coffres latéraux). Retourne { group, head, tail }.
function camel(parent, x, yBase, z, rotY, M) {
  const legs=[];
  const g = grp(x, yBase, z, parent);
  g.rotation.y = rotY;
  bx(0.48, 0.52, 1.1, M.coat, 0, 1.0, 0, g);
  const hump = sp(0.28, M.coat, 0, 1.3, -0.15, g);
  hump.scale.y = 0.8;
  const neck = bx(0.17, 0.58, 0.21, M.coat, 0, 1.28, 0.52, g);
  neck.rotation.x = -0.45;
  const head = grp(0, 1.6, 0.74, g);
  bx(0.15, 0.15, 0.34, M.coat, 0, 0, 0.1, head);
  bx(0.09, 0.08, 0.13, M.coat, 0, -0.03, 0.29, head);
  for (const sx of [-1, 1]) cn(0.022, 0.07, 4, M.coat, sx * 0.05, 0.1, 0, head);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const hip=grp(sx*.17,.75,sz*.4,g);
    bx(.085,.75,.085,M.coat,0,-.375,0,hip);
    bx(.095,.06,.14,M.leather,0,-.72,.025,hip);
    legs.push({hip,sx,sz});
  }
  const tail = grp(0, 1.02, -0.57, g);
  tube(0, 0, 0, 0, -0.3, -0.05, 0.02, M.coat, tail, 4);
  bx(0.5, 0.06, 0.22, M.leather, 0, 1.22, 0.3, g);
  bx(0.52, 0.38, 0.92, M.violet, 0, 0.82, -0.05, g);
  bx(0.54, 0.05, 0.94, M.goldD, 0, 0.64, -0.05, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tassel(g, sx * 0.24, 0.6, sz * 0.4 - 0.05, M, 0.9, M.gold);
  }
  for (const sx of [-1, 1]) {
    bx(0.16, 0.28, 0.46, M.wood, sx * 0.33, 1.18, -0.1, g);
    bx(0.17, 0.05, 0.47, M.goldD, sx * 0.33, 1.3, -0.1, g);
  }
  return { group: g, head, tail, legs };
}
// Mannequin d'entraînement en paille sur poteau (bras en croix).
function dummy(parent, x, z, rotY, M) {
  const g = grp(x, 0, z, parent);
  g.rotation.y = rotY;
  cy(0.16, 0.2, 0.08, 6, M.woodDark, 0, 0.04, 0, g);
  cy(0.04, 0.05, 0.9, 5, M.wood, 0, 0.49, 0, g);
  cy(0.12, 0.15, 0.42, 6, M.straw, 0, 0.88, 0, g);
  bx(0.66, 0.07, 0.07, M.straw, 0, 1.0, 0, g);
  sp(0.1, M.straw, 0, 1.16, 0, g, 7);
  const belt = tor(0.13, 0.02, M.rope, 0, 0.8, 0, g);
  belt.rotation.x = Math.PI / 2;
  return g;
}
// Groupe de flammes (cones emissive + braise) pour ud.ember — construit à échelle 1
// (entities.js applique ud.ember.scale.setScalar). Retourne { group, cones }.
function flameGroup(parent, x, y, z, s, M) {
  const g = grp(x, y, z, parent);
  const cones = [];
  const c1 = cn(0.15 * s, 0.46 * s, 6, M.flame, 0, 0.23 * s, 0, g);
  const c2 = cn(0.1 * s, 0.34 * s, 6, M.flameD, 0.05 * s, 0.17 * s, 0.03 * s, g);
  const c3 = cn(0.065 * s, 0.24 * s, 6, M.flame, -0.04 * s, 0.12 * s, -0.02 * s, g);
  for (const c of [c1, c2, c3]) { c.castShadow = false; cones.push(c); }
  const braise = sp(0.17 * s, M.ember, 0, 0.02 * s, 0, g, 8);
  braise.scale.y = 0.4;
  braise.castShadow = false;
  return { group: g, cones };
}
// Bouffées de fumée (meshes semi-transparents, échelle initiale minimale pour ne pas
// fausser la Box3 au build). Retourne { puffs, ox, oy, oz }.
function smokePuffs(parent, x, y, z, n, M) {
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const p = sp(1, M.smoke, x, y, z, parent, 6);
    p.castShadow = false;
    p.scale.setScalar(0.05);
    puffs.push(p);
  }
  return { puffs, ox: x, oy: y, oz: z };
}
// Animation de fumée partagée (bouffées montantes en boucle, échelle seule).
function animateSmoke(sm, time, idOff, rise = 1.1, spread = 0.15) {
  for (let i = 0; i < sm.puffs.length; i++) {
    const t = (time * 0.22 + i / sm.puffs.length + idOff * 0.11) % 1;
    const p = sm.puffs[i];
    p.position.set(
      sm.ox + Math.sin(t * 5.0 + i * 2.1) * 0.06 + t * spread,
      sm.oy + t * rise,
      sm.oz + Math.cos(t * 4.0 + i * 1.7) * 0.05,
    );
    p.scale.setScalar(0.03 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.13);
  }
}
// Animation de flammes partagée : ondulation des cones ENFANTS (jamais le group
// ud.ember, dont l'échelle est pilotée par entities.js).
function animateFlames(cones, time, idOff) {
  for (let i = 0; i < cones.length; i++) {
    const c = cones[i];
    c.scale.y = 1 + Math.sin(time * 7 + i * 2.1 + idOff) * 0.16;
    c.rotation.y = time * 1.6 + i * 1.3;
  }
}
// Patch de sol sableux + touffes d'herbe + rochers (positions déterministes).
function groundPatch(parent, w, d, M, opts = {}) {
  const g = grp(0, 0, 0, parent);
  bx(w, 0.05, d, M.sandD, 0, 0.025, 0, g);
  bx(w * 0.92, 0.04, d * 0.92, M.sand, 0, 0.055, 0, g);
  const spots = opts.grass || [[-0.38, 0.36], [0.42, -0.3], [0.3, 0.4], [-0.3, -0.42]];
  for (const [fx, fz] of spots) {
    const t = cn(0.07, 0.16, 5, M.leafD, fx * w, 0.13, fz * d, g);
    t.scale.y = 0.8;
  }
  const rocks = opts.rocks || [[0.45, 0.42, 0.1], [-0.44, -0.38, 0.08]];
  for (const [fx, fz, r] of rocks) {
    const rk = dod(r, M.rock, fx * w, r * 0.5, fz * d, g);
    rk.scale.y = 0.6;
  }
  return g;
}
// Animation de drapeaux au vent partagée (pattern anchorBuildings.js).
function animateFlags(flags, time, idOff) {
  for (const f of flags) {
    f.pivot.rotation.y = Math.sin(time * 2.3 + f.phase + idOff) * 0.32;
    f.pivot.rotation.z = Math.sin(time * 1.6 + f.phase * 1.3 + idOff) * 0.05;
    f.cloth.scale.x = 1 + Math.sin(time * 3.4 + f.phase * 1.7 + idOff) * 0.10;
    f.cloth.scale.y = 1 + Math.sin(time * 2.9 + f.phase + idOff) * 0.04;
  }
}
// Animation de bannières suspendues partagée (léger balancement).
function animateBanners(banners, time, idOff) {
  for (const b of banners) {
    b.pivot.rotation.x = Math.sin(time * 1.8 + b.phase + idOff) * 0.05;
    b.pivot.rotation.z = Math.sin(time * 1.2 + b.phase * 1.4 + idOff) * 0.035;
  }
}

// ---------- emblèmes héraldiques (face +Z, matériaux DoubleSide) ----------
// Emblème « perle » (Perles du Désert) : losange violet à liseré doré + perle centrale
// + 4 perles aux pointes.
function pearlEmblem(M, s = 1) {
  const g = new THREE.Group();
  const d = bx(0.17 * s, 0.17 * s, 0.02, M.violet, 0, 0, 0, g);
  d.rotation.z = Math.PI / 4;
  const d2 = bx(0.12 * s, 0.12 * s, 0.024, M.goldDS, 0, 0, 0.004, g);
  d2.rotation.z = Math.PI / 4;
  sp(0.05 * s, M.pearl, 0, 0, 0.03, g, 8);
  for (const [px, py] of [[0.11, 0], [-0.11, 0], [0, 0.11], [0, -0.11]]) {
    sp(0.022 * s, M.pearl, px * s, py * s, 0.02, g, 6);
  }
  return g;
}
// Emblème « soleil » : disque doré + centre violet + 8 rayons.
function sunEmblem(M, s = 1) {
  const g = new THREE.Group();
  circ(0.13 * s, 16, M.goldDS, 0, 0, 0.012, g);
  circ(0.07 * s, 12, M.violet, 0, 0, 0.016, g);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ray = bx(0.03 * s, 0.09 * s, 0.012, M.goldDS,
      Math.cos(a) * 0.2 * s, Math.sin(a) * 0.2 * s, 0.012, g);
    ray.rotation.z = a - Math.PI / 2;
  }
  return g;
}
// Emblème « griffon » stylisé doré (~9 meshes) : corps, cou/tête à bec, 2 ailes
// relevées, pattes, queue touffue. Lisible en grand (bannières héros).
function griffinEmblem(M, s = 1) {
  const g = new THREE.Group();
  bx(0.1 * s, 0.07 * s, 0.02, M.goldDS, 0, 0, 0, g);
  bx(0.05 * s, 0.1 * s, 0.02, M.goldDS, 0.06 * s, 0.06 * s, 0, g);
  bx(0.06 * s, 0.05 * s, 0.02, M.goldDS, 0.09 * s, 0.12 * s, 0, g);
  const beak = cn(0.02 * s, 0.05 * s, 4, M.goldDS, 0.13 * s, 0.11 * s, 0, g);
  beak.rotation.z = -Math.PI / 2;
  const wing = bx(0.14 * s, 0.09 * s, 0.02, M.goldDDS, -0.02 * s, 0.08 * s, 0, g);
  wing.rotation.z = 0.5;
  const wing2 = bx(0.11 * s, 0.07 * s, 0.02, M.goldDDS, -0.05 * s, 0.06 * s, -0.006, g);
  wing2.rotation.z = 0.7;
  bx(0.03 * s, 0.06 * s, 0.02, M.goldDS, 0.05 * s, -0.05 * s, 0, g);
  bx(0.03 * s, 0.06 * s, 0.02, M.goldDS, -0.03 * s, -0.05 * s, 0, g);
  const tail = cn(0.025 * s, 0.08 * s, 4, M.goldDDS, -0.08 * s, 0.02 * s, 0, g);
  tail.rotation.z = Math.PI / 2 + 0.4;
  return g;
}

// =====================================================================
// MOTHER_CARAVAN — La Caravane-Mère (ANCRE MOBILE héros, P25) — hp 1700,
// isAnchor && mobile, dropoff toutes ressources, trains nomad, popCap 10.
// Emprise 8 × 10 m (w=8, d=10). Perle du Djinn sommitale (ud.crystal),
// canopy violet nervuré à côtes dorées, valance ambre festonnée à perles,
// plateforme à 4 roues à claustra doré + 2 chameaux de bât attelés à l'avant,
// mâts à cordages et étendards teamCol, lanternes laiton, coffres, tapis.
// Fold flags while moving.
// =====================================================================
export function buildMotherCaravan(ctx) {
  const { w = 8, d = 10 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], lanterns: [], camels: [], wheels: [] };

  // ---------- chameaux de bât attelés à l'avant (+Z) ----------
  const camelZ = d * 0.36;
  for (const sx of [-1, 1]) {
    const c = camel(root, sx * w * 0.1, 0, camelZ, sx * 0.06, M);
    parts.camels.push({ head: c.head, tail: c.tail, legs:c.legs, phase: sx > 0 ? 1.7 : 0.4 });
  }
  for (const sx of [-1, 1]) {
    tube(sx * w * 0.07, 0.75, d * 0.19, sx * w * 0.1, 0.95, camelZ - 0.45, 0.03, M.rope, root, 4);
  }
  bx(w * 0.22, 0.06, 0.06, M.woodDark, 0, 0.8, d * 0.27, root);

  // ---------- plateforme à roues (centrée z = -d*0.09) ----------
  const PZ = -d * 0.09;
  const PW = w * 0.68, PD = d * 0.58;
  const deckY = 0.97;
  for (const sx of [-1, 1]) bx(0.16, 0.2, PD + 0.2, M.woodDark, sx * PW * 0.38, 0.62, PZ, root);
  bx(PW * 0.92, 0.18, PD * 0.96, M.woodDark, 0, 0.78, PZ, root);
  bx(PW, 0.1, PD, M.woodL, 0, 0.92, PZ, root);
  // 4 grandes roues (pivot = roulement autour de X)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wp = grp(sx * PW * 0.47, 0.55, PZ + sz * PD * 0.34, root);
    const tyre = cy(0.55, 0.55, 0.14, 12, M.woodDark, 0, 0, 0, wp);
    tyre.rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const ray = bx(0.06, 1.04, 0.07, M.wood, 0, 0, 0, wp);
      ray.rotation.x = (i / 6) * Math.PI;
    }
    const hub = cy(0.1, 0.1, 0.2, 8, M.goldD, 0, 0, 0, wp);
    hub.rotation.z = Math.PI / 2;
    const rim = tor(0.5, 0.03, M.goldD, 0, 0, 0, wp);
    rim.rotation.y = Math.PI / 2;
    parts.wheels.push(wp);
  }
  // claustra doré : 2 côtés longs + arrière + 2 segments avant (passage central)
  const railY = deckY + 0.42;
  const railSide = (x, z, len, along) => {
    if (along === 'z') {
      bx(0.06, 0.06, len, M.goldD, x, railY, z, root);
      bx(0.06, 0.06, len, M.goldD, x, deckY + 0.12, z, root);
      for (let i = 0; i < 4; i++) {
        bx(0.05, 0.34, 0.05, M.goldD, x, deckY + 0.27, z - len / 2 + (i + 0.5) * (len / 4), root);
      }
    } else {
      bx(len, 0.06, 0.06, M.goldD, x, railY, z, root);
      bx(len, 0.06, 0.06, M.goldD, x, deckY + 0.12, z, root);
      for (let i = 0; i < 4; i++) {
        bx(0.05, 0.34, 0.05, M.goldD, x - len / 2 + (i + 0.5) * (len / 4), deckY + 0.27, z, root);
      }
    }
  };
  railSide(-PW / 2 + 0.05, PZ, PD - 0.1, 'z');
  railSide(PW / 2 - 0.05, PZ, PD - 0.1, 'z');
  railSide(0, PZ - PD / 2 + 0.05, PW - 0.1, 'x');
  railSide(-PW * 0.32, PZ + PD / 2 - 0.05, PW * 0.3, 'x');
  railSide(PW * 0.32, PZ + PD / 2 - 0.05, PW * 0.3, 'x');
  bx(1.2, 0.12, 0.3, M.wood, 0, 0.72, PZ - PD / 2 - 0.18, root);
  bx(1.2, 0.12, 0.3, M.wood, 0, 0.42, PZ - PD / 2 - 0.38, root);

  // ---------- tente-monde sur la plateforme ----------
  const T = grp(0, deckY, PZ, root);
  cy(2.0, 2.1, 0.6, 10, M.violetD, 0, 0.3, 0, T);
  cyOpen(2.12, 2.12, 0.08, 10, M.goldD, 0, 0.56, 0, T);
  cyOpen(2.1, 2.35, 1.0, 10, M.violet, 0, 1.1, 0, T);
  const dome = sp(2.5, M.violetD, 0, 1.6, 0, T, 32);
  dome.scale.y = 0.55;
  // Embroidered gores follow the actual ellipsoid instead of disappearing inside it.
  for(let i=0;i<16;i++){
    const arc=Math.PI/8;
    const gore=new THREE.Mesh(new THREE.SphereGeometry(2.535,6,12,i*arc+.014,arc-.028,.13,1.39),i%4===0?M.team:M.violet);
    gore.scale.y=.55;gore.position.y=1.6;gore.receiveShadow=true;T.add(gore);
    const seam=tor(2.55,.021,M.gold,0,1.6,0,T,Math.PI/2);
    seam.rotation.y=i*arc;seam.scale.y=.55;
    const theta=i*arc+arc*.5;
    sp(.076,M.pearl,2.36*Math.cos(theta),2.15,2.36*Math.sin(theta),T,7);
  }
  for(const [r,y] of [[.62,2.96],[.82,2.91],[2.52,1.82]])tor(r,.044,M.gold,0,y,0,T).rotation.x=Math.PI/2;
  const domeRing = tor(2.47, 0.05, M.goldD, 0, 1.63, 0, T);
  domeRing.rotation.x = Math.PI / 2;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const fx = Math.cos(a) * 2.45, fz = Math.sin(a) * 2.45;
    const f = cn(0.2, 0.3, 4, M.amber, fx, 1.4, fz, T);
    f.rotation.x = Math.PI;
    f.rotation.y = -a;
    tassel(T, fx, 1.22, fz, M, 1.1, M.gold);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.11;
    sp(0.045, M.pearl, Math.cos(a) * 2.51, 1.55, Math.sin(a) * 2.51, T, 6);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fin = cn(0.05, 0.25, 5, M.gold, Math.cos(a) * 2.5, 1.75, Math.sin(a) * 2.5, T);
    fin.rotation.z = -Math.cos(a) * 0.5;
    fin.rotation.x = Math.sin(a) * 0.5;
  }
  // Perle du Djinn sommitale (ud.crystal — anim générique entities.js)
  cy(0.07, 0.12, 0.95, 6, M.goldD, 0, 3.45, 0, T);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    cn(0.035, 0.16, 4, M.gold, Math.cos(a) * 0.2, 3.98, Math.sin(a) * 0.2, T);
  }
  const pearl = sp(0.45, M.pearlGlow, 0, 4.4, 0, T, 12);
  for(let i=0;i<3;i++){
    const halo=tor(.58,.025,M.gold,0,4.4,0,T);
    halo.rotation.y=i*Math.PI/3;
  }
  parts.crystal = pearl;
  root.userData.crystal = pearl;
  // entrée face +Z : retrait, rideaux ambre drapés, swag, coussins
  bx(0.9, 1.3, 0.08, M.recess, 0, 0.65, 2.12, T);
  for (const sx of [-1, 1]) {
    const cur = bx(0.45, 1.35, 0.05, M.amber, sx * 0.55, 0.7, 2.2, T);
    cur.rotation.y = sx * 0.45;
  }
  tube(-0.7, 1.45, 2.15, 0, 1.28, 2.24, 0.035, M.amber, T, 4);
  tube(0, 1.28, 2.24, 0.7, 1.45, 2.15, 0.035, M.amber, T, 4);
  for (const sx of [-1, 0, 1]) tassel(T, sx * 0.35, 1.22, 2.22, M, 1, M.gold);
  for (const sx of [-1, 1]) {
    const cu = sp(0.18, M.violet, sx * 0.25, 0.15, 1.8, T, 8);
    cu.scale.y = 0.5;
  }
  // lanternes laiton suspendues sous le bord du dôme (4 points cardinaux)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const lx = Math.cos(a) * 2.05, lz = Math.sin(a) * 2.05;
    const pivot = grp(lx, 1.6, lz, T);
    tube(0, 0, 0, 0, -0.3, 0, 0.012, M.rope, pivot, 4);
    cn(0.07, 0.06, 6, M.goldD, 0, -0.33, 0, pivot);
    const body = sp(0.09, M.gold, 0, -0.42, 0, pivot, 8);
    body.scale.y = 1.25;
    const glow = sp(0.05, M.flame, 0, -0.42, 0, pivot, 6);
    glow.castShadow = false;
    parts.lanterns.push({ pivot, phase: i * 1.6 });
  }
  // mâts aux 4 coins de la plateforme + cordages + étendards teamCol
  const mastH = 3.1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const mx = sx * PW * 0.44, mz = PZ + sz * PD * 0.44;
    cy(0.05, 0.06, mastH, 6, M.woodDark, mx, deckY + mastH / 2, mz, root);
    sp(0.06, M.gold, mx, deckY + mastH + 0.04, mz, root, 6);
    const ang = Math.atan2(mz - PZ, mx);
    tube(mx, deckY + mastH, mz, Math.cos(ang) * 2.4, deckY + 1.63, PZ + Math.sin(ang) * 2.4, 0.015, M.rope, root, 4);
    tube(mx, deckY + mastH * 0.7, mz, mx * 1.06, deckY + 0.05, mz + sz * 0.25, 0.015, M.rope, root, 4);
    const pivot = grp(mx, deckY + mastH - 0.18, mz, root);
    const cloth = grp(0, 0, 0, pivot);
    bx(0.5, 0.32, 0.02, M.team, 0.25, 0, 0, cloth);
    bx(0.5, 0.05, 0.024, M.gold, 0.25, -0.135, 0, cloth);
    const em = pearlEmblem(M, 1.1);
    em.position.set(0.27, 0.02, 0.018);
    cloth.add(em);
    parts.flags.push({ pivot, cloth, phase: parts.flags.length * 1.7 });
  }
  // tapis teamCol/violet devant l'entrée + tapis suspendu à la balustrade
  bx(1.2, 0.015, 0.9, M.violetD, 0, deckY + 0.01, PZ + PD / 2 - 0.55, root);
  bx(1.1, 0.02, 0.8, M.team, 0, deckY + 0.025, PZ + PD / 2 - 0.55, root);
  for (const sx of [-1, 1]) tassel(root, sx * 0.45, deckY + 0.02, PZ + PD / 2 - 0.12, M, 0.9, M.gold);
  bx(0.02, 0.5, 0.9, M.team, -PW / 2 + 0.02, deckY + 0.55, PZ, root);
  for (let i = 0; i < 3; i++) bx(0.025, 0.08, 0.08, M.violet, -PW / 2 + 0.03, deckY + 0.4 + i * 0.15, PZ - 0.25 + i * 0.25, root);
  // coffres et ballotins sur le plancher
  chest(root, -PW * 0.32, deckY, PZ + PD * 0.3, 0.3, 1.1, M);
  chest(root, PW * 0.34, deckY, PZ + PD * 0.22, -0.2, 1.0, M);
  chest(root, PW * 0.3, deckY, PZ - PD * 0.3, 0.5, 1.1, M);
  for (const [bxX, bxZ] of [[-PW * 0.36, PZ - PD * 0.18], [PW * 0.38, PZ - PD * 0.05]]) {
    const b = sp(0.2, M.amberD, bxX, deckY + 0.16, bxZ, root, 7);
    b.scale.y = 0.8;
  }

  // ---------- animation (sans état dédié : time + e.id + transforms courants) ----------
  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const packed = (rec?.fold??Number(!!e?.packed))>.35;
    const k = Math.min(1, dt * 5);
    for (const f of parts.flags) {
      const targetRx = packed ? 1.25 : 0;
      f.pivot.rotation.x += (targetRx - f.pivot.rotation.x) * k;
      f.pivot.rotation.y = packed ? f.pivot.rotation.y * (1 - k)
        : Math.sin(time * 2.3 + f.phase + idOff) * 0.32;
      f.pivot.rotation.z = packed ? f.pivot.rotation.z * (1 - k)
        : Math.sin(time * 1.6 + f.phase * 1.3 + idOff) * 0.05;
      const targetSx = packed ? 0.6 : 1 + Math.sin(time * 3.4 + f.phase * 1.7 + idOff) * 0.10;
      const targetSy = packed ? 0.3 : 1 + Math.sin(time * 2.9 + f.phase + idOff) * 0.04;
      f.cloth.scale.x += (targetSx - f.cloth.scale.x) * k;
      f.cloth.scale.y += (targetSy - f.cloth.scale.y) * k;
    }
    const travel=rec?.odometer||0, pace=rec?.rolling||0;
    for (const wp of parts.wheels) wp.rotation.x=travel/.55;
    for (const l of parts.lanterns) {
      l.pivot.rotation.x = Math.sin(time * 1.5 + l.phase + idOff) * 0.07;
      l.pivot.rotation.z = Math.sin(time * 1.1 + l.phase * 1.4 + idOff) * 0.05;
    }
    for (const c of parts.camels) {
      const step=travel*4.4+c.phase;
      for(const {hip,sx,sz} of c.legs){
        const cycle=step+(sx<0?Math.PI:0)+sz*.28;
        hip.rotation.x=.39*pace*Math.sin(cycle);
        hip.scale.y=1-.12*pace*Math.max(0,-Math.cos(cycle));
      }
      c.head.rotation.x = Math.sin(time * 1.1 + c.phase + idOff)*.08+.085*pace*Math.sin(step*2);
      c.tail.rotation.z = Math.sin(time * 1.7 + c.phase + idOff) * 0.25;
    }
    // la perle (ud.crystal) est animée par entities.js — ne pas la toucher ici.
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// TENT — Tente bédouine (P26) — tags house, popCap 8. Emprise 4 × 4 m.
// A-frame violet à bandes ambre, perches croisées, griffon doré au pignon,
// guirlande de perles en swag, entrée ouverte à rabats, lampe à huile
// (ud.ember), tapis teamCol, jarre, cordages et piquets.
// =====================================================================
export function buildTent(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = {};

  groundPatch(root, w * 0.9, d * 0.9, M);

  const TW = w * 0.6, TD = d * 0.55, TH = 1.85;
  const TZ = -d * 0.04;
  const slopeLen = Math.hypot(TW / 2, TH);
  const angle = Math.atan2(TH, TW / 2);
  const cloth = grp(0, 0, TZ, root);
  parts.cloth = cloth;
  const panL = bx(slopeLen, 0.05, TD, M.violet, -TW / 4, TH / 2, 0, cloth);
  panL.rotation.z = angle;
  const panR = bx(slopeLen, 0.05, TD, M.violet, TW / 4, TH / 2, 0, cloth);
  panR.rotation.z = -angle;
  for (const s of [-1, 1]) {
    for (const f of [0.4, 0.75]) {
      const bandX = s * (TW / 2) * (1 - f);
      const band = bx(0.16, 0.055, TD + 0.04, M.amber, bandX, TH * f, 0, cloth);
      band.rotation.z = -s * angle;
    }
    bx(0.1, 0.07, TD + 0.04, M.goldD, s * TW / 2, 0.03, 0, cloth);
    for (let i = 0; i < 4; i++) {
      tassel(cloth, s * TW / 2, -0.02, -TD / 2 + (i + 0.5) * (TD / 4), M, 0.9, M.gold);
    }
  }
  tube(0, TH, -TD / 2 - 0.05, 0, TH, TD / 2 + 0.05, 0.035, M.woodDark, cloth, 5);
  tube(-TW * 0.19, TH - 0.1, -TD / 2 - 0.1, TW * 0.19, TH + 0.35, TD / 2 + 0.1, 0.03, M.wood, root, 5);
  tube(TW * 0.19, TH - 0.1, -TD / 2 - 0.1, -TW * 0.19, TH + 0.35, TD / 2 + 0.1, 0.03, M.wood, root, 5);
  tri(TW, TH, M.violetD, 0, 0, TZ - TD / 2 + 0.01, root);
  tri(TW, TH, M.violetD, 0, 0, TZ + TD / 2 - 0.16, root);
  bx(0.7, 1.0, 0.06, M.recess, 0, 0.5, TZ + TD / 2 - 0.13, root);
  for (const sx of [-1, 1]) {
    const flap = bx(0.42, 1.05, 0.04, M.amber, sx * 0.42, 0.55, TZ + TD / 2 - 0.06, root);
    flap.rotation.y = sx * 0.5;
  }
  bx(0.9, 0.12, 0.05, M.amberD, 0, 1.08, TZ + TD / 2 - 0.1, root);
  const cushion = sp(0.16, M.violet, 0, 0.12, TZ + TD / 2 - 0.45, root, 8);
  cushion.scale.y = 0.5;
  cy(0.05, 0.06, 0.08, 6, M.terra, 0.24, 0.09, TZ + TD / 2 - 0.4, root);
  const lampFlame = sp(0.035, M.flame, 0.24, 0.16, TZ + TD / 2 - 0.4, root, 6);
  lampFlame.castShadow = false;
  parts.lampFlame = lampFlame;
  root.userData.ember = lampFlame;
  const grif = griffinEmblem(M, 1.5);
  grif.position.set(0, 1.32, TZ + TD / 2 - 0.13);
  root.add(grif);
  parts.pearlSwag = pearlSwag(root,
    -0.55, 1.28, TZ + TD / 2 - 0.08, 0.55, 1.28, TZ + TD / 2 - 0.08, 0.18, 7, M, 0.035);
  tassel(root, 0, 1.06, TZ + TD / 2 - 0.08, M, 1.1, M.gold);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tube(sx * TW * 0.19, TH + 0.3, TZ + sz * (TD / 2 + 0.1),
      sx * w * 0.39, 0.06, TZ + sz * d * 0.36, 0.012, M.rope, root, 4);
    const peg = cy(0.025, 0.035, 0.22, 4, M.woodDark, sx * w * 0.39, 0.11, TZ + sz * d * 0.36, root);
    peg.rotation.z = sx * 0.3;
  }
  bx(1.2, 0.015, 0.85, M.violetD, 0, 0.065, TZ + TD / 2 + 0.5, root);
  bx(1.1, 0.02, 0.75, M.team, 0, 0.08, TZ + TD / 2 + 0.5, root);
  bx(1.1, 0.022, 0.08, M.goldD, 0, 0.082, TZ + TD / 2 + 0.16, root);
  jar(root, -w * 0.34, 0.05, TZ + TD / 2 + 0.35, 0.9, M);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    parts.cloth.scale.x = 1 + Math.sin(time * 1.7 + idOff) * 0.006;
    parts.cloth.scale.y = 1 + Math.sin(time * 2.1 + idOff * 1.3) * 0.004;
    parts.pearlSwag.rotation.x = Math.sin(time * 1.4 + idOff) * 0.05;
    parts.pearlSwag.rotation.z = Math.sin(time * 1.1 + idOff * 1.7) * 0.04;
    // la flamme de lampe (ud.ember) est pulsée par entities.js — ne pas la toucher.
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// OASIS_GARDEN — Jardin irrigué (P27) — produces food 0,6, nearWater.
// Emprise 6 × 6 m. Bassin stone + eau, édicule fontaine à coupole avec
// cascade, canaux d'irrigation, 2 parcelles de légumes enclos de murets,
// 3 palmiers-dattiers, fleurs violettes, petit muret périphérique.
// =====================================================================
export function buildOasisGarden(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { palms: [], splashes: [] };

  groundPatch(root, w * 0.9, d * 0.9, M, {
    grass: [[-0.42, 0.4], [0.44, -0.36], [0.38, 0.42], [-0.36, -0.44], [0.05, 0.45]],
    rocks: [[0.46, 0.44, 0.11], [-0.45, -0.4, 0.09], [0.42, -0.45, 0.07]],
  });

  // ---------- bassin principal ----------
  const BX = -w * 0.15, BZ = d * 0.15;
  const BW = w * 0.34, BD = d * 0.26;
  bx(BW, 0.06, BD, M.stoneD, BX, 0.08, BZ, root);
  bx(BW + 0.16, 0.26, 0.12, M.stone, BX, 0.16, BZ - BD / 2, root);
  bx(BW + 0.16, 0.26, 0.12, M.stone, BX, 0.16, BZ + BD / 2, root);
  bx(0.12, 0.26, BD, M.stone, BX - BW / 2, 0.16, BZ, root);
  bx(0.12, 0.26, BD, M.stone, BX + BW / 2, 0.16, BZ, root);
  const waterSurf = bx(BW - 0.1, 0.05, BD - 0.1, M.water, BX, 0.2, BZ, root);
  waterSurf.castShadow = false;
  parts.waterSurf = waterSurf;

  // ---------- édicule fontaine à coupole (derrière le bassin) ----------
  const FX = BX, FZ = BZ - d * 0.22;
  bx(1.0, 0.7, 0.9, M.stone, FX, 0.4, FZ, root);
  bx(1.1, 0.1, 1.0, M.stoneL, FX, 0.78, FZ, root);
  bx(0.4, 0.5, 0.06, M.recess, FX, 0.35, FZ + 0.46, root);
  tor(0.24, 0.05, M.stoneD, FX, 0.6, FZ + 0.47, root, Math.PI);
  const domeF = sp(0.42, M.stoneL, FX, 0.95, FZ, root, 10);
  domeF.scale.y = 0.6;
  cn(0.05, 0.16, 6, M.gold, FX, 1.24, FZ, root);
  const fall = bx(0.1, 0.04, d * 0.14, M.water, FX, 0.3, FZ + 0.55, root);
  fall.rotation.x = 0.5;
  fall.castShadow = false;
  for (let i = 0; i < 3; i++) {
    const s = sp(0.035, M.water, FX + (i - 1) * 0.06, 0.24, BZ - BD / 2 + 0.05, root, 6);
    s.castShadow = false;
    parts.splashes.push(s);
  }

  // ---------- canaux d'irrigation ----------
  const cAy = 0.14;
  bx(w * 0.3, 0.18, 0.09, M.stone, BX + BW / 2 + w * 0.15, cAy, BZ - 0.14, root);
  bx(w * 0.3, 0.18, 0.09, M.stone, BX + BW / 2 + w * 0.15, cAy, BZ + 0.14, root);
  const cA = bx(w * 0.3, 0.04, 0.2, M.water, BX + BW / 2 + w * 0.15, cAy - 0.02, BZ, root);
  cA.castShadow = false;
  bx(0.09, 0.18, d * 0.18, M.stone, BX - 0.14, cAy, BZ + BD / 2 + d * 0.09, root);
  bx(0.09, 0.18, d * 0.18, M.stone, BX + 0.14, cAy, BZ + BD / 2 + d * 0.09, root);
  const cB = bx(0.2, 0.04, d * 0.18, M.water, BX, cAy - 0.02, BZ + BD / 2 + d * 0.09, root);
  cB.castShadow = false;

  // ---------- parcelles de légumes enclos de murets ----------
  const plot = (px, pz, pw, pd) => {
    bx(pw, 0.07, pd, M.sandD, px, 0.09, pz, root);
    bx(pw + 0.12, 0.16, 0.08, M.stone, px, 0.12, pz - pd / 2, root);
    bx(pw + 0.12, 0.16, 0.08, M.stone, px, 0.12, pz + pd / 2, root);
    bx(0.08, 0.16, pd, M.stone, px - pw / 2, 0.12, pz, root);
    bx(0.08, 0.16, pd, M.stone, px + pw / 2, 0.12, pz, root);
    for (let i = 0; i < 4; i++) {
      bx(pw * 0.86, 0.09, 0.14, M.leaf, px, 0.16, pz - pd * 0.3 + i * (pd * 0.2), root);
    }
    for (let i = 0; i < 3; i++) {
      sp(0.06, M.leafD, px - pw * 0.25 + i * pw * 0.25, 0.2, pz + pd * 0.28, root, 6);
    }
  };
  plot(w * 0.27, -d * 0.2, w * 0.3, d * 0.26);
  plot(-w * 0.33, -d * 0.27, w * 0.24, d * 0.2);

  // ---------- palmiers-dattiers ----------
  for (const [px, pz, ps, ph] of [
    [w * 0.35, d * 0.32, 1.0, 0.3],
    [-w * 0.37, d * 0.27, 0.85, 1.8],
    [w * 0.07, -d * 0.38, 0.9, 3.2],
  ]) {
    const p = datePalm(root, px, 0.05, pz, ps, M, ph);
    parts.palms.push({ canopy: p.canopy, phase: ph });
  }

  // ---------- fleurs violettes + petit muret périphérique ----------
  for (const [fx, fz] of [[-0.44, 0.05], [0.44, 0.12], [0.2, -0.44], [-0.15, 0.44], [0.4, -0.15]]) {
    tube(fx * w, 0.05, fz * d, fx * w, 0.22, fz * d, 0.012, M.leafD, root, 4);
    sp(0.05, M.violet, fx * w, 0.24, fz * d, root, 6);
  }
  bx(w * 0.2, 0.22, 0.1, M.stone, -w * 0.38, 0.14, -d * 0.1, root);
  bx(0.1, 0.22, d * 0.24, M.stone, -w * 0.4, 0.14, d * 0.12, root);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    for (const p of parts.palms) {
      p.canopy.rotation.z = Math.sin(time * 1.1 + p.phase + idOff) * 0.03;
      p.canopy.rotation.x = Math.sin(time * 0.9 + p.phase * 1.3 + idOff) * 0.022;
    }
    for (let i = 0; i < parts.splashes.length; i++) {
      const t = (time * 0.8 + i / parts.splashes.length + idOff * 0.2) % 1;
      const s = parts.splashes[i];
      s.position.y = 0.22 + Math.sin(t * Math.PI) * 0.14;
      s.scale.setScalar(0.6 + Math.sin(t * Math.PI) * 0.7);
    }
    parts.waterSurf.position.y = 0.2 + Math.sin(time * 1.3 + idOff) * 0.006;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// GOAT_PEN — Enclos à chèvres (P28) — produces food 0,3. Emprise 4 × 4 m.
// Enclos ovale en clayonnage (piquets + lattes tressées) avec sections de
// muret pierre, auvent toile rayée ambre/violet à franges, mangeoire,
// abreuvoir, 4 chèvres animées, jarre, sac suspendu.
// =====================================================================
export function buildGoatPen(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { goats: [] };

  groundPatch(root, w * 0.9, d * 0.9, M);

  // ---------- enclos ovale en clayonnage ----------
  const RX = w * 0.39, RZ = d * 0.32, CZ = -d * 0.03;
  const N = 10;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    pts.push([Math.cos(a) * RX, CZ + Math.sin(a) * RZ]);
  }
  for (let i = 0; i < N; i++) {
    const [px, pz] = pts[i];
    cy(0.035, 0.045, 0.62, 5, M.woodDark, px, 0.31, pz, root);
    const [qx, qz] = pts[(i + 1) % N];
    const midZ = (pz + qz) / 2;
    if (midZ > CZ + RZ * 0.75 && Math.abs(px + qx) < RX * 0.5) continue;
    for (const ly of [0.24, 0.48]) {
      tube(px, ly, pz, qx, ly, qz, 0.018, M.wood, root, 4);
    }
  }
  bx(w * 0.3, 0.3, 0.12, M.stone, -RX * 0.45, 0.15, CZ - RZ * 0.92, root);
  bx(w * 0.24, 0.3, 0.12, M.stone, RX * 0.5, 0.15, CZ - RZ * 0.85, root);

  // ---------- auvent toile rayée (côté arrière) ----------
  const AW = grp(0, 0, CZ - RZ * 0.55, root);
  parts.awning = AW;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cy(0.04, 0.05, 1.5, 5, M.wood, sx * w * 0.2, 0.75, sz * d * 0.14, AW);
  }
  for (let i = 0; i < 5; i++) {
    const band = bx(w * 0.09, 0.03, d * 0.32, i % 2 ? M.violet : M.amber,
      -w * 0.18 + i * w * 0.09, 1.52, 0, AW);
    band.rotation.x = 0.12;
  }
  bx(w * 0.46, 0.12, 0.03, M.violetD, 0, 1.42, d * 0.17, AW);
  for (let i = 0; i < 5; i++) {
    tassel(AW, -w * 0.18 + i * w * 0.09, 1.34, d * 0.17, M, 0.9, M.violet);
  }

  // ---------- mangeoire + abreuvoir ----------
  bx(0.7, 0.25, 0.4, M.wood, w * 0.22, 0.18, d * 0.12, root);
  for (const sx of [-1, 1]) bx(0.07, 0.12, 0.3, M.woodDark, w * 0.22 + sx * 0.28, 0.06, d * 0.12, root);
  for (let i = 0; i < 3; i++) sp(0.08, M.leaf, w * 0.22 - 0.2 + i * 0.2, 0.34, d * 0.12, root, 6);
  bx(0.5, 0.18, 0.3, M.stoneD, -w * 0.24, 0.12, d * 0.15, root);
  const trough = bx(0.42, 0.04, 0.22, M.water, -w * 0.24, 0.2, d * 0.15, root);
  trough.castShadow = false;

  // ---------- 4 chèvres ----------
  const goatDefs = [
    [-w * 0.1, d * 0.02, 0.5, M.white, false],
    [w * 0.12, -d * 0.12, -0.8, M.brown, false],
    [-w * 0.18, -d * 0.14, 2.4, M.black, true],
    [w * 0.05, d * 0.2, 1.2, M.white, true],
  ];
  for (let i = 0; i < goatDefs.length; i++) {
    const [gx, gz, gr, coat, couched] = goatDefs[i];
    const gt = goat(root, gx, 0.05, gz, gr, M, coat, couched);
    parts.goats.push({ head: gt.head, tail: gt.tail, phase: i * 1.9 });
  }

  // ---------- jarre + sac suspendu à un poteau de l'auvent ----------
  jar(root, w * 0.32, 0.05, -d * 0.2, 1.0, M);
  const sack = sp(0.12, M.straw, -w * 0.2, 1.0, CZ - RZ * 0.55 + d * 0.14, root, 7);
  sack.scale.y = 1.2;
  tube(-w * 0.2, 1.5, CZ - RZ * 0.55 + d * 0.14, -w * 0.2, 1.12, CZ - RZ * 0.55 + d * 0.14, 0.012, M.rope, root, 4);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    for (const g of parts.goats) {
      g.head.rotation.x = Math.sin(time * 1.3 + g.phase + idOff) * 0.14;
      g.head.rotation.y = Math.sin(time * 0.7 + g.phase * 1.3 + idOff) * 0.2;
      g.tail.rotation.z = Math.sin(time * 2.2 + g.phase + idOff) * 0.3;
    }
    parts.awning.rotation.z = Math.sin(time * 0.9 + idOff) * 0.006;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CAMPEMENT — Camp de la caravane (P29) — dropoff toutes ressources.
// Emprise 4 × 4 m. Auvent ouvert 4 poteaux à cordages, toile drapée rayée
// ambre/violet à valance à glands, pile de coffres à ferrures dorées, sacs,
// jarres, panier d'épice violette, tapis teamCol, brasero trépied (ud.ember)
// avec fumée animée.
// =====================================================================
export function buildCampement(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { awningPans: [] };

  groundPatch(root, w * 0.9, d * 0.9, M);
  bx(1.6, 0.015, 1.2, M.violetD, w * 0.08, 0.065, d * 0.22, root);
  bx(1.5, 0.02, 1.1, M.team, w * 0.08, 0.08, d * 0.22, root);
  for (const [mx, mz] of [[-0.4, -0.3], [0.4, -0.3], [-0.4, 0.3], [0.4, 0.3]]) {
    bx(0.14, 0.022, 0.14, M.goldD, w * 0.08 + mx, 0.082, d * 0.22 + mz, root);
  }

  // ---------- 4 poteaux + cordages vers piquets ----------
  const PX = w * 0.34, PZ = d * 0.29, PH = 1.95;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cy(0.05, 0.06, PH, 6, M.wood, sx * PX, PH / 2, sz * PZ, root);
    tube(sx * PX, PH - 0.05, sz * PZ, sx * w * 0.43, 0.06, sz * d * 0.38, 0.012, M.rope, root, 4);
    const peg = cy(0.025, 0.035, 0.2, 4, M.woodDark, sx * w * 0.43, 0.1, sz * d * 0.38, root);
    peg.rotation.z = sx * 0.3;
  }
  // ---------- toile drapée : 4 pans en 2 bandes rayées convergeant au centre ----------
  const topY = PH + 0.3;
  const awning = grp(0, 0, 0, root);
  parts.awning = awning;
  const panDefs = [
    { len: PX * 2, depth: PZ, cx: 0, cz: PZ / 2, rx: Math.atan2(topY - PH, PZ), ry: 0 },
    { len: PX * 2, depth: PZ, cx: 0, cz: -PZ / 2, rx: -Math.atan2(topY - PH, PZ), ry: 0 },
    { len: PZ * 2, depth: PX, cx: PX / 2, cz: 0, rx: 0, ry: Math.PI / 2, rz: -Math.atan2(topY - PH, PX) },
    { len: PZ * 2, depth: PX, cx: -PX / 2, cz: 0, rx: 0, ry: Math.PI / 2, rz: Math.atan2(topY - PH, PX) },
  ];
  for (const p of panDefs) {
    const slope = Math.hypot(p.depth, topY - PH);
    for (const s of [-1, 1]) {
      const band = bx(p.len / 2, 0.03, slope, s > 0 ? M.amber : M.violet,
        p.cx + (p.ry ? 0 : s * p.len / 4), (PH + topY) / 2, p.cz + (p.ry ? s * p.len / 4 : 0), awning);
      if (p.ry) { band.rotation.y = p.ry; band.rotation.z = p.rz; }
      else band.rotation.x = p.rx;
      parts.awningPans.push(band);
    }
  }
  for (const sz of [-1, 1]) {
    bx(PX * 2, 0.12, 0.03, M.amberD, 0, PH - 0.04, sz * PZ, awning);
    for (let i = 0; i < 3; i++) tassel(awning, -PX * 0.6 + i * PX * 0.6, PH - 0.12, sz * PZ, M, 0.9, M.gold);
  }
  for (const sx of [-1, 1]) {
    bx(0.03, 0.12, PZ * 2, M.violetD, sx * PX, PH - 0.04, 0, awning);
    for (let i = 0; i < 2; i++) tassel(awning, sx * PX, PH - 0.12, -PZ * 0.5 + i * PZ, M, 0.9, M.gold);
  }

  // ---------- coffres empilés + sacs + jarres + panier d'épice ----------
  chest(root, -w * 0.22, 0.05, -d * 0.16, 0.2, 1.15, M);
  chest(root, -w * 0.02, 0.05, -d * 0.2, -0.15, 1.0, M);
  chest(root, -w * 0.13, 0.42, -d * 0.18, 0.1, 0.9, M);
  chest(root, w * 0.24, 0.05, -d * 0.08, 0.5, 1.1, M);
  chest(root, w * 0.3, 0.05, d * 0.06, -0.3, 0.85, M);
  for (const [sx2, sz2] of [[-0.3, 0.1], [0.05, -0.05], [0.33, -0.18]]) {
    const sack = sp(0.15, M.rope, sx2 * w, 0.18, sz2 * d, root, 7);
    sack.scale.y = 0.85;
  }
  jar(root, w * 0.3, 0.05, -d * 0.24, 1.3, M);
  jar(root, -w * 0.32, 0.05, d * 0.1, 0.9, M);
  cy(0.16, 0.13, 0.22, 8, M.straw, w * 0.18, 0.16, d * 0.3, root);
  cn(0.13, 0.16, 8, M.violet, w * 0.18, 0.33, d * 0.3, root);

  // ---------- brasero trépied (ud.ember) + fumée ----------
  const FX = -w * 0.26, FZ = d * 0.21;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tube(FX + Math.cos(a) * 0.2, 0.05, FZ + Math.sin(a) * 0.2, FX, 0.38, FZ, 0.022, M.iron, root, 4);
  }
  cy(0.2, 0.13, 0.14, 8, M.iron, FX, 0.42, FZ, root);
  const fire = flameGroup(root, FX, 0.46, FZ, 0.9, M);
  parts.fire = fire;
  root.userData.ember = fire.group;
  parts.smoke = smokePuffs(root, FX, 0.85, FZ, 3, M);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animateSmoke(parts.smoke, time, idOff, 1.0, 0.12);
    animateFlames(parts.fire.cones, time, idOff);
    parts.awning.rotation.z = Math.sin(time * 0.8 + idOff) * 0.005;
    parts.awning.rotation.x = Math.sin(time * 1.1 + idOff * 1.4) * 0.004;
    // le group feu (ud.ember) est pulsé par entities.js — ne pas toucher son échelle.
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// SMELTING_PIT — Fosse de fusion (P31) — refines ironOre→iron, dropoff.
// Emprise 4 × 4 m. Fosse circulaire à anneau de blocs pierre, braise
// incandescente (ud.ember), 2 grands soufflets cuir sur cadre bois animés,
// auvent ambre à panneau violet, jarres, brasero pierre, panier de minerai,
// lingots dorés sur bloc, pinces, fumée.
// =====================================================================
export function buildSmeltingPit(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { bellows: [] };

  groundPatch(root, w * 0.9, d * 0.9, M, {
    rocks: [[0.46, 0.42, 0.12], [-0.45, -0.4, 0.1], [0.4, -0.46, 0.08], [-0.42, 0.45, 0.09]],
  });

  // ---------- fosse circulaire ----------
  const FX = w * 0.04, FZ = d * 0.03, FR = w * 0.26;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const blk = bx(0.42, 0.4, 0.26, M.stone, FX + Math.cos(a) * FR, 0.2, FZ + Math.sin(a) * FR, root);
    blk.rotation.y = -a;
  }
  const pitFire = grp(FX, 0, FZ, root);
  const coals = cy(FR * 0.82, FR * 0.88, 0.08, 10, M.ember, 0, 0.06, 0, pitFire);
  coals.castShadow = false;
  for (const [ox, oz, r] of [[-0.2, 0.1, 0.09], [0.15, -0.12, 0.08], [0.05, 0.2, 0.07], [-0.1, -0.2, 0.06], [0.22, 0.14, 0.05]]) {
    const b = sp(r, M.flameD, ox, 0.12, oz, pitFire, 6);
    b.castShadow = false;
  }
  root.userData.ember = pitFire;
  parts.pitFire = pitFire;

  // ---------- 2 soufflets cuir sur cadre bois (animés) ----------
  const bellows = (bx0, bz0, rot) => {
    const g = grp(bx0, 0, bz0, root);
    g.rotation.y = rot;
    cy(0.05, 0.06, 1.3, 5, M.woodDark, 0, 0.65, 0, g);
    tube(0, 1.25, -0.35, 0, 1.25, 0.35, 0.04, M.wood, g, 5);
    const pivot = grp(0.32, 0.85, 0, g);
    const body = sp(0.26, M.leather, 0, 0, 0, pivot, 8);
    body.scale.set(1, 0.85, 1.35);
    for (let i = 0; i < 3; i++) {
      bx(0.1, 0.02, 0.08, M.goldD, -0.05 + i * 0.06, 0.2, -0.1 + i * 0.1, pivot);
    }
    const nozzle = cn(0.05, 0.3, 5, M.iron, 0.34, -0.12, 0, pivot);
    nozzle.rotation.z = -1.25;
    tube(0, 1.25, 0.3, 0.32, 1.1, 0.1, 0.012, M.rope, g, 4);
    tube(0, 1.25, -0.3, 0.32, 1.1, -0.1, 0.012, M.rope, g, 4);
    return pivot;
  };
  parts.bellows.push({ pivot: bellows(-w * 0.34, -d * 0.09, 0.35), phase: 0 });
  parts.bellows.push({ pivot: bellows(-w * 0.34, d * 0.14, -0.25), phase: 2.1 });

  // ---------- auvent ambre à panneau violet (côté +X) ----------
  for (const sz of [-1, 1]) cy(0.04, 0.05, 1.7, 5, M.wood, w * 0.34, 0.85, sz * d * 0.15, root);
  const canopy = bx(w * 0.22, 0.03, d * 0.38, M.amber, w * 0.26, 1.66, 0, root);
  canopy.rotation.z = 0.35;
  bx(0.5, 0.35, 0.03, M.violet, w * 0.3, 1.32, 0, root);
  for (let i = 0; i < 3; i++) bx(0.08, 0.08, 0.035, M.gold, w * 0.3 - 0.14 + i * 0.14, 1.32, 0.01, root);
  for (let i = 0; i < 4; i++) tassel(root, w * 0.18, 1.5, -d * 0.15 + i * d * 0.1, M, 0.9, M.goldD);

  // ---------- jarres, brasero pierre, panier minerai, lingots, pinces ----------
  jar(root, w * 0.32, 0.05, -d * 0.26, 1.0, M);
  jar(root, w * 0.22, 0.05, -d * 0.3, 0.8, M);
  cy(0.22, 0.16, 0.25, 8, M.stoneD, w * 0.31, 0.17, d * 0.28, root);
  const brazierCoals = sp(0.15, M.ember, w * 0.31, 0.3, d * 0.28, root, 8);
  brazierCoals.castShadow = false;
  cy(0.2, 0.16, 0.26, 8, M.straw, -w * 0.32, 0.18, d * 0.25, root);
  for (let i = 0; i < 5; i++) {
    sp(0.05, M.iron, -w * 0.32 + Math.cos(i * 2.1) * 0.1, 0.33, d * 0.25 + Math.sin(i * 2.1) * 0.1, root, 5);
  }
  bx(0.3, 0.18, 0.24, M.stoneD, w * 0.05, 0.14, d * 0.34, root);
  bx(0.22, 0.07, 0.12, M.gold, w * 0.05, 0.27, d * 0.34, root);
  bx(0.2, 0.06, 0.11, M.gold, w * 0.16, 0.09, d * 0.37, root);
  tube(w * 0.24, 0.03, d * 0.34, w * 0.3, 0.03, d * 0.38, 0.015, M.iron, root, 4);
  tube(w * 0.24, 0.03, d * 0.38, w * 0.3, 0.03, d * 0.34, 0.015, M.iron, root, 4);
  dod(0.12, M.stoneD, -w * 0.4, 0.1, -d * 0.3, root);
  dod(0.09, M.stone, w * 0.38, 0.08, d * 0.05, root);

  parts.smoke = smokePuffs(root, FX, 0.45, FZ, 4, M);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    for (const b of parts.bellows) {
      b.pivot.scale.x = 1 + Math.sin(time * 1.7 + b.phase + idOff) * 0.12;
      b.pivot.scale.z = 1 + Math.sin(time * 1.7 + b.phase + idOff) * 0.06;
    }
    animateSmoke(parts.smoke, time, idOff, 1.3, 0.18);
    // la braise de la fosse (ud.ember) est pulsée par entities.js — ne pas la toucher.
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// SOUK — Marché itinérant (P32) — refines goldOre→gold, produces gold 0,12,
// dropoff. Emprise 6 × 4 m (w=6, d=4). Mur pierre de taille à porte
// monumentale en arc brisé encadrée de mosaïque, crénelages ; 2 étals sous
// auvents drapés (ambre / violet) ; lanternes laiton suspendues animées ;
// balance à plateaux animée ; paniers d'épices en cônes ; tapis teamCol ;
// enseigne pièce d'or tournante (ud.coin).
// =====================================================================
export function buildSouk(ctx) {
  const { mat, w = 6, d = 4 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { lanterns: [] };

  groundPatch(root, w * 0.93, d * 0.9, M, {
    grass: [[-0.44, 0.4], [0.45, -0.38], [0.4, 0.42]],
    rocks: [[0.47, 0.44, 0.09], [-0.46, -0.42, 0.08]],
  });
  bx(1.9, 0.015, 1.0, M.violetD, 0, 0.065, d * 0.28, root);
  bx(1.8, 0.02, 0.9, M.team, 0, 0.08, d * 0.28, root);
  for (const [mx, mz] of [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]]) {
    bx(0.16, 0.022, 0.16, M.goldD, mx, 0.082, d * 0.28 + mz, root);
  }

  // ---------- mur de fond à crénelages + bande de mosaïque ----------
  const WZ = -d * 0.39;
  bx(w * 0.9, 0.25, 0.36, M.stoneD, 0, 0.12, WZ, root);
  bx(w * 0.9, 1.9, 0.3, M.stone, 0, 1.2, WZ, root);
  for (let i = 0; i < 7; i++) {
    bx(0.3, 0.28, 0.34, M.stoneL, -w * 0.39 + i * (w * 0.78 / 6), 2.29, WZ, root);
  }
  bx(w * 0.9, 0.22, 0.32, M.mosaic, 0, 1.97, WZ, root);
  for (let i = 0; i < 8; i++) {
    bx(0.12, 0.12, 0.02, i % 2 ? M.gold : M.mosaicB, -w * 0.38 + i * (w * 0.76 / 7), 1.97, WZ + 0.17, root);
  }

  // ---------- porte monumentale en arc brisé ----------
  bx(1.1, 1.5, 0.1, M.recess, 0, 0.9, WZ + 0.17, root);
  for (const sx of [-1, 1]) {
    bx(0.16, 1.5, 0.14, M.stoneL, sx * 0.63, 0.9, WZ + 0.19, root);
    tube(sx * 0.63, 1.65, WZ + 0.19, 0, 2.2, WZ + 0.19, 0.07, M.stoneL, root, 6);
    const mEnc = bx(0.1, 0.75, 0.05, M.mosaic, sx * 0.42, 1.93, WZ + 0.22, root);
    mEnc.rotation.z = -sx * 0.72;
    for (let i = 0; i < 2; i++) {
      bx(0.06, 0.06, 0.055, M.gold, sx * (0.36 + i * 0.1), 1.8 + i * 0.22, WZ + 0.23, root);
    }
  }
  bx(0.14, 0.16, 0.14, M.stoneL, 0, 2.24, WZ + 0.19, root);
  bx(1.7, 0.14, 0.2, M.stoneL, 0, 2.42, WZ, root);

  // ---------- enseigne pièce d'or tournante (ud.coin) ----------
  for (const sx of [-1, 1]) tube(sx * 0.18, 2.5, WZ + 0.05, sx * 0.18, 2.62, WZ + 0.3, 0.015, M.iron, root, 4);
  const coin = cy(0.22, 0.22, 0.05, 12, M.gold, 0, 2.62, WZ + 0.32, root);
  coin.rotation.x = Math.PI / 2;
  circ(0.13, 12, M.violet, 0, 2.62, WZ + 0.35, root);
  parts.coin = coin;
  root.userData.coin = coin;

  // ---------- 2 comptoirs + auvents drapés ----------
  const stall = (sx, clothMat, clothD) => {
    const cx = sx * w * 0.26;
    bx(1.3, 0.75, 0.55, M.wood, cx, 0.42, WZ + 0.75, root);
    bx(1.4, 0.08, 0.65, M.woodDark, cx, 0.83, WZ + 0.75, root);
    for (const px of [-1, 1]) {
      bx(0.5, 0.3, 0.02, clothD, cx + px * 0.32, 0.45, WZ + 1.03, root);
      bx(0.1, 0.1, 0.025, M.gold, cx + px * 0.32, 0.45, WZ + 1.04, root);
    }
    for (const px of [-1, 1]) cy(0.04, 0.05, 1.9, 5, M.wood, cx + px * 0.55, 0.95, WZ + 1.35, root);
    const aw = bx(1.5, 0.03, 1.5, clothMat, cx, 1.85, WZ + 0.85, root);
    aw.rotation.x = 0.3;
    bx(1.5, 0.14, 0.03, clothD, cx, 1.62, WZ + 1.55, root);
    for (let i = 0; i < 4; i++) tassel(root, cx - 0.6 + i * 0.4, 1.54, WZ + 1.55, M, 0.9, M.goldD);
    return cx;
  };
  const cxL = stall(-1, M.amber, M.amberD);
  const cxR = stall(1, M.violet, M.violetD);

  // ---------- comptoir central + balance à plateaux (animée) ----------
  bx(0.9, 0.7, 0.5, M.wood, 0, 0.4, WZ + 1.0, root);
  bx(1.0, 0.07, 0.6, M.woodDark, 0, 0.78, WZ + 1.0, root);
  cy(0.06, 0.08, 0.06, 6, M.goldD, 0, 0.85, WZ + 1.0, root);
  cy(0.02, 0.02, 0.4, 5, M.goldD, 0, 1.06, WZ + 1.0, root);
  const beam = grp(0, 1.26, WZ + 1.0, root);
  bx(0.5, 0.03, 0.03, M.gold, 0, 0, 0, beam);
  for (const sx of [-1, 1]) {
    cy(0.09, 0.09, 0.02, 8, M.goldD, sx * 0.22, -0.14, 0, beam);
    for (const sz of [-1, 1]) {
      tube(sx * 0.22, 0, sz * 0.02, sx * 0.22, -0.13, sz * 0.05, 0.008, M.rope, beam, 4);
    }
  }
  parts.scaleBeam = beam;

  // ---------- lanternes laiton suspendues (animées) ----------
  const lantern = (lx, ly, lz, phase) => {
    const pivot = grp(lx, ly, lz, root);
    tube(0, 0.25, 0, 0, 0, 0, 0.012, M.rope, pivot, 4);
    cn(0.07, 0.06, 6, M.goldD, 0, -0.03, 0, pivot);
    const body = sp(0.08, M.gold, 0, -0.12, 0, pivot, 8);
    body.scale.y = 1.2;
    const glow = sp(0.05, M.flame, 0, -0.12, 0, pivot, 6);
    glow.castShadow = false;
    parts.lanterns.push({ pivot, phase });
  };
  lantern(cxL, 1.75, WZ + 1.1, 0.4);
  lantern(cxR, 1.75, WZ + 1.1, 2.2);
  lantern(0, 2.1, WZ + 0.3, 3.6);

  // ---------- paniers d'épices en cônes ----------
  const spices = [0xb03a2e, 0xd87a2a, ctx.pal.accent, 0xd8b04a];
  const spicePos = [[-w * 0.34, d * 0.18], [-w * 0.22, d * 0.24], [w * 0.22, d * 0.24], [w * 0.34, d * 0.18]];
  for (let i = 0; i < 4; i++) {
    const [px, pz] = spicePos[i];
    cy(0.17, 0.13, 0.24, 8, M.straw, px, 0.17, pz, root);
    cn(0.14, 0.18, 8, mat(spices[i], { roughness: 1, flat: true }), px, 0.37, pz, root);
  }

  // ---------- étagère à poteries + coffres ----------
  bx(0.8, 0.06, 0.3, M.woodDark, w * 0.39, 0.9, WZ + 0.35, root);
  for (const sx of [-1, 1]) bx(0.05, 0.9, 0.25, M.wood, w * 0.39 + sx * 0.35, 0.45, WZ + 0.35, root);
  for (let i = 0; i < 3; i++) cy(0.06, 0.08, 0.16, 6, M.terra, w * 0.39 - 0.24 + i * 0.24, 1.01, WZ + 0.35, root);
  chest(root, -w * 0.38, 0.05, WZ + 0.55, 0.3, 1.0, M);
  chest(root, w * 0.38, 0.05, WZ + 0.9, -0.4, 0.9, M);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    parts.scaleBeam.rotation.z = Math.sin(time * 1.1 + idOff) * 0.06;
    for (const l of parts.lanterns) {
      l.pivot.rotation.x = Math.sin(time * 1.4 + l.phase + idOff) * 0.08;
      l.pivot.rotation.z = Math.sin(time * 1.1 + l.phase * 1.3 + idOff) * 0.06;
    }
    // la pièce d'or (ud.coin) tourne via entities.js — ne pas la toucher.
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// TRAINING_CAMP — Camp d'entraînement (P33) — trains desert_spear,
// foot_archer, slinger, sand_assassin. Emprise 6 × 6 m. Grande tente de camp
// violet à toit conique nervuré, finial doré, griffon brodé, valance festonnée,
// entrée ouverte ; 3 mannequins de paille ; ratelier de lances ; 2 étendards
// teamCol au soleil doré ; bouclier rond à soleil sur chevalet ; barrières
// basses à panneaux violet ; sol damé.
// =====================================================================
export function buildTrainingCamp(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [] };

  groundPatch(root, w * 0.9, d * 0.9, M, {
    grass: [[-0.44, 0.42], [0.45, -0.4], [0.42, 0.44], [-0.4, -0.45]],
    rocks: [[0.47, 0.45, 0.11], [-0.46, -0.43, 0.09]],
  });
  cy(w * 0.3, w * 0.32, 0.03, 16, M.sand, 0, 0.075, d * 0.05, root);

  // ---------- tente de camp (arrière) ----------
  const TZ = -d * 0.17;
  const tentG = grp(0, 0, TZ, root);
  cyOpen(1.65, 1.75, 0.95, 8, M.violet, 0, 0.475, 0, tentG);
  const roofG = grp(0, 0.95, 0, tentG);
  parts.tentRoof = roofG;
  const roof = cn(1.95, 1.0, 8, M.violet, 0, 0.5, 0, roofG);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    tube(Math.cos(a) * 1.9, 0.03, Math.sin(a) * 1.9, 0, 1.02, 0, 0.02, M.goldD, roofG, 4);
  }
  sp(0.07, M.gold, 0, 1.08, 0, roofG, 6);
  cn(0.05, 0.18, 6, M.gold, 0, 1.2, 0, roofG);
  sp(0.035, M.goldD, 0, 1.32, 0, roofG, 6);
  cyOpen(1.8, 1.85, 0.1, 8, M.goldD, 0, 0.0, 0, roofG);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    tassel(roofG, Math.cos(a) * 1.82, -0.08, Math.sin(a) * 1.82, M, 1, M.gold);
  }
  // griffon doré brodé sur le pan avant (sous-groupe tourné pour épouser le pan)
  const grifG = grp(0, 0, 0, roofG);
  grifG.rotation.y = Math.PI / 8;
  const grif = griffinEmblem(M, 2.0);
  grif.position.set(0, 0.5, 1.25);
  grif.rotation.x = -0.52;
  grifG.add(grif);
  bx(0.65, 0.8, 0.08, M.recess, 0, 0.4, 1.68, tentG);
  for (const sx of [-1, 1]) {
    const flap = bx(0.3, 0.85, 0.04, M.amber, sx * 0.42, 0.45, 1.75, tentG);
    flap.rotation.y = sx * 0.6;
  }
  bx(0.8, 0.1, 0.05, M.amberD, 0, 0.88, 1.72, tentG);
  const innerGlow = sp(0.1, M.ember, 0, 0.15, 1.5, tentG, 6);
  innerGlow.castShadow = false;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tube(sx * 1.2, 1.25, TZ + sz * 1.2, sx * w * 0.36, 0.06, TZ + sz * d * 0.25, 0.012, M.rope, root, 4);
    const peg = cy(0.025, 0.035, 0.2, 4, M.woodDark, sx * w * 0.36, 0.1, TZ + sz * d * 0.25, root);
    peg.rotation.z = sx * 0.3;
  }

  // ---------- 3 mannequins de paille ----------
  dummy(root, -w * 0.25, d * 0.15, 0.4, M);
  dummy(root, w * 0.03, d * 0.22, -0.2, M);
  dummy(root, w * 0.27, d * 0.12, 0.9, M);

  // ---------- ratelier de lances ----------
  const rackG = grp(-w * 0.33, 0, -d * 0.07, root);
  rackG.rotation.y = 0.5;
  for (const sx of [-1, 1]) cy(0.04, 0.05, 1.1, 5, M.wood, sx * 0.35, 0.55, 0, rackG);
  bx(0.8, 0.06, 0.06, M.woodDark, 0, 0.95, 0, rackG);
  for (let i = 0; i < 6; i++) {
    const lx = -0.3 + i * 0.12;
    const shaft = cy(0.015, 0.015, 1.5, 4, M.wood, lx, 0.75, 0.06, rackG);
    shaft.rotation.z = 0.12;
    const tip = cn(0.03, 0.12, 4, M.iron, lx + 0.09, 1.53, 0.06, rackG);
    tip.rotation.z = 0.12;
  }

  // ---------- 2 étendards teamCol au soleil doré ----------
  const flagM = { pole: M.woodDark, cloth: M.team, trim: M.gold };
  parts.flags.push(wavingFlag(root, w * 0.30, 0, -d * 0.1, 2.6, 0.55, 0.8, flagM,
    () => sunEmblem(M, 1.3), 0.6));
  parts.flags.push(wavingFlag(root, w * 0.34, 0, d * 0.07, 2.6, 0.55, 0.8, flagM,
    () => sunEmblem(M, 1.3), 2.4));

  // ---------- bouclier rond à soleil sur chevalet ----------
  const shG = grp(w * 0.32, 0, d * 0.27, root);
  shG.rotation.y = -0.4;
  tube(-0.25, 0.05, -0.15, 0, 0.75, 0, 0.025, M.wood, shG, 4);
  tube(0.25, 0.05, -0.15, 0, 0.75, 0, 0.025, M.wood, shG, 4);
  tube(-0.2, 0.3, -0.1, 0.2, 0.3, -0.1, 0.02, M.woodDark, shG, 4);
  const shield = cy(0.3, 0.3, 0.05, 12, M.violet, 0, 0.85, 0.06, shG);
  shield.rotation.x = Math.PI / 2 - 0.25;
  sp(0.07, M.gold, 0, 0.85, 0.1, shG, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ray = bx(0.03, 0.1, 0.02, M.gold, Math.cos(a) * 0.19, 0.85 + Math.sin(a) * 0.19, 0.09, shG);
    ray.rotation.z = a - Math.PI / 2;
    ray.rotation.x = -0.25;
  }

  // ---------- barrières basses à panneaux violet ----------
  const barrier = (bx0, bz0, rot) => {
    const g = grp(bx0, 0, bz0, root);
    g.rotation.y = rot;
    for (const sx of [-1, 1]) cy(0.04, 0.05, 0.55, 5, M.woodDark, sx * 0.5, 0.275, 0, g);
    bx(1.1, 0.06, 0.06, M.wood, 0, 0.5, 0, g);
    bx(1.1, 0.06, 0.06, M.wood, 0, 0.2, 0, g);
    bx(0.9, 0.26, 0.03, M.violet, 0, 0.35, 0, g);
    for (const sx of [-1, 1]) bx(0.08, 0.08, 0.035, M.gold, sx * 0.25, 0.35, 0.01, g);
  };
  barrier(-w * 0.2, d * 0.37, 0.05);
  barrier(w * 0.2, d * 0.37, -0.05);
  barrier(-w * 0.42, d * 0.1, Math.PI / 2);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animateFlags(parts.flags, time, idOff);
    parts.tentRoof.rotation.z = Math.sin(time * 0.9 + idOff) * 0.004;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// NOMAD_STABLE — Écurie nomade (P34) — trains horse_archer, camel_rider,
// pack_camel. Emprise 6 × 6 m. Structure ouverte bois assemblée à cordages,
// toit de chaume épais, grande bannière violette à croissant doré, 2 chevaux
// (blanc caparaçonné violet, bai) animés, barrières/box, mangeoire à foin,
// abreuvoir, grande jarre décorée, selles et harnachements suspendus.
// =====================================================================
export function buildNomadStable(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { banners: [], horses: [] };

  groundPatch(root, w * 0.9, d * 0.9, M, {
    grass: [[-0.44, 0.42], [0.45, -0.4], [0.4, 0.45], [-0.42, -0.44]],
    rocks: [[0.47, 0.44, 0.11], [-0.46, -0.42, 0.09], [0.44, -0.46, 0.07]],
  });

  // ---------- structure ouverte (centrée z = -d*0.13) ----------
  const SZ = -d * 0.13;
  const SX = w * 0.28, SZD = d * 0.22, SH = 2.1;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
    if (sx === 0 && sz === 1) continue;
    cy(0.07, 0.08, SH, 6, M.wood, sx * SX, SH / 2, SZ + sz * SZD, root);
  }
  for (const sz of [-1, 1]) bx(SX * 2 + 0.2, 0.1, 0.1, M.woodDark, 0, SH, SZ + sz * SZD, root);
  for (const sx of [-1, 1]) bx(0.1, 0.1, SZD * 2, M.woodDark, sx * SX, SH, SZ, root);
  bx(0.1, 0.1, SZD * 2 + 0.3, M.woodDark, 0, SH + 0.4, SZ, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tube(sx * SX, SH, SZ + sz * SZD, 0, SH + 0.4, SZ + sz * SZD * 0.5, 0.04, M.wood, root, 4);
    tube(sx * SX, 0.3, SZ + sz * SZD, sx * SX, SH - 0.2, SZ + sz * SZD * 0.4, 0.03, M.woodDark, root, 4);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const knot = tor(0.09, 0.02, M.rope, sx * SX, SH - 0.05, SZ + sz * SZD, root);
    knot.rotation.x = Math.PI / 2;
  }

  // ---------- toit de chaume ----------
  for (const sx of [-1, 1]) {
    const pan = bx(SX + 0.55, 0.1, SZD * 2 + 0.5, M.straw, sx * (SX / 2 + 0.1), SH + 0.22, SZ, root);
    pan.rotation.z = -sx * 0.38;
    for (let i = 0; i < 3; i++) {
      const lat = bx(SX + 0.5, 0.02, 0.08, M.strawD, sx * (SX / 2 + 0.1), SH + 0.28, SZ - SZD + 0.3 + i * (SZD * 0.7), root);
      lat.rotation.z = -sx * 0.38;
    }
  }
  tube(0, SH + 0.44, SZ - SZD - 0.25, 0, SH + 0.44, SZ + SZD + 0.25, 0.08, M.strawD, root, 6);

  // ---------- grande bannière violette à croissant doré (avant gauche) ----------
  const bx0 = -w * 0.32, bz0 = d * 0.15;
  cy(0.05, 0.06, 2.7, 6, M.woodDark, bx0, 1.35, bz0, root);
  const crescent = tor(0.12, 0.03, M.gold, bx0, 2.78, bz0, root, Math.PI * 1.3);
  crescent.rotation.z = -0.4;
  const banM = { pole: M.woodDark, cloth: M.violet, trim: M.gold };
  parts.banners.push(hangingBanner(root, bx0, 0.9, bz0, 1.7, 0.6, 1.0, banM,
    () => sunEmblem(M, 1.4), 0.8, 0.15));
  for (let i = 0; i < 4; i++) tassel(root, bx0 - 0.24 + i * 0.16, 0.86, bz0 + 0.02, M, 0.9, M.gold);

  // ---------- 2 chevaux ----------
  const h1 = horse(root, -w * 0.09, 0.05, SZ + d * 0.05, 0.15, M, M.white, true);
  parts.horses.push({ head: h1.head, tail: h1.tail, phase: 0.5 });
  const h2 = horse(root, w * 0.13, 0.05, SZ - d * 0.04, -0.25, M, M.brown, false);
  parts.horses.push({ head: h2.head, tail: h2.tail, phase: 2.3 });

  // ---------- barrières / box ----------
  for (const ry of [0.45, 0.8]) bx(w * 0.56, 0.07, 0.07, M.wood, 0, ry, SZ + SZD + 0.35, root);
  for (const sx of [-1, 0, 1]) cy(0.04, 0.05, 0.9, 5, M.woodDark, sx * w * 0.26, 0.45, SZ + SZD + 0.35, root);
  for (const ry of [0.45, 0.8]) bx(0.07, 0.07, d * 0.36, M.wood, w * 0.3, ry, SZ + d * 0.02, root);
  for (const sz of [-1, 1]) cy(0.04, 0.05, 0.9, 5, M.woodDark, w * 0.3, 0.45, SZ + sz * d * 0.16, root);

  // ---------- mangeoire à foin + abreuvoir ----------
  bx(0.8, 0.3, 0.45, M.wood, w * 0.22, 0.2, SZ + SZD + 0.75, root);
  for (const sx of [-1, 1]) bx(0.07, 0.14, 0.35, M.woodDark, w * 0.22 + sx * 0.32, 0.07, SZ + SZD + 0.75, root);
  bx(0.7, 0.15, 0.35, M.straw, w * 0.22, 0.42, SZ + SZD + 0.75, root);
  for (let i = 0; i < 3; i++) sp(0.07, M.straw, w * 0.22 - 0.2 + i * 0.2, 0.52, SZ + SZD + 0.75, root, 6);
  bx(0.55, 0.2, 0.35, M.stoneD, -w * 0.22, 0.13, SZ + SZD + 0.7, root);
  const trough = bx(0.45, 0.05, 0.25, M.water, -w * 0.22, 0.22, SZ + SZD + 0.7, root);
  trough.castShadow = false;

  // ---------- grande jarre décorée + panneau violet sur barrière ----------
  jar(root, -w * 0.15, 0.05, d * 0.22, 1.4, M);
  const jd1 = tor(0.2, 0.02, M.violet, -w * 0.15, 0.3, d * 0.22, root);
  jd1.rotation.x = Math.PI / 2;
  const jd2 = tor(0.16, 0.018, M.gold, -w * 0.15, 0.42, d * 0.22, root);
  jd2.rotation.x = Math.PI / 2;
  bx(0.5, 0.35, 0.03, M.violet, -w * 0.2, 0.55, SZ + SZD + 0.38, root);
  for (const sx of [-1, 1]) bx(0.08, 0.08, 0.035, M.gold, -w * 0.2 + sx * 0.14, 0.55, SZ + SZD + 0.39, root);

  // ---------- selles et harnachements suspendus à la poutre avant ----------
  for (const sx of [-1, 1]) {
    const sxX = sx * w * 0.12;
    tube(sxX, SH, SZ + SZD, sxX, SH - 0.25, SZ + SZD, 0.012, M.rope, root, 4);
    bx(0.28, 0.12, 0.3, M.leather, sxX, SH - 0.32, SZ + SZD, root);
    bx(0.1, 0.14, 0.08, M.leather, sxX, SH - 0.22, SZ + SZD + 0.12, root);
    tor(0.12, 0.025, M.leather, sxX + sx * 0.25, SH - 0.35, SZ + SZD, root);
  }

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animateBanners(parts.banners, time, idOff);
    for (const h of parts.horses) {
      h.head.rotation.x = Math.sin(time * 1.2 + h.phase + idOff) * 0.1;
      h.head.rotation.y = Math.sin(time * 0.6 + h.phase * 1.4 + idOff) * 0.15;
      h.tail.rotation.z = Math.sin(time * 1.8 + h.phase + idOff) * 0.22;
    }
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// FIRE_TEMPLE — Temple du feu (P35) — trains fire_priest, djinn.
// Emprise 6 × 6 m. Temple pierre sable : grand arc central (iwan) à colonnes,
// flamme éternelle dans vasque dorée sur autel à marches (ud.ember), fronton
// à mosaïque violette à motifs dorés, corniche à merlons-flammes, coupole
// dorée arrière, arcs latéraux, encensoir suspendu fumant, étendards violets,
// jarres à fleurs violettes, cyprès, escalier.
// =====================================================================
export function buildFireTemple(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], smokes: [], braziers: [] };

  // ---------- sol dallé + escalier devant (+Z) ----------
  bx(w * 0.83, 0.08, d * 0.83, M.stoneL, 0, 0.04, 0, root);
  for (let i = 0; i < 4; i++) bx(w * 0.83, 0.02, 0.04, M.stoneD, 0, 0.09, -d * 0.3 + i * d * 0.2, root);
  for (let i = 0; i < 3; i++) {
    bx(w * 0.42 - i * 0.15, 0.12, 0.26, M.stone, 0, 0.06, d * 0.42 + i * 0.2, root);
  }

  // ---------- autel central + flamme éternelle (ud.ember) ----------
  const AZ = -d * 0.05;
  bx(1.6, 0.15, 1.4, M.stone, 0, 0.15, AZ, root);
  bx(1.3, 0.15, 1.1, M.stone, 0, 0.3, AZ, root);
  bx(0.9, 0.5, 0.8, M.stoneL, 0, 0.62, AZ, root);
  cy(0.34, 0.22, 0.2, 10, M.gold, 0, 0.97, AZ, root);
  const fire = flameGroup(root, 0, 1.05, AZ, 1.5, M);
  parts.fire = fire;
  root.userData.ember = fire.group;

  // ---------- grande arche centrale (iwan) ----------
  const IZ = -d * 0.25;
  bx(3.4, 2.6, 0.3, M.stone, 0, 1.38, IZ - 0.4, root);
  bx(1.9, 2.2, 0.1, M.recess, 0, 1.18, IZ - 0.22, root);
  for (const sx of [-1, 1]) {
    bx(0.62, 0.18, 0.62, M.stoneD, sx * 1.15, 0.17, IZ, root);
    bx(0.5, 2.3, 0.5, M.stone, sx * 1.15, 1.32, IZ, root);
    bx(0.62, 0.16, 0.62, M.stoneL, sx * 1.15, 2.55, IZ, root);
  }
  tor(1.15, 0.14, M.stone, 0, 2.47, IZ, root, Math.PI);
  bx(0.2, 0.22, 0.3, M.stoneL, 0, 3.66, IZ, root);

  // ---------- 4 colonnes latérales jumelées + arcs latéraux ----------
  for (const sx of [-1, 1]) for (const cz of [d * 0.06, -d * 0.14]) {
    const cx = sx * w * 0.29;
    cy(0.16, 0.2, 0.12, 8, M.stoneD, cx, 0.14, cz, root);
    cy(0.11, 0.13, 1.9, 8, M.stoneL, cx, 1.15, cz, root);
    bx(0.3, 0.14, 0.3, M.stone, cx, 2.17, cz, root);
    sp(0.06, M.gold, cx, 2.28, cz, root, 6);
  }
  for (const sx of [-1, 1]) {
    const arc = tor(0.55, 0.08, M.stone, sx * w * 0.29, 2.0, -d * 0.04, root, Math.PI);
    arc.rotation.y = Math.PI / 2;
  }

  // ---------- entablement + mosaïque violette + merlons-flammes ----------
  for (const sx of [-1, 1]) bx(0.5, 0.3, d * 0.53, M.stone, sx * w * 0.29, 2.45, -d * 0.04, root);
  bx(w * 0.66, 0.3, 0.5, M.stone, 0, 2.45, d * 0.06, root);
  bx(w * 0.66, 0.22, 0.06, M.mosaic, 0, 2.45, d * 0.06 + 0.28, root);
  for (let i = 0; i < 6; i++) {
    const mx = -w * 0.27 + i * (w * 0.54 / 5);
    bx(0.1, 0.14, 0.02, M.gold, mx, 2.45, d * 0.06 + 0.32, root);
    sp(0.03, M.mosaicB, mx, 2.53, d * 0.06 + 0.32, root, 6);
  }
  for (let i = 0; i < 5; i++) {
    cn(0.1, 0.3, 5, M.stoneL, -w * 0.26 + i * (w * 0.52 / 4), 2.75, d * 0.06, root);
  }
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) {
    cn(0.09, 0.26, 5, M.stoneL, sx * w * 0.29, 2.73, -d * 0.2 + i * d * 0.24, root);
  }

  // ---------- coupole dorée arrière ----------
  cy(0.5, 0.55, 0.3, 10, M.stone, 0, 2.83, IZ - 0.4, root);
  const domeB = sp(0.55, M.gold, 0, 3.05, IZ - 0.4, root, 10);
  domeB.scale.y = 0.7;
  cn(0.05, 0.2, 6, M.gold, 0, 3.5, IZ - 0.4, root);
  sp(0.04, M.goldD, 0, 3.63, IZ - 0.4, root, 6);

  // ---------- encensoir suspendu fumant (dans le grand arc) ----------
  tube(0, 3.4, IZ + 0.1, 0, 2.6, IZ + 0.1, 0.012, M.rope, root, 4);
  cy(0.1, 0.07, 0.12, 8, M.goldD, 0, 2.54, IZ + 0.1, root);
  const coal = sp(0.06, M.ember, 0, 2.6, IZ + 0.1, root, 6);
  coal.castShadow = false;
  parts.smokes.push(smokePuffs(root, 0, 2.7, IZ + 0.1, 3, M));

  // ---------- 2 braseros au sol devant ----------
  for (const sx of [-1, 1]) {
    const bx1 = sx * w * 0.22, bz1 = d * 0.25;
    cy(0.16, 0.11, 0.3, 8, M.stoneD, bx1, 0.23, bz1, root);
    parts.braziers.push(flameGroup(root, bx1, 0.4, bz1, 0.7, M));
  }

  // ---------- 2 étendards violets à franges dorées ----------
  const flagM = { pole: M.woodDark, cloth: M.violet, trim: M.gold };
  parts.flags.push(wavingFlag(root, -w * 0.39, 0, d * 0.18, 2.3, 0.45, 0.7, flagM,
    () => sunEmblem(M, 1.1), 0.9));
  parts.flags.push(wavingFlag(root, w * 0.39, 0, d * 0.18, 2.3, 0.45, 0.7, flagM,
    () => sunEmblem(M, 1.1), 2.7));

  // ---------- jarres à fleurs violettes + cyprès ----------
  for (const sx of [-1, 1]) {
    jar(root, sx * w * 0.35, 0.08, d * 0.32, 1.0, M);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      tube(sx * w * 0.35, 0.45, d * 0.32, sx * w * 0.35 + Math.cos(a) * 0.08, 0.62, d * 0.32 + Math.sin(a) * 0.08, 0.01, M.leafD, root, 4);
      sp(0.05, M.violet, sx * w * 0.35 + Math.cos(a) * 0.08, 0.64, d * 0.32 + Math.sin(a) * 0.08, root, 6);
    }
    cypress(root, sx * w * 0.4, 0.08, -d * 0.27, 1.1, M);
  }

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animateFlames(parts.fire.cones, time, idOff);
    for (const b of parts.braziers) animateFlames(b.cones, time, idOff + 1.3);
    for (const sm of parts.smokes) animateSmoke(sm, time, idOff, 0.9, 0.1);
    animateFlags(parts.flags, time, idOff);
    // le group feu (ud.ember) est pulsé par entities.js — ne pas toucher son échelle.
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// SAND_PALACE — Palais des sables (P36) — trains immortal, war_elephant,
// satrap. Emprise 8 × 8 m. Bâtiment prestigieux : grande coupole dorée
// nervurée sur tambour à fenêtres en arc et bande de carreaux violet/bleu,
// murs sable à galeries d'arcades en niche, 4 tourelles d'angle à coupoles
// dorées, parapets crénelés, iwan d'entrée en arc brisé à mosaïque,
// escalier monumental à tapis violet, bannière à griffon doré, disque doré,
// étendards teamCol, jardin clos (cyprès, palmiers, fontaine, fleurs).
// =====================================================================
export function buildSandPalace(ctx) {
  const { w = 8, d = 8 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], palms: [], splashes: [] };

  // ---------- socle rocheux + plateforme ----------
  bx(w * 0.875, 0.4, d * 0.875, M.stoneD, 0, 0.2, 0, root);
  bx(w * 0.825, 0.12, d * 0.825, M.stone, 0, 0.46, 0, root);
  for (const [rx, rz, rr] of [[-0.42, 0.3, 0.22], [0.43, 0.24, 0.2], [-0.4, -0.32, 0.21],
    [0.42, -0.36, 0.19], [-0.15, 0.44, 0.18], [0.2, -0.44, 0.2]]) {
    const r = dod(rr, M.rock, rx * w, 0.3, rz * d, root);
    r.scale.y = 0.55;
  }
  for (const sx of [-1, 1]) bx(w * 0.27, 0.35, 0.3, M.stoneD, sx * w * 0.27, 0.18, d * 0.41, root);
  const Y0 = 0.52;

  // ---------- corps principal + cordons + plinthe ----------
  const CZ = -d * 0.06;
  bx(w * 0.55, 2.5, d * 0.5, M.stone, 0, Y0 + 1.25, CZ, root);
  bx(w * 0.575, 0.2, d * 0.525, M.stoneD, 0, Y0 + 0.1, CZ, root);
  for (const cy2 of [0.68, 1.98]) bx(w * 0.5625, 0.1, d * 0.5125, M.stoneL, 0, Y0 + cy2, CZ, root);

  // ---------- galeries d'arcades en niche (façade + côtés) ----------
  const niche = (nx, ny, nz, ry) => {
    const g = grp(nx, ny, nz, root);
    g.rotation.y = ry;
    bx(0.5, 0.9, 0.06, M.recess, 0, 0, 0, g);
    tor(0.25, 0.05, M.stoneL, 0, 0.45, 0.02, g, Math.PI);
    for (const sx of [-1, 1]) cy(0.04, 0.05, 0.9, 5, M.stoneL, sx * 0.3, 0, 0.02, g);
  };
  for (let i = 0; i < 3; i++) niche(-w * 0.15 + i * w * 0.15, Y0 + 1.35, CZ + d * 0.25 + 0.01, 0);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) {
    niche(sx * (w * 0.275 + 0.01), Y0 + 1.35, CZ - d * 0.1 + i * d * 0.2, sx * Math.PI / 2);
  }

  // ---------- parapet crénelé du toit-terrasse ----------
  const PTY = Y0 + 2.5;
  const pw = w * 0.55, pd = d * 0.5;
  bx(pw + 0.1, 0.35, 0.18, M.stoneL, 0, PTY + 0.175, CZ - pd / 2, root);
  bx(0.18, 0.35, pd, M.stoneL, -pw / 2, PTY + 0.175, CZ, root);
  bx(0.18, 0.35, pd, M.stoneL, pw / 2, PTY + 0.175, CZ, root);
  bx(pw * 0.32, 0.35, 0.18, M.stoneL, -pw * 0.34, PTY + 0.175, CZ + pd / 2, root);
  bx(pw * 0.32, 0.35, 0.18, M.stoneL, pw * 0.34, PTY + 0.175, CZ + pd / 2, root);
  for (let i = 0; i < 4; i++) {
    bx(0.22, 0.26, 0.2, M.stoneL, -pw / 2 + 0.3 + i * ((pw - 0.6) / 3), PTY + 0.48, CZ - pd / 2, root);
    bx(0.2, 0.26, 0.22, M.stoneL, -pw / 2, PTY + 0.48, CZ - pd / 2 + 0.3 + i * ((pd - 0.6) / 3), root);
    bx(0.2, 0.26, 0.22, M.stoneL, pw / 2, PTY + 0.48, CZ - pd / 2 + 0.3 + i * ((pd - 0.6) / 3), root);
  }

  // ---------- grande coupole dorée nervurée ----------
  const DY = PTY;
  cy(1.35, 1.45, 0.7, 10, M.stone, 0, DY + 0.35, CZ, root);
  cyOpen(1.47, 1.47, 0.18, 10, M.mosaic, 0, DY + 0.52, CZ, root);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const g = grp(Math.sin(a) * 1.4, DY + 0.32, CZ + Math.cos(a) * 1.4, root);
    g.rotation.y = a;
    bx(0.22, 0.34, 0.05, M.recess, 0, 0, 0, g);
    tor(0.11, 0.03, M.stoneL, 0, 0.17, 0.01, g, Math.PI);
  }
  const dome = sp(1.5, M.gold, 0, DY + 0.72, CZ, root, 12);
  dome.scale.y = 0.72;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    tube(Math.cos(a) * 1.42, DY + 0.76, CZ + Math.sin(a) * 1.42, 0, DY + 1.78, CZ, 0.025, M.goldD, root, 4);
  }
  const dRing = tor(1.45, 0.04, M.goldD, 0, DY + 0.74, CZ, root);
  dRing.rotation.x = Math.PI / 2;
  cy(0.06, 0.08, 0.25, 6, M.goldD, 0, DY + 1.9, CZ, root);
  sp(0.1, M.gold, 0, DY + 2.05, CZ, root, 8);
  cn(0.05, 0.22, 6, M.gold, 0, DY + 2.2, CZ, root);
  sp(0.035, M.pearl, 0, DY + 2.34, CZ, root, 6);

  // ---------- 4 tourelles d'angle à coupoles dorées ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tx = sx * w * 0.325, tz = CZ + sz * d * 0.29;
    cy(0.34, 0.4, 1.3, 8, M.stone, tx, PTY + 0.65, tz, root);
    cy(0.42, 0.42, 0.08, 8, M.stoneL, tx, PTY + 1.32, tz, root);
    const cd = sp(0.42, M.gold, tx, PTY + 1.42, tz, root, 8);
    cd.scale.y = 0.75;
    cn(0.04, 0.16, 6, M.goldD, tx, PTY + 1.78, tz, root);
    sp(0.03, M.pearl, tx, PTY + 1.88, tz, root, 6);
  }

  // ---------- iwan d'entrée (façade +Z) en arc brisé à mosaïque ----------
  const IZ2 = CZ + d * 0.25;
  bx(w * 0.25, 2.2, 0.5, M.stoneL, 0, Y0 + 1.1, IZ2 + 0.15, root);
  bx(1.0, 1.5, 0.1, M.recess, 0, Y0 + 0.75, IZ2 + 0.42, root);
  for (const sx of [-1, 1]) {
    bx(0.14, 1.5, 0.12, M.stone, sx * 0.62, Y0 + 0.75, IZ2 + 0.42, root);
    tube(sx * 0.55, Y0 + 1.5, IZ2 + 0.42, 0, Y0 + 2.1, IZ2 + 0.42, 0.08, M.stone, root, 6);
    const mEnc = bx(0.14, 0.9, 0.06, M.mosaic, sx * 0.38, Y0 + 1.8, IZ2 + 0.45, root);
    mEnc.rotation.z = -sx * 0.6;
    for (let i = 0; i < 3; i++) {
      bx(0.06, 0.06, 0.065, i % 2 ? M.gold : M.mosaicB, sx * (0.3 + i * 0.08), Y0 + 1.55 + i * 0.25, IZ2 + 0.46, root);
    }
  }
  bx(0.16, 0.18, 0.16, M.goldD, 0, Y0 + 2.14, IZ2 + 0.42, root);
  bx(w * 0.29, 0.16, 0.6, M.stoneL, 0, Y0 + 2.35, IZ2 + 0.15, root);
  for (let i = 0; i < 3; i++) bx(0.2, 0.22, 0.2, M.stoneL, -w * 0.09 + i * w * 0.09, Y0 + 2.54, IZ2 + 0.15, root);

  // ---------- escalier monumental à tapis violet ----------
  for (let i = 0; i < 4; i++) {
    bx(w * 0.27 - i * 0.08, 0.13, 0.3, M.stone, 0, 0.065 + i * 0.13, d * 0.25 + i * 0.28, root);
  }
  const carpet = bx(w * 0.11, 0.03, d * 0.19, M.violet, 0, 0.42, d * 0.32, root);
  carpet.rotation.x = -0.42;
  for (const sx of [-1, 1]) {
    const bd = bx(w * 0.015, 0.035, d * 0.19, M.goldD, sx * w * 0.055, 0.42, d * 0.32, root);
    bd.rotation.x = -0.42;
    const bal = bx(0.12, 0.25, d * 0.2, M.stoneL, sx * w * 0.13, 0.5, d * 0.32, root);
    bal.rotation.x = -0.42;
    for (let i = 0; i < 2; i++) {
      cy(0.05, 0.06, 0.4, 5, M.stoneL, sx * w * 0.13, 0.2 + i * 0.26, d * 0.25 + i * d * 0.14, root);
      sp(0.05, M.gold, sx * w * 0.13, 0.42 + i * 0.26, d * 0.25 + i * d * 0.14, root, 6);
    }
  }

  // ---------- bannière à griffon doré + disque doré (façade) ----------
  const banM = { pole: M.woodDark, cloth: M.violet, trim: M.gold };
  parts.banners.push(wallBanner(root, -w * 0.19, Y0 + 1.8, IZ2 + 0.01, 0, 0.5, 0.95, banM,
    () => griffinEmblem(M, 1.5), 0.5));
  const discG = grp(w * 0.19, Y0 + 1.8, IZ2 + 0.02, root);
  circ(0.32, 16, M.goldDS, 0, 0, 0, discG);
  circ(0.22, 16, M.violet, 0, 0, 0.008, discG);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ray = bx(0.04, 0.12, 0.015, M.goldDS, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0, discG);
    ray.rotation.z = a - Math.PI / 2;
  }
  sp(0.06, M.goldD, 0, 0, 0.02, discG, 6);

  // ---------- 2 étendards teamCol aux angles avant de la terrasse ----------
  const flagM = { pole: M.woodDark, cloth: M.team, trim: M.gold };
  parts.flags.push(wavingFlag(root, -w * 0.36, PTY, CZ + d * 0.24, 1.8, 0.5, 0.34, flagM,
    () => pearlEmblem(M, 1.2), 1.1));
  parts.flags.push(wavingFlag(root, w * 0.36, PTY, CZ + d * 0.24, 1.8, 0.5, 0.34, flagM,
    () => pearlEmblem(M, 1.2), 3.3));

  // ---------- jardin clos : cyprès, palmiers, fontaine, fleurs, jarres ----------
  for (const sx of [-1, 1]) cypress(root, sx * w * 0.39, Y0, d * 0.33, 1.2, M);
  for (const [px, pz, ps, ph] of [[-w * 0.38, -d * 0.33, 0.9, 0.7], [w * 0.38, -d * 0.3, 0.85, 2.5]]) {
    const p = datePalm(root, px, Y0, pz, ps, M, ph);
    parts.palms.push({ canopy: p.canopy, phase: ph });
  }
  const FTX = w * 0.28, FTZ = d * 0.3;
  cyOpen(0.45, 0.5, 0.25, 8, M.stone, FTX, Y0 + 0.12, FTZ, root);
  cy(0.42, 0.42, 0.05, 8, M.stoneD, FTX, Y0 + 0.03, FTZ, root);
  const fw = cy(0.38, 0.38, 0.04, 8, M.water, FTX, Y0 + 0.2, FTZ, root);
  fw.castShadow = false;
  const jet = cn(0.05, 0.35, 6, M.water, FTX, Y0 + 0.42, FTZ, root);
  jet.castShadow = false;
  parts.jet = jet;
  for (let i = 0; i < 2; i++) {
    const s = sp(0.03, M.water, FTX + (i - 0.5) * 0.1, Y0 + 0.25, FTZ, root, 6);
    s.castShadow = false;
    parts.splashes.push(s);
  }
  for (const [fx, fz] of [[-0.3, 0.38], [0.12, 0.4], [-0.42, 0.12], [0.44, 0.05], [0.05, -0.42]]) {
    tube(fx * w, Y0, fz * d, fx * w, Y0 + 0.17, fz * d, 0.012, M.leafD, root, 4);
    sp(0.05, M.violet, fx * w, Y0 + 0.19, fz * d, root, 6);
  }
  jar(root, -w * 0.3, Y0, d * 0.38, 1.0, M);
  jar(root, w * 0.42, Y0, d * 0.18, 0.9, M);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animateFlags(parts.flags, time, idOff);
    animateBanners(parts.banners, time, idOff);
    for (const p of parts.palms) {
      p.canopy.rotation.z = Math.sin(time * 1.1 + p.phase + idOff) * 0.03;
      p.canopy.rotation.x = Math.sin(time * 0.9 + p.phase * 1.3 + idOff) * 0.022;
    }
    parts.jet.scale.y = 1 + Math.sin(time * 3.1 + idOff) * 0.12;
    for (let i = 0; i < parts.splashes.length; i++) {
      const t = (time * 0.9 + i / parts.splashes.length + idOff * 0.2) % 1;
      const s = parts.splashes[i];
      s.position.y = Y0 + 0.22 + Math.sin(t * Math.PI) * 0.12;
      s.scale.setScalar(0.6 + Math.sin(t * Math.PI) * 0.6);
    }
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// LIGHT_TOWER — Tour de guet légère (P37) — def.attack (range 15, pierce).
// Emprise 4 × 4 m, hauteur ~5,6 m (silhouette défensive lisible à 42 m).
// Tour bois : 4 jambes inclinées à entretoises en X, plateforme à garde-corps
// claustra, canopy violet 4 pans à valance dorée à glands et finial, fanal/
// brasero sommital (ud.ember), grande bannière teamCol à griffon doré sous
// la plateforme, échelle, longue-vue animée (balayage du guet), haubans.
// =====================================================================
export function buildLightTower(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { banners: [] };

  groundPatch(root, w * 0.85, d * 0.85, M, {
    grass: [[-0.42, 0.4], [0.44, -0.38], [0.4, 0.44], [-0.38, -0.44]],
    rocks: [[0.44, 0.42, 0.12], [-0.44, -0.4, 0.1], [0.4, -0.45, 0.08], [-0.42, 0.45, 0.09]],
  });

  // ---------- 4 jambes inclinées ----------
  const BASE = w * 0.325, TOP = w * 0.2, TH = 3.5;
  const legAt = (y) => BASE + (TOP - BASE) * (y / TH);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tube(sx * BASE, 0.05, sz * BASE, sx * TOP, TH, sz * TOP, 0.08, M.wood, root, 6);
  }
  // ---------- entretoises en X + ceintures (2 niveaux) ----------
  for (const ly of [1.15, 2.35]) {
    const r = legAt(ly);
    for (const sz of [-1, 1]) {
      tube(-r, ly - 0.45, sz * r, r, ly + 0.45, sz * r, 0.035, M.woodDark, root, 4);
      tube(r, ly - 0.45, sz * r, -r, ly + 0.45, sz * r, 0.035, M.woodDark, root, 4);
      tube(-r, ly, sz * r, r, ly, sz * r, 0.04, M.wood, root, 4);
    }
    for (const sx of [-1, 1]) {
      tube(sx * r, ly - 0.45, -r, sx * r, ly + 0.45, r, 0.035, M.woodDark, root, 4);
      tube(sx * r, ly - 0.45, r, sx * r, ly + 0.45, -r, 0.035, M.woodDark, root, 4);
      tube(sx * r, ly, -r, sx * r, ly, r, 0.04, M.wood, root, 4);
    }
  }
  // ---------- plateforme ----------
  bx(TOP * 2 + 0.3, 0.12, TOP * 2 + 0.3, M.wood, 0, TH + 0.06, 0, root);
  for (const sz of [-1, 1]) bx(TOP * 2 + 0.5, 0.08, 0.12, M.woodDark, 0, TH - 0.03, sz * TOP * 0.7, root);
  for (const sx of [-1, 1]) bx(0.12, 0.08, TOP * 2 + 0.5, M.woodDark, sx * TOP * 0.7, TH - 0.03, 0, root);
  // ---------- garde-corps claustra (3 côtés + avant en 2 segments) ----------
  const GR = TOP + 0.12, GY0 = TH + 0.12, GH = 0.55;
  const railSide = (x, z, len, along) => {
    if (along === 'z') {
      bx(0.05, 0.05, len, M.woodDark, x, GY0 + GH, z, root);
      bx(0.05, 0.05, len, M.woodDark, x, GY0 + 0.08, z, root);
      for (let i = 0; i < 4; i++) bx(0.04, GH - 0.1, 0.04, M.wood, x, GY0 + GH / 2, z - len / 2 + (i + 0.5) * (len / 4), root);
    } else {
      bx(len, 0.05, 0.05, M.woodDark, x, GY0 + GH, z, root);
      bx(len, 0.05, 0.05, M.woodDark, x, GY0 + 0.08, z, root);
      for (let i = 0; i < 4; i++) bx(0.04, GH - 0.1, 0.04, M.wood, x - len / 2 + (i + 0.5) * (len / 4), GY0 + GH / 2, z, root);
    }
  };
  railSide(-GR, 0, GR * 2, 'z');
  railSide(GR, 0, GR * 2, 'z');
  railSide(0, -GR, GR * 2, 'x');
  railSide(-GR * 0.62, GR, GR * 0.72, 'x');
  railSide(GR * 0.62, GR, GR * 0.72, 'x');
  // ---------- 4 potelets du canopy ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cy(0.04, 0.05, 1.3, 5, M.wood, sx * GR * 0.92, GY0 + 0.65, sz * GR * 0.92, root);
  }
  // ---------- canopy violet 4 pans + valance dorée + finial ----------
  const canopy = cn(GR * 1.35, 0.75, 4, M.violet, 0, GY0 + 1.65, 0, root);
  canopy.rotation.y = Math.PI / 4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tip = cn(0.12, 0.3, 4, M.violet, sx * GR * 1.02, GY0 + 1.18, sz * GR * 1.02, root);
    tip.rotation.x = Math.PI;
    cn(0.035, 0.14, 5, M.gold, sx * GR * 1.02, GY0 + 1.42, sz * GR * 1.02, root);
  }
  for (const sz of [-1, 1]) {
    bx(GR * 1.9, 0.1, 0.03, M.goldD, 0, GY0 + 1.24, sz * GR * 0.95, root);
    for (let i = 0; i < 2; i++) tassel(root, -GR * 0.45 + i * GR * 0.9, GY0 + 1.16, sz * GR * 0.95, M, 0.9, M.gold);
  }
  for (const sx of [-1, 1]) {
    bx(0.03, 0.1, GR * 1.9, M.goldD, sx * GR * 0.95, GY0 + 1.24, 0, root);
    for (let i = 0; i < 2; i++) tassel(root, sx * GR * 0.95, GY0 + 1.16, -GR * 0.45 + i * GR * 0.9, M, 0.9, M.gold);
  }
  sp(0.06, M.gold, 0, GY0 + 2.06, 0, root, 6);
  cn(0.04, 0.16, 6, M.gold, 0, GY0 + 2.16, 0, root);
  // ---------- fanal / brasero sommitale (ud.ember) ----------
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tube(Math.cos(a) * 0.18, GY0 + 0.02, Math.sin(a) * 0.18, 0, GY0 + 0.32, 0, 0.02, M.iron, root, 4);
  }
  cy(0.2, 0.14, 0.16, 8, M.iron, 0, GY0 + 0.38, 0, root);
  const fire = flameGroup(root, 0, GY0 + 0.44, 0, 1.0, M);
  parts.fire = fire;
  root.userData.ember = fire.group;
  // ---------- grande bannière teamCol à griffon doré sous la plateforme ----------
  const banM = { pole: M.woodDark, cloth: M.team, trim: M.gold };
  parts.banners.push(wallBanner(root, 0, TH - 0.05, GR + 0.02, 0, 0.55, 0.95, banM,
    () => griffinEmblem(M, 1.5), 1.4));
  for (let i = 0; i < 3; i++) tassel(root, -0.18 + i * 0.18, TH - 1.08, GR + 0.14, M, 0.9, M.gold);
  // ---------- échelle (face +Z, côté gauche) ----------
  for (const sx of [-1, 1]) {
    tube(-w * 0.19 + sx * 0.22, 0.05, d * 0.44, -w * 0.19 + sx * 0.22, TH + 0.1, GR + 0.05, 0.03, M.wood, root, 5);
  }
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const ry = 0.05 + (TH + 0.05) * t;
    const rz = d * 0.44 + (GR + 0.05 - d * 0.44) * t;
    const rung = cy(0.02, 0.02, 0.44, 4, M.woodDark, -w * 0.19, ry, rz, root);
    rung.rotation.z = Math.PI / 2;
  }
  // ---------- longue-vue sur trépied (balayage du guet) ----------
  const spyBase = grp(w * 0.1, GY0, -d * 0.06, root);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tube(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, 0, 0.3, 0, 0.015, M.woodDark, spyBase, 4);
  }
  const spyglass = grp(0, 0.34, 0, spyBase);
  const scope = cy(0.03, 0.04, 0.5, 6, M.gold, 0, 0, 0.12, spyglass);
  scope.rotation.x = Math.PI / 2 - 0.25;
  parts.spyglass = spyglass;
  // ---------- haubans vers piquets ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tube(sx * legAt(2.8), 2.8, sz * legAt(2.8), sx * w * 0.41, 0.06, sz * d * 0.41, 0.012, M.rope, root, 4);
    const peg = cy(0.025, 0.035, 0.2, 4, M.woodDark, sx * w * 0.41, 0.1, sz * d * 0.41, root);
    peg.rotation.z = sx * 0.3;
  }

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animateBanners(parts.banners, time, idOff);
    animateFlames(parts.fire.cones, time, idOff);
    parts.spyglass.rotation.y = Math.sin(time * 0.25 + idOff) * 0.5;
    // le group feu (ud.ember) est pulsé par entities.js — ne pas toucher son échelle.
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// DUNE_PALISADE — Palissade de dunes (P38) — tag 'wall', segment 1 tuile.
// Emprise 2 × 2 m (mur selon X, épaisseur ~0,36 en Z, hauteur ~1,05 m,
// mâts de coin 1,4 m). Clayonnage tressé entre piquets à manchons violets,
// cordage en swag au sommet, pennons teamCol aux mâts à finial doré,
// losanges violets à motif doré.
// CONTRAT DE DESTRUCTION (entities.js) : userData.damageParts taggés
// damageTier (1 = sommet : cordage/pennons/embouts — disparaît sous 75 % hp ;
// 2 = médians : piquets centraux, latte haute, losange central — sous 50 % ;
// 3 = bords : piquets de bord, lattes basses, losanges latéraux, manchons —
// sous 25 %), userData.wallBody (corps, matériau CLONE local car entities.js
// l'assombrit), userData.wallDebris (débris cachés révélés par seuils).
// =====================================================================
export function buildDunePalisade(ctx) {
  const { mat, pal, w = 2, d = 2 } = ctx;
  const M = desertMats(ctx);
  const root = new THREE.Group();
  const parts = { pennons: [] };
  const damageParts = [];
  const tag = (obj, tier) => { obj.userData.damageTier = tier; damageParts.push(obj); return obj; };

  const HW = w * 0.45;
  const BODY_H = 0.78;

  // ---------- corps du mur (wallBody) — matériau clone local (voir en-tête) ----------
  const bodyMat = mat(pal.woodDark).clone();
  const body = bx(HW * 2, BODY_H, 0.3, bodyMat, 0, BODY_H / 2, 0, root);
  body.userData.wallBody = true;
  root.userData.wallBody = body;

  // ---------- clayonnage décoratif (2 faces, lattes + brins tressés) ----------
  for (const sz of [-1, 1]) {
    const zf = sz * 0.17;
    tag(bx(HW * 2, 0.05, 0.04, M.woodL, 0, 0.66, zf, root), 2);
    tag(bx(HW * 2, 0.05, 0.04, M.woodL, 0, 0.24, zf, root), 3);
    tag(bx(HW * 2, 0.05, 0.04, M.woodL, 0, 0.45, zf, root), 3);
    for (let i = 0; i < 5; i++) {
      const br = bx(0.05, 0.5, 0.03, M.wood, -HW * 0.8 + i * (HW * 1.6 / 4), 0.45, zf, root);
      br.rotation.z = (i % 2 ? 1 : -1) * 0.18;
      tag(br, 3);
    }
  }

  // ---------- piquets (5) : 3 médians tier 2, 2 de bord tier 3 (mâts de coin) ----------
  const postXs = [-HW, -HW / 2, 0, HW / 2, HW];
  for (let i = 0; i < postXs.length; i++) {
    const px = postXs[i];
    const isEdge = (i === 0 || i === postXs.length - 1);
    const h = isEdge ? 1.35 : 1.0;
    const post = cy(0.045, 0.055, h, 5, M.woodDark, px, h / 2, 0, root);
    tag(post, isEdge ? 3 : 2);
    if (!isEdge) {
      tag(cy(0.06, 0.06, 0.3, 5, M.violet, px, 0.55, 0, root), 3);
      tag(cy(0.065, 0.065, 0.04, 5, M.goldD, px, 0.72, 0, root), 3);
    } else {
      tag(sp(0.05, M.gold, px, h + 0.03, 0, root, 6), 1);
      const pivot = grp(px, h - 0.08, 0, root);
      bx(0.24, 0.15, 0.015, M.team, 0.12 * (i === 0 ? 1 : -1), 0, 0, pivot);
      tag(pivot, 1);
      parts.pennons.push({ pivot, phase: i * 2.3, dir: i === 0 ? 1 : -1 });
    }
  }

  // ---------- cordage en swag entre les sommets des piquets (tier 1) ----------
  for (let i = 0; i < postXs.length - 1; i++) {
    const x0 = postXs[i], x1 = postXs[i + 1];
    const y0 = (i === 0 ? 1.35 : 1.0) - 0.06;
    const y1 = (i === postXs.length - 2 ? 1.35 : 1.0) - 0.06;
    const xm = (x0 + x1) / 2, ym = Math.min(y0, y1) - 0.1;
    tag(tube(x0, y0, 0, xm, ym, 0, 0.012, M.rope, root, 4), 1);
    tag(tube(xm, ym, 0, x1, y1, 0, 0.012, M.rope, root, 4), 1);
  }

  // ---------- losanges violets à motif doré (central tier 2, latéraux tier 3) ----------
  for (const sz of [-1, 1]) {
    for (const [lx, tier] of [[0, 2], [-HW * 0.6, 3], [HW * 0.6, 3]]) {
      const d1 = bx(0.16, 0.16, 0.02, M.violet, lx, 0.5, sz * 0.19, root);
      d1.rotation.z = Math.PI / 4;
      tag(d1, tier);
      const d2 = bx(0.07, 0.07, 0.025, M.gold, lx, 0.5, sz * 0.2, root);
      d2.rotation.z = Math.PI / 4;
      tag(d2, tier);
    }
  }

  // ---------- débris cachés (révélés par entities.js aux seuils 50/25 %) ----------
  const debris = [];
  const debrisDefs = [
    [-0.5, 0.09, 0.22, 0.11, 2], [0.45, 0.08, -0.2, 0.09, 2],
    [0.1, 0.07, 0.25, 0.08, 3], [-0.25, 0.06, -0.24, 0.07, 3], [0.6, 0.06, 0.18, 0.06, 3],
  ];
  for (const [dx, dy, dz, dr, tier] of debrisDefs) {
    const db = dod(dr, M.woodDark, dx, dy, dz, root);
    db.rotation.set(dx * 3, dz * 5, dy * 7);
    db.visible = false;
    db.userData.debrisTier = tier;
    debris.push(db);
  }
  for (const [dx, dz, tier] of [[-0.35, 0.15, 2], [0.3, -0.15, 3]]) {
    const br = cy(0.03, 0.03, 0.3, 4, M.wood, dx, 0.05, dz, root);
    br.rotation.z = Math.PI / 2;
    br.rotation.y = dx * 2;
    br.visible = false;
    br.userData.debrisTier = tier;
    debris.push(br);
  }
  root.userData.damageParts = damageParts;
  root.userData.wallDebris = debris;

  // ---------- animation (pennons au vent ; le wallBody est géré par entities.js) ----------
  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    for (const p of parts.pennons) {
      p.pivot.rotation.y = Math.sin(time * 2.6 + p.phase + idOff) * 0.35 * p.dir;
      p.pivot.rotation.z = Math.sin(time * 3.1 + p.phase * 1.3 + idOff) * 0.06;
    }
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// TABLE EXPORTÉE — couvre EXACTEMENT les 13 defId buildings de
// data/factions/desert.json. Lookup intégrateur : TABLES[b.factionId][def.id].
// =====================================================================
export const DesertBuildingBuilders = {
  mother_caravan: buildMotherCaravan,
  tent: buildTent,
  oasis_garden: buildOasisGarden,
  goat_pen: buildGoatPen,
  campement: buildCampement,
  smelting_pit: buildSmeltingPit,
  souk: buildSouk,
  training_camp: buildTrainingCamp,
  nomad_stable: buildNomadStable,
  fire_temple: buildFireTemple,
  sand_palace: buildSandPalace,
  light_tower: buildLightTower,
  dune_palisade: buildDunePalisade,
};
