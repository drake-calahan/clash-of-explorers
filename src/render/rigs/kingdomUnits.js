// kingdomUnits.js — Phase 4 lot 2 : unités du Royaume des Marches (kingdom).
// Neuf builders articulés procéduraux (low-poly, style « heroic hard fantasy »),
// chacun avec une identité visuelle propre lue sur les planches de référence :
//   buildSerf             → R11 (art/R1.png row 1 col 1) — faucille + gerbe de blé, capuche
//   buildLevy             → R12 (art/R1.png row 1 col 2) — fourche à 3 dents, chapeau large, gilet vert à tour blanche
//   buildManAtArms        → R13 (art/R1.png row 1 col 3) — épée + écu chauffant à tour blanche, sallet, harnois acier
//   buildCrossbowman      → R15 (art/R1.png row 2 col 2) — arbalète à main + carquois de carreaux à la hanche, chapeau de fer
//   buildLightCavalry     → R17 (art/R1.png row 3 col 1) — variante ALLÉGÉE du patron knight.js : pas de barding
//                           complet, selle simple, manteau vert, capuche à tour blanche, lance légère
//   buildChaplain         → R18 (art/R1.png row 3 col 2) — robe longue, chape verte à liserés or et tours
//                           blanches, crosse dorée, livre ouvert, croix pectorale, pas de casque
//   buildMilitaryEngineer → R19 (art/R1.png row 3 col 3) — marteau, rouleau de plans, tablier de cuir, outils à la ceinture
//   buildMercenary        → R22 (art/R2.png row 1 col 2) — compagnie franche bigarrée (raies vert/crème),
//                           brigandine de cuir ; selon la spec du lot : épée, heaume à visière relevé,
//                           écu et panache aux couleurs de compagnie (teamCol)
//   buildMarshal          → R24 (art/R2.png row 2 col 1) — variante ORNÉE du patron knight.js : caparaçon
//                           à liserés or, chanfrein, panache blanc, cape à bordure or, épée levée,
//                           bannière au tour blanc portée à l'arçon
//
// Contrat d'intégration (identique à rigs/knight.js, sliceUnits.js, ironGuard.js) :
// - buildXxx(ctx) → { group, parts, rig } ; ctx = { game, u, def, mat, pal, teamCol }
//   (mat/palette passés en paramètre : AUCUN import de meshFactory — seuls imports
//   autorisés : three vendorisé + le rig sibling humanoid.js).
// - L'intégrateur câble la table KingdomUnitBuilders dans createUnitMesh comme
//   buildHeavyKnight (g.add(built.group); parts = built.parts; g.userData.rig =
//   built.rig) ; l'échelle finale (radius/elite) est appliquée par la file commune
//   sur le group racine — tout est construit à TAILLE STANDARD (~1,5 m humanoïde,
//   cheval ~2 m au garrot) sans échelle locale.
// - Orientation : le modèle fait face à +Z (rotation.y = facing de la sim).
// - Matériaux : uniquement via ctx.mat(hexNumber, opts) (cache partagé) — jamais
//   de mutation d'un matériau partagé ; les teintes dérivées passent par
//   new THREE.Color(hex).multiplyScalar(k).getHex().
// - parts expose au minimum les clés lues par entities.js : humanoïdes →
//   legL/legR, armL/armR, weapon, torso, head (fournis par buildHumanoid) ;
//   cavaliers → legFL/legFR/legBL/legBR, weapon, armR (+ torso, head, armL).
//   Tous des Groups pivots.
// - rig.animate(rec, e, dt, time, moving, attacking) pilote TOUTE l'animation :
//   marche/galop indexé sur la DISTANCE parcourue (pas sur le temps), idle
//   (respiration), attaque propre à l'arme (préparation → frappe → récupération).
//   Ne mute JAMAIS l'entité de sim : lecture de rec/e, écriture dans les groups
//   Three.js + état interne rec._<unit> uniquement. Les wrappers appellent le rig
//   générique PUIS écrivent leurs articulations spécifiques après (leurs valeurs
//   gagnent), sur le pattern ironGuard.js.
// - Attaques déclenchées par rec.swingTimer (posé à 0,25 s par entities.js dans
//   onSwing, décrémenté avant chaque appel) : k = swingTimer/0.25 décroît de 1 à 0,
//   s = sin(k·PI) fait l'aller-retour préparation → frappe → récupération.
//
// Écarts assumés vs références art (la spec du lot prime sur la case quand ils divergent) :
// - mercenary : la case R22 montre une hallebarde + bonnet de fourrure sans écu ;
//   la spec du lot demande épée + heaume à visière + écu/panache teamCol (cohérent
//   avec les stats : range 1.9, slash, elite). Spec suivie ; l'identité bigarrée
//   (raies vert/crème), la brigandine et la barbe grise de la case sont conservées.
// - marshal : la case R24 montre la bannière levée en main droite ; la spec demande
//   « épée levée » → épée en main droite (attaque en choppe depuis la garde haute)
//   + bannière portée à l'arçon arrière (silhouette héroïque de la case conservée).
// - light_cavalry : la case R17 ne montre que les rênes ; la spec demande « lance
//   légère ou arc » → lance légère en main droite (stats : range 1.8, slash).
// - serf : la case R11 montre une faucille — la spec dit « faux ou pioche » →
//   faucille courbe construite (famille « faux »), gerbe de blé conservée.
//
// Données de jeu lues dans data/factions/kingdom.json (range/tags/armorClass) :
// serf worker light 1.6 ; levy light 1.8 pierce ; man_at_arms heavy 1.8 slash ;
// crossbowman ranged 16 pierce (projectile bolt, attackRate 0.35 → rechargement
// lent animé) ; light_cavalry cavalry medium 1.8 slash speed 5.8 ;
// chaplain light 1.6 blunt (aura moral) ; military_engineer worker light 1.6 blunt ;
// mercenary elite heavy 1.9 slash ; marshal hero/elite/cavalry heavy 2.0 slash.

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
// Tube droit entre deux points (lames courbes, arcs de crosse) — construction uniquement.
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

// Emblème « tour blanche » (héraldique des Marches) : corps + 3 créneaux, en relief
// léger dans le plan XY face +Z — reprise de knight.js.
function towerEmblem(matWhite, s = 1) {
  const g = new THREE.Group();
  bx(0.05 * s, 0.055 * s, 0.012, matWhite, 0, 0, 0, g);
  for (let i = -1; i <= 1; i++) bx(0.013 * s, 0.018 * s, 0.012, matWhite, i * 0.017 * s, 0.036 * s, 0, g);
  return g;
}

// Jambe de cheval articulée (pivot hanche/épaule + genou) — pattern knight.js.
// sock : matériau optionnel de « chaussette » blanche sur le canon (R17).
function horseLeg(parent, x, z, coat, hoof, sock) {
  const hip = grp(x, 0.60, z, parent);
  bx(0.09, 0.32, 0.11, coat, 0, -0.16, 0, hip);          // haut de jambe
  const knee = grp(0, -0.32, 0, hip);
  bx(0.07, 0.24, 0.08, coat, 0, -0.12, 0, knee);         // canon
  if (sock) bx(0.075, 0.10, 0.085, sock, 0, -0.19, 0, knee);
  bx(0.08, 0.06, 0.10, hoof, 0, -0.26, 0.01, knee);      // sabot
  return { hip, knee };
}

// ---------- palette kingdom (direction art fixe du lot, cf. meshFactory PALETTES) ----------
const GREEN = 0x2e6b34;                                                // vert Royaume
const GREEN_DARK = new THREE.Color(GREEN).multiplyScalar(0.72).getHex();
const CREAM = 0xd8c8a0;                                                // chemise / gambeson crème
const CREAM_DARK = new THREE.Color(CREAM).multiplyScalar(0.78).getHex();
const TAN = 0xa89878;                                                  // tunique grossière du serf
const TAN_DARK = new THREE.Color(TAN).multiplyScalar(0.75).getHex();
const BROWN = 0x5a4a32;                                                // pantalons brun
const LEATHER = 0x4a3524;                                              // cuir
const LEATHER_DARK = new THREE.Color(LEATHER).multiplyScalar(0.8).getHex();
const STEEL = 0xc9ced6;                                                // acier poli
const STEEL_DARK = 0x9aa0a8;                                           // acier sombre
const GOLD = 0xc9a227;                                                 // liseré or
const GOLD_DARK = 0xb08a3a;
const WHITE = 0xe8e8e0;                                                // tours blanches
const SKIN = 0xc9a07a;
const HAIR = 0x1e1813;
const GREY = 0xb8b8b0;                                                 // barbe/cheveux gris
const STRAW = 0x9a7a4a;                                                // paille du chapeau
const PARCHMENT = 0xe8dcc0;                                            // parchemin des plans
const WHEAT = 0xd8b84a;                                                // gerbe de blé
const BAY = 0x6a4a2e;                                                  // robe bai (R17)
const HORSE_GREY = 0xb0b0a8;                                           // robe grise (R24)
const INK = 0x4a3a2a;                                                  // encre des plans

// ============================================================================
// R11 — SERF (worker, range 1.6, light). Tunique grossière tan, capuche verte
// sombre, faucille courbe en main droite (parts.weapon), gerbe de blé dans le
// pli du bras gauche, besace à la ceinture. Pas d'armure. Attaque = coup de
// faucille (balayage de récolte) — outil agricole visible en permanence.
// ============================================================================
export function buildSerf(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: TAN, clothDark: TAN_DARK,
    metal: STEEL_DARK, metalDark: STEEL_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;

  const hoodMat = mat(0x3a4a2a, { roughness: 0.95 });       // capuche vert sombre
  const steel = mat(STEEL, { metalness: 0.9, roughness: 0.35 });
  const woodDark = mat(LEATHER_DARK, { roughness: 0.9 });
  const wheat = mat(WHEAT, { roughness: 0.85 });
  const leather = mat(LEATHER, { roughness: 0.9 });

  // capuche : calotte + retombée de nuque + drapé sur les épaules (suit l'anim)
  const hoodTop = sp(0.125, hoodMat, 0, 0.11, -0.03, P.head);
  hoodTop.scale.set(1, 0.9, 1.05);
  bx(0.17, 0.13, 0.07, hoodMat, 0, 0.03, -0.09, P.head);
  cy(0.13, 0.21, 0.15, 8, hoodMat, 0, 0.31, -0.01, P.torso);
  // besace à la ceinture
  bx(0.08, 0.09, 0.05, leather, -0.10, 0.0, 0.10, P.torso);

  // faucille (main droite) : manche court + lame courbe en croissant, aplatie en X
  const sickle = grp(0, 0, 0, P.handR);
  cy(0.013, 0.013, 0.16, 6, woodDark, 0, 0, 0, sickle);     // manche
  const b1 = tube(0, 0.08, 0, 0, 0.15, 0.09, 0.011, steel, sickle);
  const b2 = tube(0, 0.15, 0.09, 0, 0.13, 0.19, 0.010, steel, sickle);
  const b3 = tube(0, 0.13, 0.19, 0, 0.05, 0.25, 0.008, steel, sickle);
  b1.scale.x = 0.45; b2.scale.x = 0.45; b3.scale.x = 0.45;  // lame aplatie
  const tip = cn(0.010, 0.05, 4, steel, 0, 0.02, 0.27, sickle);
  tip.rotation.x = 2.4;
  tip.scale.x = 0.5;

  // gerbe de blé dans le pli du bras gauche (main gauche)
  const sheaf = grp(0, 0, 0, P.handL);
  sheaf.rotation.x = -0.15;
  sheaf.rotation.z = 0.10;
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.012;
    const stalk = cy(0.007, 0.007, 0.34, 4, wheat, a, 0.17, (i % 2) * 0.012 - 0.006, sheaf);
    stalk.rotation.z = a * 2.5;
    cn(0.015, 0.06, 4, wheat, a * 1.6, 0.36, (i % 2) * 0.012 - 0.006, sheaf); // épis
  }
  cy(0.035, 0.035, 0.03, 6, leather, 0, 0.12, 0, sheaf);    // lien de la gerbe

  const parts = { ...P, weapon: sickle, sheaf };

  // rig enveloppé : anim générique + coup de faucille spécifique (outil worker)
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      // balayage de récolte : bras levé puis ramené vers l'intérieur du corps
      P.armR.rotation.x = -s * 0.9;
      P.armR.rotation.z = -s * 0.7;
      sickle.rotation.x = -s * 0.6;
      P.torso.rotation.y += s * 0.30;
    } else {
      const a = Math.min(1, dt * 8);                        // retour amorti de la lame
      sickle.rotation.x += (0 - sickle.rotation.x) * a;
    }
  }

  return { group: built.group, parts, rig: { animate } };
}

// ============================================================================
// R12 — LEVY (range 1.8, light, pierce). Chemise crème, gilet vert à tour
// blanche, pantalons brun, chapeau large de paille, besace + couteau à la
// ceinture. FOURCHE à 3 dents en main droite (parts.weapon) — arme de hastile
// improvisée. Attaque = estoc de fourche (pattern thrust de humanoid.js).
// ============================================================================
export function buildLevy(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: CREAM, clothDark: BROWN,
    metal: STEEL_DARK, metalDark: STEEL_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;

  const green = mat(GREEN, { roughness: 0.92 });
  const white = mat(WHITE, { roughness: 0.7 });
  const straw = mat(STRAW, { roughness: 0.95 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const wood = mat(ctx.pal ? ctx.pal.wood : 0x6a5a3a, { roughness: 0.9 });
  const iron = mat(STEEL_DARK, { metalness: 0.8, roughness: 0.45 });

  // gilet vert (devant/derrière + bretelles) par-dessus la chemise crème
  bx(0.27, 0.28, 0.025, green, 0, 0.20, 0.098, P.torso);
  bx(0.27, 0.28, 0.025, green, 0, 0.20, -0.098, P.torso);
  bx(0.05, 0.10, 0.20, green, -0.10, 0.345, 0, P.torso);
  bx(0.05, 0.10, 0.20, green, 0.10, 0.345, 0, P.torso);
  const tVest = towerEmblem(white, 1.2);
  tVest.position.set(0, 0.22, 0.113);
  P.torso.add(tVest);
  // besace + couteau à la ceinture
  bx(0.08, 0.09, 0.05, leather, 0.10, 0.0, 0.10, P.torso);
  bx(0.03, 0.14, 0.02, leather, -0.12, -0.02, 0.09, P.torso);

  // chapeau large de paille : bord + calotte + bande cuir
  cy(0.20, 0.20, 0.022, 12, straw, 0, 0.135, 0, P.head);
  cy(0.10, 0.115, 0.09, 8, straw, 0, 0.19, 0, P.head);
  cy(0.105, 0.105, 0.025, 8, leather, 0, 0.155, 0, P.head);

  // fourche à 3 dents (main droite) : manche ~2 m, traverse, 3 dents + pointes
  const fork = grp(0, 0, 0, P.handR);
  cy(0.018, 0.018, 2.0, 5, wood, 0, 0.40, 0, fork);         // manche (-0.60..1.40)
  cy(0.022, 0.022, 0.06, 6, iron, 0, 1.38, 0, fork);        // virole
  bx(0.15, 0.03, 0.03, iron, 0, 1.44, 0, fork);             // traverse
  for (const tx of [-0.055, 0, 0.055]) {
    cy(0.008, 0.008, 0.26, 4, iron, tx, 1.58, 0, fork);     // dent
    cn(0.012, 0.05, 4, iron, tx, 1.735, 0, fork);           // pointe
  }

  const parts = { ...P, weapon: fork };

  // rig enveloppé : anim générique + estoc de fourche (thrust pattern spear)
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      P.armR.rotation.x = -s * 0.95;                        // bras tendu vers l'avant
      P.elbowR.rotation.x = -0.35 + s * 0.40;
      fork.rotation.x = s * 1.15;                           // dents qui piquent vers +Z
      fork.position.z = s * 0.32;
      P.torso.rotation.x += s * 0.12;
    } else {
      const a = Math.min(1, dt * 8);                        // retour amorti de la fourche
      fork.rotation.x += (0 - fork.rotation.x) * a;
      fork.position.z += (0 - fork.position.z) * a;
    }
  }

  return { group: built.group, parts, rig: { animate } };
}

// ============================================================================
// R13 — MAN-AT-ARMS (range 1.8, heavy, slash). Cotte verte à tour blanche sur
// harnois acier : sallet + camail, épaulières, bracelets, grèves et solerets
// acier, épée (main droite) + écu chauffant vert à tour blanche (main gauche).
// Arme/écu/attaque gérés nativement par buildHumanoid (weapon 'sword',
// shield 'heater') ; les pièces d'armure et les emblèmes sont des add-ons.
// ============================================================================
export function buildManAtArms(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: GREEN, clothDark: GREEN_DARK,
    metal: STEEL, metalDark: STEEL_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'sword', shield: 'heater',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;

  const steel = mat(STEEL, { metalness: 0.95, roughness: 0.30 });
  const steelDark = mat(STEEL_DARK, { metalness: 0.9, roughness: 0.40 });
  const mail = mat(0x6a6a70, { metalness: 0.7, roughness: 0.55 });   // camail de mailles
  const white = mat(WHITE, { roughness: 0.7 });
  const cream = mat(CREAM, { roughness: 0.92 });
  const leather = mat(LEATHER, { roughness: 0.9 });

  // sallet : calotte aplatie + visière pointue + bord arrière + camail
  const bowl = sp(0.115, steel, 0, 0.12, -0.01, P.head);
  bowl.scale.y = 0.85;
  const brim = cy(0.15, 0.15, 0.018, 10, steelDark, 0, 0.095, -0.035, P.head);
  brim.rotation.x = 0.18;
  const visor = bx(0.10, 0.05, 0.07, steel, 0, 0.10, 0.085, P.head);
  visor.rotation.x = 0.35;
  cy(0.105, 0.135, 0.11, 8, mail, 0, -0.01, -0.02, P.head);  // camail autour du cou

  // harnois : épaulières acier (par-dessus les coques de tissu du rig de base),
  // bracelets, grèves et solerets
  for (const side of [-1, 1]) {
    const pauldron = sp(0.092, steel, side * 0.17, 0.32, 0, P.torso);
    pauldron.scale.set(1, 0.8, 1.1);
    const elbow = side < 0 ? P.elbowL : P.elbowR;
    const knee = side < 0 ? P.kneeL : P.kneeR;
    cy(0.048, 0.052, 0.12, 6, steel, 0, -0.09, 0, elbow);    // bracelets
    bx(0.09, 0.22, 0.10, steel, 0, -0.15, 0.012, knee);      // grèves
    bx(0.10, 0.05, 0.20, steelDark, 0, -0.315, 0.05, knee);  // solerets
  }
  // tour blanche sur la cotte (poitrine) + panel crème central de la jupe
  const tChest = towerEmblem(white, 1.3);
  tChest.position.set(0, 0.22, 0.10);
  P.torso.add(tChest);
  bx(0.10, 0.22, 0.02, cream, 0, -0.10, 0.088, P.torso);
  // tour blanche sur l'écu (face avant de l'écu chauffant, repère handL)
  const tShield = towerEmblem(white, 1.2);
  tShield.position.set(0, 0.03, 0.082);
  P.handL.add(tShield);
  // besace à la ceinture
  bx(0.07, 0.08, 0.04, leather, 0.10, 0.02, 0.10, P.torso);

  return built; // rig générique : marche + choppe d'épée + écu (aucun wrapper requis)
}

// ============================================================================
// R15 — CROSSBOWMAN (ranged, range 16, pierce, projectile bolt, attackRate 0.35).
// Gambeson crème matelassé, gilet vert à tour blanche, chapeau de fer (kettle
// hat), carquois de carreaux à la hanche gauche. ARBALÈTE à main tenue à deux
// mains devant le buste (parts.weapon = pivot d'arbalète sous le torse).
// Attaque = TIR puis RECHARGEMENT spécifiques : recul de l'arbalète et du buste,
// carreau consommé (visibilité toggle), corde ré-armée par la main gauche pendant
// la seconde moitié de la fenêtre de swing, rechargement automatique à l'arrêt
// (cadence lente de l'arbalète lourde).
// ============================================================================
export function buildCrossbowman(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: CREAM, clothDark: BROWN,
    metal: STEEL, metalDark: STEEL_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;

  const green = mat(GREEN, { roughness: 0.92 });
  const white = mat(WHITE, { roughness: 0.7 });
  const cream = mat(CREAM, { roughness: 0.9 });
  const steel = mat(STEEL, { metalness: 0.9, roughness: 0.35 });
  const steelDark = mat(STEEL_DARK, { metalness: 0.85, roughness: 0.45 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const wood = mat(ctx.pal ? ctx.pal.wood : 0x6a5a3a, { roughness: 0.9 });
  const woodDark = mat(ctx.pal ? ctx.pal.woodDark : 0x4a3f28, { roughness: 0.9 });
  const stringMat = mat(0xd8c8a0, { roughness: 0.8 });

  // chapeau de fer : large bord + calotte bombée
  cy(0.20, 0.20, 0.02, 12, steelDark, 0, 0.13, 0, P.head);
  const crown = sp(0.105, steel, 0, 0.155, 0, P.head);
  crown.scale.y = 0.8;
  // gilet vert à tour blanche par-dessus le gambeson
  bx(0.27, 0.26, 0.025, green, 0, 0.21, 0.098, P.torso);
  bx(0.27, 0.26, 0.025, green, 0, 0.21, -0.098, P.torso);
  const tVest = towerEmblem(white, 1.2);
  tVest.position.set(0, 0.23, 0.113);
  P.torso.add(tVest);
  // jupe de gambeson sous la ceinture
  bx(0.30, 0.16, 0.20, mat(CREAM_DARK, { roughness: 0.95 }), 0, -0.12, 0, P.torso);
  // carquois de carreaux à la hanche gauche (référence R15)
  const hipQuiver = grp(-0.17, -0.02, -0.03, P.torso);
  hipQuiver.rotation.z = 0.30;
  cy(0.05, 0.045, 0.26, 6, leather, 0, 0, 0, hipQuiver);
  for (let i = 0; i < 4; i++) {
    const ax = (i - 1.5) * 0.018;
    cy(0.005, 0.005, 0.20, 4, wood, ax, 0.20, (i % 2) * 0.012 - 0.006, hipQuiver);
    bx(0.018, 0.04, 0.006, cream, ax, 0.29, (i % 2) * 0.012 - 0.006, hipQuiver);
  }
  // besace
  bx(0.07, 0.08, 0.04, leather, 0.10, 0.0, 0.10, P.torso);

  // ---------- arbalète (pivot dédié sous le torse, orientée +Z) ----------
  const XBOW_Z = 0.18;
  const xbow = grp(0.04, 0.10, XBOW_Z, P.torso);
  bx(0.05, 0.06, 0.55, wood, 0, 0, 0.10, xbow);              // fût (de -0.175 à 0.375)
  const grip = bx(0.04, 0.11, 0.05, woodDark, 0, -0.075, -0.10, xbow); // poignée
  grip.rotation.x = -0.25;
  bx(0.06, 0.03, 0.10, steelDark, 0, 0.045, -0.02, xbow);    // noix / détente
  // branches d'acier recourbées vers l'avant
  tube(0, 0, 0.32, -0.20, 0, 0.44, 0.012, steel, xbow);
  tube(0, 0, 0.32, 0.20, 0, 0.44, 0.012, steel, xbow);
  const tipL = cn(0.014, 0.05, 4, steelDark, -0.21, 0, 0.455, xbow);
  tipL.rotation.z = 1.2;
  const tipR = cn(0.014, 0.05, 4, steelDark, 0.21, 0, 0.455, xbow);
  tipR.rotation.z = -1.2;
  const stirrup = cy(0.030, 0.030, 0.02, 8, steelDark, 0, -0.035, 0.40, xbow);
  stirrup.rotation.x = Math.PI / 2;                          // étrier de pied
  // corde (pivot coulissant pour le ré-armement)
  const stringPivot = grp(0, 0, 0.42, xbow);
  const stringMesh = cy(0.004, 0.004, 0.42, 4, stringMat, 0, 0, 0, stringPivot);
  stringMesh.rotation.z = Math.PI / 2;
  // carreau chargé (visibilité pilotée par le rig)
  const boltG = grp(0, 0, 0, xbow);
  const boltShaft = cy(0.005, 0.005, 0.26, 4, wood, 0, 0.045, 0.16, boltG);
  boltShaft.rotation.x = Math.PI / 2;
  const boltTip = cn(0.012, 0.04, 4, steel, 0, 0.045, 0.30, boltG);
  boltTip.rotation.x = Math.PI / 2;
  bx(0.018, 0.03, 0.05, cream, 0, 0.045, 0.05, boltG);       // empennage

  // posture de tir à deux mains (le wrapper possède les deux bras)
  const REST_L = { shX: -1.05, shZ: 0.30, elX: -0.55 };
  const REST_R = { shX: -0.75, shZ: -0.10, elX: -0.85 };

  const parts = { ...P, weapon: xbow, stringPivot, bolt: boltG, hipQuiver };

  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec._xbow || (rec._xbow = {
      loaded: true, reloadT: 0, kick: 0,
      armLX: REST_L.shX, armLZ: REST_L.shZ, elLX: REST_L.elX,
      armRX: REST_R.shX, armRZ: REST_R.shZ, elRX: REST_R.elX,
    });

    let tArmLX = REST_L.shX, tArmLZ = REST_L.shZ, tElLX = REST_L.elX;
    let tArmRX = REST_R.shX, tArmRZ = REST_R.shZ, tElRX = REST_R.elX;
    let tStringZ = st.loaded ? 0 : -0.20;
    let tKick = 0;

    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      if (k > 0.5) {
        // TIR (k : 1 → 0.5) : recul de l'arbalète et du buste, carreau parti
        const s = (1 - k) * 2;
        tKick = s;
        tStringZ = 0;                                       // corde détendue vers l'avant
        if (st.loaded) { st.loaded = false; st.reloadT = 0; }
      } else {
        // RECHARGEMENT (k : 0.5 → 0) : la main gauche ré-arme la corde
        const r = (0.5 - k) * 2;
        tStringZ = -0.20 * r;
        tArmLX = REST_L.shX + r * 0.35;
        tElLX = REST_L.elX - r * 0.50;
        if (r > 0.95 && !st.loaded) st.loaded = true;
      }
    } else if (!st.loaded) {
      // rechargement automatique à l'arrêt (arbalète lourde, cadence lente)
      st.reloadT += dt;
      tStringZ = -0.20 * Math.min(1, st.reloadT / 1.2);
      if (st.reloadT >= 1.2) { st.loaded = true; st.reloadT = 0; }
    } else {
      st.reloadT = 0;
    }

    const a = Math.min(1, dt * 10);
    st.armLX += (tArmLX - st.armLX) * a;
    st.armLZ += (tArmLZ - st.armLZ) * a;
    st.elLX += (tElLX - st.elLX) * a;
    st.armRX += (tArmRX - st.armRX) * a;
    st.armRZ += (tArmRZ - st.armRZ) * a;
    st.elRX += (tElRX - st.elRX) * a;
    st.kick += (tKick - st.kick) * a;
    P.armL.rotation.x = st.armLX;
    P.armL.rotation.z = st.armLZ;
    P.elbowL.rotation.x = st.elLX;
    P.armR.rotation.x = st.armRX;
    P.armR.rotation.z = st.armRZ;
    P.elbowR.rotation.x = st.elRX;
    stringPivot.position.z += (tStringZ - stringPivot.position.z) * a;
    xbow.position.z = XBOW_Z - st.kick * 0.10;               // recul de l'arme
    P.torso.rotation.x -= st.kick * 0.12;                    // buste qui recule (additif)
    boltG.visible = st.loaded;
  }

  return { group: built.group, parts, rig: { animate } };
}

// ============================================================================
// R17 — LIGHT CAVALRY (cavalry, range 1.8, slash, speed 5.8). Variante ALLÉGÉE
// du patron knight.js : cheval bai SANS barding complet (simples pans de
// caparaçon vert à liseré or et tour blanche, sangle de poitrail), selle simple,
// couvert roulé + fontes derrière la selle, pas de chanfrein (simple bride),
// balzanes blanches et liste. Cavalier : capuche verte à tour blanche, grand
// manteau vert volant, brigandine de cuir, lance légère en main droite
// (parts.weapon). Galop indexé sur la distance (même technique que knight.js) ;
// attaque = mise en lance (hampe couchée à l'horizontale vers +Z) avec extension
// du bras et poussée.
// ============================================================================
export function buildLightCavalry(ctx) {
  const { mat } = ctx;

  const coat = mat(BAY, { roughness: 0.85 });
  const hair = mat(HAIR, { roughness: 0.95 });
  const sock = mat(0xe8e0d8, { roughness: 0.8 });            // balzanes / liste
  const green = mat(GREEN, { roughness: 0.92 });
  const greenDark = mat(GREEN_DARK, { roughness: 0.95 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.35 });
  const white = mat(WHITE, { roughness: 0.7 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const leatherDark = mat(LEATHER_DARK, { roughness: 0.9 });
  const cream = mat(CREAM, { roughness: 0.92 });
  const steel = mat(STEEL, { metalness: 0.9, roughness: 0.35 });
  const wood = mat(ctx.pal ? ctx.pal.wood : 0x6a5a3a, { roughness: 0.9 });
  const skin = mat(SKIN, { roughness: 0.85 });
  const bedroll = mat(0xb8a888, { roughness: 0.95 });
  const beard = mat(0x4a3a2a, { roughness: 0.95 });

  const root = new THREE.Group();

  // ================= CHEVAL (allégé) =================
  const horse = grp(0, 0, 0, root);
  const body = grp(0, 0.62, 0, horse);
  bx(0.30, 0.32, 0.28, coat, 0, 0, 0.26, body);              // poitrail
  bx(0.27, 0.28, 0.44, coat, 0, -0.01, -0.02, body);         // barillet
  bx(0.30, 0.30, 0.24, coat, 0, 0.01, -0.30, body);          // arrière-main
  sp(0.155, coat, 0, 0.02, 0.36, body);
  sp(0.155, coat, 0, 0.03, -0.38, body);

  const neck = grp(0, 0.13, 0.34, body);
  neck.rotation.x = -0.55;
  bx(0.14, 0.36, 0.16, coat, 0, 0.16, 0.03, neck);
  bx(0.05, 0.32, 0.06, hair, 0, 0.19, -0.06, neck);          // crinière
  const head = grp(0, 0.34, 0.08, neck);
  bx(0.12, 0.14, 0.22, coat, 0, 0, 0.08, head);              // crâne
  bx(0.09, 0.09, 0.14, coat, 0, -0.04, 0.22, head);          // chanfrein
  bx(0.035, 0.11, 0.16, sock, 0, 0.0, 0.13, head);           // liste blanche
  cn(0.032, 0.08, 5, coat, -0.045, 0.09, 0.0, head);         // oreilles
  cn(0.032, 0.08, 5, coat, 0.045, 0.09, 0.0, head);
  bx(0.13, 0.02, 0.03, leather, 0, -0.02, 0.15, head);       // bride
  sp(0.013, hair, -0.05, 0.02, 0.15, head, 6);               // yeux
  sp(0.013, hair, 0.05, 0.02, 0.15, head, 6);

  // caparaçon LIGHT : pans latéraux + pan arrière, liseré or, tours blanches
  const caparison = grp(0, 0, 0, body);
  for (const side of [-1, 1]) {
    const panel = bx(0.02, 0.26, 0.50, green, side * 0.15, -0.08, -0.02, caparison);
    panel.rotation.z = -side * 0.12;
    bx(0.025, 0.022, 0.50, gold, side * 0.163, -0.205, -0.02, caparison); // liseré or
    const t = towerEmblem(white, 1.0);
    t.position.set(side * 0.162, -0.06, 0.08);
    t.rotation.y = side * Math.PI / 2;
    caparison.add(t);
  }
  bx(0.26, 0.20, 0.02, green, 0, -0.08, -0.36, caparison);   // pan arrière
  bx(0.26, 0.022, 0.025, gold, 0, -0.185, -0.362, caparison);
  const tBack = towerEmblem(white, 0.9);
  tBack.position.set(0, -0.07, -0.372);
  tBack.rotation.y = Math.PI;
  caparison.add(tBack);
  bx(0.27, 0.05, 0.02, green, 0, 0.02, 0.35, caparison);     // sangle de poitrail
  sp(0.02, gold, 0, 0.02, 0.365, caparison, 6);

  // queue (pivot)
  const tail = grp(0, 0.10, -0.42, body);
  tail.rotation.x = 0.55;
  cn(0.045, 0.32, 5, hair, 0, -0.15, 0, tail);
  cn(0.032, 0.24, 5, hair, -0.028, -0.12, 0.02, tail);
  cn(0.032, 0.24, 5, hair, 0.028, -0.12, -0.02, tail);

  // selle simple + couvert roulé + fontes
  const saddle = grp(0, 0.18, 0.0, body);
  bx(0.32, 0.03, 0.30, greenDark, 0, 0, 0, saddle);          // tapis vert sombre
  bx(0.24, 0.06, 0.24, leather, 0, 0.045, 0, saddle);        // siège cuir
  bx(0.09, 0.08, 0.05, leather, 0, 0.09, 0.11, saddle);      // pommeau
  for (const side of [-1, 1]) {
    bx(0.02, 0.20, 0.03, leather, side * 0.18, -0.09, 0.02, saddle); // étrivière
    const stir = cy(0.032, 0.032, 0.02, 8, steel, side * 0.18, -0.19, 0.02, saddle);
    stir.rotation.z = Math.PI / 2;
    bx(0.09, 0.13, 0.15, leather, side * 0.16, 0.08, -0.22, saddle);  // fonte
  }
  const roll = cy(0.065, 0.065, 0.32, 8, bedroll, 0, 0.22, -0.26, saddle); // couvert roulé
  roll.rotation.z = Math.PI / 2;
  for (const rx of [-0.09, 0.09]) {
    const strap = cy(0.068, 0.068, 0.02, 8, leatherDark, rx, 0.22, -0.26, saddle);
    strap.rotation.z = Math.PI / 2;
  }

  // jambes du cheval (balzanes blanches sur les canons)
  const legFL = horseLeg(horse, -0.12, 0.28, coat, hair, sock);
  const legFR = horseLeg(horse, 0.12, 0.28, coat, hair, sock);
  const legBL = horseLeg(horse, -0.13, -0.30, coat, hair, sock);
  const legBR = horseLeg(horse, 0.13, -0.30, coat, hair, sock);

  // ================= CAVALIER (éclaireur) =================
  const rider = grp(0, 0.82, 0.0, root);
  bx(0.19, 0.11, 0.15, leatherDark, 0, 0.04, 0, rider);      // bassin
  const torso = grp(0, 0.10, 0, rider);
  torso.rotation.x = 0.10;
  bx(0.24, 0.22, 0.16, leather, 0, 0.15, 0, torso);          // brigandine de cuir
  const strap1 = bx(0.05, 0.24, 0.02, leatherDark, 0, 0.15, 0.085, torso); // croisées
  strap1.rotation.z = 0.55;
  const strap2 = bx(0.05, 0.24, 0.02, leatherDark, 0, 0.15, 0.085, torso);
  strap2.rotation.z = -0.55;
  cy(0.075, 0.09, 0.05, 8, green, 0, 0.30, 0, torso);        // foulard vert au cou

  // tête : visage barbu + capuche verte à tour blanche, pointe qui flotte
  const headR = grp(0, 0.36, 0, torso);
  sp(0.10, skin, 0, 0.08, 0, headR);
  bx(0.085, 0.085, 0.085, skin, 0, 0.03, 0.055, headR);
  sp(0.011, hair, -0.038, 0.09, 0.088, headR, 6);
  sp(0.011, hair, 0.038, 0.09, 0.088, headR, 6);
  bx(0.08, 0.05, 0.03, beard, 0, -0.005, 0.09, headR);       // barbe
  const hoodTop = sp(0.115, green, 0, 0.125, -0.03, headR);  // calotte de capuche
  hoodTop.scale.set(1, 0.75, 1.05);
  bx(0.16, 0.13, 0.06, green, 0, 0.04, -0.085, headR);       // retombée nuque
  bx(0.03, 0.12, 0.10, green, -0.098, 0.04, -0.02, headR);   // pans latéraux
  bx(0.03, 0.12, 0.10, green, 0.098, 0.04, -0.02, headR);
  const hoodTip = cn(0.045, 0.18, 5, green, 0, 0.15, -0.13, headR); // pointe flottante
  hoodTip.rotation.x = -1.0;
  const tHood = towerEmblem(white, 0.8);
  tHood.position.set(-0.115, 0.05, -0.02);
  tHood.rotation.y = -Math.PI / 2;
  headR.add(tHood);

  // bras G : rênes (main posée vers l'avant-bas)
  const armL = grp(-0.16, 0.24, 0, torso);
  bx(0.065, 0.18, 0.075, cream, 0, -0.09, 0, armL);          // manche crème
  const elbowL = grp(0, -0.18, 0, armL);
  elbowL.rotation.x = -0.50;
  bx(0.055, 0.16, 0.065, leather, 0, -0.08, 0, elbowL);      // bracelet cuir
  armL.rotation.x = -0.75;
  // bras R : lance légère (poignet = pivot de l'arme)
  const armR = grp(0.16, 0.24, 0, torso);
  bx(0.065, 0.18, 0.075, cream, 0, -0.09, 0, armR);
  const elbowR = grp(0, -0.18, 0, armR);
  elbowR.rotation.x = -0.45;
  bx(0.055, 0.16, 0.065, leather, 0, -0.08, 0, elbowR);
  armR.rotation.x = -0.35;
  const weapon = grp(0, -0.16, 0, elbowR);
  cy(0.016, 0.016, 1.9, 5, wood, 0, 0.35, 0, weapon);        // hampe (-0.60..1.30)
  cy(0.020, 0.020, 0.14, 6, leatherDark, 0, 0, 0, weapon);   // poignées cuir
  const vamplate = cn(0.05, 0.07, 6, steel, 0, 0.10, 0, weapon); // rondelle pare-main
  vamplate.rotation.x = Math.PI;
  cy(0.020, 0.020, 0.05, 6, steel, 0, 1.28, 0, weapon);      // douille
  const lanceTip = cn(0.028, 0.18, 4, steel, 0, 1.40, 0, weapon);
  lanceTip.scale.z = 0.5;
  weapon.rotation.x = -0.30;                                 // repos : pointe levée

  // jambes à califourchon, bottes dans les étriers
  function riderLeg(side) {
    const thigh = grp(side * 0.10, 0.0, 0.02, rider);
    thigh.rotation.z = side * 0.50;
    thigh.rotation.x = -0.70;
    bx(0.075, 0.19, 0.085, leatherDark, 0, -0.095, 0, thigh);
    const knee = grp(0, -0.19, 0, thigh);
    knee.rotation.x = 0.95;
    bx(0.065, 0.17, 0.075, leather, 0, -0.085, 0, knee);
    bx(0.075, 0.06, 0.14, leatherDark, 0, -0.19, 0.04, knee); // botte
    return { thigh, knee };
  }
  riderLeg(-1); riderLeg(1);

  // grand manteau vert volant (pivot aux épaules, dans le dos)
  const cloak = grp(0, 0.26, -0.09, torso);
  cloak.rotation.x = 0.25;
  const cloakPanel = bx(0.30, 0.52, 0.02, green, 0, -0.26, -0.02, cloak);
  cloakPanel.rotation.x = 0.05;
  const tatterL = bx(0.10, 0.14, 0.02, greenDark, -0.09, -0.55, -0.02, cloak); // pans effilochés
  tatterL.rotation.z = 0.25;
  const tatterR = bx(0.10, 0.10, 0.02, greenDark, 0.09, -0.53, -0.02, cloak);
  tatterR.rotation.z = -0.25;

  // ---------- parts exposées (contrat entities.js — cavalerie) ----------
  const parts = {
    legFL: legFL.hip, legFR: legFR.hip, legBL: legBL.hip, legBR: legBR.hip,
    kneeFL: legFL.knee, kneeFR: legFR.knee, kneeBL: legBL.knee, kneeBR: legBR.knee,
    weapon, armR, armL, torso, head: headR, cloak,
  };

  // ---------- animation : galop indexé sur la DISTANCE (pattern knight.js) ----------
  const STRIDE = 4.6; // mètres monde par cycle (cheval léger, speed 5.8)
  const LANCE_REST_X = -0.30;
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._lightCav || (rec._lightCav = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0, armX: -0.35, lanceX: LANCE_REST_X, lanceZ: 0,
    });
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dist = Math.hypot(px - st.lx, pz - st.lz);
    st.lx = px; st.lz = pz;
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 6);
    const speedN = Math.min(1.4, st.spd / 5.8);
    if (moving && dist > 1e-5) st.phase = (st.phase + dist / STRIDE) % 1;
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 8);
    const b = st.blend;
    const p = st.phase * Math.PI * 2;

    // galop transverse : paires diagonales décalées d'un demi-cycle
    const sA = Math.sin(p) * 0.85 * b;
    const sB = Math.sin(p + Math.PI) * 0.85 * b;
    legFL.hip.rotation.x = sA;
    legBR.hip.rotation.x = sA * 0.9;
    legFR.hip.rotation.x = sB;
    legBL.hip.rotation.x = sB * 0.9;
    legFL.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 1.0 * b;
    legBR.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 0.9 * b;
    legFR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 1.0 * b;
    legBL.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 0.9 * b;

    const bob = Math.abs(Math.sin(p)) * 0.05 * b;
    body.position.y = 0.62 + bob + (1 - b) * Math.sin(time * 1.6 + e.id) * 0.008;
    body.rotation.x = Math.sin(p * 2) * 0.05 * b + speedN * 0.05;
    neck.rotation.x = -0.55 + Math.sin(p + 0.6) * 0.10 * b - speedN * 0.08;
    head.rotation.x = Math.sin(p + 1.0) * 0.06 * b;
    tail.rotation.z = Math.sin(time * 2.2 + e.id) * 0.15 + Math.sin(p) * 0.12 * b;
    tail.rotation.x = 0.55 + speedN * 0.25;

    // cavalier lié à la selle, buste dissocié, manteau qui vole avec la vitesse
    rider.position.y = 0.82 + bob * 0.55;
    torso.rotation.x = 0.10 + speedN * 0.22 + Math.sin(p + 0.4) * 0.05 * b;
    torso.rotation.y = Math.sin(p) * 0.05 * b;
    cloak.rotation.x = 0.25 + speedN * 0.55 + Math.sin(p + 0.8) * 0.12 * b
      + Math.sin(time * 3.0 + e.id) * 0.04;
    cloak.rotation.z = Math.sin(time * 1.8 + e.id) * 0.05;
    hoodTip.rotation.x = -1.0 - speedN * 0.35 + Math.sin(p + 0.5) * 0.08 * b;

    // attaque : mise en lance — hampe couchée à l'horizontale vers +Z, bras tendu
    let tArmX = -0.35, tLanceX = LANCE_REST_X, tLanceZ = 0;
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      tArmX = -0.35 - s * 0.45;
      tLanceX = LANCE_REST_X + s * 1.65;                    // ~1.35 rad : horizontale
      tLanceZ = s * 0.30;                                   // poussée
      torso.rotation.x += s * 0.18;
      body.rotation.x += s * 0.05;
      st.armX = tArmX; st.lanceX = tLanceX; st.lanceZ = tLanceZ;
    } else {
      const a = Math.min(1, dt * 8);                        // retour amorti à la garde
      st.armX += (tArmX - st.armX) * a;
      st.lanceX += (tLanceX - st.lanceX) * a;
      st.lanceZ += (tLanceZ - st.lanceZ) * a;
    }
    armR.rotation.x = st.armX;
    weapon.rotation.x = st.lanceX;
    weapon.position.z = st.lanceZ;
  }

  return { group: root, parts, rig: { animate } };
}

// ============================================================================
// R18 — CHAPLAIN (range 1.6, blunt, aura de moral). Robe longue crème à ourlet
// doré, chape verte à liserés or et tours blanches (panneaux de stole devant,
// pèlerine sur les épaules, pan dans le dos animé), croix pectorale dorée,
// tête nue (calvitie + barbe grise). Crosse dorée en main droite (parts.weapon,
// attaque contondante = tape de crosse), livre ouvert en main gauche.
// Le wrapper possède les deux bras (postures de prêtre) et amortit le balancement
// des jambes sous la robe.
// ============================================================================
export function buildChaplain(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: CREAM, clothDark: CREAM_DARK,
    metal: GOLD, metalDark: GOLD_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;

  const cream = mat(CREAM, { roughness: 0.92, side: THREE.DoubleSide });
  const green = mat(GREEN, { roughness: 0.92, side: THREE.DoubleSide });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const white = mat(WHITE, { roughness: 0.7 });
  const grey = mat(GREY, { roughness: 0.95 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const leatherDark = mat(LEATHER_DARK, { roughness: 0.9 });
  const woodDark = mat(0x3a2a20, { roughness: 0.6 });
  const parchment = mat(PARCHMENT, { roughness: 0.85 });
  const chain = mat(0x8a7a4a, { metalness: 0.8, roughness: 0.4 });

  // robe longue : jupe évasée ouverte (double face) de la taille aux chevilles
  const robe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.28, 0.66, 10, 1, true), cream);
  robe.position.set(0, 0.41, 0);
  robe.castShadow = true;
  robe.receiveShadow = true;
  built.group.add(robe);
  const hem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.283, 0.29, 0.035, 10, 1, true), gold);
  hem.position.set(0, 0.095, 0);
  hem.castShadow = true;
  built.group.add(hem);

  // chape verte : pèlerine évasée sur les épaules + liseré or
  const mantle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155, 0.235, 0.20, 10, 1, true), green);
  mantle.position.set(0, 0.30, 0);
  mantle.castShadow = true;
  P.torso.add(mantle);
  const mantleTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.238, 0.243, 0.025, 10, 1, true), gold);
  mantleTrim.position.set(0, 0.205, 0);
  mantleTrim.castShadow = true;
  P.torso.add(mantleTrim);
  // panneaux de stole devant : vert, liserés or, tour blanche en bas
  for (const side of [-1, 1]) {
    bx(0.07, 0.34, 0.015, green, side * 0.07, 0.10, 0.105, P.torso);
    bx(0.012, 0.34, 0.018, gold, side * 0.103, 0.10, 0.105, P.torso);
    bx(0.012, 0.34, 0.018, gold, side * 0.037, 0.10, 0.105, P.torso);
    const t = towerEmblem(white, 0.9);
    t.position.set(side * 0.07, -0.045, 0.115);
    P.torso.add(t);
    bx(0.07, 0.02, 0.018, gold, side * 0.07, -0.075, 0.105, P.torso);
  }
  // croix pectorale dorée sur chaînette
  tube(-0.05, 0.35, 0.075, 0, 0.235, 0.11, 0.004, chain, P.torso, 4);
  tube(0.05, 0.35, 0.075, 0, 0.235, 0.11, 0.004, chain, P.torso, 4);
  bx(0.018, 0.065, 0.012, gold, 0, 0.20, 0.115, P.torso);
  bx(0.045, 0.018, 0.012, gold, 0, 0.215, 0.115, P.torso);
  // pan de chape dans le dos (pivot animé)
  const capePivot = grp(0, 0.32, -0.10, P.torso);
  capePivot.rotation.x = 0.18;
  bx(0.28, 0.46, 0.02, green, 0, -0.23, -0.02, capePivot);
  bx(0.28, 0.025, 0.025, gold, 0, -0.455, -0.02, capePivot);
  // besace à la ceinture
  bx(0.07, 0.09, 0.05, leather, 0.09, -0.02, 0.10, P.torso);

  // tête nue : calvitie (couronne de cheveux gris) + barbe grise
  const hairBand = cy(0.108, 0.108, 0.055, 8, grey, 0, 0.055, -0.025, P.head);
  hairBand.scale.z = 0.9;
  bx(0.085, 0.06, 0.03, grey, 0, -0.01, 0.093, P.head);      // barbe
  bx(0.06, 0.012, 0.02, grey, 0, 0.045, 0.10, P.head);       // moustache

  // crosse dorée (main droite) : hampe sombre + tête dorée en cage + croix
  const crozier = grp(0, 0, 0, P.handR);
  cy(0.014, 0.014, 1.55, 6, woodDark, 0, 0.225, 0, crozier); // hampe (-0.55..1.0)
  cy(0.018, 0.018, 0.03, 6, gold, 0, 0.90, 0, crozier);      // viroles dorées
  cy(0.018, 0.018, 0.03, 6, gold, 0, 0.20, 0, crozier);
  sp(0.032, gold, 0, 1.03, 0, crozier, 8);                   // noyau de la tête
  tube(-0.045, 1.03, 0, 0, 1.14, 0, 0.008, gold, crozier, 4);
  tube(0, 1.14, 0, 0.045, 1.03, 0, 0.008, gold, crozier, 4);
  tube(0, 1.03, -0.045, 0, 1.14, 0, 0.008, gold, crozier, 4);
  tube(0, 1.14, 0, 0, 1.03, 0.045, 0.008, gold, crozier, 4);
  bx(0.014, 0.06, 0.014, gold, 0, 1.19, 0, crozier);         // croix sommitale
  bx(0.04, 0.014, 0.014, gold, 0, 1.20, 0, crozier);

  // livre ouvert (main gauche) : dos cuir, pages parchemin en V, croix dorée
  const book = grp(0, 0, 0, P.handL);
  book.rotation.x = -0.5;
  bx(0.025, 0.20, 0.035, leatherDark, 0, 0, 0, book);        // dos
  const pgL = bx(0.075, 0.18, 0.02, parchment, -0.05, 0, 0.006, book);
  pgL.rotation.z = 0.22;
  const pgR = bx(0.075, 0.18, 0.02, parchment, 0.05, 0, 0.006, book);
  pgR.rotation.z = -0.22;
  const cvL = bx(0.085, 0.19, 0.012, leather, -0.055, 0, -0.012, book);
  cvL.rotation.z = 0.22;
  const cvR = bx(0.085, 0.19, 0.012, leather, 0.055, 0, -0.012, book);
  cvR.rotation.z = -0.22;
  bx(0.012, 0.05, 0.008, gold, 0.075, 0.02, -0.02, book);    // croix de la couverture
  bx(0.03, 0.012, 0.008, gold, 0.075, 0.03, -0.02, book);

  // postures de prêtre (le wrapper possède les deux bras)
  const REST_L = { shX: -0.90, shZ: 0.12, elX: -1.05 };      // livre relevé devant
  const REST_R = { shX: -0.25, shZ: 0.10, elX: -0.50 };      // crosse plantée

  const parts = { ...P, weapon: crozier, book, cape: capePivot };

  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec._chaplain || (rec._chaplain = {
      armLX: REST_L.shX, armLZ: REST_L.shZ, elLX: REST_L.elX,
      armRX: REST_R.shX, armRZ: REST_R.shZ, elRX: REST_R.elX,
    });
    // jambes amorties sous la robe (évite que les pieds ne percent l'étoffe)
    P.legL.rotation.x *= 0.45;
    P.legR.rotation.x *= 0.45;
    P.kneeL.rotation.x *= 0.45;
    P.kneeR.rotation.x *= 0.45;

    let tArmRX = REST_R.shX, tArmRZ = REST_R.shZ, tElRX = REST_R.elX;
    let tCrozX = 0;
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      tArmRX = REST_R.shX - s * 1.15;                        // tape de crosse
      tElRX = REST_R.elX + s * 0.30;
      tCrozX = -s * 0.55;
      P.torso.rotation.y += s * 0.22;
      st.armRX = tArmRX; st.armRZ = tArmRZ; st.elRX = tElRX;
    } else {
      const a = Math.min(1, dt * 8);
      st.armRX += (tArmRX - st.armRX) * a;
      st.armRZ += (tArmRZ - st.armRZ) * a;
      st.elRX += (tElRX - st.elRX) * a;
    }
    // bras gauche : livre stable, léger balancement de respiration
    const aL = Math.min(1, dt * 8);
    st.armLX += (REST_L.shX - st.armLX) * aL;
    st.armLZ += (REST_L.shZ - st.armLZ) * aL;
    st.elLX += (REST_L.elX - st.elLX) * aL;
    P.armL.rotation.x = st.armLX;
    P.armL.rotation.z = st.armLZ;
    P.elbowL.rotation.x = st.elLX;
    P.armR.rotation.x = st.armRX;
    P.armR.rotation.z = st.armRZ;
    P.elbowR.rotation.x = st.elRX;
    const aC = Math.min(1, dt * 8);
    crozier.rotation.x += (tCrozX - crozier.rotation.x) * aC;
    book.rotation.z = Math.sin(time * 1.3 + e.id) * 0.03;    // livre qui respire
    // pan de chape : flotte au vent, se soulève en marche
    capePivot.rotation.x = 0.18 + (moving ? 0.25 : 0)
      + Math.sin(time * 2.0 + e.id) * 0.04;
    capePivot.rotation.z = Math.sin(time * 1.5 + e.id) * 0.03;
  }

  return { group: built.group, parts, rig: { animate } };
}

// ============================================================================
// R19 — MILITARY ENGINEER (worker, range 1.6, blunt, buildSpeed 2). Chemise
// verte à tour blanche sur la manche, tablier de cuir (plastron + jupe), casquette
// plate, ceinture d'outils (bourse, ciseaux, compas articulé). Marteau de
// charpentier en main droite (parts.weapon, attaque = choppe au marteau),
// rouleau de plans parchemin déplié en main gauche (petit croquis de tour à
// l'encre). Le wrapper possède le bras gauche (plans) et anime le marteau.
// ============================================================================
export function buildMilitaryEngineer(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: GREEN, clothDark: BROWN,
    metal: STEEL_DARK, metalDark: STEEL_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;

  const leather = mat(LEATHER, { roughness: 0.9 });
  const leatherDark = mat(LEATHER_DARK, { roughness: 0.9 });
  const white = mat(WHITE, { roughness: 0.7 });
  const capMat = mat(0x6a5a40, { roughness: 0.95 });
  const wood = mat(ctx.pal ? ctx.pal.wood : 0x6a5a3a, { roughness: 0.9 });
  const woodDark = mat(ctx.pal ? ctx.pal.woodDark : 0x4a3f28, { roughness: 0.9 });
  const iron = mat(STEEL_DARK, { metalness: 0.8, roughness: 0.45 });
  const parchment = mat(PARCHMENT, { roughness: 0.85, side: THREE.DoubleSide });
  const ink = mat(INK, { roughness: 0.9 });

  // casquette plate : calotte aplatie + petite visière
  const cap = sp(0.115, capMat, 0, 0.135, 0, P.head);
  cap.scale.set(1.05, 0.55, 1.05);
  const capBrim = bx(0.14, 0.015, 0.06, capMat, 0, 0.10, 0.09, P.head);
  capBrim.rotation.x = 0.30;

  // tablier de cuir : plastron + jupe + bretelle de cou + lien de taille
  bx(0.22, 0.26, 0.02, leather, 0, 0.20, 0.105, P.torso);
  bx(0.26, 0.30, 0.02, leather, 0, -0.14, 0.10, P.torso);
  const neckStrap = bx(0.03, 0.12, 0.02, leatherDark, 0, 0.355, 0.055, P.torso);
  neckStrap.rotation.x = -0.35;
  bx(0.30, 0.03, 0.02, leatherDark, 0, 0.045, -0.095, P.torso);
  // tour blanche sur la manche droite (référence R19)
  const tSleeve = towerEmblem(white, 0.9);
  tSleeve.position.set(0.042, -0.08, 0);
  tSleeve.rotation.y = Math.PI / 2;
  P.armR.add(tSleeve);

  // ceinture d'outils : bourse + ciseaux + compas articulé
  bx(0.08, 0.09, 0.05, leather, -0.10, 0.0, 0.10, P.torso);
  for (let i = 0; i < 3; i++) {
    const chisel = cy(0.006, 0.006, 0.12, 4, iron, -0.12 + i * 0.02, 0.08, 0.10, P.torso);
    chisel.rotation.z = (i - 1) * 0.15;
  }
  const compass = grp(0.12, -0.01, 0.10, P.torso);
  const compassDisc = cy(0.015, 0.015, 0.012, 6, iron, 0, 0, 0, compass);
  compassDisc.rotation.x = Math.PI / 2;
  const legA = bx(0.008, 0.14, 0.008, iron, -0.025, -0.07, 0, compass);
  legA.rotation.z = 0.35;
  const legB = bx(0.008, 0.14, 0.008, iron, 0.025, -0.07, 0, compass);
  legB.rotation.z = -0.35;

  // marteau (main droite) : manche + grosse tête rectangulaire cerclée de fer
  const mallet = grp(0, 0, 0, P.handR);
  cy(0.016, 0.016, 0.34, 6, wood, 0, 0.10, 0, mallet);
  bx(0.10, 0.09, 0.20, woodDark, 0, 0.30, 0, mallet);        // tête
  for (const hz of [-0.07, 0.07]) {
    const band = cy(0.052, 0.052, 0.02, 8, iron, 0, 0.30, hz, mallet);
    band.rotation.x = Math.PI / 2;
  }
  const MALLET_REST_X = 2.6;                                 // repos : tête vers le bas
  mallet.rotation.x = MALLET_REST_X;

  // rouleau de plans (main gauche) : rouleau horizontal + volet déplié croquis
  const plans = grp(0, 0, 0, P.handL);
  const roll = cy(0.022, 0.022, 0.28, 8, parchment, 0, 0, 0, plans);
  roll.rotation.z = Math.PI / 2;
  const flap = bx(0.15, 0.18, 0.006, parchment, 0.02, -0.11, 0.02, plans);
  flap.rotation.x = -0.25;
  const tPlan = towerEmblem(ink, 0.8);                       // croquis de tour à l'encre
  tPlan.position.set(0.02, -0.075, 0.026);
  plans.add(tPlan);
  bx(0.10, 0.006, 0.004, ink, 0.02, -0.155, 0.026, plans);   // lignes de cote
  bx(0.08, 0.006, 0.004, ink, 0.02, -0.18, 0.026, plans);

  // posture du bras gauche (plans devant la taille) — possédée par le wrapper
  const REST_L = { shX: -0.55, shZ: 0.10, elX: -0.75 };

  const parts = { ...P, weapon: mallet, plans, compass };

  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    // bras gauche : plans stables devant la taille
    const aL = Math.min(1, dt * 8);
    P.armL.rotation.x += (REST_L.shX - P.armL.rotation.x) * aL;
    P.armL.rotation.z += (REST_L.shZ - P.armL.rotation.z) * aL;
    P.elbowL.rotation.x += (REST_L.elX - P.elbowL.rotation.x) * aL;

    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      P.armR.rotation.x = -s * 1.6;                          // choppe au marteau
      P.armR.rotation.z = -s * 0.25;
      mallet.rotation.x = MALLET_REST_X - s * 2.0;
      P.torso.rotation.y += s * 0.30;
      P.torso.rotation.x += s * 0.10;
    } else {
      const a = Math.min(1, dt * 8);                         // retour amorti du marteau
      mallet.rotation.x += (MALLET_REST_X - mallet.rotation.x) * a;
    }
    // compas qui oscille légèrement à la ceinture
    compass.rotation.z = Math.sin(time * 2.4 + e.id) * 0.10;
    compass.rotation.x = Math.sin(time * 1.9 + e.id * 0.7) * 0.06;
  }

  return { group: built.group, parts, rig: { animate } };
}

// ============================================================================
// R22 — MERCENARY (elite, range 1.9, heavy, slash). Compagnie franche BIGARRÉE :
// raies vert/crème sur les manches et les chausses (bandes rapportées sur le rig
// de base), brigandine de cuir bouclée à croisées, foulard vert. Selon la spec du
// lot : épée en main droite (weapon 'sword' du rig de base → choppe native),
// heaume à visière RELEVÉ (visage barbu gris visible, référence R22) à panache
// teamCol, écu chauffant aux couleurs de compagnie (teamCol) en main gauche avec
// bande diagonale crème. Le wrapper fige le bras à écu et anime le panache.
// ============================================================================
export function buildMercenary(ctx) {
  const { mat, teamCol } = ctx;
  const teamHex = teamCol ? teamCol.getHex() : GREEN;
  const built = buildHumanoid(ctx, {
    cloth: GREEN, clothDark: CREAM,                         // base des raies
    metal: STEEL, metalDark: STEEL_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'sword', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;

  const green = mat(GREEN, { roughness: 0.92 });
  const cream = mat(CREAM, { roughness: 0.92 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const leatherDark = mat(LEATHER_DARK, { roughness: 0.9 });
  const steel = mat(STEEL, { metalness: 0.95, roughness: 0.30 });
  const steelDark = mat(STEEL_DARK, { metalness: 0.9, roughness: 0.40 });
  const grey = mat(GREY, { roughness: 0.95 });
  const dark = mat(0x1e1813, { roughness: 0.95 });
  const teamMat = mat(teamHex, { roughness: 0.92 });
  const teamDark = mat(new THREE.Color(teamHex).multiplyScalar(0.75).getHex(), { roughness: 0.95 });

  // raies bigarrées : bandes crème sur les bras verts (base cloth), bandes vertes
  // sur les avant-bras et chausses crème (base clothDark) — enveloppes légèrement
  // plus larges que le membre
  for (const side of [-1, 1]) {
    const sh = side < 0 ? P.armL : P.armR;
    const el = side < 0 ? P.elbowL : P.elbowR;
    const hip = side < 0 ? P.legL : P.legR;
    const knee = side < 0 ? P.kneeL : P.kneeR;
    for (const yy of [-0.05, -0.14]) bx(0.075, 0.045, 0.085, cream, 0, yy, 0, sh);
    for (const yy of [-0.04, -0.12]) bx(0.065, 0.04, 0.075, green, 0, yy, 0, el);
    for (const yy of [-0.08, -0.22]) bx(0.105, 0.05, 0.115, green, 0, yy, 0, hip);
    for (const yy of [-0.06, -0.18]) bx(0.09, 0.045, 0.10, green, 0, yy, 0, knee);
  }

  // brigandine de cuir : plastron/dos + croisées + boucles + jupe de lanières
  bx(0.28, 0.26, 0.03, leather, 0, 0.20, 0.10, P.torso);
  bx(0.28, 0.26, 0.03, leather, 0, 0.20, -0.10, P.torso);
  const st1 = bx(0.05, 0.28, 0.02, leatherDark, 0, 0.20, 0.118, P.torso);
  st1.rotation.z = 0.6;
  const st2 = bx(0.05, 0.28, 0.02, leatherDark, 0, 0.20, 0.118, P.torso);
  st2.rotation.z = -0.6;
  for (const by of [0.10, 0.20, 0.30]) bx(0.025, 0.025, 0.015, steelDark, 0.06, by, 0.125, P.torso);
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.07;
    bx(0.06, 0.14, 0.02, leather, a, -0.09, 0.09 - Math.abs(a) * 0.3, P.torso);
  }
  cy(0.085, 0.105, 0.06, 8, green, 0, 0.355, 0, P.torso);    // foulard vert au cou
  bx(0.07, 0.08, 0.04, leather, -0.10, 0.0, 0.10, P.torso);  // besace

  // heaume à visière RELEVÉ : calotte acier + garde-nuque + visière pivotée
  const bowl = sp(0.115, steel, 0, 0.12, -0.01, P.head);
  bowl.scale.y = 0.9;
  cy(0.10, 0.115, 0.05, 8, steelDark, 0, 0.045, -0.02, P.head);
  const visorPivot = grp(0, 0.145, 0.045, P.head);
  visorPivot.rotation.x = -1.15;                             // visière relevée
  bx(0.15, 0.10, 0.025, steelDark, 0, 0.03, 0.045, visorPivot);
  bx(0.11, 0.012, 0.012, dark, 0, 0.055, 0.06, visorPivot);  // fente de vision
  for (const hx of [-0.03, 0.03]) bx(0.012, 0.012, 0.012, dark, hx, 0.005, 0.06, visorPivot);
  // barbe grise et moustache (visage visible sous la visière relevée — réf. R22)
  bx(0.09, 0.07, 0.035, grey, 0, -0.01, 0.093, P.head);
  bx(0.07, 0.014, 0.02, grey, 0, 0.05, 0.10, P.head);
  // panache aux couleurs de compagnie (teamCol)
  const plume = cn(0.035, 0.24, 5, teamMat, 0, 0.30, -0.04, P.head);
  plume.rotation.x = -0.40;
  cy(0.02, 0.025, 0.04, 6, steelDark, 0, 0.21, -0.02, P.head); // douille du panache

  // écu chauffant aux couleurs de compagnie (main gauche) + bande diagonale crème
  const shield = grp(0, 0, 0.06, P.handL);
  bx(0.22, 0.24, 0.03, teamMat, 0, 0, 0, shield);
  const shieldPoint = cn(0.11, 0.10, 4, teamDark, 0, -0.16, 0, shield);
  shieldPoint.rotation.x = Math.PI;
  bx(0.24, 0.03, 0.035, steel, 0, 0.11, 0, shield);          // bordure haute
  bx(0.03, 0.24, 0.035, steel, -0.11, 0, 0, shield);
  bx(0.03, 0.24, 0.035, steel, 0.11, 0, 0, shield);
  const diag = bx(0.06, 0.30, 0.035, cream, 0, 0, 0.002, shield); // bande bigarrée
  diag.rotation.z = 0.5;
  sp(0.035, steel, 0, -0.06, 0.03, shield, 8);               // bossette

  const parts = { ...P, shield, plume, visor: visorPivot };

  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);  // choppe d'épée native
    // bras à écu figé en posture de garde — écrit après le rig générique
    P.armL.rotation.x = -0.20;
    P.armL.rotation.z = 0.08;
    P.elbowL.rotation.x = -0.60;
    // panache qui bounce avec le pas et le vent
    plume.rotation.x = -0.40 + Math.sin(time * 2.6 + e.id) * 0.06
      + (moving ? Math.sin(time * 7 + e.id) * 0.05 : 0);
    plume.rotation.z = Math.sin(time * 1.9 + e.id * 1.3) * 0.05;
  }

  return { group: built.group, parts, rig: { animate } };
}

// ============================================================================
// R24 — MARSHAL (hero, elite, cavalry, range 2.0, heavy, slash). Variante ORNÉE
// du patron knight.js : cheval GRIS à caparaçon complet vert à liserés or et
// tours blanches (pans latéraux, poitrail, croupe), chanfrein acier à liserés or,
// selle d'apparat. Cavalier en harnois complet acier rehaussé d'or, heaume fermé
// à gros panache BLANC, grande cape verte à bordure or. Épée à garde dorée en
// main droite, GARDE HAUTE (« épée levée » — spec du lot) ; attaque = choppe
// descendante depuis la garde haute. Bannière verte au tour blanc et frange or
// portée à l'arçon arrière (référence R24), qui flotte au vent et avec la vitesse.
// Galop indexé sur la distance (pattern knight.js).
// ============================================================================
export function buildMarshal(ctx) {
  const { mat } = ctx;

  const coat = mat(HORSE_GREY, { roughness: 0.85 });
  const mane = mat(0xd8d8d0, { roughness: 0.95 });
  const hoof = mat(0x3a3a36, { roughness: 0.9 });
  const steel = mat(STEEL, { metalness: 1, roughness: 0.28 });
  const steelDark = mat(STEEL_DARK, { metalness: 1, roughness: 0.38 });
  const blade = mat(0xd8dce2, { metalness: 1, roughness: 0.22 });
  const gold = mat(GOLD, { metalness: 1, roughness: 0.32 });
  const goldDark = mat(GOLD_DARK, { metalness: 1, roughness: 0.42 });
  const green = mat(GREEN, { roughness: 0.92 });
  const greenDark = mat(GREEN_DARK, { roughness: 0.95 });
  const greenFlag = mat(GREEN, { roughness: 0.92, side: THREE.DoubleSide });
  const white = mat(WHITE, { roughness: 0.7 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const dark = mat(0x1e1813, { roughness: 0.95 });
  const woodDark = mat(ctx.pal ? ctx.pal.woodDark : 0x4a3f28, { roughness: 0.9 });

  const root = new THREE.Group();

  // ================= CHEVAL GRIS à caparaçon d'apparat =================
  const horse = grp(0, 0, 0, root);
  const body = grp(0, 0.62, 0, horse);
  bx(0.34, 0.34, 0.30, coat, 0, 0, 0.26, body);
  bx(0.30, 0.30, 0.46, coat, 0, -0.01, -0.02, body);
  bx(0.34, 0.32, 0.26, coat, 0, 0.01, -0.32, body);
  sp(0.17, coat, 0, 0.02, 0.38, body);
  sp(0.17, coat, 0, 0.03, -0.40, body);

  const neck = grp(0, 0.13, 0.36, body);
  neck.rotation.x = -0.55;
  bx(0.15, 0.38, 0.17, coat, 0, 0.17, 0.03, neck);
  bx(0.05, 0.34, 0.06, mane, 0, 0.20, -0.06, neck);          // crinière claire
  const head = grp(0, 0.36, 0.08, neck);
  bx(0.13, 0.15, 0.24, coat, 0, 0, 0.08, head);
  bx(0.10, 0.10, 0.15, coat, 0, -0.04, 0.24, head);
  cn(0.035, 0.09, 5, coat, -0.05, 0.10, 0.0, head);
  cn(0.035, 0.09, 5, coat, 0.05, 0.10, 0.0, head);
  sp(0.014, dark, -0.055, 0.02, 0.16, head, 6);
  sp(0.014, dark, 0.055, 0.02, 0.16, head, 6);
  // chanfrein acier à liserés or (référence R24)
  bx(0.145, 0.10, 0.20, steel, 0, 0.045, 0.10, head);
  bx(0.15, 0.02, 0.21, gold, 0, 0.10, 0.10, head);           // liseré haut
  cn(0.02, 0.08, 4, steel, 0, 0.12, 0.20, head);             // pointe du chanfrein
  bx(0.15, 0.02, 0.03, leather, 0, -0.02, 0.16, head);       // bride
  for (const side of [-1, 1]) {                              // pendants de bride dorés
    cy(0.012, 0.012, 0.06, 4, gold, side * 0.075, -0.06, 0.14, head);
  }

  // caparaçon complet : pans latéraux + poitrail + croupe, liserés or, tours
  const caparison = grp(0, 0, 0, body);
  for (const side of [-1, 1]) {
    const panel = bx(0.02, 0.32, 0.62, green, side * 0.165, -0.10, -0.02, caparison);
    panel.rotation.z = -side * 0.14;
    bx(0.025, 0.025, 0.62, gold, side * 0.182, -0.255, -0.02, caparison); // liseré bas
    bx(0.025, 0.32, 0.025, gold, side * 0.172, -0.10, 0.29, caparison);   // liseré avant
    bx(0.025, 0.32, 0.025, gold, side * 0.172, -0.10, -0.33, caparison);  // liseré arrière
    for (const tz of [0.10, -0.18]) {                              // tours blanches
      const t = towerEmblem(white, 1.0);
      t.position.set(side * 0.178, -0.07, tz);
      t.rotation.y = side * Math.PI / 2;
      caparison.add(t);
    }
    for (const dz of [-0.22, 0.0, 0.22]) {                          // cabochons or
      const d = bx(0.02, 0.02, 0.02, gold, side * 0.185, -0.255, dz, caparison);
      d.rotation.z = Math.PI / 4;
    }
  }
  bx(0.30, 0.28, 0.02, green, 0, -0.10, -0.40, caparison);   // pan de croupe
  bx(0.30, 0.025, 0.025, gold, 0, -0.235, -0.405, caparison);
  const tCroup = towerEmblem(white, 1.2);
  tCroup.position.set(0, -0.09, -0.412);
  tCroup.rotation.y = Math.PI;
  caparison.add(tCroup);
  bx(0.28, 0.10, 0.02, green, 0, 0.05, 0.38, caparison);     // collerette de poitrail
  bx(0.28, 0.02, 0.025, gold, 0, 0.005, 0.382, caparison);
  const tChest = towerEmblem(white, 0.9);
  tChest.position.set(0, 0.055, 0.392);
  caparison.add(tChest);

  // queue (pivot)
  const tail = grp(0, 0.10, -0.45, body);
  tail.rotation.x = 0.55;
  cn(0.05, 0.34, 5, mane, 0, -0.16, 0, tail);
  cn(0.035, 0.26, 5, mane, -0.03, -0.13, 0.02, tail);
  cn(0.035, 0.26, 5, mane, 0.03, -0.13, -0.02, tail);

  // selle d'apparat : tapis vert à liseré or, siège cuir, pommeau doré, étriers
  const saddle = grp(0, 0.19, 0.0, body);
  bx(0.36, 0.03, 0.34, greenDark, 0, 0, 0, saddle);
  bx(0.37, 0.015, 0.35, gold, 0, -0.018, 0, saddle);         // liseré du tapis
  bx(0.26, 0.07, 0.26, leather, 0, 0.05, 0, saddle);
  bx(0.10, 0.09, 0.06, goldDark, 0, 0.10, 0.12, saddle);     // pommeau doré
  for (const side of [-1, 1]) {
    bx(0.02, 0.22, 0.03, leather, side * 0.20, -0.10, 0.02, saddle);
    const stir = cy(0.035, 0.035, 0.02, 8, steelDark, side * 0.20, -0.21, 0.02, saddle);
    stir.rotation.z = Math.PI / 2;
  }

  // bannière portée à l'arçon arrière (référence R24) : hampe + fer doré +
  // pavillon vert à tour blanche et frange or (pivot de flottement)
  const bannerPole = grp(0, 0.30, -0.34, body);
  bannerPole.rotation.x = 0.15;
  cy(0.015, 0.015, 1.7, 5, woodDark, 0, 0.55, 0, bannerPole);
  cn(0.025, 0.12, 4, gold, 0, 1.46, 0, bannerPole);          // fer de lance doré
  cy(0.02, 0.02, 0.04, 6, gold, 0, 1.38, 0, bannerPole);
  const flagPivot = grp(0, 1.28, 0, bannerPole);
  bx(0.42, 0.26, 0.012, greenFlag, 0.21, 0, 0, flagPivot);   // pavillon
  bx(0.42, 0.02, 0.015, gold, 0.21, -0.14, 0, flagPivot);    // frange or
  bx(0.02, 0.26, 0.015, gold, 0.42, 0, 0, flagPivot);        // bord extérieur or
  const tFlag = towerEmblem(white, 1.7);
  tFlag.position.set(0.21, 0.0, 0.012);
  flagPivot.add(tFlag);
  const tFlag2 = towerEmblem(white, 1.7);
  tFlag2.position.set(0.21, 0.0, -0.012);
  tFlag2.rotation.y = Math.PI;
  flagPivot.add(tFlag2);

  // jambes du cheval
  const legFL = horseLeg(horse, -0.13, 0.30, coat, hoof, null);
  const legFR = horseLeg(horse, 0.13, 0.30, coat, hoof, null);
  const legBL = horseLeg(horse, -0.14, -0.32, coat, hoof, null);
  const legBR = horseLeg(horse, 0.14, -0.32, coat, hoof, null);

  // ================= CAVALIER (maréchal en harnois d'apparat) =================
  const rider = grp(0, 0.84, 0.0, root);
  bx(0.20, 0.12, 0.16, steelDark, 0, 0.04, 0, rider);        // bassin cuirassé
  const torso = grp(0, 0.10, 0, rider);
  torso.rotation.x = 0.12;
  bx(0.26, 0.24, 0.17, steel, 0, 0.15, 0, torso);            // plastron
  bx(0.27, 0.02, 0.18, gold, 0, 0.045, 0, torso);            // liseré or de taille
  bx(0.22, 0.08, 0.15, steelDark, 0, 0.01, 0.01, torso);
  for (const side of [-1, 1]) {                              // épaulières à liseré or
    const p = sp(0.088, steel, side * 0.155, 0.25, 0, torso);
    p.scale.set(1, 0.85, 1.05);
    cy(0.09, 0.09, 0.015, 8, gold, side * 0.155, 0.215, 0, torso);
  }
  cy(0.06, 0.07, 0.06, 8, gold, 0, 0.29, 0, torso);          // gorgerin doré

  // tête : heaume fermé à visière pointue, liseré or, gros panache blanc
  const headR = grp(0, 0.33, 0, torso);
  cy(0.085, 0.095, 0.15, 8, steel, 0, 0.05, 0, headR);
  const skullTop = sp(0.088, steel, 0, 0.135, 0, headR);
  skullTop.scale.y = 0.7;
  const visor = bx(0.12, 0.07, 0.05, steel, 0, 0.075, 0.085, headR);
  visor.rotation.x = 0.25;
  bx(0.10, 0.012, 0.012, dark, 0, 0.095, 0.112, headR);      // fente de vision
  cy(0.092, 0.092, 0.02, 8, gold, 0, 0.005, 0, headR);       // liseré or du heaume
  const plume = cn(0.042, 0.30, 6, white, 0, 0.30, -0.05, headR);
  plume.rotation.x = -0.50;
  const plume2 = cn(0.026, 0.20, 5, white, 0, 0.25, -0.13, headR);
  plume2.rotation.x = -0.95;

  // bras G : rênes (pas d'écu sur la référence R24)
  const armL = grp(-0.17, 0.22, 0, torso);
  bx(0.07, 0.19, 0.08, steel, 0, -0.09, 0, armL);
  const elbowL = grp(0, -0.19, 0, armL);
  elbowL.rotation.x = -0.60;
  bx(0.06, 0.17, 0.07, steelDark, 0, -0.08, 0, elbowL);
  sp(0.04, gold, 0, -0.17, 0, elbowL, 6);                    // coquille dorée du coude
  armL.rotation.x = -0.70;
  // bras R : épée à garde dorée, GARDE HAUTE (épée levée)
  const armR = grp(0.17, 0.22, 0, torso);
  bx(0.07, 0.19, 0.08, steel, 0, -0.09, 0, armR);
  const elbowR = grp(0, -0.19, 0, armR);
  bx(0.06, 0.17, 0.07, steelDark, 0, -0.08, 0, elbowR);
  const weapon = grp(0, -0.17, 0, elbowR);                   // poignet = pivot de l'arme
  cy(0.016, 0.016, 0.09, 6, leather, 0, 0, 0, weapon);       // poignée
  bx(0.13, 0.02, 0.03, gold, 0, 0.05, 0, weapon);            // garde dorée
  bx(0.035, 0.46, 0.012, blade, 0, 0.29, 0, weapon);         // lame
  cn(0.024, 0.07, 4, blade, 0, 0.55, 0, weapon);             // pointe
  sp(0.022, gold, 0, -0.06, 0, weapon, 6);                   // pommeau doré

  // jambes à califourchon cuirassées
  function riderLeg(side) {
    const thigh = grp(side * 0.11, 0.0, 0.02, rider);
    thigh.rotation.z = side * 0.55;
    thigh.rotation.x = -0.75;
    bx(0.08, 0.20, 0.09, steelDark, 0, -0.10, 0, thigh);
    const knee = grp(0, -0.20, 0, thigh);
    knee.rotation.x = 1.0;
    bx(0.07, 0.18, 0.08, steel, 0, -0.09, 0, knee);
    sp(0.045, gold, 0, 0.0, 0.02, knee, 6);                  // coquille dorée du genou
    bx(0.08, 0.06, 0.15, leather, 0, -0.20, 0.04, knee);
    return { thigh, knee };
  }
  riderLeg(-1); riderLeg(1);

  // grande cape verte à bordure or (pivot aux épaules)
  const cloak = grp(0, 0.26, -0.10, torso);
  cloak.rotation.x = 0.22;
  const cloakPanel = bx(0.32, 0.54, 0.02, green, 0, -0.27, -0.02, cloak);
  cloakPanel.rotation.x = 0.06;
  bx(0.32, 0.03, 0.025, gold, 0, -0.535, -0.02, cloak);      // bordure or de l'ourlet
  for (const side of [-1, 1]) {                              // fleurons d'angle dorés
    const f = bx(0.03, 0.03, 0.025, gold, side * 0.14, -0.50, -0.02, cloak);
    f.rotation.z = Math.PI / 4;
  }

  // ---------- parts exposées (contrat entities.js — cavalerie héroïque) ----------
  const parts = {
    legFL: legFL.hip, legFR: legFR.hip, legBL: legBL.hip, legBR: legBR.hip,
    kneeFL: legFL.knee, kneeFR: legFR.knee, kneeBL: legBL.knee, kneeBR: legBR.knee,
    weapon, armR, armL, torso, head: headR,
    cloak, banner: flagPivot, plume,
  };

  // ---------- animation : galop indexé sur la DISTANCE (pattern knight.js) ----------
  const STRIDE = 4.2;
  const REST = { armX: -0.95, elbowX: -0.30, swordX: -0.35 }; // garde haute, épée levée
  armR.rotation.x = REST.armX;
  elbowR.rotation.x = REST.elbowX;
  weapon.rotation.x = REST.swordX;

  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._marshal || (rec._marshal = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0,
      armX: REST.armX, elbowX: REST.elbowX, swordX: REST.swordX,
    });
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dist = Math.hypot(px - st.lx, pz - st.lz);
    st.lx = px; st.lz = pz;
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 6);
    const speedN = Math.min(1.4, st.spd / 5.2);
    if (moving && dist > 1e-5) st.phase = (st.phase + dist / STRIDE) % 1;
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 8);
    const b = st.blend;
    const p = st.phase * Math.PI * 2;

    // galop transverse : paires diagonales décalées d'un demi-cycle
    const sA = Math.sin(p) * 0.85 * b;
    const sB = Math.sin(p + Math.PI) * 0.85 * b;
    legFL.hip.rotation.x = sA;
    legBR.hip.rotation.x = sA * 0.9;
    legFR.hip.rotation.x = sB;
    legBL.hip.rotation.x = sB * 0.9;
    legFL.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 1.0 * b;
    legBR.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 0.9 * b;
    legFR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 1.0 * b;
    legBL.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 0.9 * b;

    const bob = Math.abs(Math.sin(p)) * 0.05 * b;
    body.position.y = 0.62 + bob + (1 - b) * Math.sin(time * 1.6 + e.id) * 0.008;
    body.rotation.x = Math.sin(p * 2) * 0.05 * b + speedN * 0.05;
    neck.rotation.x = -0.55 + Math.sin(p + 0.6) * 0.10 * b - speedN * 0.08;
    head.rotation.x = Math.sin(p + 1.0) * 0.06 * b;
    tail.rotation.z = Math.sin(time * 2.2 + e.id) * 0.15 + Math.sin(p) * 0.12 * b;
    tail.rotation.x = 0.55 + speedN * 0.25;

    // cavalier lié à la selle, buste dissocié
    rider.position.y = 0.84 + bob * 0.55;
    torso.rotation.x = 0.12 + speedN * 0.20 + Math.sin(p + 0.4) * 0.05 * b;
    torso.rotation.y = Math.sin(p) * 0.05 * b;

    // cape à bordure or : se soulève avec la vitesse, flotte au vent
    cloak.rotation.x = 0.22 + speedN * 0.45 + Math.sin(p + 0.8) * 0.12 * b
      + Math.sin(time * 3.0 + e.id) * 0.03;
    cloak.rotation.z = Math.sin(time * 1.6 + e.id) * 0.04;
    // panache blanc : bounce du galop + vent
    plume.rotation.x = -0.50 - speedN * 0.25 + Math.sin(p + 0.5) * 0.08 * b
      + Math.sin(time * 2.4 + e.id) * 0.04;
    plume2.rotation.x = -0.95 - speedN * 0.20 + Math.sin(p + 0.9) * 0.06 * b;
    // bannière : flotte au vent, s'étire avec la vitesse
    flagPivot.rotation.y = Math.sin(time * 2.4 + e.id) * 0.12 + speedN * 0.30;
    flagPivot.rotation.z = Math.sin(time * 1.7 + e.id * 1.3) * 0.05;
    bannerPole.rotation.x = 0.15 + speedN * 0.10;

    // attaque : choppe descendante depuis la garde haute (épée levée au repos)
    let tArmX = REST.armX, tElbowX = REST.elbowX, tSwordX = REST.swordX;
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      tArmX = REST.armX + s * 1.75;                          // bras abattu vers l'avant-bas
      tElbowX = REST.elbowX + s * 0.35;
      tSwordX = REST.swordX + s * 1.10;                      // lame fouettée vers +Z
      torso.rotation.y += s * 0.35;
      body.rotation.x -= s * 0.08;                           // léger cabrage
      neck.rotation.x -= s * 0.12;
      st.armX = tArmX; st.elbowX = tElbowX; st.swordX = tSwordX;
    } else {
      const a = Math.min(1, dt * 8);                         // retour amorti à la garde haute
      st.armX += (tArmX - st.armX) * a;
      st.elbowX += (tElbowX - st.elbowX) * a;
      st.swordX += (tSwordX - st.swordX) * a;
    }
    armR.rotation.x = st.armX;
    elbowR.rotation.x = st.elbowX;
    weapon.rotation.x = st.swordX;
  }

  return { group: root, parts, rig: { animate } };
}

// ============================================================================
// TABLE DES BUILDERS — câblée par l'intégrateur dans createUnitMesh (meshFactory.js)
// sur def.id, comme les tables des lots précédents.
// ============================================================================
export const KingdomUnitBuilders = {
  serf: buildSerf,
  levy: buildLevy,
  man_at_arms: buildManAtArms,
  crossbowman: buildCrossbowman,
  light_cavalry: buildLightCavalry,
  chaplain: buildChaplain,
  military_engineer: buildMilitaryEngineer,
  mercenary: buildMercenary,
  marshal: buildMarshal,
};
