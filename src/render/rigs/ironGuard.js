// E17 « Garde Impériale » — builder d'unité articulé (vertical slice, phase 4 lot 1).
// Référence : planche art/E1.png case E17 (rangée 3, colonne 1) — guerrier massif en
// armure lamellaire laque ROUGE et noire à liserés DORÉS, épaulières dorées à motifs
// dragon/lion, casque à crinière rouge et ornements dorés, grande guandao DORÉE à lame
// courbe en faux, cape rouge au soleil doré et nuages dorés, plastron au soleil doré,
// jupe lamellaire rouge à bordures dorées, face barbue sévère. Posture statuesque.
//
// Contrat d'intégration (identique à sliceUnits.js / knight.js) :
// - buildIronGuard(ctx) → { group, parts, rig } ;
//   ctx = { game, u, def, mat, pal, teamCol } (mat passé en paramètre, aucun import
//   meshFactory — uniquement three vendorisé + le rig sibling humanoid.js).
// - L'intégrateur câble ce builder dans createUnitMesh comme buildConscript
//   (g.add(built.group); parts = built.parts; g.userData.rig = built.rig) ; l'échelle
//   finale (~×1,43 pour iron_guard, radius 0.5 + tag elite) est appliquée par la file
//   commune sur le group racine — le corps est construit à taille standard humanoid.
// - Orientation : le modèle fait face à +Z.
// - Matériaux : uniquement via ctx.mat (cache partagé) — ne jamais muter un matériau.
//
// Choix d'implémentation (écarts assumés par rapport aux opts de buildHumanoid) :
// - helmet: 'none' + casque E17 construit ici (bol acier noirci, plaque de front dorée,
//   garde-nuque, jouées, ailerons dorés, crinière rouge en crins) : aucun helmet
//   prédéfini ne correspond à la référence élite (le 'conical' est celui du conscrit).
// - lamellar: false + lamellaire de plastron construit ici (bandes laque noire sur
//   coffre laque rouge, liserés dorés, soleil doré) : les bandes de l'opt lamellar
//   seraient dorées pleines, alors que la référence est rouge/noire à liserés dorés.
// - weapon: 'none' + guandao construite ici, attachée au pivot de poignet droit
//   (parts.handR) ; parts.weapon pointe sur le groupe guandao.
// - Cape absente des opts de buildHumanoid : coque courbe (demi-cylindre ouvert)
//   construite ici sur un pivot aux épaules, animée dans le rig enveloppé.
//
// Règle de conception « ancre de rang — en arrêt, masse +2 après 1 s » : la posture
// immobile et massive est rendue VISIBLE par le rig enveloppé — stance large (écartement
// des hanches amorti), guandao plantée verticale crosse au sol, cape qui se pose.
//
// Données de jeu (data/factions/empire.json) : hp 200, armor 10, heavy, 16 slash,
// range 1.9, tags ['elite'], moraleImmune, radius 0.5.

import * as THREE from '../../../vendor/three.module.js';
import { buildHumanoid } from './humanoid.js';

// ---------- helpers de construction locaux (pattern sliceUnits.js / humanoid.js) ----------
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
function grp(x, y, z, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
// Tube droit entre deux points (lame courbe de la guandao) — construction uniquement.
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

// ---------- palette empire fixe (sliceUnits.js empireColors) ----------
const LACQUER = 0xb03a2e;                                        // laque rouge
const GOLD = 0xe6c35c;                                           // or
const GOLD_DARK = 0xb08a3a;                                      // or sombre
const LEATHER = 0x4a3524;                                        // cuir
const SKIN = 0xc9a07a;
const CLOTH_DARK = new THREE.Color(LACQUER).multiplyScalar(0.72).getHex();

// Soleil doré rayonnant (plastron, cape) : disque + rayons dans le plan XY, face +Z.
// zAt(x, y) optionnel : replace disque et rayons sur une surface courbe (z absolu dans
// l'espace du parent) — utilisé pour épouser la coque de la cape sans les faire flotter.
// (params ox/oy/oz : ne pas nommer cy — ombre portee sur le helper cy)
function sunEmblem(parent, matGold, ox, oy, oz, r, rayCount = 6, zAt = null) {
  const g = grp(ox, oy, oz, parent);
  const disk = cy(r, r, 0.012, 12, matGold, 0, 0, 0, g);
  disk.rotation.x = Math.PI / 2;
  if (zAt) disk.position.z = zAt(ox, oy) - oz;
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * Math.PI * 2;
    const rx = Math.cos(a) * (r + 0.026);
    const ry = Math.sin(a) * (r + 0.026);
    const ray = bx(0.013, 0.042, 0.01, matGold, rx, ry, 0, g);
    ray.rotation.z = a - Math.PI / 2;
    if (zAt) ray.position.z = zAt(ox + rx, oy + ry) - oz;
  }
  return g;
}

export function buildIronGuard(ctx) {
  const { mat } = ctx;

  // ---------- matériaux (cache partagé ctx.mat ; opts identiques à humanoid.js quand
  // la couleur est partagée → réutilisation du même matériau) ----------
  const cloth = mat(LACQUER, { roughness: 0.92 });
  const clothDark = mat(CLOTH_DARK, { roughness: 0.95 });
  const gold = mat(GOLD, { metalness: 0.9, roughness: 0.32 });
  const goldDark = mat(GOLD_DARK, { metalness: 0.9, roughness: 0.45 });
  const leather = mat(LEATHER, { roughness: 0.9 });
  const hair = mat(0x1e1813, { roughness: 0.95 });               // barbe, sourcils
  const lacquerBlack = mat(0x241d18, { roughness: 0.55, metalness: 0.35 }); // laque noire
  const helmSteel = mat(0x33302c, { metalness: 0.7, roughness: 0.45 });     // acier noirci
  const shaftMat = mat(0x3a2a20, { roughness: 0.6 });            // hampe laquée sombre
  const capeCloth = mat(LACQUER, { roughness: 0.92, side: THREE.DoubleSide });
  const capeGold = mat(GOLD, { metalness: 0.9, roughness: 0.32, side: THREE.DoubleSide });

  // ---------- corps : rig humanoïde réutilisable (taille standard, échelle gérée
  // par la file commune de createUnitMesh) ----------
  const built = buildHumanoid(ctx, {
    cloth: LACQUER, clothDark: CLOTH_DARK,
    metal: GOLD, metalDark: GOLD_DARK,
    leather: LEATHER, skin: SKIN,
    helmet: 'none', weapon: 'none', shield: 'none',
    quiver: false, plume: false, lamellar: false,
  });
  const P = built.parts;
  const torso = P.torso, head = P.head;

  // ================= PLASTRON lamellaire laque rouge/noire, liserés dorés =================
  // (repères torse local : coffre centré y=0.20, face avant z=0.095, haut y=0.35)
  for (let i = 0; i < 3; i++) {
    bx(0.315, 0.05, 0.20, lacquerBlack, 0, 0.115 + i * 0.065, 0, torso); // bandes laque noire
  }
  bx(0.32, 0.022, 0.205, gold, 0, 0.083, 0, torso);   // liseré doré bas du lamellaire
  bx(0.32, 0.022, 0.205, gold, 0, 0.278, 0, torso);   // liseré doré haut
  sunEmblem(torso, gold, 0, 0.17, 0.112, 0.038, 6);   // soleil doré du plastron
  cy(0.085, 0.105, 0.05, 8, goldDark, 0, 0.36, 0, torso); // gorgerin doré (base du cou)

  // ================= ÉPAULIÈRES DORÉES à motifs dragon/lion =================
  // Attachées au torse (pas au pivot d'épaule) : les bras coulissent dessous sans
  // que les grosses pièces ne clippent la tête pendant l'attaque.
  function pauldron(side) { // side : -1 gauche, +1 droite
    const g = grp(side * 0.205, 0.335, 0, torso);
    const dome = sp(0.095, gold, 0, 0, 0, g);
    dome.scale.set(1, 0.75, 1.1);
    const lame1 = bx(0.13, 0.028, 0.17, goldDark, side * 0.028, -0.052, 0, g);
    lame1.rotation.z = -side * 0.35;                  // bord externe vers le bas
    const lame2 = bx(0.11, 0.026, 0.15, gold, side * 0.045, -0.098, 0, g);
    lame2.rotation.z = -side * 0.5;
    // tête de chien-lion (foo dog) stylisée sur le dôme — motif dragon/lion de la référence
    const dog = grp(0, 0.075, 0.015, g);
    bx(0.06, 0.05, 0.07, gold, 0, 0, 0, dog);         // tête
    bx(0.04, 0.028, 0.035, goldDark, 0, -0.008, 0.052, dog); // museau
    cn(0.012, 0.032, 4, goldDark, -0.02, 0.038, -0.012, dog); // oreilles
    cn(0.012, 0.032, 4, goldDark, 0.02, 0.038, -0.012, dog);
    return g;
  }
  const pauldronL = pauldron(-1);
  const pauldronR = pauldron(1);

  // ================= JUPE lamellaire rouge à bordures dorées (4 pans) =================
  // Pan = 3 bandes alternées laque rouge / laque noire + liseré doré du bas.
  // alongZ : pans latéraux (largeur le long de Z) pour épouser les hanches.
  function tasset(x, z, rotX, rotZ, wide, alongZ) {
    const g = grp(x, -0.01, z, torso);
    g.rotation.x = rotX;
    g.rotation.z = rotZ;
    for (let i = 0; i < 3; i++) {
      const m = i % 2 === 0 ? cloth : lacquerBlack;
      if (alongZ) bx(0.02, 0.055, wide, m, 0, -0.035 - i * 0.06, 0, g);
      else bx(wide, 0.055, 0.02, m, 0, -0.035 - i * 0.06, 0, g);
    }
    if (alongZ) bx(0.025, 0.022, wide + 0.012, gold, 0, -0.196, 0, g);
    else bx(wide + 0.012, 0.022, 0.025, gold, 0, -0.196, 0, g);
    return g;
  }
  tasset(0, 0.105, -0.12, 0, 0.20, false);   // pan avant (bas vers l'avant)
  tasset(0, -0.105, 0.12, 0, 0.20, false);   // pan arrière
  tasset(-0.15, 0, 0, -0.20, 0.17, true);    // pan gauche (évasé vers l'extérieur)
  tasset(0.15, 0, 0, 0.20, 0.17, true);      // pan droit

  // ================= AVANT-BRAS, PIEDS, ATTA CHES DE CAPE =================
  cy(0.05, 0.054, 0.11, 6, gold, 0, -0.09, 0, P.elbowL);  // bracelets dorés
  cy(0.05, 0.054, 0.11, 6, gold, 0, -0.09, 0, P.elbowR);
  bx(0.10, 0.025, 0.045, gold, 0, -0.332, 0.12, P.kneeL); // embouts dorés des bottes
  bx(0.10, 0.025, 0.045, gold, 0, -0.332, 0.12, P.kneeR);
  bx(0.035, 0.03, 0.025, gold, -0.155, 0.325, 0.075, torso); // attaches de cape
  bx(0.035, 0.03, 0.025, gold, 0.155, 0.325, 0.075, torso);

  // ================= CASQUE E17 + FACE BARBUE SÉVÈRE =================
  // (repères tête locale : crâne r=0.105 en (0,0.08,0), mâchoire en (0,0.03,0.06),
  // yeux en (±0.04, 0.09, 0.095) — le bol est aplati et reculé pour dégager le visage)
  const bowl = sp(0.115, helmSteel, 0, 0.13, -0.025, head);      // bol acier noirci
  bowl.scale.y = 0.75;
  bx(0.11, 0.035, 0.02, gold, 0, 0.135, 0.085, head);            // plaque de front dorée
  cy(0.10, 0.13, 0.05, 8, helmSteel, 0, 0.05, -0.075, head);     // garde-nuque évasé
  bx(0.018, 0.08, 0.07, helmSteel, -0.098, 0.02, 0.04, head);    // jouées
  bx(0.018, 0.08, 0.07, helmSteel, 0.098, 0.02, 0.04, head);
  const finL = cn(0.018, 0.08, 4, gold, -0.10, 0.165, 0, head);  // ailerons dorés
  finL.rotation.z = 0.6;
  const finR = cn(0.018, 0.08, 4, gold, 0.10, 0.165, 0, head);
  finR.rotation.z = -0.6;
  // crinière rouge en crins : ridge doré + cônes qui s'arquent vers l'arrière
  bx(0.03, 0.035, 0.18, gold, 0, 0.215, -0.03, head);
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const c = cn(0.024 - t * 0.006, 0.10, 5, cloth, 0,
      0.245 + Math.sin(t * Math.PI) * 0.02 - t * 0.05, 0.045 - t * 0.16, head);
    c.rotation.x = -0.5 - t * 0.9;                               // de plus en plus couché
  }
  const crestTip = cn(0.016, 0.12, 5, cloth, 0, 0.155, -0.185, head); // mèche finale
  crestTip.rotation.x = -1.9;
  // face barbue sévère
  bx(0.09, 0.055, 0.035, hair, 0, -0.005, 0.095, head);          // barbe (menton)
  const goatee = cn(0.026, 0.05, 5, hair, 0, -0.055, 0.11, head);// bouc qui tombe sur le gorgerin
  goatee.rotation.x = Math.PI;
  bx(0.07, 0.014, 0.02, hair, 0, 0.052, 0.105, head);            // moustache
  const browL = bx(0.032, 0.01, 0.012, hair, -0.042, 0.108, 0.10, head); // sourcils froncés
  browL.rotation.z = -0.25;
  const browR = bx(0.032, 0.01, 0.012, hair, 0.042, 0.108, 0.10, head);
  browR.rotation.z = 0.25;

  // ================= CAPE ROUGE au soleil doré et nuages dorés =================
  // Coque courbe : demi-cylindre ouvert (thetaStart=PI/2, thetaLength=PI couvre
  // l'arrière -Z), évasé vers le bas. Pivot aux épaules, animé dans le rig enveloppé.
  const capePivot = grp(0, 0.34, -0.10, torso);
  capePivot.rotation.x = 0.15;                                   // tombé de base
  const capeShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.20, 0.27, 0.58, 12, 1, true, Math.PI / 2, Math.PI),
    capeCloth);
  capeShell.position.set(0, -0.30, -0.04);
  capeShell.castShadow = true;
  capeShell.receiveShadow = true;
  capePivot.add(capeShell);
  const capeTrim = new THREE.Mesh(                               // bordure dorée de l'ourlet
    new THREE.CylinderGeometry(0.272, 0.279, 0.04, 12, 1, true, Math.PI / 2, Math.PI),
    capeGold);
  capeTrim.position.set(0, -0.57, -0.04);
  capeTrim.castShadow = true;
  capeTrim.receiveShadow = true;
  capePivot.add(capeTrim);
  // placement des ornements sur la surface courbe de la coque (repère pivot local)
  const capeRadiusAt = (y) => 0.20 + 0.07 * ((-0.01 - y) / 0.58);
  const capeZAt = (x, y) => {
    const r = capeRadiusAt(y);
    return -0.04 - Math.sqrt(Math.max(0.001, r * r - x * x)) - 0.008;
  };
  sunEmblem(capePivot, gold, 0, -0.30, 0, 0.052, 6, capeZAt);    // soleil doré du dos
  for (const cx of [-0.13, 0, 0.13]) {                           // nuages dorés de l'ourlet
    const bump = sp(0.034, gold, cx, -0.545, capeZAt(cx, -0.545) + 0.01, capePivot);
    bump.scale.y = 0.6;
  }

  // ================= GUANDAO DORÉE (arme spécifique, main droite) =================
  // Construite dans le repère du poignet droit (parts.handR), hampe le long de +Y,
  // pointe de crosse à y=-0.71 (≈ sol en posture plantée), lame à y≈1.8.
  // Le rig enveloppé compense les rotations de la chaîne du bras pour garder la
  // hampe verticale monde au repos et en marche.
  const guandao = grp(0, 0, 0, P.handR);
  cy(0.020, 0.020, 2.2, 6, shaftMat, 0, 0.50, 0, guandao);       // hampe (-span -0.60..1.60)
  cy(0.024, 0.024, 0.20, 6, leather, 0, 0, 0, guandao);          // poignées cuir
  for (const y of [-0.50, 0.80, 1.10, 1.40]) {                   // viroles dorées
    cy(0.024, 0.024, 0.035, 6, gold, 0, y, 0, guandao);
  }
  cy(0.026, 0.026, 0.05, 6, gold, 0, -0.585, 0, guandao);        // coquille de crosse
  const buttSpike = cn(0.018, 0.10, 6, gold, 0, -0.66, 0, guandao); // pointe de crosse
  buttSpike.rotation.x = Math.PI;
  cy(0.028, 0.024, 0.10, 6, gold, 0, 1.57, 0, guandao);          // douille de lame
  const topSpike = cn(0.028, 0.20, 4, gold, 0, 1.72, 0, guandao);// pointe sommitale
  topSpike.scale.z = 0.6;
  // lame courbe en faux (vers +X, à l'extérieur du corps), tubes aplatis en Z
  const b1 = tube(0, 1.60, 0, 0.09, 1.74, 0, 0.026, gold, guandao);
  const b2 = tube(0.09, 1.74, 0, 0.22, 1.80, 0, 0.022, gold, guandao);
  const b3 = tube(0.22, 1.80, 0, 0.33, 1.72, 0, 0.016, gold, guandao);
  b1.scale.z = 0.45; b2.scale.z = 0.45; b3.scale.z = 0.45;
  const bladeTip = cn(0.014, 0.07, 4, gold, 0.355, 1.69, 0, guandao);
  bladeTip.rotation.z = -2.2;                                    // dans le prolongement de la courbe
  bladeTip.scale.z = 0.5;
  // pompon rouge sous la lame (référence E17)
  const tasselPivot = grp(0.03, 1.52, 0, guandao);
  sp(0.016, gold, 0, 0, 0, tasselPivot, 6);                      // nœud doré
  const tas1 = cn(0.024, 0.15, 5, cloth, 0, -0.095, 0, tasselPivot);
  tas1.rotation.x = Math.PI;
  const tas2 = cn(0.014, 0.10, 5, clothDark, 0.015, -0.07, 0.01, tasselPivot);
  tas2.rotation.x = Math.PI;

  // ---------- parts exposées (contrat entities.js / intégrateur) ----------
  // Structure de buildHumanoid copiée (legL/legR, kneeL/kneeR, armL/armR, elbowL/elbowR,
  // handL/handR, torso, head) et étendue : weapon pointe sur la guandao (le poignet
  // reste accessible via handR), plus les pivots spécifiques animés par le rig enveloppé.
  const parts = {
    ...P,
    weapon: guandao,
    cape: capePivot,
    tassel: tasselPivot,
    pauldronL, pauldronR,
  };

  // ---------- rig enveloppé : anim générique humanoid + couche spécifique E17 ----------
  // Postures du bras droit / guandao. La compensation de chaîne (gX = -(shX+elX) + tilt)
  // garde la hampe verticale MONDE au repos et en marche, quelle que soit la pose du bras.
  // shZ écarte le bras du corps : la crosse plantée dégage le pied droit en stance large.
  const REST = { shX: -0.12, shZ: 0.18, elX: -0.70, tilt: 0 };     // plantée, crosse au sol
  const CARRY = { shX: -0.22, shZ: 0.18, elX: -0.70, tilt: -0.22 }; // portée, inclinée arrière

  function animate(rec, e, dt, time, moving, attacking) {
    built.rig.animate(rec, e, dt, time, moving, attacking);
    const st = rec._ironGuard || (rec._ironGuard = {
      stance: 0,
      shX: REST.shX, shZ: REST.shZ, elX: REST.elX,
      gX: -(REST.shX + REST.elX), gZ: -REST.shZ,
      cape: 0.15,
    });

    // ---- stance large à l'arrêt : la « masse +2 » de l'ancre de rang doit SE VOIR ----
    // (écartement amorti des hanches + contre-rotation des genoux pour garder les
    // pieds à plat ; le rig générique ne touche que rotation.x des jambes)
    const stanceTarget = moving ? 0 : 0.14;
    st.stance += (stanceTarget - st.stance) * Math.min(1, dt * 4);
    P.legL.rotation.z = -st.stance;
    P.legR.rotation.z = st.stance;
    P.kneeL.rotation.z = st.stance * 0.6;
    P.kneeR.rotation.z = -st.stance * 0.6;

    // ---- bras droit + guandao (écrits APRÈS le rig générique : nos valeurs gagnent) ----
    const t = moving ? CARRY : REST;
    const bob = moving ? Math.sin(time * 7 + e.id) * 0.03 : 0;
    let tShX = t.shX + bob, tShZ = t.shZ, tElX = t.elX + bob * 0.5;
    let tGX, tGZ;
    if (attacking && rec.swingTimer > 0) {
      // Grande coupe diagonale (damageType slash) : le bras monte vers l'avant, la
      // hampe bascule vers l'avant-bas (tilt total +1,9 rad au pic), le buste pivote.
      // k = swingTimer/0.25 décroît de 1 à 0 sur 0,25 s, s = sin(k·PI) fait l'aller-retour.
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      tShX = REST.shX - s * 1.25;
      tShZ = REST.shZ - s * 0.30;               // balayage vers l'intérieur (corps)
      tElX = REST.elX + s * 0.40;
      tGX = s * 1.9 - (tShX + tElX);            // bascule avant + compensation chaîne
      tGZ = -tShZ + s * 0.25;
      P.torso.rotation.y += s * 0.45;           // torsion du buste (additif)
      P.torso.rotation.x += s * 0.10;
      st.shX = tShX; st.shZ = tShZ; st.elX = tElX; st.gX = tGX; st.gZ = tGZ;
    } else {
      tGX = -(tShX + tElX) + t.tilt;
      tGZ = -tShZ;
      const a = Math.min(1, dt * 8);            // retour amorti vers la posture cible
      st.shX += (tShX - st.shX) * a;
      st.shZ += (tShZ - st.shZ) * a;
      st.elX += (tElX - st.elX) * a;
      st.gX += (tGX - st.gX) * a;
      st.gZ += (tGZ - st.gZ) * a;
    }
    P.armR.rotation.x = st.shX;
    P.armR.rotation.z = st.shZ;
    P.elbowR.rotation.x = st.elX;
    guandao.rotation.x = st.gX;
    guandao.rotation.z = st.gZ;

    // ---- cape : se soulève en marche, flotte au vent à l'arrêt ----
    const capeTarget = moving ? 0.50 : 0.15;
    st.cape += (capeTarget - st.cape) * Math.min(1, dt * 5);
    capePivot.rotation.x = st.cape + Math.sin(time * 2.1 + e.id) * 0.05
      + Math.sin(time * 3.7 + e.id * 1.3) * 0.02;
    capePivot.rotation.z = Math.sin(time * 1.4 + e.id) * 0.04;

    // ---- pompon rouge de la guandao : balancement libre + fouetté pendant l'attaque ----
    tasselPivot.rotation.z = Math.sin(time * 2.6 + e.id) * 0.12;
    tasselPivot.rotation.x = Math.sin(time * 1.9 + e.id * 0.7) * 0.08
      + (attacking ? Math.sin(time * 30) * 0.15 : 0);
  }

  const rig = { animate };
  return { group: built.group, parts, rig };
}
