// Lot 2 — Unités de l'Empire Céleste (rigs articulés procéduraux, low-poly).
// Direction artistique : HEROIC HARD FANTASY — identités par unité, lisibles en
// silhouette à ~40 m. Références art (planches Outremer/art/) :
//   peasant      E1.png rang 1 col 1 (E11) — houe sur l'épaule, hotte au dos,
//                tunique de chanvre, ceinture rouge, chignon haut.
//   levy_archer  E1.png rang 1 col 3 (E13) — chapeau conique de paille large,
//                foulard rouge, gilet sombre au soleil doré, arc + carquois.
//   horse_scout  E1.png rang 2 col 1 (E14) — cheval clair SANS barding, tapis de
//                selle rouge au soleil doré + glands, cavalier lamellaire sombre,
//                cape rouge, bandeau à rubans rouges, sabre court, arc court
//                sanglé au dos, lunette à la ceinture.
//   engineer     E1.png rang 2 col 2 (E15) — maillet sur l'épaule, plan déplié
//                à la main gauche, tablier sombre au soleil doré, équerre dorée,
//                seau à la hanche, robe rouge de travail.
//   mandarin     E1.png rang 3 col 2 (E18) — chapeau noir à AILES rigides,
//                robe de cérémonie laque/or à manches larges, éventail ouvert
//                (arme de commande), rouleau à la main gauche, pendentif de jade.
//   chu_ko_nu    E1.png rang 3 col 3 (E19) — casque sombre à crinière rouge,
//                lamellaire sombre, jupe rouge à liserés dorés, ARBALÈTE À
//                RÉPÉTITION : magasin de carreaux visible au-dessus de l'arme,
//                manivelle de recharge animée (tir en rafale).
//   samurai      E2.png rang 1 col 1 (E21) — tête NUE (chignon + rubans rouges
//                flottants), lamellaire sombre lacé rouge, soleil doré au
//                plastron, épaulière dorée dragon, cape rouge, KATANA courbe.
//   ninja        E2.png rang 2 col 1 (E22) — cagoule + masque (seuls les yeux
//                visibles), étoffe sombre, écharpe rouge flottante, ceinture
//                rouge, étoile sur le plastron, ninjatō court, silhouette BASSE.
//   warrior_monk E2.png rang 2 col 1 (E24) — crâne rasé, robe rouge asymétrique
//                (épaule nue), pantalon blanc, chapelet, bracelets dorés,
//                BÂTON de moine KHAKKHARA à anneaux dorés (arme de hastile).
//
// Contrat d'intégration (identique à rigs/knight.js / sliceUnits.js / ironGuard.js) :
// - buildXxx(ctx) → { group, parts, rig } ; ctx = { game, u, def, mat, pal, teamCol }.
//   AUCUN import meshFactory (import circulaire) : seuls three vendorisé et le
//   rig sibling humanoid.js sont importés. ctx.game n'est lu par AUCUN builder
//   de ce fichier (champ documenté pour le smoke test).
// - parts expose au minimum les clés lues par entities.js / l'intégrateur :
//   legL/legR, armL/armR, weapon, torso, head (fournis par buildHumanoid) ;
//   pour le quadrupède horse_scout : legFL/legFR/legBL/legBR + weapon + armR.
// - rig.animate(rec, e, dt, time, moving, attacking) pilote TOUTE l'animation :
//   marche indexée sur la DISTANCE parcourue (pattern humanoid.js/knight.js),
//   idle (respiration), attaque propre à l'arme pilotée par rec.swingTimer
//   (k = swingTimer/0.25, entities.js le décrémente avant chaque appel).
//   animate ne mute JAMAIS la sim : il lit rec/e et écrit dans les groups
//   Three.js + son propre état rec._empire*.
//   Champs de rec lus : rec.group.position (x/z), rec.swingTimer.
// - Orientation : le modèle fait face à +Z (rotation.y = facing de la sim).
// - Matériaux : uniquement via ctx.mat(hexNumber, opts) (cache partagé, jamais
//   muté) ; teintes dérivées via new THREE.Color(hex).multiplyScalar(k).getHex().
// - Taille standard (~1,5 m humanoïde à l'échelle 1 ; cheval aux proportions
//   knight.js) : l'échelle de radius/elite est appliquée par la file commune de
//   createUnitMesh sur le group racine — ne pas l'appliquer ici.
//
// ÉCARTS ASSUMÉS vs texte de la liste (la case art fait foi, cf. rapport) :
// - peasant : le texte mentionnait un « chapeau conique de paille » ; la case
//   E11 montre un chignon haut SANS chapeau (le chapeau de paille est celui de
//   E13, l'archer). Suivi : case E11.
// - samurai : le texte mentionnait un « casque à crinière/cornes » ; la case
//   E21 montre une tête nue avec chignon et rubans rouges. Suivi : case E21.
// - horse_scout : le texte demandait un « cavalier à arc court » en main ; les
//   stats (range 1.8, damageType slash, pas de tag ranged) et la case E14
//   (lunette + épée au fourreau) indiquent une cavalerie de mêlée. Suivi :
//   sabre court en main (animation de slash cohérente stats), arc court sanglé
//   visible dans le dos, lunette d'éclaireur à la ceinture.
//
// Données de jeu lues dans data/factions/empire.json (range/tags/armorClass
// cohérents avec les armes choisies).

import * as THREE from '../../../vendor/three.module.js';
import { buildHumanoid } from './humanoid.js';

// ---------- helpers de construction locaux (pattern humanoid.js / ironGuard.js) ----------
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
// Tube droit entre deux points (lames courbes, arcs) — construction uniquement.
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

// Soleil doré rayonnant (plastrons, tapis de selle, robes) : disque + rayons
// dans le plan XY local, face +Z. Tourner le groupe rendu pour l'orienter.
function sunEmblem(parent, matGold, x, y, z, r, rays = 6) {
  const g = grp(x, y, z, parent);
  const disk = cy(r, r, 0.01, 10, matGold, 0, 0, 0, g);
  disk.rotation.x = Math.PI / 2;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const ray = bx(0.012, r * 0.55, 0.008, matGold,
      Math.cos(a) * (r + r * 0.35), Math.sin(a) * (r + r * 0.35), 0, g);
    ray.rotation.z = a - Math.PI / 2;
  }
  return g;
}

// Chignon haut (E11/E15/E21) : base + boule + petite queue.
// Repères tête humanoid.js : crâne sp(r) en (0, y, 0).
function topknot(head, hairMat, y = 0.08, r = 0.105) {
  const topY = y + r;
  cy(0.026, 0.030, 0.03, 6, hairMat, 0, topY - 0.01, -0.01, head);
  sp(0.042, hairMat, 0, topY + 0.035, -0.015, head, 6);
  const tail = cn(0.014, 0.07, 5, hairMat, 0, topY + 0.075, -0.045, head);
  tail.rotation.x = -0.7;
}

// ---------- palette Empire Céleste (fixe, direction art slice) ----------
const LACQUER = 0xb03a2e;                                        // laque rouge
const GOLD = 0xe6c35c;                                           // or
const GOLD_DARK = 0xb08a3a;                                      // or sombre
const CLOTH_DARK = new THREE.Color(LACQUER).multiplyScalar(0.72).getHex();
const LEATHER = 0x4a3524;
const SKIN = 0xc9a07a;
const HAIR = 0x1e1813;
const HEMP = 0x9a8a68;                                           // chanvre (E11)
const HEMP_DARK = 0x6f6248;
const LEVY = 0x8a7a62;                                           // toile de levée (E13)
const LEVY_DARK = 0x5f5540;
const WORK = 0x5a4a3e;                                           // travail laque sombre (E15)
const WORK_DARK = 0x3e322a;
const DARK_CLOTH = 0x2e2622;                                     // kimono sombre (E21)
const DARKER = 0x1e1813;
const NINJA = 0x241f1c;                                          // étoffe ninja (E22)
const NINJA_DARK = 0x141110;
const STEEL_DARK = 0x4a4440;                                     // lamellaire sombre
const STEEL_DARKER = 0x33302c;
const LACQUER_BLACK = 0x241d18;                                  // laque noire (chapeau E18)
const CREAM = 0xcfc4ae;                                          // pantalon/sous-robe blanc (E24)
const PAPER = 0xe8e0d0;                                          // plans, éventail
const STRAW = 0xc9b078;                                          // paille (chapeau E13)
const STRAW_DARK = 0xa8904f;
const WICKER = 0xa8886a;                                         // hotte (E11)
const HORSE_COAT = 0xc8c0b2;                                     // robe claire (E14)
const HORSE_MANE = 0x8a8078;
const JADE = 0x5a8a6a;

// ---------- enveloppe de rig « arme à compensation de chaîne » ----------
// Délègue au rig humanoid générique (jambes, buste, bras gauche, idle, marche
// indexée distance) puis pose le bras droit + l'arme : la compensation
// gX = -(shX + elX + handX) + tilt garde l'arme à angle MONDE fixe (tilt)
// quelle que soit la pose du bras — pattern ironGuard.js. L'attaque est pilotée
// par rec.swingTimer (k = swingTimer/0.25, s = sin(k·PI) : montée puis frappe
// au retour, le dommage sim tombant en fin de fenêtre).
// cfg = { weapon, stateKey, rest:{shX,shZ,elX,tilt}, carry?, attack?:
//         {shDelta,shZDelta?,elDelta?,tiltDelta,torsoX?,torsoY?}, extra? }
// extra(rec, e, dt, time, moving, attacking, s, k, st) : couche spécifique
// (capes, rubans, anneaux, bras gauche…), appelée après les écrits du bras droit.
function makeArmedRig(built, cfg) {
  const P = built.parts;
  const W = cfg.weapon;
  const REST = cfg.rest;
  const CARRY = cfg.carry || cfg.rest;
  const ATK = cfg.attack || null;
  const extra = cfg.extra || null;
  const KEY = cfg.stateKey;
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec[KEY] || (rec[KEY] = {
      shX: REST.shX, shZ: REST.shZ, elX: REST.elX,
      gX: -(REST.shX + REST.elX) + REST.tilt, gZ: -REST.shZ,
    });
    const t = moving ? CARRY : REST;
    const bob = moving ? Math.sin(time * 7 + e.id) * 0.03 : 0;
    let tShX = t.shX + bob, tShZ = t.shZ, tElX = t.elX + bob * 0.5, tTilt = t.tilt;
    let s = 0, k = 0;
    if (attacking && rec.swingTimer > 0 && ATK) {
      k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      s = Math.sin(k * Math.PI);
      tShX = REST.shX - s * ATK.shDelta;
      tShZ = REST.shZ - s * (ATK.shZDelta || 0);
      tElX = REST.elX + s * (ATK.elDelta || 0);
      tTilt = REST.tilt + s * ATK.tiltDelta;
      P.torso.rotation.y += s * (ATK.torsoY || 0);
      P.torso.rotation.x += s * (ATK.torsoX || 0);
      st.shX = tShX; st.shZ = tShZ; st.elX = tElX;
      st.gX = -(tShX + tElX + P.handR.rotation.x) + tTilt;
      st.gZ = -tShZ;
    } else {
      const a = Math.min(1, dt * 8);
      st.shX += (tShX - st.shX) * a;
      st.shZ += (tShZ - st.shZ) * a;
      st.elX += (tElX - st.elX) * a;
      const tGX = -(tShX + tElX + P.handR.rotation.x) + tTilt;
      st.gX += (tGX - st.gX) * a;
      st.gZ += (-tShZ - st.gZ) * a;
    }
    P.armR.rotation.x = st.shX;
    P.armR.rotation.z = st.shZ;
    P.elbowR.rotation.x = st.elX;
    W.rotation.x = st.gX;
    W.rotation.z = st.gZ;
    if (extra) extra(rec, e, dt, time, moving, attacking, s, k, st);
  }
  return { animate };
}

// =====================================================================
// E11 — Paysan-ouvrier (worker, range 1.6, radius 0.4). Outil : houe.
// =====================================================================
export function buildPeasant(ctx) {
  const { mat, pal } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: HEMP, clothDark: HEMP_DARK,
    metal: GOLD_DARK, metalDark: 0x8a6a2a,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  const hair = mat(HAIR, { roughness: 0.95 });
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const wicker = mat(WICKER, { roughness: 0.95 });
  const green = mat(0x5a7a3a, { roughness: 0.9 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const wood = mat((pal && pal.wood) || 0x6b4f2e, { roughness: 0.9 });
  const iron = mat(0x6a6a70, { metalness: 0.7, roughness: 0.5 });

  topknot(P.head, hair);                                        // chignon haut (E11)

  // ceinture rouge + nœud pendant (E11)
  bx(0.33, 0.055, 0.22, lacquer, 0, 0.055, 0, P.torso);
  const knot = grp(-0.10, 0.03, 0.11, P.torso);
  bx(0.05, 0.04, 0.03, lacquer, 0, 0, 0, knot);
  const tail1 = bx(0.035, 0.14, 0.015, lacquer, -0.01, -0.09, 0, knot);
  tail1.rotation.z = 0.15;
  const tail2 = bx(0.03, 0.11, 0.015, lacquer, 0.03, -0.07, 0.01, knot);
  tail2.rotation.z = -0.2;

  // hotte (panier) dans le dos + verdure qui dépasse + bretelle (E11)
  const basket = grp(0, 0.24, -0.17, P.torso);
  basket.rotation.x = -0.18;
  cy(0.115, 0.095, 0.24, 8, wicker, 0, 0, 0, basket);
  cy(0.12, 0.12, 0.03, 8, wicker, 0, 0.12, 0, basket);
  sp(0.05, green, -0.04, 0.15, 0.02, basket, 6);
  sp(0.045, green, 0.05, 0.16, -0.02, basket, 6);
  cn(0.03, 0.10, 5, green, 0.0, 0.19, 0.03, basket);
  const strap = bx(0.035, 0.34, 0.015, leather, 0.02, 0.20, 0.10, P.torso);
  strap.rotation.z = 0.5;

  // HOUE (outil visible) : manche le long de +Y dans le poignet droit,
  // fer en bas (-Y). Portée en diagonale, fer bas-avant près du sol (E11).
  const hoe = grp(0, 0, 0, P.handR);
  cy(0.017, 0.017, 1.6, 5, wood, 0, 0.05, 0, hoe);              // manche (-0.75..0.85)
  cy(0.020, 0.020, 0.12, 5, leather, 0, 0.0, 0, hoe);           // prise cuir
  bx(0.05, 0.06, 0.05, iron, 0, -0.72, 0, hoe);                 // douille
  const blade = bx(0.10, 0.02, 0.13, iron, 0, -0.76, 0.06, hoe);// fer de houe
  blade.rotation.x = 0.3;

  const rig = makeArmedRig(built, {
    weapon: hoe,
    stateKey: '_empPeasant',
    rest: { shX: -0.55, shZ: 0.10, elX: -0.85, tilt: -0.55 },
    carry: { shX: -0.45, shZ: 0.10, elX: -0.80, tilt: -0.75 },
    attack: { shDelta: 0.90, elDelta: 0.30, tiltDelta: -1.70, torsoX: 0.12, torsoY: 0.10 },
    extra: (rec, e, dt, time, moving, attacking, s) => {
      knot.rotation.z = Math.sin(time * 2.2 + e.id) * 0.08 + s * 0.2;
    },
  });
  return { group: built.group, parts: { ...P, weapon: hoe }, rig };
}

// =====================================================================
// E13 — Archer de levée (ranged, range 14, radius 0.4). Arc simple + carquois.
// L'animation de TIR (bandé → lâché) est celle du rig humanoid (weapon 'bow').
// =====================================================================
export function buildLevyArcher(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: LEVY, clothDark: LEVY_DARK,
    metal: GOLD_DARK, metalDark: 0x8a6a2a,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'bow', shield: 'none',
    quiver: true, plume: false, lamellar: false,
  });
  const P = built.parts;
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const straw = mat(STRAW, { roughness: 0.95 });
  const strawDark = mat(STRAW_DARK, { roughness: 0.95 });
  const vest = mat(0x3a3128, { roughness: 0.95 });
  const leather = mat(LEATHER, { roughness: 0.9 });

  // chapeau conique de paille LARGE (silhouette clé, E13)
  cn(0.26, 0.09, 12, straw, 0, 0.17, 0, P.head);
  cy(0.24, 0.24, 0.012, 12, strawDark, 0, 0.128, 0, P.head);
  sp(0.03, straw, 0, 0.215, 0, P.head, 6);

  // foulard rouge au cou + pan flottant (E13)
  cy(0.10, 0.105, 0.055, 8, lacquer, 0, 0.365, 0, P.torso);
  const scarfTail = grp(0.04, 0.36, -0.08, P.torso);
  const scarfStrip = bx(0.05, 0.22, 0.012, lacquer, 0, -0.10, -0.02, scarfTail);
  scarfStrip.rotation.x = 0.15;

  // gilet sombre au soleil doré par-dessus la tunique de levée (E13)
  bx(0.315, 0.24, 0.20, vest, 0, 0.20, 0, P.torso);
  sunEmblem(P.torso, gold, 0, 0.21, 0.105, 0.032, 6);
  sp(0.012, lacquer, 0, 0.21, 0.112, P.torso, 6);

  // bracelets de cuir + jambes enveloppées (E13)
  cy(0.046, 0.05, 0.12, 6, leather, 0, -0.09, 0, P.elbowL);
  cy(0.046, 0.05, 0.12, 6, leather, 0, -0.09, 0, P.elbowR);
  cy(0.052, 0.056, 0.14, 6, leather, 0, -0.15, 0, P.kneeL);
  cy(0.052, 0.056, 0.14, 6, leather, 0, -0.15, 0, P.kneeR);

  // rig : tir à l'arc générique + pan du foulard animé
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    scarfTail.rotation.x = 1.0 + (moving ? 0.3 : 0) + Math.sin(time * 2.3 + e.id) * 0.12;
    scarfTail.rotation.z = Math.sin(time * 1.7 + e.id) * 0.08;
  }
  return { group: built.group, parts: { ...P, scarfTail }, rig: { animate } };
}

// =====================================================================
// E14 — Éclaireur à cheval (cavalry, range 1.8 slash, radius 0.6).
// Patron knight.js ALLEGE : cheval clair sans barding, tapis de selle rouge
// au soleil doré + glands, cavalier lamellaire sombre, cape rouge, bandeau à
// rubans, sabre court en main (slash cohérent stats), arc court sanglé au dos,
// lunette d'éclaireur à la ceinture. Galop indexé sur la distance.
// =====================================================================
export function buildHorseScout(ctx) {
  const { mat, pal } = ctx;
  const coat = mat(HORSE_COAT, { roughness: 0.85 });
  const mane = mat(HORSE_MANE, { roughness: 0.95 });
  const hair = mat(HAIR, { roughness: 0.95 });
  const steelDark = mat(STEEL_DARK, { metalness: 0.8, roughness: 0.45 });
  const steelDarker = mat(STEEL_DARKER, { metalness: 0.8, roughness: 0.5 });
  const bladeMat = mat(0xd8dce2, { metalness: 1, roughness: 0.25 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const goldDark = mat(GOLD_DARK, { metalness: 0.9, roughness: 0.45 });
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const lacquerDark = mat(CLOTH_DARK, { roughness: 0.95 });
  const capeMat = mat(LACQUER, { roughness: 0.92, side: THREE.DoubleSide });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const skin = mat(SKIN, { roughness: 0.85 });
  const wood = mat((pal && pal.wood) || 0x6b4f2e, { roughness: 0.9 });
  const stringMat = mat(0xd8c8a0, { roughness: 0.8 });

  const root = new THREE.Group();

  // ================= CHEVAL léger (sans barding) =================
  const horse = grp(0, 0, 0, root);
  const body = grp(0, 0.62, 0, horse);                          // pivot garrot (bob/tangage)
  bx(0.30, 0.30, 0.26, coat, 0, 0, 0.24, body);                 // poitrail
  bx(0.27, 0.27, 0.42, coat, 0, -0.01, -0.02, body);            // barillet
  bx(0.30, 0.28, 0.24, coat, 0, 0.01, -0.30, body);             // arrière-main
  sp(0.15, coat, 0, 0.02, 0.34, body);
  sp(0.15, coat, 0, 0.03, -0.36, body);
  const neck = grp(0, 0.12, 0.32, body);
  neck.rotation.x = -0.55;
  bx(0.13, 0.34, 0.15, coat, 0, 0.15, 0.03, neck);
  bx(0.045, 0.30, 0.05, mane, 0, 0.18, -0.055, neck);           // crinière
  const headH = grp(0, 0.32, 0.07, neck);
  bx(0.11, 0.13, 0.21, coat, 0, 0, 0.07, headH);                // crâne
  bx(0.09, 0.09, 0.13, coat, 0, -0.035, 0.21, headH);           // chanfrein
  cn(0.03, 0.08, 5, coat, -0.045, 0.09, 0.0, headH);            // oreilles
  cn(0.03, 0.08, 5, coat, 0.045, 0.09, 0.0, headH);
  bx(0.12, 0.02, 0.03, leather, 0, -0.02, 0.14, headH);         // bride
  sp(0.012, hair, -0.05, 0.02, 0.14, headH, 6);                 // yeux
  sp(0.012, hair, 0.05, 0.02, 0.14, headH, 6);
  const tail = grp(0, 0.09, -0.42, body);                       // queue (pivot)
  tail.rotation.x = 0.55;
  cn(0.045, 0.30, 5, mane, 0, -0.14, 0, tail);

  // tapis de selle ROUGE au soleil doré + liserés or + glands (E14)
  const saddle = grp(0, 0.17, 0.0, body);
  bx(0.32, 0.025, 0.30, lacquerDark, 0, 0, 0, saddle);
  bx(0.24, 0.06, 0.24, leather, 0, 0.045, 0, saddle);           // siège cuir
  bx(0.09, 0.08, 0.05, leather, 0, 0.09, 0.11, saddle);         // pommeau
  const panelL = bx(0.02, 0.26, 0.44, lacquer, -0.155, -0.09, -0.04, saddle);
  panelL.rotation.z = 0.12;
  const panelR = bx(0.02, 0.26, 0.44, lacquer, 0.155, -0.09, -0.04, saddle);
  panelR.rotation.z = -0.12;
  bx(0.28, 0.24, 0.02, lacquer, 0, -0.09, -0.27, saddle);       // pan arrière
  bx(0.025, 0.022, 0.44, gold, -0.17, -0.21, -0.04, saddle);    // liserés or
  bx(0.025, 0.022, 0.44, gold, 0.17, -0.21, -0.04, saddle);
  bx(0.28, 0.022, 0.025, gold, 0, -0.20, -0.275, saddle);
  sunEmblem(saddle, gold, -0.168, -0.08, 0.06, 0.035, 6).rotation.y = -Math.PI / 2;
  sunEmblem(saddle, gold, 0.168, -0.08, 0.06, 0.035, 6).rotation.y = Math.PI / 2;
  sunEmblem(saddle, gold, 0, -0.08, -0.282, 0.04, 6).rotation.y = Math.PI;
  // glands rouges pendants (pivots animés)
  function tassel(x, z) {
    const p = grp(x, -0.22, z, saddle);
    cy(0.004, 0.004, 0.06, 4, gold, 0, -0.03, 0, p);
    const t = cn(0.018, 0.07, 5, lacquer, 0, -0.09, 0, p);
    t.rotation.x = Math.PI;
    return p;
  }
  const tasselL = tassel(-0.14, -0.26);
  const tasselR = tassel(0.14, -0.26);

  // jambes du cheval : pivot épaule/hanche + genou articulé
  function horseLeg(x, z) {
    const hip = grp(x, 0.60, z, horse);
    bx(0.08, 0.30, 0.10, coat, 0, -0.15, 0, hip);
    const knee = grp(0, -0.30, 0, hip);
    bx(0.065, 0.22, 0.075, coat, 0, -0.11, 0, knee);
    bx(0.075, 0.055, 0.09, hair, 0, -0.245, 0.01, knee);        // sabot
    return { hip, knee };
  }
  const legFL = horseLeg(-0.12, 0.26);
  const legFR = horseLeg(0.12, 0.26);
  const legBL = horseLeg(-0.13, -0.28);
  const legBR = horseLeg(0.13, -0.28);

  // ================= CAVALIER (allégé, E14) =================
  const rider = grp(0, 0.80, 0.0, root);
  bx(0.18, 0.10, 0.15, steelDarker, 0, 0.03, 0, rider);         // bassin
  const torso = grp(0, 0.09, 0, rider);
  torso.rotation.x = 0.14;
  bx(0.24, 0.22, 0.16, steelDark, 0, 0.14, 0, torso);           // cuirasse lamellaire
  for (let i = 0; i < 3; i++) {                                  // bandes + laçages rouges
    bx(0.245, 0.04, 0.165, i % 2 ? steelDarker : steelDark, 0, 0.07 + i * 0.055, 0, torso);
  }
  bx(0.02, 0.20, 0.17, lacquer, -0.11, 0.14, 0, torso);
  bx(0.02, 0.20, 0.17, lacquer, 0.11, 0.14, 0, torso);
  sunEmblem(torso, gold, 0, 0.15, 0.085, 0.03, 6);              // soleil du plastron (E14)
  sp(0.07, steelDark, -0.14, 0.24, 0, torso);                   // épaules
  sp(0.07, steelDark, 0.14, 0.24, 0, torso);
  // tête : peau, chignon, bandeau rouge à rubans flottants (E14)
  const headR = grp(0, 0.30, 0, torso);
  sp(0.095, skin, 0, 0.07, 0, headR);
  bx(0.08, 0.08, 0.08, skin, 0, 0.02, 0.055, headR);
  sp(0.012, hair, -0.035, 0.08, 0.085, headR, 6);
  sp(0.012, hair, 0.035, 0.08, 0.085, headR, 6);
  topknot(headR, hair, 0.07, 0.095);
  cy(0.10, 0.10, 0.03, 8, lacquer, 0, 0.115, 0, headR);         // bandeau
  const ribbonL = grp(-0.04, 0.13, -0.07, headR);
  bx(0.022, 0.26, 0.008, lacquer, 0, -0.12, -0.03, ribbonL);
  const ribbonR = grp(0.04, 0.13, -0.07, headR);
  bx(0.022, 0.24, 0.008, lacquer, 0, -0.11, -0.03, ribbonR);
  ribbonL.rotation.x = 1.1;
  ribbonR.rotation.x = 1.25;
  // bras G : rênes tendues vers l'avant-bas
  const armL = grp(-0.16, 0.20, 0, torso);
  bx(0.06, 0.17, 0.07, steelDark, 0, -0.08, 0, armL);
  const elbowL = grp(0, -0.17, 0, armL);
  elbowL.rotation.x = -0.9;
  bx(0.05, 0.15, 0.06, steelDarker, 0, -0.07, 0, elbowL);
  // bras R : SABRE COURT (dao) — lame le long de -Y (prolongement naturel
  // de l'avant-bras au repos) ; pivot poignet = parts.weapon
  const armR = grp(0.16, 0.20, 0, torso);
  bx(0.06, 0.17, 0.07, steelDark, 0, -0.08, 0, armR);
  const elbowR = grp(0, -0.17, 0, armR);
  elbowR.rotation.x = -0.45;
  bx(0.05, 0.15, 0.06, steelDarker, 0, -0.07, 0, elbowR);
  const weapon = grp(0, -0.15, 0, elbowR);
  cy(0.013, 0.013, 0.14, 6, leather, 0, 0, 0, weapon);          // poignée
  sp(0.016, goldDark, 0, 0.08, 0, weapon, 6);                   // pommeau
  cy(0.035, 0.035, 0.012, 8, goldDark, 0, -0.08, 0, weapon);    // garde
  const bl1 = tube(0, -0.09, 0, 0, -0.30, 0.02, 0.010, bladeMat, weapon);
  bl1.scale.x = 0.5;
  const bl2 = tube(0, -0.30, 0.02, 0, -0.46, 0.06, 0.009, bladeMat, weapon);
  bl2.scale.x = 0.5;
  const tip = cn(0.009, 0.05, 4, bladeMat, 0, -0.49, 0.075, weapon);
  tip.rotation.x = -0.6;
  tip.scale.x = 0.5;
  // cape rouge (E14) — pivot aux épaules, animée
  const cape = grp(0, 0.24, -0.09, torso);
  cape.rotation.x = 0.25;
  bx(0.28, 0.42, 0.015, capeMat, 0, -0.21, -0.02, cape);
  bx(0.29, 0.022, 0.02, gold, 0, -0.41, -0.02, cape);           // liseré or
  // ARC COURT sanglé en diagonale dans le dos + carquois court à la hanche
  const bowBack = grp(0, 0.16, -0.10, torso);
  bowBack.rotation.z = 0.5;
  bowBack.rotation.x = -0.15;
  tube(0, -0.22, 0, 0, 0.0, 0.05, 0.012, wood, bowBack);
  tube(0, 0.0, 0.05, 0, 0.22, 0, 0.012, wood, bowBack);
  cy(0.004, 0.004, 0.44, 4, stringMat, 0, 0, 0.02, bowBack);
  const quiver = grp(-0.13, 0.02, -0.06, torso);
  quiver.rotation.z = 0.4;
  cy(0.035, 0.03, 0.20, 6, leather, 0, 0, 0, quiver);
  for (let i = 0; i < 2; i++) {
    cy(0.005, 0.005, 0.14, 4, wood, (i - 0.5) * 0.015, 0.14, 0, quiver);
  }
  // lunette d'éclaireur à la ceinture (E14)
  const spy = cy(0.014, 0.014, 0.16, 6, hair, 0.10, 0.02, 0.09, torso);
  spy.rotation.z = Math.PI / 2;
  spy.rotation.y = 0.3;
  // jambes à califourchon
  function riderLeg(side) {
    const thigh = grp(side * 0.10, 0.0, 0.02, rider);
    thigh.rotation.z = side * 0.55;
    thigh.rotation.x = -0.75;
    bx(0.07, 0.18, 0.08, steelDarker, 0, -0.09, 0, thigh);
    const knee = grp(0, -0.18, 0, thigh);
    knee.rotation.x = 1.0;
    bx(0.06, 0.16, 0.07, steelDark, 0, -0.08, 0, knee);
    bx(0.07, 0.05, 0.13, leather, 0, -0.18, 0.035, knee);       // botte dans l'étrier
    return { thigh, knee };
  }
  riderLeg(-1);
  riderLeg(1);

  // ---------- parts exposées (contrat entities.js / intégrateur) ----------
  const parts = {
    legFL: legFL.hip, legFR: legFR.hip, legBL: legBL.hip, legBR: legBR.hip,
    weapon, armR, torso, head: headR, cape, ribbonL, ribbonR,
  };

  // ---------- animation : galop indexé sur la DISTANCE (pattern knight.js) ----------
  const STRIDE = 4.6; // mètres monde par cycle de galop (post-échelle)
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._horseScout || (rec._horseScout = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0,
    });
    const px = rec.group.position.x, pz = rec.group.position.z;
    const dist = Math.hypot(px - st.lx, pz - st.lz);
    st.lx = px; st.lz = pz;
    const inst = dt > 0 ? dist / dt : 0;
    st.spd += (inst - st.spd) * Math.min(1, dt * 6);
    const speedN = Math.min(1.4, st.spd / 5.6);                 // speed 5.6 (empire.json)
    if (moving && dist > 1e-5) st.phase = (st.phase + dist / STRIDE) % 1;
    st.blend += ((moving ? 1 : 0) - st.blend) * Math.min(1, dt * 8);
    const b = st.blend;
    const p = st.phase * Math.PI * 2;

    // galop transverse simplifié : paires diagonales décalées d'un demi-cycle
    const sA = Math.sin(p) * 0.8 * b;
    const sB = Math.sin(p + Math.PI) * 0.8 * b;
    legFL.hip.rotation.x = sA;
    legBR.hip.rotation.x = sA * 0.9;
    legFR.hip.rotation.x = sB;
    legBL.hip.rotation.x = sB * 0.9;
    legFL.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 1.0 * b;
    legBR.knee.rotation.x = Math.max(0, Math.sin(p + 1.3)) * 0.9 * b;
    legFR.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 1.0 * b;
    legBL.knee.rotation.x = Math.max(0, Math.sin(p + Math.PI + 1.3)) * 0.9 * b;

    const bob = Math.abs(Math.sin(p)) * 0.05 * b;
    body.position.y = 0.62 + bob + (moving ? 0 : Math.sin(time * 1.6 + e.id) * 0.008);
    body.rotation.x = Math.sin(p * 2) * 0.05 * b + speedN * 0.05;
    neck.rotation.x = -0.55 + Math.sin(p + 0.6) * 0.10 * b - speedN * 0.08;
    headH.rotation.x = Math.sin(p + 1.0) * 0.06 * b;
    tail.rotation.z = Math.sin(time * 2.2 + e.id) * 0.15 + Math.sin(p) * 0.12 * b;
    tail.rotation.x = 0.55 + speedN * 0.25;

    // cavalier lié à la selle, cape et rubans flottants (E14)
    rider.position.y = 0.80 + bob * 0.55;
    torso.rotation.x = 0.14 + speedN * 0.18 + Math.sin(p + 0.4) * 0.05 * b;
    torso.rotation.y = Math.sin(p) * 0.05 * b;
    cape.rotation.x = 0.25 + speedN * 0.45 + Math.sin(p + 0.8) * 0.12 * b
      + Math.sin(time * 3.0 + e.id) * 0.04;
    ribbonL.rotation.x = 1.1 + speedN * 0.5 + Math.sin(time * 3.1 + e.id) * 0.12;
    ribbonR.rotation.x = 1.25 + speedN * 0.5 + Math.sin(time * 2.7 + e.id + 1) * 0.12;
    tasselL.rotation.z = Math.sin(time * 2.5 + e.id) * 0.2 + Math.sin(p) * 0.15 * b;
    tasselR.rotation.z = Math.sin(time * 2.5 + e.id + 2) * 0.2 - Math.sin(p) * 0.15 * b;

    // attaque : coup de sabre (slash, range 1.8) — bras lever, poignet fouetté,
    // torsion du buste, léger cabrage (sans retarder la sim)
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      armR.rotation.x = -s * 1.5;
      armR.rotation.z = -s * 0.25;
      weapon.rotation.x = -s * 1.3;
      torso.rotation.y += s * 0.4;
      body.rotation.x -= s * 0.08;
      neck.rotation.x -= s * 0.12;
    } else {
      armR.rotation.x *= 0.85;
      armR.rotation.z *= 0.85;
      weapon.rotation.x *= 0.85;
    }
  }

  return { group: root, parts, rig: { animate } };
}

// =====================================================================
// E15 — Ingénieur (worker, range 1.6, radius 0.4). Maillet + instruments.
// =====================================================================
export function buildEngineer(ctx) {
  const { mat, pal } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: WORK, clothDark: WORK_DARK,
    metal: GOLD_DARK, metalDark: 0x8a6a2a,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  const hair = mat(HAIR, { roughness: 0.95 });
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const goldDark = mat(GOLD_DARK, { metalness: 0.9, roughness: 0.45 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const wood = mat((pal && pal.wood) || 0x6b4f2e, { roughness: 0.9 });
  const woodDark = mat((pal && pal.woodDark) || 0x5a2a20, { roughness: 0.9 });
  const iron = mat(0x6a6a70, { metalness: 0.7, roughness: 0.5 });
  const paper = mat(PAPER, { roughness: 0.85 });
  const ink = mat(0x3a4a6a, { roughness: 0.9 });

  topknot(P.head, hair);                                        // chignon (E15)

  // robe rouge de travail : pans latéraux + dos, liserés dorés (E15)
  bx(0.02, 0.34, 0.20, lacquer, -0.16, -0.14, 0, P.torso);
  bx(0.02, 0.34, 0.20, lacquer, 0.16, -0.14, 0, P.torso);
  bx(0.30, 0.34, 0.02, lacquer, 0, -0.14, -0.10, P.torso);
  bx(0.025, 0.025, 0.21, gold, -0.16, -0.31, 0, P.torso);
  bx(0.025, 0.025, 0.21, gold, 0.16, -0.31, 0, P.torso);
  bx(0.31, 0.025, 0.025, gold, 0, -0.31, -0.10, P.torso);
  // tablier sombre au soleil doré (E15)
  bx(0.24, 0.30, 0.02, woodDark, 0, -0.13, 0.105, P.torso);
  sunEmblem(P.torso, gold, 0, -0.10, 0.118, 0.035, 6);
  // équerre dorée pendue au belt (instrument de mesure, E15)
  const sq = grp(-0.09, -0.04, 0.12, P.torso);
  bx(0.07, 0.012, 0.008, gold, 0.025, -0.03, 0, sq);
  bx(0.012, 0.07, 0.008, gold, -0.005, 0.005, 0, sq);
  tube(-0.005, 0.04, 0, 0.06, -0.036, 0, 0.005, goldDark, sq);
  // seau en bois à la hanche droite (E15)
  const bucket = grp(0.17, -0.02, 0.02, P.torso);
  cy(0.055, 0.045, 0.12, 8, wood, 0, -0.06, 0, bucket);
  cy(0.058, 0.058, 0.015, 8, iron, 0, 0.0, 0, bucket);

  // MAILLET (outil visible) : manche + grosse tête au sommet (+Y), porté
  // sur l'épaule droite tête haute derrière (E15).
  const mallet = grp(0, 0, 0, P.handR);
  cy(0.018, 0.018, 0.95, 5, wood, 0, 0.10, 0, mallet);          // manche (-0.375..0.575)
  cy(0.021, 0.021, 0.12, 5, leather, 0, 0.0, 0, mallet);        // prise cuir
  bx(0.16, 0.13, 0.13, wood, 0, 0.60, 0, mallet);               // tête
  bx(0.17, 0.03, 0.14, iron, 0, 0.545, 0, mallet);              // frettes fer
  bx(0.17, 0.03, 0.14, iron, 0, 0.655, 0, mallet);

  // plan déplié dans la main gauche (E15) : rouleau + feuille + traits
  const plan = grp(0, 0, 0, P.handL);
  const roll = cy(0.02, 0.02, 0.22, 6, paper, 0, 0, 0, plan);
  roll.rotation.z = Math.PI / 2;
  const sheet = bx(0.14, 0.10, 0.006, paper, 0.02, -0.03, 0.03, plan);
  sheet.rotation.x = -0.4;
  for (let i = 0; i < 3; i++) {
    const line = bx(0.10, 0.005, 0.002, ink, 0.02, -0.055 + i * 0.022, 0.045 + i * 0.008, plan);
    line.rotation.x = -0.4;
  }

  const rig = makeArmedRig(built, {
    weapon: mallet,
    stateKey: '_empEngineer',
    rest: { shX: -0.50, shZ: 0.12, elX: -0.90, tilt: -0.80 },
    carry: { shX: -0.40, shZ: 0.12, elX: -0.85, tilt: -0.95 },
    attack: { shDelta: 0.90, elDelta: 0.30, tiltDelta: 2.00, torsoX: 0.15, torsoY: 0.08 },
    extra: (rec, e, dt, time, moving, attacking, s) => {
      // bras gauche : plan tenu devant la taille (pose fixe + respiration)
      P.armL.rotation.x = -0.45 + Math.sin(time * 1.6 + e.id) * 0.03 - s * 0.15;
      P.armL.rotation.z = 0.12;
      P.elbowL.rotation.x = -0.95;
      bucket.rotation.z = Math.sin(time * 2.0 + e.id) * 0.06 + s * 0.15;
    },
  });
  return { group: built.group, parts: { ...P, weapon: mallet, plan }, rig };
}

// =====================================================================
// E18 — Mandarin, commandant (hero/elite, range 2.0 slash, radius 0.55).
// Chapeau à ailes rigides, robe de cérémonie, éventail de commande (arme),
// rouleau à la main gauche, épée au fourreau à la hanche (stats slash).
// =====================================================================
export function buildMandarin(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: LACQUER, clothDark: CLOTH_DARK,
    metal: GOLD, metalDark: GOLD_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  const hair = mat(HAIR, { roughness: 0.95 });
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const goldDark = mat(GOLD_DARK, { metalness: 0.9, roughness: 0.45 });
  const black = mat(LACQUER_BLACK, { roughness: 0.55, metalness: 0.35 });
  const paper = mat(PAPER, { roughness: 0.85 });
  const jade = mat(JADE, { roughness: 0.4, metalness: 0.1 });
  const dark = mat(DARKER, { roughness: 0.95 });

  // ---- chapeau noir à AILES RIGIDES (silhouette de commandement, E18) ----
  cy(0.105, 0.115, 0.10, 8, black, 0, 0.16, 0, P.head);         // calotte
  const dome = sp(0.09, black, 0, 0.21, 0, P.head);
  dome.scale.y = 0.6;
  cy(0.108, 0.108, 0.02, 8, gold, 0, 0.115, 0, P.head);         // bande dorée
  bx(0.30, 0.022, 0.035, black, -0.21, 0.17, 0, P.head);        // aile gauche
  bx(0.30, 0.022, 0.035, black, 0.21, 0.17, 0, P.head);         // aile droite
  bx(0.025, 0.026, 0.04, gold, -0.355, 0.17, 0, P.head);        // embouts dorés
  bx(0.025, 0.026, 0.04, gold, 0.355, 0.17, 0, P.head);
  // face : moustache + bouc (E18)
  bx(0.06, 0.012, 0.02, hair, 0, 0.045, 0.105, P.head);
  const goatee = cn(0.02, 0.06, 5, hair, 0, -0.03, 0.10, P.head);
  goatee.rotation.x = Math.PI;

  // ---- robe de cérémonie : manches larges + jupes longues laque/or ----
  bx(0.11, 0.14, 0.13, lacquer, 0, -0.08, 0, P.armL);           // manche large G
  bx(0.11, 0.14, 0.13, lacquer, 0, -0.08, 0, P.armR);           // manche large R
  cy(0.045, 0.05, 0.05, 6, gold, 0, -0.15, 0, P.elbowL);        // manchettes dorées
  cy(0.045, 0.05, 0.05, 6, gold, 0, -0.15, 0, P.elbowR);
  bx(0.30, 0.36, 0.02, lacquer, 0, -0.16, 0.10, P.torso);       // pan avant
  bx(0.30, 0.36, 0.02, lacquer, 0, -0.16, -0.10, P.torso);      // pan arrière
  bx(0.02, 0.36, 0.18, lacquer, -0.155, -0.16, 0, P.torso);     // pans latéraux
  bx(0.02, 0.36, 0.18, lacquer, 0.155, -0.16, 0, P.torso);
  bx(0.31, 0.03, 0.025, gold, 0, -0.335, 0.10, P.torso);        // ourlets dorés
  bx(0.31, 0.03, 0.025, gold, 0, -0.335, -0.10, P.torso);
  bx(0.025, 0.03, 0.19, gold, -0.155, -0.335, 0, P.torso);
  bx(0.025, 0.03, 0.19, gold, 0.155, -0.335, 0, P.torso);
  for (const cx of [-0.09, 0, 0.09]) {                           // nuages dorés de l'ourlet
    const bump = sp(0.022, gold, cx, -0.30, 0.112, P.torso);
    bump.scale.y = 0.6;
  }
  sunEmblem(P.torso, gold, 0, 0.20, 0.10, 0.04, 6);             // soleil du plastron
  // pendentif de jade (E18)
  cy(0.004, 0.004, 0.10, 4, dark, 0.06, -0.02, 0.11, P.torso);
  sp(0.022, jade, 0.06, -0.08, 0.11, P.torso, 6);
  // épée au fourreau à la hanche gauche (stats slash, E18)
  const sheath = grp(-0.17, 0.0, 0.0, P.torso);
  sheath.rotation.z = 0.5;
  bx(0.03, 0.42, 0.05, black, 0, -0.18, 0, sheath);
  bx(0.06, 0.015, 0.06, gold, 0, 0.03, 0, sheath);
  cy(0.012, 0.012, 0.10, 5, dark, 0, 0.09, 0, sheath);

  // ---- ÉVENTAIL de commande (arme, main droite) : disque papier + nervures
  // dorées + soleil rouge ; pivot poignet = parts.weapon ----
  const fan = grp(0, 0, 0, P.handR);
  cy(0.012, 0.012, 0.08, 5, dark, 0, -0.02, 0, fan);            // poignée
  sp(0.015, gold, 0, -0.07, 0, fan, 6);                         // pommeau doré
  const fanHead = grp(0, 0, 0, fan);                            // tête (flottement animée)
  const disk = cy(0.15, 0.15, 0.008, 12, paper, 0, 0.10, 0, fanHead);
  disk.rotation.x = Math.PI / 2;                                // disque face +Z
  for (let i = -2; i <= 2; i++) {                               // nervures dorées
    const ribPivot = grp(0, 0, 0.006, fanHead);
    ribPivot.rotation.z = i * 0.30;
    bx(0.005, 0.14, 0.004, goldDark, 0, 0.07, 0, ribPivot);
  }
  const fanSun = sp(0.025, lacquer, 0, 0.10, 0.008, fanHead, 8);
  fanSun.scale.z = 0.3;

  // rouleau de registres dans la main gauche (E18)
  const scroll = grp(0, 0, 0, P.handL);
  const roll = cy(0.018, 0.018, 0.20, 6, paper, 0, 0, 0, scroll);
  roll.rotation.z = Math.PI / 2;
  bx(0.025, 0.025, 0.05, lacquer, 0, 0, 0, scroll);             // lien rouge

  const rig = makeArmedRig(built, {
    weapon: fan,
    stateKey: '_empMandarin',
    rest: { shX: -0.75, shZ: 0.08, elX: -1.05, tilt: -0.30 },
    carry: { shX: -0.55, shZ: 0.08, elX: -0.95, tilt: -0.15 },
    attack: { shDelta: 0.90, shZDelta: 0.60, elDelta: 0.25, tiltDelta: 0.80, torsoY: 0.45, torsoX: 0.08 },
    extra: (rec, e, dt, time, moving, attacking, s) => {
      // bras gauche : rouleau tenu devant la taille
      P.armL.rotation.x = -0.30 + Math.sin(time * 1.6 + e.id) * 0.03;
      P.armL.rotation.z = 0.10;
      P.elbowL.rotation.x = -0.85;
      // éventail : léger flottement au repos, fouetté pendant la coupe
      fanHead.rotation.z = Math.sin(time * 1.8 + e.id) * 0.05 + s * 0.25;
    },
  });
  return { group: built.group, parts: { ...P, weapon: fan, fanHead, scroll }, rig };
}

// =====================================================================
// E19 — Chu Ko Nu (elite/ranged, range 13, projectile bolt, radius 0.45).
// ARBALÈTE À RÉPÉTITION : magasin de carreaux visible au-dessus de l'arme,
// manivelle de recharge animée, tir en rafale (attackRate 1.5).
// =====================================================================
export function buildChuKoNu(ctx) {
  const { mat, pal } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: LACQUER, clothDark: CLOTH_DARK,
    metal: STEEL_DARK, metalDark: STEEL_DARKER,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: true,               // lamellaire sombre (E19)
  });
  const P = built.parts;
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const steelDark = mat(STEEL_DARK, { metalness: 0.8, roughness: 0.45 });
  const steelDarker = mat(STEEL_DARKER, { metalness: 0.8, roughness: 0.5 });
  const wood = mat((pal && pal.wood) || 0x6b4f2e, { roughness: 0.9 });
  const woodDark = mat((pal && pal.woodDark) || 0x5a2a20, { roughness: 0.9 });
  const iron = mat(0x6a6a70, { metalness: 0.7, roughness: 0.5 });
  const stringMat = mat(0xd8c8a0, { roughness: 0.8 });

  // ---- casque sombre à crinière rouge (E19) ----
  const bowl = sp(0.115, steelDarker, 0, 0.13, -0.02, P.head);
  bowl.scale.y = 0.8;
  cy(0.13, 0.14, 0.03, 8, steelDark, 0, 0.10, 0, P.head);       // bourrelet
  const neckGuard = bx(0.16, 0.05, 0.04, steelDark, 0, 0.06, -0.09, P.head);
  neckGuard.rotation.x = 0.3;
  cy(0.02, 0.025, 0.04, 6, gold, 0, 0.21, -0.02, P.head);       // douille dorée
  const plume = cn(0.035, 0.22, 6, lacquer, 0, 0.30, -0.05, P.head);
  plume.rotation.x = -0.5;                                      // crinière rouge couchée
  const plume2 = cn(0.02, 0.14, 5, lacquer, 0, 0.26, -0.14, P.head);
  plume2.rotation.x = -1.0;
  // soleil doré au plastron + jupe rouge à liserés dorés (E19)
  sunEmblem(P.torso, gold, 0, 0.20, 0.105, 0.035, 6);
  bx(0.26, 0.22, 0.02, lacquer, 0, -0.10, 0.10, P.torso);
  bx(0.26, 0.22, 0.02, lacquer, 0, -0.10, -0.10, P.torso);
  bx(0.02, 0.22, 0.16, lacquer, -0.15, -0.10, 0, P.torso);
  bx(0.02, 0.22, 0.16, lacquer, 0.15, -0.10, 0, P.torso);
  bx(0.27, 0.022, 0.025, gold, 0, -0.21, 0.10, P.torso);
  bx(0.27, 0.022, 0.025, gold, 0, -0.21, -0.10, P.torso);
  bx(0.025, 0.022, 0.17, gold, -0.15, -0.21, 0, P.torso);
  bx(0.025, 0.022, 0.17, gold, 0.15, -0.21, 0, P.torso);
  // bracelets sombres
  cy(0.045, 0.05, 0.10, 6, steelDark, 0, -0.09, 0, P.elbowL);
  cy(0.045, 0.05, 0.10, 6, steelDark, 0, -0.09, 0, P.elbowR);

  // ---- CHU KO NU (arme, pivot poignet droit) : crosse le long de +Z ----
  const xbow = grp(0, 0, 0, P.handR);
  bx(0.045, 0.055, 0.50, wood, 0, 0.0, 0.14, xbow);             // crosse (-0.11..0.39)
  const grip = bx(0.035, 0.10, 0.04, woodDark, 0, -0.07, -0.02, xbow);
  grip.rotation.x = -0.25;                                      // poignée pistolet
  bx(0.05, 0.02, 0.06, iron, 0, -0.035, 0.06, xbow);            // pontet
  // branches d'arc courbées vers l'avant + corde
  tube(-0.20, 0, 0.34, 0, 0, 0.42, 0.012, wood, xbow);
  tube(0, 0, 0.42, 0.20, 0, 0.34, 0.012, wood, xbow);
  bx(0.02, 0.02, 0.03, iron, -0.20, 0, 0.34, xbow);             // embouts
  bx(0.02, 0.02, 0.03, iron, 0.20, 0, 0.34, xbow);
  const string = cy(0.004, 0.004, 0.40, 4, stringMat, 0, 0, 0.35, xbow);
  string.rotation.z = Math.PI / 2;
  // MAGASIN de carreaux visible AU-DESSUS de l'arme (identité clé, E19)
  bx(0.06, 0.09, 0.15, woodDark, 0, 0.075, 0.08, xbow);         // caisse
  bx(0.065, 0.015, 0.16, wood, 0, 0.125, 0.08, xbow);           // couvercle
  for (let i = 0; i < 5; i++) {                                  // 5 carreaux visibles
    const z = 0.02 + i * 0.03;
    const bolt = cy(0.005, 0.005, 0.10, 4, wood, 0, 0.17, z, xbow);
    bolt.rotation.x = 0.35;
    const fl = bx(0.018, 0.03, 0.006, lacquer, 0, 0.215, z - 0.017, xbow);
    fl.rotation.x = 0.35;
  }
  // manivelle de recharge à l'arrière (animée pendant le tir en rafale)
  const lever = grp(0, -0.04, -0.10, xbow);
  bx(0.02, 0.02, 0.14, iron, 0, 0, -0.06, lever);
  sp(0.015, iron, 0, 0, -0.13, lever, 6);

  // ---- rig dédié : visée à deux mains à l'arrêt, porté bas en marche,
  // tir en rafale (recul + manivelle + vibration rapide) ----
  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec._chuKoNu || (rec._chuKoNu = { aim: 1 });
    const aimTarget = moving ? 0 : 1;
    st.aim += (aimTarget - st.aim) * Math.min(1, dt * 6);
    const a = st.aim;
    let kick = 0, crank = 0;
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      kick = Math.sin(k * Math.PI);
      crank = Math.sin(k * Math.PI * 3);                        // 3 tours de manivelle/tir
      P.torso.rotation.x -= kick * 0.05;
    }
    const shX = -0.55 - 0.40 * a + kick * 0.15;
    const elX = -0.70 + 0.25 * a;
    P.armR.rotation.x = shX;
    P.armR.rotation.z = 0.05;
    P.elbowR.rotation.x = elX;
    P.armL.rotation.x = -0.75 - 0.40 * a + kick * 0.10;         // bras gauche : support avant
    P.armL.rotation.z = 0.10 + 0.30 * a;
    P.elbowL.rotation.x = -0.75 + 0.20 * a;
    // compensation de chaîne : crosse horizontale monde en visée (tilt 0),
    // baissée en port (tilt 0.5), relèvement au tir (kick)
    const tilt = 0.5 * (1 - a) + kick * 0.16;
    xbow.rotation.x = -(shX + elX + P.handR.rotation.x) + tilt;
    xbow.rotation.z = -0.05;
    xbow.position.x = Math.sin(time * 45 + e.id) * 0.004 * kick; // vibration de rafale
    lever.rotation.x = crank * 0.7;
  }
  return { group: built.group, parts: { ...P, weapon: xbow, lever }, rig: { animate } };
}

// =====================================================================
// E21 — Samouraï (elite, range 2.0 slash, radius 0.5). Tête nue (chignon +
// rubans rouges), lamellaire sombre lacé rouge, soleil doré, épaulière dorée
// dragon, cape rouge, KATANA à lame courbe (add-on custom, pas le 'sword').
// =====================================================================
export function buildSamurai(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: DARK_CLOTH, clothDark: DARKER,
    metal: STEEL_DARK, metalDark: STEEL_DARKER,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  const hair = mat(HAIR, { roughness: 0.95 });
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const goldDark = mat(GOLD_DARK, { metalness: 0.9, roughness: 0.45 });
  const steelDark = mat(STEEL_DARK, { metalness: 0.8, roughness: 0.45 });
  const steelDarker = mat(STEEL_DARKER, { metalness: 0.8, roughness: 0.5 });
  const bladeMat = mat(0xd8dce2, { metalness: 1, roughness: 0.25 });
  const capeMat = mat(LACQUER, { roughness: 0.92, side: THREE.DoubleSide });

  // ---- tête NUE : chignon + rubans rouges flottants (E21) ----
  topknot(P.head, hair);
  const ribbonL = grp(-0.03, 0.17, -0.08, P.head);
  bx(0.022, 0.28, 0.008, lacquer, 0, -0.13, -0.03, ribbonL);
  const ribbonR = grp(0.03, 0.17, -0.08, P.head);
  bx(0.022, 0.24, 0.008, lacquer, 0, -0.11, -0.03, ribbonR);
  ribbonL.rotation.x = 1.15;
  ribbonR.rotation.x = 1.3;
  // face sévère : sourcils froncés + moustache fine
  const browL = bx(0.032, 0.01, 0.012, hair, -0.042, 0.108, 0.10, P.head);
  browL.rotation.z = -0.25;
  const browR = bx(0.032, 0.01, 0.012, hair, 0.042, 0.108, 0.10, P.head);
  browR.rotation.z = 0.25;
  bx(0.05, 0.010, 0.015, hair, 0, 0.045, 0.105, P.head);

  // ---- cuirasse lamellaire sombre lacé rouge + soleil doré (E21) ----
  for (let i = 0; i < 4; i++) {
    bx(0.315, 0.05, 0.20, i % 2 ? steelDark : steelDarker, 0, 0.10 + i * 0.06, 0, P.torso);
  }
  bx(0.02, 0.24, 0.205, lacquer, -0.14, 0.19, 0, P.torso);      // laçages rouges
  bx(0.02, 0.24, 0.205, lacquer, 0.14, 0.19, 0, P.torso);
  sunEmblem(P.torso, gold, 0, 0.20, 0.105, 0.04, 6);
  sp(0.014, lacquer, 0, 0.20, 0.112, P.torso, 6);               // cœur rouge du soleil
  // épaulière dorée « dragon » à droite, plus sombre à gauche (E21)
  const pauldronR = grp(0.205, 0.335, 0, P.torso);
  const domeR = sp(0.09, gold, 0, 0, 0, pauldronR);
  domeR.scale.set(1, 0.7, 1.1);
  const lameR = bx(0.12, 0.026, 0.16, goldDark, 0.03, -0.055, 0, pauldronR);
  lameR.rotation.z = -0.35;
  bx(0.05, 0.04, 0.06, gold, 0, 0.07, 0.02, pauldronR);         // tête de dragon
  bx(0.03, 0.02, 0.03, goldDark, 0, 0.065, 0.06, pauldronR);    // museau
  cn(0.010, 0.03, 4, goldDark, -0.018, 0.10, 0.0, pauldronR);   // cornes
  cn(0.010, 0.03, 4, goldDark, 0.018, 0.10, 0.0, pauldronR);
  const pauldronL = grp(-0.205, 0.335, 0, P.torso);
  const domeL = sp(0.08, steelDark, 0, 0, 0, pauldronL);
  domeL.scale.set(1, 0.7, 1.1);
  const lameL = bx(0.11, 0.024, 0.15, steelDarker, -0.03, -0.05, 0, pauldronL);
  lameL.rotation.z = 0.35;
  // jupe lamellaire (kusazuri) : 4 pans sombres, laçage rouge, ourlet doré
  function tasset(x, z, rotX, rotZ, wide, alongZ) {
    const g = grp(x, -0.01, z, P.torso);
    g.rotation.x = rotX;
    g.rotation.z = rotZ;
    for (let i = 0; i < 3; i++) {
      const m = i % 2 === 0 ? steelDark : steelDarker;
      if (alongZ) bx(0.02, 0.055, wide, m, 0, -0.035 - i * 0.06, 0, g);
      else bx(wide, 0.055, 0.02, m, 0, -0.035 - i * 0.06, 0, g);
    }
    if (alongZ) {
      bx(0.022, 0.16, 0.02, lacquer, 0, -0.09, wide / 2 - 0.01, g);
      bx(0.025, 0.022, wide + 0.012, gold, 0, -0.196, 0, g);
    } else {
      bx(0.02, 0.16, 0.022, lacquer, wide / 2 - 0.01, -0.09, 0, g);
      bx(wide + 0.012, 0.022, 0.025, gold, 0, -0.196, 0, g);
    }
    return g;
  }
  tasset(0, 0.105, -0.12, 0, 0.20, false);
  tasset(0, -0.105, 0.12, 0, 0.20, false);
  tasset(-0.15, 0, 0, -0.20, 0.17, true);
  tasset(0.15, 0, 0, 0.20, 0.17, true);

  // ---- cape rouge au liseré doré (E21), pivot aux épaules, animée ----
  const cape = grp(0, 0.34, -0.10, P.torso);
  cape.rotation.x = 0.18;
  bx(0.32, 0.50, 0.015, capeMat, 0, -0.25, -0.02, cape);
  bx(0.33, 0.025, 0.02, gold, 0, -0.49, -0.02, cape);
  for (const cx of [-0.10, 0, 0.10]) {
    const bump = sp(0.02, gold, cx, -0.455, -0.03, cape);
    bump.scale.y = 0.6;
  }

  // ---- KATANA (arme custom, main droite) : lame COURBE le long de -Y
  // (prolongement naturel de l'avant-bras ; pas le 'sword' droit générique) ----
  const katana = grp(0, 0, 0, P.handR);
  cy(0.013, 0.013, 0.20, 6, hair, 0, 0, 0, katana);             // poignée tressée sombre
  sp(0.016, goldDark, 0, 0.11, 0, katana, 6);                   // pommeau
  cy(0.042, 0.042, 0.012, 8, goldDark, 0, -0.11, 0, katana);    // tsuba dorée
  const k1 = tube(0, -0.12, 0, 0, -0.34, -0.015, 0.011, bladeMat, katana);
  k1.scale.x = 0.45;
  const k2 = tube(0, -0.34, -0.015, 0, -0.54, -0.05, 0.010, bladeMat, katana);
  k2.scale.x = 0.45;
  const k3 = tube(0, -0.54, -0.05, 0, -0.70, -0.10, 0.008, bladeMat, katana);
  k3.scale.x = 0.45;
  const kTip = cn(0.008, 0.06, 4, bladeMat, 0, -0.735, -0.115, katana);
  kTip.rotation.x = 0.5;
  kTip.scale.x = 0.45;

  const rig = makeArmedRig(built, {
    weapon: katana,
    stateKey: '_empSamurai',
    rest: { shX: -0.30, shZ: 0.12, elX: -0.55, tilt: -0.93 },   // garde basse, lame bas-avant
    carry: { shX: -0.20, shZ: 0.12, elX: -0.50, tilt: -1.10 },
    attack: { shDelta: 1.30, elDelta: 0.35, tiltDelta: -1.43, torsoY: 0.50, torsoX: 0.10 },
    extra: (rec, e, dt, time, moving, attacking, s) => {
      // rubans rouges flottants (E21) : traînée en marche, fouetté à l'attaque
      ribbonL.rotation.x = 1.15 + (moving ? 0.35 : 0) + Math.sin(time * 2.5 + e.id) * 0.15 + s * 0.4;
      ribbonR.rotation.x = 1.3 + (moving ? 0.35 : 0) + Math.sin(time * 2.1 + e.id + 1) * 0.15 + s * 0.4;
      ribbonL.rotation.z = Math.sin(time * 1.8 + e.id) * 0.10;
      ribbonR.rotation.z = Math.sin(time * 1.5 + e.id + 2) * 0.10;
      // cape : se soulève en marche, flotte au repos, s'ouvre à la coupe
      cape.rotation.x = (moving ? 0.55 : 0.18) + Math.sin(time * 2.1 + e.id) * 0.06 + s * 0.35;
      cape.rotation.z = Math.sin(time * 1.4 + e.id) * 0.05;
    },
  });
  return { group: built.group, parts: { ...P, weapon: katana, cape, ribbonL, ribbonR }, rig };
}

// =====================================================================
// E22 — Ninja (elite/stealth, range 1.7 pierce, radius 0.4). Cagoule + masque
// (seuls les yeux visibles), étoffe sombre, écharpe rouge flottante, étoile
// au plastron, ninjatō court, SILHOUETTE BASSE (accroupi permanent).
// =====================================================================
export function buildNinja(ctx) {
  const { mat } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: NINJA, clothDark: NINJA_DARK,
    metal: 0x3a3530, metalDark: NINJA,
    leather: DARKER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  const ninja = mat(NINJA, { roughness: 0.95 });
  const ninjaDark = mat(NINJA_DARK, { roughness: 0.95 });
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const skin = mat(SKIN, { roughness: 0.85 });
  const white = mat(0xd8d8d0, { roughness: 0.7 });
  const bladeMat = mat(0xd8dce2, { metalness: 1, roughness: 0.25 });
  const iron = mat(0x6a6a70, { metalness: 0.7, roughness: 0.5 });
  const dark = mat(DARKER, { roughness: 0.95 });

  // ---- cagoule + masque : seuls les yeux visibles (E22) ----
  const hood = sp(0.118, ninja, 0, 0.10, -0.015, P.head);
  hood.scale.set(1, 0.95, 1.05);
  bx(0.15, 0.10, 0.055, ninjaDark, 0, 0.015, 0.075, P.head);    // masque (bas du visage)
  bx(0.12, 0.028, 0.02, skin, 0, 0.092, 0.088, P.head);         // bande oculaire peau
  // (les yeux sombres du rig humanoid dépassent à z=0.095)

  // ---- écharpe rouge au cou + longs pans flottants (silhouette clé, E22) ----
  cy(0.095, 0.10, 0.05, 8, lacquer, 0, 0.37, 0, P.torso);
  const scarf = grp(0, 0.34, -0.09, P.torso);
  const scarfA = bx(0.05, 0.34, 0.01, lacquer, -0.02, -0.15, -0.03, scarf);
  scarfA.rotation.x = 0.12;
  const scarfB = bx(0.04, 0.26, 0.01, lacquer, 0.03, -0.11, -0.05, scarf);
  scarfB.rotation.x = 0.2;
  scarf.rotation.x = 1.1;
  // ceinture rouge + pan pendant à la hanche (E22)
  bx(0.32, 0.05, 0.21, lacquer, 0, 0.05, 0, P.torso);
  const sashTail = grp(-0.14, 0.02, 0.06, P.torso);
  bx(0.04, 0.18, 0.012, lacquer, 0, -0.09, 0, sashTail);
  // étoile (shuriken) blanche au plastron (E22)
  for (let i = 0; i < 3; i++) {
    const arm = bx(0.07, 0.012, 0.006, white, 0, 0.20, 0.10, P.torso);
    arm.rotation.z = (i / 3) * Math.PI;
  }
  // enveloppements avant-bras et tibias
  cy(0.042, 0.045, 0.14, 6, ninjaDark, 0, -0.09, 0, P.elbowL);
  cy(0.042, 0.045, 0.14, 6, ninjaDark, 0, -0.09, 0, P.elbowR);
  cy(0.05, 0.055, 0.16, 6, ninjaDark, 0, -0.15, 0, P.kneeL);
  cy(0.05, 0.055, 0.16, 6, ninjaDark, 0, -0.15, 0, P.kneeR);
  // lame courte au fourreau à la hanche gauche
  const sheath = bx(0.025, 0.30, 0.04, ninjaDark, -0.16, -0.10, 0.02, P.torso);
  sheath.rotation.z = 0.35;

  // ---- NINJATŌ (arme courte, main droite) : lame DROITE le long de -Y ----
  const ninjato = grp(0, 0, 0, P.handR);
  cy(0.012, 0.012, 0.16, 6, dark, 0, 0, 0, ninjato);            // poignée
  cy(0.03, 0.03, 0.01, 8, iron, 0, -0.09, 0, ninjato);          // garde
  bx(0.02, 0.36, 0.007, bladeMat, 0, -0.28, 0, ninjato);        // lame droite
  const nTip = cn(0.014, 0.05, 4, bladeMat, 0, -0.485, 0, ninjato);
  nTip.rotation.x = Math.PI;
  nTip.scale.z = 0.5;

  const rig = makeArmedRig(built, {
    weapon: ninjato,
    stateKey: '_empNinja',
    rest: { shX: -0.35, shZ: 0.10, elX: -0.60, tilt: -0.93 },
    carry: { shX: -0.45, shZ: 0.10, elX: -0.65, tilt: -1.05 },
    attack: { shDelta: 0.90, elDelta: 0.50, tiltDelta: -0.64, torsoY: 0.35, torsoX: 0.15 },
    extra: (rec, e, dt, time, moving, attacking, s, k, st) => {
      // ---- silhouette BASSE et furtive : accroupi permanent amorti ----
      // cuisses vers l'avant + genoux pliés DU MÊME ANGLE (tibia vertical,
      // pied à plat) + hanches abaissées de 0.34·(1-cos a) : les pieds restent
      // plantés au sol pendant tout l'accroupi.
      const cTarget = moving ? 0.75 : 1.0;
      st.crouch = st.crouch === undefined ? cTarget
        : st.crouch + (cTarget - st.crouch) * Math.min(1, dt * 5);
      const c = st.crouch;
      const a = 0.55 * c;
      P.legL.position.y = 0.70 - 0.34 * (1 - Math.cos(a));
      P.legR.position.y = 0.70 - 0.34 * (1 - Math.cos(a));
      P.legL.rotation.x -= a;                                   // cuisses vers l'avant
      P.legR.rotation.x -= a;
      P.kneeL.rotation.x += a;                                  // tibias verticaux
      P.kneeR.rotation.x += a;
      P.torso.position.y -= 0.05 * c;                           // buste abaissé
      P.torso.rotation.x += 0.15 * c;                           // buste penché
      // écharpe rouge flottante + pan de ceinture
      scarf.rotation.x = 1.1 + (moving ? 0.45 : 0) + Math.sin(time * 2.6 + e.id) * 0.15 + s * 0.3;
      scarf.rotation.z = Math.sin(time * 1.9 + e.id) * 0.12;
      sashTail.rotation.x = Math.sin(time * 2.2 + e.id) * 0.15 + (moving ? 0.3 : 0);
    },
  });
  return { group: built.group, parts: { ...P, weapon: ninjato, scarf, sashTail }, rig };
}

// =====================================================================
// E24 — Moine guerrier (range 1.8 blunt, radius 0.45). Crâne rasé, robe rouge
// asymétrique (épaule nue), pantalon blanc, chapelet, bracelets dorés,
// BÂTON de moine KHAKKHARA à anneaux dorés (arme de hastile, coup contondant).
// =====================================================================
export function buildWarriorMonk(ctx) {
  const { mat, pal } = ctx;
  const built = buildHumanoid(ctx, {
    cloth: LACQUER, clothDark: CREAM,                            // pantalon/sous-manches blancs
    metal: GOLD, metalDark: GOLD_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  const lacquer = mat(LACQUER, { roughness: 0.92 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const skin = mat(SKIN, { roughness: 0.85 });
  const cream = mat(CREAM, { roughness: 0.92 });
  const bead = mat(0x4a3020, { roughness: 0.6 });
  const wood = mat(0x6b4f2e, { roughness: 0.9 });
  const leather = mat(LEATHER, { roughness: 0.9 });

  // ---- crâne RASÉ : le crâne peau du rig humanoid suffit ; sourcils discrets ----
  // ---- robe asymétrique : épaule et haut du torse NUS côté gauche (E24) ----
  sp(0.085, skin, -0.17, 0.32, 0, P.torso);                     // épaule nue (par-dessus la manche)
  const chest = bx(0.09, 0.24, 0.02, skin, -0.05, 0.22, 0.098, P.torso);
  chest.rotation.z = -0.45;                                     // poitrine nue en V
  const robeEdge = bx(0.02, 0.26, 0.025, gold, 0.005, 0.22, 0.10, P.torso);
  robeEdge.rotation.z = -0.45;                                  // bord doré de la robe
  // ceinture blanche (E24)
  bx(0.32, 0.07, 0.22, cream, 0, 0.03, 0, P.torso);
  // ---- chapelet : tour de cou + brin pendant + grain gourou doré (E24) ----
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sp(0.016, bead, Math.cos(a) * 0.10, 0.35 + Math.sin(a) * 0.03, Math.sin(a) * 0.085 - 0.01, P.torso, 6);
  }
  for (let i = 0; i < 5; i++) {
    sp(0.016, bead, 0, 0.33 - i * 0.032, 0.09 + i * 0.005, P.torso, 6);
  }
  sp(0.022, gold, 0, 0.165, 0.115, P.torso, 6);                 // grain gourou
  const tassel = cn(0.018, 0.06, 5, lacquer, 0, 0.125, 0.115, P.torso);
  tassel.rotation.x = Math.PI;
  // ---- bracelets dorés (E24) ----
  cy(0.048, 0.052, 0.10, 6, gold, 0, -0.09, 0, P.elbowL);
  cy(0.048, 0.052, 0.10, 6, gold, 0, -0.09, 0, P.elbowR);
  // ---- jupe de robe rouge au soleil doré + nuages dorés (E24) ----
  bx(0.28, 0.30, 0.02, lacquer, 0, -0.13, 0.10, P.torso);
  bx(0.28, 0.30, 0.02, lacquer, 0, -0.13, -0.10, P.torso);
  bx(0.02, 0.30, 0.16, lacquer, -0.15, -0.13, 0, P.torso);
  bx(0.02, 0.30, 0.16, lacquer, 0.15, -0.13, 0, P.torso);
  sunEmblem(P.torso, gold, 0, -0.16, 0.115, 0.04, 6);
  bx(0.29, 0.025, 0.025, gold, 0, -0.275, 0.10, P.torso);
  bx(0.29, 0.025, 0.025, gold, 0, -0.275, -0.10, P.torso);
  bx(0.025, 0.025, 0.17, gold, -0.15, -0.275, 0, P.torso);
  bx(0.025, 0.025, 0.17, gold, 0.15, -0.275, 0, P.torso);
  for (const cx of [-0.08, 0.08]) {
    const bump = sp(0.02, gold, cx, -0.245, 0.112, P.torso);
    bump.scale.y = 0.6;
  }

  // ---- BÂTON KHAKKHARA (arme de hastile, main droite) : hampe le long de
  // +Y, fleuron doré à anneaux au sommet (E24) ----
  const staff = grp(0, 0, 0, P.handR);
  cy(0.016, 0.016, 1.94, 6, wood, 0, 0.33, 0, staff);           // hampe (-0.64..1.30)
  cy(0.019, 0.019, 0.16, 6, leather, 0, 0.0, 0, staff);         // prises cuir
  cy(0.019, 0.019, 0.16, 6, leather, 0, 0.25, 0, staff);
  cy(0.02, 0.024, 0.06, 6, gold, 0, -0.64, 0, staff);           // virole de crosse
  const buttTip = cn(0.015, 0.05, 5, gold, 0, -0.695, 0, staff);// crosse au sol (y monde ≈ 0)
  buttTip.rotation.x = Math.PI;
  cy(0.022, 0.026, 0.05, 6, gold, 0, 1.32, 0, staff);           // douille du fleuron
  cy(0.008, 0.008, 0.16, 5, gold, 0, 1.42, 0, staff);           // tige centrale
  sp(0.025, gold, 0, 1.51, 0, staff, 8);                        // pommeau du fleuron
  cn(0.012, 0.05, 5, gold, 0, 1.55, 0, staff);
  // 4 anneaux dorés suspendus (pivots animés — tintement)
  const rings = [];
  const ringDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < 4; i++) {
    const [dx, dz] = ringDirs[i];
    const pivot = grp(dx * 0.045, 1.44, dz * 0.045, staff);
    if (dx !== 0) pivot.rotation.y = Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 10), gold);
    ring.position.y = -0.045;
    ring.castShadow = true;
    pivot.add(ring);
    rings.push(pivot);
  }

  const rig = makeArmedRig(built, {
    weapon: staff,
    stateKey: '_empMonk',
    rest: { shX: -0.12, shZ: 0.20, elX: -0.70, tilt: 0 },       // bâton planté vertical
    carry: { shX: -0.25, shZ: 0.20, elX: -0.75, tilt: -0.25 },
    attack: { shDelta: 0.85, elDelta: 0.40, tiltDelta: 1.35, torsoX: 0.15, torsoY: 0.20 },
    extra: (rec, e, dt, time, moving, attacking, s) => {
      // tintement des anneaux du khakkhara (plus fort pendant le coup)
      for (let i = 0; i < rings.length; i++) {
        rings[i].rotation.x = Math.sin(time * 2.6 + e.id + i * 1.7) * 0.18
          + s * Math.sin(time * 30 + i * 2.1) * 0.30;
        rings[i].rotation.z = Math.sin(time * 2.1 + e.id + i) * 0.12;
      }
    },
  });
  return { group: built.group, parts: { ...P, weapon: staff, rings }, rig };
}

// =====================================================================
// TABLE exportée — câblage par def.id (l'intégrateur branche dans meshFactory).
// =====================================================================
export const EmpireUnitBuilders = {
  peasant: buildPeasant,
  levy_archer: buildLevyArcher,
  horse_scout: buildHorseScout,
  engineer: buildEngineer,
  mandarin: buildMandarin,
  chu_ko_nu: buildChuKoNu,
  samurai: buildSamurai,
  ninja: buildNinja,
  warrior_monk: buildWarriorMonk,
};
