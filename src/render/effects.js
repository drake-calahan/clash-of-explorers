// Système de particules léger (pool) : étincelles de coup, poussière d'impact,
// éclats d'embuscade, braises, traînées de projectiles.
// Direction artistique (docs/ART_DIRECTION.md §4) : sprites ronds doux
// (texture radiale générée en canvas), blending additif pour les éclats
// lumineux, blending normal pour les poussières qui grossissent en fondant.
// Fini les particules carrées à arêtes dures.
//
// Contrat d'intégration (existant inchangé, extensions documentées dans spawn) :
// - new ParticleSystem(scene) ; scene = THREE.Scene du sceneKit.
// - spawn(type, x, y, z, opts) — type = clé de STYLE ; l'opts historique
//   { count, color, scale, up } reste valide tel quel (usage main.js inchangé).
// - update(dt, camera) — billboard caméra, gravité, rebond au sol (floorY).
// - clear() — rend toutes les particules actives au pool.
// - Pool partagé unique (MAX_PARTICLES) : à court de meshes, spawn abandonne
//   silencieusement le reste du lot. Les impacts différenciés par matériau
//   (src/render/fx/impacts.js) puisent dans CE pool via spawn() et gèrent la
//   priorité budget côté appelant (réserve pour les effets ambiants).
// - Styles ajoutés pour les impacts matériau (consommés par fx/impacts.js) :
//   steel_spark, wood_splinter, stone_dirt, stone_fragment, stone_dust,
//   water_drop, water_foam, powder_flash, powder_smoke, ember, hoof_dust.

import * as THREE from '../../vendor/three.module.js';

const MAX_PARTICLES = 400;

// --- KI-25 : taille écran minimale optionnelle (opt minScreenPx de spawn) ---
// Calibration : fov vertical 50° (scene.js) et viewport ~840 px de haut ; un
// objet de 0,14 m à 42 m y fait ~3 px (mesure KI-25), soit SCREEN_K ≈ 900 px
// par mètre d'objet à 1 m de distance : px ≈ SCREEN_K * tailleMonde / distance.
const SCREEN_K = 900;
const MIN_PX_NEAR = 20;     // m : en deçà, aucune compensation (rapproché inchangé)
const MIN_PX_MAX_BOOST = 3; // grossissement max vs taille normale (anti-abus)

// Texture radiale douce (dégradé blanc -> transparent), générée une fois
function makeSoftTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const STYLE = {
  hit_slash:  { color: 0xfff0d0, size: 0.16, count: 5, speed: 3, life: 0.35, gravity: 9, additive: true },
  hit_pierce: { color: 0xffe08a, size: 0.14, count: 4, speed: 3.5, life: 0.3, gravity: 9, additive: true },
  hit_blunt:  { color: 0xd8d8d8, size: 0.2, count: 6, speed: 2.5, life: 0.4, gravity: 10, additive: false, grow: 1.6 },
  hit_fire:   { color: 0xff7a2a, size: 0.22, count: 7, speed: 2.5, life: 0.5, gravity: -2, additive: true },
  hit_magic:  { color: 0x9ad8ff, size: 0.2, count: 7, speed: 2, life: 0.55, gravity: -1, additive: true },
  dust:       { color: 0xa89878, size: 0.22, count: 6, speed: 1.5, life: 0.6, gravity: 2, additive: false, grow: 2.2 },
  ambush:     { color: 0xff3a3a, size: 0.24, count: 10, speed: 4, life: 0.5, gravity: 0, additive: true },
  deposit:    { color: 0xe6c35c, size: 0.14, count: 6, speed: 1.8, life: 0.5, gravity: 4, additive: true },
  refined:    { color: 0xffa03a, size: 0.16, count: 5, speed: 1.2, life: 0.7, gravity: -3, additive: true },
  death:      { color: 0x6a5a4a, size: 0.24, count: 8, speed: 2, life: 0.7, gravity: 6, additive: false, grow: 2.0 },
  build:      { color: 0xc9b48a, size: 0.2, count: 8, speed: 2, life: 0.6, gravity: 5, additive: false, grow: 1.8 },
  trail:      { color: 0xffe8b0, size: 0.1, count: 1, speed: 0.2, life: 0.22, gravity: 0, additive: true },
  // --- impacts différenciés par matériau (consommés par src/render/fx/impacts.js) ---
  // Tailles calibrées pour être LISIBLES au zoom tactique de jeu (35-50 m) :
  // une étincelle de 7 cm y fait 2 px et disparaît. Ordre de grandeur visé :
  // étincelle ~0,14 m, éclat ~0,15-0,17 m, goupe de fumée ~0,4 m qui grossit.
  steel_spark:    { color: 0xfff1c4, size: 0.14,  count: 9,  speed: 4.5, life: 0.35, gravity: 11,   additive: true },
  steel_flash:    { color: 0xfff6dc, size: 0.5,   count: 1,  speed: 0.2, life: 0.1,  gravity: 0,    additive: true },
  wood_splinter:  { color: 0x8a5f33, size: 0.11,  count: 7,  speed: 3.2, life: 0.45, gravity: 10,   additive: false },
  stone_dirt:     { color: 0x7a6247, size: 0.17,  count: 8,  speed: 4.2, life: 0.6,  gravity: 12,   additive: false },
  stone_fragment: { color: 0x5a5648, size: 0.15,  count: 6,  speed: 5.5, life: 0.8,  gravity: 13,   additive: false },
  stone_dust:     { color: 0xa89878, size: 0.38,  count: 7,  speed: 1.1, life: 1.0,  gravity: 1.5,  additive: false, grow: 2.6 },
  water_drop:     { color: 0xbfd9e8, size: 0.14,  count: 10, speed: 2.2, life: 0.45, gravity: 9.5,  additive: false },
  water_foam:     { color: 0xe8f6ff, size: 0.3,   count: 3,  speed: 0.8, life: 0.15, gravity: 2,    additive: true },
  powder_flash:   { color: 0xfff4d6, size: 0.85,  count: 2,  speed: 0.6, life: 0.12, gravity: 0,    additive: true },
  powder_smoke:   { color: 0x6b5d4f, size: 0.42,  count: 8,  speed: 0.7, life: 1.6,  gravity: -0.6, additive: false, grow: 2.6 },
  ember:          { color: 0xff8a3a, size: 0.12,  count: 5,  speed: 1.6, life: 1.0,  gravity: -1.2, additive: true },
  hoof_dust:      { color: 0xa89878, size: 0.18,  count: 2,  speed: 0.7, life: 0.5,  gravity: 1.2,  additive: false, grow: 2.2 },
};

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.active = [];
    // Dernière caméra vue dans update() : utilisée par spawn (opt minScreenPx,
    // KI-25) et par fx/impacts.js (camDistance) pour compenser la perspective
    // au zoom tactique. Null tant qu'update n'a pas encore été appelé.
    this.viewCamera = null;
    this.tex = makeSoftTexture();
    this.geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, depthWrite: false, map: this.tex,
      }));
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.pool.push(m);
    }
  }

  // Distance 3D entre la dernière caméra connue (update) et un point du monde.
  // Retourne 0 si aucune caméra n'est connue : les appelants retombent alors
  // sur leur comportement historique (pas de compensation KI-25).
  camDistance(x, y, z) {
    const cam = this.viewCamera;
    if (!cam) return 0;
    const dx = cam.position.x - x, dy = cam.position.y - y, dz = cam.position.z - z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  // opts (tous optionnels ; les clés historiques count/color/scale/up sont
  // strictement inchangées) :
  // - speed, size, life, gravity : remplacent les valeurs du style.
  // - lifeMin/lifeMax : vie tirée uniformément dans [lifeMin, lifeMax] par
  //   particule (maxLife = vie tirée, fondu linéaire exact) ; prioritaire sur life.
  // - lifeJitter: false : vie exacte = life, sans le tirage historique 0.7-1.3.
  // - dirX/dirZ + cone : direction de base et demi-angle du cône de dispersion
  //   (radians). Sans dir, tirage uniforme 0..2π (comportement historique).
  // - spread/spreadY : dispersion de position (défauts 0.3 / 0.4, inchangés).
  // - colorEnd : couleur cible interpolée sur la vie (refroidissement de fumée).
  // - drag : amortissement des vitesses par seconde (0 = aucun, défaut).
  // - windX/windZ : dérive constante ajoutée au déplacement (fumée qui dérive).
  // - flicker : fréquence (rad/s) de scintillement d'opacité (braises).
  // - floorY : altitude du plan de sol (défaut 0.05, comportement historique) ;
  //   killOnFloor: true = la particule est recyclée au contact au lieu de rebondir
  //   (gouttes qui rejoignent la surface de l'eau).
  // - minScreenPx : taille écran minimale visée en pixels (KI-25, réservé aux
  //   signaux de combat de fx/impacts.js). Au-delà de MIN_PX_NEAR mètres caméra,
  //   la particule est grossie pour garantir cette taille à l'écran
  //   (compensation de perspective), plafonnée à MIN_PX_MAX_BOOST × sa taille
  //   normale. Sans effet en rapproché, ni tant que la caméra est inconnue.
  spawn(type, x, y, z, opts = {}) {
    const st = STYLE[type] || STYLE.dust;
    const count = opts.count || st.count;
    const spd = opts.speed || st.speed;
    const baseLife = opts.life || st.life;
    const gravity = opts.gravity !== undefined ? opts.gravity : st.gravity;
    const baseSize = opts.size || st.size;
    const spread = opts.spread !== undefined ? opts.spread : 0.3;
    const spreadY = opts.spreadY !== undefined ? opts.spreadY : 0.4;
    const hasDir = !!(opts.dirX || opts.dirZ);
    const baseAng = hasDir ? Math.atan2(opts.dirZ || 0, opts.dirX || 0) : 0;
    const cone = opts.cone !== undefined ? opts.cone : Math.PI;
    const colorStart = new THREE.Color(opts.color || st.color);
    const colorEnd = opts.colorEnd !== undefined ? new THREE.Color(opts.colorEnd) : null;
    for (let i = 0; i < count; i++) {
      const mesh = this.pool.pop();
      if (!mesh) return;
      mesh.visible = true;
      mesh.position.set(
        x + (Math.random() - 0.5) * spread,
        y + Math.random() * spreadY,
        z + (Math.random() - 0.5) * spread
      );
      let s = baseSize * (0.7 + Math.random() * 0.6) * (opts.scale || 1);
      // KI-25 : compensation de perspective (opt minScreenPx) — garantit la
      // taille écran minimale au zoom tactique, sans rien changer en rapproché.
      if (opts.minScreenPx) {
        const d = this.camDistance(mesh.position.x, mesh.position.y, mesh.position.z);
        if (d > MIN_PX_NEAR) {
          // taille monde nécessaire pour viser minScreenPx pixels à distance d
          const want = opts.minScreenPx * d / SCREEN_K;
          s = Math.min(s * MIN_PX_MAX_BOOST, Math.max(s, want));
        }
      }
      mesh.scale.setScalar(s);
      mesh.material.color.copy(colorStart);
      mesh.material.opacity = st.additive ? 0.9 : 0.75;
      mesh.material.blending = st.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      mesh.material.needsUpdate = true;
      const ang = hasDir
        ? baseAng + (Math.random() * 2 - 1) * cone
        : Math.random() * Math.PI * 2;
      const sp = spd * (0.5 + Math.random() * 0.8);
      let life, maxLife;
      if (opts.lifeMin !== undefined) {
        const lifeMax = opts.lifeMax !== undefined ? opts.lifeMax : opts.lifeMin;
        life = opts.lifeMin + Math.random() * (lifeMax - opts.lifeMin);
        maxLife = life;
      } else if (opts.lifeJitter === false) {
        life = baseLife;
        maxLife = baseLife;
      } else {
        life = baseLife * (0.7 + Math.random() * 0.6);
        maxLife = baseLife;
      }
      this.active.push({
        mesh,
        vx: Math.cos(ang) * sp,
        vy: spd * (0.4 + Math.random() * 0.8) + (opts.up || 0),
        vz: Math.sin(ang) * sp,
        life,
        maxLife,
        gravity,
        baseScale: s,
        grow: st.grow || 1,
        baseOpacity: st.additive ? 0.9 : 0.75,
        age: 0,
        drag: opts.drag || 0,
        windX: opts.windX || 0,
        windZ: opts.windZ || 0,
        flicker: opts.flicker || 0,
        phase: Math.random() * Math.PI * 2,
        floorY: opts.floorY !== undefined ? opts.floorY : 0.05,
        killOnFloor: !!opts.killOnFloor,
        colorStart: colorEnd ? colorStart : null,
        colorEnd,
      });
    }
  }

  update(dt, camera, inSight) {
    // Mémorise la caméra pour spawn()/camDistance() (compensation KI-25).
    if (camera) this.viewCamera = camera;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life -= dt;
      p.age += dt;
      if (p.life <= 0 || (inSight && !inSight(p.mesh.position))) {
        p.mesh.visible = false;
        this.pool.push(p.mesh);
        this.active.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      if (p.drag > 0) {
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d; p.vy *= d; p.vz *= d;
      }
      p.mesh.position.x += (p.vx + p.windX) * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += (p.vz + p.windZ) * dt;
      if (p.mesh.position.y < p.floorY) {
        if (p.killOnFloor) {
          p.mesh.visible = false;
          this.pool.push(p.mesh);
          this.active.splice(i, 1);
          continue;
        }
        p.mesh.position.y = p.floorY; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6;
      }
      const k = Math.max(0, p.life / p.maxLife);
      // billboard vers la caméra + croissance douce pour les poussières
      if (camera) p.mesh.quaternion.copy(camera.quaternion);
      p.mesh.scale.setScalar(p.baseScale * (1 + (1 - k) * (p.grow - 1)));
      let opacity = p.baseOpacity * k;
      if (p.flicker > 0) opacity *= 0.65 + 0.35 * Math.sin(p.age * p.flicker + p.phase);
      p.mesh.material.opacity = opacity;
      if (p.colorEnd) {
        const kc = Math.min(1, Math.max(0, k));
        p.mesh.material.color.copy(p.colorStart).lerp(p.colorEnd, 1 - kc);
      }
    }
  }

  clear() {
    for (const p of this.active) { p.mesh.visible = false; this.pool.push(p.mesh); }
    this.active.length = 0;
  }
}
