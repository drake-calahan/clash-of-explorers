// Impacts différenciés par matériau (table 00-MANDAT §3) — recipes d'effets par
// surface, qualifiées par cause / surface / direction / distance.
// Référence de style : src/render/rigs/knight.js (contrat documenté en tête de
// fichier, helpers locaux, factory unique exportée, zéro dépendance hors
// Three.js vendorisé).
//
// Contrat d'intégration :
// - createImpactEffects({ scene, particles }) → { spawnSteelImpact, spawnWoodImpact,
//   spawnStoneImpact, spawnWaterImpact, spawnPowderImpact, spawnHoofDust, update, clear }.
//   scene = THREE.Scene du sceneKit ; particles = l'instance ParticleSystem
//   existante (src/render/effects.js). TOUTES les particules billboard puisent
//   dans son pool partagé (budget MAX_PARTICLES = 400) via particles.spawn().
// - Ce module ne possède en propre QUE les quads que le pool billboard ne peut
//   pas exprimer : ondes (anneaux au sol), marques au sol éphémères, traits
//   d'arrêt de flèche. Petits pools dédiés (MAX_RINGS / MAX_MARKS / MAX_STREAKS),
//   géométrie PlaneGeometry(1,1) et texture radiale RÉUTILISÉES depuis
//   particles.geo / particles.tex.
// - Câblage main.js (par l'intégrateur) :
//   const impacts = createImpactEffects({ scene: sceneKit.scene, particles });
//   impacts.update(dtReal) une fois par frame (ordre libre vis-à-vis de
//   particles.update, qui reste inchangé) ; impacts.clear() au même endroit
//   que particles.clear().
// - Signatures — ATTENTION, deux conventions d'ordre d'axes coexistent :
//   spawnSteelImpact(x, y, z, dirX?, dirZ?, dist?)  — acier sur acier
//   spawnWoodImpact(x, y, z, dirX?, dirZ?, dist?)   — flèche sur bois
//   spawnStoneImpact(x, y, z, dist?)                — pierre de siège
//   spawnPowderImpact(x, y, z, dist?)               — poudre / feu
//   spawnWaterImpact(x, z, y, dist?)                — eau ; ORDRE (x, z, y)
//   spawnHoofDust(x, z, y, intensity?)              — galops ; ORDRE (x, z, y)
//   (ordres (x, z, y) imposés par le mandat pour ces deux-là, contrairement à
//   ParticleSystem.spawn(x, y, z, opts)).
// - dirX/dirZ = direction de l'impact (attaquant -> cible), normalisée en
//   interne ; passer 0, 0 si inconnue = orientation aléatoire de repli.
// - dist (optionnel) : distance XZ cible caméra -> impact passée par main.js ;
//   atténuation LOD des COUNTS au-delà de NEAR_DIST (protection du budget
//   pool 400). KI-25 : pour la lisibilité au zoom tactique, les TAILLES des
//   signaux passent par une compensation de perspective (opt minScreenPx de
//   ParticleSystem.spawn, cf. effects.js) basée sur la distance caméra RÉELLE
//   (particles.camDistance), et les signaux brefs (flash, trait d'arrêt)
//   voient leur vie allongée avec la distance (lifeAtDist ci-dessous).
//   En rapproché (< 20 m caméra) tout est strictement inchangé.
// - Brouillard de guerre : AUCUNE fonction de ce module ne teste la visibilité.
//   Si le masquage des effets en zone non visible est voulu, l'intégrateur
//   doit filtrer EN AMONT (le terrain n'expose pas de requête de visibilité
//   par position : fogMesh drapé + fogHidden par ressource uniquement).
// - Priorité budget : les impacts de combat puisent sans réserve (spawn
//   abandonne silencieusement quand le pool est vide) ; le seul effet ambiant,
//   spawnHoofDust, est sauté quand particles.pool.length < HOOF_DUST_RESERVE
//   afin de garantir la priorité aux signaux de combat.

import * as THREE from '../../../vendor/three.module.js';

const MAX_RINGS = 10;    // ondes d'eau simultanées
const MAX_MARKS = 8;     // marques au sol (pierre de siège) simultanées
const MAX_STREAKS = 8;   // traits d'arrêt de flèche simultanés
const HOOF_DUST_RESERVE = 80; // pool minimal préservé pour les signaux de combat
const NEAR_DIST = 35;    // pas d'atténuation en deçà (mètres)
const FAR_DIST = 90;     // atténuation maximale au-delà

// Atténuation LOD par distance : 1 près de la caméra, 0.35 au-delà de FAR_DIST.
function lodFactor(dist) {
  if (!dist || dist <= NEAR_DIST) return 1;
  if (dist >= FAR_DIST) return 0.35;
  return 1 - ((dist - NEAR_DIST) / (FAR_DIST - NEAR_DIST)) * 0.65;
}

// KI-25 : vie des signaux brefs (flash central, trait d'arrêt) allongée avec
// la distance caméra RÉELLE — 0,1 s (~6 frames) est imperceptible à 42 m.
// Vie historique préservée en rapproché (d ≤ LIFE_NEAR) et sans caméra (d = 0).
const LIFE_NEAR = 20;      // m : en deçà, vie inchangée
const LIFE_EXT_MAX = 0.15; // s : allongement maximal ajouté à la vie de base
function lifeAtDist(d, baseLife) {
  if (!d || d <= LIFE_NEAR) return baseLife;
  return baseLife + Math.min(LIFE_EXT_MAX, (d - LIFE_NEAR) * 0.004);
}

// Texture d'anneau doux (bande radiale floue), générée une fois — bords doux
// conformes à docs/ART_DIRECTION.md §4 (pas d'arêtes dures).
function makeRingTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 12, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createImpactEffects({ scene, particles }) {
  // Ressources partagées réutilisées (zéro géométrie/texture en double).
  const quadGeo = particles.geo;   // PlaneGeometry(1, 1)
  const softTex = particles.tex;   // texture radiale douce
  const ringTex = makeRingTexture();

  // ---------- pools dédiés (quads non-billboard) ----------
  function makePool(n, geo, material) {
    const free = [];
    const active = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, material.clone());
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      free.push(m);
    }
    return { free, active };
  }

  // Ondes : anneau transparent à plat qui grandit et s'efface.
  const rings = makePool(MAX_RINGS, quadGeo, new THREE.MeshBasicMaterial({
    color: 0xbfe8f0, transparent: true, depthWrite: false, map: ringTex, side: THREE.DoubleSide,
  }));
  // Marques au sol : tache sombre douce (texture radiale partagée), fondu long.
  const marks = makePool(MAX_MARKS, quadGeo, new THREE.MeshBasicMaterial({
    color: 0x2e241a, transparent: true, depthWrite: false, map: softTex,
    polygonOffset: true, polygonOffsetFactor: -1,
  }));
  // Traits d'arrêt : segment fin aligné sur la direction du tir.
  const streakGeo = new THREE.BoxGeometry(0.025, 0.025, 1);
  const streaks = makePool(MAX_STREAKS, streakGeo, new THREE.MeshBasicMaterial({
    color: 0xd9c9a3, transparent: true, depthWrite: false,
  }));

  function spawnRing(x, y, z, from, to, life, opacity, colorHex = 0xbfe8f0) {
    const mesh = rings.free.pop();
    if (!mesh) return;
    mesh.visible = true;
    // couleur posée à chaque spawn : le pool d'anneaux est partagé eau/pierre
    mesh.material.color.setHex(colorHex);
    mesh.position.set(x, y, z);
    mesh.rotation.set(-Math.PI / 2, 0, 0); // à plat, normale +Y
    mesh.scale.setScalar(from);
    mesh.material.opacity = opacity;
    rings.active.push({ mesh, life, maxLife: life, from, to, opacity });
  }

  function spawnMark(x, y, z, size) {
    const mesh = marks.free.pop();
    if (!mesh) return;
    mesh.visible = true;
    mesh.position.set(x, y + 0.06, z);
    mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2); // à plat + yaw aléatoire
    mesh.scale.setScalar(size * 0.7);
    mesh.material.opacity = 0.5;
    marks.active.push({ mesh, life: 5, maxLife: 5, from: size * 0.7, to: size * 1.5, opacity: 0.5 });
  }

  // widthBoost (KI-25) : élargissement du segment avec la distance (2,5 cm de
  // large ≈ 0,5 px à 42 m, invisible) ; life : vie du trait (allongée à distance).
  function spawnStreak(x, y, z, dx, dz, len, widthBoost = 1, life = 0.15) {
    const mesh = streaks.free.pop();
    if (!mesh) return;
    mesh.visible = true;
    // le segment s'étend en arrière le long de -dir, sa pointe au point d'impact
    mesh.position.set(x - dx * len * 0.5, y, z - dz * len * 0.5);
    mesh.rotation.set(0, Math.atan2(dx, dz), 0); // +Z aligné sur (dx, dz)
    mesh.scale.set(widthBoost, widthBoost, len);
    mesh.material.opacity = 0.85;
    streaks.active.push({ mesh, life, maxLife: life, opacity: 0.85 });
  }

  // ---------- acier sur acier (slash/pierce sur armure lourde) ----------
  // Éventail TANGENT d'étincelles additives jaune-blanc, gravité forte, ~0,3 s.
  // dir = direction du coup ; l'éventail part sur l'axe tangent (perpendiculaire
  // au coup dans le plan XZ), des deux côtés, avec composante verticale, plus un
  // faible retour vers l'attaquant. Sans dir (0,0) : orientation aléatoire.
  function spawnSteelImpact(x, y, z, dirX = 0, dirZ = 0, dist = 0) {
    const f = lodFactor(dist);
    const s = 0.6 + 0.4 * f;
    const d = particles.camDistance(x, y, z); // distance caméra RÉELLE (KI-25)
    // flash central additif bref : sans lui, un éventail d'étincelles de
    // 0,14 m reste illisible au zoom tactique (quelques px par particule).
    // KI-25 : vie allongée avec la distance + taille écran minimale garantie.
    particles.spawn('steel_flash', x, y, z, {
      count: 1, life: lifeAtDist(d, 0.1), lifeJitter: false, scale: s,
      spread: 0.05, spreadY: 0.05, minScreenPx: 10,
    });
    const base = (dirX || dirZ) ? Math.atan2(dirZ, dirX) : Math.random() * Math.PI * 2;
    const tang = base + Math.PI / 2;
    const tx = Math.cos(tang), tz = Math.sin(tang);
    // éventail tangent, deux côtés, deux teintes jaune-blanc
    // KI-25 : minScreenPx 7 — une étincelle de 0,14 m ne faisait que ~3 px à 42 m.
    particles.spawn('steel_spark', x, y, z, {
      count: Math.max(2, Math.round(5 * f)), dirX: tx, dirZ: tz, cone: 0.55,
      up: 1.6, color: 0xfff6dc, spread: 0.12, spreadY: 0.15, scale: s,
      minScreenPx: 7,
    });
    particles.spawn('steel_spark', x, y, z, {
      count: Math.max(2, Math.round(5 * f)), dirX: -tx, dirZ: -tz, cone: 0.55,
      up: 1.6, color: 0xffdf8e, spread: 0.12, spreadY: 0.15, scale: s,
      minScreenPx: 7,
    });
    // retour vers l'attaquant
    particles.spawn('steel_spark', x, y, z, {
      count: Math.max(1, Math.round(3 * f)), dirX: -Math.cos(base), dirZ: -Math.sin(base),
      cone: 0.4, up: 1.2, color: 0xfff1c4, spread: 0.1, spreadY: 0.1, scale: s,
      minScreenPx: 7,
    });
  }

  // ---------- flèche sur bois ----------
  // Trait arrêté (segment fin aligné sur le tir, pointe au point d'impact,
  // ~0,15 s) + éclisses directionnelles brunes DANS LE FIL (axe du tir) :
  // gros du lot en retour vers le tireur, quelques éclisses vers l'avant.
  function spawnWoodImpact(x, y, z, dirX = 0, dirZ = 0, dist = 0) {
    const f = lodFactor(dist);
    const s = 0.6 + 0.4 * f;
    const d = particles.camDistance(x, y, z); // distance caméra RÉELLE (KI-25)
    const base = (dirX || dirZ) ? Math.atan2(dirZ, dirX) : Math.random() * Math.PI * 2;
    const dx = Math.cos(base), dz = Math.sin(base);
    particles.spawn('wood_splinter', x, y, z, {
      count: Math.max(2, Math.round(5 * f)), dirX: -dx, dirZ: -dz, cone: 0.35,
      up: 1.1, color: 0x8a5f33, spread: 0.1, spreadY: 0.12, scale: s,
      minScreenPx: 6, // KI-25 : éclisses lisibles au zoom tactique
    });
    particles.spawn('wood_splinter', x, y, z, {
      count: Math.max(1, Math.round(2 * f)), dirX: dx, dirZ: dz, cone: 0.3,
      up: 0.9, color: 0x6e4a26, spread: 0.1, spreadY: 0.12, scale: s,
      minScreenPx: 6,
    });
    // KI-25 : trait élargi (continu à partir de 20 m, plafonné ×5) et vie
    // allongée avec la distance ; strictement inchangé en rapproché.
    const wb = d > LIFE_NEAR ? Math.min(5, 1 + (d - LIFE_NEAR) / 6) : 1;
    spawnStreak(x, y, z, dx, dz, 0.9 + Math.random() * 0.5, wb, lifeAtDist(d, 0.15));
  }

  // ---------- pierre de siège (projectile 'stone', blunt/siege) ----------
  // Terre + fragments balistiques (rebondissent sur le sol via le pool) +
  // poussière lourde basse (gros sprites qui grossissent en fondant, près du
  // sol) + marque au sol éphémère (~5 s). y = altitude du sol (altAt).
  function spawnStoneImpact(x, y, z, dist = 0) {
    const f = lodFactor(dist);
    const s = 0.6 + 0.4 * f;
    const d = particles.camDistance(x, y, z); // distance caméra RÉELLE (KI-25)
    particles.spawn('stone_dirt', x, y + 0.1, z, {
      count: Math.max(2, Math.round(8 * f)), up: 2.2, scale: s, spread: 0.35,
      minScreenPx: 6, // KI-25
    });
    particles.spawn('stone_fragment', x, y + 0.1, z, {
      count: Math.max(2, Math.round(6 * f)), up: 2.8, scale: s, spread: 0.3,
      minScreenPx: 6, // KI-25
    });
    particles.spawn('stone_dust', x, y + 0.15, z, {
      count: Math.max(2, Math.round(7 * f)), up: 0.4, scale: s * 1.2,
      spread: 0.5, spreadY: 0.1, lifeMin: 0.7, lifeMax: 1.3,
    });
    spawnMark(x, y, z, 1.1 + Math.random() * 0.5);
    // KI-25 (composante « signal ») : anneau d'onde au sol couleur poussière
    // pour les impacts lourds, UNIQUEMENT à distance (rapproché inchangé).
    // Sobre : un seul anneau, pool partagé avec les ondes d'eau (abandon
    // silencieux si épuisé) ; hauteur calée comme la marque au sol (y + 0.06).
    if (d > LIFE_NEAR) spawnRing(x, y + 0.06, z, 0.6, 3.4, 0.55, 0.5, 0xb8a288);
  }

  // ---------- eau ----------
  // ORDRE DES AXES IMPOSÉ PAR LE MANDAT : spawnWaterImpact(x, z, y).
  // y = altitude de la surface de l'eau (WATER_LEVEL côté sim). Le déclenchement
  // (case sous le niveau d'eau) est décidé par L'INTEGRATEUR, pas ici.
  // Couronne basse (gouttes qui montent peu et retombent vite, recyclées au
  // contact de la surface via floorY/killOnFloor) + écume centrale brève +
  // onde : anneau transparent qui grandit et s'efface (~0,9 s).
  function spawnWaterImpact(x, z, y, dist = 0) {
    const f = lodFactor(dist);
    const s = 0.6 + 0.4 * f;
    particles.spawn('water_drop', x, y + 0.05, z, {
      count: Math.max(3, Math.round(10 * f)), up: 1.6, speed: 2.0, scale: s,
      spread: 0.25, spreadY: 0.05, floorY: y, killOnFloor: true,
      lifeMin: 0.3, lifeMax: 0.55, minScreenPx: 6, // KI-25
    });
    particles.spawn('water_foam', x, y + 0.08, z, {
      count: Math.max(1, Math.round(3 * f)), scale: s,
      spread: 0.15, spreadY: 0.05, life: 0.15, lifeJitter: false,
      minScreenPx: 8, // KI-25
    });
    spawnRing(x, y + 0.04, z, 0.35, 2.8, 0.9, 0.5);
  }

  // ---------- poudre (dmgType 'fire' / projectile 'fire') ----------
  // Flash bref cœur blanc chaud (0-120 ms, vie exacte 0,12 s) + fumée dense qui
  // REFROIDIT (couleur interpolée chaud -> froid sur la vie) et DÉRIVE (vent
  // constant tiré par impact), vie 0,4-3 s + braises additives scintillantes.
  function spawnPowderImpact(x, y, z, dist = 0) {
    const f = lodFactor(dist);
    const s = 0.6 + 0.4 * f;
    const d = particles.camDistance(x, y, z); // distance caméra RÉELLE (KI-25)
    particles.spawn('powder_flash', x, y + 0.15, z, {
      count: Math.max(1, Math.round(2 * f)), life: lifeAtDist(d, 0.12), lifeJitter: false,
      scale: s, spread: 0.1, spreadY: 0.1, minScreenPx: 12, // KI-25
    });
    const wa = Math.random() * Math.PI * 2;
    const w = 0.25 + Math.random() * 0.45;
    particles.spawn('powder_smoke', x, y + 0.2, z, {
      count: Math.max(3, Math.round(8 * f)), up: 1.1, scale: s,
      spread: 0.3, spreadY: 0.2, lifeMin: 0.4, lifeMax: 3.0,
      colorEnd: 0x3c3c44, drag: 0.8,
      windX: Math.cos(wa) * w, windZ: Math.sin(wa) * w,
    });
    particles.spawn('ember', x, y + 0.15, z, {
      count: Math.max(2, Math.round(5 * f)), up: 0.9, scale: s,
      spread: 0.2, spreadY: 0.15, lifeMin: 0.5, lifeMax: 1.4,
      drag: 0.5, flicker: 18, minScreenPx: 6, // KI-25
    });
  }

  // ---------- poussière de galop (optionnel) ----------
  // ORDRE DES AXES IMPOSÉ PAR LE MANDAT : spawnHoofDust(x, z, y, intensity).
  // Effet AMBIANT : sauté si le pool partagé passe sous HOOF_DUST_RESERVE afin
  // de garantir la priorité aux signaux de combat. intensity ~0..2 (1 = galop
  // normal) module le nombre et la taille des bouffées. y = altitude du sol.
  function spawnHoofDust(x, z, y, intensity = 1) {
    if (particles.pool.length < HOOF_DUST_RESERVE) return;
    const n = Math.max(1, Math.min(4, Math.round(intensity * 2)));
    particles.spawn('hoof_dust', x, y + 0.08, z, {
      count: n, up: 0.35, spread: 0.18, spreadY: 0.05,
      lifeMin: 0.35, lifeMax: 0.6,
      scale: 0.8 + 0.2 * Math.min(2, intensity),
    });
  }

  // ---------- update / clear ----------
  // Ne met à jour QUE les quads dédiés (anneaux, marques, traits) ; les
  // particules billboard sont mises à jour par particles.update(dt, camera),
  // appel existant dans main.js, inchangé.
  let visible;
  function updatePool(pool, dt, anim) {
    for (let i = pool.active.length - 1; i >= 0; i--) {
      const r = pool.active[i];
      r.life -= dt;
      if (r.life <= 0 || (visible && !visible(r.mesh.position))) {
        r.mesh.visible = false;
        pool.free.push(r.mesh);
        pool.active.splice(i, 1);
        continue;
      }
      anim(r, Math.max(0, r.life / r.maxLife));
    }
  }

  function update(dt,inSight) {
    visible=inSight;
    updatePool(rings, dt, (r, k) => {
      r.mesh.scale.setScalar(r.from + (r.to - r.from) * (1 - k));
      r.mesh.material.opacity = r.opacity * k;
    });
    updatePool(marks, dt, (r, k) => {
      r.mesh.scale.setScalar(r.from + (r.to - r.from) * (1 - k));
      r.mesh.material.opacity = r.opacity * k * k; // fondu adouci en fin de vie
    });
    updatePool(streaks, dt, (r, k) => {
      r.mesh.material.opacity = r.opacity * k;
    });
  }

  function clear() {
    for (const pool of [rings, marks, streaks]) {
      for (const r of pool.active) { r.mesh.visible = false; pool.free.push(r.mesh); }
      pool.active.length = 0;
    }
  }

  return {
    spawnSteelImpact, spawnWoodImpact, spawnStoneImpact,
    spawnWaterImpact, spawnPowderImpact, spawnHoofDust,
    update, clear,
  };
}
