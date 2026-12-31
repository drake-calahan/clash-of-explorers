// buildings-empire.js — Bâtiments de la faction Empire Céleste (phase 4, lot 3) :
// 12 builders dédiés au niveau de détail de anchorBuildings.js (laque cinnabre #b03a2e,
// or #e6c35c, toits de tuiles noires à coins relevés, pierre grise, bannières au soleil
// doré aux couleurs d'équipe teamCol). Références art (planches 3×3, case row/col) :
//   - pagoda              E2.png row 2 col 3 (E26) : pagode des registres, 4 niveaux de
//                         toits recourbés laque/or, socle de pierre à balustrade blanche,
//                         escalier central, lanternes, nobori au soleil.
//   - rice_paddy          E2.png row 3 col 1 (E27) : rizière en terrasses inondées,
//                         diguettes, plants en rangs, cabane de gardien sur pilotis.
//   - conscript_barracks  E2.png row 3 col 2 (E28) : caserne sobre, colonnes laquées,
//                         panels crème, toit tuiles à faîtage d'or, rateliers de lances,
//                         nobori teamCol.
//   - archery_range       E2.png row 3 col 3 (E29) : champ de tir, butte de paille à
//                         cibles concentriques, abri de chaume, grands nobori, clôture.
//   - engineering_academy E3.png row 1 col 1 (E31) : académie, hall à toit à 4 pans,
//                         bannière soleil, grue en bois animée, sphère armillaire
//                         dorée rotative, tables de dessin avec plans.
//   - imperial_foundry    E3.png row 1 col 2 (E32) : fonderie, haut-fourneaux en pierre
//                         à bandes d'or, gueules émissives (ud.ember), fumée animée,
//                         rigole de métal en fusion vers le creuset.
//   - imperial_mint       E3.png row 1 col 3 (E33) : hôtel des monnaies laque/or à
//                         colonnes, grand soleil doré au fronton, presse à monnaie,
//                         balance, paniers de pièces (ud.coin), lions de pierre.
//   - supply_post         E3.png row 2 col 1 (E34) : poste de ravitaillement, grande
//                         tente rouge au soleil d'or, petite tente, charrette de
//                         balles de riz, dépôt couvert, nobori teamCol (aura supply).
//   - warehouse           E3.png row 2 col 2 (E35) : entrepôt à étage de pierre +
//                         niveau laqué crème, grand toit à 4 pans orné d'or, porte
//                         centrale, balles de riz empilées, bannières murales.
//   - siege_workshop      E3.png row 2 col 3 (E36) : atelier de siège en bois, toit
//                         tuiles, bannière soleil, grande grue à roue animée,
//                         trébuchet en construction, madriers, roues de rechange.
//   - dojo_temple         E3.png row 3 col 1 (E37) : dojo-temple héroïque sur
//                         plateforme de pierre, grand escalier à balustres blancs,
//                         double toit à coins relevés dorés, bannière soleil centrale,
//                         lions gardiens, érables rouges, brûle-encens fumant.
//   - watchtower          E3.png row 3 col 2 (E38) : tour de guet carrée en pierre
//                         (def.attack), galerie laquée sommitale à cloche, toit pagode
//                         à finial d'or, bannières soleil, brasero (ud.ember), nobori.
//
// CONTRAT BUILDER (câblé par l'intégrateur dans createBuildingMesh — ce fichier ne
// modifie ni meshFactory.js ni entities.js) :
//   buildXxx(ctx) → { group, parts, rig } avec ctx = { game, b, def, mat, pal, teamCol, w, d }.
//   w = min(footprint.w * 2, 10), d = min(footprint.h * 2, 10) (tuile = 2 m) : dimensions
//   MAXIMALES en mètres. Chaque bâtiment tient dans w × d (débords de toit/enseignes
//   légers, vérifiés par tools/smoke-buildings-empire.mjs, seuil 20 %).
//   - group : THREE.Group racine, origine au CENTRE de l'empreinte au sol (y = 0 au
//     sol), +Z = façade principale (entrée / escalier).
//   - parts : pivots animés — flags [{ pivot, cloth, phase }] (drapeaux au vent),
//     banners [{ pivot, phase }] (nobori / bannières murales), sways [{ pivot, phase,
//     amp, freq }] (lanternes, crochets, cloches, houppiers), smokes [{ puffs, ox, oy,
//     oz }] (fumée), spinners [{ obj, axis, speed }] (armillaire, roues), waters
//     [{ mesh, y0, phase }] (surfaces d'eau), embers [mesh] (lueurs de forge).
//   - rig : { animate(rec, e, dt, time) } — transforms UNIQUEMENT, sans état (fonction
//     de time + e.id), jamais de mutation de matériau partagé ni de l'entité de sim.
//   - hooks génériques entities.js posés sur le group racine : userData.ember
//     (fonderie, tour, dojo), userData.coin (monnaie). L'intégrateur les propage sur
//     le group externe comme parts/rig.
//
// Matériaux UNIQUEMENT via ctx.mat(hexNumber, opts?) (cache partagé — jamais mutés ;
// teintes dérivées via new THREE.Color(hex).multiplyScalar(k).getHex()). Import
// autorisé : uniquement le three vendorisé. Helpers de construction LOCAUX.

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
// Tube droit entre deux points (cordes, arêtes de toit, branches, pieds).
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
// Anneau (torus) — arches, anneaux, jantes. arc = Math.PI pour une anse.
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

// ---------- matériaux de faction (cache partagé ctx.mat — ne jamais les muter) ----------
// Identité Empire Céleste : laque cinnabre / or, tuiles noires, pierre grise.
function empireMats(ctx) {
  const { mat, pal, teamCol } = ctx;
  const lacquer = mat(pal.cloth, { roughness: 0.55 });                 // laque rouge
  const lacquerD = mat(new THREE.Color(pal.cloth).multiplyScalar(0.78).getHex(), { roughness: 0.6 });
  const gold = mat(pal.accent, { metalness: 0.85, roughness: 0.3 });   // or
  const goldD = mat(pal.metal, { metalness: 0.8, roughness: 0.4 });    // or sombre
  const tile = mat(pal.roof, { roughness: 0.8 });                      // tuiles noires
  const tileL = mat(new THREE.Color(pal.roof).multiplyScalar(1.7).getHex(), { roughness: 0.85 });
  const stoneL = mat(new THREE.Color(pal.stone).multiplyScalar(1.28).getHex(), { roughness: 0.95 });
  const stoneM = mat(pal.stone, { roughness: 0.95 });
  const stoneD = mat(new THREE.Color(pal.stone).multiplyScalar(0.72).getHex(), { roughness: 1 });
  const wood = mat(pal.wood, { roughness: 0.9 });
  const woodD = mat(pal.woodDark, { roughness: 0.95 });
  const plank = mat(new THREE.Color(pal.wood).multiplyScalar(1.25).getHex(), { roughness: 0.9 });
  const cream = mat(0xe8dcc8, { roughness: 0.85 });                    // panels clairs
  const white = mat(0xe8e8e0, { roughness: 0.8 });                     // balustrades
  const recess = mat(0x14100c, { roughness: 1 });                      // retraits sombres
  const iron = mat(0x3a3d42, { metalness: 0.7, roughness: 0.5 });
  const teamCloth = mat(teamCol.getHex(), { roughness: 0.9, side: THREE.DoubleSide });
  const sun = mat(pal.accent, { metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide });
  const sunDark = mat(pal.metal, { metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide });
  const straw = mat(0xc9b04a, { roughness: 1 });                       // chaume / paille
  const strawD = mat(0xa88a3a, { roughness: 1 });
  const earth = mat(0x6a5a3a, { roughness: 1 });
  const earthD = mat(0x54462e, { roughness: 1 });
  const water = mat(0x3a6a8a, { transparent: true, opacity: 0.8, roughness: 0.25 });
  const rice = mat(0x6abf4a, { roughness: 0.9 });
  const riceD = mat(0x4a9a3a, { roughness: 0.9 });
  const blossom = mat(0xe89ab0, { roughness: 0.9 });                   // fleurs de cerisier
  const blossomD = mat(0xd87a98, { roughness: 0.9 });
  const maple = mat(0xc94a2e, { roughness: 0.9 });                     // érable rouge
  const mapleD = mat(0xe07a3a, { roughness: 0.9 });
  const trunk = mat(0x5a4632, { roughness: 0.95 });
  const grass = mat(0x5a7a3a, { roughness: 1, flat: true });
  const rock = mat(0x8a8578, { roughness: 1, flat: true });
  const emberGlow = mat(0xff7a2a, { emissive: 0xff5a1a, emissiveIntensity: 2.2, roughness: 0.6 });
  const flame = mat(0xffa03a, { emissive: 0xff7a1a, emissiveIntensity: 2.5, roughness: 0.6 });
  const lanternGlow = mat(0xffd88a, { emissive: 0xffb84a, emissiveIntensity: 1.2, roughness: 0.6 });
  const lanternRed = mat(0xc93a2e, { emissive: 0x6a1a10, emissiveIntensity: 0.6, roughness: 0.6 });
  const smoke = mat(0x9a9a9a, { transparent: true, opacity: 0.32, roughness: 1 });
  const bronze = mat(0x6a5a3a, { metalness: 0.6, roughness: 0.5 });
  const bronzeD = mat(0x4a3f28, { metalness: 0.6, roughness: 0.55 });
  const blueprint = mat(0x3a5a8a, { roughness: 0.9 });
  const rope = mat(0xa08a5a, { roughness: 1 });
  const goldGlow = mat(pal.accent, { metalness: 0.6, roughness: 0.35, emissive: 0x6a4a00, emissiveIntensity: 0.7 });
  return { lacquer, lacquerD, gold, goldD, tile, tileL, stoneL, stoneM, stoneD, wood, woodD,
    plank, cream, white, recess, iron, teamCloth, sun, sunDark, straw, strawD, earth, earthD,
    water, rice, riceD, blossom, blossomD, maple, mapleD, trunk, grass, rock, emberGlow,
    flame, lanternGlow, lanternRed, smoke, bronze, bronzeD, blueprint, rope, goldGlow };
}

// ---------- helpers architecturaux Empire ----------
// Toit à 4 pans rectangulaire (signature Empire) : planche d'égout débordante à filet
// d'or + jupe évasée + pyramide sommitale, arêtes de hanche, coins relevés à perle
// d'or, ornements d'or au sommet, finial optionnel. Origine : centre de la base
// (y = 0 sous l'égout). w, d = côtés hors débord. M = { tile, tileL, gold, goldD }.
// opts : goldTrim (défaut true), finial, hipDetail ('full' = 2 segments par arête,
// 'simple' = 1), apexOrn (défaut true).
function hipRoofRect(w, d, h, M, opts = {}) {
  const g = new THREE.Group();
  const eW = w + 0.5, eD = d + 0.5;               // débord d'égout
  const hF = h * 0.42, hP = h * 0.58;             // hauteur jupe / pyramide
  const rx = eW / eD;                             // étirement x (rectangle)
  const rB = eD * 0.96 * Math.SQRT1_2;            // demi-diagonale à l'égout
  const topSide = Math.min(w, d) * 0.68;          // côté au raccord jupe/pyramide
  const rT = topSide * Math.SQRT1_2;
  bx(eW, 0.06, eD, M.tile, 0, 0.03, 0, g);        // planche d'égout
  if (opts.goldTrim !== false) {                  // filet d'or sous l'égout (4 côtés)
    bx(eW + 0.04, 0.025, 0.05, M.goldD, 0, -0.012, eD / 2, g);
    bx(eW + 0.04, 0.025, 0.05, M.goldD, 0, -0.012, -eD / 2, g);
    bx(0.05, 0.025, eD + 0.04, M.goldD, eW / 2, -0.012, 0, g);
    bx(0.05, 0.025, eD + 0.04, M.goldD, -eW / 2, -0.012, 0, g);
  }
  // jupe et pyramide : la rotation à 45° est sur l'enfant, l'étirement x sur le
  // groupe parent — ainsi l'échelle s'applique APRÈS la rotation (matrice T·R·S)
  // et le toit reste un vrai rectangle aligné sur les axes.
  const flarePivot = grp(0, 0, 0, g);
  flarePivot.scale.x = rx;
  const flare = cy(rT, rB, hF, 4, M.tile, 0, 0.06 + hF / 2, 0, flarePivot);
  flare.rotation.y = Math.PI / 4;                   // jupe évasée rectangulaire
  const pyrPivot = grp(0, 0, 0, g);
  pyrPivot.scale.x = rx;
  const pyr = cn(rT * 1.02, hP, 4, M.tile, 0, 0.06 + hF + hP / 2, 0, pyrPivot);
  pyr.rotation.y = Math.PI / 4;                     // pyramide sommitale rectangulaire
  const yJ = 0.06 + hF, yA = 0.06 + h;            // altitude raccord / apex
  const cJx = topSide * 0.5 * rx, cJz = topSide * 0.5;
  const cEx = eW * 0.48, cEz = eD * 0.48;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (opts.hipDetail === 'none') {
      // pas d'arête de hanche (toit secondaire)
    } else if (opts.hipDetail === 'simple') {
      tube(0, yA - 0.02, 0, sx * cEx, 0.07, sz * cEz, 0.03, M.tileL, g, 4);
    } else {
      tube(0, yA - 0.02, 0, sx * cJx, yJ, sz * cJz, 0.03, M.tileL, g, 4);
      tube(sx * cJx, yJ, sz * cJz, sx * cEx, 0.07, sz * cEz, 0.03, M.tileL, g, 4);
    }
    if (opts.corners === false) continue;
    // coin relevé : palette inclinée vers le haut + perle d'or à l'extrémité
    const corner = grp(sx * cEx, 0.08, sz * cEz, g);
    corner.rotation.y = Math.atan2(sx, sz);       // +Z local vers l'extérieur
    const tip = bx(0.3, 0.05, 0.09, M.tileL, 0, 0.05, 0.14, corner);
    tip.rotation.x = -0.5;
    if (opts.cornerPearls !== false) sp(0.038, M.gold, 0, 0.12, 0.27, corner, 6);
  }
  if (opts.apexOrn !== false) {                   // ornements d'or au sommet
    sp(0.07, M.gold, 0, yA + 0.03, 0, g, 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const orn = cn(0.03, 0.12, 5, M.gold, sx * 0.1, yA - 0.02, sz * 0.1, g);
      orn.rotation.z = sx * 0.5;
      orn.rotation.x = -sz * 0.5;
    }
  } else {
    sp(0.05, M.goldD, 0, yA + 0.02, 0, g, 6);
  }
  if (opts.finial) {                              // finial doré : perle + fleur + aiguille
    sp(0.08, M.gold, 0, yA + 0.08, 0, g, 8);
    cn(0.05, 0.14, 6, M.gold, 0, yA + 0.19, 0, g);
    sp(0.03, M.goldD, 0, yA + 0.28, 0, g, 6);
    cy(0.012, 0.012, 0.22, 4, M.goldD, 0, yA + 0.42, 0, g);
  }
  return g;
}
// Toit à deux pans (faîtage le long de X, pans vers ±Z) : tuiles noires + faîtage
// d'or à ornements relevés + pointes d'égout relevées aux 4 coins. Origine : centre
// de la base (y = 0 sous les pans). Passer une variante de M pour du chaume
// (ex. { ...M, tile: M.straw, tileL: M.strawD, gold: M.strawD, goldD: M.woodD }).
function tileGableRoof(w, d, h, M, opts = {}) {
  const g = new THREE.Group();
  const slopeLen = Math.sqrt((d / 2) * (d / 2) + h * h);
  const angle = Math.atan2(h, d / 2);
  const front = bx(w, 0.07, slopeLen, M.tile, 0, h / 2, d / 4, g);
  front.rotation.x = angle;
  const back = bx(w, 0.07, slopeLen, M.tile, 0, h / 2, -d / 4, g);
  back.rotation.x = -angle;
  bx(w + 0.1, 0.09, 0.12, M.goldD, 0, h + 0.04, 0, g);   // faîtage
  if (opts.ridgeOrn !== false) {                          // ornements aux 2 extrémités
    for (const sx of [-1, 1]) {
      const orn = grp(sx * (w / 2 + 0.03), h + 0.06, 0, g);
      const wing = bx(0.05, 0.2, 0.08, M.gold, sx * 0.03, 0.09, 0, orn);
      wing.rotation.z = -sx * 0.5;
      sp(0.04, M.gold, sx * 0.07, 0.2, 0, orn, 6);
    }
  }
  for (const s of [-1, 1]) for (const t of [0.4, 0.75]) { // lattes de tuiles
    const lat = bx(w * 0.96, 0.025, 0.06, M.tileL, 0, h * t + 0.05, s * (d / 2) * (1 - t), g);
    lat.rotation.x = s * angle;
  }
  if (opts.cornerTips !== false) {                        // pointes d'égout relevées
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const corner = grp(sx * w / 2, 0.02, sz * d / 2, g);
      corner.rotation.y = Math.atan2(sx, sz);
      const tip = bx(0.26, 0.05, 0.08, M.tileL, 0, 0.04, 0.12, corner);
      tip.rotation.x = -0.55;
      sp(0.032, M.gold, 0, 0.1, 0.22, corner, 6);
    }
  }
  return g;
}
// Fenêtre de façade économique : cadre doré + retrait sombre (+ barreaux). Face +Z.
function panelWindow(w, h, M, opts = {}) {
  const g = new THREE.Group();
  bx(w + 0.1, h + 0.1, 0.03, M.goldD, 0, 0, 0, g);
  bx(w, h, 0.04, M.recess, 0, 0, 0.012, g);
  if (opts.bars) {
    bx(0.025, h, 0.05, M.goldD, 0, 0, 0.02, g);
    bx(w, 0.025, 0.05, M.goldD, 0, 0, 0.02, g);
  }
  return g;
}
// Ouverture en retrait avec encadrement complet (portes, baies). Face +Z, origine au
// centre de l'ouverture. mats = { recess, frame }.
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
  return g;
}
// Balustrade basse le long d'un segment (x0,z0)→(x1,z1) à la hauteur y : muret +
// lisse haute + poteaux. opts : mat (défaut M.white), h, th, step.
function balustradeRun(parent, x0, z0, x1, z1, y, M, opts = {}) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return;
  const ang = Math.atan2(dx, dz);
  const mm = opts.mat || M.white;
  const h = opts.h || 0.42, th = opts.th || 0.1;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const wall = bx(th, h * 0.7, len, mm, cx, y + h * 0.35, cz, parent);
  wall.rotation.y = ang;
  const rail = bx(th + 0.06, 0.07, len + 0.04, mm, cx, y + h * 0.7 + 0.035, cz, parent);
  rail.rotation.y = ang;
  const n = Math.max(1, Math.round(len / (opts.step || 1.6)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    bx(th + 0.04, h, th + 0.04, mm, x0 + dx * t, y + h / 2, z0 + dz * t, parent);
  }
}
// Garde-corps ajouré (galerie de tour) : poteaux + 2 lisses. opts : mat, step.
function railingRun(parent, x0, z0, x1, z1, y, h, M, opts = {}) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return;
  const ang = Math.atan2(dx, dz);
  const mm = opts.mat || M.lacquer;
  const n = Math.max(1, Math.round(len / (opts.step || 0.9)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    bx(0.06, h, 0.06, mm, x0 + dx * t, y + h / 2, z0 + dz * t, parent);
  }
  for (const yy of [h * 0.45, h * 0.95]) {
    const r = bx(0.05, 0.05, len, mm, (x0 + x1) / 2, y + yy, (z0 + z1) / 2, parent);
    r.rotation.y = ang;
  }
}

// ---------- emblèmes et étoffes ----------
// Emblème « soleil doré » (Empire) : disque + moyeu + rayons. Face +Z.
// M = { sun, sunDark } (DoubleSide). rays = nombre de rayons (4 petit, 8 héroïque).
function sunEmblem(M, s = 1, rays = 8) {
  const g = new THREE.Group();
  circ(0.15 * s, 16, M.sun, 0, 0, 0.012, g);
  circ(0.055 * s, 10, M.sunDark, 0, 0, 0.016, g);
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const ray = bx(0.032 * s, 0.1 * s, 0.012, M.sun,
      Math.cos(a) * 0.235 * s, Math.sin(a) * 0.235 * s, 0.012, g);
    ray.rotation.z = a - Math.PI / 2;
  }
  return g;
}
// Bannière nobori (Empire) : poteau + traverse + toile tombante à pointe héraldique,
// emblème soleil face +Z (twoFaces pour les deux faces). Toile au champ teamCol.
// Retourne { pivot, phase }. opts : faceAngle, emblemScale, rays, twoFaces, emblem.
function nobori(parent, x, yBase, z, poleH, clothW, clothH, M, phase, opts = {}) {
  cy(0.03, 0.035, poleH, 5, M.woodD, x, yBase + poleH / 2, z, parent);
  const top = grp(x, yBase + poleH, z, parent);
  top.rotation.y = opts.faceAngle || 0;
  const arm = cy(0.02, 0.02, clothW + 0.16, 5, M.woodD, 0, 0.02, 0, top);
  arm.rotation.z = Math.PI / 2;
  const pivot = grp(0, 0, 0, top);
  bx(clothW, clothH, 0.02, M.teamCloth, 0, -clothH / 2 - 0.02, 0, pivot);
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, M.teamCloth, 0, -clothH - 0.02 + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  if (opts.emblem !== false) {
    const em = sunEmblem(M, opts.emblemScale || 1.2, opts.rays || 4);
    em.position.set(0, -clothH * 0.42, 0.016);
    pivot.add(em);
    if (opts.twoFaces) {
      const em2 = sunEmblem(M, opts.emblemScale || 1.2, opts.rays || 4);
      em2.position.set(0, -clothH * 0.42, -0.016);
      em2.rotation.y = Math.PI;
      pivot.add(em2);
    }
  }
  return { pivot, phase };
}
// Drapeau au vent : mât + pommeau + pivot en tête + toile (origine au mât, +X).
// Retourne { pivot, cloth, phase }.
function wavingFlag(parent, x, yBase, z, poleH, clothW, clothH, M, phase, opts = {}) {
  cy(0.025, 0.03, poleH, 5, M.woodD, x, yBase + poleH / 2, z, parent);
  sp(0.04, M.gold, x, yBase + poleH + 0.03, z, parent, 6);
  const pivot = grp(x, yBase + poleH - clothH * 0.55, z, parent);
  const cloth = grp(0, 0, 0, pivot);
  bx(clothW, clothH, 0.02, M.teamCloth, clothW / 2, 0, 0, cloth);
  bx(0.04, clothH, 0.024, M.gold, 0.02, 0, 0, cloth);
  if (opts.emblem) {
    const em = sunEmblem(M, opts.emblemScale || 1.0, opts.rays || 4);
    em.position.set(clothW * 0.55, 0, 0.016);
    cloth.add(em);
  }
  return { pivot, cloth, phase };
}
// Bannière murale suspendue à une traverse sortant du mur. faceAngle : 0 = mur +Z.
// Retourne { pivot, phase }.
function wallBanner(parent, x, y, z, faceAngle, clothW, clothH, M, phase, opts = {}) {
  const mount = grp(x, y, z, parent);
  mount.rotation.y = faceAngle;
  const arm = cy(0.022, 0.022, clothW + 0.16, 5, M.woodD, 0, 0, 0.1, mount);
  arm.rotation.z = Math.PI / 2;
  const pivot = grp(0, -0.02, 0.1, mount);
  bx(clothW, clothH, 0.02, M.teamCloth, 0, -clothH / 2, 0, pivot);
  const tip = bx(clothW * 0.72, clothW * 0.72, 0.026, M.teamCloth, 0, -clothH + clothW * 0.1, 0, pivot);
  tip.rotation.z = Math.PI / 4;
  if (opts.emblem !== false) {
    const em = sunEmblem(M, opts.emblemScale || 1.4, opts.rays || 4);
    em.position.set(0, -clothH * 0.42, 0.016);
    pivot.add(em);
  }
  return { pivot, phase };
}

// ---------- props et éléments animés ----------
// Lion gardien de pierre compact (socle + lion couché face +Z, ~13 meshes).
function stoneLion(parent, x, yBase, z, M, rotY = 0, s = 1) {
  const g = grp(x, yBase, z, parent);
  g.rotation.y = rotY;
  g.scale.setScalar(s);
  bx(0.5, 0.18, 0.62, M.stoneD, 0, 0.09, 0, g);
  bx(0.42, 0.12, 0.54, M.stoneL, 0, 0.24, 0, g);
  const L = grp(0, 0.30, 0, g);
  bx(0.26, 0.2, 0.44, M.stoneL, 0, 0.12, -0.02, L);
  sp(0.13, M.stoneL, 0, 0.14, 0.18, L);
  sp(0.14, M.stoneM, 0, 0.3, 0.16, L);
  sp(0.1, M.stoneL, 0, 0.32, 0.24, L);
  bx(0.08, 0.06, 0.09, M.stoneL, 0, 0.28, 0.32, L);
  for (const sx of [-1, 1]) {
    bx(0.06, 0.16, 0.08, M.stoneL, sx * 0.08, 0.08, 0.24, L);
  }
  return g;
}
// Arbre à fleurs (cerisier rose / érable rouge) : tronc + 2 branches + houppier.
// Retourne { group, canopy, phase } — canopy est le pivot de vent.
function blossomTree(parent, x, yBase, z, M, s = 1, phase = 0, mats = null) {
  const mm = mats || { trunk: M.trunk, bloom: M.blossom, bloomD: M.blossomD };
  const g = grp(x, yBase, z, parent);
  const tr = cy(0.06 * s, 0.09 * s, 0.75 * s, 6, mm.trunk, 0, 0.375 * s, 0, g);
  tr.rotation.z = 0.08;
  tube(0, 0.6 * s, 0, 0.22 * s, 0.95 * s, 0.05 * s, 0.035 * s, mm.trunk, g, 5);
  const canopy = grp(0, 1.05 * s, 0, g);
  sp(0.34 * s, mm.bloom, 0, 0.08 * s, 0, canopy);
  sp(0.26 * s, mm.bloomD, 0.26 * s, 0, 0.08 * s, canopy);
  sp(0.24 * s, mm.bloom, -0.24 * s, 0.02 * s, -0.06 * s, canopy);
  canopy.scale.y = 0.85;
  return { group: g, canopy, phase };
}
// Bouffées de fumée (meshes animés par le rig). Échelle initiale petite (Box3 sain).
function smokeStack(parent, x, y, z, smokeMat, n = 3, opts = {}) {
  const sm = { puffs: [], ox: x, oy: y, oz: z, rise: opts.rise ?? 1.25, size: opts.size ?? 0.15,
    speed: opts.speed ?? 0.22, driftX: opts.driftX ?? 0.18 };
  for (let i = 0; i < n; i++) {
    const p = sp(1, smokeMat, x, y, z, parent, 6);
    p.castShadow = false;
    p.scale.setScalar(0.04);
    sm.puffs.push(p);
  }
  return sm;
}
// Ratelier de lances : 2 montants en A + 2 traverses + n lances (hampe + pointe).
function spearRack(parent, x, yBase, z, M, n = 4, faceAngle = 0, s = 1) {
  const g = grp(x, yBase, z, parent);
  g.rotation.y = faceAngle;
  g.scale.setScalar(s);
  for (const sx of [-1, 1]) {
    const leg = bx(0.06, 1.0, 0.06, M.woodD, sx * 0.35, 0.5, 0, g);
    leg.rotation.z = sx * 0.18;
  }
  bx(0.9, 0.06, 0.08, M.wood, 0, 0.85, 0, g);
  bx(0.9, 0.06, 0.08, M.wood, 0, 0.35, 0, g);
  for (let i = 0; i < n; i++) {
    const lx = n === 1 ? 0 : -0.32 + (i / (n - 1)) * 0.64;
    cy(0.018, 0.018, 1.5, 4, M.wood, lx, 0.78, 0.06, g);
    cn(0.035, 0.14, 4, M.iron, lx, 1.6, 0.06, g);
  }
  return g;
}
// Cible sur pied : 2 jambes + traverse + disques concentriques (crème/laque/or). Face +Z.
function targetStand(parent, x, z, M, r = 0.28, h = 0.85, faceAngle = 0) {
  const g = grp(x, 0, z, parent);
  g.rotation.y = faceAngle;
  for (const sx of [-1, 1]) {
    const leg = bx(0.05, h + r, 0.05, M.woodD, sx * r * 0.7, (h + r) / 2, -0.06, g);
    leg.rotation.x = 0.12;
  }
  bx(r * 1.8, 0.05, 0.05, M.woodD, 0, h - r * 0.4, -0.02, g);
  const face = grp(0, h, 0.02, g);
  const c1 = cy(r, r, 0.05, 12, M.cream, 0, 0, 0, face); c1.rotation.x = Math.PI / 2;
  const c2 = cy(r * 0.66, r * 0.66, 0.055, 12, M.lacquer, 0, 0, 0.005, face); c2.rotation.x = Math.PI / 2;
  const c3 = cy(r * 0.3, r * 0.3, 0.06, 10, M.gold, 0, 0, 0.01, face); c3.rotation.x = Math.PI / 2;
  return g;
}
// Balle de riz : cylindre couché (paille) + 2 cerclages. Axe le long de X local.
function riceBale(parent, x, y, z, M, r = 0.2, len = 0.5, rotY = 0) {
  const g = grp(x, y, z, parent);
  g.rotation.y = rotY;
  const b = cy(r, r, len, 8, M.straw, 0, 0, 0, g);
  b.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const band = cy(r * 1.05, r * 1.05, 0.05, 8, M.strawD, sx * len * 0.28, 0, 0, g);
    band.rotation.z = Math.PI / 2;
  }
  return g;
}
// Caisse en bois (corps + 2 cerclages).
function crate(parent, x, y, z, s, M, rotY = 0) {
  const g = grp(x, y, z, parent);
  g.rotation.y = rotY;
  bx(s, s, s, M.wood, 0, s / 2, 0, g);
  bx(s * 1.05, s * 0.1, s * 1.05, M.woodD, 0, s * 0.28, 0, g);
  bx(s * 1.05, s * 0.1, s * 1.05, M.woodD, 0, s * 0.78, 0, g);
  return g;
}
// Tonneau (corps + 2 cercles de fer).
function barrel(parent, x, y, z, M, s = 1) {
  const g = grp(x, y, z, parent);
  g.scale.setScalar(s);
  cy(0.16, 0.19, 0.42, 8, M.wood, 0, 0.21, 0, g);
  cy(0.175, 0.175, 0.05, 8, M.iron, 0, 0.12, 0, g);
  cy(0.175, 0.175, 0.05, 8, M.iron, 0, 0.32, 0, g);
  return g;
}
// Lanterne de pierre (tōrō) : socle + fût + chambre lumineuse + toit + perle.
function stoneLantern(parent, x, yBase, z, M, s = 1) {
  const g = grp(x, yBase, z, parent);
  g.scale.setScalar(s);
  cy(0.07, 0.09, 0.5, 6, M.stoneM, 0, 0.31, 0, g);
  bx(0.26, 0.22, 0.26, M.stoneL, 0, 0.62, 0, g);
  bx(0.13, 0.12, 0.13, M.lanternGlow, 0, 0.62, 0, g);
  const roof = cn(0.26, 0.16, 4, M.stoneM, 0, 0.8, 0, g);
  roof.rotation.y = Math.PI / 4;
  return g;
}
// Lanterne suspendue rouge/or sous un égout — pivot exposé pour le balancement.
// Retourne { pivot, phase }.
function hangingLantern(parent, x, y, z, M, s = 1, phase = 0) {
  const pivot = grp(x, y, z, parent);
  cy(0.012, 0.012, 0.18, 4, M.iron, 0, -0.09, 0, pivot);
  const body = grp(0, -0.3, 0, pivot);
  const b = sp(0.11 * s, M.lanternRed, 0, 0, 0, body, 8);
  b.scale.y = 1.25;
  cy(0.05 * s, 0.05 * s, 0.03, 8, M.gold, 0, -0.13 * s, 0, body);
  return { pivot, phase };
}
// Roue à rayons : jante (torus) + rayons + moyeu. Retourne { group, spin } — spin est
// le pivot de rotation (axe Z local = essieu). faceAngle : orientation du plan.
function wheel(parent, x, y, z, r, M, faceAngle = 0, spokes = 6) {
  const g = grp(x, y, z, parent);
  g.rotation.y = faceAngle;
  const spin = grp(0, 0, 0, g);
  tor(r, r * 0.12, M.woodD, 0, 0, 0, spin);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const ray = bx(r * 1.7, r * 0.1, r * 0.08, M.wood, 0, 0, 0, spin);
    ray.rotation.z = a;
  }
  const hub = cy(r * 0.18, r * 0.18, r * 0.24, 8, M.woodD, 0, 0, 0, spin);
  hub.rotation.x = Math.PI / 2;
  return { group: g, spin };
}
// Grue en bois : châssis 4 poteaux + traverses, flèche inclinée vers +Z, contrefiche,
// treuil à roue, corde + caisse suspendue. Retourne { group, wheel, hook }.
function woodCrane(parent, x, yBase, z, M, s = 1, faceAngle = 0) {
  const g = grp(x, yBase, z, parent);
  g.rotation.y = faceAngle;
  g.scale.setScalar(s);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.1, 1.5, 0.1, M.woodD, sx * 0.45, 0.75, sz * 0.45, g);
  bx(1.1, 0.1, 0.1, M.wood, 0, 1.5, 0.45, g);
  bx(1.1, 0.1, 0.1, M.wood, 0, 1.5, -0.45, g);
  bx(0.1, 0.1, 1.1, M.wood, 0.45, 1.5, 0, g);
  bx(0.1, 0.1, 1.1, M.wood, -0.45, 1.5, 0, g);
  const boom = bx(0.12, 0.12, 2.6, M.wood, 0, 2.1, 0.75, g);
  boom.rotation.x = -0.5;
  tube(0, 1.5, -0.4, 0, 2.6, 0.9, 0.05, M.woodD, g, 4);
  const wh = wheel(g, 0.62, 0.9, -0.2, 0.34, M, Math.PI / 2, 6);
  const drum = cy(0.12, 0.12, 0.5, 8, M.woodD, 0, 0.9, -0.2, g);
  drum.rotation.z = Math.PI / 2;
  const hook = grp(0, 2.9, 1.75, g);
  cy(0.015, 0.015, 1.1, 4, M.rope, 0, -0.55, 0, hook);
  bx(0.3, 0.26, 0.3, M.wood, 0, -1.2, 0, hook);
  bx(0.32, 0.05, 0.32, M.woodD, 0, -1.06, 0, hook);
  return { group: g, wheel: wh, hook };
}
// Sphère armillaire dorée sur trépied (instrument de l'Académie).
// Retourne { group, pivot } — pivot en rotation lente.
function armillarySphere(parent, x, yBase, z, M, s = 1) {
  const g = grp(x, yBase, z, parent);
  g.scale.setScalar(s);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tube(Math.sin(a) * 0.22, 0, Math.cos(a) * 0.22, 0, 0.55, 0, 0.025, M.goldD, g, 4);
  }
  const ring0 = tor(0.26, 0.02, M.goldD, 0, 0.02, 0, g);
  ring0.rotation.x = Math.PI / 2;
  cy(0.03, 0.05, 0.15, 6, M.goldD, 0, 0.6, 0, g);
  const pivot = grp(0, 0.95, 0, g);
  sp(0.07, M.goldGlow, 0, 0, 0, pivot, 8);
  const r1 = tor(0.3, 0.022, M.gold, 0, 0, 0, pivot);
  r1.rotation.x = Math.PI / 2;
  tor(0.3, 0.022, M.gold, 0, 0, 0, pivot);
  const r2 = tor(0.36, 0.024, M.gold, 0, 0, 0, pivot);
  r2.rotation.y = Math.PI / 2;
  const axis = cy(0.012, 0.012, 0.85, 4, M.goldD, 0, 0, 0, pivot);
  axis.rotation.z = 0.41;
  return { group: g, pivot };
}
// Brûle-encens bronze tripode (temple) : cuve + 3 pieds + anses + couvercle + fumée.
// Retourne { group, smoke, ember }.
function incenseBurner(parent, x, yBase, z, M) {
  const g = grp(x, yBase, z, parent);
  cy(0.3, 0.24, 0.26, 10, M.bronze, 0, 0.42, 0, g);
  const rim = tor(0.3, 0.025, M.bronzeD, 0, 0.55, 0, g);
  rim.rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const leg = cy(0.035, 0.05, 0.34, 5, M.bronzeD, Math.sin(a) * 0.2, 0.17, Math.cos(a) * 0.2, g);
    leg.rotation.z = Math.sin(a) * 0.25;
    leg.rotation.x = -Math.cos(a) * 0.25;
  }
  cn(0.26, 0.18, 10, M.bronze, 0, 0.64, 0, g);
  sp(0.05, M.gold, 0, 0.76, 0, g, 6);
  const ember = sp(0.1, M.emberGlow, 0, 0.56, 0, g, 6);
  ember.scale.y = 0.5;
  const smoke = smokeStack(parent, x, yBase + 0.8, z, M.smoke, 2, { rise: 1.0, size: 0.12, speed: 0.18 });
  return { group: g, smoke, ember };
}
// Brasero : panier de fer sur 3 pieds + braise + flamme (ud.ember).
// Retourne { group, flame }.
function brazier(parent, x, yBase, z, M) {
  const g = grp(x, yBase, z, parent);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tube(Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16, 0, 0.5, 0, 0.022, M.iron, g, 4);
  }
  cy(0.24, 0.16, 0.2, 8, M.iron, 0, 0.58, 0, g);
  const coal = sp(0.16, M.emberGlow, 0, 0.66, 0, g, 8);
  coal.scale.y = 0.6;
  const flame = cn(0.1, 0.3, 6, M.flame, 0, 0.85, 0, g);
  return { group: g, flame };
}
// Cloche dorée suspendue (galerie de tour) — pivot exposé pour le balancement.
function hangBell(parent, x, y, z, M, s = 1, phase = 0) {
  const pivot = grp(x, y, z, parent);
  cy(0.015, 0.015, 0.2, 4, M.iron, 0, -0.1, 0, pivot);
  const body = grp(0, -0.34, 0, pivot);
  cn(0.16 * s, 0.26 * s, 10, M.gold, 0, 0.05, 0, body);
  const rim = tor(0.16 * s, 0.02, M.goldD, 0, -0.08, 0, body);
  rim.rotation.x = Math.PI / 2;
  sp(0.05 * s, M.goldD, 0, -0.14, 0, body, 6);
  sp(0.04 * s, M.gold, 0, 0.2, 0, body, 6);
  return { pivot, phase };
}
// Rochers et touffes d'herbe (vie du sol).
function rockCluster(parent, x, z, M, n = 3, s = 1) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const r = sp((0.16 + (i % 2) * 0.08) * s, M.rock, x + Math.cos(a) * 0.3 * s, 0.1 * s, z + Math.sin(a) * 0.3 * s, parent, 6);
    r.scale.y = 0.5;
  }
}
function grassTufts(parent, x, z, M, n = 3, s = 1) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.1 + 0.7;
    const t = sp(0.14 * s, M.grass, x + Math.cos(a) * 0.35 * s, 0.05 * s, z + Math.sin(a) * 0.35 * s, parent, 6);
    t.scale.y = 0.45;
  }
}

// ---------- animation partagée (sans état : fonction de time + e.id) ----------
function windFlags(flags, time, idOff) {
  for (const f of flags) {
    f.pivot.rotation.y = Math.sin(time * 2.3 + f.phase + idOff) * 0.32;
    f.pivot.rotation.z = Math.sin(time * 1.6 + f.phase * 1.3 + idOff) * 0.05;
    f.cloth.scale.x = 1 + Math.sin(time * 3.4 + f.phase * 1.7 + idOff) * 0.10;
    f.cloth.scale.y = 1 + Math.sin(time * 2.9 + f.phase + idOff) * 0.04;
  }
}
function windBanners(banners, time, idOff) {
  for (const b of banners) {
    b.pivot.rotation.x = Math.sin(time * 1.8 + b.phase + idOff) * 0.05;
    b.pivot.rotation.z = Math.sin(time * 1.2 + b.phase * 1.4 + idOff) * 0.035;
  }
}
function swayAll(sways, time, idOff) {
  for (const s of sways) {
    const amp = s.amp ?? 0.06, freq = s.freq ?? 1.4;
    s.pivot.rotation.z = Math.sin(time * freq + s.phase + idOff) * amp;
    s.pivot.rotation.x = Math.sin(time * freq * 0.8 + s.phase * 1.3 + idOff) * amp * 0.7;
  }
}
function riseSmoke(smokes, time, idOff) {
  for (const sm of smokes) {
    for (let i = 0; i < sm.puffs.length; i++) {
      const t = (time * sm.speed + i / sm.puffs.length + idOff * 0.11) % 1;
      const p = sm.puffs[i];
      p.position.set(
        sm.ox + Math.sin(t * 5.0 + i * 2.1) * 0.07 + t * sm.driftX,
        sm.oy + t * sm.rise,
        sm.oz + Math.cos(t * 4.0 + i * 1.7) * 0.05,
      );
      p.scale.setScalar(0.03 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * sm.size);
    }
  }
}
function spinAll(spinners, time, idOff, dt) {
  for (const s of spinners) {
    if (s.axis === 'z') s.obj.rotation.z += dt * s.speed;
    else s.obj.rotation.y = time * s.speed + (s.phase || 0) + idOff * 0.1;
  }
}
function bobAll(waters, time, idOff) {
  for (const w of waters) {
    w.mesh.position.y = w.y0 + Math.sin(time * 1.3 + w.phase + idOff) * 0.012;
  }
}
// Fabrique de rig commun : anime tous les pivots exposés dans parts.
function makeRig(parts) {
  return {
    animate(rec, e, dt, time) {
      const idOff = ((e && e.id) || 0) * 0.37;
      windFlags(parts.flags || [], time, idOff);
      windBanners(parts.banners || [], time, idOff);
      swayAll(parts.sways || [], time, idOff);
      riseSmoke(parts.smokes || [], time, idOff);
      spinAll(parts.spinners || [], time, idOff, dt);
      bobAll(parts.waters || [], time, idOff);
      if (parts.extra) parts.extra(rec, e, dt, time, idOff);
    },
  };
}
function newParts() {
  return { flags: [], banners: [], sways: [], smokes: [], spinners: [], waters: [] };
}

// =====================================================================
// PAGODE DES REGISTRES (empire/pagoda, E26) — tags house, popCap 10.
// Pagode à 4 niveaux de toits recourbés laque/or sur socle de pierre à
// balustrade blanche, escalier central, lanternes, nobori teamCol.
// =====================================================================
export function buildPagoda(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  // socle de pierre à 2 niveaux + balustrade blanche (ouverte à l'escalier +Z)
  bx(5.0, 0.18, 5.0, M.stoneD, 0, 0.09, 0, root);
  bx(4.4, 0.3, 4.4, M.stoneM, 0, 0.33, 0, root);
  const Y0 = 0.48;
  balustradeRun(root, -2.1, -2.1, 2.1, -2.1, Y0, M, { step: 3.0 });
  balustradeRun(root, -2.1, -2.1, -2.1, 2.1, Y0, M, { step: 3.0 });
  balustradeRun(root, 2.1, -2.1, 2.1, 2.1, Y0, M, { step: 3.0 });
  balustradeRun(root, -2.1, 2.1, -0.8, 2.1, Y0, M, { step: 3.0 });
  balustradeRun(root, 0.8, 2.1, 2.1, 2.1, Y0, M, { step: 3.0 });
  for (let i = 0; i < 2; i++) {                     // escalier central (2 marches)
    const h = Y0 - i * 0.24;
    bx(1.5, h, 0.34, M.stoneL, 0, h / 2, 2.4 + i * 0.34, root);
  }

  // 4 niveaux : corps laqué + colonnes + bande d'or + fenêtres + toit à coins relevés
  const tiers = [
    { bw: 3.0, bh: 1.5, roofS: 3.5, roofH: 0.55 },
    { bw: 2.1, bh: 1.15, roofS: 2.9, roofH: 0.5 },
    { bw: 1.75, bh: 0.95, roofS: 2.3, roofH: 0.45 },
    { bw: 1.35, bh: 0.8, roofS: 1.7, roofH: 0.4 },
  ];
  let y = Y0;
  tiers.forEach((t, ti) => {
    const last = ti === tiers.length - 1;
    bx(t.bw, t.bh, t.bw, M.lacquer, 0, y + t.bh / 2, 0, root);
    // colonnes d'angle (4 au rez-de-chaussée, 2 aux étages, aucune au sommet)
    const cols = ti < 1 ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : (ti < 3 ? [[-1, 1], [1, 1]] : []);
    for (const [sx, sz] of cols)
      bx(0.1, t.bh, 0.1, M.woodD, sx * (t.bw / 2 - 0.03), y + t.bh / 2, sz * (t.bw / 2 - 0.03), root);
    if (ti < 2) bx(t.bw + 0.08, 0.06, t.bw + 0.08, M.goldD, 0, y + t.bh - 0.05, 0, root);
    if (ti < 2) {                                   // fenêtre dorée en façade +Z
      const win = panelWindow(t.bw * 0.22, t.bh * 0.4, M);
      win.position.set(0, y + t.bh * 0.55, t.bw / 2 + 0.01);
      root.add(win);
    }
    if (ti === 0) {                                 // porte du rez-de-chaussée
      bx(0.7, 1.0, 0.06, M.recess, 0, y + 0.5, t.bw / 2 + 0.02, root);
      bx(0.84, 0.08, 0.08, M.goldD, 0, y + 1.04, t.bw / 2 + 0.03, root);
      for (const sx of [-1, 1]) bx(0.07, 1.05, 0.08, M.goldD, sx * 0.42, y + 0.52, t.bw / 2 + 0.03, root);
    }
    const roof = hipRoofRect(t.roofS, t.roofS, t.roofH, M, {
      finial: last, hipDetail: ti === 0 ? 'full' : 'none',
      apexOrn: false, goldTrim: ti === 0,
    });
    roof.position.set(0, y + t.bh, 0);
    root.add(roof);
    y += t.bh + t.roofH * (last ? 1 : 0.5);         // niveau suivant emboîté dans le toit
  });

  // lanternes de pierre + lanternes suspendues sous le 1er égout
  stoneLantern(root, -1.6, 0, 2.75, M, 0.9);
  stoneLantern(root, 1.6, 0, 2.75, M, 0.9);
  parts.sways.push({ ...hangingLantern(root, -1.35, Y0 + 1.5, 1.72, M, 1, 0.4), amp: 0.07, freq: 1.2 });
  parts.sways.push({ ...hangingLantern(root, 1.35, Y0 + 1.5, 1.72, M, 1, 1.9), amp: 0.07, freq: 1.2 });

  // nobori teamCol au soleil doré de part et d'autre de l'escalier
  parts.banners.push(nobori(root, -2.35, 0, 2.0, 2.3, 0.38, 0.95, M, 0.6, { emblemScale: 1.2, rays: 4 }));
  parts.banners.push(nobori(root, 2.35, 0, 2.0, 2.3, 0.38, 0.95, M, 2.2, { emblemScale: 1.2, rays: 4 }));

  // registries : rouleaux sur un présentoir près de la porte
  const rack = grp(-1.15, Y0, 1.35, root);
  bx(0.7, 0.06, 0.3, M.woodD, 0, 0.5, 0, rack);
  bx(0.06, 0.5, 0.3, M.woodD, 0, 0.25, 0, rack);
  for (let i = 0; i < 2; i++) {
    const roll = cy(0.045, 0.045, 0.5, 6, M.cream, -0.12 + i * 0.24, 0.6, 0, rack);
    roll.rotation.z = Math.PI / 2;
  }

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// RIZIÈRE (empire/rice_paddy, E27) — produces food, nearWater.
// Terrasses inondées à diguettes, plants en rangs, roseaux, cabane de
// gardien sur pilotis à toit de chaume, cerisier en fleurs.
// =====================================================================
export function buildRicePaddy(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  bx(5.6, 0.1, 5.6, M.earthD, 0, 0.05, 0, root);       // patch de terre
  // terrasse basse (avant +Z)
  bx(5.2, 0.22, 2.5, M.earth, 0, 0.16, 1.35, root);
  const w1 = bx(4.9, 0.05, 2.2, M.water, 0, 0.28, 1.35, root);
  parts.waters.push({ mesh: w1, y0: 0.28, phase: 0 });
  bx(5.2, 0.14, 0.18, M.earthD, 0, 0.34, 2.5, root);   // diguettes
  bx(0.18, 0.14, 2.5, M.earthD, -2.5, 0.34, 1.35, root);
  bx(0.18, 0.14, 2.5, M.earthD, 2.5, 0.34, 1.35, root);
  // terrasse haute (arrière -Z)
  bx(5.2, 0.5, 2.5, M.earth, 0, 0.3, -1.35, root);
  const w2 = bx(4.9, 0.05, 2.2, M.water, 0, 0.56, -1.35, root);
  parts.waters.push({ mesh: w2, y0: 0.56, phase: 1.7 });
  bx(5.2, 0.14, 0.18, M.earthD, 0, 0.62, -2.5, root);
  bx(0.18, 0.14, 2.5, M.earthD, -2.5, 0.62, -1.35, root);
  bx(0.18, 0.14, 2.5, M.earthD, 2.5, 0.62, -1.35, root);
  bx(5.2, 0.2, 0.22, M.earthD, 0, 0.4, 0, root);       // diguette de séparation

  // rangs de plants de riz (touffes) sur les deux terrasses
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
    const t1 = sp(0.13, (r + c) % 2 ? M.rice : M.riceD, -1.65 + c * 1.1, 0.36, 0.75 + r * 0.9, root, 5);
    t1.scale.y = 1.5;
    const t2 = sp(0.13, (r + c) % 2 ? M.riceD : M.rice, -1.65 + c * 1.1, 0.64, -1.95 + r * 0.9, root, 5);
    t2.scale.y = 1.5;
  }
  for (const [rx, rz] of [[-2.3, 2.3], [2.3, 2.3], [-2.3, -2.3], [2.3, -2.3], [0.4, 2.42], [-1.2, -2.42]]) {
    cn(0.05, 0.5, 4, M.strawD, rx, 0.42, rz, root);    // roseaux en bordure
  }

  // cabane de gardien sur pilotis (angle arrière droit, sur la terrasse haute)
  const hx = 1.7, hz = -1.9, MT = { ...M, tile: M.straw, tileL: M.strawD, gold: M.strawD, goldD: M.woodD };
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.05, 0.06, 0.5, 5, M.woodD, hx + sx * 0.45, 0.8, hz + sz * 0.4, root);
  bx(1.2, 0.08, 1.1, M.wood, hx, 1.09, hz, root);
  bx(1.0, 0.7, 0.9, M.plank, hx, 1.48, hz, root);
  bx(0.9, 0.5, 0.04, M.cream, hx, 1.5, hz + 0.46, root);
  bx(0.3, 0.45, 0.05, M.recess, hx, 1.42, hz + 0.47, root);
  const hutRoof = tileGableRoof(1.3, 1.2, 0.4, MT, { ridgeOrn: false });
  hutRoof.position.set(hx, 1.83, hz);
  root.add(hutRoof);
  for (let i = 0; i < 3; i++) bx(0.4, 0.04, 0.05, M.woodD, hx - 0.78, 0.68 + i * 0.18, hz + 0.3, root);

  // cerisier en fleurs + nobori teamCol + rochers/herbe
  const tree = blossomTree(root, 0.55, 0.55, -2.0, M, 0.9, 0.6);
  parts.sways.push({ pivot: tree.canopy, phase: 0.6, amp: 0.03, freq: 1.1 });
  parts.banners.push(nobori(root, -2.05, 0.55, -1.7, 1.9, 0.32, 0.8, M, 1.2, { emblemScale: 1.0, rays: 4 }));
  rockCluster(root, -2.2, 1.9, M, 3, 0.9);
  grassTufts(root, 2.2, 2.0, M, 3, 0.9);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// CASERNE DE LEVÉE (empire/conscript_barracks, E28) — trains conscrits.
// Caserne sobre : colonnes laquées, panels crème, toit tuiles à faîtage
// d'or, rateliers de lances, nobori et drapeaux teamCol.
// =====================================================================
export function buildConscriptBarracks(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  bx(5.4, 0.14, 5.2, M.stoneD, 0, 0.07, 0, root);
  bx(5.0, 0.16, 3.4, M.stoneM, 0, 0.22, -0.7, root);   // plateforme (dessus 0.30)
  bx(4.6, 0.05, 1.5, M.stoneL, 0, 0.17, 1.9, root);    // cour pavée devant
  const Y0 = 0.30;

  // corps : murs crème + colonnes laquées + poutre et filet d'or
  bx(4.4, 1.5, 2.4, M.cream, 0, Y0 + 0.75, -0.7, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.09, 0.1, 1.5, 8, M.lacquer, sx * 2.1, Y0 + 0.75, -0.7 + sz * 1.15, root);
  for (const sx of [-1, 1])
    cy(0.08, 0.09, 1.5, 8, M.lacquer, sx * 0.7, Y0 + 0.75, 0.5, root);
  bx(4.5, 0.12, 2.5, M.lacquerD, 0, Y0 + 1.5, -0.7, root);
  bx(4.5, 0.06, 2.5, M.goldD, 0, Y0 + 1.43, -0.7, root);
  // porte centrale à encadrement doré + fenêtres à barreaux
  bx(0.9, 1.1, 0.06, M.recess, 0, Y0 + 0.55, 0.52, root);
  bx(1.04, 0.08, 0.08, M.goldD, 0, Y0 + 1.14, 0.53, root);
  for (const sx of [-1, 1]) bx(0.07, 1.15, 0.08, M.goldD, sx * 0.5, Y0 + 0.57, 0.53, root);
  for (const sx of [-1, 1]) {
    const win = panelWindow(0.4, 0.5, M, { bars: true });
    win.position.set(sx * 1.4, Y0 + 0.85, 0.51);
    root.add(win);
  }
  // toit à deux pans, faîtage d'or à ornements, pointes d'égout relevées
  const roof = tileGableRoof(5.0, 3.0, 0.85, M);
  roof.position.set(0, Y0 + 1.56, -0.7);
  root.add(roof);
  // escalier central (2 marches)
  for (let i = 0; i < 2; i++) {
    const h = 0.3 - i * 0.12;
    bx(1.4, h, 0.3, M.stoneL, 0, h / 2 + 0.05, 1.15 + i * 0.3, root);
  }
  // rateliers de lances de part et d'autre de l'entrée
  spearRack(root, -1.5, Y0, 0.75, M, 4, 0.15);
  spearRack(root, 1.5, Y0, 0.75, M, 4, -0.15);
  // nobori teamCol au soleil + drapeaux de faîtage
  parts.banners.push(nobori(root, -2.3, 0.14, 1.7, 2.4, 0.4, 1.0, M, 0.5, { emblemScale: 1.3, rays: 4 }));
  parts.banners.push(nobori(root, 2.3, 0.14, 1.7, 2.4, 0.4, 1.0, M, 2.0, { emblemScale: 1.3, rays: 4 }));
  const ridgeY = Y0 + 1.56 + 0.85;
  parts.flags.push(wavingFlag(root, -2.2, ridgeY, -0.7, 0.9, 0.5, 0.32, M, 1.1, { emblem: true, emblemScale: 0.9, rays: 4 }));
  parts.flags.push(wavingFlag(root, 2.2, ridgeY, -0.7, 0.9, 0.5, 0.32, M, 2.6, { emblem: true, emblemScale: 0.9, rays: 4 }));
  // vie de la cour : caisses + tonneau
  crate(root, -2.1, 0.14, 0.9, 0.4, M, 0.3);
  crate(root, -1.65, 0.14, 1.25, 0.32, M, -0.2);
  barrel(root, 2.1, 0.14, 1.0, M, 0.9);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// CHAMP DE TIR IMPÉRIAL (empire/archery_range, E29) — trains chu_ko_nu.
// Butte de paille à 3 cibles concentriques, abri de chaume avec ratelier
// d'arcs, cible sur pied, grands nobori teamCol, clôture rouge.
// =====================================================================
export function buildArcheryRange(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();
  const MT = { ...M, tile: M.straw, tileL: M.strawD, gold: M.strawD, goldD: M.woodD };

  bx(5.6, 0.08, 5.6, M.earth, 0, 0.04, 0, root);
  bx(1.2, 0.05, 3.0, M.stoneL, 0, 0.09, 1.2, root);    // allée centrale
  // butte de paille au fond avec 3 cibles concentriques (face +Z)
  bx(3.0, 1.1, 0.5, M.straw, 0, 0.63, -1.9, root);
  bx(3.1, 0.08, 0.6, M.strawD, 0, 1.2, -1.9, root);
  for (const sx of [-1, 1]) bx(0.1, 1.1, 0.6, M.woodD, sx * 1.5, 0.63, -1.9, root);
  for (const tx of [-0.9, 0, 0.9]) {
    const c1 = cy(0.3, 0.3, 0.04, 12, M.cream, tx, 0.75, -1.63, root); c1.rotation.x = Math.PI / 2;
    const c2 = cy(0.2, 0.2, 0.05, 12, M.lacquer, tx, 0.75, -1.61, root); c2.rotation.x = Math.PI / 2;
    const c3 = cy(0.08, 0.08, 0.06, 10, M.gold, tx, 0.75, -1.59, root); c3.rotation.x = Math.PI / 2;
  }
  // abri de tir à gauche : 4 poteaux + toit de chaume + comptoir + arcs
  const sx0 = -1.7, sz0 = 0.3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.05, 0.06, 1.7, 5, M.woodD, sx0 + sx * 0.8, 0.85, sz0 + sz * 0.7, root);
  const shRoof = tileGableRoof(2.1, 1.9, 0.5, MT, { ridgeOrn: false });
  shRoof.position.set(sx0, 1.7, sz0);
  root.add(shRoof);
  bx(1.7, 0.5, 0.5, M.plank, sx0, 0.45, sz0 - 0.55, root);
  for (let i = 0; i < 3; i++) {
    const bow = tor(0.26, 0.02, M.wood, sx0 - 0.4 + i * 0.4, 1.05, sz0 - 0.45, root, Math.PI * 1.25);
    bow.rotation.z = Math.PI / 2 + 0.35;
  }
  // cible sur pied à droite + caisse
  targetStand(root, 1.6, 0.6, M, 0.28, 0.85, -0.5);
  crate(root, 2.2, 0.08, -0.9, 0.36, M, 0.4);
  // grands nobori teamCol au soleil (réf. E29)
  parts.banners.push(nobori(root, -2.4, 0.08, 1.9, 2.8, 0.42, 1.1, M, 0.8, { emblemScale: 1.4, rays: 4 }));
  parts.banners.push(nobori(root, 2.4, 0.08, 1.9, 2.8, 0.42, 1.1, M, 2.4, { emblemScale: 1.4, rays: 4 }));
  // clôture rouge en façade avec ouverture centrale
  railingRun(root, -2.6, 2.6, -0.7, 2.6, 0.08, 0.55, M, { mat: M.lacquer, step: 0.95 });
  railingRun(root, 0.7, 2.6, 2.6, 2.6, 0.08, 0.55, M, { mat: M.lacquer, step: 0.95 });
  grassTufts(root, -2.3, -1.2, M, 2, 0.8);
  rockCluster(root, 2.3, 1.9, M, 2, 0.8);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// ACADÉMIE D'INGÉNIERIE (empire/engineering_academy, E31) — trains
// engineer / fire_lancer. Hall à toit 4 pans + bannière soleil, aile
// basse, grue en bois animée (roue + crochet), sphère armillaire dorée
// rotative, tables de dessin avec plans.
// =====================================================================
export function buildEngineeringAcademy(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  bx(5.6, 0.1, 5.6, M.stoneD, 0, 0.05, 0, root);
  bx(5.2, 0.06, 5.2, M.stoneL, 0, 0.13, 0, root);      // cour pavée (dessus 0.16)
  const Y0 = 0.16;
  // hall principal (fond -Z)
  bx(3.6, 1.6, 2.0, M.cream, 0, Y0 + 0.8, -1.5, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.08, 0.09, 1.6, 8, M.lacquer, sx * 1.7, Y0 + 0.8, -1.5 + sz * 0.95, root);
  for (const sx of [-1, 1]) cy(0.07, 0.08, 1.6, 8, M.lacquer, sx * 0.6, Y0 + 0.8, -0.52, root);
  bx(3.7, 0.1, 2.1, M.lacquerD, 0, Y0 + 1.6, -1.5, root);
  bx(3.7, 0.05, 2.1, M.goldD, 0, Y0 + 1.54, -1.5, root);
  bx(0.8, 1.05, 0.06, M.recess, 0, Y0 + 0.52, -0.49, root);
  for (const sx of [-1, 1]) {
    const win = panelWindow(0.36, 0.46, M, { bars: true });
    win.position.set(sx * 1.15, Y0 + 0.85, -0.49);
    root.add(win);
  }
  const mainRoof = hipRoofRect(4.0, 2.6, 0.8, M, { finial: true });
  mainRoof.position.set(0, Y0 + 1.65, -1.5);
  root.add(mainRoof);
  // grande bannière murale soleil au centre de la façade
  parts.banners.push(wallBanner(root, 0, Y0 + 1.5, -0.44, 0, 0.7, 1.0, M, 0.9, { emblemScale: 2.0, rays: 8 }));
  // aile basse à gauche
  bx(1.5, 1.1, 1.8, M.cream, -1.95, Y0 + 0.55, -0.9, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.06, 0.07, 1.1, 6, M.lacquer, -1.95 + sx * 0.7, Y0 + 0.55, -0.9 + sz * 0.85, root);
  const wingRoof = hipRoofRect(1.9, 2.2, 0.5, M, { goldTrim: false, apexOrn: false, hipDetail: 'simple' });
  wingRoof.position.set(-1.95, Y0 + 1.1, -0.9);
  root.add(wingRoof);
  // grue en bois à droite — roue et crochet animés
  const crane = woodCrane(root, 1.9, Y0, 0.2, M, 0.95, -0.5);
  parts.spinners.push({ obj: crane.wheel.spin, axis: 'z', speed: 0.6 });
  parts.sways.push({ pivot: crane.hook, phase: 1.4, amp: 0.05, freq: 0.8 });
  // sphère armillaire dorée sur trépied (rotation lente)
  const arm = armillarySphere(root, -1.9, Y0, 1.3, M, 0.9);
  parts.spinners.push({ obj: arm.pivot, axis: 'y', speed: 0.35 });
  // tables de dessin avec plans et rouleaux (devant +Z)
  for (const [tx, tz, rot] of [[-0.7, 1.9, 0.15], [0.8, 2.0, -0.1]]) {
    const t = grp(tx, Y0, tz, root);
    t.rotation.y = rot;
    bx(1.0, 0.06, 0.6, M.plank, 0, 0.72, 0, t);
    for (const sx of [-1, 1]) bx(0.07, 0.72, 0.5, M.woodD, sx * 0.42, 0.36, 0, t);
    const bp = bx(0.8, 0.02, 0.45, M.blueprint, 0, 0.76, 0, t);
    bp.rotation.x = 0.12;
    const roll = cy(0.03, 0.03, 0.5, 6, M.cream, 0.3, 0.8, 0.1, t);
    roll.rotation.z = Math.PI / 2;
  }
  crate(root, 2.3, Y0, 1.6, 0.34, M, 0.5);
  rockCluster(root, -2.4, 2.2, M, 2, 0.8);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// FONDERIE IMPÉRIALE (empire/imperial_foundry, E32) — refines ironOre.
// Halle ouverte, 2 haut-fourneaux en pierre à bandes d'or et bannières
// soleil, gueules émissives pulsées, fumée animée, rigole de métal en
// fusion vers le creuset (ud.ember), moules à lingots, bureau pagode.
// =====================================================================
export function buildImperialFoundry(ctx) {
  const { w = 6, d = 4 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();
  parts.embers = [];

  bx(5.6, 0.12, 3.6, M.stoneD, 0, 0.06, 0, root);
  bx(5.2, 0.05, 3.2, M.stoneM, 0, 0.14, 0, root);
  const Y0 = 0.16;
  // halle ouverte au fond à gauche
  bx(2.6, 1.3, 0.18, M.stoneM, -1.3, Y0 + 0.65, -1.5, root);
  for (const sx of [-1, 1]) bx(0.18, 1.3, 1.6, M.stoneM, -1.3 + sx * 1.25, Y0 + 0.65, -0.75, root);
  const hallRoof = tileGableRoof(3.0, 2.0, 0.55, M, { cornerTips: false });
  hallRoof.position.set(-1.3, Y0 + 1.3, -0.75);
  root.add(hallRoof);
  const hallGlow = bx(1.6, 0.5, 0.1, M.emberGlow, -1.3, Y0 + 0.35, -1.38, root);
  parts.embers.push(hallGlow);
  // 2 haut-fourneaux « bouteilles » : socle + corps + bande d'or + cheminée
  for (const [fx, fz, ph] of [[0.2, -1.0, 0.4], [1.55, -1.15, 1.8]]) {
    cy(0.5, 0.62, 0.4, 8, M.stoneD, fx, Y0 + 0.2, fz, root);
    cy(0.34, 0.5, 1.5, 8, M.stoneM, fx, Y0 + 1.15, fz, root);
    cy(0.4, 0.42, 0.08, 8, M.goldD, fx, Y0 + 1.5, fz, root);
    cy(0.2, 0.26, 0.8, 8, M.stoneD, fx, Y0 + 2.3, fz, root);
    cy(0.24, 0.24, 0.07, 8, M.goldD, fx, Y0 + 2.72, fz, root);
    const mouth = bx(0.34, 0.3, 0.08, M.emberGlow, fx, Y0 + 0.45, fz + 0.44, root);
    parts.embers.push(mouth);
    parts.banners.push(wallBanner(root, fx, Y0 + 1.95, fz + 0.34, 0, 0.3, 0.55, M, ph, { emblemScale: 0.9, rays: 4 }));
    parts.smokes.push(smokeStack(root, fx, Y0 + 2.8, fz, M.smoke, 3));
  }
  // rigole de métal en fusion (pente douce) vers le creuset à droite
  const channel = bx(0.16, 0.06, 1.1, M.emberGlow, 1.55, Y0 + 0.5, -0.35, root);
  channel.rotation.x = 0.35;
  parts.embers.push(channel);
  cy(0.3, 0.22, 0.35, 10, M.bronzeD, 1.75, Y0 + 0.18, 0.35, root);   // creuset
  const crucibleGlow = sp(0.2, M.emberGlow, 1.75, Y0 + 0.4, 0.35, root, 8);
  crucibleGlow.scale.y = 0.5;
  parts.embers.push(crucibleGlow);
  root.userData.ember = crucibleGlow;                                 // hook générique entities.js
  parts.ember = crucibleGlow;
  // moules à lingots en rang (devant)
  for (let i = 0; i < 3; i++) {
    bx(0.3, 0.14, 0.22, M.iron, -0.6 + i * 0.45, Y0 + 0.07, 1.15, root);
    bx(0.22, 0.03, 0.14, M.emberGlow, -0.6 + i * 0.45, Y0 + 0.15, 1.15, root);
  }
  // bureau à toit pagode à droite (fond)
  bx(1.3, 1.1, 1.1, M.lacquer, 2.15, Y0 + 0.55, -1.15, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.07, 1.1, 0.07, M.woodD, 2.15 + sx * 0.6, Y0 + 0.55, -1.15 + sz * 0.5, root);
  bx(0.4, 0.6, 0.05, M.recess, 2.15, Y0 + 0.4, -0.59, root);
  const officeRoof = hipRoofRect(1.6, 1.4, 0.45, M, { goldTrim: false, apexOrn: false, hipDetail: 'simple' });
  officeRoof.position.set(2.15, Y0 + 1.1, -1.15);
  root.add(officeRoof);
  crate(root, -2.3, Y0, 0.9, 0.34, M, 0.3);
  barrel(root, -2.0, Y0, 1.3, M, 0.85);

  // lueurs de forge pulsées (transforms uniquement ; ud.ember géré par entities.js)
  parts.extra = (rec, e, dt, time, idOff) => {
    for (let i = 0; i < parts.embers.length; i++) {
      const s = 1 + Math.sin(time * 7 + i * 2.1 + idOff) * 0.16;
      parts.embers[i].scale.set(s, s, s);
    }
  };
  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// HÔTEL DES MONNAIES (empire/imperial_mint, E33) — refines goldOre.
// Hall laque/or ouvert à colonnes, grand soleil doré au fronton, presse
// à monnaie, balance, paniers de pièces, grande pièce animée (ud.coin),
// lions de pierre gardiens.
// =====================================================================
export function buildImperialMint(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  bx(3.6, 0.14, 3.6, M.stoneD, 0, 0.07, 0, root);
  bx(3.3, 0.14, 3.3, M.stoneM, 0, 0.21, 0, root);      // socle (dessus 0.28)
  const Y0 = 0.28;
  for (let i = 0; i < 2; i++) {                        // marches devant
    const h = Y0 - i * 0.12;
    bx(1.2, h, 0.26, M.stoneL, 0, h / 2, 1.8 + i * 0.26, root);
  }
  // hall ouvert : murs de fond/côtés laqués + colonnes de façade + noyau crème
  bx(2.8, 1.4, 0.16, M.lacquer, 0, Y0 + 0.7, -1.35, root);
  for (const sx of [-1, 1]) bx(0.16, 1.4, 2.2, M.lacquer, sx * 1.35, Y0 + 0.7, -0.35, root);
  bx(2.6, 1.2, 2.0, M.cream, 0, Y0 + 0.6, -0.4, root);
  for (const sx of [-1, 1]) for (const sz of [0, 1])
    cy(0.07, 0.08, 1.4, 8, M.lacquer, sx * 1.15, Y0 + 0.7, sz === 0 ? 0.75 : -1.3, root);
  bx(3.0, 0.1, 2.6, M.lacquerD, 0, Y0 + 1.4, -0.35, root);
  bx(3.0, 0.05, 2.6, M.goldD, 0, Y0 + 1.35, -0.35, root);
  // toit à 4 pans + grand soleil doré au fronton (réf. E33)
  const roof = hipRoofRect(3.3, 2.9, 0.7, M, { finial: true });
  roof.position.set(0, Y0 + 1.45, -0.35);
  root.add(roof);
  const gableSun = sunEmblem(M, 2.4, 8);
  gableSun.position.set(0, Y0 + 1.62, 0.98);
  root.add(gableSun);
  // presse à monnaie dorée dans le hall
  const press = grp(-0.55, Y0, -0.5, root);
  bx(0.7, 0.16, 0.5, M.goldD, 0, 0.08, 0, press);
  for (const sx of [-1, 1]) bx(0.08, 0.9, 0.08, M.goldD, sx * 0.28, 0.53, 0, press);
  bx(0.7, 0.1, 0.14, M.goldD, 0, 1.0, 0, press);
  cy(0.05, 0.05, 0.5, 6, M.gold, 0, 0.72, 0, press);    // vis
  bx(0.34, 0.08, 0.3, M.gold, 0, 0.42, 0, press);       // plateau de frappe
  // balance sur table à droite (devant)
  const table = grp(0.95, Y0, 0.9, root);
  bx(0.7, 0.05, 0.5, M.plank, 0, 0.62, 0, table);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.05, 0.62, 0.05, M.woodD, sx * 0.3, 0.31, sz * 0.2, table);
  cy(0.02, 0.02, 0.5, 5, M.gold, 0, 0.9, 0, table);
  const beam = bx(0.7, 0.03, 0.03, M.gold, 0, 1.15, 0, table);
  beam.rotation.z = 0.08;
  for (const sx of [-1, 1]) {
    cy(0.008, 0.008, 0.18, 4, M.goldD, sx * 0.32, 1.06, 0, table);
    cy(0.09, 0.07, 0.03, 8, M.gold, sx * 0.32, 0.96, 0, table);
  }
  // paniers de pièces (devant, de part et d'autre de l'allée)
  for (const [bxX, bxZ] of [[-1.15, 1.35], [0.35, 1.5]]) {
    cy(0.22, 0.17, 0.2, 8, M.straw, bxX, Y0 + 0.1, bxZ, root);
    const rimB = tor(0.22, 0.02, M.strawD, bxX, Y0 + 0.2, bxZ, root);
    rimB.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      cy(0.06, 0.06, 0.015, 8, M.gold, bxX - 0.08 + i * 0.08, Y0 + 0.21, bxZ + (i % 2) * 0.06 - 0.03, root);
    }
  }
  // grande pièce dorée animée au-dessus de l'entrée (ud.coin — rotation z générique)
  const bigCoin = cy(0.22, 0.22, 0.05, 14, M.goldGlow, 0, Y0 + 1.9, 1.05, root);
  bigCoin.rotation.x = Math.PI / 2;
  root.userData.coin = bigCoin;
  parts.coin = bigCoin;
  // lions de pierre gardiens de part et d'autre des marches
  stoneLion(root, -1.35, 0, 1.75, M, 0.15, 0.75);
  stoneLion(root, 1.35, 0, 1.75, M, -0.15, 0.75);
  // drapeau teamCol au faîtage
  parts.flags.push(wavingFlag(root, 0, Y0 + 1.45 + 0.7, -0.35, 0.8, 0.45, 0.3, M, 1.5, { emblem: true, emblemScale: 0.9, rays: 4 }));

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// POSTE DE RAVITAILLEMENT (empire/supply_post, E34) — aura supply 40 m.
// Grande tente rouge au soleil d'or et liserés dorés, petite tente,
// charrette de balles de riz, dépôt couvert (tonneaux/caisses), nobori
// teamCol.
// =====================================================================
export function buildSupplyPost(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();
  const MT = { ...M, tile: M.straw, tileL: M.strawD, gold: M.strawD, goldD: M.woodD };

  bx(3.8, 0.08, 3.8, M.earth, 0, 0.04, 0, root);
  // grande tente (centre-fond) : plateforme + toile teamCol + toit pyramidal + soleil
  const tx = 0, tz = -0.7;
  bx(2.3, 0.12, 2.1, M.woodD, tx, 0.1, tz, root);
  bx(2.0, 1.1, 1.8, M.teamCloth, tx, 0.71, tz, root);           // toile des murs
  bx(0.7, 0.8, 0.06, M.recess, tx, 0.56, tz + 0.92, root);      // entrée sombre
  const flap = cy(0.09, 0.09, 0.7, 6, M.teamCloth, tx, 1.02, tz + 0.95, root);
  flap.rotation.z = Math.PI / 2;                                 // rabat roulé
  const tentRoof = cn(1.62, 0.75, 4, M.teamCloth, tx, 1.63, tz, root);
  tentRoof.rotation.y = Math.PI / 4;
  for (const sx of [-1, 1]) {                                    // liserés d'or des égouts
    bx(2.35, 0.05, 0.06, M.gold, tx, 1.27, tz + sx * 1.12, root);
    bx(0.06, 0.05, 2.25, M.gold, tx + sx * 1.12, 1.27, tz, root);
  }
  const tentSun = sunEmblem(M, 1.6, 8);
  tentSun.position.set(tx, 0.85, tz + 0.93);
  root.add(tentSun);
  cy(0.02, 0.02, 0.5, 4, M.goldD, tx, 2.2, tz, root);            // mât de faîtage
  parts.flags.push(wavingFlag(root, tx, 2.42, tz, 0.01, 0.4, 0.26, M, 0.7, { emblem: false }));
  // petite tente à gauche
  const sx2 = -1.35, sz2 = 0.5;
  bx(1.1, 0.7, 1.0, M.teamCloth, sx2, 0.43, sz2, root);
  const smallRoof = cn(0.95, 0.5, 4, M.teamCloth, sx2, 1.03, sz2, root);
  smallRoof.rotation.y = Math.PI / 4;
  bx(0.4, 0.5, 0.05, M.recess, sx2, 0.35, sz2 + 0.52, root);
  // dépôt couvert à droite : 4 poteaux + toit + fond, tonneaux et caisses dedans
  const dx0 = 1.25, dz0 = -0.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.045, 0.05, 1.3, 5, M.woodD, dx0 + sx * 0.55, 0.69, dz0 + sz * 0.5, root);
  bx(1.3, 0.9, 0.08, M.plank, dx0, 0.53, dz0 - 0.52, root);
  const depotRoof = tileGableRoof(1.5, 1.4, 0.4, MT, { ridgeOrn: false, cornerTips: false });
  depotRoof.position.set(dx0, 1.34, dz0);
  root.add(depotRoof);
  barrel(root, dx0 - 0.25, 0.08, dz0 - 0.15, M, 0.8);
  crate(root, dx0 + 0.28, 0.08, dz0 - 0.2, 0.3, M, 0.2);
  // charrette de balles de riz (devant)
  const cart = grp(-0.35, 0.08, 1.35, root);
  cart.rotation.y = 0.25;
  bx(1.1, 0.14, 0.6, M.wood, 0, 0.42, 0, cart);
  for (const sx of [-1, 1]) {
    wheel(cart, sx * 0.62, 0.3, 0, 0.3, M, Math.PI / 2, 6);
    const shaft = bx(0.05, 0.05, 0.7, M.woodD, sx * 0.4, 0.38, 0.55, cart);
    shaft.rotation.x = 0.25;
  }
  riceBale(cart, -0.25, 0.62, 0, M, 0.17, 0.42, 0.1);
  riceBale(cart, 0.25, 0.62, 0.05, M, 0.17, 0.42, -0.1);
  riceBale(cart, 0, 0.82, 0.02, M, 0.16, 0.4, 0.05);
  // balles et caisses empilées à droite devant
  riceBale(root, 1.35, 0.26, 1.15, M, 0.2, 0.5, 0.3);
  riceBale(root, 1.35, 0.26, 1.65, M, 0.2, 0.5, 0.3);
  riceBale(root, 1.35, 0.62, 1.4, M, 0.2, 0.5, 0.3);
  crate(root, 0.75, 0.08, 1.7, 0.32, M, -0.3);
  // nobori teamCol au soleil aux deux coins avant
  parts.banners.push(nobori(root, -1.7, 0.08, 1.5, 2.5, 0.36, 0.95, M, 0.9, { emblemScale: 1.2, rays: 4 }));
  parts.banners.push(nobori(root, 1.7, 0.08, 1.9, 2.5, 0.36, 0.95, M, 2.5, { emblemScale: 1.2, rays: 4 }));
  grassTufts(root, -1.6, -1.4, M, 2, 0.8);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// ENTREPÔT (empire/warehouse, E35) — dropoff toutes ressources + aura
// supply 25 m. Étage de pierre + niveau laqué à panels crème, grand
// toit 4 pans orné d'or, large porte centrale, balles de riz empilées
// dedans et dehors, bannières murales teamCol, escalier de pierre.
// =====================================================================
export function buildWarehouse(ctx) {
  const { w = 6, d = 4 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  bx(5.4, 0.1, 3.8, M.stoneD, 0, 0.05, 0, root);
  // étage de pierre (appareil suggéré par 3 lattes de joint)
  bx(5.0, 1.0, 3.2, M.stoneM, 0, 0.6, 0, root);
  for (let j = 1; j <= 3; j++)
    bx(5.02, 0.03, 3.22, M.stoneD, 0, 0.1 + j * 0.25, 0, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.16, 1.0, 0.16, M.stoneL, sx * 2.45, 0.6, sz * 1.55, root);  // chaînages d'angle
  // niveau laqué : panels crème + colonnes + poutres + filet d'or
  bx(4.6, 1.2, 2.8, M.cream, 0, 1.7, 0, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.08, 0.09, 1.2, 8, M.lacquer, sx * 2.25, 1.7, sz * 1.35, root);
  for (const sx of [-1, 1]) cy(0.07, 0.08, 1.2, 8, M.lacquer, sx * 0.85, 1.7, 1.42, root);
  bx(4.7, 0.1, 2.9, M.lacquerD, 0, 2.3, 0, root);
  bx(4.7, 0.05, 2.9, M.goldD, 0, 2.25, 0, root);
  // grand toit à 4 pans à coins relevés et ornements d'or
  const roof = hipRoofRect(5.1, 3.3, 0.95, M, { finial: false });
  roof.position.set(0, 2.35, 0);
  root.add(roof);
  // large porte centrale (recess + encadrement laqué/doré) avec balles dedans
  bx(1.7, 1.5, 0.1, M.recess, 0, 0.85, 1.62, root);
  bx(1.9, 0.1, 0.12, M.goldD, 0, 1.64, 1.63, root);
  for (const sx of [-1, 1]) bx(0.1, 1.6, 0.12, M.lacquerD, sx * 0.9, 0.85, 1.63, root);
  for (let i = 0; i < 3; i++) riceBale(root, -0.5 + i * 0.5, 0.35, 1.5, M, 0.18, 0.44, Math.PI / 2);
  riceBale(root, -0.25, 0.68, 1.5, M, 0.18, 0.44, Math.PI / 2);
  riceBale(root, 0.25, 0.68, 1.5, M, 0.18, 0.44, Math.PI / 2);
  // escalier de pierre devant la porte
  for (let i = 0; i < 2; i++) {
    const h = 0.2 - i * 0.08;
    bx(1.8, h + 0.1, 0.28, M.stoneL, 0, (h + 0.1) / 2, 1.85 + i * 0.28, root);
  }
  // bannières murales teamCol au soleil de part et d'autre de la porte
  parts.banners.push(wallBanner(root, -1.5, 2.1, 1.43, 0, 0.5, 0.95, M, 0.7, { emblemScale: 1.5, rays: 4 }));
  parts.banners.push(wallBanner(root, 1.5, 2.1, 1.43, 0, 0.5, 0.95, M, 2.3, { emblemScale: 1.5, rays: 4 }));
  // piles de balles de riz dehors (pyramides 3-2-1 de chaque côté)
  for (const sx of [-1, 1]) {
    const px = sx * 2.15;
    riceBale(root, px, 0.28, 0.9, M, 0.2, 0.5, 0.2);
    riceBale(root, px, 0.28, 1.45, M, 0.2, 0.5, 0.2);
    riceBale(root, px, 0.28, 2.0, M, 0.2, 0.5, 0.2);
    riceBale(root, px, 0.64, 1.15, M, 0.2, 0.5, 0.2);
    riceBale(root, px, 0.64, 1.7, M, 0.2, 0.5, 0.2);
    riceBale(root, px, 1.0, 1.42, M, 0.2, 0.5, 0.2);
  }
  // tables de tri devant
  for (const sx of [-1, 1]) {
    const t = grp(sx * 1.1, 0.1, 2.35, root);
    bx(0.8, 0.05, 0.45, M.plank, 0, 0.55, 0, t);
    for (const lx of [-1, 1]) bx(0.06, 0.55, 0.4, M.woodD, lx * 0.32, 0.27, 0, t);
  }
  grassTufts(root, -2.5, -1.5, M, 2, 0.8);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// ATELIER DE SIÈGE (empire/siege_workshop, E36) — trains trebuchet.
// Atelier en bois à toit tuiles + bannière soleil, grande grue à roue
// animée avec roue suspendue, trébuchet en construction, roues de
// rechange, madriers, établi.
// =====================================================================
export function buildSiegeWorkshop(ctx) {
  const { w = 6, d = 6 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  bx(5.6, 0.1, 5.6, M.earthD, 0, 0.05, 0, root);
  bx(4.6, 0.05, 3.0, M.stoneL, 0, 0.12, -1.0, root);   // aire pavée de l'atelier
  // atelier en bois (fond gauche) : murs de planches + toit tuiles
  bx(3.0, 1.5, 2.2, M.plank, -1.0, 0.9, -1.4, root);
  for (let i = 0; i < 5; i++)                          // lattes verticales (planches)
    bx(0.08, 1.5, 2.24, M.woodD, -2.2 + i * 0.6, 0.9, -1.4, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    bx(0.12, 1.5, 0.12, M.woodD, -1.0 + sx * 1.45, 0.9, -1.4 + sz * 1.05, root);
  bx(0.8, 1.1, 0.06, M.recess, -1.0, 0.7, -0.29, root); // porte
  const shopRoof = tileGableRoof(3.5, 2.7, 0.7, M);
  shopRoof.position.set(-1.0, 1.65, -1.4);
  root.add(shopRoof);
  parts.banners.push(wallBanner(root, -1.0, 1.5, -0.24, 0, 0.45, 0.85, M, 1.1, { emblemScale: 1.3, rays: 4 }));
  // établi dans l'ouverture + outils
  bx(1.2, 0.08, 0.5, M.wood, -1.0, 0.75, -0.05, root);
  for (const sx of [-1, 1]) bx(0.07, 0.75, 0.4, M.woodD, -1.0 + sx * 0.5, 0.37, -0.05, root);
  bx(0.3, 0.06, 0.1, M.iron, -1.2, 0.82, -0.05, root);
  // roues de rechange contre le mur gauche
  wheel(root, -2.45, 0.55, 0.35, 0.45, M, 0.35, 6);
  wheel(root, -2.3, 0.5, 0.95, 0.38, M, 0.5, 6);
  // grande grue de levage à droite : roue animée + grosse roue suspendue au crochet
  const crane = woodCrane(root, 1.75, 0.1, -0.7, M, 1.05, 0.35);
  parts.spinners.push({ obj: crane.wheel.spin, axis: 'z', speed: 0.5 });
  const hookPivot = grp(0, 0, 0, crane.hook);
  const bigWheel = wheel(hookPivot, 0, -1.5, 0, 0.42, M, 0, 6);
  parts.spinners.push({ obj: bigWheel.spin, axis: 'z', speed: 0.25 });
  parts.sways.push({ pivot: crane.hook, phase: 0.6, amp: 0.04, freq: 0.7 });
  // trébuchet en construction (devant centre-droit) : châssis + roues + montants + bras
  const tb = grp(0.9, 0.1, 1.5, root);
  tb.rotation.y = -0.3;
  for (const sx of [-1, 1]) bx(0.12, 0.12, 2.0, M.woodD, sx * 0.45, 0.28, 0, tb);
  for (const sz of [-1, 1]) bx(1.0, 0.1, 0.12, M.woodD, 0, 0.28, sz * 0.85, tb);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    wheel(tb, sx * 0.55, 0.18, sz * 0.7, 0.18, M, Math.PI / 2, 4);
  for (const sx of [-1, 1]) {
    const up = bx(0.1, 1.3, 0.1, M.wood, sx * 0.35, 0.95, -0.2, tb);
    up.rotation.z = sx * 0.25;
  }
  bx(0.9, 0.1, 0.1, M.wood, 0, 1.5, -0.2, tb);
  const arm = bx(0.1, 0.1, 2.2, M.wood, 0, 1.35, 0.35, tb);
  arm.rotation.x = -0.35;
  bx(0.4, 0.35, 0.4, M.stoneD, 0, 1.05, -0.65, tb);     // contrepoids en pierre
  // madriers empilés (devant gauche) + chevalet de sciage
  for (let i = 0; i < 4; i++)
    bx(1.6, 0.08, 0.22, i % 2 ? M.plank : M.wood, -1.7, 0.16 + i * 0.09, 1.7 + (i % 2) * 0.05, root);
  for (const sx of [-1, 1]) {
    const leg = bx(0.07, 0.7, 0.07, M.woodD, -1.7 + sx * 0.55, 0.45, 2.15, root);
    leg.rotation.z = sx * 0.3;
  }
  // cordages enroulés + caisse
  const coil = tor(0.16, 0.05, M.rope, 0.1, 0.16, 2.3, root);
  coil.rotation.x = Math.PI / 2;
  crate(root, -0.6, 0.1, 2.2, 0.34, M, 0.4);
  rockCluster(root, 2.4, 2.2, M, 2, 0.8);
  grassTufts(root, -2.4, -0.4, M, 2, 0.8);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// DOJO-TEMPLE (empire/dojo_temple, E37) — trains les élites (bâtiment
// héroïque du lot, empreinte 8×8). Temple sur haute plateforme de pierre,
// grand escalier central à balustres blancs, colonnes laquées, double
// toit à coins relevés dorés, grande bannière soleil centrale, lions
// gardiens, érables rouges, brûle-encens fumant (ud.ember), nobori.
// =====================================================================
export function buildDojoTemple(ctx) {
  const { w = 8, d = 8 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  // plateforme de pierre à 2 niveaux
  bx(7.0, 0.25, 6.2, M.stoneD, 0, 0.125, 0, root);
  bx(6.4, 0.65, 5.6, M.stoneM, 0, 0.575, -0.2, root);   // dessus 0.90
  const Y0 = 0.90;
  // balustrade blanche du pourtour (ouverte à l'escalier +Z)
  balustradeRun(root, -3.1, -2.9, 3.1, -2.9, Y0, M, { step: 4.0 });
  balustradeRun(root, -3.1, -2.9, -3.1, 2.5, Y0, M, { step: 4.0 });
  balustradeRun(root, 3.1, -2.9, 3.1, 2.5, Y0, M, { step: 4.0 });
  balustradeRun(root, -3.1, 2.5, -1.3, 2.5, Y0, M, { step: 2.0 });
  balustradeRun(root, 1.3, 2.5, 3.1, 2.5, Y0, M, { step: 2.0 });
  // grand escalier central (4 marches) + balustres inclinés + poteaux à chapiteau d'or
  for (let i = 0; i < 4; i++) {
    const h = Y0 - i * 0.22;
    bx(2.2, h, 0.34, M.stoneL, 0, h / 2, 2.65 + i * 0.34, root);
  }
  for (const sx of [-1, 1]) {
    const rail = bx(0.12, 0.2, 1.7, M.white, sx * 1.25, 0.62, 3.3, root);
    rail.rotation.x = 0.54;
    bx(0.16, 0.75, 0.16, M.white, sx * 1.25, 0.37, 4.15, root);
    bx(0.16, 0.75, 0.16, M.white, sx * 1.25, Y0 + 0.37, 2.5, root);
    sp(0.07, M.gold, sx * 1.25, Y0 + 0.79, 2.5, root, 8);
  }
  // corps du temple : murs crème + fond laqué + colonnes + bande d'or
  bx(4.6, 1.9, 3.2, M.cream, 0, Y0 + 0.95, -0.5, root);
  bx(4.6, 1.9, 0.2, M.lacquer, 0, Y0 + 0.95, -2.0, root);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.1, 0.11, 1.9, 8, M.lacquer, sx * 2.2, Y0 + 0.95, -0.5 + sz * 1.5, root);
  for (const sx of [-1, 0, 1]) {
    if (sx === 0) continue;
    cy(0.09, 0.1, 1.9, 8, M.lacquer, sx * 1.1, Y0 + 0.95, 1.02, root);
  }
  bx(4.7, 0.12, 3.3, M.lacquerD, 0, Y0 + 1.9, -0.5, root);
  bx(4.7, 0.06, 3.3, M.goldD, 0, Y0 + 1.84, -0.5, root);
  // porte centrale à encadrement doré + fenêtres à barreaux
  bx(1.1, 1.4, 0.08, M.recess, 0, Y0 + 0.7, 1.12, root);
  bx(1.3, 0.1, 0.1, M.goldD, 0, Y0 + 1.44, 1.13, root);
  for (const sx of [-1, 1]) bx(0.09, 1.5, 0.1, M.goldD, sx * 0.62, Y0 + 0.75, 1.13, root);
  for (const sx of [-1, 1]) {
    const win = panelWindow(0.5, 0.6, M);
    win.position.set(sx * 1.65, Y0 + 1.0, 1.11);
    root.add(win);
  }
  // double toit : égout bas périphérique + tambour + toit principal à ornements d'or
  const skirt = hipRoofRect(5.3, 3.9, 0.4, M, { goldTrim: false, apexOrn: false, hipDetail: 'none', corners: false });
  skirt.position.set(0, Y0 + 1.96, -0.5);
  root.add(skirt);
  bx(3.4, 0.7, 2.4, M.lacquer, 0, Y0 + 2.45, -0.5, root);
  const mainRoof = hipRoofRect(4.4, 3.4, 0.85, M, { finial: true, hipDetail: 'simple', apexOrn: false, goldTrim: false });
  mainRoof.position.set(0, Y0 + 2.8, -0.5);
  root.add(mainRoof);
  // grande bannière soleil centrale entre les deux toits
  parts.banners.push(wallBanner(root, 0, Y0 + 2.75, 0.75, 0, 0.85, 1.25, M, 1.3, { emblemScale: 2.4, rays: 4 }));
  // lions gardiens de part et d'autre de l'escalier (socle du lion = piédestal)
  for (const sx of [-1, 1]) {
    stoneLion(root, sx * 1.75, 0.25, 3.6, M, sx * -0.12, 1.0);
  }
  // nobori teamCol au pied de l'escalier
  parts.banners.push(nobori(root, -2.6, 0.25, 3.3, 2.2, 0.4, 1.0, M, 0.5, { emblemScale: 1.3, rays: 4 }));
  parts.banners.push(nobori(root, 2.6, 0.25, 3.3, 2.2, 0.4, 1.0, M, 2.1, { emblemScale: 1.3, rays: 4 }));
  // brûle-encens bronze fumant (devant, axe de l'escalier)
  const burner = incenseBurner(root, 0, 0.25, 4.35, M);
  parts.smokes.push(burner.smoke);
  root.userData.ember = burner.ember;
  parts.ember = burner.ember;
  // érables rouges de part et d'autre + rochers/buissons
  for (const [tx2, tz2, ph] of [[-3.3, 1.2, 0.4], [3.3, 1.2, 1.9]]) {
    const tree = blossomTree(root, tx2, 0.25, tz2, M, 1.0, ph, { trunk: M.trunk, bloom: M.maple, bloomD: M.mapleD });
    parts.sways.push({ pivot: tree.canopy, phase: ph, amp: 0.03, freq: 1.0 });
  }
  rockCluster(root, -3.2, -2.2, M, 1, 1.0);
  rockCluster(root, 3.2, -2.2, M, 1, 1.0);
  grassTufts(root, -2.6, 3.9, M, 1, 0.9);
  grassTufts(root, 2.6, 3.9, M, 1, 0.9);

  return { group: root, parts, rig: makeRig(parts) };
}

// =====================================================================
// TOUR DE GUET (empire/watchtower, E38) — def.attack (portée 17).
// Tour carrée en pierre effilée à meurtrières, porte rouge à encadrement,
// 2 grandes bannières soleil, galerie sommitale laquée à garde-corps et
// cloche animée, toit pagode à finial d'or, brasero (ud.ember), nobori.
// =====================================================================
export function buildWatchtower(ctx) {
  const { w = 4, d = 4 } = ctx;
  const M = empireMats(ctx);
  const root = new THREE.Group();
  const parts = newParts();

  bx(3.2, 0.16, 3.2, M.stoneD, 0, 0.08, 0, root);
  bx(2.9, 0.14, 2.9, M.stoneM, 0, 0.23, 0, root);       // plinthe (dessus 0.30)
  const Y0 = 0.30;
  // fût carré effilé (frustum 4 pans tourné à 45°) + 3 bands d'appareil
  const shaftH = 3.4;
  const shaft = cy(1.56, 1.84, shaftH, 4, M.stoneM, 0, Y0 + shaftH / 2, 0, root);
  shaft.rotation.y = Math.PI / 4;
  for (let j = 1; j <= 3; j++) {
    const t = j / 4;
    const r = 1.84 + (1.56 - 1.84) * t;
    const band = cy(r + 0.02, r + 0.02, 0.05, 4, M.stoneD, 0, Y0 + shaftH * t, 0, root);
    band.rotation.y = Math.PI / 4;
  }
  const yTop = Y0 + shaftH;                              // 3.70
  // meurtrières sur les 4 faces (retrait sombre + linteau)
  for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2;
    for (const yy of [2.1]) {
      const t = (yy - Y0) / shaftH;
      const r = (1.84 + (1.56 - 1.84) * t) * Math.SQRT1_2 * 0.98;
      const slit = grp(Math.sin(a) * r, yy, Math.cos(a) * r, root);
      slit.rotation.y = a;
      bx(0.09, 0.42, 0.05, M.recess, 0, 0, 0, slit);
      bx(0.2, 0.06, 0.07, M.stoneL, 0, 0.24, 0.01, slit);
    }
  }
  // porte rouge à double vantail + encadrement de pierre (face +Z)
  const door = windowUnit(0.95, 1.25, { recess: M.recess, frame: M.stoneL }, { arch: true });
  door.position.set(0, Y0 + 0.63, 1.32);
  root.add(door);
  bx(0.44, 1.2, 0.06, M.lacquerD, -0.23, Y0 + 0.6, 1.36, root);
  bx(0.44, 1.2, 0.06, M.lacquerD, 0.23, Y0 + 0.6, 1.36, root);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++)
    sp(0.025, M.gold, sx * 0.23, Y0 + 0.35 + i * 0.5, 1.4, root, 6);
  // 2 grandes bannières soleil sur la façade haute
  parts.banners.push(wallBanner(root, -0.62, yTop - 0.55, 1.18, 0, 0.5, 1.05, M, 0.8, { emblemScale: 1.6, rays: 4 }));
  parts.banners.push(wallBanner(root, 0.62, yTop - 0.55, 1.18, 0, 0.5, 1.05, M, 2.4, { emblemScale: 1.6, rays: 4 }));
  // galerie sommitale laquée : dalle + colonnes + garde-corps + cloche
  bx(2.9, 0.14, 2.9, M.lacquerD, 0, yTop + 0.07, 0, root);
  const gY = yTop + 0.14;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cy(0.07, 0.08, 1.0, 8, M.lacquer, sx * 1.3, gY + 0.5, sz * 1.3, root);
  railingRun(root, -1.3, -1.3, 1.3, -1.3, gY, 0.55, M, { step: 1.3 });
  railingRun(root, -1.3, -1.3, -1.3, 1.3, gY, 0.55, M, { step: 1.3 });
  railingRun(root, 1.3, -1.3, 1.3, 1.3, gY, 0.55, M, { step: 1.3 });
  railingRun(root, -1.3, 1.3, 1.3, 1.3, gY, 0.55, M, { step: 1.3 });
  bx(2.7, 0.1, 0.12, M.lacquerD, 0, gY + 1.0, 0, root);         // poutre de cloche
  const bell = hangBell(root, 0, gY + 1.0, 0, M, 1.0, 0.9);
  parts.sways.push({ pivot: bell.pivot, phase: 0.9, amp: 0.09, freq: 0.9 });
  // toit pagode sommital à finial d'or
  const roof = hipRoofRect(3.1, 3.1, 0.8, M, { finial: true, hipDetail: 'simple', apexOrn: false });
  roof.position.set(0, gY + 1.05, 0);
  root.add(roof);
  // brasero à flamme (ud.ember) près de la porte
  const fire = brazier(root, 1.15, 0.16, 1.55, M);
  root.userData.ember = fire.flame;
  parts.ember = fire.flame;
  // nobori teamCol au soleil flanquant l'entrée
  parts.banners.push(nobori(root, -1.7, 0.16, 1.5, 2.3, 0.36, 0.9, M, 0.6, { emblemScale: 1.2, rays: 4 }));
  parts.banners.push(nobori(root, 1.75, 0.16, 0.9, 2.3, 0.36, 0.9, M, 2.2, { emblemScale: 1.2, rays: 4, faceAngle: 0.4 }));
  rockCluster(root, -1.5, -1.4, M, 2, 0.8);
  grassTufts(root, 1.4, -1.5, M, 2, 0.8);

  return { group: root, parts, rig: makeRig(parts) };
}

// ---------- table exportée (clé = defId, lookup intégrateur : TABLES[faction][def.id]) ----------
export const EmpireBuildingBuilders = {
  pagoda: buildPagoda,
  rice_paddy: buildRicePaddy,
  conscript_barracks: buildConscriptBarracks,
  archery_range: buildArcheryRange,
  engineering_academy: buildEngineeringAcademy,
  imperial_foundry: buildImperialFoundry,
  imperial_mint: buildImperialMint,
  supply_post: buildSupplyPost,
  warehouse: buildWarehouse,
  siege_workshop: buildSiegeWorkshop,
  dojo_temple: buildDojoTemple,
  watchtower: buildWatchtower,
};
