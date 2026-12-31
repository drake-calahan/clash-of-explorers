// Scène Three.js : renderer, ciel dégradé, lumières, ombres, brouillard.
// Three.js r160 vendorisé (vendor/three.module.js).

import * as THREE from '../../vendor/three.module.js';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25; // look.json V2 (était 1.35)

  const scene = new THREE.Scene();
  // Direction artistique « heure dorée héroïque » (docs/ART_DIRECTION.md §3)
  const SKY_TOP = new THREE.Color(0x3a5a8a);
  const SKY_HORIZON = new THREE.Color(0xe8dcc0);
  scene.background = SKY_HORIZON.clone();
  scene.fog = new THREE.Fog(SKY_HORIZON.getHex(), 100, 360);

  // Ciel : grande sphère avec dégradé vertical (shader minimal)
  const skyGeo = new THREE.SphereGeometry(900, 24, 12);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: SKY_TOP },
      horizonColor: { value: SKY_HORIZON },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vPos;
      void main() {
        float h = normalize(vPos).y;
        float t = smoothstep(-0.05, 0.55, h);
        gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  // Lumières (r160 : unités physiques par défaut) — recette « heure dorée » look.json V2
  const hemi = new THREE.HemisphereLight(0xd8e0ea, 0x6a5a40, 1.1); // look.json (était 1.2)
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe8c0, 3.0);
  sun.position.set(55, 75, 25); // angle bas : ombres longues et douces
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 260;
  const S = 70;
  sun.shadow.camera.left = -S;
  sun.shadow.camera.right = S;
  sun.shadow.camera.top = S;
  sun.shadow.camera.bottom = -S;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  // Lumière ambiante chaude légère (rebond)
  const fill = new THREE.DirectionalLight(0xffd9a0, 0.45);
  fill.position.set(-40, 30, -50);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 1200);

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  // Le soleil suit la cible de caméra pour des ombres nettes partout
  function updateSun(targetX, targetZ) {
    sun.position.set(targetX + 55, 75, targetZ + 25);
    sun.target.position.set(targetX, 0, targetZ);
    sun.target.updateMatrixWorld();
  }

  return { renderer, scene, camera, sun, hemi, sky, updateSun, onResize };
}
