// Fabrique de meshes procéduraux (low-poly stylisé) pour unités et bâtiments.
// Style dérivé des tags/champs des définitions (data-driven) + palette par faction.
// Three.js r160 vendorisé.

import * as THREE from '../../vendor/three.module.js';
import { buildHeavyKnight } from './rigs/knight.js';
import { buildLongbowman, buildConscript, buildFireLancer, buildPikeman } from './rigs/sliceUnits.js';
import { buildIronGuard } from './rigs/ironGuard.js';
import { buildMangonel, buildTrebuchet } from './rigs/siegeEngines.js';
import { CODEX_UNIT_IDS, createCodexUnit } from './codex/adapter.js';
import { buildCastle, buildCitadel } from './rigs/anchorBuildings.js';
import { KingdomUnitBuilders } from './rigs/kingdomUnits.js';
import { EmpireUnitBuilders } from './rigs/empireUnits.js';
import { VikingUnitBuilders } from './rigs/vikingUnits.js';
import { DesertUnitBuilders } from './rigs/desertUnits.js';
import { KingdomBuildingBuilders } from './rigs/buildings-kingdom.js';
import { EmpireBuildingBuilders } from './rigs/buildings-empire.js';
import { VikingBuildingBuilders } from './rigs/buildings-vikings.js';
import { DesertBuildingBuilders } from './rigs/buildings-desert.js';

// Phase 4 lot 3 — 50 bâtiments avec builder dédié par faction (fichiers
// rigs/buildings-<faction>.js, smoke tests tools/smoke-buildings-*.mjs).
// Lookup par faction PUIS def.id : les defId se répètent entre factions
// (archery_range, siege_workshop, watchtower, lumber_camp...). Les bâtiments
// déjà couverts ailleurs (castle/citadel → anchorBuildings.js, stone_wall/wall
// → branche wall générique destructible) ne sont PAS dans ces tables et
// routent vers leurs branches historiques.

// Phase 4 lot 2 — généralisation par patrons : 45 unités avec rig dédié par
// def.id (4 factions, fichiers rigs/<faction>Units.js, tables validées par
// smoke tests headless tools/smoke-*Units.mjs). Fusionnées en une table unique ;
// la branche de createUnitMesh est placée AVANT les branches génériques
// (flying/cavalry/beast/siege/pack_camel/war_elephant) pour que ces defId
// routent vers leurs rigs dédiés.
const LOT2_UNIT_BUILDERS = {
  ...KingdomUnitBuilders,
  ...EmpireUnitBuilders,
  ...VikingUnitBuilders,
  ...DesertUnitBuilders,
};

// Phase 4 lot 3 — table des builders de bâtiments, indexée par faction.
const LOT3_BUILDING_BUILDERS = {
  kingdom: KingdomBuildingBuilders,
  empire: EmpireBuildingBuilders,
  vikings: VikingBuildingBuilders,
  desert: DesertBuildingBuilders,
};

// ---------- cache de matériaux ----------
const matCache = new Map();
export function clearMaterialCache() {
  for (const material of matCache.values()) material.dispose();
  matCache.clear();
}
export function mat(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, roughness: opts.roughness ?? 0.9, metalness: opts.metalness ?? 0.0,
      emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1,
      transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide, flatShading: opts.flat ?? false,
    }));
  }
  return matCache.get(key);
}

const PALETTES = {
  vikings: { wood: 0x6b4f2e, woodDark: 0x4a3620, stone: 0x7a7a80, roof: 0x3a2f28, cloth: 0x3a6ea5, accent: 0xc9a227, metal: 0x9aa0a8 },
  empire: { wood: 0x7a3b2e, woodDark: 0x5a2a20, stone: 0x8a8078, roof: 0x2e2a28, cloth: 0xb03a2e, accent: 0xe6c35c, metal: 0xb08a3a },
  kingdom: { wood: 0x6a5a3a, woodDark: 0x4a3f28, stone: 0x9a9aa0, roof: 0x4a3a3a, cloth: 0x2e6b34, accent: 0xd8d8d8, metal: 0xc0c0c8 },
  desert: { wood: 0x8a6a3a, woodDark: 0x6a4f28, stone: 0xc2a878, roof: 0x7b3fa0, cloth: 0xc98a2b, accent: 0x7b3fa0, metal: 0xd8b04a },
};

export function paletteOf(factionId) { return PALETTES[factionId] || PALETTES.kingdom; }

// Couleur d'équipe (gère les mirror matches)
export function teamColor(game, owner, factionId) {
  const f = game.factions[factionId];
  let col = new THREE.Color(f ? f.color : '#888888');
  const p1 = game.players[1], p2 = game.players[2];
  if (p1 && p2 && p1.factionId === p2.factionId && owner === 2) {
    col.offsetHSL(0.5, 0, 0); // teinte complémentaire pour le miroir
  }
  return col;
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, seg, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function sphere(r, material, x = 0, y = 0, z = 0, seg = 8) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
function cone(r, h, seg, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// Toit à deux pans (gable)
function gableRoof(w, d, h, material) {
  const g = new THREE.Group();
  const slopeLen = Math.sqrt((w / 2) * (w / 2) + h * h);
  const angle = Math.atan2(h, w / 2);
  const left = box(slopeLen, 0.08, d, material, -w / 4, h / 2, 0);
  left.rotation.z = angle;
  const right = box(slopeLen, 0.08, d, material, w / 4, h / 2, 0);
  right.rotation.z = -angle;
  g.add(left, right);
  return g;
}

// ---------- Unités ----------

// Humanoïde de base ; retourne { group, parts } pour l'animation
function humanoid(pal, teamCol, opts = {}) {
  const g = new THREE.Group();
  const skin = mat(0xc9a07a);
  const cloth = mat(teamCol.getHex());
  const accent = mat(pal.accent);
  const metal = mat(pal.metal, { metalness: 0.6, roughness: 0.4 });
  const leather = mat(pal.woodDark);

  const legL = box(0.15, 0.5, 0.17, leather, -0.11, 0.25, 0);
  const legR = box(0.15, 0.5, 0.17, leather, 0.11, 0.25, 0);
  const torso = box(0.42, 0.55, 0.26, cloth, 0, 0.78, 0);
  const head = sphere(0.145, skin, 0, 1.18, 0);
  const helmet = cyl(0.16, 0.17, 0.14, 8, opts.heavy ? metal : accent, 0, 1.28, 0);
  const armL = box(0.11, 0.42, 0.13, cloth, -0.27, 0.8, 0);
  const armR = box(0.11, 0.42, 0.13, cloth, 0.27, 0.8, 0);
  g.add(legL, legR, torso, head, helmet, armL, armR);

  // tabard : jupe au champ de faction + liseré à l'accent (lisibilité zoom STR)
  if (opts.tabard) {
    g.add(box(0.46, 0.32, 0.28, cloth, 0, 0.42, 0));
    g.add(box(0.48, 0.06, 0.30, accent, 0, 0.27, 0));
  }

  const parts = { legL, legR, armL, armR, torso, head };

  // arme selon le rôle
  const weapon = new THREE.Group();
  weapon.position.set(0.27, 0.62, 0.12);
  if (opts.weapon === 'bow') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 4, 10, Math.PI * 1.1), mat(pal.wood));
    bow.rotation.z = Math.PI / 2;
    bow.rotation.y = Math.PI / 2;
    weapon.add(bow);
  } else if (opts.weapon === 'staff') {
    weapon.add(cyl(0.03, 0.03, 1.1, 5, mat(pal.woodDark), 0, 0.3, 0));
    const orb = sphere(0.09, mat(opts.orbColor ?? 0xff8844, { emissive: opts.orbColor ?? 0xff8844, emissiveIntensity: 2 }), 0, 0.9, 0);
    weapon.add(orb);
    parts.orb = orb;
  } else if (opts.weapon === 'spear') {
    weapon.add(cyl(0.025, 0.025, 1.9, 5, mat(pal.wood), 0, 0.55, 0));
    weapon.add(cone(0.05, 0.22, 5, metal, 0, 1.55, 0));
  } else if (opts.weapon === 'axe') {
    weapon.add(cyl(0.03, 0.03, 0.9, 5, mat(pal.wood), 0, 0.3, 0));
    weapon.add(box(0.22, 0.18, 0.05, metal, 0.1, 0.72, 0));
  } else if (opts.weapon === 'tool') {
    weapon.add(cyl(0.03, 0.03, 0.8, 5, mat(pal.wood), 0, 0.25, 0));
    weapon.add(box(0.2, 0.07, 0.06, metal, 0, 0.62, 0));
  } else { // épée par défaut
    weapon.add(box(0.05, 0.75, 0.09, metal, 0, 0.42, 0));
    weapon.add(box(0.16, 0.05, 0.1, accent, 0, 0.08, 0));
  }
  g.add(weapon);
  parts.weapon = weapon;

  // bouclier héraldique : face au champ de faction, jante et boss à l'accent
  if (opts.shield) {
    const rim = cyl(0.27, 0.27, 0.04, 12, accent, -0.3, 0.75, 0.06);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = 0.2;
    const face = cyl(0.22, 0.22, 0.05, 12, cloth, -0.3, 0.75, 0.09);
    face.rotation.x = Math.PI / 2;
    face.rotation.z = 0.2;
    const boss = sphere(0.07, accent, -0.3, 0.75, 0.13);
    g.add(rim, face, boss);
    parts.shield = face;
  }
  // cape (héros / élite)
  if (opts.cape) {
    const cape = box(0.44, 0.7, 0.03, mat(opts.capeColor ?? pal.cloth), 0, 0.75, -0.16);
    cape.rotation.x = 0.12;
    g.add(cape);
    parts.cape = cape;
  }
  // plume d'élite
  if (opts.plume) {
    g.add(cone(0.05, 0.3, 5, mat(opts.plumeColor ?? 0xd84a3a), 0, 1.45, 0));
  }
  return { group: g, parts };
}

function horseMesh(pal, teamCol) {
  const g = new THREE.Group();
  const body = mat(0x5a4632);
  const b = box(0.5, 0.55, 1.25, body, 0, 0.85, 0);
  const neck = box(0.22, 0.5, 0.3, body, 0, 1.15, 0.55);
  neck.rotation.x = -0.5;
  const head = box(0.2, 0.22, 0.42, body, 0, 1.32, 0.78);
  const legFL = box(0.12, 0.6, 0.12, body, -0.18, 0.3, 0.45);
  const legFR = box(0.12, 0.6, 0.12, body, 0.18, 0.3, 0.45);
  const legBL = box(0.12, 0.6, 0.12, body, -0.18, 0.3, -0.45);
  const legBR = box(0.12, 0.6, 0.12, body, 0.18, 0.3, -0.45);
  const tail = box(0.08, 0.4, 0.08, mat(0x2a2018), 0, 0.95, -0.68);
  tail.rotation.x = 0.5;
  const saddle = box(0.54, 0.12, 0.5, mat(teamCol.getHex()), 0, 1.15, -0.05);
  // caparaçon : étoffe au champ de faction sur les flancs + liseré à l'accent
  const caparison = box(0.58, 0.42, 1.05, mat(teamCol.getHex()), 0, 0.72, -0.05);
  const capTrim = box(0.60, 0.07, 1.07, mat(pal.accent), 0, 0.52, -0.05);
  g.add(b, neck, head, legFL, legFR, legBL, legBR, tail, saddle, caparison, capTrim);
  return { group: g, parts: { legFL, legFR, legBL, legBR } };
}

export function createUnitMesh(game, u, def) {
  const pal = paletteOf(u.factionId);
  const teamCol = teamColor(game, u.owner, u.factionId);
  const tags = def.tags || [];
  const g = new THREE.Group();
  let parts = {};
  let hoverBase = 0;

  // Phase 4 lot 2 : rig dédié par def.id (45 unités, généralisation par
  // patrons). Branche AVANT flying/cavalry/beast/siege génériques.
  const lot2Builder = LOT2_UNIT_BUILDERS[def.id];
  // Intégration Codex V7 (2026-12-30) : stack unités détaillé (géométrie
  // procédurale + skinning + animation IK). Branche AVANT lot 2 pour les
  // defId routés (vertical slice extensible à 53/53 — defId/tags identiques).
  if (CODEX_UNIT_IDS.has(def.id)) {
    const built = createCodexUnit(game, u, def, teamCol);
    g.add(built.group);
    parts = built.parts;
    g.userData.rig = built.rig;
  } else if (lot2Builder) {
    const built = lot2Builder({ game, u, def, mat, pal, teamCol });
    g.add(built.group);
    parts = built.parts;
    g.userData.rig = built.rig;
  } else if (tags.includes('flying')) {
    // Valkyrie / Djinn : humanoïde + ailes, flotte au-dessus du sol
    const isSpirit = def.armorClass === 'spirit';
    const h = humanoid(pal, teamCol, {
      weapon: 'staff', orbColor: isSpirit ? (u.factionId === 'desert' ? 0xff6a2a : 0x9ad8ff) : 0xffd88a,
      cape: true, capeColor: isSpirit ? 0x221133 : pal.cloth, plume: true,
      plumeColor: isSpirit ? 0x9a6aff : 0xd8d8ff,
    });
    if (isSpirit) {
      h.group.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.88; o.material.emissive = new THREE.Color(teamCol).multiplyScalar(0.25); } });
    }
    const wingMat = mat(isSpirit ? 0x7a4aff : 0xe8e8f0, { transparent: true, opacity: 0.85, side: THREE.DoubleSide, emissive: isSpirit ? 0x3a1a6a : 0x222233 });
    const wingL = box(0.06, 0.5, 0.9, wingMat, -0.35, 0.95, -0.1);
    wingL.rotation.z = 0.5;
    const wingR = box(0.06, 0.5, 0.9, wingMat, 0.35, 0.95, -0.1);
    wingR.rotation.z = -0.5;
    h.group.add(wingL, wingR);
    parts = { ...h.parts, wingL, wingR };
    g.add(h.group);
    hoverBase = 1.6;
    g.userData.hover = hoverBase;
  } else if (def.id === 'heavy_knight') {
    // R21 Chevalier lourd : rig articulé dédié (galop procédural indexé distance).
    // Branche AVANT le tag 'cavalry' (partagé avec light_cavalry/marshal, inchangés).
    const built = buildHeavyKnight({ game, u, def, mat, pal, teamCol });
    g.add(built.group);
    parts = built.parts;
    g.userData.rig = built.rig;
  } else if (def.id === 'longbowman' || def.id === 'pikeman' || def.id === 'conscript' || def.id === 'fire_lancer') {
    // Unités slice articulées (phase 2d) : R14 archer, R16 piquier, E12 conscrit,
    // E16 lancier du Feu — rigs humanoïdes réutilisables (src/render/rigs/).
    const builders = { longbowman: buildLongbowman, pikeman: buildPikeman, conscript: buildConscript, fire_lancer: buildFireLancer };
    const built = builders[def.id]({ game, u, def, mat, pal, teamCol });
    g.add(built.group);
    parts = built.parts;
    g.userData.rig = built.rig;
  } else if (def.id === 'iron_guard') {
    // E17 Garde Impériale (phase 4 lot 1) : rig dédié (guandao dorée, cape au
    // soleil, stance « ancre de rang » visible) — src/render/rigs/ironGuard.js.
    const built = buildIronGuard({ game, u, def, mat, pal, teamCol });
    g.add(built.group);
    parts = built.parts;
    g.userData.rig = built.rig;
  } else if (def.id === 'mangonel' || def.id === 'trebuchet') {
    // Machines de siège articulées (phase 4 lot 1) : R23 mangonneau à
    // contrepoids, E23 trébuchet à traction — chorégraphie de tir complète
    // (src/render/rigs/siegeEngines.js). Branche AVANT le tag 'siege' générique.
    const built = (def.id === 'mangonel' ? buildMangonel : buildTrebuchet)({ game, u, def, mat, pal, teamCol });
    g.add(built.group);
    parts = built.parts;
    g.userData.rig = built.rig;
  } else if (tags.includes('cavalry')) {
    const horse = horseMesh(pal, teamCol);
    const rider = humanoid(pal, teamCol, {
      weapon: tags.includes('ranged') ? 'bow' : 'spear',
      shield: !tags.includes('ranged'), heavy: def.armorClass === 'heavy',
      tabard: true,
      cape: tags.includes('hero') || tags.includes('elite'), plume: tags.includes('elite'),
    });
    rider.group.position.y = 1.05;
    rider.group.scale.setScalar(0.9);
    g.add(horse.group, rider.group);
    parts = { ...horse.parts, rider: rider.parts };
  } else if (def.id === 'war_elephant') {
    const body = mat(0x6a6a72);
    const b = box(1.6, 1.5, 2.6, body, 0, 1.5, 0);
    const head = sphere(0.75, body, 0, 1.9, 1.5);
    const trunk = cyl(0.12, 0.2, 1.3, 6, body, 0, 1.2, 2.1);
    trunk.rotation.x = 0.35;
    const earL = box(0.08, 0.7, 0.5, body, -0.7, 2.0, 1.4);
    const earR = box(0.08, 0.7, 0.5, body, 0.7, 2.0, 1.4);
    const legFL = cyl(0.22, 0.26, 1.0, 6, body, -0.55, 0.5, 0.9);
    const legFR = cyl(0.22, 0.26, 1.0, 6, body, 0.55, 0.5, 0.9);
    const legBL = cyl(0.22, 0.26, 1.0, 6, body, -0.55, 0.5, -0.9);
    const legBR = cyl(0.22, 0.26, 1.0, 6, body, 0.55, 0.5, -0.9);
    const tusks = mat(0xe8e0c8);
    g.add(b, head, trunk, earL, earR, legFL, legFR, legBL, legBR,
      cone(0.06, 0.5, 5, tusks, -0.3, 1.5, 2.0), cone(0.06, 0.5, 5, tusks, 0.3, 1.5, 2.0));
    // harnachement aux couleurs de la tribu
    g.add(box(1.7, 0.25, 1.2, mat(teamCol.getHex()), 0, 2.3, -0.2));
    parts = { legFL, legFR, legBL, legBR };
  } else if (tags.includes('beast')) {
    // meute de guerre : quadrupède bas
    const fur = mat(0x4a3a2a);
    const b = box(0.3, 0.3, 0.8, fur, 0, 0.4, 0);
    const head = box(0.24, 0.24, 0.3, fur, 0, 0.5, 0.5);
    const snout = box(0.12, 0.12, 0.18, mat(0x2a2018), 0, 0.44, 0.68);
    const legFL = box(0.08, 0.3, 0.08, fur, -0.1, 0.15, 0.28);
    const legFR = box(0.08, 0.3, 0.08, fur, 0.1, 0.15, 0.28);
    const legBL = box(0.08, 0.3, 0.08, fur, -0.1, 0.15, -0.28);
    const legBR = box(0.08, 0.3, 0.08, fur, 0.1, 0.15, -0.28);
    const tail = box(0.06, 0.06, 0.3, fur, 0, 0.5, -0.5);
    tail.rotation.x = -0.6;
    g.add(b, head, snout, legFL, legFR, legBL, legBR, tail);
    g.add(box(0.32, 0.08, 0.3, mat(teamCol.getHex()), 0, 0.56, -0.05)); // harnais
    parts = { legFL, legFR, legBL, legBR };
  } else if (tags.includes('siege')) {
    // engine de siège : châssis bois + bras + roues
    const wood = mat(pal.wood);
    const woodDark = mat(pal.woodDark);
    const base = box(1.3, 0.25, 1.8, woodDark, 0, 0.55, 0);
    const wheelFL = cyl(0.35, 0.35, 0.12, 10, woodDark, -0.7, 0.35, 0.6);
    wheelFL.rotation.z = Math.PI / 2;
    const wheelFR = cyl(0.35, 0.35, 0.12, 10, woodDark, 0.7, 0.35, 0.6);
    wheelFR.rotation.z = Math.PI / 2;
    const wheelBL = cyl(0.35, 0.35, 0.12, 10, woodDark, -0.7, 0.35, -0.6);
    wheelBL.rotation.z = Math.PI / 2;
    const wheelBR = cyl(0.35, 0.35, 0.12, 10, woodDark, 0.7, 0.35, -0.6);
    wheelBR.rotation.z = Math.PI / 2;
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0.75, -0.5);
    const arm = box(0.14, 0.14, 2.0, wood, 0, 0, 0.7);
    const counterweight = box(0.5, 0.5, 0.5, mat(pal.stone), 0, 0, -0.5);
    const cup = cyl(0.22, 0.16, 0.2, 8, woodDark, 0, 0, 1.7);
    armPivot.add(arm, counterweight, cup);
    armPivot.rotation.x = -0.5;
    const frameL = box(0.1, 1.0, 0.1, wood, -0.5, 1.0, -0.5);
    const frameR = box(0.1, 1.0, 0.1, wood, 0.5, 1.0, -0.5);
    g.add(base, wheelFL, wheelFR, wheelBL, wheelBR, armPivot, frameL, frameR);
    g.add(box(1.36, 0.1, 0.4, mat(teamCol.getHex()), 0, 0.7, 0.7)); // bannière d'équipe
    parts = { armPivot };
  } else if (def.id === 'pack_camel') {
    const body = mat(0xa8885a);
    const b = box(0.55, 0.6, 1.4, body, 0, 1.0, 0);
    const hump = sphere(0.35, body, 0, 1.35, -0.1);
    const neck = box(0.2, 0.7, 0.25, body, 0, 1.35, 0.65);
    neck.rotation.x = -0.4;
    const head = box(0.2, 0.2, 0.4, body, 0, 1.65, 0.9);
    const legFL = box(0.1, 0.7, 0.1, body, -0.2, 0.35, 0.5);
    const legFR = box(0.1, 0.7, 0.1, body, 0.2, 0.35, 0.5);
    const legBL = box(0.1, 0.7, 0.1, body, -0.2, 0.35, -0.5);
    const legBR = box(0.1, 0.7, 0.1, body, -0.2, 0.35, -0.5);
    legBR.position.x = 0.2;
    const cargo = box(0.6, 0.4, 0.7, mat(pal.cloth), 0, 1.5, -0.35);
    g.add(b, hump, neck, head, legFL, legFR, legBL, legBR, cargo);
    parts = { legFL, legFR, legBL, legBR };
  } else {
    // humanoïde (infanterie, tireur, ouvrier, héros…)
    const isWorker = tags.includes('worker');
    const isHero = tags.includes('hero');
    const isElite = tags.includes('elite');
    const ranged = tags.includes('ranged');
    const weapon = isWorker ? 'tool'
      : ranged ? (def.projectile === 'fire' || def.projectile === 'magic' ? 'staff' : (def.projectile === 'bolt' ? 'bow' : 'bow'))
      : (def.damageType === 'pierce' && def.range > 2.2 ? 'spear' : (u.factionId === 'vikings' ? 'axe' : 'sword'));
    const h = humanoid(pal, teamCol, {
      weapon,
      shield: !ranged && !isWorker && def.armorClass !== 'light',
      heavy: def.armorClass === 'heavy',
      tabard: !isWorker,
      cape: isHero || isElite,
      capeColor: isHero ? pal.accent : pal.cloth,
      plume: isElite,
      plumeColor: isHero ? 0xe6c35c : pal.accent,
      orbColor: def.projectile === 'fire' ? 0xff6a2a : (def.projectile === 'magic' ? 0x9ad8ff : 0xffd88a),
    });
    g.add(h.group);
    parts = h.parts;
    // étendard pour les héros
    if (isHero) {
      const pole = cyl(0.03, 0.03, 1.8, 5, mat(pal.woodDark), -0.35, 1.2, -0.1);
      const flag = box(0.5, 0.32, 0.02, mat(teamCol.getHex(), { side: THREE.DoubleSide }), -0.13, 1.85, -0.1);
      g.add(pole, flag);
      parts.flag = flag;
    }
  }

  // échelle selon le rayon de collision (unités lisibles à l'écran) ;
  // élites et héros légèrement plus imposants (direction artistique §7)
  const eliteBoost = (tags.includes('elite') || tags.includes('hero')) ? 1.12 : 1;
  const scale = Math.max(0.9, Math.min(1.7, (def.radius || 0.45) / 0.45 * 1.15)) * eliteBoost;
  g.scale.setScalar(scale);
  g.userData.parts = parts;
  g.userData.defId = def.id;
  g.userData.entityId = u.id;
  g.userData.isUnit = true;
  return g;
}

// ---------- Bâtiments ----------

export function createBuildingMesh(game, b, def) {
  const pal = paletteOf(b.factionId);
  const teamCol = teamColor(game, b.owner, b.factionId);
  const g = new THREE.Group();
  const wM = b.wM, hM = b.hM;
  const w = Math.min(wM, 10), d = Math.min(hM, 10);
  const tags = def.tags || [];
  const wood = mat(pal.wood);
  const woodDark = mat(pal.woodDark);
  const stone = mat(pal.stone);
  const roof = mat(pal.roof);
  const cloth = mat(teamCol.getHex());
  const accent = mat(pal.accent);

  const addBanner = (x, z, h = 3) => {
    const pole = cyl(0.05, 0.05, h, 5, woodDark, x, h / 2, z);
    const flag = box(0.7, 0.45, 0.03, mat(teamCol.getHex(), { side: THREE.DoubleSide }), x + 0.38, h - 0.3, z);
    g.add(pole, flag);
  };

  // Phase 4 lot 3 : builder dédié par faction (50 bâtiments). Branche AVANT
  // toutes les branches génériques (ancres mobiles/statiques, wall, attack,
  // produces, refines, auras, dropoff, fallback).
  const lot3Builder = (LOT3_BUILDING_BUILDERS[b.factionId] || {})[def.id];
  if (lot3Builder) {
    const built = lot3Builder({ game, b, def, mat, pal, teamCol, w, d });
    g.add(built.group);
    g.userData.parts = built.parts || {};
    if (built.rig) g.userData.rig = built.rig;
    // Propager sur le group EXTERNE les hooks posés par le builder sur son
    // propre group racine : entities.js lit rec.group.userData (le group
    // externe) — animations génériques gratuites (crystal/ember/coin) et
    // contrat de ruine progressive des murs (damageParts/wallBody/wallDebris).
    for (const k of ['crystal', 'ember', 'coin', 'damageParts', 'wallBody', 'wallDebris']) {
      if (built.group.userData[k] !== undefined) g.userData[k] = built.group.userData[k];
    }
  } else if (def.isAnchor && def.mobile) {
    // Ancre mobile : drakkar terrestre (vikings) ou tente-monde (perles)
    if (b.factionId === 'vikings') {
      // coque effilée : 3 segments (poupe large, centre, proue pointue)
      const hullMid = box(w * 0.62, 1.1, d * 0.5, woodDark, 0, 0.85, 0);
      const hullBack = box(w * 0.5, 0.95, d * 0.28, woodDark, 0, 0.8, -d * 0.36);
      hullBack.scale.x = 0.8;
      const hullFront = box(w * 0.5, 0.95, d * 0.28, woodDark, 0, 0.8, d * 0.36);
      hullFront.scale.x = 0.8;
      const deck = box(w * 0.55, 0.15, d * 0.8, wood, 0, 1.45, 0);
      // tête de dragon à la proue
      const dragonHead = sphere(0.32, woodDark, 0, 1.7, d * 0.52);
      const snout = box(0.22, 0.18, 0.5, woodDark, 0, 1.62, d * 0.52 + 0.35);
      const eyeL = sphere(0.05, mat(0xffd24a, { emissive: 0xffaa00, emissiveIntensity: 2 }), -0.14, 1.82, d * 0.52 + 0.12);
      const eyeR = sphere(0.05, mat(0xffd24a, { emissive: 0xffaa00, emissiveIntensity: 2 }), 0.14, 1.82, d * 0.52 + 0.12);
      // queue recourbée à la poupe
      const tail = cone(0.18, 0.9, 5, woodDark, 0, 1.5, -d * 0.52);
      tail.rotation.x = -0.9;
      const mast = cyl(0.08, 0.1, 4.2, 6, wood, 0, 3.5, 0);
      // voile héraldique : champ de faction, bordures à l'accent, emblème discoïdal
      const sail = new THREE.Group();
      const field = box(w * 0.62, 2.3, 0.05, mat(teamCol.getHex(), { side: THREE.DoubleSide }), 0, 3.5, 0.06);
      const trimTop = box(w * 0.64, 0.12, 0.06, mat(pal.accent, { side: THREE.DoubleSide }), 0, 4.68, 0.06);
      const trimBot = box(w * 0.64, 0.12, 0.06, mat(pal.accent, { side: THREE.DoubleSide }), 0, 2.32, 0.06);
      const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), mat(pal.accent, { side: THREE.DoubleSide }));
      emblem.position.set(0, 3.5, 0.09);
      const emblemInner = new THREE.Mesh(new THREE.CircleGeometry(0.26, 16), mat(teamCol.getHex(), { side: THREE.DoubleSide }));
      emblemInner.position.set(0, 3.5, 0.10);
      sail.add(field, trimTop, trimBot, emblem, emblemInner);
      const yard = cyl(0.05, 0.05, w * 0.7, 5, wood, 0, 4.9, 0.06);
      yard.rotation.z = Math.PI / 2;
      sail.add(yard);
      const shieldRow = [];
      for (let i = -2; i <= 2; i++) {
        const s = cyl(0.26, 0.26, 0.06, 10, i % 2 === 0 ? accent : cloth, w * 0.33, 1.05, i * (d * 0.15));
        s.rotation.z = Math.PI / 2;
        shieldRow.push(s);
      }
      // roues (drakkar terrestre !)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const wheel = cyl(0.42, 0.42, 0.15, 10, woodDark, sx * w * 0.28, 0.42, sz * d * 0.28);
        wheel.rotation.z = Math.PI / 2;
        g.add(wheel);
      }
      g.add(hullMid, hullBack, hullFront, deck, dragonHead, snout, eyeL, eyeR, tail, mast, sail, ...shieldRow);
      // éclat de la Passe (cristal lumineux)
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), mat(0x9ad8ff, { emissive: 0x4a9ad8, emissiveIntensity: 2.5, transparent: true, opacity: 0.9 }));
      crystal.position.set(0, 2.0, 0);
      g.add(crystal);
      g.userData.crystal = crystal;
    } else {
      // Caravane-Mère : dais pourpre à liserés d'or (planche de référence)
      const tent = cone(Math.max(w, d) * 0.55, 3.2, 8, mat(pal.accent), 0, 1.9, 0);
      const tentTop = cone(0.3, 0.8, 8, mat(pal.metal), 0, 3.9, 0);
      const base = cyl(Math.max(w, d) * 0.5, Math.max(w, d) * 0.55, 0.5, 8, woodDark, 0, 0.25, 0);
      const trim = cyl(Math.max(w, d) * 0.53, Math.max(w, d) * 0.56, 0.14, 8, mat(pal.metal, { metalness: 0.7, roughness: 0.35 }), 0, 0.62, 0);
      g.add(tent, tentTop, base, trim);
      // pennons orange aux quatre coins
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const pole = cyl(0.04, 0.04, 2.2, 5, woodDark, sx * w * 0.42, 1.1, sz * d * 0.42);
        const flag = box(0.4, 0.26, 0.03, mat(teamCol.getHex(), { side: THREE.DoubleSide }), sx * w * 0.42 + 0.21, 2.0, sz * d * 0.42);
        g.add(pole, flag);
      }
      for (const sx of [-1, 1]) {
        const wagon = box(1.2, 0.7, 1.8, wood, sx * (w * 0.42), 0.75, d * 0.1);
        const wheel1 = cyl(0.35, 0.35, 0.12, 10, woodDark, sx * (w * 0.42) - 0.65, 0.35, d * 0.1);
        wheel1.rotation.z = Math.PI / 2;
        const wheel2 = cyl(0.35, 0.35, 0.12, 10, woodDark, sx * (w * 0.42) + 0.65, 0.35, d * 0.1);
        wheel2.rotation.z = Math.PI / 2;
        g.add(wagon, wheel1, wheel2);
      }
      const pearl = sphere(0.3, mat(0xd8b0ff, { emissive: 0x7b3fa0, emissiveIntensity: 2.5 }), 0, 4.4, 0);
      g.add(pearl);
      g.userData.crystal = pearl;
    }
  } else if (def.isAnchor) {
    // Ancres statiques héros (phase 4 lot 1) : Château-Ancre (kingdom/castle)
    // et Citadelle Céleste (empire/citadel) — builders dédiés
    // src/render/rigs/anchorBuildings.js (donjon crénelé à machicoulis, tours
    // d'angle à toits d'ardoise / forteresse-observatoire terrassée à pagodes et
    // sphère armillaire dorée ; drapeaux au vent et armillaire animés via
    // rig.animate, câblé dans entities.js branche building).
    const anchorBuilders = { castle: buildCastle, citadel: buildCitadel };
    const builder = anchorBuilders[def.id];
    if (builder) {
      const built = builder({ game, b, def, mat, pal, teamCol, w, d });
      g.add(built.group);
      g.userData.parts = built.parts;
      g.userData.rig = built.rig;
    } else {
      // fallback générique (ancre statique non couverte par un builder dédié)
      const keep = box(w * 0.55, 4.5, d * 0.55, stone, 0, 2.25, 0);
      g.add(keep);
      addBanner(0, -d * 0.3, 6.5);
    }
  } else if (tags.includes('wall')) {
    const isStone = b.factionId === 'kingdom' || b.factionId === 'empire';
    const h = isStone ? 2.6 : 1.8;
    const seg = box(wM * 0.98, h, hM * 0.98, isStone ? stone : wood, 0, h / 2, 0);
    g.add(seg);
    if (isStone) {
      // Fortification DESTRUCTIBLE (mandat phase 2) : le mur est construit en
      // éléments taggés par seuil de ruine (userData.damageTier) — entities.js
      // les fait disparaître/basculer progressivement selon hp/maxHp :
      // tier 1 = corniche (dès 75 % de hp perdus… voir entities.js), tier 2 =
      // merlon central (50 %), tier 3 = merlons latéraux (25 %).
      const stoneDark = mat(new THREE.Color(pal.stone).multiplyScalar(0.72).getHex());
      // appareil suggéré : fines lattes de joint horizontales (matière)
      for (let j = 1; j <= 3; j++) {
        g.add(box(wM * 0.99, 0.03, hM * 1.0, stoneDark, 0, (h / 4) * j, 0));
      }
      // corniche sommitale (tier 1)
      const cornice = box(wM * 1.02, 0.16, hM * 1.04, stoneDark, 0, h - 0.08, 0);
      cornice.userData.damageTier = 1;
      g.add(cornice);
      // merlons individuels (tiers 2 et 3)
      const damageParts = [cornice];
      for (let i = -1; i <= 1; i++) {
        const m = box(0.35, 0.4, hM * 0.98, stone, i * wM * 0.3, h + 0.2, 0);
        m.userData.damageTier = i === 0 ? 2 : 3;
        g.add(m);
        damageParts.push(m);
      }
      // corps du mur exposé pour l'affaissement progressif (entities.js)
      seg.userData.wallBody = true;
      g.userData.wallBody = seg;
      g.userData.damageParts = damageParts;
      // débris au sol révélés progressivement par entities.js (tiers 2/3)
      const debris = [];
      for (let i = 0; i < 3; i++) {
        const d = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + i * 0.05, 0), stoneDark);
        d.position.set((i - 1) * wM * 0.3, 0.1, (i % 2 ? 1 : -1) * hM * 0.35);
        d.rotation.set(i, i * 2, i * 0.5);
        d.castShadow = true;
        d.visible = false;
        d.userData.debrisTier = i === 0 ? 2 : 3;
        g.add(d);
        debris.push(d);
      }
      g.userData.wallDebris = debris;
    } else {
      // palissade : pieux individuels taggés (tiers 2/3) pour la ruine progressive
      const damageParts = [];
      for (let i = -2; i <= 2; i++) {
        const p = cyl(0.07, 0.09, h + 0.5, 5, woodDark, i * wM * 0.2, (h + 0.5) / 2, 0);
        p.userData.damageTier = Math.abs(i) === 2 ? 3 : 2;
        g.add(p);
        damageParts.push(p);
      }
      g.userData.damageParts = damageParts;
      g.userData.wallBody = seg;
      seg.userData.wallBody = true;
    }
  } else if (def.attack) {
    // tour de guet
    const h = 4.5;
    const isStone = b.factionId === 'kingdom';
    g.add(cyl(0.9, 1.2, h, 8, isStone ? stone : wood, 0, h / 2, 0));
    g.add(cyl(1.3, 1.3, 0.25, 8, woodDark, 0, h, 0));
    g.add(cone(1.5, 1.4, 8, roof, 0, h + 0.8, 0));
    addBanner(0.9, 0, h + 0.4);
  } else if (def.produces && def.produces.resource === 'food') {
    // bâtiment nourriture : parcelle + cabane
    const plot = box(w * 0.95, 0.12, d * 0.95, mat(b.factionId === 'empire' ? 0x4a7a3a : (b.factionId === 'desert' ? 0x5a8a4a : 0x8a9a4a)), 0, 0.06, 0);
    g.add(plot);
    // rangs de cultures
    for (let i = -2; i <= 2; i++) {
      g.add(box(w * 0.9, 0.1, 0.18, mat(b.factionId === 'empire' ? 0x6abf4a : 0xc9b04a), 0, 0.14, i * d * 0.16));
    }
    if (def.id === 'fishing_hut') {
      // cabane sur pilotis près de l'eau
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.08, 0.08, 1.2, 5, woodDark, sx * 0.7, 0.6, sz * 0.7));
      g.add(box(1.8, 1.0, 1.8, wood, 0, 1.7, 0));
      const fishRoof = gableRoof(2.1, 2.1, 0.7, roof);
      fishRoof.position.y = 2.2;
      g.add(fishRoof);
      g.add(cyl(0.03, 0.03, 1.6, 4, woodDark, 1.2, 1.6, 0.9)); // canne à pêche
    } else if (def.id === 'goat_pen' || def.id === 'hunting_lodge') {
      g.add(box(1.6, 0.9, 1.4, wood, w * 0.22, 0.55, 0));
      const penRoof = gableRoof(1.8, 1.6, 0.6, roof);
      penRoof.position.set(w * 0.22, 1.0, 0);
      g.add(penRoof);
      // clôtures
      for (let i = -2; i <= 2; i++) {
        g.add(cyl(0.05, 0.05, 0.7, 4, woodDark, -w * 0.4, 0.35, i * d * 0.18));
      }
    } else {
      g.add(box(1.7, 1.1, 1.5, wood, w * 0.2, 0.65, -d * 0.2));
      const r = gableRoof(2.0, 1.8, 0.7, roof);
      r.position.set(w * 0.2, 1.2, -d * 0.2);
      g.add(r);
    }
  } else if (def.refines || (def.produces && def.produces.resource === 'gold')) {
    // forge / fonderie / monnaie / souk
    g.add(box(w * 0.8, 1.6, d * 0.8, b.factionId === 'kingdom' ? stone : wood, 0, 0.8, 0));
    const chimney = cyl(0.28, 0.38, 2.6, 6, stone, w * 0.22, 2.3, -d * 0.15);
    g.add(chimney);
    // braise lumineuse
    const ember = box(0.5, 0.3, 0.5, mat(0xff7a2a, { emissive: 0xff5a1a, emissiveIntensity: 2.2 }), -w * 0.15, 0.5, d * 0.32);
    g.add(ember);
    g.userData.ember = ember;
    const forgeRoof = gableRoof(w * 0.9, d * 0.9, 0.8, roof);
    forgeRoof.position.y = 1.6;
    g.add(forgeRoof);
    if (def.refines && def.refines.output === 'gold' || (def.produces && def.produces.resource === 'gold')) {
      const coin = cyl(0.3, 0.3, 0.08, 12, mat(0xe6c35c, { metalness: 0.8, roughness: 0.3, emissive: 0x6a4a00 }), 0, 2.2, d * 0.3);
      coin.rotation.x = Math.PI / 2;
      g.add(coin);
      g.userData.coin = coin;
    }
  } else if ((def.trains || []).length > 0) {
    // caserne / bâtiment de production
    const bw = w * 0.85, bd = d * 0.8;
    g.add(box(bw, 1.7, bd, wood, 0, 0.85, 0));
    const r = gableRoof(bw + 0.3, bd + 0.3, 1.0, roof);
    r.position.y = 1.7;
    g.add(r);
    g.add(box(0.9, 1.3, 0.15, woodDark, 0, 0.65, bd / 2)); // porte
    // boucliers/étendards sur la façade
    for (const sx of [-1, 1]) {
      const s = cyl(0.3, 0.3, 0.06, 10, sx < 0 ? cloth : accent, sx * bw * 0.3, 1.2, bd / 2 + 0.05);
      s.rotation.x = Math.PI / 2;
      g.add(s);
    }
    addBanner(bw * 0.42, -bd * 0.3, 3.4);
    // enclume / billot d'entraînement
    g.add(cyl(0.3, 0.35, 0.5, 6, woodDark, -bw * 0.35, 0.25, bd * 0.55));
  } else if ((def.popCap || 0) > 0) {
    // maison
    const hw = Math.min(w * 0.8, 4), hd = Math.min(d * 0.8, 4);
    if (b.factionId === 'desert') {
      g.add(cone(hw * 0.75, 2.2, 8, mat(pal.cloth), 0, 1.3, 0));
      g.add(cyl(hw * 0.7, hw * 0.75, 0.4, 8, woodDark, 0, 0.2, 0));
    } else if (b.factionId === 'empire') {
      g.add(box(hw, 1.5, hd, wood, 0, 0.75, 0));
      const eave = cone(hw * 0.85, 0.6, 4, roof, 0, 1.8, 0);
      eave.rotation.y = Math.PI / 4;
      g.add(eave);
      g.add(box(hw * 0.7, 1.0, hd * 0.7, mat(pal.cloth), 0, 2.3, 0));
      const eave2 = cone(hw * 0.6, 0.5, 4, roof, 0, 3.0, 0);
      eave2.rotation.y = Math.PI / 4;
      g.add(eave2);
    } else {
      g.add(box(hw, 1.5, hd, b.factionId === 'kingdom' ? stone : wood, 0, 0.75, 0));
      const r = gableRoof(hw + 0.3, hd + 0.3, 1.1, roof);
      r.position.y = 1.5;
      g.add(r);
      g.add(box(0.7, 1.1, 0.12, woodDark, 0, 0.55, hd / 2));
      // cheminée
      g.add(box(0.35, 0.9, 0.35, stone, hw * 0.3, 2.0, -hd * 0.2));
    }
  } else if (def.aura && (def.aura.type === 'morale')) {
    // temple / sanctuaire / chapelle / dojo
    const tw = Math.min(w * 0.8, 5);
    g.add(box(tw, 0.4, tw, stone, 0, 0.2, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(cyl(0.16, 0.2, 2.2, 6, b.factionId === 'desert' ? mat(pal.stone) : stone, sx * tw * 0.35, 1.5, sz * tw * 0.35));
    }
    g.add(box(tw * 0.8, 1.2, tw * 0.8, mat(pal.cloth), 0, 1.4, 0));
    if (b.factionId === 'empire' || b.factionId === 'desert') {
      const dome = sphere(tw * 0.45, mat(b.factionId === 'desert' ? pal.roof : roof), 0, 2.6, 0, 10);
      dome.scale.y = 0.7;
      g.add(dome);
      g.add(cyl(0.04, 0.04, 0.8, 4, accent, 0, 3.2, 0));
    } else {
      const r = gableRoof(tw + 0.4, tw + 0.4, 1.0, roof);
      r.position.y = 2.0;
      g.add(r);
      g.add(box(0.12, 0.8, 0.12, accent, 0, 3.0, 0));
      g.add(box(0.5, 0.12, 0.12, accent, 0, 3.2, 0));
    }
    // brasero / feu sacré
    const fire = sphere(0.18, mat(0xffa03a, { emissive: 0xff7a1a, emissiveIntensity: 2.5 }), 0, 0.7, tw * 0.55);
    g.add(fire);
    g.userData.ember = fire;
  } else if (def.aura && def.aura.type === 'supply') {
    // poste de ravitaillement / entrepôt
    g.add(box(w * 0.7, 1.2, d * 0.7, wood, 0, 0.6, 0));
    const supplyRoof = gableRoof(w * 0.8, d * 0.8, 0.7, roof);
    supplyRoof.position.y = 1.2;
    g.add(supplyRoof);
    for (let i = 0; i < 3; i++) {
      g.add(box(0.5, 0.5, 0.5, woodDark, -w * 0.3 + i * 0.55, 0.25, d * 0.45));
    }
    addBanner(w * 0.35, 0, 3.0);
  } else if (def.aura && def.aura.type === 'stealth') {
    // cache d'embuscade : tertre avec entrée sombre
    const mound = sphere(Math.min(w, d) * 0.45, mat(0x3a4a2a), 0, 0.3, 0, 8);
    mound.scale.y = 0.55;
    g.add(mound);
    g.add(box(0.7, 0.5, 0.3, mat(0x0a0a08), 0, 0.3, d * 0.3));
    for (let i = 0; i < 3; i++) {
      g.add(cone(0.25, 0.9, 5, mat(0x2a3a1a), -0.6 + i * 0.6, 0.75, -d * 0.2));
    }
  } else if (def.dropoff) {
    // camp de dépôt (bûcherons, campement)
    g.add(box(1.6, 1.0, 1.4, wood, 0, 0.5, 0));
    const campRoof = gableRoof(1.9, 1.7, 0.6, roof);
    campRoof.position.y = 1.0;
    g.add(campRoof);
    for (let i = 0; i < 4; i++) {
      const log = cyl(0.14, 0.14, 1.2, 6, woodDark, -0.8 + (i % 2) * 0.35, 0.15 + Math.floor(i / 2) * 0.28, d * 0.42);
      log.rotation.z = Math.PI / 2;
      g.add(log);
    }
  } else {
    // bâtiment générique
    g.add(box(w * 0.7, 1.3, d * 0.7, wood, 0, 0.65, 0));
    const genRoof = gableRoof(w * 0.8, d * 0.8, 0.8, roof);
    genRoof.position.y = 1.3;
    g.add(genRoof);
  }

  g.userData.entityId = b.id;
  g.userData.isBuilding = true;
  g.userData.defId = def.id;
  g.userData.footprint = { w: wM, h: hM };
  return g;
}

// Fantôme de placement (vert/rouge)
export function createGhostMesh(game, def, factionId) {
  const fakeB = { id: -1, owner: 1, factionId, wM: def.footprint.w * game.map.tileSize, hM: def.footprint.h * game.map.tileSize, x: 0, z: 0 };
  const g = createBuildingMesh(game, fakeB, def);
  g.traverse(o => {
    if (o.isMesh) {
      o.material = o.material.clone();
      o.material.transparent = true;
      o.material.opacity = 0.45;
      o.material.depthWrite = false;
      o.castShadow = false;
    }
  });
  g.userData.ghostMats = [];
  g.traverse(o => { if (o.isMesh) g.userData.ghostMats.push(o.material); });
  return g;
}

export function setGhostValid(ghost, valid) {
  const col = valid ? 0x4aff6a : 0xff4a4a;
  for (const m of ghost.userData.ghostMats) {
    m.color.setHex(col);
    m.emissive = new THREE.Color(col).multiplyScalar(0.3);
  }
}
