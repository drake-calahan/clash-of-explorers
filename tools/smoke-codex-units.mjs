// Smoke headless — stack unités Codex V7 intégré (vertical slice 8 unités).
// Construit chaque modèle via le VRAI adaptateur (createCodexUnit), puis
// pilote 100+ frames d'animation (marche en cercle, attaques, chute/relevé)
// avec une entité mock. Vérifie : 1 SkinnedMesh par unité, os présents,
// aucun NaN dans les transforms animés, bounding box finie.
// Usage : node tools/smoke-codex-units.mjs
import * as THREE from '../vendor/three.module.js';
import { loadFactionsFs, assert } from '../tests/helpers.mjs';
import { CODEX_UNIT_IDS, createCodexUnit } from '../src/render/codex/adapter.js';

const { factions } = await loadFactionsFs();
const byId = new Map();
for (const f of Object.values(factions)) {
  for (const d of (f.units || [])) byId.set(d.id, { def: d, factionId: f.id });
}

const game = {
  time: 0,
  entities: new Map(),
  factions,
  players: { 1: { factionId: 'vikings' }, 2: { factionId: 'empire' } },
};

let built = 0, frames = 0;
for (const id of CODEX_UNIT_IDS) {
  const entry = byId.get(id);
  assert(entry, 'def présent pour ' + id);
  const { def, factionId } = entry;
  const u = { id: 1000 + built, factionId, owner: 1, x: 0, z: 0, state: 'idle', attackCd: 0, targetId: null, order: null, fallen: 0, gettingUp: 0 };
  const teamCol = new THREE.Color(factions[factionId].color || '#888888');
  const built2 = createCodexUnit(game, u, def, teamCol);
  // Reproduit le câblage de createUnitMesh : groupe externe + parts + rig
  const outer = new THREE.Group();
  outer.add(built2.group);
  outer.userData.parts = built2.parts;
  outer.userData.rig = built2.rig;
  const rec = { group: outer, swingTimer: 0, def };
  const rig = outer.userData.rig;
  assert(rig && rig.animate, 'rig.animate présent pour ' + id);
  assert(built2.parts && built2.parts.body, 'parts.body présent pour ' + id);

  // 1 SkinnedMesh au moins, avec squelette
  let skinned = 0, bones = 0;
  outer.traverse(o => { if (o.isSkinnedMesh) { skinned++; bones = Math.max(bones, o.skeleton?.bones?.length || 0); } });
  assert(skinned >= 1, id + ' : au moins 1 SkinnedMesh (trouvé ' + skinned + ')');
  assert(bones > 0, id + ' : squelette avec os (' + bones + ')');

  const e = { ...u };
  const dt = 0.1;
  let t = 0;
  const step = (moving, attacking, n) => {
    for (let i = 0; i < n; i++) {
      t += dt; game.time = t;
      if (moving) { e.x += Math.cos(t) * 0.28; e.z += Math.sin(t) * 0.28; e.state = 'moving'; }
      else e.state = 'idle';
      if (attacking && rec.swingTimer <= 0) rec.swingTimer = 0.25; // événement d'attaque (notre convention)
      rig.animate(rec, e, dt, t, moving, rec.swingTimer > 0);
      frames++;
      // Anti-NaN sur les transforms animés
      const p = built2.parts;
      for (const key of ['body', 'chest', 'head']) {
        const o = p[key];
        if (!o) continue;
        assert(Number.isFinite(o.position.x + o.position.y + o.position.z), id + ' ' + key + ' position finie (frame ' + frames + ')');
        assert(Number.isFinite(o.rotation.x + o.rotation.y + o.rotation.z), id + ' ' + key + ' rotation finie (frame ' + frames + ')');
      }
      for (const leg of (p.legs || [])) {
        const o = leg[0];
        if (o) assert(Number.isFinite(o.rotation.x), id + ' leg rotation finie');
      }
      for (const arm of (p.arms || [])) {
        if (arm.arm) assert(Number.isFinite(arm.arm.quaternion.x + arm.arm.quaternion.y + arm.arm.quaternion.z + arm.arm.quaternion.w), id + ' arm quaternion finie');
      }
    }
  };

  step(true, false, 40);          // marche en cercle (foulée IK indexée distance)
  step(false, true, 12);          // cycle d'attaque (swing 0,55 côté Codex)
  step(true, true, 10);           // marche + attaque
  // Chute puis relevé (compteurs de sim)
  e.fallen = 1.2;
  for (let i = 0; i < 12; i++) { t += dt; game.time = t; e.fallen = Math.max(0, e.fallen - dt); rig.animate(rec, e, dt, t, false, false); frames++; }
  e.fallen = 0; e.gettingUp = 0.8;
  for (let i = 0; i < 8; i++) { t += dt; game.time = t; e.gettingUp = Math.max(0, e.gettingUp - dt); rig.animate(rec, e, dt, t, false, false); frames++; }
  e.gettingUp = 0;
  step(false, false, 5);

  // Bounding box finie
  const box = new THREE.Box3().setFromObject(outer);
  assert(Number.isFinite(box.min.x + box.min.y + box.min.z + box.max.x + box.max.y + box.max.z), id + ' : bounding box finie');
  const size = box.getSize(new THREE.Vector3());
  assert(size.y > 0.5 && size.y < 12, id + ' : hauteur plausible (' + size.y.toFixed(2) + ' m)');
  console.log('ok', id, '| skinned=' + skinned, 'os=' + bones, 'h=' + size.y.toFixed(2) + 'm', 'tris~' + (built2.parts.geometry ? built2.parts.geometry.index.count / 3 : '?'));
  built++;
}
console.log('SMOKE CODEX OK : ' + built + ' unités construites, ' + frames + ' frames animées, 0 NaN');
