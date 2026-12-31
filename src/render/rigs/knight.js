// R21 « Chevalier lourd » — rig articulé procédural (cavalier + monture).
// Référence : planche art/R2.png case R21 + bible des matières « Marches »
// (05-DIRECTION-VISUELLE.md) : armure complète argent, heaume fermé à panache,
// écu chauffant vert à tour blanche, caparaçon vert à tours blanches et liseré or,
// cheval sombre à chanfrein argenté. Gabarit cible : 2,8 m en selle après l'échelle
// de la file commune de createUnitMesh (~×1,86 pour radius 0,65 + tag elite) —
// le rig est donc construit à ~1,5 m de haut à l'échelle 1.
//
// Contrat d'intégration :
// - buildHeavyKnight(ctx) → { group, parts, rig } ; ctx = { game, u, def, mat, pal, teamCol }
//   (mat/palette passés en paramètre pour éviter tout import circulaire avec meshFactory).
// - parts expose les clés lues par entities.js (legFL/FR/BL/BR, weapon, armR) ;
// - rig.animate(rec, e, dt, time, moving, attacking) pilote TOUTE l'animation du
//   chevalier (galop indexé sur la distance parcourue, idle, attaque) — entities.js
//   délègue via userData.rig et ne touche plus aux parts de ce mesh.
// - Orientation : le modèle fait face à +Z (rotation.y = facing de la sim).
// - Matériaux : uniquement via ctx.mat (cache partagé) — _addEntity clone par entité,
//   ne jamais muter un matériau partagé ici.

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

// Emblème « tour blanche » (Marches) : corps + 3 créneaux, en relief léger.
function towerEmblem(matWhite, s = 1) {
  const g = new THREE.Group();
  bx(0.05 * s, 0.055 * s, 0.012, matWhite, 0, 0, 0, g);
  for (let i = -1; i <= 1; i++) bx(0.013 * s, 0.018 * s, 0.012, matWhite, i * 0.017 * s, 0.036 * s, 0, g);
  return g;
}

export function buildHeavyKnight(ctx) {
  const { mat, teamCol } = ctx;
  const teamHex = teamCol.getHex();

  // ---------- matériaux ----------
  const coat = mat(0x4a382c, { roughness: 0.85 });        // robe bai (contrastée avec l'argent)
  const hair = mat(0x1e1813, { roughness: 0.95 });         // crins, queue, sabots
  const steel = mat(0xc9ced6, { metalness: 1, roughness: 0.30 });  // armure argent
  const steelDark = mat(0x9aa0a8, { metalness: 1, roughness: 0.38 });
  const blade = mat(0xd8dce2, { metalness: 1, roughness: 0.22 });
  const gold = mat(0xc9a227, { metalness: 1, roughness: 0.35 });   // liseré or
  const cloth = mat(teamHex, { roughness: 0.92 });          // caparaçon / cloche aux couleurs
  const clothDark = mat(new THREE.Color(teamHex).multiplyScalar(0.75).getHex(), { roughness: 0.95 });
  const white = mat(0xe8e8e0, { roughness: 0.7 });          // tours blanches
  const leather = mat(0x4a3524, { roughness: 0.9 });

  const root = new THREE.Group();

  // ================= CHEVAL =================
  const horse = grp(0, 0, 0, root);
  // corps : pivot à hauteur de garrot pour bob/tangage
  const body = grp(0, 0.62, 0, horse);
  bx(0.34, 0.34, 0.30, coat, 0, 0, 0.26, body);    // poitrail
  bx(0.30, 0.30, 0.46, coat, 0, -0.01, -0.02, body); // barillet
  bx(0.34, 0.32, 0.26, coat, 0, 0.01, -0.32, body);  // arrière-main
  sp(0.17, coat, 0, 0.02, 0.38, body);               // épaule (rondeur)
  sp(0.17, coat, 0, 0.03, -0.40, body);              // croupe

  // encolure + tête (pivots)
  const neck = grp(0, 0.13, 0.36, body);
  neck.rotation.x = -0.55;
  bx(0.15, 0.38, 0.17, coat, 0, 0.17, 0.03, neck);
  bx(0.05, 0.34, 0.06, hair, 0, 0.20, -0.06, neck);  // crinière
  const head = grp(0, 0.36, 0.08, neck);
  bx(0.13, 0.15, 0.24, coat, 0, 0, 0.08, head);      // crâne
  bx(0.10, 0.10, 0.15, coat, 0, -0.04, 0.24, head);  // chanfrein
  cn(0.035, 0.09, 5, coat, -0.05, 0.10, 0.0, head);  // oreilles
  cn(0.035, 0.09, 5, coat, 0.05, 0.10, 0.0, head);
  // chanfrein argenté (armure de tête)
  bx(0.145, 0.10, 0.20, steel, 0, 0.045, 0.10, head);
  cn(0.02, 0.07, 4, steel, 0, 0.11, 0.20, head);     // pointe du chanfrein
  bx(0.15, 0.02, 0.03, leather, 0, -0.02, 0.16, head); // bride
  // yeux (petits points sombres pour la lecture de face)
  sp(0.014, hair, -0.055, 0.02, 0.16, head, 6);
  sp(0.014, hair, 0.055, 0.02, 0.16, head, 6);

  // caparaçon : pans vert à tours blanches + liseré or (ajustés près du corps)
  const caparison = grp(0, 0, 0, body);
  const panelL = bx(0.02, 0.30, 0.60, cloth, -0.165, -0.10, -0.02, caparison);
  const panelR = bx(0.02, 0.30, 0.60, cloth, 0.165, -0.10, -0.02, caparison);
  panelL.rotation.z = 0.14; panelR.rotation.z = -0.14;
  bx(0.30, 0.26, 0.02, cloth, 0, -0.10, -0.40, caparison);   // pan arrière
  bx(0.26, 0.08, 0.02, clothDark, 0, 0.06, 0.38, caparison); // collerette de poitrail
  // liserés or (bords inférieurs)
  bx(0.025, 0.025, 0.60, gold, -0.185, -0.245, -0.02, caparison);
  bx(0.025, 0.025, 0.60, gold, 0.185, -0.245, -0.02, caparison);
  bx(0.30, 0.025, 0.025, gold, 0, -0.225, -0.405, caparison);
  // tours blanches sur les pans
  const t1 = towerEmblem(white, 1.0); t1.position.set(-0.178, -0.07, 0.10); t1.rotation.y = -Math.PI / 2; caparison.add(t1);
  const t2 = towerEmblem(white, 1.0); t2.position.set(0.178, -0.07, 0.10); t2.rotation.y = Math.PI / 2; caparison.add(t2);
  const t3 = towerEmblem(white, 0.9); t3.position.set(-0.178, -0.07, -0.18); t3.rotation.y = -Math.PI / 2; caparison.add(t3);
  const t4 = towerEmblem(white, 0.9); t4.position.set(0.178, -0.07, -0.18); t4.rotation.y = Math.PI / 2; caparison.add(t4);
  const t5 = towerEmblem(white, 1.1); t5.position.set(0, -0.09, -0.412); t5.rotation.y = Math.PI; caparison.add(t5);

  // queue (pivot)
  const tail = grp(0, 0.10, -0.45, body);
  tail.rotation.x = 0.55;
  cn(0.05, 0.34, 5, hair, 0, -0.16, 0, tail);
  cn(0.035, 0.26, 5, hair, -0.03, -0.13, 0.02, tail);
  cn(0.035, 0.26, 5, hair, 0.03, -0.13, -0.02, tail);

  // selle + tapis + étriers
  const saddle = grp(0, 0.19, 0.0, body);
  bx(0.36, 0.03, 0.34, clothDark, 0, 0, 0, saddle);       // tapis vert sombre
  bx(0.26, 0.07, 0.26, leather, 0, 0.05, 0, saddle);      // siège cuir
  bx(0.10, 0.09, 0.06, leather, 0, 0.10, 0.12, saddle);   // pommeau
  bx(0.02, 0.22, 0.03, leather, -0.20, -0.10, 0.02, saddle); // étrivière G
  bx(0.02, 0.22, 0.03, leather, 0.20, -0.10, 0.02, saddle);
  cy(0.035, 0.035, 0.02, 8, steelDark, -0.20, -0.21, 0.02, saddle).rotation.z = Math.PI / 2; // étrier G
  cy(0.035, 0.035, 0.02, 8, steelDark, 0.20, -0.21, 0.02, saddle).rotation.z = Math.PI / 2;

  // jambes du cheval : pivot à l'épaule/hanche, genou articulé
  function horseLeg(x, z, front) {
    const hip = grp(x, 0.60, z, horse);
    bx(0.09, 0.32, 0.11, coat, 0, -0.16, 0, hip);          // haut de jambe
    const knee = grp(0, -0.32, 0, hip);
    bx(0.07, 0.24, 0.08, coat, 0, -0.12, 0, knee);         // canon
    bx(0.08, 0.06, 0.10, hair, 0, -0.26, 0.01, knee);      // sabot
    if (front) bx(0.10, 0.10, 0.02, steelDark, 0, -0.05, 0.06, knee); // protège-tibia
    return { hip, knee };
  }
  const legFL = horseLeg(-0.13, 0.30, true);
  const legFR = horseLeg(0.13, 0.30, true);
  const legBL = horseLeg(-0.14, -0.32, false);
  const legBR = horseLeg(0.14, -0.32, false);

  // ================= CAVALIER =================
  const rider = grp(0, 0.84, 0.0, root);
  bx(0.20, 0.12, 0.16, steelDark, 0, 0.04, 0, rider);     // bassin cuirassé
  const torso = grp(0, 0.10, 0, rider);
  torso.rotation.x = 0.12;
  bx(0.26, 0.24, 0.17, steel, 0, 0.15, 0, torso);         // plastron
  bx(0.22, 0.08, 0.15, steelDark, 0, 0.01, 0.01, torso);  // ceinture de plates
  sp(0.085, steel, -0.155, 0.25, 0, torso);               // épaulières
  sp(0.085, steel, 0.155, 0.25, 0, torso);
  cy(0.06, 0.07, 0.06, 8, steelDark, 0, 0.29, 0, torso);  // gorgerin
  // tête : heaume fermé + panache vert
  const headR = grp(0, 0.33, 0, torso);
  cy(0.085, 0.095, 0.15, 8, steel, 0, 0.05, 0, headR);
  cn(0.09, 0.07, 8, steel, 0, 0.155, 0, headR);
  bx(0.13, 0.015, 0.02, hair, 0, 0.06, 0.088, headR);     // fente de vision
  bx(0.02, 0.05, 0.10, steelDark, 0, 0.02, 0.09, headR);  // nasal
  const plume = cn(0.04, 0.26, 6, white, 0, 0.27, -0.03, headR); // panache blanc (réf. R24, lisible de loin)
  plume.rotation.x = -0.35;
  // bras G : écu (pivot épaule + coude)
  const armL = grp(-0.17, 0.22, 0, torso);
  bx(0.07, 0.19, 0.08, steel, 0, -0.09, 0, armL);
  const elbowL = grp(0, -0.19, 0, armL);
  elbowL.rotation.x = -0.55;
  bx(0.06, 0.17, 0.07, steelDark, 0, -0.08, 0, elbowL);
  const shield = grp(0, -0.17, 0.05, elbowL);
  bx(0.22, 0.24, 0.03, cloth, 0, 0, 0, shield);           // écu chauffant vert
  cn(0.11, 0.10, 4, cloth, 0, -0.16, 0, shield).rotation.x = Math.PI; // pointe
  bx(0.24, 0.03, 0.035, steel, 0, 0.11, 0, shield);       // bordure haute argent
  bx(0.03, 0.24, 0.035, steel, -0.11, 0, 0, shield);
  bx(0.03, 0.24, 0.035, steel, 0.11, 0, 0, shield);
  const tShield = towerEmblem(white, 1.3); tShield.position.set(0, 0.01, 0.02); shield.add(tShield);
  sp(0.035, steel, 0, -0.06, 0.025, shield, 8);           // bossette argent de l'écu
  // bras R : épée (pivot épaule + coude + poignet)
  const armR = grp(0.17, 0.22, 0, torso);
  bx(0.07, 0.19, 0.08, steel, 0, -0.09, 0, armR);
  const elbowR = grp(0, -0.19, 0, armR);
  elbowR.rotation.x = -0.35;
  bx(0.06, 0.17, 0.07, steelDark, 0, -0.08, 0, elbowR);
  const weapon = grp(0, -0.17, 0, elbowR);                // poignet = pivot de l'arme
  cy(0.016, 0.016, 0.09, 6, leather, 0, 0, 0, weapon);    // poignée
  bx(0.13, 0.02, 0.03, gold, 0, 0.05, 0, weapon);         // garde dorée
  bx(0.035, 0.46, 0.012, blade, 0, 0.29, 0, weapon);      // lame
  cn(0.024, 0.07, 4, blade, 0, 0.55, 0, weapon);          // pointe
  // cloche verte (pivot aux épaules, dans le dos)
  const cloak = grp(0, 0.26, -0.10, torso);
  cloak.rotation.x = 0.22;
  const cloakPanel = bx(0.30, 0.46, 0.02, cloth, 0, -0.23, -0.02, cloak);
  cloakPanel.rotation.x = 0.06;
  bx(0.30, 0.03, 0.025, gold, 0, -0.45, -0.02, cloak);    // liseré or du bas
  // jambes du cavalier : à califourchon (cuisse vers l'avant-bas, jambe le long du flanc)
  function riderLeg(side) {
    const thigh = grp(side * 0.11, 0.0, 0.02, rider);
    thigh.rotation.z = side * 0.55;
    thigh.rotation.x = -0.75;
    bx(0.08, 0.20, 0.09, steelDark, 0, -0.10, 0, thigh);
    const knee = grp(0, -0.20, 0, thigh);
    knee.rotation.x = 1.0;
    bx(0.07, 0.18, 0.08, steel, 0, -0.09, 0, knee);
    bx(0.08, 0.06, 0.15, leather, 0, -0.20, 0.04, knee);  // botte dans l'étrier
    return { thigh, knee };
  }
  riderLeg(-1); riderLeg(1);

  // ---------- parts exposées (contrat entities.js) ----------
  const parts = {
    legFL: legFL.hip, legFR: legFR.hip, legBL: legBL.hip, legBR: legBR.hip,
    weapon, armR,
  };

  // ---------- animation ----------
  // Galop indexé sur la DISTANCE parcourue (mandat) : la phase avance de
  // dist/STRIDE par frame ; à l'arrêt, retour amorti vers l'idle (respiration).
  const STRIDE = 4.2; // mètres monde par cycle de galop (post-échelle)
  function animate(rec, e, dt, time, moving, attacking) {
    const st = rec._knight || (rec._knight = {
      phase: (e.id * 0.37) % 1, lx: rec.group.position.x, lz: rec.group.position.z,
      spd: 0, blend: 0,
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

    // galop transverse simplifié : paires diagonales décalées d'un demi-cycle,
    // genoux pliés pendant la phase de vol, suspension par bob à 2 temps.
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
    body.position.y = 0.62 + bob + (moving ? 0 : Math.sin(time * 1.6 + e.id) * 0.008);
    body.rotation.x = Math.sin(p * 2) * 0.05 * b + speedN * 0.05;
    neck.rotation.x = -0.55 + Math.sin(p + 0.6) * 0.10 * b - speedN * 0.08;
    head.rotation.x = Math.sin(p + 1.0) * 0.06 * b;
    tail.rotation.z = Math.sin(time * 2.2 + e.id) * 0.15 + Math.sin(p) * 0.12 * b;
    tail.rotation.x = 0.55 + speedN * 0.25;

    // cavalier lié à la selle avec retard amorti, buste dissocié
    rider.position.y = 0.84 + bob * 0.55;
    torso.rotation.x = 0.12 + speedN * 0.20 + Math.sin(p + 0.4) * 0.05 * b;
    torso.rotation.y = Math.sin(p) * 0.05 * b;
    cloak.rotation.x = 0.22 + speedN * 0.40 + Math.sin(p + 0.8) * 0.12 * b
      + Math.sin(time * 3.0 + e.id) * 0.03;
    plume.rotation.x = -0.35 - speedN * 0.25 + Math.sin(p + 0.5) * 0.08 * b;

    // attaque : bras d'épée, torsion du buste, léger cabrage (sans retarder la sim)
    if (attacking && rec.swingTimer > 0) {
      const k = Math.max(0, Math.min(1, rec.swingTimer / 0.25));
      const s = Math.sin(k * Math.PI);
      armR.rotation.x = -s * 1.7;
      armR.rotation.z = -s * 0.3;
      weapon.rotation.x = -s * 0.9;
      torso.rotation.y += s * 0.35;
      body.rotation.x -= s * 0.10;
      neck.rotation.x -= s * 0.15;
    } else {
      armR.rotation.x *= 0.85;
      armR.rotation.z *= 0.85;
      weapon.rotation.x *= 0.85;
    }
  }

  return { group: root, parts, rig: { animate } };
}
