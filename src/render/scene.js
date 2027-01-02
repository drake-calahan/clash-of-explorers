// Scène Three.js : renderer, ciel dégradé, lumières, ombres, brouillard.
// Three.js r160 vendorisé (vendor/three.module.js).

import * as THREE from '../../vendor/three.module.js';

import {alpineSky, releaseAlpineTexture} from './codex/weather.js';
import {releaseForgeTexture} from './codex/rig.js';
import {clearMaterialCache} from './meshFactory.js';

// Three stores renderer callbacks on uploaded objects, including cached atlases.
// Dispose before removing the entity group. Keep decoded images for the next upload.
export function releaseBattleResources(scene, terrain) {
  const resources = new Set(terrain?.textures);
  scene.traverse(node => {
    if (node.isInstancedMesh || node.isLight) resources.add(node);
    if (node.geometry) resources.add(node.geometry);
    if (node.skeleton) resources.add(node.skeleton);
    if (!node.material) return;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (resources.has(material)) continue;
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
      for (const uniform of Object.values(material.uniforms || {})) {
        if (uniform.value?.isTexture) resources.add(uniform.value);
      }
    }
  });
  for (const resource of resources) resource.dispose?.();
  clearMaterialCache();
  releaseForgeTexture();
  releaseAlpineTexture();
}
export function createScene(canvas,quality='high') {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const ratio=Math.min(window.devicePixelRatio,quality==='high'?2:1);
  renderer.setPixelRatio(quality==='low'?ratio*.8:ratio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = quality!=='low';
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
  const sky = alpineSky();
  sky.material.uniforms.mist.value.copy(SKY_HORIZON);
  scene.add(sky);

  // Lumières (r160 : unités physiques par défaut) — recette « heure dorée » look.json V2
  const hemi = new THREE.HemisphereLight(0xcbd6ed, 0x72574b, 1.18); // look.json (était 1.2)
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe8c0, 3.0);
  sun.position.set(55, 75, 25); // angle bas : ombres longues et douces
  sun.castShadow = true;
  const resolution=quality==='high'?2048:1024;
  sun.shadow.mapSize.set(resolution,resolution);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 260;
  const S = 38;
  sun.shadow.camera.left = -S;
  sun.shadow.camera.right = S;
  sun.shadow.camera.top = S;
  sun.shadow.camera.bottom = -S;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.015;
  scene.add(sun);
  scene.add(sun.target);

  // Lumière ambiante chaude légère (rebond)
  const fill = new THREE.DirectionalLight(0xb0d9fc, 0.72);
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
    sky.position.copy(camera.position);
    sun.position.set(targetX + 55, 75, targetZ + 25);
    sun.target.position.set(targetX, 0, targetZ);
    sun.target.updateMatrixWorld();
  }

  return { renderer, scene, camera, sun, hemi, sky, updateSun, onResize };
}
