// Terrain 3D V2 : mesh heightmap à matériaux splat (textures procédurales),
// eau animée avec écume de rive, forêt décorative avec vent, herbes, rochers,
// ressources instanciées (arbres récoltables, filons, gibier, poissons…),
// brouillard de guerre drapé. Interface préservée pour main.js/input.js :
// { group, terrainMesh, water, resourceMeshes, fogMesh, update, updateFog,
//   hideNode, altitudeAt, nodeInstance }.
//
// Textures : peintres procéduraux de ./textures.js (Canvas2D seedé, TD-001).
// Vent : uniform uTime partagé injecté par onBeforeCompile (base fixe, sommet libre).

import * as THREE from '../../vendor/three.module.js';
import { BIOME, WATER_LEVEL, altAt } from '../core/mapgen.js';
import { TERRAIN } from '../core/mapM1.js';
import {
  grassTexture, dirtTexture, rockTexture, sandTexture, riverbedTexture,
  barkTexture, foliageTexture, grassBladeTexture, waterNormalTexture,
} from './textures.js';

const ROCK_COLOR = new THREE.Color(0x6e6e74);

function hash01(n) {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

function canvasTex(canvas, { srgb = true, repeat = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dataTex(data, w, h) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Deux quads croisés (touffe d'herbe), base à y=0, centrés en x/z.
function makeCrossedQuads(w, h) {
  const hw = w / 2;
  const pos = new Float32Array([
    -hw, 0, 0, hw, 0, 0, hw, h, 0, -hw, h, 0,
    0, 0, -hw, 0, 0, hw, 0, h, hw, 0, h, -hw,
  ]);
  const uv = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ]);
  const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Drooping skirts of needles share a single instanced, wind-driven canopy.
function pineCrown(height,radius,base){
  const points=[],uv=[],faces=[],n=13;
  for(let tier=0;tier<5;tier++){
    const offset=points.length/3,scale=1-tier*.165;
    for(let row=0;row<4;row++)for(let j=0;j<=n;j++){
      const random=hash01(tier*413+(j%n)*73+11);
      const angle=2*Math.PI*j/n+tier*2.39;
      const reach=radius*scale*[.42,1,.76,.035][row]*(.74+.39*random);
      const y=base+height*(tier*.155+[.04,.015,.12,.38][row] + (row===1?(random-.5)*.11:0));
      points.push(Math.cos(angle)*reach,y,Math.sin(angle)*reach);
      uv.push(j/n,row/3);
      if(row&&j){
        const k=offset+row*(n+1)+j;
        faces.push(k-n-2,k-1,k,k-n-2,k,k-n-1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);geo.computeVertexNormals();
  return geo;
}

export function createTerrain(game, scene) {
  const map = game.map;
  const ts = map.tileSize;
  const W = map.w, H = map.h;
  const mapMetersX = W * ts, mapMetersZ = H * ts;
  const waterLevel = map.waterLevel ?? WATER_LEVEL;
  const group = new THREE.Group();
  scene.add(group);

  // Uniform de temps de vent partagé par tous les matériaux animés
  const windTime = { value: 0 };

  // ---------- Textures procédurales ----------
  const ground=new THREE.TextureLoader().load(globalThis.images?.biome||'assets/biome.png');
  ground.colorSpace=THREE.SRGBColorSpace;
  ground.anisotropy=8;
  const texGrass = canvasTex(grassTexture());
  const texDirt = canvasTex(dirtTexture());
  const texRock = canvasTex(rockTexture());
  const texSand = canvasTex(sandTexture());
  const texBed = canvasTex(riverbedTexture());
  const texBark = canvasTex(barkTexture());
  const texFoliage = canvasTex(foliageTexture());
  const texBlade = canvasTex(grassBladeTexture());
  const texWaterNormal = canvasTex(waterNormalTexture(), { srgb: false });
  // une répétition de vagues tous les ~5 m, quelle que soit la taille du plan
  texWaterNormal.repeat.set(mapMetersX / 5, mapMetersZ / 5);

  // ---------- Cartes de splat (poids de matériaux par case) ----------
  // splatA : R=herbe, G=terre, B=roche, A=sable ; splatB : R=fond d'eau,
  // G=sol de forêt, B=humidité, A=variation. Somme des 5 poids albedo = 1.
  const splatA = new Uint8Array(W * H * 4);
  const splatB = new Uint8Array(W * H * 4);
  // Humidité : proximité de cases d'eau réelles (pas l'altitude absolue — la plaine
  // M1 est uniformément à 2,0 m, à peine au-dessus du niveau de l'eau).
  const wetMap = new Float32Array(W * H);
  for (let tz = 0; tz < H; tz++) {
    for (let tx = 0; tx < W; tx++) {
      const i = tz * W + tx;
      if (map.altitude[i] <= waterLevel) { wetMap[i] = 1; continue; }
      let wet = 0;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = tx + dx, nz = tz + dz;
          if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
          if (map.altitude[nz * W + nx] <= waterLevel) {
            const d = Math.max(Math.abs(dx), Math.abs(dz));
            wet = Math.max(wet, 1 - d / 3);
          }
        }
      }
      wetMap[i] = wet;
    }
  }
  for (let tz = 0; tz < H; tz++) {
    for (let tx = 0; tx < W; tx++) {
      const i = tz * W + tx;
      const biome = map.biome[i];
      const alt = map.altitude[i];
      const altR = map.altitude[tz * W + Math.min(W - 1, tx + 1)];
      const altD = map.altitude[Math.min(H - 1, tz + 1) * W + tx];
      const slope = Math.max(Math.abs(altR - alt), Math.abs(altD - alt));
      const isFord = map.terrain ? map.terrain[i] === TERRAIN.FORD : biome === BIOME.SAND;
      let grass = 0, dirt = 0, rock = 0, sand = 0, bed = 0, forest = 0;
      switch (biome) {
        case BIOME.GRASS: grass = 1; break;
        case BIOME.FOREST: dirt = 0.45; grass = 0.55; forest = 1; break;
        case BIOME.HILL: grass = 0.7; dirt = 0.2; rock = 0.1; break;
        case BIOME.ROCK: rock = 1; break;
        case BIOME.SAND: sand = 1; break;
        case BIOME.WATER: bed = 1; break;
        case BIOME.SNOW: sand = 0.5; rock = 0.5; break;
        default: grass = 1;
      }
      if (isFord) { grass = 0; dirt = 0; rock = 0; sand = 0.35; bed = 0.65; forest = 0; }
      if (slope > 3.0 && biome !== BIOME.WATER) {
        const r = Math.min(0.35, (slope - 3.0) * 0.3);
        rock = Math.min(1, rock + r);
        const scale = (1 - rock) / Math.max(1e-6, grass + dirt + sand + bed);
        grass *= scale; dirt *= scale; sand *= scale; bed *= scale;
      }
      const sum = grass + dirt + rock + sand + bed || 1;
      const wet = wetMap[i];
      splatA[i * 4] = Math.round(255 * grass / sum);
      splatA[i * 4 + 1] = Math.round(255 * dirt / sum);
      splatA[i * 4 + 2] = Math.round(255 * rock / sum);
      splatA[i * 4 + 3] = Math.round(255 * sand / sum);
      splatB[i * 4] = Math.round(255 * bed / sum);
      splatB[i * 4 + 1] = Math.round(255 * forest);
      splatB[i * 4 + 2] = Math.round(255 * wet);
      splatB[i * 4 + 3] = Math.round(255 * hash01(i * 3 + 1));
    }
  }
  const texSplatA = dataTex(splatA, W, H);
  const texSplatB = dataTex(splatB, W, H);

  // ---------- Mesh de terrain (1 sommet par case = hauteurs du moteur) ----------
  const vertCount = W * H;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const c = new THREE.Color();
  for (let tz = 0; tz < H; tz++) {
    for (let tx = 0; tx < W; tx++) {
      const i = tz * W + tx;
      positions[i * 3] = (tx + 0.5) * ts;
      positions[i * 3 + 1] = map.altitude[i];
      positions[i * 3 + 2] = (tz + 0.5) * ts;
      uvs[i * 2] = tx / (W - 1);
      uvs[i * 2 + 1] = tz / (H - 1);
      // variation de grande échelle (multipliée aux textures dans le shader)
      const v = 0.94 + hash01(i * 7 + 13) * 0.12;
      c.setRGB(v, v, v);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
  }
  const indices = [];
  for (let tz = 0; tz < H - 1; tz++) {
    for (let tx = 0; tx < W - 1; tx++) {
      const a = tz * W + tx, b = a + 1, d = a + W, e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Matériau splat : MeshStandardMaterial patché (conserve lumières/ombres/fog).
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0.0,
  });
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.tPlate={value:ground};
    shader.uniforms.tGrass = { value: texGrass };
    shader.uniforms.tDirt = { value: texDirt };
    shader.uniforms.tRock = { value: texRock };
    shader.uniforms.tSand = { value: texSand };
    shader.uniforms.tBed = { value: texBed };
    shader.uniforms.tSplatA = { value: texSplatA };
    shader.uniforms.tSplatB = { value: texSplatB };
    shader.uniforms.uMapSize = { value: new THREE.Vector2(mapMetersX, mapMetersZ) };
    shader.uniforms.uTexScale = { value: 3.0 }; // mètres par répétition de texture
    shader.vertexShader = 'varying vec3 vWPos;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = `
      uniform sampler2D tPlate,tGrass, tDirt, tRock, tSand, tBed, tSplatA, tSplatB;
      uniform vec2 uMapSize;
      uniform float uTexScale;
      varying vec3 vWPos;
      vec4 gSplA; vec4 gSplB;
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      `vec2 duv = vWPos.xz / uTexScale;
       vec2 suv = vWPos.xz / uMapSize;
       vec2 bend=vec2(sin(vWPos.z*1.52)+.4*sin(vWPos.z*4.3),cos(vWPos.x*.62));
       suv+=bend*.42/uMapSize;
       gSplA = texture2D(tSplatA, suv);
       gSplB = texture2D(tSplatB, suv);
       vec3 alb = texture2D(tGrass, duv).rgb * gSplA.r
                + texture2D(tDirt, duv).rgb * gSplA.g
                + texture2D(tRock, duv).rgb * gSplA.b
                + texture2D(tSand, duv).rgb * gSplA.a
                + texture2D(tBed, duv).rgb * gSplB.r;
       vec2 uvRock=duv*.78+.015*bend;
       vec2 uvDetail=.006+.487*abs(fract(uvRock*.5)*2.-1.);
       vec3 lush=texture2D(tPlate,uvDetail+vec2(0.,.5)).rgb;
       vec3 loam=texture2D(tPlate,uvDetail+.5).rgb;
       vec3 scree=texture2D(tPlate,uvDetail+vec2(.5,0.)).rgb;
       vec3 leaves=texture2D(tPlate,uvDetail).rgb;
       float patches=smoothstep(.22,.91,sin(duv.x*2.7+sin(duv.y))*cos(duv.y*2.42));
       vec3 soil=mix(lush*vec3(.69,.86,.92),loam,.19*patches+.56*gSplB.b);
       vec3 strata=soil*gSplA.r+loam*gSplA.g+scree*(gSplA.b+gSplB.r)+mix(loam,scree,.43)*gSplA.a;
       alb=mix(alb,mix(strata,leaves,gSplB.g*.6),.947);
       alb *= mix(vec3(1.0), vec3(0.80, 0.84, 0.72), gSplB.g); // sol de forêt assombri
       alb *= 1.0 - 0.32 * gSplB.b;
       alb *= mix(vec3(1.),vec3(.68,.89,1.04),gSplB.r);
       diffuseColor.rgb *= alb;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      `float roughnessFactor = roughness;
       roughnessFactor *= 1.0 - 0.5 * gSplB.b;   // surfaces mouillées plus lisses
       roughnessFactor *= mix(1.0, 0.9, gSplA.b);`);
  };
  terrainMat.customProgramCacheKey = () => 'terrain-splat-v2';
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'terrain';
  group.add(terrainMesh);

  // ---------- Eau animée ----------
  // plan à la taille exacte de la carte : au-delà, le « vide » sombre prolonge
  // le noir du brouillard (une marge déborderait en eau « peu profonde » claire
  // car la texture de hauteur est clampée aux bords).
  const waterGeo = new THREE.PlaneGeometry(mapMetersX, mapMetersZ, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x234854, // teal saturé (look.json #235866, réévalué en revue)
    transparent: true, opacity: 0.78,
    roughness: 0.22, metalness: 0.05,
    normalMap: texWaterNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(mapMetersX / 2, waterLevel, mapMetersZ / 2);
  water.receiveShadow = true;
  water.renderOrder = 2;
  group.add(water);

  // Alpha de l'eau dépendant de la profondeur : fond visible sur les gués,
  // teal plein en eau profonde. Texture de hauteur (R = altitude/8).
  const heightData = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    heightData[i * 4] = Math.max(0, Math.min(255, Math.round(map.altitude[i] / 8 * 255)));
    heightData[i * 4 + 3] = 255;
  }
  const texHeight = dataTex(heightData, W, H);
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlow=windTime;
    shader.uniforms.tHeight = { value: texHeight };
    shader.uniforms.uMapSize = { value: new THREE.Vector2(mapMetersX, mapMetersZ) };
    shader.uniforms.uWaterLevel = { value: waterLevel };
    shader.vertexShader = 'varying vec3 vWPosW;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       vWPosW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = `
      uniform sampler2D tHeight;
      uniform vec2 uMapSize;
      uniform float uWaterLevel;
      uniform float uFlow;
      varying vec3 vWPosW;
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
       float bedAlt = texture2D(tHeight, vWPosW.xz / uMapSize).r * 8.0;
       float wDepth = max(0.0, uWaterLevel - bedAlt);
       vec2 p=vWPosW.xz;
       vec2 flow=p+vec2(.21*sin(p.y*.93+uFlow*.36),.245*sin(1.43*p.x+p.y*.41-uFlow*.58));
       float wave=sin(flow.y*9.+flow.x*1.6+uFlow*1.75+sin(flow.x*3.+uFlow*.65));
       float glint=smoothstep(.8,1.,wave)*smoothstep(.4,.99,sin(flow.x*3.1-flow.y*1.7+uFlow*1.1));
       glint*=.55+.45*sin(flow.x*.96+sin(flow.y*3.37)+uFlow*.44);
       diffuseColor.a *= clamp(.36+wDepth*.51+glint*.2,.35,.92);
       diffuseColor.rgb+=vec3(.028,.073,.088)+vec3(.32,.33,.31)*glint;`);
  };
  waterMat.customProgramCacheKey = () => 'water-depth-v2';

  // « Vide » au-delà de la carte : plan sombre sous le niveau des terrains de bord
  // (2,0 m) et sous le fond de rivière (1,0 m), pour prolonger le noir du
  // brouillard de guerre au lieu d'afficher une étendue claire.
  const voidGeo = new THREE.PlaneGeometry(mapMetersX * 12, mapMetersZ * 12, 1, 1);
  voidGeo.rotateX(-Math.PI / 2);
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x0a0e14 });
  const voidPlane = new THREE.Mesh(voidGeo, voidMat);
  voidPlane.position.set(mapMetersX / 2, 0.5, mapMetersZ / 2);
  voidPlane.renderOrder = -1;
  group.add(voidPlane);

  // ---------- Écume de rive (plane à la surface, alpha par case) ----------
  // Distance de chaque case immergée à la rive ÉMERGÉE la plus proche (Chebyshev,
  // rayon 3) : l'écume ne doit border que les rives, pas couvrir toute la rivière.
  const shoreDist = new Int8Array(W * H).fill(9);
  for (let tz = 0; tz < H; tz++) {
    for (let tx = 0; tx < W; tx++) {
      const i = tz * W + tx;
      if (map.altitude[i] > waterLevel) { shoreDist[i] = 0; continue; }
      for (let r = 1; r <= 3; r++) {
        let found = false;
        for (let dz = -r; dz <= r && !found; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = tx + dx, nz = tz + dz;
            if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
            if (map.altitude[nz * W + nx] > waterLevel) { found = true; break; }
          }
        }
        if (found) { shoreDist[i] = r; break; }
      }
    }
  }
  const foamData = new Uint8Array(W * H * 4);
  for (let tz = 0; tz < H; tz++) {
    for (let tx = 0; tx < W; tx++) {
      const i = tz * W + tx;
      const alt = map.altitude[i];
      let foam = 0;
      const isFord = map.terrain && map.terrain[i] === TERRAIN.FORD;
      if (isFord) {
        foam = 6; // rides légères sur le gué
      } else if (alt <= waterLevel) {
        const d = shoreDist[i];
        foam = d <= 1 ? 130 : d === 2 ? 40 : 0; // écume bornée aux abords des rives
      } else if (alt <= waterLevel + 0.12) {
        foam = 80; // liseré mouillé sur la rive émergée
      }
      foamData[i * 4] = 242; foamData[i * 4 + 1] = 248; foamData[i * 4 + 2] = 246;
      foamData[i * 4 + 3] = foam;
    }
  }
  const foamTex = dataTex(foamData, W, H);
  const foamGeo = new THREE.PlaneGeometry(mapMetersX, mapMetersZ, 1, 1);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    map: foamTex, transparent: true, depthWrite: false, opacity: 0.85,
  });
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.position.set(mapMetersX / 2, waterLevel + 0.03, mapMetersZ / 2);
  foam.renderOrder = 3;
  group.add(foam);

  // ---------- Utilitaires d'instancing ----------
  const resourceMeshes = []; // maillages cliquables (raycast) avec userData.nodeIds
  const nodeInstance = new Map(); // nodeId -> { mesh, index, baseMatrix, ... }
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Vent : injection onBeforeCompile (base fixe, sommet libre, phase par instance)
  function applyWind(mat, amp, key) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windTime;
      shader.uniforms.uWindAmp = { value: amp };
      shader.vertexShader = 'uniform float uTime;\nuniform float uWindAmp;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec2 iOff = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
         #else
           vec2 iOff = vec2(0.0);
         #endif
         float phase = dot(iOff, vec2(0.37, 0.29));
         float swayH = max(transformed.y, 0.0);
         float amp = uWindAmp * swayH * swayH;
         transformed.x += sin(uTime * 1.6 + phase) * amp;
         transformed.z += cos(uTime * 1.27 + phase * 1.7) * amp * 0.6;`);
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  }

  function buildInstanced(kind, geometry, material, nodes, opts = {}) {
    if (nodes.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, nodes.length);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = true;
    const nodeIds = [];
    nodes.forEach((n, idx) => {
      const alt = altAt(map, n.x, n.z);
      dummy.position.set(n.x, alt + (opts.yOffset || 0), n.z);
      const s = (opts.scale || 1) * (0.85 + hash01(n.id * 31 + 7) * 0.3);
      dummy.scale.set(s, s * (opts.yScale || 1), s);
      dummy.rotation.y = hash01(n.id * 17 + 3) * Math.PI * 2;
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      if (opts.colorFn) {
        opts.colorFn(tmpColor, n, idx);
        mesh.setColorAt(idx, tmpColor);
      }
      nodeIds.push(n.id);
      nodeInstance.set(n.id, {
        mesh, index: idx, baseScale: s, yOffset: opts.yOffset || 0, yScale: opts.yScale || 1,
        baseMatrix: dummy.matrix.clone(), fogHidden: false,
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.userData.nodeIds = nodeIds;
    mesh.userData.kind = kind;
    group.add(mesh);
    resourceMeshes.push(mesh);
    return mesh;
  }

  const byKind = (k) => game.resources.filter(n => n.kind === k && n.amount > 0);

  // Cases occupées par un nœud de ressource (à éviter pour le décor)
  const nodeTiles = new Set();
  for (const n of game.resources) {
    nodeTiles.add(Math.floor(n.z / ts) * W + Math.floor(n.x / ts));
  }

  // ---------- Ressources récoltables (distinctes du décor) ----------
  // Arbres récoltables : plus grands, feuillage clair, écorce texturée.
  const trees = byKind('tree');
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.26, 1.7, 6);
  trunkGeo.translate(0, 0.85, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ map: texBark, roughness: 0.95 });
  const foliageGeo = pineCrown(3.1,1.08,.88);
  const foliageMat = applyWind(new THREE.MeshStandardMaterial({
    map: texFoliage, roughness: 0.9,
  }), 0.012, 'wind-foliage-resource');
  const trunkMesh = buildInstanced('tree_trunk', trunkGeo, trunkMat, trees, { yOffset: 0 });
  const foliageMesh = buildInstanced('tree', foliageGeo, foliageMat, trees, {
    yOffset: 0,
    colorFn: (col, n) => {
      const h = hash01(n.id * 13 + 5);
      col.setHSL(0.24 + h * 0.06, 0.30 + h * 0.15, 0.52 + h * 0.14); // clair : laisse voir la texture
    },
  });
  if (trunkMesh && foliageMesh) {
    for (const n of trees) {
      const rec = nodeInstance.get(n.id);
      if (rec) rec.trunkMesh = trunkMesh;
    }
  }

  // Filons de fer / or
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 0);
  buildInstanced('iron_vein', rockGeo, new THREE.MeshStandardMaterial({
    map: texRock, roughness: 0.85, metalness: 0.3,
  }), byKind('iron_vein'), {
    yOffset: 0.4, yScale: 0.75,
    colorFn: (col, n) => { const h = hash01(n.id * 7); col.setHSL(0.08, 0.22, 0.34 + h * 0.1); },
  });
  buildInstanced('gold_vein', rockGeo, new THREE.MeshStandardMaterial({
    map: texRock, roughness: 0.32, metalness: 0.8, emissive: 0x2a1e00,
  }), byKind('gold_vein'), {
    yOffset: 0.4, yScale: 0.75,
    colorFn: (col, n) => { const h = hash01(n.id * 11); col.setHSL(0.12, 0.75, 0.5 + h * 0.15); },
  });
  buildInstanced('stone', new THREE.DodecahedronGeometry(1.0, 0),
    new THREE.MeshStandardMaterial({ map: texRock, roughness: 1 }), byKind('stone'), { yOffset: 0.3, yScale: 0.7 });

  // Baies (buissons) et poissons
  buildInstanced('berry', new THREE.IcosahedronGeometry(0.65, 0), new THREE.MeshStandardMaterial({
    map: texFoliage, roughness: 1,
  }), byKind('berry'), {
    yOffset: 0.35,
    colorFn: (col, n) => { const h = hash01(n.id * 5); col.setHSL(0.0 + h * 0.03, 0.5 + h * 0.15, 0.30 + h * 0.08); },
  });
  const fishGeo = new THREE.CircleGeometry(0.9, 12);
  fishGeo.rotateX(-Math.PI / 2);
  buildInstanced('fish', fishGeo, new THREE.MeshBasicMaterial({
    color: 0x9ac8e0, transparent: true, opacity: 0.5, depthWrite: false,
  }), byKind('fish'), { yOffset: waterLevel + 0.08, castShadow: false, scale: 1 });
  for (const n of byKind('fish')) {
    const rec = nodeInstance.get(n.id);
    if (rec) {
      dummy.position.set(n.x, waterLevel + 0.08, n.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rec.mesh.setMatrixAt(rec.index, dummy.matrix);
      rec.baseMatrix = dummy.matrix.clone();
    }
  }

  // Gibier (cerfs) : matrices mises à jour à chaque frame (fuite)
  const deerNodes = byKind('deer');
  let deerMesh = null;
  if (deerNodes.length) {
    const bodyGeo = new THREE.BoxGeometry(0.5, 0.55, 1.1);
    bodyGeo.translate(0, 0.75, 0);
    deerMesh = buildInstanced('deer', bodyGeo,
      new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 }), deerNodes, { yOffset: 0 });
  }

  function updateDeer() {
    if (!deerMesh) return;
    for (const n of deerNodes) {
      if (n.amount <= 0) continue;
      const rec = nodeInstance.get(n.id);
      if (!rec || rec.fogHidden) continue;
      const alt = altAt(map, n.x, n.z);
      dummy.position.set(n.x, alt, n.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, Math.atan2(n.fleeFromX !== undefined ? n.x - n.fleeFromX : 0, n.fleeFromZ !== undefined ? n.z - n.fleeFromZ : 1), 0);
      dummy.updateMatrix();
      deerMesh.setMatrixAt(rec.index, dummy.matrix);
    }
    deerMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- Décor : forêt, herbes, rochers (non cliquables) ----------
  // Instances décoratives suivies pour le brouillard : masquées sur cases non explorées
  // (aucune fuite d'information par la végétation — mandat V2).
  const decoInstances = []; // { mesh, index, tile, baseMatrix, hidden }
  function buildDeco(geometry, material, placements, opts = {}) {
    if (placements.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
    mesh.castShadow = opts.castShadow === true;
    mesh.receiveShadow = opts.receiveShadow !== false;
    placements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.set(p.s, p.sy || p.s, p.s);
      dummy.rotation.set(0, p.rot || 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      if (p.color) mesh.setColorAt(idx, p.color);
      decoInstances.push({ mesh, index: idx, tile: p.tile, baseMatrix: dummy.matrix.clone(), hidden: false });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    return mesh;
  }

  // Collecte des placements décoratifs par type de sol
  const forestPlacements = [], grassPlacements = [], rockPlacements = [], fordStonePlacements = [];
  for (let tz = 0; tz < H; tz++) {
    for (let tx = 0; tx < W; tx++) {
      const i = tz * W + tx;
      if (nodeTiles.has(i)) continue;
      // éviter l'entourage immédiat des nœuds (lisibilité des ressources)
      let nearNode = false;
      for (let dz = -1; dz <= 1 && !nearNode; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = tx + dx, nz = tz + dz;
          if (nx >= 0 && nz >= 0 && nx < W && nz < H && nodeTiles.has(nz * W + nx)) { nearNode = true; break; }
        }
      }
      if (nearNode) continue;
      const biome = map.biome[i];
      const alt = map.altitude[i];
      const cx = (tx + 0.5) * ts, cz = (tz + 0.5) * ts;
      const h1 = hash01(i * 13 + 7), h2 = hash01(i * 29 + 3), h3 = hash01(i * 7 + 91);
      const jx = (h1 - 0.5) * ts * 0.7, jz = (h2 - 0.5) * ts * 0.7;
      if (biome === BIOME.FOREST && h3 < 0.62) {
        const s = 0.8 + h1 * 0.5;
        const col = new THREE.Color().setHSL(0.26 + h2 * 0.05, 0.28 + h3 * 0.12, 0.38 + h1 * 0.14);
        forestPlacements.push({ x: cx + jx, y: alt, z: cz + jz, s, rot: h2 * Math.PI * 2, tile: i, color: col });
      } else if (biome === BIOME.GRASS && h3 < 0.62 && alt > waterLevel + 0.05) {
        const s = 0.8 + h1 * 0.7;
        const col = new THREE.Color().setHSL(0.22 + h2 * 0.06, 0.18, 0.75 + h3 * 0.13);
        grassPlacements.push({ x: cx + jx, y: alt, z: cz + jz, s, rot: h2 * Math.PI * 2, tile: i, color: col });
      } else if (biome === BIOME.ROCK && h3 < 0.5) {
        const s = 0.7 + h1 * 0.9;
        rockPlacements.push({ x: cx + jx, y: alt + 0.15 * s, z: cz + jz, s, sy: s * 0.7, rot: h2 * Math.PI * 2, tile: i });
      } else if (map.terrain && map.terrain[i] === TERRAIN.FORD && h3 < 0.45) {
        // pierres de gué : petites, à demi submergées, marquent le passage
        const s = 0.08 + h1*h1 * 0.27;
        fordStonePlacements.push({ x: cx + jx, y: alt + 0.018, z: cz + jz, s, sy: s * 0.39, rot: h2 * Math.PI * 2, tile: i });
      }
    }
  }

  // Forêt décorative : tronc + feuillage (plus sombre/petit que les arbres récoltables)
  const decoTrunkGeo = new THREE.CylinderGeometry(0.11, 0.20, 1.5, 5);
  decoTrunkGeo.translate(0, 0.75, 0);
  const decoTrunkMat = new THREE.MeshStandardMaterial({ map: texBark, color: 0x9a8a7a, roughness: 1 });
  const decoFoliageGeo = pineCrown(2.62,.89,.73);
  const decoFoliageMat = applyWind(new THREE.MeshStandardMaterial({
    map: texFoliage, roughness: 0.95,
  }), 0.010, 'wind-foliage-deco');
  buildDeco(decoTrunkGeo, decoTrunkMat, forestPlacements, { castShadow: true });
  buildDeco(decoFoliageGeo, decoFoliageMat, forestPlacements, { castShadow: true });

  // Touffes d'herbe (quads croisés, alpha test, vent plus ample)
  const bladeGeo = makeCrossedQuads(0.9, 0.5);
  const bladeMat = applyWind(new THREE.MeshStandardMaterial({
    map: texBlade, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1,
  }), 0.05, 'wind-grass');
  buildDeco(bladeGeo, bladeMat, grassPlacements, { castShadow: false, receiveShadow: false });

  // Rochers décoratifs + pierres de gué
  const decoRockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const decoRockMat = new THREE.MeshStandardMaterial({ map: texRock, roughness: 0.95 });
  buildDeco(decoRockGeo, decoRockMat, rockPlacements, { castShadow: true });
  buildDeco(new THREE.IcosahedronGeometry(1,1).scale(1,.78,.62), new THREE.MeshStandardMaterial({
    map: texRock, color: 0x8a9090, roughness: 0.6, // mouillées
  }), fordStonePlacements, { castShadow: false });

  // Masquer un nœud épuisé
  function hideNode(nodeId) {
    const rec = nodeInstance.get(nodeId);
    if (!rec) return;
    rec.fogHidden = true;
    dummy.position.set(0, -50, 0);
    dummy.scale.set(0.001, 0.001, 0.001);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    rec.mesh.setMatrixAt(rec.index, dummy.matrix);
    rec.mesh.instanceMatrix.needsUpdate = true;
    if (rec.trunkMesh) {
      rec.trunkMesh.setMatrixAt(rec.index, dummy.matrix);
      rec.trunkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function setNodeFogHidden(rec, hidden) {
    if (rec.fogHidden === hidden) return;
    rec.fogHidden = hidden;
    if (hidden) {
      dummy.position.set(0, -50, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rec.mesh.setMatrixAt(rec.index, dummy.matrix);
      if (rec.trunkMesh) rec.trunkMesh.setMatrixAt(rec.index, dummy.matrix);
    } else {
      rec.mesh.setMatrixAt(rec.index, rec.baseMatrix);
      if (rec.trunkMesh) rec.trunkMesh.setMatrixAt(rec.index, rec.baseMatrix);
    }
    rec.mesh.instanceMatrix.needsUpdate = true;
    if (rec.trunkMesh) rec.trunkMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- Brouillard de guerre (drapé sur le terrain) ----------
  const fogData = new Uint8Array(W * H * 4);
  const fogTexture = dataTex(fogData, W, H);
  const fogGeo = geo.clone();
  const fpos = fogGeo.attributes.position;
  for (let i = 0; i < fpos.count; i++) fpos.setY(i, Math.max(waterLevel+.09,fpos.getY(i)+.15));
  const fogMat = new THREE.MeshBasicMaterial({
    map: fogTexture, transparent: true, depthWrite: false,depthTest:true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const fogMesh = new THREE.Mesh(fogGeo, fogMat);
  fogMesh.renderOrder = 5;
  group.add(fogMesh);

  function updateFog(game) {
    const { visible, explored } = game.fog;
    for (let i = 0; i < W * H; i++) {
      let a = 255;
      if (visible[i]) a = 0;
      else if (explored[i]) a = 130;
      fogData[i * 4] = 4;
      fogData[i * 4 + 1] = 6;
      fogData[i * 4 + 2] = 10;
      fogData[i * 4 + 3] = a;
    }
    fogTexture.needsUpdate = true;
    // Ressources : masquées hors vision (information de jeu).
    for (const n of game.resources) {
      const rec = nodeInstance.get(n.id);
      if (!rec) continue;
      const tx = Math.floor(n.x / ts), tz = Math.floor(n.z / ts);
      const vis = tx >= 0 && tz >= 0 && tx < W && tz < H && visible[tz * W + tx];
      setNodeFogHidden(rec, !vis || n.amount <= 0);
    }
    // Décor (arbres, herbes, rochers) : masqué sur cases NON explorées uniquement
    // (terrain statique mémorisé une fois exploré ; aucune fuite en zone inconnue).
    for (const d of decoInstances) {
      const hidden = !explored[d.tile];
      if (d.hidden === hidden) continue;
      d.hidden = hidden;
      if (hidden) {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        d.mesh.setMatrixAt(d.index, dummy.matrix);
      } else {
        d.mesh.setMatrixAt(d.index, d.baseMatrix);
      }
      d.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  updateFog(game);

  // Short-lived concentric wave fronts at moving contacts in shallow water.
  const wake=new THREE.InstancedMesh(new THREE.RingGeometry(.87,1,36).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({transparent:true,opacity:.27,color:0xbbd8d1,depthWrite:false}),80);
  wake.frustumCulled=false;wake.renderOrder=4;group.add(wake);
  let rings=[],last=new Map();
  function waterSteps(time) {
    for(const e of game.entities.values()){
      if(e.type!=='unit'||e.dead||e.stealthActive)continue;
      const i=Math.floor(e.z/ts)*W+Math.floor(e.x/ts);
      if(!game.fog.visible[i]||map.terrain?.[i]!==TERRAIN.FORD)continue;
      const q=last.get(e.id);
      if(q && Math.hypot(e.x-q.x,e.z-q.z)<.87)continue;
      const step={x:e.x,z:e.z,time};
      rings.push(step);last.set(e.id,step);
    }
    for(const id of last.keys())if(!game.entities.has(id))last.delete(id);
    rings=rings.filter(r=>time-r.time<.72 && game.fog.visible[Math.floor(r.z/ts)*W+Math.floor(r.x/ts)]).slice(-80);
    wake.count=rings.length;
    rings.forEach((r,i)=>{
      const progress=(time-r.time)/.72;
      dummy.rotation.set(0,0,0);
      dummy.position.set(r.x,Math.max(altAt(map,r.x,r.z),water.position.y)+.024,r.z+.15*progress);
      dummy.scale.set(.12+.57*progress,1,.13+.62*progress);
      dummy.updateMatrix();
      wake.setMatrixAt(i,dummy.matrix);
    });
    wake.instanceMatrix.needsUpdate=true;
  }
  // ---------- Update frame ----------
  let t = 0;
  function update(dt) {
    t += dt;
    windTime.value = t;
    // vagues : dérive de la normal map en deux directions
    texWaterNormal.offset.x = (t * 0.013) % 1;
    texWaterNormal.offset.y = (t * 0.009) % 1;
    water.position.y = waterLevel + Math.sin(t * 0.7) * 0.03;
    foamMat.opacity = 0.7 + Math.sin(t * 1.3) * 0.18;
    waterSteps(t);
    updateDeer();
  }

  function altitudeAt(x, z) { return altAt(map, x, z); }

  return {
    group, terrainMesh, water, resourceMeshes, fogMesh,
    // Textures injected by onBeforeCompile do not appear in material.map.
    textures:[ground,texGrass,texDirt,texRock,texSand,texBed,texBark,texFoliage,
      texBlade,texWaterNormal,texSplatA,texSplatB,texHeight],
    update, updateFog, hideNode, altitudeAt,
    nodeInstance,
  };
}
