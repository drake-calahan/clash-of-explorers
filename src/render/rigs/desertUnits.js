// Unités de la faction « desert » (Les Tribus des Perles) — rigs articulés
// procéduraux low-poly. Lot 2 de production : 13 builders + table DesertUnitBuilders.
//
// Références art (planches Outreach-Production-v2/Outremer/art) :
//   P1.png : P11 nomad, P12 desert_spear, P13 foot_archer, P14 slinger,
//            P15 horse_archer, P16 camel_rider, P17 pack_camel, P18 sand_assassin,
//            P19 fire_priest.
//   P2.png : P21 satrap, P22 immortal, P23 djinn, P24 war_elephant.
// Identité désert : sable/or #c98a2b, violet #7b3fa0, laiton #d8b04a, ivoire,
// tissus légers. Stats de jeu : data/factions/desert.json.
//
// Contrat d'intégration (identique à rigs/knight.js, sliceUnits.js, ironGuard.js) :
// - buildXxx(ctx) → { group, parts, rig } ; ctx = { game, u, def, mat, pal, teamCol }
//   (mat/palette passés en paramètre : AUCUN import meshFactory — uniquement three
//   vendorisé + le rig sibling humanoid.js). Aucun builder ne lit ctx.game.
// - L'intégrateur câble ces builders dans createUnitMesh (g.add(built.group) ;
//   parts = built.parts ; g.userData.rig = built.rig) ; l'échelle finale
//   (radius/elite) est appliquée par la file commune sur le group racine — les
//   modèles sont construits à TAILLE STANDARD (humanoïde ~1,5 m, cheval ~1,5 m au
//   garrot pattern knight.js, chameau ~1,4 m à la bosse, éléphant ~1,6 m à l'épaule).
// - Orientation : le modèle fait face à +Z (rotation.y = facing de la sim).
// - Matériaux : uniquement via ctx.mat (cache partagé), couleurs en hex number ;
//   jamais de mutation d'un matériau partagé (les lueurs sont animées par ÉCHELLE
//   de mesh, pas par matériau). Pour dériver une teinte : new THREE.Color(hex)
//   .multiplyScalar(k).getHex() passé à mat().
// - parts expose les clés lues par entities.js : humanoïdes legL/legR, armL/armR,
//   weapon, torso, head (fournis par buildHumanoid, étendus ici) ; quadrupèdes
//   legFL/legFR/legBL/legBR (compatible branche beast) + pivots spécifiques.
// - rig.animate(rec, e, dt, time, moving, attacking) pilote TOUTE l'animation :
//   marche indexée sur la DISTANCE parcourue (technique knight.js/humanoid.js),
//   idle (respiration), attaque propre à l'arme (préparation → frappe → récupération,
//   pilotée par rec.swingTimer comme les rigs existants). animate ne mute JAMAIS
//   l'entité de sim : lecture de rec/e, écriture dans les groups Three.js + état
//   interne rec._xxx uniquement.
//
// PRÉCISION INTÉGRATEUR — unité VOLANTE (djinn) : entities.js applique DÉJÀ le
// hover à toute unité taggée 'flying' (rec.group.position.y = alt + 1.6 +
// sin(time*2.2 + id)*0.18, entities.js ~l.248-250). Conséquences tenues ici :
//   - le djinn est construit buste vers le haut, queue de fumée EFFILÉE descendant
//     SOUS l'origine du groupe (retouche revue lot2c — note échelle dans buildDjinn) ;
//   - rig.animate n'écrit AUCUNE translation verticale du root (pas de hover dupliqué) ;
//   - g.userData.hover n'est PAS posé par le builder ;
//   - seuls les éléments SECONDAIRES sont animés (ondulation de la queue de fumée,
//     balancement des bras, flicker des flammes/boules de feu par échelle, respiration
//     du buste à fréquence distincte du hover).
//
// Écarts assumés vs références art (documentés dans le rapport de lot) :
// - immortal : la case P22 montre un scimitare + bouclier rond + carquois ; la spec
//   du lot demande « lance, grand bouclier, casque à jugulaires couvrant le visage ».
//   → spec suivie (lance humanoid + grand bouclier rond doré + masque facial à
//   jugulaires), couleurs de la case conservées (lamellaire or, violet, laiton).
// - djinn : pas de parts legL/legR (esprit sans jambes — queue de fumée) ; pas de
//   wingL/wingR (la case P23 n'a pas d'ailes, et entities.js animerait des ailes
//   en double du rig).

import * as THREE from '../../../vendor/three.module.js';
import { buildHumanoid } from './humanoid.js';

// ---------- helpers de construction locaux (pattern knight.js / ironGuard.js) ----------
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
// Tube droit entre deux points (branches d'arc, lames courbes, cordages, défenses) —
// construction uniquement.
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
// Torus (cercles de bouclier, colliers, anneaux) avec ombres. Plan XY, face +Z.
function tor(r, t, material, x, y, z, parent, rSeg = 6, tSeg = 14) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, rSeg, tSeg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// ---------- kit de matériaux desert (cache partagé ctx.mat, hex fixes) ----------
// Palette desert (meshFactory.js PALETTES.desert) : wood 0x8a6a3a, woodDark 0x6a4f28,
// stone 0xc2a878, roof/accent 0x7b3fa0, cloth 0xc98a2b, metal 0xd8b04a.
function desertKit(ctx) {
  const { mat } = ctx;
  const VIOLET = 0x7b3fa0;
  return {
    sand: mat(0xc98a2b, { roughness: 0.92 }),        // ocre/or — cloth de faction
    sandLight: mat(0xe8d5a8, { roughness: 0.92 }),   // crème — robes claires fluides
    violet: mat(VIOLET, { roughness: 0.92 }),        // violet de faction
    violetDark: mat(new THREE.Color(VIOLET).multiplyScalar(0.72).getHex(), { roughness: 0.95 }),
    night: mat(0x3a2a4a, { roughness: 0.95 }),       // violet très sombre (assassin)
    nightDark: mat(0x241a30, { roughness: 0.95 }),
    brass: mat(0xd8b04a, { metalness: 0.9, roughness: 0.32 }),  // laiton/or
    brassDark: mat(0xa8843a, { metalness: 0.9, roughness: 0.45 }),
    blade: mat(0xd8dce2, { metalness: 1, roughness: 0.25 }),    // lame acier
    leather: mat(0x6a4f28, { roughness: 0.9 }),
    leatherDark: mat(0x4a3524, { roughness: 0.9 }),
    skin: mat(0xb98a5e, { roughness: 0.85 }),        // peau tannée désert
    dark: mat(0x1e1813, { roughness: 0.95 }),        // yeux, crins, sabots
    white: mat(0xe8e8e0, { roughness: 0.7 }),        // panache, barbe blanche
    ivory: mat(0xe8e0c8, { roughness: 0.55 }),       // défenses d'éléphant
    wood: mat(0x8a6a3a, { roughness: 0.9 }),
    woodDark: mat(0x6a4f28, { roughness: 0.9 }),
    rope: mat(0xb8a67e, { roughness: 0.95 }),        // cordages
    burlap: mat(0xc2a878, { roughness: 0.95 }),      // toile de sac
    stone: mat(0x8a8a90, { roughness: 0.95 }),       // pierre de fronde
    stringMat: mat(0xd8c8a0, { roughness: 0.8 }),    // cordes d'arc
    ember: mat(0xff6a2a, { emissive: 0xff6a2a, emissiveIntensity: 1.4, roughness: 0.4 }),
    flame: mat(0xffb03a, { emissive: 0xff8a2a, emissiveIntensity: 1.2, roughness: 0.4 }),
    glow: mat(0xff6a2a, { emissive: 0xff6a2a, emissiveIntensity: 1.0, transparent: true, opacity: 0.35 }),
    spiritSkin: mat(0x9a5a32, { roughness: 0.7, emissive: 0x5a1e08, emissiveIntensity: 0.55 }),
    camel: mat(0xa8885a, { roughness: 0.95 }),       // robe de dromadaire
    camelDark: mat(0x8a6a42, { roughness: 0.95 }),
    horseLight: mat(0xd8d4cc, { roughness: 0.9 }),   // cheval gris clair (P15)
    horseWhite: mat(0xe8e4dc, { roughness: 0.9 }),   // cheval blanc du satrape (P21)
    mane: mat(0x3a2e24, { roughness: 0.95 }),
    hide: mat(0x6a6a72, { roughness: 0.95 }),        // peau d'éléphant
    hideDark: mat(0x55555c, { roughness: 0.95 }),
  };
}

// ---------- add-ons partagés ----------

// Turban enroulé (toutes les cases P1/P2) : dôme tissu + bande + sur-bande + nœud
// + pan retombant. Calé AU-DESSUS des yeux du rig humanoid (yeux en y≈0.09).
// opts.plume + opts.plumeMat : panache (satrape P21). Retourne { group, plume }.
function makeTurban(head, clothMat, bandMat, opts = {}) {
  const g = grp(0, 0, 0, head);
  const dome = sp(0.118, clothMat, 0, 0.16, -0.012, g);
  dome.scale.set(1.02, 0.80, 1.05);
  const band = cy(0.121, 0.121, 0.03, 10, bandMat, 0, 0.125, -0.008, g);
  band.rotation.x = 0.10;
  const wrap2 = cy(0.112, 0.112, 0.024, 10, clothMat, 0, 0.175, -0.012, g);
  wrap2.rotation.x = -0.08;
  sp(0.026, bandMat, 0, 0.225, -0.02, g, 6);                   // nœud sommital
  const flap = bx(0.045, 0.12, 0.018, clothMat, 0.098, 0.06, -0.07, g); // pan
  flap.rotation.z = -0.25;
  flap.rotation.x = 0.15;
  let plume = null;
  if (opts.plume) {
    plume = cn(0.030, 0.20, 5, opts.plumeMat || bandMat, 0, 0.32, -0.04, g);
    plume.rotation.x = -0.30;
  }
  return { group: g, plume };
}

// Cape / manteau / écharpe : pivot aux épaules + panneau + liseré de bas.
// Animée par le rig appelant (rotation.x/z du pivot). Retourne le pivot.
function makeCape(torso, y, z, w, h, clothMat, trimMat) {
  const pivot = grp(0, y, z, torso);
  pivot.rotation.x = 0.18;
  const panel = bx(w, h, 0.02, clothMat, 0, -h / 2, -0.02, pivot);
  panel.rotation.x = 0.05;
  bx(w + 0.02, 0.03, 0.025, trimMat, 0, -h + 0.01, -0.02, pivot);
  return pivot;
}

// Arc composite RECOURBÉ (cases P13/P15) : poignée cuir, branches bois qui partent
// vers l'avant (+Z) puis se recourbent vers l'arrière aux embouts laiton, corde en
// deux moitiés pivotées aux embouts (même convention de draw que humanoid.js).
// Construit dans le repère de la main. Retourne { group, string: { top, bot } }.
function makeCompositeBow(K, parent) {
  const g = grp(0, 0, 0, parent);
  cy(0.020, 0.020, 0.15, 6, K.leather, 0, 0, 0, g);            // poignée
  tube(0, 0.07, 0, 0, 0.27, 0.10, 0.014, K.woodDark, g);       // branche haute
  tube(0, 0.27, 0.10, 0, 0.43, 0.01, 0.012, K.woodDark, g);    // recourbe vers l'arrière
  const tipT = cn(0.016, 0.06, 4, K.brass, 0, 0.46, -0.015, g);
  tipT.rotation.x = -0.5;
  tube(0, -0.07, 0, 0, -0.27, 0.10, 0.014, K.woodDark, g);     // branche basse
  tube(0, -0.27, 0.10, 0, -0.43, 0.01, 0.012, K.woodDark, g);
  const tipB = cn(0.016, 0.06, 4, K.brass, 0, -0.46, -0.015, g);
  tipB.rotation.x = Math.PI + 0.5;
  const stringTop = grp(0, 0.43, 0.01, g);                     // corde : 2 moitiés
  cy(0.005, 0.005, 0.43, 4, K.stringMat, 0, -0.215, 0, stringTop);
  const stringBot = grp(0, -0.43, 0.01, g);
  cy(0.005, 0.005, 0.43, 4, K.stringMat, 0, 0.215, 0, stringBot);
  return { group: g, string: { top: stringTop, bot: stringBot } };
}

// Scimitare / lame courbe (cases P21/P22/P18) : poignée cuir, garde et pommeau
// laiton, lame acier en 3 segments tubulaires courbés vers l'avant (+Z), aplatis
// en X. scale = taille (1 = satrape, 0.62 = lames courtes jumelles de l'assassin).
function makeScimitar(K, parent, scale = 1) {
  const g = grp(0, 0, 0, parent);
  const s = scale;
  cy(0.015 * s, 0.015 * s, 0.09 * s, 6, K.leatherDark, 0, 0, 0, g);
  bx(0.11 * s, 0.018 * s, 0.028 * s, K.brass, 0, 0.05 * s, 0, g);   // garde
  const b1 = tube(0, 0.06 * s, 0, 0, 0.26 * s, 0.015 * s, 0.017 * s, K.blade, g);
  const b2 = tube(0, 0.26 * s, 0.015 * s, 0, 0.44 * s, 0.075 * s, 0.015 * s, K.blade, g);
  const b3 = tube(0, 0.44 * s, 0.075 * s, 0, 0.56 * s, 0.17 * s, 0.012 * s, K.blade, g);
  b1.scale.x = 0.45; b2.scale.x = 0.45; b3.scale.x = 0.45;          // lame aplatie
  const tip = cn(0.010 * s, 0.07 * s, 4, K.blade, 0, 0.585 * s, 0.215 * s, g);
  tip.rotation.x = 1.0;
  tip.scale.x = 0.5;
  sp(0.018 * s, K.brass, 0, -0.055 * s, 0, g, 6);                   // pommeau
  return g;
}

// Bouclier rond doré « à écailles » (cases P12/P16/P22) : disque laiton face +Z,
// cercles concentriques laiton sombre (lecture écailles), bosse centrale.
// r = rayon (0.17-0.19 courant, 0.24 = grand bouclier de l'immortel).
function makeRoundShield(K, parent, r = 0.19, faceMat = null) {
  const g = grp(0, 0, 0.05, parent);
  const face = cy(r, r, 0.025, 14, faceMat || K.brass, 0, 0, 0, g);
  face.rotation.x = Math.PI / 2;                               // disque face +Z
  tor(r - 0.012, 0.014, K.brassDark, 0, 0, 0.012, g, 6, 16);   // jante
  tor(r * 0.62, 0.010, K.brassDark, 0, 0, 0.016, g, 5, 14);    // cercle d'écailles
  sp(r * 0.22, K.brassDark, 0, 0, 0.03, g, 8);                 // bosse
  return g;
}

// Jambe de cavalier à califourchon en tissu (pattern knight.js riderLeg).
function riderLegCloth(parent, side, K, thighMat, shinMat) {
  const thigh = grp(side * 0.11, 0.0, 0.02, parent);
  thigh.rotation.z = side * 0.55;
  thigh.rotation.x = -0.75;
  bx(0.08, 0.20, 0.09, thighMat, 0, -0.10, 0, thigh);
  const knee = grp(0, -0.20, 0, thigh);
  knee.rotation.x = 1.0;
  bx(0.07, 0.18, 0.08, shinMat, 0, -0.09, 0, knee);
  bx(0.08, 0.06, 0.15, K.leatherDark, 0, -0.20, 0.04, knee);   // botte
  return { thigh, knee };
}

// ---------- allure quadrupède indexée sur la DISTANCE (technique knight.js) ----------
// Met à jour st (phase/spd/blend/lx/lz) et pose les rotations des jambes.
// gait : 'gallop' (diagonaux décalés, cheval) | 'pace' (latéral, chameau) |
//        'walk4' (marche à 4 temps, éléphant).
// Retourne { b, p, speedN } pour les animations secondaires du builder.
function quadrupedGait(st, rec, e, dt, moving, stride, legs, gait, speedRef) {
  const px = rec.group.position.x, pz = rec.group.position.z;
  const dist = Math.hypot(px - st.lx, pz - st.lz);
  st.lx = px; st.lz = pz;
  const inst = dt > 0 ? dist / dt : 0;
  st.spd += (inst - st.spd) * Math.min(1, dt * 6);
  const speedN = Math.min(1.4, st.spd / (speedRef || 4));
  if (moving && dist > 1e-5) st.phase = (st.phase + dist / stride) % 1;
  st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 8);
  const b = st.blend, p = st.phase * Math.PI * 2;
  if (gait === 'pace') {
    // chameau : allure latérale — les deux jambes du même côté avancent ensemble
    const sL = Math.sin(p) * 0.45 * b, sR = Math.sin(p + Math.PI) * 0.45 * b;
    legs.FL.hip.rotation.x = sL; legs.BL.hip.rotation.x = sL * 0.85;
    legs.FR.hip.rotation.x = sR; legs.BR.hip.rotation.x = sR * 0.85;
    legs.FL.knee.rotation.x = Math.max(0, Math.sin(p + 1.2)) * 0.55 * b;
    legs.BL.knee.rotation.x = Math.max(0, Math.sin(p + 1.2)) * 0.45 * b;
    legs.FR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.2)) * 0.55 * b;
    legs.BR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.2)) * 0.45 * b;
  } else if (gait === 'walk4') {
    // éléphant : marche à 4 temps (quart de cycle de décalage par jambe)
    const offs = { FL: 0, BR: 0.25, FR: 0.5, BL: 0.75 };
    for (const key of ['FL', 'FR', 'BL', 'BR']) {
      const a = p + offs[key] * Math.PI * 2;
      legs[key].hip.rotation.x = Math.sin(a) * 0.30 * b;
      legs[key].knee.rotation.x = Math.max(0, Math.sin(a + 1.0)) * 0.35 * b;
    }
  } else {
    // galop transverse (pattern knight.js) : paires diagonales décalées d'un demi-cycle
    const sA = Math.sin(p) * 0.80 * b, sB = Math.sin(p + Math.PI) * 0.80 * b;
    legs.FL.hip.rotation.x = sA; legs.BR.hip.rotation.x = sA * 0.9;
    legs.FR.hip.rotation.x = sB; legs.BL.hip.rotation.x = sB * 0.9;
    legs.FL.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 0.95 * b;
    legs.BR.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 0.85 * b;
    legs.FR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 0.95 * b;
    legs.BL.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 0.85 * b;
  }
  return { b, p, speedN };
}

// ---------- châssis de dromadaire (UNE bosse, long cou) — pattern knight.js adapté ----------
// Taille standard : corps pivot y=0.95, bosse ~1.4, tête ~1.7 à l'échelle 1.
// opts.blanket : tapis de selle violet à glandes (camel_rider P16).
// opts.cargo   : bât complet — tapis roulé, coffre, sacs, lampe, cordages (pack_camel P17).
// Retourne { root, body, neck, neckUp, head, legs: {FL,FR,BL,BR}, tail, BODY_Y }.
function camelChassis(K, opts = {}) {
  const root = new THREE.Group();
  const BODY_Y = 0.95;
  const body = grp(0, BODY_Y, 0, root);
  bx(0.34, 0.34, 0.86, K.camel, 0, 0, 0, body);                // barillet
  bx(0.32, 0.32, 0.30, K.camel, 0, -0.02, 0.50, body);         // poitrail
  bx(0.32, 0.30, 0.28, K.camel, 0, 0.01, -0.50, body);         // arrière-main
  const hump = sp(0.19, K.camel, 0, 0.22, -0.08, body);        // UNE bosse (dromadaire)
  hump.scale.set(0.95, 1.15, 1.35);
  // long cou en 2 segments qui slope vers l'avant-haut (+rotation.x = vers +Z)
  const neck = grp(0, 0.08, 0.60, body);
  neck.rotation.x = 0.50;
  bx(0.13, 0.42, 0.15, K.camel, 0, 0.19, 0.04, neck);
  const neckUp = grp(0, 0.38, 0.07, neck);
  neckUp.rotation.x = 0.35;
  bx(0.11, 0.30, 0.13, K.camel, 0, 0.13, 0.03, neckUp);
  const head = grp(0, 0.28, 0.05, neckUp);
  head.rotation.x = -0.80;                                     // museau ramené à l'horizontale
  bx(0.12, 0.13, 0.24, K.camel, 0, 0, 0.08, head);             // crâne
  bx(0.09, 0.09, 0.14, K.camelDark, 0, -0.03, 0.24, head);     // museau
  cn(0.025, 0.07, 4, K.camel, -0.045, 0.09, -0.02, head);      // oreilles
  cn(0.025, 0.07, 4, K.camel, 0.045, 0.09, -0.02, head);
  sp(0.013, K.dark, -0.05, 0.03, 0.14, head, 6);               // yeux
  sp(0.013, K.dark, 0.05, 0.03, 0.14, head, 6);
  bx(0.13, 0.025, 0.03, K.leatherDark, 0, -0.01, 0.16, head);  // bride
  // queue avec toupet
  const tail = grp(0, 0.06, -0.64, body);
  tail.rotation.x = 0.5;
  cy(0.018, 0.018, 0.30, 5, K.camel, 0, -0.15, 0, tail);
  const tuft = cn(0.035, 0.10, 5, K.camelDark, 0, -0.34, 0, tail);
  tuft.rotation.x = Math.PI;
  // jambes longues et fines (pivot hanche/épaule + genou), posées sur le root
  function leg(x, z) {
    const hip = grp(x, 0.90, z, root);
    bx(0.085, 0.44, 0.10, K.camel, 0, -0.22, 0, hip);
    const knee = grp(0, -0.44, 0, hip);
    bx(0.065, 0.38, 0.075, K.camel, 0, -0.19, 0, knee);
    bx(0.10, 0.06, 0.15, K.camelDark, 0, -0.40, 0.03, knee);   // pied « pad »
    return { hip, knee };
  }
  const legs = {
    FL: leg(-0.13, 0.40), FR: leg(0.13, 0.40),
    BL: leg(-0.14, -0.40), BR: leg(0.14, -0.40),
  };
  if (opts.blanket) {
    bx(0.40, 0.03, 0.46, K.violet, 0, 0.17, 0.18, body);       // tapis sous le cavalier
    bx(0.02, 0.22, 0.46, K.violet, -0.19, 0.06, 0.18, body);   // pans latéraux
    bx(0.02, 0.22, 0.46, K.violet, 0.19, 0.06, 0.18, body);
    bx(0.025, 0.025, 0.46, K.brass, -0.20, -0.05, 0.18, body);// liserés or
    bx(0.025, 0.025, 0.46, K.brass, 0.20, -0.05, 0.18, body);
    for (const s of [-1, 1]) for (const z of [0.02, 0.34]) {   // glandes
      const t = cn(0.014, 0.06, 4, K.brass, s * 0.20, -0.09, z, body);
      t.rotation.x = Math.PI;
    }
    bx(0.36, 0.05, 0.05, K.leatherDark, 0, -0.02, 0.52, body);// sangle de poitrail
  }
  if (opts.cargo) {
    // bât de caravane (P17) : tapis roulé violet à embouts laiton
    const roll = cy(0.085, 0.085, 0.52, 8, K.violet, 0, 0.30, -0.34, body);
    roll.rotation.z = Math.PI / 2;
    const capA = cy(0.09, 0.09, 0.03, 8, K.brass, -0.26, 0.30, -0.34, body);
    capA.rotation.z = Math.PI / 2;
    const capB = cy(0.09, 0.09, 0.03, 8, K.brass, 0.26, 0.30, -0.34, body);
    capB.rotation.z = Math.PI / 2;
    // coffre bois cerclé à gauche
    bx(0.20, 0.20, 0.28, K.wood, -0.27, 0.02, -0.16, body);
    bx(0.21, 0.03, 0.29, K.brassDark, -0.27, 0.10, -0.16, body);
    // sacs de toile à droite
    const sack1 = sp(0.12, K.burlap, 0.27, 0.0, -0.20, body);
    sack1.scale.set(0.85, 1.0, 1.2);
    const sack2 = sp(0.10, K.burlap, 0.26, 0.02, 0.02, body);
    sack2.scale.set(0.85, 1.0, 1.1);
    // lampe laiton suspendue + anneau
    sp(0.045, K.brass, 0.30, -0.16, 0.16, body, 8);
    tor(0.02, 0.006, K.brassDark, 0.30, -0.10, 0.16, body, 4, 8);
    // cordages croisés par-dessus le bât
    tube(-0.30, 0.24, 0.10, 0.30, 0.24, -0.30, 0.012, K.rope, body);
    tube(-0.30, 0.24, -0.30, 0.30, 0.24, 0.10, 0.012, K.rope, body);
    tube(0, 0.36, -0.34, 0, 0.10, -0.60, 0.012, K.rope, body);
    // tapis de bât violet à liseré or sous le chargement + glandes
    bx(0.44, 0.03, 0.60, K.violet, 0, 0.15, -0.20, body);
    bx(0.46, 0.02, 0.62, K.brass, 0, 0.13, -0.20, body);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const t = cn(0.015, 0.06, 4, K.violet, sx * 0.21, 0.08, -0.20 + sz * 0.28, body);
      t.rotation.x = Math.PI;
    }
  }
  return { root, body, neck, neckUp, head, legs, tail, BODY_Y };
}

// ---------- châssis de cheval léger — pattern knight.js allégé ----------
// Taille standard : garrot ~0.95 (body pivot y=0.62), pattern knight.js.
// opts.coat/mane : matériaux de robe ; opts.caparison : 'none' | 'light' (P15) |
// 'royal' (P21, panneaux violet à griffons laiton) ; opts.chanfrein : armor de tête.
// Retourne { root, body, neck, head, legs: {FL,FR,BL,BR}, tail, saddle, BODY_Y }.
function horseChassis(K, opts = {}) {
  const coat = opts.coat || K.horseLight;
  const mane = opts.mane || K.mane;
  const root = new THREE.Group();
  const horse = grp(0, 0, 0, root);
  const BODY_Y = 0.62;
  const body = grp(0, BODY_Y, 0, horse);
  bx(0.30, 0.30, 0.28, coat, 0, 0, 0.24, body);                // poitrail
  bx(0.27, 0.27, 0.42, coat, 0, -0.01, -0.02, body);           // barillet
  bx(0.30, 0.28, 0.24, coat, 0, 0.01, -0.30, body);            // arrière-main
  sp(0.15, coat, 0, 0.02, 0.34, body);                         // épaule
  sp(0.15, coat, 0, 0.03, -0.36, body);                        // croupe
  // encolure + tête (convention knight.js : neck.rotation.x = -0.55, tête haute)
  const neck = grp(0, 0.12, 0.32, body);
  neck.rotation.x = -0.55;
  bx(0.13, 0.34, 0.15, coat, 0, 0.15, 0.03, neck);
  bx(0.045, 0.30, 0.05, mane, 0, 0.18, -0.055, neck);          // crinière
  const head = grp(0, 0.32, 0.07, neck);
  head.rotation.x = 0.30;                                      // regard un peu plus level
  bx(0.12, 0.13, 0.22, coat, 0, 0, 0.07, head);                // crâne
  bx(0.09, 0.09, 0.14, coat, 0, -0.035, 0.21, head);           // chanfrein
  cn(0.03, 0.08, 5, coat, -0.045, 0.09, 0, head);              // oreilles
  cn(0.03, 0.08, 5, coat, 0.045, 0.09, 0, head);
  sp(0.012, K.dark, -0.05, 0.02, 0.14, head, 6);               // yeux
  sp(0.012, K.dark, 0.05, 0.02, 0.14, head, 6);
  bx(0.13, 0.02, 0.03, K.leatherDark, 0, -0.02, 0.14, head);   // bride
  if (opts.chanfrein) {                                        // armor de tête (satrape P21)
    bx(0.13, 0.09, 0.18, K.brass, 0, 0.04, 0.09, head);
    cn(0.018, 0.06, 4, K.brass, 0, 0.10, 0.18, head);
    sp(0.022, K.violet, 0, 0.09, 0.13, head, 6);               // gemme violette
  }
  // queue (pivot)
  const tail = grp(0, 0.09, -0.40, body);
  tail.rotation.x = 0.55;
  cn(0.045, 0.30, 5, mane, 0, -0.14, 0, tail);
  cn(0.03, 0.22, 5, mane, -0.025, -0.11, 0.02, tail);
  cn(0.03, 0.22, 5, mane, 0.025, -0.11, -0.02, tail);
  // jambes : pivot épaule/hanche + genou (pattern knight.js horseLeg)
  function leg(x, z) {
    const hip = grp(x, 0.60, z, horse);
    bx(0.08, 0.30, 0.10, coat, 0, -0.15, 0, hip);
    const knee = grp(0, -0.30, 0, hip);
    bx(0.065, 0.22, 0.075, coat, 0, -0.11, 0, knee);
    bx(0.075, 0.055, 0.09, K.dark, 0, -0.245, 0.01, knee);     // sabot
    return { hip, knee };
  }
  const legs = {
    FL: leg(-0.12, 0.27), FR: leg(0.12, 0.27),
    BL: leg(-0.13, -0.29), BR: leg(0.13, -0.29),
  };
  // selle + tapis + pommeau
  const saddle = grp(0, 0.16, 0.0, body);
  bx(0.30, 0.03, 0.30, K.leatherDark, 0, 0, 0, saddle);
  bx(0.22, 0.06, 0.22, K.leather, 0, 0.045, 0, saddle);
  bx(0.09, 0.08, 0.05, K.leather, 0, 0.09, 0.10, saddle);
  if (opts.caparison === 'light') {
    // petit caparaçon violet à glandes (cavalière nomade P15)
    bx(0.32, 0.03, 0.38, K.violet, 0, 0.155, -0.02, body);
    bx(0.02, 0.18, 0.38, K.violet, -0.155, 0.06, -0.02, body);
    bx(0.02, 0.18, 0.38, K.violet, 0.155, 0.06, -0.02, body);
    bx(0.025, 0.02, 0.38, K.brass, -0.16, -0.03, -0.02, body);
    bx(0.025, 0.02, 0.38, K.brass, 0.16, -0.03, -0.02, body);
    for (const s of [-1, 1]) for (const z of [-0.16, 0.12]) {
      const t = cn(0.012, 0.05, 4, K.violet, s * 0.16, -0.07, z, body);
      t.rotation.x = Math.PI;
    }
  } else if (opts.caparison === 'royal') {
    // caparaçon royal violet à liserés or et griffons stylisés (satrape P21)
    const panelL = bx(0.02, 0.28, 0.56, K.violet, -0.155, -0.09, -0.02, body);
    panelL.rotation.z = 0.12;
    const panelR = bx(0.02, 0.28, 0.56, K.violet, 0.155, -0.09, -0.02, body);
    panelR.rotation.z = -0.12;
    bx(0.28, 0.24, 0.02, K.violet, 0, -0.09, -0.38, body);     // pan arrière
    bx(0.24, 0.07, 0.02, K.violetDark, 0, 0.05, 0.35, body);   // collerette de poitrail
    bx(0.025, 0.025, 0.56, K.brass, -0.17, -0.225, -0.02, body);// liserés or
    bx(0.025, 0.025, 0.56, K.brass, 0.17, -0.225, -0.02, body);
    bx(0.28, 0.025, 0.025, K.brass, 0, -0.21, -0.385, body);
    // griffon stylisé (losange + ailes) sur les pans
    function griffin(x, z, ry) {
      const g = grp(x, -0.06, z, body);
      g.rotation.y = ry;
      const d = bx(0.05, 0.05, 0.012, K.brass, 0, 0, 0, g);
      d.rotation.z = Math.PI / 4;
      const w1 = bx(0.06, 0.018, 0.012, K.brass, -0.045, 0.02, 0, g);
      w1.rotation.z = 0.5;
      const w2 = bx(0.06, 0.018, 0.012, K.brass, 0.045, 0.02, 0, g);
      w2.rotation.z = -0.5;
      return g;
    }
    griffin(-0.162, 0.08, -Math.PI / 2);
    griffin(0.162, 0.08, Math.PI / 2);
    griffin(-0.162, -0.16, -Math.PI / 2);
    griffin(0.162, -0.16, Math.PI / 2);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {     // glandes dorées
      const t = cn(0.014, 0.05, 4, K.brass, s * 0.17, -0.26, -0.20 + i * 0.16, body);
      t.rotation.x = Math.PI;
    }
  }
  return { root, body, neck, head, legs, tail, saddle, BODY_Y };
}

// =====================================================================
// P11 — NOMAD (worker). Turban violet, chemise crème, gilet violet à liseré
// or, sarouel ocre, gros sac de toile sur le dos, outre laiton, corde roulée,
// pelle au belt ; pioche à la main droite (outil visible). Attaque = coup de
// pioche de récolte (overhead).
// =====================================================================
export function buildNomad(ctx) {
  const K = desertKit(ctx);
  const built = buildHumanoid(ctx, {
    cloth: 0xe8d5a8, clothDark: 0xc98a2b,       // chemise crème, sarouel ocre
    metal: 0xd8b04a, metalDark: 0xa8843a,
    leather: 0x6a4f28, skin: 0xb98a5e,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  // gilet violet ouvert à liseré or (par-dessus le coffre)
  bx(0.09, 0.26, 0.02, K.violet, -0.095, 0.20, 0.10, P.torso);
  bx(0.09, 0.26, 0.02, K.violet, 0.095, 0.20, 0.10, P.torso);
  bx(0.28, 0.26, 0.02, K.violet, 0, 0.20, -0.10, P.torso);
  bx(0.02, 0.26, 0.022, K.brass, -0.14, 0.20, 0.10, P.torso);
  bx(0.02, 0.26, 0.022, K.brass, 0.14, 0.20, 0.10, P.torso);
  // turban violet à bande laiton + barbe
  makeTurban(P.head, K.violet, K.brass);
  bx(0.085, 0.05, 0.03, K.dark, 0, 0.0, 0.095, P.head);
  // outre laiton et corde roulée à la ceinture
  sp(0.042, K.brass, -0.16, 0.0, 0.07, P.torso, 8);
  const coil = tor(0.045, 0.014, K.rope, 0.155, 0.01, 0.06, P.torso, 5, 10);
  coil.rotation.y = Math.PI / 2;
  // gros sac de toile sur le dos + lien
  const sack = sp(0.15, K.burlap, 0, 0.30, -0.19, P.torso);
  sack.scale.set(1.0, 1.15, 0.75);
  bx(0.10, 0.03, 0.03, K.rope, 0, 0.40, -0.16, P.torso);
  // pelle au belt gauche
  const shovelHandle = cy(0.012, 0.012, 0.30, 4, K.wood, -0.17, -0.08, -0.02, P.torso);
  shovelHandle.rotation.z = 0.3;
  bx(0.05, 0.08, 0.015, K.brassDark, -0.21, -0.22, -0.02, P.torso);
  // pioche (outil de travailleur) dans la main droite
  const tool = grp(0, 0, 0, P.handR);
  cy(0.016, 0.016, 0.46, 5, K.wood, 0, 0.14, 0, tool);          // manche
  bx(0.24, 0.028, 0.028, K.brassDark, 0, 0.36, 0, tool);        // tête
  const pick1 = cn(0.014, 0.08, 4, K.brassDark, -0.13, 0.35, 0, tool);
  pick1.rotation.z = Math.PI / 2 + 0.35;
  const pick2 = cn(0.014, 0.08, 4, K.brassDark, 0.13, 0.35, 0, tool);
  pick2.rotation.z = -Math.PI / 2 - 0.35;
  const parts = { ...P, weapon: tool };
  // animation : rig humanoid + coup de pioche (récolte) à l'attaque
  const REST = { armRX: P.armR.rotation.x, armRZ: P.armR.rotation.z, elRX: P.elbowR.rotation.x };
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      P.armR.rotation.x = REST.armRX - s * 1.5;
      P.armR.rotation.z = REST.armRZ - s * 0.25;
      P.elbowR.rotation.x = REST.elRX + s * 0.35;
      tool.rotation.x = -s * 0.7;
      P.torso.rotation.y += s * 0.25;
      P.torso.rotation.x += s * 0.10;
    } else {
      tool.rotation.x *= 0.85;
    }
  }
  return { group: built.group, parts, rig: { animate } };
}

// =====================================================================
// P12 — DESERT_SPEAR (lancier). Lamellaire or (opts lamellar), jupe violette à
// liseré or, turban violet, écharpe/cape violette flottante, bouclier rond doré
// à écailles (main gauche), lance humanoid à pennant violet (main droite).
// Attaque = estoc de lance (rig humanoid) + secondaires cape/pennant.
// =====================================================================
export function buildDesertSpear(ctx) {
  const K = desertKit(ctx);
  const built = buildHumanoid(ctx, {
    cloth: 0xe8d5a8, clothDark: 0xe0cfa0,       // chemise/pantalon crème
    metal: 0xd8b04a, metalDark: 0xa8843a,       // lamellaire or
    leather: 0x6a4f28, skin: 0xb98a5e,
    helmet: 'none', weapon: 'spear', shield: 'none',
    quiver: false, plume: false, lamellar: true,
  });
  const P = built.parts;
  // jupe violette à liseré or par-dessus les hanches
  bx(0.30, 0.16, 0.02, K.violet, 0, -0.06, 0.10, P.torso);
  bx(0.30, 0.16, 0.02, K.violetDark, 0, -0.06, -0.10, P.torso);
  bx(0.31, 0.025, 0.025, K.brass, 0, -0.14, 0.10, P.torso);
  bx(0.31, 0.025, 0.025, K.brass, 0, -0.14, -0.10, P.torso);
  // turban violet + écharpe flottante
  makeTurban(P.head, K.violet, K.brass);
  const cape = makeCape(P.torso, 0.34, -0.10, 0.26, 0.42, K.violet, K.brass);
  // bouclier rond doré à écailles (main gauche)
  const shield = makeRoundShield(K, P.handL, 0.19, K.brass);
  // pennant violet à soleil or sur la lance (parts.weapon = poignet droit)
  const pennant = grp(0, 1.28, 0, P.weapon);
  bx(0.10, 0.055, 0.008, K.violet, 0.055, 0, 0, pennant);
  sp(0.012, K.brass, 0.055, 0, 0.006, pennant, 6);
  const parts = { ...P, shield, cape, pennant };
  // animation : estoc de lance (rig humanoid) + bras bouclier présenté + cape/pennant
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const a = Math.min(1, dt * 8);
    P.armL.rotation.x += (-0.35 - P.armL.rotation.x) * a;
    P.elbowL.rotation.x += (-0.55 - P.elbowL.rotation.x) * a;
    const st = rec._desertSpear || (rec._desertSpear = { cape: 0.18 });
    const target = moving ? 0.55 : 0.18;
    st.cape += (target - st.cape) * Math.min(1, dt * 5);
    cape.rotation.x = st.cape + Math.sin(time * 2.3 + e.id) * 0.06;
    cape.rotation.z = Math.sin(time * 1.7 + e.id) * 0.05;
    pennant.rotation.y = Math.sin(time * 3.1 + e.id) * 0.35;
  }
  return { group: built.group, parts, rig: { animate } };
}

// =====================================================================
// P13 — FOOT_ARCHER (ranged 15). Arc COMPOSITE recourbé (add-on dédié, main
// gauche) + corde animable, carquois dos (opts quiver), lamellaire or du coffre,
// gilet violet, turban. Attaque = TIR en 2 temps (armé → lâcher), pas de mêlée.
// =====================================================================
export function buildFootArcher(ctx) {
  const K = desertKit(ctx);
  const built = buildHumanoid(ctx, {
    cloth: 0xe8d5a8, clothDark: 0xc98a2b,
    metal: 0xd8b04a, metalDark: 0xa8843a,
    leather: 0x6a4f28, skin: 0xb98a5e,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: true, plume: false, lamellar: true,
  });
  const P = built.parts;
  makeTurban(P.head, K.violet, K.brass);
  bx(0.09, 0.24, 0.02, K.violet, -0.095, 0.20, 0.10, P.torso);  // gilet violet
  bx(0.09, 0.24, 0.02, K.violet, 0.095, 0.20, 0.10, P.torso);
  // arc composite recourbé dans la main GAUCHE
  const bow = makeCompositeBow(K, P.handL);
  const parts = { ...P, weapon: bow.group, bowString: bow.string };
  // pose de tir : bras gauche tendu (arc), droit près de la corde
  const REST = { armLX: -1.25, elLX: -0.10, armRX: -0.35, armRZ: 0, elRX: -0.90 };
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec._footArcher || (rec._footArcher = { draw: 0 });
    // bras gauche : arc tendu en permanence (écrase le ballant générique)
    P.armL.rotation.x = REST.armLX + Math.sin(time * 1.6 + e.id) * 0.02;
    P.armL.rotation.z = 0.08;
    P.elbowL.rotation.x = REST.elLX;
    if (attacking && rec.swingTimer > 0) {
      // tir en 2 temps (chorégraphie humanoid.js) : armé (k 1→0.5) puis lâcher (0.5→0)
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      if (k > 0.5) {
        const d = (1 - k) * 2;
        P.armR.rotation.x = REST.armRX + d * 0.75;
        P.armR.rotation.z = REST.armRZ - d * 0.20;
        P.elbowR.rotation.x = REST.elRX - d * 1.30;
        st.draw = d;
      } else {
        const r = (0.5 - k) * 2;
        P.armR.rotation.x = REST.armRX + 0.75 - r * 1.35;
        P.elbowR.rotation.x = REST.elRX - 1.30 + r * 0.70;
        st.draw = 1 - r;
      }
    } else {
      const a = Math.min(1, dt * 8);
      st.draw += (0 - st.draw) * a;
      P.armR.rotation.x += (REST.armRX - P.armR.rotation.x) * a;
      P.armR.rotation.z += (REST.armRZ - P.armR.rotation.z) * a;
      P.elbowR.rotation.x += (REST.elRX - P.elbowR.rotation.x) * a;
    }
    bow.string.top.rotation.x = st.draw * 0.5;
    bow.string.bot.rotation.x = -st.draw * 0.5;
  }
  return { group: built.group, parts, rig: { animate } };
}

// =====================================================================
// P14 — SLINGER (ranged 11). Fronde : 2 cordes + poche de cuir + pierre sur
// pivot tourbillonnant (main droite), bandelette au poignet gauche, turban ocre,
// gilet violet. Attaque = LANCER CIRCULAIRE au-dessus de la tête (1 tour complet
// d'épaule puis fouetté vers l'avant) — animation de tir, pas de mêlée.
// =====================================================================
export function buildSlinger(ctx) {
  const K = desertKit(ctx);
  const built = buildHumanoid(ctx, {
    cloth: 0xe8d5a8, clothDark: 0xc98a2b,
    metal: 0xd8b04a, metalDark: 0xa8843a,
    leather: 0x6a4f28, skin: 0xb98a5e,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  makeTurban(P.head, K.sand, K.brass);                          // turban ocre (P14)
  bx(0.085, 0.05, 0.03, K.dark, 0, 0.0, 0.095, P.head);        // barbe
  bx(0.09, 0.24, 0.02, K.violet, -0.095, 0.20, 0.10, P.torso);  // gilet violet
  bx(0.09, 0.24, 0.02, K.violet, 0.095, 0.20, 0.10, P.torso);
  // fronde : 2 cordes + poche de cuir + pierre, sur pivot qui tourbillonne
  const slingSpin = grp(0, 0, 0, P.handR);
  tube(0, 0, 0, 0.025, -0.26, 0.05, 0.006, K.rope, slingSpin, 4);
  tube(0, 0, 0, -0.025, -0.26, 0.05, 0.006, K.rope, slingSpin, 4);
  const pouch = sp(0.035, K.leatherDark, 0, -0.28, 0.05, slingSpin, 6);
  pouch.scale.set(1.2, 0.7, 1.0);
  sp(0.022, K.stone, 0, -0.29, 0.05, slingSpin, 6);            // pierre
  cy(0.05, 0.05, 0.03, 6, K.rope, 0, -0.14, 0, P.elbowL);      // bandelette poignet G
  const parts = { ...P, weapon: slingSpin };
  const REST = { armRX: P.armR.rotation.x, armRZ: P.armR.rotation.z, elRX: P.elbowR.rotation.x };
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec._slinger || (rec._slinger = { spin: 0.15 });
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      let torsoY = 0;
      if (k > 0.45) {
        // armé : 1 tour complet de l'épaule au-dessus de la tête
        const d = (1 - k) / 0.55;
        const a = d * Math.PI * 2;
        P.armR.rotation.x = -1.0 - a;
        P.armR.rotation.z = 0.20 + Math.sin(a) * 0.35;
        P.elbowR.rotation.x = REST.elRX - 0.4;
        st.spin = a * 1.5;
        torsoY = Math.sin(a) * 0.15;
      } else {
        // lâcher : fouetté vers l'avant, la fronde se détend
        const r = 1 - k / 0.45;
        P.armR.rotation.x = -1.0 - Math.PI * 2 + r * (Math.PI * 2 - 0.4);
        P.armR.rotation.z = 0.20 * (1 - r);
        P.elbowR.rotation.x = REST.elRX - 0.4 + r * 0.3;
        st.spin = Math.PI * 3 + r * Math.PI * 2;
        torsoY = -r * 0.25;
      }
      P.torso.rotation.y += torsoY;
    } else {
      const a = Math.min(1, dt * 8);
      P.armR.rotation.x += (REST.armRX - P.armR.rotation.x) * a;
      P.armR.rotation.z += (REST.armRZ - P.armR.rotation.z) * a;
      P.elbowR.rotation.x += (REST.elRX - P.elbowR.rotation.x) * a;
      st.spin += (0.15 - st.spin) * a;
    }
    slingSpin.rotation.x = st.spin + (attacking ? 0 : Math.sin(time * 2.0 + e.id) * 0.08);
  }
  return { group: built.group, parts, rig: { animate } };
}

// =====================================================================
// P15 — HORSE_ARCHER (cavalry, ranged 12). Cheval gris clair à petit caparaçon
// violet à glandes (châssis horseChassis 'light') + cavalière capuchonnée
// (capuche violette, chemise crème, sarouel ocre) TIRANT À L'ARC composite à
// cheval : galop indexé distance (pattern knight.js) + tir en 2 temps.
// =====================================================================
export function buildHorseArcher(ctx) {
  const K = desertKit(ctx);
  const root = new THREE.Group();
  const horse = horseChassis(K, { coat: K.horseLight, mane: K.mane, caparison: 'light' });
  root.add(horse.root);
  // ---- cavalière (P15) ----
  const rider = grp(0, 0.84, 0.0, root);
  bx(0.18, 0.10, 0.15, K.sand, 0, 0.03, 0, rider);             // bassin
  const torso = grp(0, 0.09, 0, rider);
  torso.rotation.x = 0.10;
  bx(0.24, 0.24, 0.16, K.sandLight, 0, 0.14, 0, torso);        // chemise crème
  bx(0.25, 0.10, 0.17, K.violet, 0, 0.06, 0, torso);           // ceinture violette
  bx(0.08, 0.20, 0.02, K.violet, -0.08, 0.15, 0.085, torso);   // gilet
  bx(0.08, 0.20, 0.02, K.violet, 0.08, 0.15, 0.085, torso);
  sp(0.06, K.sandLight, -0.14, 0.24, 0, torso);                // épaules
  sp(0.06, K.sandLight, 0.14, 0.24, 0, torso);
  // tête capuchonnée (capuche ouverte sur le visage)
  const head = grp(0, 0.30, 0, torso);
  sp(0.095, K.skin, 0, 0.07, 0.01, head);
  const hood = sp(0.115, K.violet, 0, 0.09, -0.045, head);
  hood.scale.set(1.0, 1.05, 1.1);
  const hoodPoint = cn(0.05, 0.14, 5, K.violet, 0, 0.06, -0.13, head);
  hoodPoint.rotation.x = -2.2;
  sp(0.011, K.dark, -0.035, 0.07, 0.09, head, 6);
  sp(0.011, K.dark, 0.035, 0.07, 0.09, head, 6);
  // carquois dans le dos
  const quiver = grp(0.07, 0.20, -0.12, torso);
  quiver.rotation.z = -0.35;
  quiver.rotation.x = -0.25;
  cy(0.04, 0.034, 0.30, 6, K.leather, 0, 0, 0, quiver);
  for (let i = 0; i < 3; i++) {
    cy(0.005, 0.005, 0.20, 4, K.wood, (i - 1) * 0.016, 0.21, (i % 2) * 0.012 - 0.006, quiver);
    bx(0.018, 0.045, 0.007, K.violet, (i - 1) * 0.016, 0.29, (i % 2) * 0.012 - 0.006, quiver);
  }
  // bras : G porte l'arc composite, R tire la corde
  function arm(side) {
    const shoulder = grp(side * 0.16, 0.22, 0, torso);
    bx(0.06, 0.17, 0.07, K.sandLight, 0, -0.085, 0, shoulder);
    const elbow = grp(0, -0.17, 0, shoulder);
    bx(0.05, 0.15, 0.06, K.skin, 0, -0.075, 0, elbow);         // avant-bras nu
    const hand = grp(0, -0.15, 0, elbow);
    return { shoulder, elbow, hand };
  }
  const armL = arm(-1), armR = arm(1);
  const bow = makeCompositeBow(K, armL.hand);
  cy(0.045, 0.045, 0.05, 6, K.brass, 0, -0.13, 0, armL.elbow); // bracelets laiton
  cy(0.045, 0.045, 0.05, 6, K.brass, 0, -0.13, 0, armR.elbow);
  riderLegCloth(rider, -1, K, K.sand, K.sandLight);
  riderLegCloth(rider, 1, K, K.sand, K.sandLight);
  // cape flottante dans le dos
  const cape = makeCape(torso, 0.24, -0.09, 0.24, 0.38, K.violet, K.brass);
  const parts = {
    legFL: horse.legs.FL.hip, legFR: horse.legs.FR.hip,
    legBL: horse.legs.BL.hip, legBR: horse.legs.BR.hip,
    weapon: bow.group, armL: armL.shoulder, armR: armR.shoulder,
    torso, head, neck: horse.neck, tail: horse.tail, cape,
    bowString: bow.string,
  };
  // ---- animation : galop indexé distance + tir à l'arc à cheval ----
  const STRIDE = 4.2;
  const REST = { armLX: -1.15, elLX: -0.12, armRX: -0.30, armRZ: 0, elRX: -0.85 };
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._horseArcher || (rec._horseArcher = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0, draw: 0, cape: 0.2,
    });
    const { b, p, speedN } = quadrupedGait(st, rec, e, dt, moving, STRIDE, horse.legs, 'gallop', 5.2);
    const bob = Math.abs(Math.sin(p)) * 0.045 * b;
    horse.body.position.y = horse.BODY_Y + bob + (moving ? 0 : Math.sin(time * 1.6 + e.id) * 0.008);
    horse.body.rotation.x = Math.sin(p * 2) * 0.045 * b + speedN * 0.05;
    horse.neck.rotation.x = -0.55 + Math.sin(p + 0.6) * 0.09 * b - speedN * 0.08;
    horse.head.rotation.x = 0.30 + Math.sin(p + 1.0) * 0.05 * b;
    horse.tail.rotation.z = Math.sin(time * 2.2 + e.id) * 0.15 + Math.sin(p) * 0.10 * b;
    horse.tail.rotation.x = 0.55 + speedN * 0.25;
    // cavalière liée à la selle
    rider.position.y = 0.84 + bob * 0.55;
    torso.rotation.x = 0.10 + speedN * 0.16 + Math.sin(p + 0.4) * 0.04 * b;
    torso.rotation.y = Math.sin(p) * 0.04 * b;
    const capeTarget = moving ? 0.55 : 0.20;
    st.cape += (capeTarget - st.cape) * Math.min(1, dt * 5);
    cape.rotation.x = st.cape + Math.sin(time * 2.6 + e.id) * 0.06 + speedN * 0.25;
    cape.rotation.z = Math.sin(time * 1.9 + e.id) * 0.05;
    // bras gauche : arc tendu ; bras droit : tir en 2 temps
    armL.shoulder.rotation.x = REST.armLX + Math.sin(time * 1.6 + e.id) * 0.02;
    armL.shoulder.rotation.z = 0.10;
    armL.elbow.rotation.x = REST.elLX;
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      if (k > 0.5) {
        const d = (1 - k) * 2;
        armR.shoulder.rotation.x = REST.armRX + d * 0.75;
        armR.shoulder.rotation.z = REST.armRZ - d * 0.20;
        armR.elbow.rotation.x = REST.elRX - d * 1.30;
        st.draw = d;
      } else {
        const r = (0.5 - k) * 2;
        armR.shoulder.rotation.x = REST.armRX + 0.75 - r * 1.35;
        armR.elbow.rotation.x = REST.elRX - 1.30 + r * 0.70;
        st.draw = 1 - r;
      }
    } else {
      const a = Math.min(1, dt * 8);
      st.draw += (0 - st.draw) * a;
      armR.shoulder.rotation.x += (REST.armRX - armR.shoulder.rotation.x) * a;
      armR.shoulder.rotation.z += (REST.armRZ - armR.shoulder.rotation.z) * a;
      armR.elbow.rotation.x += (REST.elRX - armR.elbow.rotation.x) * a;
    }
    bow.string.top.rotation.x = st.draw * 0.5;
    bow.string.bot.rotation.x = -st.draw * 0.5;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// P16 — CAMEL_RIDER (cavalry, antiCavalry). Dromadaire de guerre (châssis
// camelChassis, UNE bosse, long cou, tapis violet à glandes) + cavalier lancier :
// robe violette à lamellaire or, turban, bouclier rond doré (main gauche),
// longue lance à pennant violet à soleil or (main droite). Allure latérale
// (pace) indexée distance ; attaque = estoc de lance couché.
// =====================================================================
export function buildCamelRider(ctx) {
  const K = desertKit(ctx);
  const root = new THREE.Group();
  const camel = camelChassis(K, { blanket: true });
  root.add(camel.root);
  // glande violette à la bride du chameau
  const bridleTassel = cn(0.012, 0.05, 4, K.violet, 0.06, -0.06, 0.16, camel.head);
  bridleTassel.rotation.x = Math.PI;
  // ---- cavalier lancier ----
  const rider = grp(0, 1.22, 0.16, root);                      // assis devant la bosse
  bx(0.18, 0.10, 0.15, K.violetDark, 0, 0.03, 0, rider);
  const torso = grp(0, 0.09, 0, rider);
  torso.rotation.x = 0.08;
  bx(0.25, 0.25, 0.17, K.violet, 0, 0.14, 0, torso);           // robe violette
  for (let i = 0; i < 3; i++) {                                // lamellaire or
    bx(0.26, 0.04, 0.18, i % 2 === 0 ? K.brass : K.brassDark, 0, 0.06 + i * 0.055, 0, torso);
  }
  bx(0.27, 0.03, 0.19, K.brass, 0, 0.025, 0, torso);           // liseré bas
  sp(0.065, K.violet, -0.15, 0.25, 0, torso);
  sp(0.065, K.violet, 0.15, 0.25, 0, torso);
  const head = grp(0, 0.31, 0, torso);
  sp(0.095, K.skin, 0, 0.07, 0.01, head);
  bx(0.08, 0.09, 0.08, K.skin, 0, 0.02, 0.05, head);
  sp(0.011, K.dark, -0.035, 0.08, 0.085, head, 6);
  sp(0.011, K.dark, 0.035, 0.08, 0.085, head, 6);
  bx(0.07, 0.04, 0.025, K.dark, 0, -0.01, 0.09, head);         // barbe
  makeTurban(head, K.violet, K.brass);
  function arm(side) {
    const shoulder = grp(side * 0.16, 0.22, 0, torso);
    bx(0.06, 0.17, 0.07, K.violet, 0, -0.085, 0, shoulder);
    const elbow = grp(0, -0.17, 0, shoulder);
    bx(0.05, 0.15, 0.06, K.violetDark, 0, -0.075, 0, elbow);
    const hand = grp(0, -0.15, 0, elbow);
    return { shoulder, elbow, hand };
  }
  const armL = arm(-1), armR = arm(1);
  // bouclier rond doré (main gauche)
  const shield = makeRoundShield(K, armL.hand, 0.17, K.brass);
  // longue lance à pennant (main droite)
  const lance = grp(0, 0, 0, armR.hand);
  cy(0.020, 0.020, 2.5, 5, K.wood, 0, 0.85, 0, lance);         // hampe (-0.40..2.10)
  cy(0.024, 0.024, 0.16, 6, K.leatherDark, 0, 0, 0, lance);    // prise
  bx(0.028, 0.05, 0.028, K.brassDark, 0, 2.02, 0, lance);      // douille
  const tip = cn(0.045, 0.22, 4, K.brass, 0, 2.16, 0, lance);
  tip.scale.z = 0.4;
  const pennant = grp(0, 1.85, 0, lance);
  bx(0.12, 0.06, 0.008, K.violet, 0.065, 0, 0, pennant);
  sp(0.014, K.brass, 0.065, 0, 0.006, pennant, 6);             // soleil or
  const pTassel = cn(0.012, 0.05, 4, K.violet, 0.065, -0.05, 0, pennant);
  pTassel.rotation.x = Math.PI;
  riderLegCloth(rider, -1, K, K.violet, K.violetDark);
  riderLegCloth(rider, 1, K, K.violet, K.violetDark);
  const cape = makeCape(torso, 0.24, -0.09, 0.24, 0.34, K.violet, K.brass);
  const parts = {
    legFL: camel.legs.FL.hip, legFR: camel.legs.FR.hip,
    legBL: camel.legs.BL.hip, legBR: camel.legs.BR.hip,
    weapon: lance, armL: armL.shoulder, armR: armR.shoulder,
    torso, head, neck: camel.neck, tail: camel.tail,
    shield, cape, pennant,
  };
  // ---- animation : allure latérale (pace) + estoc de lance couché ----
  const STRIDE = 3.4;
  const REST = { shX: -0.30, elX: -0.50, lanceX: 0.30 };
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._camelRider || (rec._camelRider = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0, cape: 0.2,
      shX: REST.shX, elX: REST.elX, lanceX: REST.lanceX,
    });
    const { b, p, speedN } = quadrupedGait(st, rec, e, dt, moving, STRIDE, camel.legs, 'pace', 4.2);
    const bob = Math.abs(Math.sin(p)) * 0.04 * b;
    camel.body.position.y = camel.BODY_Y + bob + (moving ? 0 : Math.sin(time * 1.5 + e.id) * 0.008);
    camel.body.rotation.x = Math.sin(p * 2) * 0.03 * b + speedN * 0.04;
    camel.body.rotation.z = Math.sin(p) * 0.03 * b;            // roulis de l'allure latérale
    camel.neck.rotation.x = 0.50 + Math.sin(p + 0.5) * 0.10 * b - speedN * 0.06;
    camel.neckUp.rotation.x = 0.35 + Math.sin(p + 0.9) * 0.08 * b;
    camel.head.rotation.x = -0.80 + Math.sin(p + 1.2) * 0.06 * b;
    camel.tail.rotation.z = Math.sin(time * 2.0 + e.id) * 0.18;
    rider.position.y = 1.22 + bob * 0.5;
    torso.rotation.x = 0.08 + speedN * 0.14 + Math.sin(p + 0.4) * 0.04 * b;
    const capeTarget = moving ? 0.5 : 0.2;
    st.cape += (capeTarget - st.cape) * Math.min(1, dt * 5);
    cape.rotation.x = st.cape + Math.sin(time * 2.4 + e.id) * 0.05 + speedN * 0.2;
    pennant.rotation.y = Math.sin(time * 3.0 + e.id) * 0.35;
    // lance : repos inclinée, estoc couché à l'attaque (compensation de chaîne)
    let tShX = REST.shX, tElX = REST.elX, tLX = REST.lanceX, tZ = 0;
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      tShX = REST.shX - s * 0.55;
      tElX = REST.elX + s * 0.25;
      tLX = REST.lanceX + s * 1.85;                            // hampe couchée vers l'avant
      tZ = s * 0.28;                                           // allonge
      torso.rotation.x += s * 0.12;
      camel.body.rotation.x -= s * 0.05;
    }
    const a = Math.min(1, dt * 10);
    st.shX += (tShX - st.shX) * a;
    st.elX += (tElX - st.elX) * a;
    st.lanceX += (tLX - st.lanceX) * a;
    armR.shoulder.rotation.x = st.shX;
    armR.elbow.rotation.x = st.elX;
    lance.rotation.x = st.lanceX;
    lance.position.z = tZ;
    // bras gauche : bouclier stable devant
    armL.shoulder.rotation.x = -0.45 + Math.sin(p) * 0.05 * b;
    armL.elbow.rotation.x = -0.55;
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// P17 — PACK_CAMEL (beast, packBeast). REMPLACE la branche generic 'pack_camel'
// de meshFactory.js : dromadaire de bât avec chargement complet (tapis roulé
// violet à embouts laiton, coffre bois cerclé, sacs de toile, lampe laiton,
// cordages croisés, tapis de bât à glandes). parts legFL/FR/BL/BR compatibles
// avec la branche beast existante. Attaque (blunt) = petit coup de tête.
// =====================================================================
export function buildPackCamel(ctx) {
  const K = desertKit(ctx);
  const root = new THREE.Group();
  const camel = camelChassis(K, { cargo: true });
  root.add(camel.root);
  const parts = {
    legFL: camel.legs.FL.hip, legFR: camel.legs.FR.hip,
    legBL: camel.legs.BL.hip, legBR: camel.legs.BR.hip,
    weapon: camel.neck,                                        // l'attaque est un coup de tête (lunge du cou)
    torso: camel.body, head: camel.head,
    neck: camel.neck, tail: camel.tail,
  };
  const STRIDE = 3.2;
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._packCamel || (rec._packCamel = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0,
    });
    const { b, p, speedN } = quadrupedGait(st, rec, e, dt, moving, STRIDE, camel.legs, 'pace', 3.2);
    const bob = Math.abs(Math.sin(p)) * 0.035 * b;
    camel.body.position.y = camel.BODY_Y + bob + (moving ? 0 : Math.sin(time * 1.4 + e.id) * 0.007);
    camel.body.rotation.z = Math.sin(p) * 0.035 * b;
    // hochement de tête à la marche + balayage lent au repos
    camel.neck.rotation.x = 0.50 + Math.sin(p + 0.5) * 0.12 * b - speedN * 0.05
      + (moving ? 0 : Math.sin(time * 0.7 + e.id) * 0.06);
    camel.neckUp.rotation.x = 0.35 + Math.sin(p + 1.0) * 0.09 * b;
    camel.head.rotation.x = -0.80 + Math.sin(p + 1.4) * 0.07 * b;
    camel.head.rotation.y = moving ? 0 : Math.sin(time * 0.5 + e.id) * 0.15;
    camel.tail.rotation.z = Math.sin(time * 1.8 + e.id) * 0.20;
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      camel.neck.rotation.x += s * 0.35;                       // tête projetée vers l'avant-bas
      camel.neckUp.rotation.x += s * 0.25;
      camel.body.rotation.x += s * 0.06;
    }
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// P18 — SAND_ASSASSIN (stealth). Robes SOMBRES enveloppantes (pans de jupe
// longs), capuche + voile couvrant le bas du visage (seuls les yeux dépassent),
// collier de perles laiton, lames courtes jumelles (scimitares 0.62, une par
// main). Silhouette furtive BASSE (crouch amorti). Attaque = double lame croisée.
// =====================================================================
export function buildSandAssassin(ctx) {
  const K = desertKit(ctx);
  const built = buildHumanoid(ctx, {
    cloth: 0x3a2a4a, clothDark: 0x2a1e36,       // robes sombres enveloppantes
    metal: 0xa8843a, metalDark: 0x7a5e28,
    leather: 0x2a2018, skin: 0xb98a5e,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  // capuche (ouverte sur les yeux) + pointe + voile sur le bas du visage
  const hood = sp(0.125, K.night, 0, 0.10, -0.05, P.head);
  hood.scale.set(1.0, 1.08, 1.12);
  const hoodPoint = cn(0.045, 0.16, 5, K.night, 0, 0.04, -0.14, P.head);
  hoodPoint.rotation.x = -2.3;
  bx(0.15, 0.09, 0.05, K.nightDark, 0, 0.025, 0.085, P.head);  // voile (bas du visage)
  bx(0.17, 0.035, 0.07, K.night, 0, 0.115, 0.06, P.head);      // bandeau au-dessus des yeux
  // robes enveloppantes : pans de jupe longs autour des hanches
  function robePanel(x, z, ry, w) {
    const g = grp(x, -0.02, z, P.torso);
    g.rotation.y = ry;
    bx(w, 0.42, 0.02, K.night, 0, -0.21, 0, g);
    bx(w + 0.01, 0.03, 0.025, K.violetDark, 0, -0.40, 0, g);   // liseré
    return g;
  }
  robePanel(0, 0.10, 0, 0.24);
  robePanel(0, -0.10, Math.PI, 0.24);
  robePanel(-0.14, 0, Math.PI / 2, 0.20);
  robePanel(0.14, 0, -Math.PI / 2, 0.20);
  // collier de perles laiton
  const beads = tor(0.09, 0.012, K.brass, 0, 0.30, 0.02, P.torso, 5, 12);
  beads.rotation.x = 1.2;
  // lames courtes jumelles, une par main
  const bladeR = makeScimitar(K, P.handR, 0.62);
  const bladeL = makeScimitar(K, P.handL, 0.62);
  const parts = { ...P, weapon: bladeR, bladeL };
  // animation : rig humanoid + silhouette basse + double lame croisée
  const REST = {
    armRX: P.armR.rotation.x, armRZ: P.armR.rotation.z, elRX: P.elbowR.rotation.x,
    armLX: P.armL.rotation.x, armLZ: P.armL.rotation.z, elLX: P.elbowL.rotation.x,
  };
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec._assassin || (rec._assassin = { crouch: 0.35 });
    // silhouette furtive basse : buste abaissé et penché, genoux fléchis
    const crouchTarget = moving ? 0.25 : 0.45;
    st.crouch += (crouchTarget - st.crouch) * Math.min(1, dt * 4);
    const c = st.crouch;
    P.torso.position.y -= c * 0.10;
    P.torso.rotation.x += c * 0.22;
    P.kneeL.rotation.x += c * 0.30;
    P.kneeR.rotation.x += c * 0.30;
    P.head.rotation.x -= c * 0.18;                             // regard qui reste horizontal
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      P.armR.rotation.x = REST.armRX - s * 1.5;
      P.armR.rotation.z = REST.armRZ - s * 0.35;
      P.elbowR.rotation.x = REST.elRX + s * 0.30;
      bladeR.rotation.x = -s * 0.8;
      P.armL.rotation.x = REST.armLX - s * 1.1;
      P.armL.rotation.z = REST.armLZ + s * 0.45;
      P.elbowL.rotation.x = REST.elLX + s * 0.40;
      bladeL.rotation.x = -s * 0.7;
      P.torso.rotation.y += s * 0.30;
    } else {
      bladeR.rotation.x *= 0.85;
      bladeL.rotation.x *= 0.85;
    }
  }
  return { group: built.group, parts, rig: { animate } };
}

// =====================================================================
// P19 — FIRE_PRIEST (ranged 10, projectile fire). Robe longue crème à liserés
// or et flammes stylisées, manteau violet, turban violet/or, barbe blanche ;
// bâton à BRAISE (hampe + cage laiton + braise émissive + halo) main droite,
// ENCENSOIR à chaînes main gauche. Attaque = LANCER DE SORT (bras tendu, braise
// qui flamboie puis se projette) — animation de tir. Lueurs animées par ÉCHELLE
// (jamais de mutation de matériau partagé).
// =====================================================================
export function buildFirePriest(ctx) {
  const K = desertKit(ctx);
  const built = buildHumanoid(ctx, {
    cloth: 0xe8d5a8, clothDark: 0xc98a2b,       // robe crème, pans safran
    metal: 0xd8b04a, metalDark: 0xa8843a,
    leather: 0x6a4f28, skin: 0xb98a5e,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  // robe longue : pans + liseré or + flamme stylisée (ouverts vers l'extérieur
  // pour limiter le clipping des jambes à la marche)
  function robePanel(x, z, ry, w, h, tilt) {
    const g = grp(x, -0.02, z, P.torso);
    g.rotation.y = ry;
    g.rotation.x = tilt;
    bx(w, h, 0.02, K.sandLight, 0, -h / 2, 0, g);
    bx(w + 0.012, 0.035, 0.025, K.brass, 0, -h + 0.02, 0, g);
    cn(0.02, 0.07, 4, K.brass, 0, -h * 0.55, 0.015, g);        // flamme or
    return g;
  }
  robePanel(0, 0.105, 0, 0.26, 0.50, -0.12);
  robePanel(0, -0.105, Math.PI, 0.26, 0.50, 0.12);
  robePanel(-0.15, 0, Math.PI / 2, 0.22, 0.55, 0);
  robePanel(0.15, 0, -Math.PI / 2, 0.22, 0.55, 0);
  // manteau violet à liseré or
  const cape = makeCape(P.torso, 0.34, -0.10, 0.30, 0.50, K.violet, K.brass);
  // turban violet/or + barbe blanche de vieillard
  makeTurban(P.head, K.violet, K.brass);
  bx(0.09, 0.07, 0.03, K.white, 0, -0.005, 0.095, P.head);
  const beardTip = cn(0.03, 0.08, 5, K.white, 0, -0.07, 0.10, P.head);
  beardTip.rotation.x = Math.PI;
  // bâton à braise (main droite)
  const staff = grp(0, 0, 0, P.handR);
  cy(0.016, 0.016, 1.45, 5, K.woodDark, 0, 0.32, 0, staff);    // hampe (-0.40..1.05)
  cy(0.020, 0.020, 0.10, 6, K.leatherDark, 0, 0, 0, staff);    // prise
  for (let i = 0; i < 3; i++) {                                 // cage laiton
    const a = (i / 3) * Math.PI * 2;
    const prong = cn(0.010, 0.14, 4, K.brass, Math.cos(a) * 0.035, 1.10, Math.sin(a) * 0.035, staff);
    prong.rotation.z = -Math.cos(a) * 0.35;
    prong.rotation.x = Math.sin(a) * 0.35;
  }
  cy(0.028, 0.020, 0.05, 6, K.brassDark, 0, 0.98, 0, staff);   // coupe sous la braise
  const ember = sp(0.045, K.ember, 0, 1.06, 0, staff, 8);      // braise émissive
  const halo = sp(0.075, K.glow, 0, 1.06, 0, staff, 8);        // lueur transparente
  // encensoir (main gauche) : 3 chaînes + coupe laiton + braise
  const censer = grp(0, 0, 0, P.handL);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    tube(0, 0, 0, Math.cos(a) * 0.035, -0.16, Math.sin(a) * 0.035, 0.005, K.brassDark, censer, 4);
  }
  cy(0.05, 0.032, 0.05, 8, K.brass, 0, -0.19, 0, censer);
  sp(0.022, K.ember, 0, -0.17, 0, censer, 6);
  const parts = { ...P, weapon: staff, censer, cape, ember, halo };
  // animation : rig humanoid + lueur (échelle) + encensoir pendule + lancer de sort
  const REST = { armRX: P.armR.rotation.x, armRZ: P.armR.rotation.z, elRX: P.elbowR.rotation.x };
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const flick = 1 + Math.sin(time * 7.3 + e.id) * 0.12 + Math.sin(time * 13.1 + e.id * 2) * 0.06;
    ember.scale.setScalar(flick);
    halo.scale.setScalar(flick * (1 + Math.sin(time * 5.1 + e.id) * 0.08));
    censer.rotation.x = Math.sin(time * 1.8 + e.id) * 0.15 + (moving ? 0.25 : 0);
    censer.rotation.z = Math.sin(time * 1.3 + e.id * 1.7) * 0.10;
    cape.rotation.x = 0.18 + (moving ? 0.30 : 0) + Math.sin(time * 2.0 + e.id) * 0.05;
    if (attacking && rec.swingTimer > 0) {
      // lancer de sort : bras tendu vers l'avant, braise qui charge puis se projette
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      P.armR.rotation.x = REST.armRX - s * 1.35;
      P.armR.rotation.z = REST.armRZ - s * 0.15;
      P.elbowR.rotation.x = REST.elRX + s * 0.25;
      staff.rotation.x = -s * 0.35;
      const charge = k > 0.5 ? (1 - k) * 2 : 1 - (0.5 - k) * 2;
      ember.scale.setScalar(flick * (1 + charge * 0.9));
      halo.scale.setScalar(flick * (1 + charge * 1.4));
      P.torso.rotation.x -= s * 0.08;
      P.head.rotation.x -= s * 0.10;
    } else {
      staff.rotation.x *= 0.85;
    }
  }
  return { group: built.group, parts, rig: { animate } };
}

// =====================================================================
// P21 — SATRAP (hero, elite, cavalry). Cheval blanc caparaçonné royal
// violet/or à griffons (horseChassis 'royal' + chanfrein laiton à gemme) +
// cavalier HÉROS : robe violette à lamellaire et liserés or, épaulières laiton,
// turban à PANACHE BLANC, cape royale, scimitare (main droite). Galop indexé
// distance (pattern knight.js) ; attaque = grande coupe de scimitare avec léger
// cabrage du cheval.
// =====================================================================
export function buildSatrap(ctx) {
  const K = desertKit(ctx);
  const root = new THREE.Group();
  const horse = horseChassis(K, {
    coat: K.horseWhite, mane: K.mane, caparison: 'royal', chanfrein: true,
  });
  root.add(horse.root);
  // ---- cavalier héros ----
  const rider = grp(0, 0.84, 0.0, root);
  bx(0.19, 0.11, 0.16, K.brassDark, 0, 0.03, 0, rider);        // bassin cuirassé laiton
  const torso = grp(0, 0.09, 0, rider);
  torso.rotation.x = 0.10;
  bx(0.26, 0.25, 0.17, K.violet, 0, 0.14, 0, torso);           // robe violette
  for (let i = 0; i < 3; i++) {                                // lamellaire or
    bx(0.27, 0.042, 0.18, i % 2 === 0 ? K.brass : K.brassDark, 0, 0.055 + i * 0.06, 0, torso);
  }
  bx(0.28, 0.025, 0.19, K.brass, 0, 0.02, 0, torso);           // liseré
  sp(0.07, K.brass, -0.155, 0.25, 0, torso);                   // épaulières laiton
  sp(0.07, K.brass, 0.155, 0.25, 0, torso);
  cy(0.055, 0.065, 0.05, 8, K.brassDark, 0, 0.28, 0, torso);   // gorgerin
  // tête : turban violet à bande or + panache blanc (P21)
  const head = grp(0, 0.32, 0, torso);
  sp(0.095, K.skin, 0, 0.07, 0.01, head);
  bx(0.08, 0.09, 0.08, K.skin, 0, 0.02, 0.05, head);
  sp(0.011, K.dark, -0.035, 0.08, 0.085, head, 6);
  sp(0.011, K.dark, 0.035, 0.08, 0.085, head, 6);
  bx(0.07, 0.045, 0.025, K.dark, 0, -0.01, 0.09, head);        // barbe
  const turban = makeTurban(head, K.violet, K.brass, { plume: true, plumeMat: K.white });
  // bras (pattern knight.js)
  function arm(side) {
    const shoulder = grp(side * 0.17, 0.22, 0, torso);
    bx(0.07, 0.18, 0.08, K.violet, 0, -0.09, 0, shoulder);
    const elbow = grp(0, -0.18, 0, shoulder);
    bx(0.06, 0.16, 0.07, K.violet, 0, -0.08, 0, elbow);
    const hand = grp(0, -0.16, 0, elbow);
    return { shoulder, elbow, hand };
  }
  const armL = arm(-1), armR = arm(1);
  cy(0.048, 0.048, 0.06, 6, K.brass, 0, -0.12, 0, armL.elbow); // bracelets or
  cy(0.048, 0.048, 0.06, 6, K.brass, 0, -0.12, 0, armR.elbow);
  // scimitare (main droite) ; main gauche aux rênes
  const scimitar = makeScimitar(K, armR.hand, 1.0);
  bx(0.03, 0.03, 0.10, K.leatherDark, 0, -0.14, 0.03, armL.hand);
  riderLegCloth(rider, -1, K, K.violet, K.violetDark);
  riderLegCloth(rider, 1, K, K.violet, K.violetDark);
  // cape royale violette à liseré or
  const cape = makeCape(torso, 0.26, -0.10, 0.30, 0.48, K.violet, K.brass);
  const parts = {
    legFL: horse.legs.FL.hip, legFR: horse.legs.FR.hip,
    legBL: horse.legs.BL.hip, legBR: horse.legs.BR.hip,
    weapon: scimitar, armL: armL.shoulder, armR: armR.shoulder,
    torso, head, neck: horse.neck, tail: horse.tail,
    cape, plume: turban.plume,
  };
  // ---- animation : galop + cape/plume + grande coupe de scimitare ----
  const STRIDE = 4.4;
  const REST = { shX: -0.20, shZ: 0, elX: -0.50, swX: 0.20 };
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._satrap || (rec._satrap = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0, cape: 0.2,
    });
    const { b, p, speedN } = quadrupedGait(st, rec, e, dt, moving, STRIDE, horse.legs, 'gallop', 5.0);
    const bob = Math.abs(Math.sin(p)) * 0.05 * b;
    horse.body.position.y = horse.BODY_Y + bob + (moving ? 0 : Math.sin(time * 1.6 + e.id) * 0.008);
    horse.body.rotation.x = Math.sin(p * 2) * 0.05 * b + speedN * 0.05;
    horse.neck.rotation.x = -0.55 + Math.sin(p + 0.6) * 0.10 * b - speedN * 0.08;
    horse.head.rotation.x = 0.30 + Math.sin(p + 1.0) * 0.06 * b;
    horse.tail.rotation.z = Math.sin(time * 2.2 + e.id) * 0.15 + Math.sin(p) * 0.12 * b;
    horse.tail.rotation.x = 0.55 + speedN * 0.25;
    rider.position.y = 0.84 + bob * 0.55;
    torso.rotation.x = 0.10 + speedN * 0.18 + Math.sin(p + 0.4) * 0.05 * b;
    torso.rotation.y = Math.sin(p) * 0.05 * b;
    const capeTarget = moving ? 0.55 : 0.20;
    st.cape += (capeTarget - st.cape) * Math.min(1, dt * 5);
    cape.rotation.x = st.cape + Math.sin(time * 2.4 + e.id) * 0.06 + speedN * 0.30;
    cape.rotation.z = Math.sin(time * 1.8 + e.id) * 0.05;
    if (turban.plume) {
      turban.plume.rotation.x = -0.30 - speedN * 0.25 + Math.sin(p + 0.5) * 0.08 * b;
    }
    // bras gauche aux rênes
    armL.shoulder.rotation.x = -0.35 + Math.sin(p) * 0.06 * b;
    armL.elbow.rotation.x = -0.55;
    // scimitare : repos haute, grande coupe overhead à l'attaque (pattern knight.js)
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      armR.shoulder.rotation.x = REST.shX - s * 1.7;
      armR.shoulder.rotation.z = REST.shZ - s * 0.3;
      armR.elbow.rotation.x = REST.elX + s * 0.2;
      scimitar.rotation.x = REST.swX - s * 0.9;
      torso.rotation.y += s * 0.35;
      horse.body.rotation.x -= s * 0.10;                       // léger cabrage
      horse.neck.rotation.x -= s * 0.15;
    } else {
      const a = Math.min(1, dt * 8);
      armR.shoulder.rotation.x += (REST.shX - armR.shoulder.rotation.x) * a;
      armR.shoulder.rotation.z += (REST.shZ - armR.shoulder.rotation.z) * a;
      armR.elbow.rotation.x += (REST.elX - armR.elbow.rotation.x) * a;
      scimitar.rotation.x += (REST.swX - scimitar.rotation.x) * a;
    }
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// P22 — IMMORTAL (elite, heavy). Soldat d'élite DISCIPLINÉ : lamellaire or
// légère (opts lamellar), LANCE (spec lot), GRAND bouclier rond doré (r=0.24,
// spec lot), casque à JUGULAIRES COUVRANT LE VISAGE (bol laiton + masque
// facial à fente de vision + jugulaires + garde-nuque, turban violet par-dessus
// — couleurs de la case P22), jupe violette à liseré or, cape courte.
// ÉCART ASSUMÉ vs case P22 (scimitare + carquois) : spec du lot suivie.
// Attaque = estoc de lance discipliné (rig humanoid).
// =====================================================================
export function buildImmortal(ctx) {
  const K = desertKit(ctx);
  const built = buildHumanoid(ctx, {
    cloth: 0x7b3fa0, clothDark: 0x5a2e78,       // violet de faction
    metal: 0xd8b04a, metalDark: 0xa8843a,       // lamellaire or léger
    leather: 0x6a4f28, skin: 0xb98a5e,
    helmet: 'none', weapon: 'spear', shield: 'none',
    quiver: false, plume: false, lamellar: true,
  });
  const P = built.parts;
  // casque à jugulaires couvrant le visage
  const bowl = sp(0.115, K.brass, 0, 0.13, -0.02, P.head);
  bowl.scale.y = 0.85;
  bx(0.15, 0.10, 0.04, K.brass, 0, 0.03, 0.09, P.head);        // masque facial
  bx(0.10, 0.016, 0.012, K.dark, 0, 0.095, 0.108, P.head);     // fente de vision
  bx(0.02, 0.10, 0.08, K.brassDark, -0.10, 0.03, 0.02, P.head);// jugulaires
  bx(0.02, 0.10, 0.08, K.brassDark, 0.10, 0.03, 0.02, P.head);
  cy(0.10, 0.13, 0.05, 8, K.brassDark, 0, 0.04, -0.08, P.head);// garde-nuque
  // turban violet enroulé par-dessus le bol (couleurs de la case)
  const wrap = cy(0.125, 0.125, 0.05, 10, K.violet, 0, 0.165, -0.02, P.head);
  wrap.rotation.x = 0.10;
  sp(0.03, K.brass, 0, 0.21, -0.03, P.head, 6);
  // jupe violette à liseré or
  bx(0.30, 0.16, 0.02, K.violet, 0, -0.06, 0.10, P.torso);
  bx(0.30, 0.16, 0.02, K.violetDark, 0, -0.06, -0.10, P.torso);
  bx(0.31, 0.025, 0.025, K.brass, 0, -0.14, 0.10, P.torso);
  bx(0.31, 0.025, 0.025, K.brass, 0, -0.14, -0.10, P.torso);
  // GRAND bouclier rond doré (main gauche) + gemme violette de la bosse
  const shield = makeRoundShield(K, P.handL, 0.24, K.brass);
  sp(0.03, K.violet, 0, 0, 0.045, shield, 8);
  // cape courte violette
  const cape = makeCape(P.torso, 0.34, -0.10, 0.26, 0.36, K.violet, K.brass);
  const parts = { ...P, shield, cape };
  // animation : estoc de lance (rig humanoid) + grand bouclier présenté + cape
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const a = Math.min(1, dt * 8);
    P.armL.rotation.x += (-0.70 - P.armL.rotation.x) * a;
    P.elbowL.rotation.x += (-0.65 - P.elbowL.rotation.x) * a;
    const st = rec._immortal || (rec._immortal = { cape: 0.15 });
    const target = moving ? 0.45 : 0.15;
    st.cape += (target - st.cape) * Math.min(1, dt * 5);
    cape.rotation.x = st.cape + Math.sin(time * 2.1 + e.id) * 0.05;
  }
  return { group: built.group, parts, rig: { animate } };
}

// =====================================================================
// P23 — DJINN (elite, flying, ranged, fear — armorClass spirit). Esprit de feu
// VOLANT : PAS de jambes — queue de fumée EFFILÉE en 6 segments pivotés (rayons
// décroissants 0,20 → 0,05, ellipsoïdes étirés qui se chevauchent, matériau
// SEMI-TRANSPARENT à opacité dégressive 0,62 → 0,50, décalage latéral alterné
// pour une courbe en S vaporeuse) descendant SOUS l'origine du groupe, animée
// dans rig.animate ; buste nu bronzé à écharpe violette et bijoux laiton ;
// chevelure de flammes ; bras nus à bracelets avec BOULES DE FEU aux mains.
// PRÉCISION INTÉGRATEUR TENUE : le hover de 1.6 m est ajouté par entities.js au
// runtime ; AUCUNE translation verticale du root dans animate ; AUCUN
// userData.hover ; seuls les éléments secondaires sont animés (ondulation de la
// queue, balancement des bras, flicker par échelle, respiration du buste à
// fréquence distincte du hover). Pas de wingL/wingR (pas d'ailes sur la case
// P23). Attaque = projection de la boule de feu (charge puis lâcher) — tir.
// NOTE ÉCHELLE (retouche lot2c) : la file commune de createUnitMesh applique
// scale ×1,431 (radius 0,5 + tag elite) sur le group racine → monde =
// hover(1,6) + local×1,431. La pointe de queue est donc calibrée à ~-0,78 local
// pour rendre ~0,5 m monde au-dessus du sol (0,32..0,68 sur l'oscillation du
// hover) — voir constantes TAIL_* dans le builder.
// =====================================================================
export function buildDjinn(ctx) {
  const K = desertKit(ctx);
  const root = new THREE.Group();
  // ---- queue de fumée EFFILÉE (retouche revue visuelle lot2c) ----
  // 6 segments en chaîne, rayons décroissants 0,20 → 0,05 ; chaque bouffée est
  // un ellipsoïde étiré verticalement (scale.y) et les segments se chevauchent
  // (~48 %) → mèche continue et vaporeuse, plus de « boulets » opaques.
  // Matériau SEMI-TRANSPARENT par segment via ctx.mat : la clé de cache inclut
  // les opts → matériaux dédiés en cache, AUCUNE mutation de matériau partagé.
  // Opacité dégressive 0,62 → 0,50 vers la pointe. Décalage latéral alterné
  // (position.x + rotation.z de base) → courbe en S légère.
  // La queue descend SOUS l'origine du groupe (pointe ≈ -0,78 local) : avec le
  // hover entities.js (1,6 m) ET l'échelle de file ×1,431 (radius 0,5 + elite),
  // la pointe rend à ~0,5 m monde au-dessus du sol → silhouette ancrée.
  // (À -1,1 local la pointe serait à ~0,03 m monde et clipperait au point bas
  // du hover ±0,18 — d'où ce calibrage ; constantes TAIL_* ajustables ci-dessous.)
  const TAIL_RADII = [0.20, 0.16, 0.125, 0.095, 0.07, 0.05];
  const TAIL_STRETCH = 1.8;                  // étirement vertical des bouffées
  const TAIL_BASE_Y = 0.52;                  // jonction sous l'abdomen (torse à 0,60)
  const TAIL_SEG0_DROP = 0.14;               // premier segment sous la jonction
  const TAIL_GAP_K = 0.517;                  // gap = k × (demi-hauteurs adjacentes sommées)
  const TAIL_XOFF = [0, 0.045, -0.035, 0.04, -0.03, 0.025];  // S latéral alterné
  const TAIL_BASE_Z = [0, 0.14, -0.12, 0.13, -0.11, 0.10];   // inclinaison de base alternée
  const SMOKE_HEX = 0x6a4a7a;                // fumée violette claire (fini le « boulet » sombre)
  const tail = grp(0, TAIL_BASE_Y, 0, root);
  const smokeSegs = [];
  const tailBaseZ = [];
  let parentSeg = tail;
  let prevHalfH = 0;
  for (let i = 0; i < TAIL_RADII.length; i++) {
    const r = TAIL_RADII[i];
    const halfH = r * TAIL_STRETCH;
    const gap = i === 0 ? TAIL_SEG0_DROP : TAIL_GAP_K * (prevHalfH + halfH);
    const seg = grp(TAIL_XOFF[i], -gap, 0, parentSeg);
    seg.rotation.z = TAIL_BASE_Z[i];
    const smokeMat = ctx.mat(SMOKE_HEX, {
      roughness: 0.95, transparent: true, opacity: 0.62 - i * 0.024,  // 0,62 → 0,50
      emissive: 0x2a1a3a, emissiveIntensity: 0.55,
    });
    const puff = sp(r, smokeMat, 0, 0, 0, seg);
    puff.scale.set(1, TAIL_STRETCH, 1);
    smokeSegs.push(seg);
    tailBaseZ.push(TAIL_BASE_Z[i]);
    parentSeg = seg;
    prevHalfH = halfH;
  }
  // buste (esprit) au sommet de la queue
  const torso = grp(0, 0.60, 0, root);
  bx(0.28, 0.28, 0.17, K.spiritSkin, 0, 0.14, 0, torso);       // torse nu bronzé
  bx(0.24, 0.08, 0.15, K.spiritSkin, 0, -0.01, 0, torso);      // abdomen
  const sash = bx(0.30, 0.06, 0.19, K.violet, 0, 0.06, 0, torso); // écharpe violette
  sash.rotation.z = 0.35;
  const necklace = tor(0.075, 0.012, K.brass, 0, 0.24, 0.03, torso, 5, 12);
  necklace.rotation.x = 1.25;
  // tête + chevelure de flammes + yeux de braise
  const head = grp(0, 0.34, 0, torso);
  sp(0.095, K.spiritSkin, 0, 0.06, 0.01, head);
  bx(0.07, 0.07, 0.07, K.spiritSkin, 0, 0.01, 0.05, head);
  sp(0.014, K.ember, -0.035, 0.07, 0.085, head, 6);
  sp(0.014, K.ember, 0.035, 0.07, 0.085, head, 6);
  sp(0.012, K.brass, -0.095, 0.03, 0.01, head, 6);             // boucles d'oreilles
  sp(0.012, K.brass, 0.095, 0.03, 0.01, head, 6);
  const hairFlames = [];
  for (let i = 0; i < 4; i++) {
    const f = cn(0.028 - i * 0.004, 0.16 + (i % 2) * 0.06, 5, K.flame,
      (i - 1.5) * 0.035, 0.16 + (i % 2) * 0.02, -0.03 - i * 0.01, head);
    f.rotation.x = -0.35 - i * 0.12;
    hairFlames.push(f);
  }
  const beardFlame = cn(0.022, 0.09, 5, K.flame, 0, -0.05, 0.08, head);
  beardFlame.rotation.x = Math.PI - 0.3;
  // bras nus à bracelets laiton + boules de feu aux mains
  function arm(side) {
    const shoulder = grp(side * 0.19, 0.24, 0, torso);
    bx(0.065, 0.18, 0.075, K.spiritSkin, 0, -0.09, 0, shoulder);
    cy(0.042, 0.042, 0.04, 6, K.brass, 0, -0.15, 0, shoulder);
    const elbow = grp(0, -0.18, 0, shoulder);
    bx(0.055, 0.16, 0.065, K.spiritSkin, 0, -0.08, 0, elbow);
    cy(0.040, 0.040, 0.035, 6, K.brass, 0, -0.13, 0, elbow);
    const hand = grp(0, -0.16, 0, elbow);
    return { shoulder, elbow, hand };
  }
  const armL = arm(-1), armR = arm(1);
  function fireball(parent) {
    const g = grp(0, -0.03, 0.02, parent);
    const core = sp(0.05, K.ember, 0, 0, 0, g, 8);
    const glow = sp(0.085, K.glow, 0, 0, 0, g, 8);
    return { group: g, core, glow };
  }
  const fireL = fireball(armL.hand);
  const fireR = fireball(armR.hand);
  const parts = {
    torso, head,
    armL: armL.shoulder, armR: armR.shoulder,
    elbowL: armL.elbow, elbowR: armR.elbow,
    handL: armL.hand, handR: armR.hand,
    weapon: fireR.group, fireL: fireL.group,
    tail,
  };
  // animation : OSCILLATIONS SECONDIAIRES UNIQUEMENT (précision intégrateur).
  // Aucune écriture de root.position ; phase indexée sur la distance pour la
  // traîne et le balancement.
  const REST = { armLX: -0.25, armLZ: 0.30, armRX: -0.25, armRZ: -0.30, elLX: -0.35, elRX: -0.35 };
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._djinn || (rec._djinn = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0, cast: 1,
    });
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dist = Math.hypot(px - st.lx, pz - st.lz);
    st.lx = px; st.lz = pz;
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 6);
    const speedN = Math.min(1.2, st.spd / 4.0);
    if (moving && dist > 1e-5) st.phase = (st.phase + dist / 2.6) % 1;
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 8);
    const b = st.blend, p = st.phase * Math.PI * 2;
    // queue de fumée : ondulation en chaîne retardée sur les 6 segments
    // (amplitude croissante vers la pointe, par-dessus l'inclinaison de base
    // en S) + traîne vers l'ARRIÈRE à la vitesse (rotation.x positive = le bas
    // de la chaîne pendante bascule vers -Z). Aucune écriture de root.position.
    for (let i = 0; i < smokeSegs.length; i++) {
      const seg = smokeSegs[i];
      const amp = 0.05 + i * 0.03;
      seg.rotation.z = tailBaseZ[i] + Math.sin(time * 2.0 + e.id + i * 0.9) * amp
        + Math.sin(p + i * 0.7) * 0.05 * b;
      seg.rotation.x = Math.cos(time * 1.6 + e.id + i * 0.7) * 0.05 + speedN * 0.05 * (i + 1);
    }
    tail.rotation.y = time * 0.6 + e.id;                       // lente vrille
    // buste : respiration (fréquence 1.6, distincte du hover 2.2) + inclinaison
    torso.rotation.x = speedN * 0.22 + Math.sin(time * 1.6 + e.id) * 0.03;
    torso.rotation.y = Math.sin(time * 0.9 + e.id) * 0.05;
    torso.position.y = 0.60 + Math.sin(time * 1.6 + e.id) * 0.015;
    head.rotation.x = -speedN * 0.15 + Math.sin(time * 1.6 + e.id + 1) * 0.02;
    // chevelure de flammes : flicker
    for (let i = 0; i < hairFlames.length; i++) {
      hairFlames[i].rotation.x = -0.35 - i * 0.12 + Math.sin(time * 6.0 + e.id + i * 1.3) * 0.10;
      hairFlames[i].scale.y = 1 + Math.sin(time * 8.0 + e.id + i) * 0.12;
    }
    // bras : balancement libre ; attaque = projection de la boule de feu (droite)
    const a = Math.min(1, dt * 8);
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      armR.shoulder.rotation.x = REST.armRX - s * 1.45;
      armR.shoulder.rotation.z = REST.armRZ + s * 0.20;
      armR.elbow.rotation.x = REST.elRX + s * 0.30;
      armL.shoulder.rotation.x = REST.armLX + Math.sin(time * 1.8 + e.id + 1.2) * 0.08;
      armL.shoulder.rotation.z = REST.armLZ;
      torso.rotation.y += s * 0.25;
      // charge (k 1→0.5) puis projection (0.5→0) : la boule grossit puis rétrécit
      st.cast = k > 0.5 ? 1 + (1 - k) * 2 * 0.9 : 1.9 - (0.5 - k) * 2 * 1.5;
    } else {
      armR.shoulder.rotation.x += (REST.armRX + Math.sin(time * 1.8 + e.id) * 0.08 + speedN * 0.25 - armR.shoulder.rotation.x) * a;
      armR.shoulder.rotation.z += (REST.armRZ - armR.shoulder.rotation.z) * a;
      armR.elbow.rotation.x += (REST.elRX - armR.elbow.rotation.x) * a;
      armL.shoulder.rotation.x += (REST.armLX + Math.sin(time * 1.8 + e.id + 1.2) * 0.08 + speedN * 0.25 - armL.shoulder.rotation.x) * a;
      armL.shoulder.rotation.z += (REST.armLZ - armL.shoulder.rotation.z) * a;
      armL.elbow.rotation.x += (REST.elLX - armL.elbow.rotation.x) * a;
      st.cast += (1 - st.cast) * a;
    }
    // boules de feu : flicker d'échelle + charge/projection (jamais de matériau muté)
    const flick = 1 + Math.sin(time * 9.0 + e.id) * 0.10 + Math.sin(time * 14.7 + e.id * 2) * 0.05;
    fireR.core.scale.setScalar(flick * st.cast);
    fireR.glow.scale.setScalar(flick * st.cast * (1 + Math.sin(time * 5.3 + e.id) * 0.08));
    fireL.core.scale.setScalar(flick * (1 + Math.sin(time * 7.7 + e.id + 2) * 0.10));
    fireL.glow.scale.setScalar(flick * 1.05);
  }
  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// P24 — WAR_ELEPHANT (beast, fear, siege). REMPLACE la branche generic
// 'war_elephant' de meshFactory.js : éléphant massif à DÉFENSES D'IVOIRE
// courbées, harnachement de guerre (caparaçon teamCol + liserés/glandes or,
// chanfrein laiton à gemme violette, bracelets or aux jambes avant), TOUR DE
// COMBAT légère en bois sur le dos (plateforme, poteaux, garde-corps, toit
// violet pyramidal à fleuron or, pennant) avec GUETTEUR. parts legFL/FR/BL/BR +
// trunk (trompe en 3 segments) animée dans rig.animate (balancement à la
// marche + levée/abattue à l'attaque). Marche à 4 temps indexée distance.
// =====================================================================
export function buildWarElephant(ctx) {
  const K = desertKit(ctx);
  const root = new THREE.Group();
  const BODY_Y = 1.05;
  const body = grp(0, BODY_Y, 0, root);
  bx(0.88, 0.78, 1.50, K.hide, 0, 0, 0, body);                 // barillet massif
  bx(0.82, 0.74, 0.46, K.hide, 0, -0.02, 0.90, body);          // poitrail
  bx(0.84, 0.72, 0.46, K.hide, 0, 0.01, -0.90, body);          // arrière-main
  const back = sp(0.40, K.hide, 0, 0.30, -0.10, body);         // dos voûté
  back.scale.set(1.0, 0.55, 1.6);
  // tête (pivot) + grandes oreilles + défenses ivoire
  const head = grp(0, 0.28, 1.08, body);
  const skull = sp(0.32, K.hide, 0, 0.06, 0.18, head);
  skull.scale.set(1.0, 1.05, 1.15);
  bx(0.30, 0.26, 0.30, K.hide, 0, -0.10, 0.34, head);          // face
  const earL = bx(0.05, 0.46, 0.34, K.hideDark, -0.34, 0.0, -0.04, head);
  earL.rotation.z = 0.22;
  const earR = bx(0.05, 0.46, 0.34, K.hideDark, 0.34, 0.0, -0.04, head);
  earR.rotation.z = -0.22;
  sp(0.020, K.dark, -0.13, 0.10, 0.42, head, 6);               // yeux
  sp(0.020, K.dark, 0.13, 0.10, 0.42, head, 6);
  // défenses en ivoire courbées vers l'avant-haut — silhouette clé (P24)
  for (const s of [-1, 1]) {
    tube(s * 0.16, -0.18, 0.42, s * 0.22, -0.30, 0.72, 0.035, K.ivory, head);
    tube(s * 0.22, -0.30, 0.72, s * 0.20, -0.16, 0.98, 0.026, K.ivory, head);
    const tTip = cn(0.018, 0.10, 5, K.ivory, s * 0.19, -0.08, 1.04, head);
    tTip.rotation.x = 1.1;
  }
  // trompe : chaîne de 3 segments pivotés (parts.trunk = parts.weapon)
  const trunk = grp(0, -0.20, 0.46, head);
  trunk.rotation.x = -0.35;                                    // pend vers l'avant-bas
  cy(0.085, 0.105, 0.38, 6, K.hide, 0, -0.19, 0.02, trunk);
  const trunk2 = grp(0, -0.36, 0.04, trunk);
  trunk2.rotation.x = -0.25;
  cy(0.065, 0.085, 0.34, 6, K.hide, 0, -0.17, 0.01, trunk2);
  const trunk3 = grp(0, -0.32, 0.02, trunk2);
  trunk3.rotation.x = -0.15;
  cy(0.045, 0.065, 0.28, 6, K.hide, 0, -0.14, 0, trunk3);
  sp(0.05, K.hideDark, 0, -0.28, 0, trunk3, 6);                // bout de la trompe
  // armor de tête laiton + gemme violette (harnachement de guerre P24)
  bx(0.34, 0.10, 0.26, K.brass, 0, 0.20, 0.22, head);          // chanfrein
  sp(0.035, K.violet, 0, 0.26, 0.30, head, 8);                 // gemme frontale
  bx(0.36, 0.03, 0.28, K.brassDark, 0, 0.14, 0.22, head);
  // jambes massives + bracelets laiton (pivots hanche/genou, posées sur le root)
  function leg(x, z, front) {
    const hip = grp(x, 1.00, z, root);
    bx(0.22, 0.50, 0.24, K.hide, 0, -0.25, 0, hip);
    const knee = grp(0, -0.50, 0, hip);
    bx(0.20, 0.42, 0.22, K.hide, 0, -0.21, 0, knee);
    bx(0.24, 0.10, 0.28, K.hideDark, 0, -0.45, 0.02, knee);    // pied
    if (front) cy(0.115, 0.115, 0.06, 8, K.brass, 0, -0.30, 0, knee); // bracelet or
    return { hip, knee };
  }
  const legs = {
    FL: leg(-0.28, 0.58, true), FR: leg(0.28, 0.58, true),
    BL: leg(-0.30, -0.58, false), BR: leg(0.30, -0.58, false),
  };
  // queue à toupet
  const tail = grp(0, 0.10, -1.12, body);
  tail.rotation.x = 0.35;
  cy(0.025, 0.025, 0.40, 5, K.hide, 0, -0.20, 0, tail);
  const tailTuft = cn(0.05, 0.12, 5, K.dark, 0, -0.44, 0, tail);
  tailTuft.rotation.x = Math.PI;
  // caparaçon de guerre : panneaux teamCol + liserés/glandes or (spec lot)
  const teamHex = ctx.teamCol ? ctx.teamCol.getHex() : 0x7b3fa0;
  const caparisonMat = ctx.mat(teamHex, { roughness: 0.92 });
  const panelL = bx(0.02, 0.50, 1.20, caparisonMat, -0.45, -0.12, 0, body);
  panelL.rotation.z = 0.10;
  const panelR = bx(0.02, 0.50, 1.20, caparisonMat, 0.45, -0.12, 0, body);
  panelR.rotation.z = -0.10;
  bx(0.02, 0.03, 1.20, K.brass, -0.46, -0.36, 0, body);        // liserés or
  bx(0.02, 0.03, 1.20, K.brass, 0.46, -0.36, 0, body);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {       // glandes
    const t = cn(0.016, 0.07, 4, K.brass, s * 0.46, -0.42, -0.45 + i * 0.30, body);
    t.rotation.x = Math.PI;
  }
  // harnais de poitrail violet à boucle laiton
  bx(0.86, 0.08, 0.06, K.violet, 0, -0.10, 1.12, body);
  sp(0.04, K.brass, 0, -0.10, 1.16, body, 8);
  // ---- tour de combat légère en bois (howdah) + guetteur ----
  const howdah = grp(0, 0.42, -0.18, body);
  bx(0.66, 0.06, 0.66, K.wood, 0, 0, 0, howdah);               // plateforme
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cy(0.022, 0.022, 0.42, 5, K.woodDark, sx * 0.28, 0.24, sz * 0.28, howdah);
  }
  bx(0.62, 0.03, 0.03, K.woodDark, 0, 0.44, 0.28, howdah);     // garde-corps
  bx(0.62, 0.03, 0.03, K.woodDark, 0, 0.44, -0.28, howdah);
  bx(0.03, 0.03, 0.62, K.woodDark, -0.28, 0.44, 0, howdah);
  bx(0.03, 0.03, 0.62, K.woodDark, 0.28, 0.44, 0, howdah);
  const canopy = cn(0.52, 0.20, 4, K.violet, 0, 0.60, 0, howdah); // toit pyramidal violet
  canopy.rotation.y = Math.PI / 4;
  sp(0.03, K.brass, 0, 0.72, 0, howdah, 6);                    // fleuron or
  bx(0.54, 0.02, 0.54, K.brass, 0, 0.50, 0, howdah);           // liseré du toit
  // guetteur (silhouette simple) dans la tour
  const lookout = grp(0, 0.03, 0, howdah);
  bx(0.09, 0.10, 0.07, K.sand, 0, 0.01, 0, lookout);           // jambes
  bx(0.10, 0.16, 0.08, K.sandLight, 0, 0.14, 0, lookout);      // buste crème
  sp(0.055, K.skin, 0, 0.26, 0, lookout, 8);                   // tête
  const lTurban = sp(0.065, K.violet, 0, 0.30, -0.01, lookout, 8);
  lTurban.scale.y = 0.7;
  bx(0.02, 0.20, 0.02, K.woodDark, 0.10, 0.16, 0.02, lookout);// lance du guetteur
  cn(0.015, 0.05, 4, K.brass, 0.10, 0.28, 0.02, lookout);
  // pennant violet au coin arrière de la tour
  const flagPole = grp(-0.28, 0.45, -0.28, howdah);
  cy(0.012, 0.012, 0.50, 4, K.woodDark, 0, 0.25, 0, flagPole);
  const flag = grp(0, 0.46, 0, flagPole);
  bx(0.16, 0.09, 0.008, K.violet, 0.08, 0, 0, flag);
  sp(0.014, K.brass, 0.08, 0, 0.006, flag, 6);
  const parts = {
    legFL: legs.FL.hip, legFR: legs.FR.hip,
    legBL: legs.BL.hip, legBR: legs.BR.hip,
    weapon: trunk,                                              // l'attaque est un coup de trompe
    trunk, head, tail, torso: body, howdah, flag,
  };
  // ---- animation : marche 4 temps indexée distance + trompe + charge ----
  const STRIDE = 3.6;
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._warElephant || (rec._warElephant = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0,
    });
    const { b, p, speedN } = quadrupedGait(st, rec, e, dt, moving, STRIDE, legs, 'walk4', 2.6);
    const bob = Math.abs(Math.sin(p)) * 0.035 * b;
    body.position.y = BODY_Y + bob + (moving ? 0 : Math.sin(time * 1.2 + e.id) * 0.006);
    body.rotation.z = Math.sin(p) * 0.045 * b;                 // balancement latéral massif
    body.rotation.x = Math.sin(p * 2) * 0.02 * b + speedN * 0.03;
    head.rotation.x = Math.sin(p + 0.8) * 0.05 * b;
    head.rotation.z = Math.sin(p * 0.5) * 0.03 * b;
    earL.rotation.z = 0.22 + Math.sin(time * 1.4 + e.id) * 0.06 + Math.sin(p) * 0.05 * b;
    earR.rotation.z = -0.22 - Math.sin(time * 1.4 + e.id + 0.5) * 0.06 - Math.sin(p) * 0.05 * b;
    tail.rotation.z = Math.sin(time * 1.6 + e.id) * 0.20;
    // trompe : balancement à la marche (mandat) + lent balayage au repos
    trunk.rotation.x = -0.35 + Math.sin(p + 0.4) * 0.15 * b
      + (moving ? 0 : Math.sin(time * 0.9 + e.id) * 0.08);
    trunk.rotation.z = Math.sin(p * 0.5 + 1.0) * 0.15 * b + Math.sin(time * 0.7 + e.id) * 0.08;
    trunk2.rotation.x = -0.25 + Math.sin(p + 0.9) * 0.12 * b;
    trunk3.rotation.x = -0.15 + Math.sin(p + 1.4) * 0.08 * b;
    flag.rotation.y = Math.sin(time * 2.6 + e.id) * 0.35 + speedN * 0.3;
    // attaque (blunt/siège) : trompe levée vers le haut-avant puis abattue + charge
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      trunk.rotation.x -= s * 1.15;
      trunk2.rotation.x -= s * 0.45;
      head.rotation.x += s * 0.10;
      body.rotation.x += s * 0.08;
      body.position.z = s * 0.12;
    } else {
      body.position.z *= 0.85;
    }
  }
  return { group: root, parts, rig: { animate } };
}

// ---------- table exportée (câblage par l'intégrateur dans meshFactory.js) ----------
export const DesertUnitBuilders = {
  nomad: buildNomad,
  desert_spear: buildDesertSpear,
  foot_archer: buildFootArcher,
  slinger: buildSlinger,
  horse_archer: buildHorseArcher,
  camel_rider: buildCamelRider,
  pack_camel: buildPackCamel,
  sand_assassin: buildSandAssassin,
  fire_priest: buildFirePriest,
  satrap: buildSatrap,
  immortal: buildImmortal,
  djinn: buildDjinn,
  war_elephant: buildWarElephant,
};
