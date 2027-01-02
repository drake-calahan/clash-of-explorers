// Lot 3 — Bâtiments VIKINGS (Jarls de la Grande Nef) : rigs procéduraux articulés.
// 13 builders + table exportée VikingBuildingBuilders, câblables dans
// createBuildingMesh (meshFactory.js) par l'intégrateur :
//   const built = VikingBuildingBuilders[def.id]({ game, b, def, mat, pal, teamCol, w, d });
//   g.add(built.group); g.userData.parts = built.parts; g.userData.rig = built.rig;
// (ce fichier ne modifie AUCUN autre fichier — pas d'import de meshFactory.js).
//
// Références art (planches Outremer/art/, grille 3×3, row/col 1-indexés) :
//   J2.png : great_nef  = J26 (row 2 col 3) — drakkar terrestre : coque à clins,
//              proue à tête de dragon, grand voile bleu à serpent d'or, boucliers
//              le long de la coque, 4 roues, gouvernail ;
//            longhouse  = J27 (row 3 col 1) — maison longue à toit de chaume,
//              têtes sculptées aux abouts de faîtage, boucliers, brasero ;
//            fishing_hut= J28 (row 3 col 2) — cabane sur pilotis, filets à sécher,
//              poissons suspendus, barque retournée, casiers ;
//            hunting_lodge = J29 (row 3 col 3) — cabane en rondins, bois de cerf
//              au pignon, fourrures, cheminée de pierre fumante, fumoir.
//   J3.png : lumber_camp   = J31 (row 1 col 1) — hangar ouvert, stère, scie sur
//              chevalet, hache plantée, pile de planches, bannière ;
//            bloomery      = J32 (row 1 col 2) — bas-fourneau pierre/tourbe, gueule
//              de braise, soufflets en cuir sur châssis, enclume, panier de charbon ;
//            fur_trade_post= J33 (row 1 col 3) — comptoir ouvert à auvent bleu à
//              serpent d'or, fourrures suspendues, balance, coffre, enseigne ;
//            warrior_hall  = J34 (row 2 col 1) — grande salle, haches croisées au
//              pignon, bannières, boucliers, braseros, râtelier de lances ;
//            watchtower    = J35 (row 2 col 2) — tour de bois contreventée, échelle,
//              plateforme à garde-corps, toit de bardeaux, bannières, brasero ;
//            shrine        = J36 (row 2 col 3) — sanctuaire ouvert : pierres levées
//              runiques, autel à vasque de feu, arbre sacré, torches, offrandes ;
//            ambush_cache  = J37 (row 3 col 1) — terrier CAMOUFLÉ (branchages,
//              toile de jute), entrée sombre, aucun signe de clan ;
//            jarl_hall     = J38 (row 3 col 2) — grande salle du chef : têtes de
//              dragon croisées aux pignons, portail sculpté à arche, marche
//              d'honneur, bannières, braseros ;
//            palisade      = J39 (row 3 col 3) — pieux taillés en pointe, traverses
//              ligaturées, contre-fiches, bannière de clan.
//
// Identité clan (palette vikings de meshFactory.js) : bleu #3a6ea5 / or #c9a227,
// bois sculpté sombre, chaume/tourbe, fer brut, dragons. Les étoffes (voiles,
// bannières, auvents, boucliers) prennent ctx.teamCol (mirror matches) ; l'or et
// les serpentins passent par pal.accent.
//
// CONTRAT (identique à anchorBuildings.js) :
// - buildXxx(ctx) → { group, parts, rig? } ; ctx = { game, b, def, mat, pal,
//   teamCol, w, d } avec w/d = encombrement MAX en mètres (déjà plafonnés par
//   l'intégrateur : w = min(footprint.w*2, 10)). Façade principale orientée +Z,
//   origine au sol (y=0). Chaque builder applique une mise à l'échelle défensive
//   si l'encombrement fourni est plus petit que le dessin (SAUF la palissade :
//   ses segments doivent couvrir toute la tuile pour se connecter).
// - Matériaux UNIQUEMENT via ctx.mat(hex, opts?) (cache partagé) — jamais de
//   mutation d'un matériau partagé ; teintes dérivées via
//   new THREE.Color(hex).multiplyScalar(k).getHex(). EXCEPTION documentée :
//   le wallBody de la palissade utilise mat(...).clone() car entities.js
//   assombrit chaque frame la COULEUR du matériau de wallBody proportionnellement
//   aux dégâts — un matériau du cache partagé teinterait tous les bâtiments.
// - parts : pivots animés (flags, banners, fires, smoke, wheels...). rig :
//   { animate(rec, e, dt, time) } — transforms UNIQUEMENT, fonction pure de
//   time + e.id + e.packed + e.built (aucun état par entité), ne mute jamais
//   la sim. Hooks génériques entities.js utilisés : userData.crystal (Grande
//   Nef), userData.ember (foyers uniques : longhouse, hunting_lodge, bloomery),
//   userData.coin (comptoir des fourrures). Les feux multiples sont animés par
//   le rig via parts.fires (jamais en double avec ud.ember).
// - PALISSADE (tag 'wall') : contrat de destruction préservé —
//   group.userData.damageParts = meshes taggés userData.damageTier
//   (1 = traverse haute + bannière, disparaît sous 75 % hp ; 2 = pieux centraux
//   + traverse basse, sous 50 % ; 3 = pieux de bord + contre-fiches, sous 25 %) ;
//   group.userData.wallBody = corps en torchis (mesh.userData.wallBody = true,
//   matériau cloné dédié) ; group.userData.wallDebris = débris cachés
//   (visible=false, userData.debrisTier 2/3).
// - The mobile hull stays full size. The sail furls before the mast lowers.
//
// Écarts assumés vs références art :
// - Neige des planches : suggérée par des arêtes de faîtage claires (matériau
//   "frost"), pas de couche de neige pleine (les biomes du jeu sont variables).
// - great_nef : l'éclat de la Passe (exigé par la def, absent de J26) est posé
//   sur un autel de pont ; le serpent d'or des voiles/bannières est un knotwork
//   stylisé (S de tores + tête), pas une reproduction au trait de la planche.
// - fishing_hut : J28 est bâti au-dessus de l'eau sur pilotis étendus — dans
//   l'emprise 4×4 le disque d'eau peu profonde + pilotis + barque retournée
//   condensent la fonction (def nearWater).
// - shrine : les statues sculptées de J36 sont interprétées en pierres levées
//   runiques à rubans bleus (mandat « pierres levées/runiques », plus lisible
//   en low-poly à 42 m).
// - ambush_cache : zéro couleur d'équipe, zéro feu, zéro fumée (camouflage
//   intégral, fidèle à J37 et au mandat « pas de bannière visible »).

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
// Tube droit entre deux points (cordages, branches, contre-fiches).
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
// Anneau (torus) — arches, ligatures, anneaux d'or. arc = Math.PI pour une arche.
function tor(r, tubeR, material, x, y, z, parent, arc = Math.PI * 2) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tubeR, 6, 24, arc), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Teinte dérivée (jamais de mutation d'un matériau partagé).
function derive(hex, k) { return new THREE.Color(hex).multiplyScalar(k).getHex(); }

// ---------- matériaux de faction (cache ctx.mat) ----------
function vikingMats(ctx) {
  const { mat, pal, teamCol } = ctx;
  const team = teamCol.getHex();
  return {
    wood: mat(pal.wood, { roughness: 0.9 }),
    woodD: mat(pal.woodDark, { roughness: 0.95 }),
    woodL: mat(derive(pal.wood, 1.28), { roughness: 0.85 }),
    stone: mat(pal.stone, { roughness: 0.95 }),
    stoneD: mat(derive(pal.stone, 0.68), { roughness: 1 }),
    roof: mat(pal.roof, { roughness: 0.9 }),
    roofL: mat(derive(pal.roof, 1.7), { roughness: 0.85 }),
    frost: mat(0xa8a49a, { roughness: 0.9 }),              // arêtes claires (neige suggérée)
    thatch: mat(0x9a8757, { roughness: 1 }),
    thatchD: mat(0x7e6e45, { roughness: 1 }),
    thatchL: mat(0xb3a06c, { roughness: 1 }),
    cloth: mat(team, { roughness: 0.92, side: THREE.DoubleSide }),
    clothD: mat(derive(team, 0.72), { roughness: 0.95, side: THREE.DoubleSide }),
    gold: mat(pal.accent, { metalness: 0.75, roughness: 0.35, side: THREE.DoubleSide }),
    goldD: mat(derive(pal.accent, 0.68), { metalness: 0.7, roughness: 0.45, side: THREE.DoubleSide }),
    metal: mat(pal.metal, { metalness: 0.65, roughness: 0.45 }),
    iron: mat(0x3a3d42, { metalness: 0.7, roughness: 0.5 }),
    recess: mat(0x14100c, { roughness: 1 }),
    fur: mat(0xc9b18a, { roughness: 1, side: THREE.DoubleSide }),
    furD: mat(0x8a6a4a, { roughness: 1, side: THREE.DoubleSide }),
    furG: mat(0x9a9184, { roughness: 1, side: THREE.DoubleSide }),
    moss: mat(0x4a5a32, { roughness: 1, flat: true }),
    mossD: mat(0x36452a, { roughness: 1, flat: true }),
    earth: mat(0x5a4a36, { roughness: 1, flat: true }),
    leaf: mat(0x3a5a2e, { roughness: 1, flat: true }),
    leafD: mat(0x2c4522, { roughness: 1, flat: true }),
    bone: mat(0xd8cdb4, { roughness: 0.8 }),
    fire: mat(0xff7a2a, { emissive: 0xff5a1a, emissiveIntensity: 2.2, roughness: 0.6 }),
    fireCore: mat(0xffc04a, { emissive: 0xff9a2a, emissiveIntensity: 2.6, roughness: 0.6 }),
    emberGlow: mat(0xff9a3a, { emissive: 0xff7a1a, emissiveIntensity: 2.0, transparent: true, opacity: 0.85 }),
    smoke: mat(0x9a9a9a, { transparent: true, opacity: 0.32, roughness: 1 }),
    water: mat(0x2e4a5a, { roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0.85 }),
    eye: mat(0xffd24a, { emissive: 0xffaa00, emissiveIntensity: 2 }),
    crystal: mat(0x9ad8ff, { emissive: 0x4a9ad8, emissiveIntensity: 2.5, transparent: true, opacity: 0.9 }),
    rope: mat(0x8a7a5a, { roughness: 1 }),
    net: mat(0x8a7a5a, { roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    fish: mat(0x9aa8b0, { metalness: 0.3, roughness: 0.5 }),
    coal: mat(0x2a2622, { roughness: 1, flat: true }),
    rust: mat(0x7a4a2a, { roughness: 1, flat: true }),
  };
}

// ---------- emblème « serpent d'or » (knotwork du clan) — face +Z ----------
// S de deux arcs de tore + jonction + tête + queue (~5 meshes). s = échelle.
function serpentEmblem(M, s = 1) {
  const g = new THREE.Group();
  tor(0.11 * s, 0.032 * s, M.gold, 0, 0.09 * s, 0, g, Math.PI);          // arc supérieur
  const t2 = tor(0.11 * s, 0.032 * s, M.gold, 0, -0.09 * s, 0, g, Math.PI); // arc inférieur
  t2.rotation.z = Math.PI;
  tube(0.11 * s, -0.09 * s, 0, 0.11 * s, 0.09 * s, 0, 0.032 * s, M.gold, g, 5); // jonction
  sp(0.05 * s, M.gold, -0.11 * s, 0.09 * s, 0, g, 6);                     // tête
  const tail = cn(0.03 * s, 0.1 * s, 5, M.gold, -0.11 * s, -0.15 * s, 0, g); // queue
  tail.rotation.z = 0.5;
  return g;
}

// ---------- bannières / drapeaux ----------
// Bannière sur mât : poteau + traverse + toile teamCol à bandes d'or, serpent
// d'or aux deux faces (opts.backEmblem = false pour n'en mettre qu'une), pointe
// basse. Retourne { pivot, phase }.
function vikingBanner(parent, x, yBase, z, poleH, clothW, clothH, M, phase, faceAngle = 0, opts = {}) {
  const mount = grp(x, yBase, z, parent);
  mount.rotation.y = faceAngle;
  cy(0.035, 0.045, poleH, 6, M.woodD, 0, poleH / 2, 0, mount);
  sp(0.05, M.gold, 0, poleH + 0.04, 0, mount, 6);
  const arm = cy(0.025, 0.025, clothW + 0.24, 5, M.woodD, 0, poleH - 0.06, 0, mount);
  arm.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) sp(0.032, M.gold, sx * (clothW / 2 + 0.12), poleH - 0.06, 0, mount, 6);
  const pivot = grp(0, poleH - 0.08, 0, mount);
  bx(clothW, clothH, 0.025, M.cloth, 0, -clothH / 2, 0, pivot);
  bx(clothW + 0.05, 0.07, 0.03, M.gold, 0, -0.035, 0, pivot);
  bx(clothW + 0.05, 0.07, 0.03, M.gold, 0, -clothH + 0.035, 0, pivot);
  const tip = bx(clothW * 0.7, clothW * 0.7, 0.028, M.cloth, 0, -clothH - clothW * 0.22, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  const e1 = serpentEmblem(M, clothW * 2.0);
  e1.position.set(0, -clothH * 0.52, 0.02);
  pivot.add(e1);
  if (opts.backEmblem !== false) {
    const e2 = serpentEmblem(M, clothW * 2.0);
    e2.position.set(0, -clothH * 0.52, -0.02);
    e2.rotation.y = Math.PI;
    pivot.add(e2);
  }
  return { pivot, phase };
}
// Bannière murale (dos contre le mur — emblème face avant seulement).
// faceAngle : 0 = mur face +Z. Retourne { pivot, phase }.
function wallBannerV(parent, x, y, z, faceAngle, clothW, clothH, M, phase) {
  const mount = grp(x, y, z, parent);
  mount.rotation.y = faceAngle;
  const arm = cy(0.022, 0.022, clothW + 0.2, 5, M.woodD, 0, 0, 0.1, mount);
  arm.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    tube(sx * (clothW / 2 + 0.08), -0.14, 0, sx * (clothW / 2 + 0.08), 0, 0.1, 0.016, M.woodD, mount, 4);
    sp(0.03, M.gold, sx * (clothW / 2 + 0.1), 0, 0.1, mount, 6);
  }
  const pivot = grp(0, -0.02, 0.1, mount);
  bx(clothW, clothH, 0.025, M.cloth, 0, -clothH / 2, 0, pivot);
  bx(clothW + 0.05, 0.06, 0.03, M.gold, 0, -0.03, 0, pivot);
  bx(clothW + 0.05, 0.06, 0.03, M.gold, 0, -clothH + 0.03, 0, pivot);
  const tip = bx(clothW * 0.7, clothW * 0.7, 0.028, M.cloth, 0, -clothH - clothW * 0.2, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  const e1 = serpentEmblem(M, clothW * 2.0);
  e1.position.set(0, -clothH * 0.52, 0.02);
  pivot.add(e1);
  return { pivot, phase };
}
// Drapeau au vent : mât + pommeau d'or + pivot en tête + toile (s'étend en +X).
// Retourne { pivot, cloth, phase }.
function wavingFlagV(parent, x, yBase, z, poleH, clothW, clothH, M, phase) {
  cy(0.028, 0.034, poleH, 5, M.woodD, x, yBase + poleH / 2, z, parent);
  sp(0.042, M.gold, x, yBase + poleH + 0.03, z, parent, 6);
  const pivot = grp(x, yBase + poleH - clothH * 0.55, z, parent);
  const cloth = grp(0, 0, 0, pivot);
  bx(clothW, clothH, 0.02, M.cloth, clothW / 2, 0, 0, cloth);
  bx(0.05, clothH, 0.024, M.gold, 0.025, 0, 0, cloth);
  bx(clothW, 0.05, 0.024, M.gold, clothW / 2, -clothH / 2 + 0.025, 0, cloth);
  const em = serpentEmblem(M, clothH * 1.5);
  em.position.set(clothW * 0.55, 0, 0.016);
  cloth.add(em);
  return { pivot, cloth, phase };
}

// ---------- éléments récurrents ----------
// Bouclier rond : disque + jonc d'or + boss de fer. faceAngle : 0 = face +Z.
function roundShield(parent, x, y, z, faceAngle, r, fieldMat, M) {
  const g = grp(x, y, z, parent);
  g.rotation.y = faceAngle;
  const disc = cy(r, r, 0.05, 12, fieldMat, 0, 0, 0, g);
  disc.rotation.x = Math.PI / 2;
  tor(r * 0.96, 0.022, M.goldD, 0, 0, 0.028, g);
  sp(r * 0.24, M.metal, 0, 0, 0.055, g, 8);
  return g;
}
// Brasero : socle de pierre + pied + coupe de fer + foyer (pivot à pulser).
// Retourne { group, fire }.
function brazier(parent, x, yBase, z, M, s = 1) {
  const g = grp(x, yBase, z, parent);
  cy(0.2 * s, 0.26 * s, 0.14 * s, 6, M.stoneD, 0, 0.07 * s, 0, g);
  cy(0.07 * s, 0.09 * s, 0.3 * s, 6, M.iron, 0, 0.29 * s, 0, g);
  cy(0.24 * s, 0.15 * s, 0.16 * s, 8, M.iron, 0, 0.5 * s, 0, g);
  const fire = grp(0, 0.56 * s, 0, g);
  cn(0.13 * s, 0.3 * s, 6, M.fire, 0, 0.13 * s, 0, fire);
  cn(0.07 * s, 0.2 * s, 5, M.fireCore, 0, 0.1 * s, 0, fire);
  sp(0.09 * s, M.emberGlow, 0, 0.05 * s, 0, fire, 6);
  return { group: g, fire };
}
// Bouffées de fumée (meshes animés par le rig). Échelle initiale minime pour
// ne pas polluer le fantôme de placement (createGhostMesh n'anime pas).
function smokeSet(parent, ox, oy, oz, n, M) {
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const p = sp(1, M.smoke, ox, oy, oz, parent, 6);
    p.castShadow = false;
    p.scale.setScalar(0.03);
    puffs.push(p);
  }
  return { puffs, ox, oy, oz };
}
// Tête de dragon sculptée (bois sombre, corne d'or, yeux braise). s = échelle,
// faceAngle : 0 = museau vers +Z. ~12 meshes.
function dragonHead(parent, x, y, z, s, faceAngle, M, opts = {}) {
  const g = grp(x, y, z, parent);
  g.rotation.y = faceAngle;
  const neck = cy(0.08 * s, 0.12 * s, 0.5 * s, 6, M.woodD, 0, -0.18 * s, -0.08 * s, g);
  neck.rotation.x = -0.45;
  if (opts.gold !== false) {
    const collar = tor(0.1 * s, 0.022 * s, M.gold, 0, -0.02 * s, -0.02 * s, g);
    collar.rotation.x = Math.PI / 2 - 0.45;
  }
  bx(0.24 * s, 0.2 * s, 0.34 * s, M.woodD, 0, 0.1 * s, 0.1 * s, g);        // tête
  bx(0.15 * s, 0.11 * s, 0.28 * s, M.woodD, 0, 0.05 * s, 0.36 * s, g);     // museau
  const jaw = bx(0.13 * s, 0.05 * s, 0.22 * s, M.woodD, 0, -0.05 * s, 0.33 * s, g);
  jaw.rotation.x = 0.3;
  for (const sx of [-1, 1]) {
    const h = cn(0.028 * s, 0.16 * s, 5, M.goldD, sx * 0.07 * s, 0.26 * s, 0, g);
    h.rotation.x = -0.7;
    if (opts.eyes !== false) sp(0.026 * s, M.eye, sx * 0.085 * s, 0.13 * s, 0.24 * s, g, 6);
  }
  for (let i = 0; i < 3; i++)                                             // crête
    cn(0.02 * s, 0.07 * s, 4, M.goldD, 0, 0.22 * s - i * 0.015 * s, -0.02 * s - i * 0.09 * s, g);
  return g;
}
// Bois de cerf (trophée) sur plaque. ~11 meshes.
function antlers(parent, x, y, z, s, M, faceAngle = 0) {
  const g = grp(x, y, z, parent);
  g.rotation.y = faceAngle;
  bx(0.34 * s, 0.24 * s, 0.06 * s, M.woodD, 0, 0, 0, g);
  for (const sx of [-1, 1]) {
    tube(sx * 0.06 * s, 0.08 * s, 0, sx * 0.2 * s, 0.3 * s, 0.02 * s, 0.022 * s, M.bone, g, 5);
    tube(sx * 0.2 * s, 0.3 * s, 0.02 * s, sx * 0.3 * s, 0.52 * s, 0.04 * s, 0.018 * s, M.bone, g, 5);
    tube(sx * 0.14 * s, 0.2 * s, 0.01 * s, sx * 0.26 * s, 0.34 * s, 0.1 * s, 0.014 * s, M.bone, g, 4);
    tube(sx * 0.24 * s, 0.4 * s, 0.03 * s, sx * 0.38 * s, 0.5 * s, 0.1 * s, 0.013 * s, M.bone, g, 4);
    tube(sx * 0.28 * s, 0.48 * s, 0.04 * s, sx * 0.24 * s, 0.66 * s, 0.06 * s, 0.012 * s, M.bone, g, 4);
  }
  return g;
}
// ---------- petit mobilier ----------
function barrel(parent, x, y, z, M, s = 1) {
  cy(0.16 * s, 0.19 * s, 0.42 * s, 8, M.wood, x, y + 0.21 * s, z, parent);
  cy(0.175 * s, 0.175 * s, 0.05 * s, 8, M.iron, x, y + 0.3 * s, z, parent);
  cy(0.185 * s, 0.185 * s, 0.05 * s, 8, M.iron, x, y + 0.12 * s, z, parent);
}
function crate(parent, x, y, z, M, s = 1, ry = 0) {
  const g = grp(x, y, z, parent);
  g.rotation.y = ry;
  bx(0.4 * s, 0.36 * s, 0.4 * s, M.wood, 0, 0.18 * s, 0, g);
  bx(0.42 * s, 0.06 * s, 0.42 * s, M.woodD, 0, 0.3 * s, 0, g);
  bx(0.42 * s, 0.06 * s, 0.42 * s, M.woodD, 0, 0.06 * s, 0, g);
}
// Stère pyramidal. along = 'x' (bûches le long de X, empilées en Z) ou 'z'.
function logStack(parent, x, y, z, rows, len, r, M, along = 'x') {
  for (let row = 0; row < rows; row++) {
    const n = rows - row;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * r * 2.05;
      let l;
      if (along === 'x') {
        l = cy(r, r, len, 7, row % 2 ? M.wood : M.woodD, x, y + r + row * r * 1.85, z + off, parent);
        l.rotation.z = Math.PI / 2;
      } else {
        l = cy(r, r, len, 7, row % 2 ? M.wood : M.woodD, x + off, y + r + row * r * 1.85, z, parent);
        l.rotation.x = Math.PI / 2;
      }
    }
  }
}

// ---------- animation générique (sans état : time + e.id + e.built) ----------
function builtKOf(e) {
  return e && typeof e.built === 'number' ? Math.min(1, Math.max(0, e.built)) : 1;
}
function animFlags(parts, time, idOff) {
  for (const f of parts.flags || []) {
    f.pivot.rotation.y = Math.sin(time * 2.3 + f.phase + idOff) * 0.32;
    f.pivot.rotation.z = Math.sin(time * 1.6 + f.phase * 1.3 + idOff) * 0.05;
    if (f.cloth) {
      f.cloth.scale.x = 1 + Math.sin(time * 3.4 + f.phase * 1.7 + idOff) * 0.1;
      f.cloth.scale.y = 1 + Math.sin(time * 2.9 + f.phase + idOff) * 0.04;
    }
  }
}
function animBanners(parts, time, idOff) {
  for (const b of parts.banners || []) {
    b.pivot.rotation.x = Math.sin(time * 1.8 + b.phase + idOff) * 0.05;
    b.pivot.rotation.z = Math.sin(time * 1.2 + b.phase * 1.4 + idOff) * 0.035;
  }
}
function animFires(parts, time, idOff, builtK) {
  for (const f of parts.fires || []) {
    const s = (0.85 + Math.sin(time * 9 + f.phase + idOff * 3) * 0.15) * builtK;
    f.pivot.scale.set(s, s * (1 + Math.sin(time * 7 + f.phase) * 0.1), s);
    f.pivot.rotation.y = time * 2 + f.phase;
  }
}
function animSmoke(sm, time, idOff, builtK) {
  if (!sm) return;
  for (let i = 0; i < sm.puffs.length; i++) {
    const t = (time * 0.22 + i / sm.puffs.length + idOff * 0.11) % 1;
    const p = sm.puffs[i];
    p.position.set(
      sm.ox + Math.sin(t * 5 + i * 2.1) * 0.07 + t * 0.18,
      sm.oy + t * 1.25,
      sm.oz + Math.cos(t * 4 + i * 1.7) * 0.05,
    );
    p.scale.setScalar((0.03 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.15) * builtK);
  }
}

// =====================================================================
// GRANDE NEF (great_nef, J26) — ANCRE MOBILE héros, hp 1800, dropoff tout,
// trains thrall. Drakkar terrestre : coque à clins, proue à tête de dragon,
// grand voile héraldique teamCol à serpent d'or, boucliers le long de la
// coque, 4 roues à rayons, gouvernail, éclat de la Passe sur autel de pont.
// Emprise dessin ~6,0 × 9,6 m (w=8, d=10). Packed : mât couché + voile ferlée.
// =====================================================================
export function buildGreatNef(ctx) {
  const { w = 8, d = 10 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], wheels: [], shields: [] };

  // ---------- coque à clins (quille le long de Z, proue +Z) ----------
  bx(1.1, 0.28, 8.8, M.woodD, 0, 0.32, 0, root);                       // quille
  bx(3.4, 0.2, 7.0, M.woodD, 0, 0.42, 0, root);                        // fond de cale
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {                                      // virures évasées
      const st = bx(0.13, 0.3, 7.4 - i * 0.5, i % 2 ? M.wood : M.woodD,
        sx * (1.75 + i * 0.38), 0.52 + i * 0.3, -0.1, root);
      st.rotation.z = sx * 0.16;
    }
    const b1 = bx(0.13, 0.3, 2.6, M.wood, sx * 1.5, 0.85, 3.6, root);  // étrave
    b1.rotation.y = sx * 0.42; b1.rotation.z = sx * 0.2;
    const b2 = bx(0.13, 0.3, 2.2, M.woodD, sx * 0.95, 1.25, 3.9, root);
    b2.rotation.y = sx * 0.5; b2.rotation.z = sx * 0.25;
    const s1 = bx(0.13, 0.3, 2.4, M.wood, sx * 1.5, 0.85, -3.6, root); // poupe
    s1.rotation.y = -sx * 0.42; s1.rotation.z = sx * 0.2;
    const s2 = bx(0.13, 0.3, 2.0, M.woodD, sx * 0.95, 1.25, -3.85, root);
    s2.rotation.y = -sx * 0.5; s2.rotation.z = sx * 0.25;
  }
  // ---------- pont + listeaux ----------
  bx(4.4, 0.14, 7.2, M.woodD, 0, 1.41, 0, root);
  for(let i=-8;i<=8;i++){
    const plank=bx(.245,.035,7.17,i%3?M.wood:M.woodL,i*.258,1.485,0,root);
    plank.receiveShadow=true;
  }
  // Raised strakes, tapering into the stem. The gunwale follows the hull, not the sail.
  for(const side of [-1,1]){
    const rail=[[-4.3,.06,2.1],[-3.4,1.79,1.87],[-2.2,2.4,1.72],[2.25,2.4,1.72],[3.51,1.72,1.87],[4.3,.06,2.21]];
    for(let i=1;i<rail.length;i++){
      const [z0,x0,y0]=rail[i-1],[z1,x1,y1]=rail[i];
      for(const [dy,r,mat] of [[-.31,.195,M.wood],[-.12,.112,M.clothD],[0,.049,M.gold]]){
        tube(side*x0,y0+dy,z0,side*x1,y1+dy,z1,r,mat,root,7);
      }
    }
    for(let i=-2;i<=2;i++)roundShield(root,side*2.52,1.56,1.02*i,side*Math.PI/2,.424,i%2?M.clothD:M.cloth,M);
    for(const z of [-2,1.9]){
      const chestBase=grp(side*1.65,1.53,z,root);
      bx(.65,.37,.93,M.woodD,0,.19,0,chestBase);
      bx(.68,.09,.96,M.woodL,0,.43,0,chestBase);
      for(const dz of [-.29,.29])bx(.7,.47,.045,M.iron,0,.25,dz,chestBase);
    }
  }
  for (let i = -2; i <= 2; i++) bx(4.42, 0.03, 0.08, M.woodD, 0, 1.5, i * 1.3, root);
  for (const sx of [-1, 1]) {
    bx(0.1, 0.12, 6.8, M.woodD, sx * 2.28, 1.62, 0, root);
    for (let i = -2; i <= 2; i++)
      cy(0.045, 0.045, 0.3, 5, M.woodD, sx * 2.28, 1.5, i * 1.35, root);
  }
  // ---------- roues : 2 essieux, 4 roues à rayons (drakkar terrestre) ----------
  for (const sz of [-1, 1]) {
    const axle = cy(0.07, 0.07, 5.5, 6, M.woodD, 0, 0.72, sz * 2.55, root);
    axle.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) {
      const pivot = grp(sx * 2.75, 0.72, sz * 2.55, root);
      const tire = cy(0.72, 0.72, 0.16, 14, M.woodD, 0, 0, 0, pivot);
      tire.rotation.z = Math.PI / 2;
      const hub = cy(0.14, 0.14, 0.22, 8, M.iron, 0, 0, 0, pivot);
      tor(.64,.045,M.iron,sx*.086,0,0,pivot).rotation.y=Math.PI/2;
      tor(.19,.035,M.gold,sx*.116,0,0,pivot).rotation.y=Math.PI/2;
      hub.rotation.z = Math.PI / 2;
      for (let k = 0; k < 4; k++) {
        const spoke = bx(0.06, 1.25, 0.07, M.woodL, sx*.093, 0, 0, pivot);
        spoke.rotation.x = (k / 4) * Math.PI;
      }
      parts.wheels.push(pivot);
    }
  }
  // ---------- boucliers le long de la coque ----------
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const sh = roundShield(root, sx * 2.62, 1.02, -2.2 + i * 1.1, sx * Math.PI / 2, 0.3,
        i % 2 === 0 ? M.cloth : M.gold, M);
      parts.shields.push({ pivot: sh, phase: i * 0.9 + (sx > 0 ? 0.4 : 0) });
    }
  }
  // ---------- mât, vergue, grand voile héraldique ----------
  const mastPivot = grp(0, 1.5, 0.4, root);
  cy(0.09, 0.13, 5.2, 7, M.wood, 0, 2.6, 0, mastPivot);                // mât (sommet 6,7)
  const yard = cy(0.05, 0.05, 5.4, 6, M.woodD, 0, 4.9, 0, mastPivot);  // vergue
  yard.rotation.z = Math.PI / 2;
  const sail = grp(0, 3.55, 0.08, mastPivot);
  const pl1 = bx(1.5, 2.5, 0.05, M.cloth, -1.55, 0, 0, sail); pl1.rotation.y = 0.14;
  bx(1.6, 2.5, 0.05, M.cloth, 0, 0, 0.14, sail);
  const pl3 = bx(1.5, 2.5, 0.05, M.cloth, 1.55, 0, 0, sail); pl3.rotation.y = -0.14;
  bx(4.7, 0.12, 0.07, M.gold, 0, 1.31, 0.05, sail);                    // bandes d'or
  bx(4.7, 0.12, 0.07, M.gold, 0, -1.31, 0.05, sail);
  const em1 = serpentEmblem(M, 3.4); em1.position.set(0, 0, 0.2); sail.add(em1);
  const em2 = serpentEmblem(M, 3.4); em2.position.set(0, 0, -0.06); em2.rotation.y = Math.PI; sail.add(em2);
  parts.sail = sail;
  parts.mastPivot = mastPivot;
  // cordages (attachés au mât : suivent son couchage en état packed)
  tube(0, 5.1, 0, 0, 0.2, 3.7, 0.022, M.rope, mastPivot, 4);
  tube(0, 5.1, 0, 0, 0.2, -4.0, 0.022, M.rope, mastPivot, 4);
  for (const sx of [-1, 1]) {
    tube(sx * 2.6, 4.85, 0, sx * 2.3, 0.1, 1.2, 0.02, M.rope, mastPivot, 4);
    tube(sx * 2.6, 4.85, 0, sx * 2.3, 0.1, -1.4, 0.02, M.rope, mastPivot, 4);
  }
  parts.flags.push(wavingFlagV(mastPivot, 0, 5.15, 0, 0.9, 0.55, 0.34, M, 0.7));
  // ---------- proue : tête de dragon sculptée + poupe : queue recourbée ----------
  const stem = cy(0.1, 0.16, 1.5, 6, M.woodD, 0, 1.9, 4.15, root);
  stem.rotation.x = -0.35;
  parts.dragon = dragonHead(root, 0, 2.77, 4.15, 2.05, 0, M);
  tube(0, 1.5, -4.1, 0, 2.3, -4.35, 0.09, M.woodD, root, 6);
  const curl = cn(0.1, 0.5, 6, M.woodD, 0, 2.55, -4.15, root);
  curl.rotation.x = 2.2;
  sp(0.07, M.gold, 0, 2.75, -3.95, root, 6);
  // ---------- gouvernail (aviron de direction, tribord arrière) ----------
  const rud = grp(2.3, 1.5, -3.3, root);
  rud.rotation.z = -0.25;
  bx(0.08, 1.3, 0.5, M.woodD, 0, -0.55, 0.1, rud);
  cy(0.05, 0.05, 1.1, 5, M.wood, 0, 0.35, -0.15, rud);
  // ---------- éclat de la Passe sur autel de pont (hook ud.crystal) ----------
  bx(0.8, 0.5, 0.8, M.stone, 0, 1.74, -1.6, root);
  bx(0.9, 0.08, 0.9, M.stoneD, 0, 2.0, -1.6, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.05, 0.06, 0.3, 5, M.goldD, sx * 0.32, 2.19, -1.6 + sz * 0.32, root);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), M.crystal);
  crystal.position.set(0, 2.62, -1.6);
  crystal.castShadow = true;
  root.add(crystal);
  root.userData.crystal = crystal;
  parts.crystal = crystal;
  // ---------- brasero de pont (hook ud.ember — non animé par le rig) ----------
  const br = brazier(root, 0, 1.5, -3.1, M, 0.8);
  root.userData.ember = br.fire;
  // ---------- chargement de pont + bannière de poupe ----------
  barrel(root, -1.5, 1.5, 1.9, M, 0.9);
  barrel(root, -1.1, 1.5, 2.3, M, 0.8);
  crate(root, 1.4, 1.5, 2.0, M, 0.9, 0.3);
  const coil = tor(0.22, 0.05, M.rope, 1.6, 1.56, -1.2, root);
  coil.rotation.x = Math.PI / 2;
  parts.banners.push(vikingBanner(root, -1.9, 1.5, -3.4, 1.7, 0.42, 0.8, M, 1.3, 0.35,
    { backEmblem: false }));

  // mise à l'échelle défensive si l'encombrement fourni est plus petit que le dessin
  const fit = Math.min(1, (w - 0.3) / 6.0, (d - 0.3) / 9.9);
  if (fit < 1) root.scale.setScalar(fit);

  // ---------- animation (pure : time + e.id + e.packed + e.built) ----------
  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const fold=rec?.fold??Number(!!e?.packed);
    const furled=Math.min(1,fold*1.65);
    const lowered=Math.max(0,(fold-.36)/.64);
    mastPivot.rotation.x=-1.12*lowered+(1-fold)*Math.sin(time*.9+idOff)*.012;
    parts.sail.scale.y=.12+(1-furled)*(.88+Math.sin(time*2.1+idOff)*.03);
    parts.sail.rotation.y=(1-furled)*Math.sin(time*1.3+idOff)*.05;
    for (const wh of parts.wheels) wh.rotation.x=(rec?.odometer||0)/.72;
    // boucliers : léger ballottement ; tête de dragon : hochement discret
    for (const s of parts.shields) s.pivot.rotation.x = Math.sin(time * 1.4 + s.phase + idOff) * 0.04;
    if (parts.dragon) parts.dragon.rotation.x = Math.sin(time * 0.7 + idOff) * 0.03;
    animFlags(parts, time, idOff);
    animBanners(parts, time, idOff);
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// LONGHOUSE (longhouse, J27) — maison longue, hp 450, popCap 10, tag house.
// Toit de chaume à deux pans, têtes sculptées aux abouts de faîtage,
// boucliers de façade, brasero à l'entrée (ud.ember), fumée du toit.
// Emprise dessin ~5,4 × 5,8 m (w=6, d=6).
// =====================================================================
export function buildLonghouse(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], fires: [] };

  // ---------- fondation de pierre + rocks ----------
  bx(4.4, 0.3, 5.2, M.stoneD, 0, 0.15, 0, root);
  bx(4.0, 0.12, 4.8, M.stone, 0, 0.36, 0, root);
  for (const [rx, rz, rr] of [[-2.3, 1.9, 0.3], [2.3, 1.6, 0.28], [-2.35, -1.7, 0.3],
    [2.3, -2.0, 0.26], [-1.2, 2.5, 0.24], [1.4, 2.55, 0.22], [0.2, -2.6, 0.26]]) {
    const r = sp(rr, M.stone, rx, 0.18, rz, root, 7);
    r.scale.y = 0.55;
  }
  const Y0 = 0.42;
  // ---------- murs de bois + poteaux d'angle + lattes ----------
  bx(3.8, 1.7, 4.6, M.wood, 0, Y0 + 0.85, 0, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.11, 0.13, 1.8, 6, M.woodD, sx * 1.85, Y0 + 0.9, sz * 2.25, root);
  for (const sz of [-1, 1]) for (let i = 0; i < 3; i++)
    bx(3.84, 0.05, 0.06, M.woodD, 0, Y0 + 0.35 + i * 0.5, sz * 2.31, root);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++)
    bx(0.06, 0.05, 4.64, M.woodD, sx * 1.91, Y0 + 0.35 + i * 0.5, 0, root);
  // ---------- toit de chaume (faîtage le long de Z) ----------
  const roofY = Y0 + 1.7;
  const slopeLen = Math.sqrt(2.15 * 2.15 + 1.35 * 1.35);
  const ang = Math.atan2(1.35, 2.15);
  for (const sx of [-1, 1]) {
    const slope = bx(slopeLen, 0.1, 5.4, M.thatch, sx * 1.075, roofY + 0.675, 0, root);
    slope.rotation.z = -sx * ang;
    for (let i = 0; i < 3; i++)                                       // courses de chaume
      bx(slopeLen * 0.96, 0.035, 0.09, M.thatchD, 0, 0.065, -1.8 + i * 1.8, slope);
  }
  const ridge = cy(0.09, 0.09, 5.5, 6, M.thatchD, 0, roofY + 1.38, 0, root);
  ridge.rotation.x = Math.PI / 2;
  bx(0.16, 0.03, 5.2, M.frost, 0, roofY + 1.45, 0, root);             // arête claire
  // pignons à claire-voie + sablières
  for (const sz of [-1, 1]) {
    bx(3.6, 0.45, 0.1, M.woodD, 0, roofY + 0.22, sz * 2.31, root);
    bx(2.4, 0.45, 0.1, M.woodD, 0, roofY + 0.67, sz * 2.31, root);
    bx(1.2, 0.45, 0.1, M.woodD, 0, roofY + 1.12, sz * 2.31, root);
    for (const sx of [-1, 1]) {
      const bb = bx(slopeLen, 0.14, 0.06, M.woodD, sx * 1.075, roofY + 0.675, sz * 2.62, root);
      bb.rotation.z = -sx * ang;
    }
  }
  // ---------- têtes sculptées aux abouts de faîtage ----------
  for (const sz of [-1, 1]) {
    const h = dragonHead(root, 0, roofY + 1.5, sz * 2.66, 0.6, sz > 0 ? 0 : Math.PI, M,
      { eyes: false, gold: false });
    h.rotation.z = sz * 0.15;
  }
  // ---------- porte (façade +Z) + lueur de foyer + marches ----------
  bx(0.9, 1.3, 0.1, M.recess, 0, Y0 + 0.65, 2.31, root);
  bx(0.7, 1.1, 0.05, M.emberGlow, 0, Y0 + 0.6, 2.35, root);
  bx(1.1, 0.12, 0.14, M.woodD, 0, Y0 + 1.36, 2.33, root);
  for (const sx of [-1, 1]) bx(0.12, 1.3, 0.14, M.woodD, sx * 0.51, Y0 + 0.65, 2.33, root);
  bx(1.3, 0.14, 0.4, M.stone, 0, 0.07, 2.55, root);
  bx(1.1, 0.14, 0.3, M.stone, 0, 0.21, 2.42, root);
  // ---------- boucliers de façade + bannière au-dessus de la porte ----------
  roundShield(root, -1.3, Y0 + 1.0, 2.36, 0, 0.28, M.cloth, M);
  roundShield(root, 1.3, Y0 + 1.0, 2.36, 0, 0.28, M.gold, M);
  parts.banners.push(wallBannerV(root, 0, Y0 + 1.62, 2.34, 0, 0.4, 0.7, M, 0.5));
  // ---------- brasero à l'entrée (hook ud.ember) ----------
  const br = brazier(root, 1.75, 0, 2.45, M, 0.9);
  root.userData.ember = br.fire;
  // ---------- mobilier : tonneau, caisse, bûcher, fenêtres ----------
  barrel(root, -1.7, 0, 2.3, M, 0.9);
  crate(root, -2.0, 0, 1.7, M, 0.8, 0.4);
  logStack(root, 2.3, 0, -0.5, 2, 1.1, 0.12, M, 'z');
  for (const z of [-1.2, 0.6]) {
    bx(0.5, 0.4, 0.06, M.recess, 1.91, Y0 + 1.0, z, root);
    bx(0.6, 0.06, 0.08, M.woodD, 1.92, Y0 + 1.22, z, root);
  }
  // ---------- fumée du toit ----------
  parts.smoke = smokeSet(root, 0.6, roofY + 1.5, -1.2, 4, M);

  const fit = Math.min(1, (w - 0.3) / 5.4, (d - 0.3) / 5.8);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animBanners(parts, time, idOff);
    animSmoke(parts.smoke, time, idOff, builtK);
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CABANE DE PÊCHE (fishing_hut, J28) — hp 350, produces food, nearWater.
// Cabane sur pilotis au-dessus d'un disque d'eau peu profonde, séchoir à
// filets avec poissons suspendus, barque retournée, casiers, cannes.
// Emprise dessin ~3,7 × 3,7 m (w=4, d=4).
// =====================================================================
export function buildFishingHut(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], nets: [] };

  // ---------- eau peu profonde + pilotis ----------
  const water = cy(1.8, 1.8, 0.05, 16, M.water, 0, 0.025, 0, root);
  water.castShadow = false;
  for (const [px, pz] of [[-1.0, -0.9], [1.0, -0.9], [-1.0, 0.9], [1.0, 0.9], [0, -0.9], [0, 0.9]])
    cy(0.08, 0.1, 1.15, 6, M.woodD, px, 0.575, pz, root);
  // ---------- plateforme ----------
  bx(2.5, 0.12, 2.3, M.wood, 0, 1.21, 0, root);
  for (let i = -1; i <= 1; i++) bx(2.52, 0.03, 0.07, M.woodD, 0, 1.28, i * 0.75, root);
  const Y0 = 1.27;
  // ---------- cabane (pignon face +Z) ----------
  bx(1.8, 1.15, 1.6, M.wood, 0, Y0 + 0.575, -0.3, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.07, 0.08, 1.2, 5, M.woodD, sx * 0.86, Y0 + 0.6, -0.3 + sz * 0.76, root);
  const roofY = Y0 + 1.15;
  for (const sz of [-1, 1]) {
    const slope = bx(2.1, 0.08, 1.12, M.roof, 0, roofY + 0.27, -0.3 + sz * 0.47, root);
    slope.rotation.x = sz * 0.52;
    bx(2.0, 0.03, 0.08, M.roofL, 0, 0.05, 0, slope);
  }
  const ridge = cy(0.06, 0.06, 2.15, 6, M.roofL, 0, roofY + 0.56, -0.3, root);
  ridge.rotation.z = Math.PI / 2;
  bx(1.5, 0.5, 0.1, M.woodD, 0, roofY + 0.2, 0.51, root);             // pignon
  bx(0.6, 0.85, 0.08, M.recess, 0, Y0 + 0.45, 0.51, root);            // porte
  bx(0.7, 0.08, 0.1, M.woodD, 0, Y0 + 0.9, 0.52, root);
  bx(0.3, 0.3, 0.06, M.recess, 0.55, Y0 + 0.7, 0.51, root);           // fenêtre
  // ---------- séchoir à filets (côté +X) ----------
  for (const sz of [-1, 1]) cy(0.05, 0.06, 1.9, 5, M.woodD, 1.35, 0.95, sz * 0.55, root);
  const arm = cy(0.04, 0.04, 1.3, 5, M.woodD, 1.35, 1.85, 0, root);
  arm.rotation.x = Math.PI / 2;
  const net = bx(0.04, 0.75, 1.1, M.net, 1.41, 1.42, 0, root);
  parts.nets.push({ pivot: net, phase: 0.4 });
  for (let i = 0; i < 3; i++) {                                       // poissons suspendus
    const fz = -0.4 + i * 0.4;
    cy(0.012, 0.012, 0.18, 4, M.rope, 1.35, 1.72, fz, root);
    const fish = bx(0.05, 0.2, 0.08, M.fish, 1.35, 1.55, fz, root);
    fish.rotation.z = 0.15 * (i - 1);
  }
  // ---------- barque retournée (côté -X) ----------
  const boat = grp(-1.25, 0.2, 0.75, root);
  boat.rotation.y = 0.25;
  const hull = cy(0.34, 0.34, 1.5, 8, M.woodD, 0, 0, 0, boat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.z = 0.5;                                                 // coque aplatie, quille en l'air
  bx(0.06, 0.06, 1.52, M.wood, 0, 0.17, 0, boat);
  for (const sz of [-1, 1]) bx(0.46, 0.05, 0.1, M.wood, 0, 0.14, sz * 0.35, boat);
  // ---------- casiers, caisses, cannes ----------
  crate(root, 0.9, Y0, 0.75, M, 0.7, 0.2);
  barrel(root, -0.85, Y0, 0.7, M, 0.7);
  const trap = grp(1.5, 0.06, -1.2, root);
  bx(0.3, 0.22, 0.3, M.rope, 0, 0.11, 0, trap);
  bx(0.34, 0.04, 0.34, M.woodD, 0, 0.24, 0, trap);
  for (const [cx, cz, tilt] of [[-1.5, -0.6, 0.3], [-1.35, -0.75, 0.2]]) {
    const rod = cy(0.015, 0.02, 1.7, 4, M.woodD, cx, 0.85, cz, root);
    rod.rotation.z = tilt;
  }
  // ---------- fumée + bannière de pont ----------
  parts.smoke = smokeSet(root, 0.3, roofY + 0.7, -0.5, 3, M);
  parts.banners.push(vikingBanner(root, -1.05, Y0, 0.85, 1.5, 0.32, 0.55, M, 2.1, -0.3,
    { backEmblem: false }));

  const fit = Math.min(1, (w - 0.3) / 3.7, (d - 0.3) / 3.7);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animBanners(parts, time, idOff);
    animSmoke(parts.smoke, time, idOff, builtK);
    for (const n of parts.nets) n.pivot.rotation.x = Math.sin(time * 1.5 + n.phase + idOff) * 0.06;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CABANE DE CHASSE (hunting_lodge, J29) — hp 400, produces food, dropoff
// food, trains war_hounds. Cabane en rondins, bois de cerf au pignon,
// fourrures suspendues, cheminée de pierre fumante, fumoir, pièges,
// lueur de foyer dans la porte (ud.ember).
// Emprise dessin ~3,7 × 3,7 m (w=4, d=4).
// =====================================================================
export function buildHuntingLodge(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], pelts: [] };

  // ---------- cabane en rondins ----------
  bx(2.3, 1.5, 1.9, M.wood, 0, 0.75, -0.25, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {               // abouts croisés
    for (let i = 0; i < 2; i++) {
      const lx = cy(0.08, 0.08, 0.5, 6, i % 2 ? M.woodD : M.wood,
        sx * 1.15, 0.3 + i * 0.9, -0.25 + sz * 0.95, root);
      lx.rotation.z = Math.PI / 2;
      const lz = cy(0.08, 0.08, 0.5, 6, i % 2 ? M.wood : M.woodD,
        sx * 1.15, 0.75 + i * 0.9, -0.25 + sz * 0.95, root);
      lz.rotation.x = Math.PI / 2;
    }
  }
  // ---------- toit de bardeaux (faîtage le long de Z) ----------
  const roofY = 1.5;
  const slopeLen = Math.sqrt(1.35 * 1.35 + 0.85 * 0.85);
  const ang = Math.atan2(0.85, 1.35);
  for (const sx of [-1, 1]) {
    const slope = bx(slopeLen, 0.09, 2.5, M.roof, sx * 0.675, roofY + 0.425, -0.25, root);
    slope.rotation.z = -sx * ang;
    for (let i = 0; i < 2; i++)
      bx(slopeLen * 0.95, 0.03, 0.08, M.frost, 0, 0.06, -0.6 + i * 1.2, slope);
  }
  const ridge = cy(0.07, 0.07, 2.55, 6, M.roofL, 0, roofY + 0.88, -0.25, root);
  ridge.rotation.x = Math.PI / 2;
  for (const sz of [-1, 1]) {
    bx(2.2, 0.4, 0.1, M.woodD, 0, roofY + 0.2, -0.25 + sz * 0.96, root);
    bx(1.3, 0.4, 0.1, M.woodD, 0, roofY + 0.6, -0.25 + sz * 0.96, root);
  }
  // ---------- trophée : bois de cerf sur le pignon +Z ----------
  antlers(root, 0, roofY + 0.75, 0.78, 1.1, M, 0);
  // ---------- fourrures suspendues de part et d'autre de la porte ----------
  for (const [px, fm, ph] of [[-0.75, M.fur, 0.3], [0.75, M.furD, 1.1], [-1.05, M.furG, 2.0]]) {
    const p = grp(px, 1.15, 0.72, root);
    bx(0.34, 0.62, 0.04, fm, 0, -0.31, 0, p);
    parts.pelts.push({ pivot: p, phase: ph });
  }
  // ---------- porte avec lueur de foyer (hook ud.ember, contenue dans le retrait) ----------
  bx(0.62, 0.95, 0.08, M.recess, 0, 0.5, 0.71, root);
  const glow = bx(0.5, 0.8, 0.04, M.emberGlow, 0, 0.45, 0.74, root);
  root.userData.ember = glow;
  bx(0.78, 0.1, 0.12, M.woodD, 0, 1.0, 0.72, root);
  // ---------- cheminée de pierre + fumée ----------
  bx(0.42, 1.9, 0.42, M.stone, -0.85, 0.95, -1.0, root);
  bx(0.52, 0.12, 0.52, M.stoneD, -0.85, 1.96, -1.0, root);
  parts.smoke = smokeSet(root, -0.85, 2.15, -1.0, 4, M);
  // ---------- bûcher + billot à hache ----------
  logStack(root, 1.45, 0, 0.35, 2, 1.1, 0.12, M, 'z');
  cy(0.2, 0.24, 0.32, 7, M.woodD, 1.35, 0.16, 1.25, root);
  const axeH = cy(0.025, 0.03, 0.55, 5, M.wood, 1.35, 0.5, 1.25, root);
  axeH.rotation.z = 0.5;
  bx(0.16, 0.1, 0.05, M.iron, 1.52, 0.72, 1.25, root);
  // ---------- fumoir (claie à viandes) ----------
  for (const px of [-1.5, -1.0]) cy(0.04, 0.05, 1.3, 5, M.woodD, px, 0.65, 1.35, root);
  const farm = cy(0.035, 0.035, 0.6, 5, M.woodD, -1.25, 1.25, 1.35, root);
  farm.rotation.z = Math.PI / 2;
  for (const mx of [-1.4, -1.1]) bx(0.1, 0.3, 0.05, M.furD, mx, 1.05, 1.35, root);
  // ---------- piège à mâchoires ----------
  const trap1 = tor(0.13, 0.02, M.iron, -1.5, 0.04, 0.2, root);
  trap1.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    cn(0.015, 0.06, 4, M.iron, -1.5 + Math.cos(a) * 0.13, 0.07, 0.2 + Math.sin(a) * 0.13, root);
  }
  // ---------- rocks ----------
  for (const [rx, rz, rr] of [[-1.6, -1.4, 0.24], [1.6, -1.5, 0.22], [1.55, 1.6, 0.2], [-1.65, 1.0, 0.2]]) {
    const r = sp(rr, M.stone, rx, 0.12, rz, root, 7);
    r.scale.y = 0.5;
  }

  const fit = Math.min(1, (w - 0.3) / 3.7, (d - 0.3) / 3.7);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animSmoke(parts.smoke, time, idOff, builtK);
    for (const p of parts.pelts) p.pivot.rotation.x = Math.sin(time * 1.6 + p.phase + idOff) * 0.07;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CAMP DE BÛCHERONS (lumber_camp, J31) — hp 400, dropoff wood.
// Hangar ouvert à toit à un pan, stère de bûches, scie sur chevalet,
// hache plantée dans le billot, pile de planches, bannière de clan.
// Emprise dessin ~3,8 × 3,6 m (w=4, d=4).
// =====================================================================
export function buildLumberCamp(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };

  // ---------- hangar ouvert (poteaux avant plus bas → toit pentu vers +Z) ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const h = sz > 0 ? 2.1 : 2.5;
    cy(0.08, 0.1, h, 6, M.woodD, sx * 1.5, h / 2, -0.4 + sz * 1.1, root);
  }
  const beamF = cy(0.06, 0.06, 3.2, 6, M.woodD, 0, 2.12, 0.7, root);
  beamF.rotation.z = Math.PI / 2;
  const beamB = cy(0.06, 0.06, 3.2, 6, M.woodD, 0, 2.52, -1.5, root);
  beamB.rotation.z = Math.PI / 2;
  const slopeLen = Math.sqrt(2.2 * 2.2 + 0.4 * 0.4);
  const roof = bx(3.5, 0.08, slopeLen, M.woodL, 0, 2.32, -0.4, root);
  roof.rotation.x = Math.atan2(0.4, 2.2);
  for (const lz of [-0.7, 0, 0.7]) bx(3.4, 0.03, 0.08, M.woodD, 0, 0.055, lz, roof);
  for (let i = 0; i < 3; i++) bx(3.0, 0.16, 0.06, M.wood, 0, 0.5 + i * 0.55, -1.52, root);
  // ---------- stère sous le hangar ----------
  logStack(root, -0.75, 0, -0.7, 3, 1.5, 0.15, M, 'x');
  // ---------- chevalet de sciage + scie + bûche ----------
  const saw = grp(0.55, 0, 0.9, root);
  for (const sx of [-1, 1]) {
    const l1 = cy(0.04, 0.05, 0.9, 5, M.woodD, sx * 0.35, 0.42, 0.18, saw);
    l1.rotation.x = 0.5;
    const l2 = cy(0.04, 0.05, 0.9, 5, M.woodD, sx * 0.35, 0.42, -0.18, saw);
    l2.rotation.x = -0.5;
  }
  bx(0.9, 0.08, 0.12, M.wood, 0, 0.82, 0, saw);
  const log2 = cy(0.13, 0.13, 1.1, 7, M.wood, 0, 0.98, 0, saw);
  log2.rotation.z = Math.PI / 2;
  bx(0.7, 0.16, 0.02, M.metal, 0.05, 1.14, 0, saw);                   // lame
  bx(0.72, 0.04, 0.03, M.iron, 0.05, 1.23, 0, saw);                   // dos
  bx(0.12, 0.1, 0.05, M.woodD, 0.42, 1.14, 0, saw);                   // poignée
  // ---------- billot + hache plantée ----------
  cy(0.22, 0.26, 0.34, 7, M.woodD, 1.35, 0.17, 1.35, root);
  const axe = grp(1.35, 0.34, 1.35, root);
  axe.rotation.z = -0.35;
  cy(0.025, 0.03, 0.6, 5, M.wood, 0, 0.3, 0, axe);
  bx(0.18, 0.12, 0.05, M.iron, 0.02, 0.58, 0, axe);
  // ---------- pile de planches ----------
  for (let i = 0; i < 4; i++)
    bx(1.3, 0.06, 0.5, i % 2 ? M.woodL : M.wood, -1.15 + (i % 2) * 0.06, 0.05 + i * 0.07, 1.15, root);
  // ---------- bannière au poteau avant ----------
  parts.banners.push(vikingBanner(root, -1.5, 0, 0.85, 2.3, 0.4, 0.75, M, 0.8, 0.2,
    { backEmblem: false }));
  // ---------- tonneau, caisse, copeaux, rocks ----------
  barrel(root, 1.5, 0, -1.2, M, 0.85);
  crate(root, 0.9, 0, -1.35, M, 0.75, -0.3);
  const dust = sp(0.3, M.thatchL, 0.4, 0.05, 1.35, root, 7);
  dust.scale.y = 0.25;
  for (const [rx, rz] of [[-1.7, 0.2], [1.7, 0.6], [-1.65, -1.6]]) {
    const r = sp(0.18, M.stone, rx, 0.1, rz, root, 7);
    r.scale.y = 0.5;
  }

  const fit = Math.min(1, (w - 0.3) / 3.8, (d - 0.3) / 3.6);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animBanners(parts, time, idOff);
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// FORGE DE TOURBE / BAS-FOURNEAU (bloomery, J32) — hp 600, refines
// ironOre→iron, dropoff. Fourneau pierre/tourbe à gueule de braise
// (ud.ember), soufflets en cuir sur châssis (animés), enclume sur billot,
// panier de charbon, moules à lingots, scories, appentis à bannière.
// Emprise dessin ~3,8 × 3,0 m (w=4, d=4).
// =====================================================================
export function buildBloomery(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };

  // ---------- bas-fourneau ----------
  const FX = 0, FZ = -0.35;
  cy(0.85, 1.0, 0.45, 8, M.stoneD, FX, 0.225, FZ, root);
  cy(0.62, 0.85, 0.75, 8, M.stone, FX, 0.825, FZ, root);
  cy(0.42, 0.62, 0.55, 8, M.stone, FX, 1.475, FZ, root);
  const dome = sp(0.42, M.stoneD, FX, 1.75, FZ, root, 8);
  dome.scale.y = 0.55;
  cy(0.16, 0.2, 0.25, 6, M.stoneD, FX, 1.98, FZ, root);               // gueulard
  for (const [yy, rr] of [[0.55, 0.8], [1.15, 0.6]])                  // bandes de tourbe
    cy(rr, rr, 0.08, 8, M.earth, FX, yy, FZ, root);
  // ---------- gueule de feu (face +Z, hook ud.ember) ----------
  bx(0.5, 0.42, 0.3, M.recess, FX, 0.42, FZ + 0.78, root);
  const fire = grp(FX, 0.4, FZ + 0.82, root);
  cn(0.16, 0.34, 6, M.fire, 0, 0.1, 0, fire);
  cn(0.09, 0.22, 5, M.fireCore, 0, 0.08, 0.02, fire);
  sp(0.12, M.emberGlow, 0, 0.02, 0.04, fire, 6);
  root.userData.ember = fire;
  tor(0.3, 0.06, M.stoneD, FX, 0.62, FZ + 0.8, root, Math.PI);        // arche
  // ---------- fumée ----------
  parts.smoke = smokeSet(root, FX, 2.15, FZ, 5, M);
  // ---------- soufflets en cuir sur châssis (côté +X, animés) ----------
  const BLX = 1.25;
  for (const sz of [-1, 1]) cy(0.06, 0.07, 1.5, 5, M.woodD, BLX, 0.75, FZ + sz * 0.45, root);
  bx(0.14, 0.1, 1.1, M.woodD, BLX, 1.5, FZ, root);
  const bellows = grp(BLX - 0.15, 0.95, FZ, root);
  bellows.rotation.z = 0.12;
  bx(0.5, 0.3, 0.42, M.furD, 0, 0, 0, bellows);                       // cuir
  bx(0.52, 0.06, 0.44, M.woodD, 0, 0.17, 0, bellows);
  bx(0.52, 0.06, 0.44, M.woodD, 0, -0.17, 0, bellows);
  const nozzle = cy(0.04, 0.06, 0.5, 5, M.iron, -0.42, 0, 0, bellows);
  nozzle.rotation.z = Math.PI / 2 - 0.25;                             // vers le fourneau
  const lever = cy(0.03, 0.03, 0.9, 5, M.wood, 0.25, 0.15, 0.55, bellows);
  lever.rotation.x = 0.5;
  parts.bellows = bellows;
  // ---------- panier de charbon + minerai ----------
  cy(0.26, 0.2, 0.3, 8, M.wood, -1.15, 0.15, 0.75, root);
  for (let i = 0; i < 3; i++)
    sp(0.09, M.coal, -1.15 + (i - 1) * 0.12, 0.32, 0.75 + (i % 2) * 0.1, root, 5);
  for (let i = 0; i < 3; i++)
    sp(0.08, M.rust, -1.35 + i * 0.14, 0.07, 0.35 + (i % 2) * 0.12, root, 5);
  // ---------- enclume sur billot ----------
  cy(0.2, 0.24, 0.3, 7, M.woodD, 1.05, 0.15, 1.15, root);
  bx(0.4, 0.14, 0.18, M.iron, 1.05, 0.37, 1.15, root);
  bx(0.16, 0.1, 0.14, M.iron, 1.05, 0.27, 1.15, root);
  const horn = cn(0.05, 0.22, 5, M.iron, 1.28, 0.37, 1.15, root);
  horn.rotation.z = -Math.PI / 2;
  // ---------- moules à lingots + scories ----------
  for (let i = 0; i < 3; i++) bx(0.16, 0.08, 0.12, M.stoneD, -0.5 + i * 0.22, 0.04, 1.25, root);
  for (const [sx2, sz2, rr] of [[0.75, 0.55, 0.16], [0.9, 0.35, 0.12], [-0.85, 0.35, 0.14]]) {
    const s = sp(rr, M.coal, sx2, 0.06, sz2, root, 6);
    s.scale.y = 0.5;
  }
  // ---------- appentis à gauche + bannière ----------
  for (const sz of [-1, 1]) cy(0.06, 0.07, 1.9, 5, M.woodD, -1.35, 0.95, -0.9 + sz * 0.5, root);
  const lean = bx(0.9, 0.07, 1.3, M.woodL, -1.3, 1.95, -0.9, root);
  lean.rotation.z = 0.25;
  parts.banners.push(wallBannerV(root, -1.3, 1.75, -0.35, Math.PI / 2, 0.36, 0.65, M, 1.6));

  const fit = Math.min(1, (w - 0.3) / 3.8, (d - 0.3) / 3.0);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animBanners(parts, time, idOff);
    animSmoke(parts.smoke, time, idOff, builtK);
    // soufflets : va-et-vient de soufflage (le feu lui-même est sur ud.ember)
    if (parts.bellows) parts.bellows.rotation.x = Math.sin(time * 2.2 + idOff) * 0.18 * builtK;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// COMPTOIR DES FOURRURES (fur_trade_post, J33) — hp 550, refines
// goldOre→gold, produces gold, dropoff. Comptoir ouvert à auvent teamCol
// à serpent d'or, fourrures suspendues, ballots, balance, coffre,
// enseigne suspendue, pièce d'or (hook ud.coin).
// Emprise dessin ~3,4 × 3,2 m (w=4, d=4).
// =====================================================================
export function buildFurTradePost(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], furs: [] };

  // ---------- comptoir ouvert à auvent ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const h = sz > 0 ? 2.0 : 2.3;
    cy(0.07, 0.09, h, 6, M.woodD, sx * 1.45, h / 2, sz * 1.05, root);
  }
  const awn = bx(3.3, 0.06, 2.5, M.cloth, 0, 2.22, 0, root);
  awn.rotation.x = 0.16;
  for (const sx of [-1, 1]) bx(0.06, 0.08, 2.5, M.gold, sx * 1.62, 0.02, 0, awn);
  // lambrequin avant à serpent d'or (animé comme une bannière)
  const val = grp(0, 2.02, 1.28, root);
  bx(3.3, 0.34, 0.03, M.cloth, 0, -0.17, 0, val);
  bx(3.34, 0.06, 0.04, M.gold, 0, -0.02, 0, val);
  bx(3.34, 0.06, 0.04, M.gold, 0, -0.33, 0, val);
  const emV = serpentEmblem(M, 1.7);
  emV.position.set(0, -0.17, 0.03);
  val.add(emV);
  parts.banners.push({ pivot: val, phase: 0.9 });
  // ---------- comptoir ----------
  bx(2.3, 0.1, 0.7, M.woodL, 0, 0.95, 0.75, root);
  for (const sx of [-1, 1]) bx(0.1, 0.9, 0.6, M.woodD, sx * 1.05, 0.45, 0.75, root);
  bx(2.2, 0.5, 0.06, M.wood, 0, 0.6, 1.08, root);
  // ---------- fourrures suspendues sous l'auvent ----------
  for (const [fx, fm, ph] of [[-1.0, M.fur, 0.2], [-0.35, M.furD, 0.9], [0.35, M.furG, 1.7], [1.0, M.fur, 2.4]]) {
    const p = grp(fx, 2.0, -0.75, root);
    bx(0.3, 0.55, 0.05, fm, 0, -0.28, 0, p);
    parts.furs.push({ pivot: p, phase: ph });
  }
  // ---------- ballots de fourrures sur le comptoir ----------
  for (const [bx2, bz2, bm] of [[-0.7, 0.75, M.fur], [0.0, 0.8, M.furD], [0.75, 0.7, M.furG]]) {
    const b = sp(0.17, bm, bx2, 1.12, bz2, root, 7);
    b.scale.set(1.2, 0.75, 0.9);
  }
  // ---------- balance ----------
  const bal = grp(0.85, 1.0, 0.72, root);
  cy(0.03, 0.04, 0.5, 5, M.goldD, 0, 0.25, 0, bal);
  bx(0.5, 0.04, 0.04, M.goldD, 0, 0.5, 0, bal);
  for (const sx of [-1, 1]) {
    cy(0.008, 0.008, 0.18, 4, M.rope, sx * 0.22, 0.4, 0, bal);
    cy(0.09, 0.07, 0.03, 8, M.gold, sx * 0.22, 0.3, 0, bal);
  }
  // ---------- pièce d'or (hook ud.coin — rotation z par entities.js) ----------
  const coin = cy(0.13, 0.13, 0.035, 12, M.gold, -0.85, 1.06, 0.72, root);
  coin.rotation.x = Math.PI / 2;
  root.userData.coin = coin;
  parts.coin = coin;
  // ---------- coffre ferré ----------
  const chest = grp(-1.25, 0, 1.35, root);
  chest.rotation.y = 0.3;
  bx(0.5, 0.3, 0.34, M.woodD, 0, 0.15, 0, chest);
  const lid = bx(0.52, 0.12, 0.36, M.wood, 0, 0.36, 0, chest);
  lid.rotation.x = -0.25;
  for (const sx of [-1, 1]) bx(0.05, 0.34, 0.38, M.goldD, sx * 0.18, 0.18, 0, chest);
  bx(0.08, 0.1, 0.05, M.gold, 0, 0.22, 0.18, chest);
  // ---------- banc + fourrure ----------
  bx(0.9, 0.08, 0.3, M.wood, 1.15, 0.42, 1.3, root);
  for (const sx of [-1, 1]) bx(0.08, 0.4, 0.26, M.woodD, 1.15 + sx * 0.35, 0.2, 1.3, root);
  const bp = bx(0.7, 0.06, 0.26, M.fur, 1.15, 0.49, 1.3, root);
  bp.rotation.y = 0.1;
  // ---------- enseigne suspendue ----------
  const sign = grp(-1.45, 2.0, 1.1, root);
  for (const sx of [-1, 1]) cy(0.008, 0.008, 0.25, 4, M.rope, sx * 0.16, -0.12, 0, sign);
  bx(0.44, 0.3, 0.04, M.woodD, 0, -0.38, 0, sign);
  const emS = serpentEmblem(M, 1.2);
  emS.position.set(0, -0.38, 0.03);
  sign.add(emS);
  parts.banners.push({ pivot: sign, phase: 2.2 });
  // ---------- tonneau + caisse ----------
  barrel(root, 1.5, 0, -1.3, M, 0.8);
  crate(root, -1.5, 0, -1.35, M, 0.7, 0.5);

  const fit = Math.min(1, (w - 0.3) / 3.4, (d - 0.3) / 3.2);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animBanners(parts, time, idOff);
    for (const f of parts.furs) f.pivot.rotation.x = Math.sin(time * 1.6 + f.phase + idOff) * 0.07;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// SALLE DES GUERRIERS (warrior_hall, J34) — hp 900, aura morale,
// trains la levée. Grande salle à pignon orné de haches croisées,
// bannières teamCol flanquant la porte, boucliers de façade et appuyés,
// braseros (parts.fires), râtelier de lances, billot d'entraînement.
// Emprise dessin ~5,7 × 5,7 m (w=6, d=6).
// =====================================================================
export function buildWarriorHall(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], fires: [] };

  // ---------- fondation + rocks ----------
  bx(4.8, 0.3, 5.0, M.stoneD, 0, 0.15, 0, root);
  bx(4.4, 0.12, 4.6, M.stone, 0, 0.36, 0, root);
  for (const [rx, rz, rr] of [[-2.5, 1.8, 0.28], [2.5, 1.5, 0.26], [-2.55, -1.6, 0.28],
    [2.5, -1.9, 0.24], [0.4, 2.6, 0.22], [-1.4, -2.6, 0.24]]) {
    const r = sp(rr, M.stone, rx, 0.16, rz, root, 7);
    r.scale.y = 0.55;
  }
  const Y0 = 0.42;
  // ---------- murs + poteaux + lattes ----------
  bx(3.8, 1.9, 4.4, M.wood, 0, Y0 + 0.95, -0.1, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.12, 0.14, 2.0, 6, M.woodD, sx * 1.85, Y0 + 1.0, -0.1 + sz * 2.15, root);
  for (const sz of [-1, 1]) for (let i = 0; i < 3; i++)
    bx(3.84, 0.05, 0.06, M.woodD, 0, Y0 + 0.4 + i * 0.55, -0.1 + sz * 2.21, root);
  // ---------- toit à deux pans (faîtage le long de Z) ----------
  const roofY = Y0 + 1.9;
  const slopeLen = Math.sqrt(2.2 * 2.2 + 1.5 * 1.5);
  const ang = Math.atan2(1.5, 2.2);
  for (const sx of [-1, 1]) {
    const slope = bx(slopeLen, 0.1, 5.2, M.roof, sx * 1.1, roofY + 0.75, -0.1, root);
    slope.rotation.z = -sx * ang;
    for (let i = 0; i < 3; i++)
      bx(slopeLen * 0.95, 0.03, 0.09, M.frost, 0, 0.065, -1.7 + i * 1.7, slope);
  }
  const ridge = cy(0.08, 0.08, 5.3, 6, M.roofL, 0, roofY + 1.53, -0.1, root);
  ridge.rotation.x = Math.PI / 2;
  for (const sz of [-1, 1]) {
    bx(3.4, 0.45, 0.1, M.woodD, 0, roofY + 0.22, -0.1 + sz * 2.21, root);
    bx(2.2, 0.45, 0.1, M.woodD, 0, roofY + 0.67, -0.1 + sz * 2.21, root);
    bx(1.0, 0.45, 0.1, M.woodD, 0, roofY + 1.12, -0.1 + sz * 2.21, root);
  }
  // ---------- emblème : haches croisées sur le pignon +Z ----------
  const emG = grp(0, roofY + 0.75, 2.14, root);
  bx(1.1, 0.7, 0.06, M.woodD, 0, 0, -0.02, emG);
  for (const sx of [-1, 1]) {
    const ax = grp(0, 0, 0.03, emG);
    ax.rotation.z = sx * 0.6;
    cy(0.03, 0.03, 0.75, 5, M.woodL, 0, 0, 0, ax);
    bx(0.2, 0.14, 0.05, M.metal, 0, 0.3, 0, ax);
  }
  // ---------- porte + lueur + marches (façade +Z) ----------
  bx(1.0, 1.4, 0.1, M.recess, 0, Y0 + 0.7, 2.11, root);
  bx(0.8, 1.2, 0.05, M.emberGlow, 0, Y0 + 0.62, 2.14, root);
  for (const sx of [-1, 1]) bx(0.14, 1.4, 0.14, M.woodD, sx * 0.57, Y0 + 0.7, 2.13, root);
  bx(1.3, 0.14, 0.16, M.woodD, 0, Y0 + 1.47, 2.13, root);
  bx(1.5, 0.14, 0.45, M.stone, 0, 0.07, 2.4, root);
  bx(1.3, 0.14, 0.3, M.stone, 0, 0.21, 2.28, root);
  // ---------- bannières flanquant la porte ----------
  parts.banners.push(vikingBanner(root, -1.75, 0, 2.35, 2.6, 0.5, 1.0, M, 0.4, 0.15));
  parts.banners.push(vikingBanner(root, 1.75, 0, 2.35, 2.6, 0.5, 1.0, M, 1.9, -0.15));
  // ---------- boucliers de façade + appuyés au sol ----------
  for (let i = 0; i < 4; i++) {
    const sx = i < 2 ? -1 : 1;
    roundShield(root, sx * (0.95 + (i % 2) * 0.55), Y0 + 1.05, 2.13, 0, 0.27,
      i % 2 === 0 ? M.cloth : M.gold, M);
  }
  for (const [sx, sz2] of [[-2.1, 1.9], [2.15, 1.75]]) {
    const sh = roundShield(root, sx, 0.3, sz2, 0.2 * sx, 0.3, M.cloth, M);
    sh.rotation.x = -0.35;
  }
  // ---------- braseros (parts.fires — animés par le rig) ----------
  for (const [bx2, ph] of [[-1.15, 0.3], [1.15, 1.4]]) {
    const br = brazier(root, bx2, 0, 2.55, M, 1.0);
    parts.fires.push({ pivot: br.fire, phase: ph });
  }
  // ---------- râtelier de lances ----------
  const rack = grp(-2.3, 0, 0.9, root);
  rack.rotation.y = 0.5;
  for (const sx of [-1, 1]) cy(0.04, 0.05, 1.2, 5, M.woodD, sx * 0.35, 0.6, 0, rack);
  bx(0.8, 0.06, 0.08, M.woodD, 0, 1.15, 0, rack);
  for (let i = 0; i < 4; i++) {
    const sp2 = cy(0.018, 0.022, 1.7, 4, M.woodL, -0.27 + i * 0.18, 0.85, 0.06, rack);
    sp2.rotation.x = -0.25;
    cn(0.03, 0.12, 4, M.iron, -0.27 + i * 0.18, 1.72, -0.15, rack);
  }
  // ---------- billot d'entraînement + hache ----------
  cy(0.24, 0.28, 0.4, 7, M.woodD, 2.3, 0.2, 1.5, root);
  const ax2 = grp(2.3, 0.4, 1.5, root);
  ax2.rotation.z = 0.4;
  cy(0.025, 0.03, 0.55, 5, M.wood, 0, 0.28, 0, ax2);
  bx(0.16, 0.11, 0.05, M.iron, 0, 0.53, 0, ax2);
  // ---------- fumée du faîtage ----------
  parts.smoke = smokeSet(root, 0.5, roofY + 1.7, -1.0, 3, M);

  const fit = Math.min(1, (w - 0.3) / 5.7, (d - 0.3) / 5.7);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animBanners(parts, time, idOff);
    animFires(parts, time, idOff, builtK);
    animSmoke(parts.smoke, time, idOff, builtK);
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// TOUR DE GUET (watchtower, J35) — hp 700, def.attack (portée 16),
// vision 22. Tour de bois contreventée sur socle de pierres, échelle,
// plateforme à garde-corps, toit de bardeaux, brasero (parts.fires),
// bannières suspendues, corne de guet. Silhouette haute (~6,6 m).
// Emprise dessin ~3,7 × 3,7 m (w=4, d=4).
// =====================================================================
export function buildWatchtower(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], fires: [] };

  // ---------- socle de pierres ----------
  cy(1.35, 1.5, 0.3, 8, M.stoneD, 0, 0.15, 0, root);
  for (const [rx, rz, rr] of [[-1.5, 0.9, 0.3], [1.5, 0.7, 0.28], [-1.4, -1.0, 0.26],
    [1.45, -0.9, 0.3], [0.2, 1.55, 0.24], [-0.3, -1.55, 0.26]]) {
    const r = sp(rr, M.stone, rx, 0.14, rz, root, 7);
    r.scale.y = 0.55;
  }
  // ---------- 4 jambes évasées + croix de contreventement ----------
  const TOP = 4.4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    tube(sx * 1.15, 0.25, sz * 1.15, sx * 0.72, TOP, sz * 0.72, 0.1, M.woodD, root, 6);
  for (const [y0, y1] of [[0.6, 2.2], [2.4, 4.0]]) {
    const t0 = (y0 - 0.25) / (TOP - 0.25), t1 = (y1 - 0.25) / (TOP - 0.25);
    const w0 = 1.15 + (0.72 - 1.15) * t0, w1 = 1.15 + (0.72 - 1.15) * t1;
    for (const sz of [-1, 1]) {
      tube(-w0, y0, sz * w0, w1, y1, sz * w1, 0.045, M.wood, root, 4);
      tube(w0, y0, sz * w0, -w1, y1, sz * w1, 0.045, M.wood, root, 4);
    }
    for (const sx of [-1, 1]) {
      tube(sx * w0, y0, -w0, sx * w1, y1, w1, 0.045, M.wood, root, 4);
      tube(sx * w0, y0, w0, sx * w1, y1, -w1, 0.045, M.wood, root, 4);
    }
  }
  // ---------- plateforme + garde-corps ----------
  bx(2.3, 0.14, 2.3, M.wood, 0, TOP + 0.07, 0, root);
  for (let i = -1; i <= 1; i++) bx(2.32, 0.03, 0.07, M.woodD, 0, TOP + 0.15, i * 0.75, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.05, 0.06, 0.75, 5, M.woodD, sx * 1.05, TOP + 0.5, sz * 1.05, root);
  for (const sz of [-1, 1]) bx(2.2, 0.07, 0.07, M.woodD, 0, TOP + 0.85, sz * 1.05, root);
  for (const sx of [-1, 1]) bx(0.07, 0.07, 2.2, M.woodD, sx * 1.05, TOP + 0.85, 0, root);
  // ---------- échelle (face +Z) ----------
  for (const sx of [-1, 1]) {
    const rail = cy(0.035, 0.04, TOP + 0.3, 5, M.wood, sx * 0.28, (TOP + 0.3) / 2 - 0.1, 1.28, root);
    rail.rotation.x = -0.1;
  }
  for (let i = 0; i < 7; i++) {
    const rung = cy(0.025, 0.025, 0.56, 4, M.woodD, 0, 0.5 + i * 0.6, 1.25 - i * 0.07, root);
    rung.rotation.z = Math.PI / 2;
  }
  // ---------- toit de bardeaux sur potelets ----------
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.05, 0.06, 0.9, 5, M.woodD, sx * 0.85, TOP + 0.6, sz * 0.85, root);
  const eave = cn(1.8, 0.12, 4, M.roofL, 0, TOP + 1.08, 0, root);
  eave.rotation.y = Math.PI / 4;
  const roofC = cn(1.75, 1.0, 4, M.roof, 0, TOP + 1.55, 0, root);
  roofC.rotation.y = Math.PI / 4;
  sp(0.06, M.gold, 0, TOP + 2.1, 0, root, 6);
  // ---------- brasero sur la plateforme ----------
  const br = brazier(root, 0, TOP + 0.14, -0.35, M, 0.85);
  parts.fires.push({ pivot: br.fire, phase: 0.6 });
  // ---------- bannières suspendues à la plateforme (face +Z) ----------
  parts.banners.push(wallBannerV(root, -0.75, TOP + 0.8, 1.12, 0, 0.36, 0.85, M, 0.7));
  parts.banners.push(wallBannerV(root, 0.75, TOP + 0.8, 1.12, 0, 0.36, 0.85, M, 2.0));
  // ---------- corne de guet ----------
  const horn = grp(1.0, TOP + 0.9, 0.6, root);
  horn.rotation.y = -0.6;
  tube(0, 0, 0, 0.35, -0.15, 0.1, 0.035, M.bone, horn, 5);
  const bell = cn(0.09, 0.22, 6, M.bone, 0.42, -0.2, 0.13, horn);
  bell.rotation.z = -1.2;
  parts.horn = horn;
  // ---------- boucliers accrochés ----------
  roundShield(root, -1.12, TOP + 0.45, -0.4, -Math.PI / 2, 0.26, M.cloth, M);
  roundShield(root, 1.12, TOP + 0.45, -0.5, Math.PI / 2, 0.26, M.gold, M);

  const fit = Math.min(1, (w - 0.3) / 3.7, (d - 0.3) / 3.7);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animBanners(parts, time, idOff);
    animFires(parts, time, idOff, builtK);
    if (parts.horn) parts.horn.rotation.z = Math.sin(time * 1.1 + idOff) * 0.08;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// SANCTUAIRE DES ASIR (shrine, J36) — hp 800, aura morale (rayon 12),
// trains volva/valkyrie. Sanctuaire OUVERT : dallage, pierres levées
// runiques à rubans bleus (parts.ribbons), autel à vasque de feu,
// arbre sacré (parts.canopy), torches (parts.fires), offrandes.
// Emprise dessin ~5,7 × 5,7 m (w=6, d=6).
// =====================================================================
export function buildShrine(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], fires: [], ribbons: [] };

  // ---------- dallage + rocks + touffes ----------
  bx(4.4, 0.16, 4.4, M.stone, 0, 0.08, 0, root);
  bx(3.6, 0.08, 3.6, M.stoneD, 0, 0.2, 0, root);
  for (const [rx, rz, rr] of [[-2.4, 1.6, 0.32], [2.4, 1.4, 0.3], [-2.5, -1.5, 0.3],
    [2.45, -1.7, 0.28], [-1.0, 2.5, 0.24], [1.2, 2.55, 0.26], [0.1, -2.5, 0.3]]) {
    const r = sp(rr, M.stone, rx, 0.14, rz, root, 7);
    r.scale.y = 0.5;
  }
  for (const [gx, gz] of [[-2.0, 2.1], [2.1, 2.0], [-2.2, -2.0], [2.0, -2.2]]) {
    const t = sp(0.3, M.moss, gx, 0.1, gz, root, 6);
    t.scale.y = 0.35;
  }
  // ---------- pierres levées runiques (demi-cercle arrière) ----------
  for (const [sx2, sz2, h, ry] of [[0, -1.6, 2.5, 0], [-1.6, -1.1, 1.9, 0.5], [1.6, -1.1, 1.9, -0.5]]) {
    const g = grp(sx2, 0.24, sz2, root);
    g.rotation.y = ry;
    const st = bx(0.62, h, 0.34, M.stoneD, 0, h / 2, 0, g);
    st.rotation.z = 0.04 * (sx2 >= 0 ? 1 : -1);
    bx(0.7, 0.14, 0.42, M.stone, 0, h + 0.05, 0, g);
    for (let i = 0; i < 3; i++)                                       // runes d'or
      bx(0.3, 0.05, 0.03, M.gold, 0, h * 0.3 + i * 0.28, 0.18, g);
    bx(0.05, h * 0.5, 0.03, M.gold, 0, h * 0.45, 0.18, g);
    const rib = grp(0, h * 0.72, 0, g);                               // ruban bleu noué
    bx(0.66, 0.09, 0.38, M.cloth, 0, 0, 0, rib);
    const tail = bx(0.1, 0.3, 0.03, M.cloth, 0.2, -0.18, 0.2, rib);
    tail.rotation.z = 0.3;
    parts.ribbons.push({ pivot: rib, phase: sx2 * 1.3 + 0.6 });
  }
  // ---------- autel central + vasque de feu ----------
  bx(1.3, 0.5, 0.9, M.stoneD, 0, 0.49, 0.7, root);
  bx(1.5, 0.12, 1.1, M.stone, 0, 0.8, 0.7, root);
  cy(0.3, 0.2, 0.18, 8, M.iron, 0, 0.95, 0.7, root);
  const fire = grp(0, 1.0, 0.7, root);
  cn(0.14, 0.32, 6, M.fire, 0, 0.14, 0, fire);
  cn(0.08, 0.2, 5, M.fireCore, 0, 0.1, 0, fire);
  sp(0.1, M.emberGlow, 0, 0.04, 0, fire, 6);
  parts.fires.push({ pivot: fire, phase: 0.5 });
  for (let i = 0; i < 3; i++)                                         // runes lumineuses
    bx(0.18, 0.05, 0.03, M.gold, -0.3 + i * 0.3, 0.5, 1.16, root);
  cy(0.07, 0.05, 0.06, 8, M.goldD, -0.45, 0.9, 0.55, root);           // offrandes
  cy(0.07, 0.05, 0.06, 8, M.goldD, 0.45, 0.9, 0.85, root);
  // ---------- arbre sacré ----------
  const tree = grp(-1.9, 0.24, 1.3, root);
  const trunk = cy(0.1, 0.16, 1.5, 6, M.woodD, 0, 0.75, 0, tree);
  trunk.rotation.z = 0.08;
  tube(0, 1.2, 0, 0.35, 1.7, 0.1, 0.05, M.woodD, tree, 5);
  tube(0, 1.3, 0, -0.3, 1.75, -0.08, 0.045, M.woodD, tree, 5);
  const canopy = grp(0, 1.85, 0, tree);
  sp(0.55, M.leaf, 0, 0.1, 0, canopy, 7);
  sp(0.4, M.leafD, 0.4, 0.0, 0.12, canopy, 7);
  sp(0.38, M.leaf, -0.38, 0.05, -0.1, canopy, 7);
  sp(0.3, M.leafD, 0.05, 0.35, -0.2, canopy, 6);
  canopy.scale.y = 0.8;
  parts.canopy = canopy;
  // ---------- torches ----------
  for (const [tx, tz, ph] of [[-1.05, 1.5, 1.2], [1.05, 1.5, 2.3]]) {
    cy(0.05, 0.07, 1.3, 5, M.woodD, tx, 0.89, tz, root);
    cy(0.12, 0.08, 0.14, 6, M.iron, tx, 1.6, tz, root);
    const tf = grp(tx, 1.66, tz, root);
    cn(0.07, 0.2, 5, M.fire, 0, 0.08, 0, tf);
    cn(0.04, 0.12, 4, M.fireCore, 0, 0.06, 0, tf);
    parts.fires.push({ pivot: tf, phase: ph });
  }
  // ---------- offrandes au sol + pierres bornes ----------
  const hornO = cn(0.05, 0.3, 5, M.bone, 0.9, 0.32, 1.6, root);
  hornO.rotation.z = 1.2;
  const bone = cy(0.03, 0.03, 0.3, 5, M.bone, -0.7, 0.27, 1.7, root);
  bone.rotation.z = Math.PI / 2 - 0.2;
  cy(0.1, 0.07, 0.08, 8, M.woodD, 0.2, 0.28, 1.75, root);
  for (const [bx2, bz2] of [[-1.9, 2.3], [1.9, 2.3], [-2.3, 0.4], [2.3, 0.4]]) {
    const b = bx(0.3, 0.35, 0.3, M.stoneD, bx2, 0.4, bz2, root);
    b.rotation.y = bx2 * 0.3;
  }

  const fit = Math.min(1, (w - 0.3) / 5.7, (d - 0.3) / 5.7);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animFires(parts, time, idOff, builtK);
    if (parts.canopy) {
      parts.canopy.rotation.z = Math.sin(time * 1.1 + idOff) * 0.03;
      parts.canopy.rotation.x = Math.sin(time * 0.9 + idOff * 1.3) * 0.02;
    }
    for (const r of parts.ribbons) r.pivot.rotation.z = Math.sin(time * 1.7 + r.phase + idOff) * 0.06;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// CACHE D'EMBUSCADE (ambush_cache, J37) — hp 400, aura stealth (rayon 7).
// Terrier CAMOUFLÉ : buttes de terre/mousse, branchages croisés et
// touffes de sapin, entrée sombre, toile de jute, contenu à peine
// visible. AUCUNE couleur d'équipe, AUCUN feu, AUCUNE fumée.
// Emprise dessin ~3,8 × 3,6 m (w=4, d=4).
// =====================================================================
export function buildAmbushCache(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };

  // ---------- buttes de terre/mousse ----------
  const m1 = sp(1.35, M.earth, 0, 0.42, -0.55, root, 8);
  m1.scale.set(1.05, 0.52, 0.95);
  const m2 = sp(0.8, M.moss, -1.0, 0.25, -0.2, root, 7);
  m2.scale.set(1.0, 0.5, 0.9);
  const m3 = sp(0.75, M.mossD, 1.05, 0.22, -0.35, root, 7);
  m3.scale.set(1.0, 0.45, 0.9);
  // ---------- entrée sombre (face +Z) ----------
  bx(0.85, 0.6, 0.4, M.recess, 0, 0.3, 0.35, root);
  for (const sx of [-1, 1]) {
    const post = cy(0.06, 0.07, 0.7, 5, M.woodD, sx * 0.5, 0.35, 0.5, root);
    post.rotation.z = sx * 0.15;
  }
  const lintel = cy(0.05, 0.05, 1.1, 5, M.woodD, 0, 0.68, 0.48, root);
  lintel.rotation.z = Math.PI / 2;
  // ---------- branchages de camouflage ----------
  const brush = grp(0, 0, 0, root);
  for (const [ax, ay, az, bx2, by2, bz2] of [
    [-1.3, 0.15, 0.6, 1.2, 0.75, -0.4], [1.25, 0.12, 0.55, -1.1, 0.7, -0.5],
    [-0.9, 0.5, -1.2, 0.8, 0.95, 0.3], [0.95, 0.45, -1.15, -0.7, 0.9, 0.35],
    [-1.5, 0.1, -0.6, 0.9, 0.6, -1.0], [1.45, 0.1, -0.7, -0.85, 0.55, -1.05],
    [-0.4, 0.75, -0.9, 0.5, 1.0, 0.5], [0.45, 0.7, -0.95, -0.45, 0.95, 0.45],
    [-1.1, 0.3, 1.0, 0.6, 0.55, 0.2], [1.05, 0.28, 0.95, -0.55, 0.5, 0.25],
  ]) tube(ax, ay, az, bx2, by2, bz2, 0.035, M.woodD, brush, 4);
  for (const [cx2, cy2, cz2, s2] of [[-0.8, 0.85, -0.5, 1.0], [0.75, 0.8, -0.6, 0.9],
    [0.1, 0.95, -0.9, 1.1], [-1.2, 0.5, 0.3, 0.8], [1.15, 0.48, 0.25, 0.85],
    [-0.3, 0.6, 0.55, 0.7], [0.35, 0.58, 0.5, 0.75]]) {
    const c = cn(0.16 * s2, 0.4 * s2, 5, M.leafD, cx2, cy2, cz2, brush);
    c.rotation.z = 0.4 * (cx2 >= 0 ? 1 : -1);
  }
  parts.brush = brush;
  // ---------- toile de jute ----------
  const jute = bx(0.9, 0.55, 0.03, M.net, -0.75, 0.42, 0.62, root);
  jute.rotation.y = 0.5; jute.rotation.z = 0.12;
  const jute2 = bx(0.7, 0.4, 0.03, M.net, 0.8, 0.35, 0.55, root);
  jute2.rotation.y = -0.4;
  // ---------- contenu à peine visible ----------
  crate(root, 0.15, 0.02, 0.1, M, 0.6, 0.3);
  for (let i = 0; i < 3; i++) {
    const sp3 = cy(0.015, 0.02, 1.0, 4, M.woodL, -0.25 + i * 0.12, 0.5, 0.05, root);
    sp3.rotation.x = -0.3;
    cn(0.025, 0.1, 4, M.iron, -0.25 + i * 0.12, 1.0, -0.1, root);
  }
  // ---------- rocks + fougères + collet ----------
  for (const [rx, rz, rr] of [[-1.6, 0.9, 0.26], [1.6, 0.8, 0.24], [-1.55, -1.2, 0.28],
    [1.5, -1.3, 0.26], [0.3, 1.5, 0.2]]) {
    const r = sp(rr, M.stone, rx, 0.12, rz, root, 7);
    r.scale.y = 0.5;
  }
  for (const [fx2, fz2] of [[-1.3, 1.3], [1.35, 1.2], [-1.7, -0.3], [1.7, -0.4]]) {
    const f = cn(0.12, 0.3, 5, M.leaf, fx2, 0.15, fz2, root);
    f.rotation.z = 0.3 * (fx2 >= 0 ? 1 : -1);
  }
  const snare = tor(0.1, 0.015, M.rope, 1.2, 0.03, 1.3, root);
  snare.rotation.x = Math.PI / 2;

  const fit = Math.min(1, (w - 0.3) / 3.8, (d - 0.3) / 3.6);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    // camouflage : frémissement TRÈS discret des branchages (pas de signe de vie)
    if (parts.brush) parts.brush.rotation.z = Math.sin(time * 0.8 + idOff) * 0.012;
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// SALLE DU JARL (jarl_hall, J38) — hp 1100, trains huskarl/berserkr/jarl.
// Grande salle du chef : paire de têtes de dragon croisées au pignon de
// façade (J38), grand portail sculpté à arche et serpent d'or, marche
// d'honneur, bannières teamCol murales flanquant le portail, boucliers,
// braseros (parts.fires), appendices latéraux, fumée de faîtage.
// Emprise dessin ~5,6 × 7,4 m (w=6, d=8).
// =====================================================================
export function buildJarlHall(ctx) {
  const { w = 6, d = 8 } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [], fires: [] };

  // ---------- fondation + rocks + marche d'honneur ----------
  bx(4.8, 0.35, 6.4, M.stoneD, 0, 0.175, -0.3, root);
  bx(4.4, 0.12, 6.0, M.stone, 0, 0.41, -0.3, root);
  for (const [rx, rz, rr] of [[-2.45, 1.6, 0.28], [2.45, 1.4, 0.26], [-2.5, -1.8, 0.28],
    [2.45, -2.0, 0.24], [0.3, -3.4, 0.26], [-1.2, 2.9, 0.2]]) {
    const r = sp(rr, M.stone, rx, 0.16, rz, root, 7);
    r.scale.y = 0.55;
  }
  bx(2.8, 0.12, 0.5, M.stone, 0, 0.06, 3.35, root);
  bx(2.5, 0.12, 0.4, M.stone, 0, 0.18, 3.15, root);
  bx(2.2, 0.12, 0.35, M.stone, 0, 0.30, 2.98, root);
  const Y0 = 0.47;
  // ---------- grande salle : murs, poteaux, lattes ----------
  bx(4.2, 2.3, 5.6, M.wood, 0, Y0 + 1.15, -0.3, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.13, 0.15, 2.4, 6, M.woodD, sx * 2.05, Y0 + 1.2, -0.3 + sz * 2.75, root);
  for (const sz of [-1, 1])
    bx(4.24, 0.05, 0.06, M.woodD, 0, Y0 + 0.9, -0.3 + sz * 2.81, root);
  for (const sx of [-1, 1])
    bx(0.06, 0.05, 5.64, M.woodD, sx * 2.11, Y0 + 0.9, -0.3, root);
  // poteaux sculptés de façade (anneau d'or)
  for (const sx of [-1, 1]) {
    cy(0.1, 0.12, 2.3, 6, M.woodD, sx * 1.35, Y0 + 1.15, 2.52, root);
    const ring = tor(0.11, 0.02, M.gold, sx * 1.35, Y0 + 1.7, 2.52, root);
    ring.rotation.x = Math.PI / 2;
  }
  // ---------- toit à deux pans (faîtage le long de Z) ----------
  const roofY = Y0 + 2.3;
  const slopeLen = Math.sqrt(2.45 * 2.45 + 1.7 * 1.7);
  const ang = Math.atan2(1.7, 2.45);
  for (const sx of [-1, 1]) {
    const slope = bx(slopeLen, 0.11, 6.4, M.roof, sx * 1.225, roofY + 0.85, -0.3, root);
    slope.rotation.z = -sx * ang;
    for (let i = 0; i < 2; i++)
      bx(slopeLen * 0.95, 0.03, 0.1, M.frost, 0, 0.07, -1.6 + i * 3.2, slope);
  }
  const ridge = cy(0.09, 0.09, 6.5, 6, M.roofL, 0, roofY + 1.73, -0.3, root);
  ridge.rotation.x = Math.PI / 2;
  // pignons à claire-voie + sablières à liseré d'or
  for (const sz of [-1, 1]) {
    bx(3.8, 0.5, 0.1, M.woodD, 0, roofY + 0.25, -0.3 + sz * 2.81, root);
    bx(2.5, 0.5, 0.1, M.woodD, 0, roofY + 0.85, -0.3 + sz * 2.81, root);
    bx(1.2, 0.55, 0.1, M.woodD, 0, roofY + 1.3, -0.3 + sz * 2.81, root);
    for (const sx of [-1, 1]) {
      const bb = bx(slopeLen, 0.16, 0.07, M.woodD, sx * 1.225, roofY + 0.85, -0.3 + sz * 3.18, root);
      bb.rotation.z = -sx * ang;
      bx(slopeLen * 0.96, 0.04, 0.08, M.gold, 0, 0.1, 0, bb);
    }
  }
  // ---------- têtes de dragon croisées au pignon de façade (J38) ----------
  for (const sx of [-1, 1]) {
    const h = dragonHead(root, sx * 0.16, roofY + 1.85, 2.75, 0.85, 0, M);
    h.rotation.z = -sx * 0.45;
  }
  // ---------- grand portail sculpté (face +Z) ----------
  bx(1.3, 1.7, 0.12, M.recess, 0, Y0 + 0.85, 2.52, root);
  for (const sx of [-1, 1]) {
    bx(0.6, 1.6, 0.08, M.woodD, sx * 0.32, Y0 + 0.8, 2.56, root);
    sp(0.03, M.gold, sx * 0.32, Y0 + 0.8, 2.61, root, 6);
  }
  tor(0.72, 0.09, M.woodD, 0, Y0 + 1.7, 2.54, root, Math.PI);        // arche
  bx(0.18, 0.22, 0.14, M.goldD, 0, Y0 + 2.42, 2.56, root);           // claveau
  for (const sx of [-1, 1]) bx(0.16, 1.7, 0.14, M.woodD, sx * 0.74, Y0 + 0.85, 2.54, root);
  bx(1.9, 0.3, 0.16, M.woodD, 0, Y0 + 2.62, 2.54, root);             // linteau
  const emG = serpentEmblem(M, 1.6);
  emG.position.set(0, Y0 + 2.62, 2.64);
  root.add(emG);
  // ---------- bannières murales flanquant le portail (J38) ----------
  parts.banners.push(wallBannerV(root, -1.7, Y0 + 2.0, 2.53, 0, 0.5, 1.1, M, 0.5));
  parts.banners.push(wallBannerV(root, 1.7, Y0 + 2.0, 2.53, 0, 0.5, 1.1, M, 1.8));
  // ---------- boucliers de façade ----------
  for (let i = 0; i < 4; i++) {
    const sx = i < 2 ? -1 : 1;
    roundShield(root, sx * (0.95 + (i % 2) * 0.5), Y0 + 1.2, 2.53, 0, 0.28,
      i % 2 === 0 ? M.cloth : M.gold, M);
  }
  // ---------- braseros au sommet des marches ----------
  for (const [bx2, ph] of [[-1.6, 0.4], [1.6, 1.5]]) {
    const br = brazier(root, bx2, 0.36, 2.9, M, 1.05);
    parts.fires.push({ pivot: br.fire, phase: ph });
  }
  // ---------- appendices latéraux ----------
  for (const sx of [-1, 1]) {
    const ax = sx * 2.3;
    for (const sz of [-1, 1]) cy(0.06, 0.07, 1.6, 5, M.woodD, ax, 0.8, -0.3 + sz * 1.6, root);
    const lean = bx(1.0, 0.08, 3.6, M.roof, ax, 1.72, -0.3, root);
    lean.rotation.z = sx * 0.3;
  }
  // ---------- fumée de faîtage ----------
  parts.smoke = smokeSet(root, 0, roofY + 1.9, -0.8, 5, M);

  const fit = Math.min(1, (w - 0.3) / 5.6, (d - 0.3) / 7.4);
  if (fit < 1) root.scale.setScalar(fit);

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    const builtK = builtKOf(e);
    animBanners(parts, time, idOff);
    animFires(parts, time, idOff, builtK);
    animSmoke(parts.smoke, time, idOff, builtK);
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// PALISSADE (palisade, J39) — hp 400, tag 'wall', segment de 1 tuile.
// Pieux taillés en pointe + traverses ligaturées + contre-fiches +
// torchis + bannière de clan. CONTRAT DE DESTRUCTION préservé :
//   - userData.damageParts : pieux/traverses/bannière taggés damageTier
//     (1 = traverse haute + ligatures + bannière → disparaît sous 75 % hp ;
//      2 = pieux centraux + traverse basse → sous 50 % ;
//      3 = pieux de bord + contre-fiches → sous 25 %) ;
//   - userData.wallBody : corps en torchis (mesh.userData.wallBody = true) ;
//     matériau CLONÉ dédié car entities.js assombrit sa couleur aux dégâts ;
//   - userData.wallDebris : 3 débris cachés (visible = false, debrisTier 2/3).
// PAS de mise à l'échelle défensive : les segments doivent couvrir toute la
// tuile (2 m) pour se connecter entre eux.
// =====================================================================
export function buildPalisade(ctx) {
  const { mat, pal } = ctx;
  const M = vikingMats(ctx);
  const root = new THREE.Group();
  const parts = { flags: [], banners: [] };
  const damageParts = [];

  // ---------- corps : torchis (wallBody, matériau cloné dédié) ----------
  const bodyMat = mat(derive(pal.stone, 0.92), { roughness: 1 }).clone();
  const body = bx(1.84, 0.95, 0.4, bodyMat, 0, 0.475, 0, root);
  body.userData.wallBody = true;
  root.userData.wallBody = body;
  // ---------- pieux taillés en pointe (7, du centre vers les bords) ----------
  for (let i = 0; i < 7; i++) {
    const x = -0.84 + i * 0.28;
    const h = 1.9 + (i === 3 ? 0.35 : (i % 2) * 0.15);
    const tier = Math.abs(i - 3) <= 1 ? 2 : 3;
    const pile = cy(0.1, 0.12, h, 6, i % 2 ? M.wood : M.woodD, x, h / 2, 0, root);
    pile.userData.damageTier = tier;
    const tip = cn(0.11, 0.3, 6, M.woodL, x, h + 0.15, 0, root);
    tip.userData.damageTier = tier;
    damageParts.push(pile, tip);
  }
  // ---------- traverses ligaturées ----------
  const railTop = bx(1.92, 0.13, 0.09, M.woodD, 0, 1.72, 0.24, root);
  railTop.userData.damageTier = 1;
  damageParts.push(railTop);
  const railLow = bx(1.92, 0.12, 0.09, M.woodD, 0, 0.85, 0.24, root);
  railLow.userData.damageTier = 2;
  damageParts.push(railLow);
  for (const sx of [-1, 1]) {
    const lig = tor(0.09, 0.02, M.rope, sx * 0.8, 1.72, 0.24, root);
    lig.userData.damageTier = 1;
    damageParts.push(lig);
  }
  // ---------- contre-fiches diagonales (bords, tier 3) ----------
  for (const sx of [-1, 1]) {
    const br = tube(sx * 0.88, 0.05, 0.62, sx * 0.8, 1.6, 0.18, 0.06, M.woodD, root, 5);
    br.userData.damageTier = 3;
    damageParts.push(br);
  }
  // ---------- bannière de clan (tier 1 — disparaît avec la traverse haute) ----------
  const ban = grp(0, 1.66, 0.3, root);
  const cloth = bx(0.34, 0.55, 0.03, M.cloth, 0, -0.3, 0, ban);
  cloth.userData.damageTier = 1;
  const band = bx(0.38, 0.06, 0.04, M.gold, 0, -0.06, 0, ban);
  band.userData.damageTier = 1;
  const em = serpentEmblem(M, 0.9);
  em.position.set(0, -0.32, 0.03);
  ban.add(em);
  em.traverse((o) => { if (o.isMesh) o.userData.damageTier = 1; });
  damageParts.push(cloth, band);
  em.traverse((o) => { if (o.isMesh) damageParts.push(o); });
  parts.banners.push({ pivot: ban, phase: 0.8 });
  root.userData.damageParts = damageParts;
  // ---------- débris cachés (révélés par entities.js sous les seuils) ----------
  const debris = [];
  for (let i = 0; i < 3; i++) {
    let dbr;
    if (i < 2) {
      dbr = cy(0.07, 0.08, 0.4, 5, M.woodD, (i - 0.5) * 0.5, 0.08, 0.45 + i * 0.1, null);
      dbr.rotation.z = Math.PI / 2 + i * 0.3;
    } else {
      dbr = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), bodyMat);
      dbr.position.set(0.3, 0.1, -0.4);
      dbr.castShadow = true;
      dbr.receiveShadow = true;
    }
    dbr.visible = false;
    dbr.userData.debrisTier = i < 2 ? 2 : 3;
    root.add(dbr);
    debris.push(dbr);
  }
  root.userData.wallDebris = debris;
  // ---------- rocks de pied ----------
  for (const [rx, rz] of [[-0.85, 0.35], [0.85, -0.3]]) {
    const r = sp(0.14, M.stone, rx, 0.07, rz, root, 6);
    r.scale.y = 0.5;
  }

  function animate(rec, e, dt, time) {
    const idOff = ((e && e.id) || 0) * 0.37;
    animBanners(parts, time, idOff);
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// TABLE EXPORTÉE — couvre EXACTEMENT les 13 defId de data/factions/vikings.json
// (lookup intégrateur : TABLES[b.factionId][def.id]).
// =====================================================================
export const VikingBuildingBuilders = {
  great_nef: buildGreatNef,
  longhouse: buildLonghouse,
  fishing_hut: buildFishingHut,
  hunting_lodge: buildHuntingLodge,
  lumber_camp: buildLumberCamp,
  bloomery: buildBloomery,
  fur_trade_post: buildFurTradePost,
  warrior_hall: buildWarriorHall,
  watchtower: buildWatchtower,
  shrine: buildShrine,
  ambush_cache: buildAmbushCache,
  jarl_hall: buildJarlHall,
  palisade: buildPalisade,
};


