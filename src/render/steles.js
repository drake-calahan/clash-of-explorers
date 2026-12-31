// Marqueurs de stèles (phase 5 — Convergence) : menhir gravé + disque au sol
// de 7 m + anneau de jauge coloré par propriétaire. Lecture DÉFENSIVE de
// game.convergence (posé par sim/convergence.js) : si absent ou incomplet,
// les stèles s'affichent inertes (gris, pas de disque actif).
// Render only : ne jamais muter la sim.
import * as THREE from '../../vendor/three.module.js';
import { altAt } from '../core/mapgen.js';

export const STELE_RADIUS = 7; // mètres — disque de capture (01-REGLES.md)

const OWNER_COLORS = { 0: 0x9a9aa0, 1: 0x2e6b34, 2: 0xb03a2e };

function ownerColor(game, owner) {
  // Couleur d'équipe réelle du joueur propriétaire (gère les miroirs)
  if (!owner) return OWNER_COLORS[0];
  const p = game.players && game.players[owner];
  if (p && p.color) return new THREE.Color(p.color).getHex();
  return OWNER_COLORS[owner] || OWNER_COLORS[0];
}

export function createSteleMarkers(scene, game) {
  const steles = (game.map && game.map.steles) || [];
  const markers = [];
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8a92, roughness: 0.95, flatShading: true });
  const runeMat = new THREE.MeshStandardMaterial({ color: 0x6a6a72, roughness: 0.9, emissive: 0x222233, emissiveIntensity: 0.6 });

  steles.forEach((s, i) => {
    const g = new THREE.Group();
    const alt = altAt(game.map, s.x, s.z);
    g.position.set(s.x, alt, s.z);

    // Menhir : pierre levée taillée (5 côtés), ~2,4 m
    const menhir = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 2.4, 5), stoneMat);
    menhir.position.y = 1.2;
    menhir.rotation.y = i * 1.3;
    menhir.castShadow = true;
    menhir.receiveShadow = true;
    g.add(menhir);
    // Chapelure sommitale
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.5, 5), stoneMat);
    cap.position.y = 2.6;
    cap.rotation.y = i * 1.3;
    cap.castShadow = true;
    g.add(cap);
    // Anneau runique gravé (torus autour du menhir à 1,5 m)
    const rune = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 6, 16), runeMat.clone());
    rune.position.y = 1.5;
    rune.rotation.x = Math.PI / 2;
    g.add(rune);

    // Disque au sol (rayon 7 m) — visible seulement une fois éveillée
    const diskMat = new THREE.MeshBasicMaterial({
      color: OWNER_COLORS[0], transparent: true, opacity: 0.10,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const disk = new THREE.Mesh(new THREE.CircleGeometry(STELE_RADIUS, 40), diskMat);
    disk.rotation.x = -Math.PI / 2;
    disk.position.y = 0.06;
    disk.visible = false;
    g.add(disk);
    // Liseré du disque
    const rimMat = new THREE.MeshBasicMaterial({
      color: OWNER_COLORS[0], transparent: true, opacity: 0.5,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const rim = new THREE.Mesh(new THREE.RingGeometry(STELE_RADIUS - 0.15, STELE_RADIUS, 48), rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.07;
    rim.visible = false;
    g.add(rim);

    // Anneau de jauge : arc proportionnel à |gauge|/10, couleur du camp leader
    const gaugeMat = new THREE.MeshBasicMaterial({
      color: OWNER_COLORS[0], transparent: true, opacity: 0.85,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const gauge = new THREE.Mesh(new THREE.RingGeometry(STELE_RADIUS - 0.55, STELE_RADIUS - 0.3, 48, 1, 0, 0.001), gaugeMat);
    gauge.rotation.x = -Math.PI / 2;
    gauge.position.y = 0.08;
    gauge.visible = false;
    g.add(gauge);

    // Bannière de propriété (petit étendard au sommet du menhir)
    const bannerMat = new THREE.MeshStandardMaterial({ color: OWNER_COLORS[0], side: THREE.DoubleSide, roughness: 0.9 });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), bannerMat);
    banner.position.set(0.45, 2.9, 0);
    banner.visible = false;
    g.add(banner);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 5),
      new THREE.MeshStandardMaterial({ color: 0x4a3f28, roughness: 0.9 }));
    pole.position.set(0.1, 2.9, 0);
    pole.visible = false;
    g.add(pole);

    scene.add(g);
    markers.push({ index: i, group: g, menhir, rune, disk, rim, gauge, banner, pole, x: s.x, z: s.z });
  });
  return markers;
}

// Met à jour l'affichage depuis game.convergence (défensif : tout optionnel).
export function updateSteleMarkers(markers, game, time) {
  const conv = game.convergence;
  const awakened = !!(conv && conv.awakened);
  for (const m of markers) {
    const st = conv && conv.steles ? conv.steles[m.index] : null;
    const gauge = st ? (st.gauge || 0) : 0;
    const owner = st ? (st.owner || 0) : 0;
    const contested = st ? !!st.contested : false;

    m.disk.visible = awakened;
    m.rim.visible = awakened;
    m.gauge.visible = awakened && Math.abs(gauge) > 0.05;
    m.banner.visible = awakened && owner !== 0;
    m.pole.visible = awakened && owner !== 0;

    if (awakened) {
      const col = ownerColor(game, owner);
      const leadCol = gauge > 0 ? ownerColor(game, 1) : ownerColor(game, 2);
      m.disk.material.color.setHex(col);
      m.disk.material.opacity = contested ? 0.16 : 0.10;
      m.rim.material.color.setHex(contested ? 0xd8d8d8 : col);
      // Jauge : arc de |gauge|/10 du cercle, couleur du camp qui mène
      const frac = Math.min(1, Math.abs(gauge) / 10);
      m.gauge.geometry.dispose();
      m.gauge.geometry = new THREE.RingGeometry(
        STELE_RADIUS - 0.55, STELE_RADIUS - 0.3, 48, 1,
        gauge >= 0 ? 0 : Math.PI, Math.max(0.001, frac * Math.PI));
      m.gauge.material.color.setHex(leadCol);
      m.banner.material.color.setHex(col);
      // Rune : pulse si contestée, lueur douce sinon
      const pulse = contested ? 0.6 + 0.4 * Math.sin(time * 6 + m.index) : 0.5 + 0.2 * Math.sin(time * 2 + m.index);
      m.rune.material.emissiveIntensity = pulse;
      m.rune.material.emissive.setHex(contested ? 0x883333 : (owner ? col : 0x222233));
      // Bannière au vent
      m.banner.rotation.y = Math.sin(time * 2.2 + m.index * 2) * 0.25;
    } else {
      // Inerte : menhir gris, rune éteinte
      m.rune.material.emissiveIntensity = 0.15;
    }
  }
}
