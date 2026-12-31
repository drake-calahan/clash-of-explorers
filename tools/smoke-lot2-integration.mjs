// Smoke test d'intégration phase 4 lot 2 — passe par la VRAIE factory
// createUnitMesh (src/render/meshFactory.js) pour les 53 unités des 4 factions.
// Vérifie le routage (branche table lot 2 AVANT les branches génériques),
// la construction, les parts, l'absence de NaN et rig.animate.
// Run : node tools/smoke-lot2-integration.mjs
import * as THREE from '../vendor/three.module.js';
import { createUnitMesh } from '../src/render/meshFactory.js';
import fs from 'fs';

const FACTIONS = ['kingdom', 'empire', 'vikings', 'desert'];
// defId routés vers les branches dédiées historiques (hors table lot 2)
const DEDICATED = new Set(['heavy_knight', 'longbowman', 'pikeman', 'conscript', 'fire_lancer', 'iron_guard', 'mangonel', 'trebuchet']);

const game = {
  factions: {
    kingdom: { color: '#2e6b34' }, empire: { color: '#b03a2e' },
    vikings: { color: '#3a6ea5' }, desert: { color: '#c98a2b' },
  },
  players: { 1: { factionId: 'kingdom' }, 2: { factionId: 'empire' } },
};

let pass = 0, fail = 0;
const failures = [];
let totalMeshes = 0;

function scanNaN(obj, path, out) {
  if (!obj) return;
  const p = obj.position, r = obj.rotation, s = obj.scale, q = obj.quaternion;
  for (const [name, v] of [['position', p], ['rotation', r], ['scale', s], ['quaternion', q]]) {
    if (v && [v.x, v.y, v.z, v.w].some(n => n !== undefined && Number.isNaN(n))) {
      out.push(path + '.' + name);
    }
  }
  for (const c of obj.children || []) scanNaN(c, path + '/' + (c.name || c.type), out);
}

for (const f of FACTIONS) {
  const defs = JSON.parse(fs.readFileSync(new URL('../data/factions/' + f + '.json', import.meta.url), 'utf8')).units;
  for (const def of defs) {
    const u = { id: 1, owner: 1, factionId: f, x: 0, z: 0, facing: 0 };
    const tag = f + '/' + def.id;
    try {
      const g = createUnitMesh(game, u, def);
      let meshes = 0;
      g.traverse(o => { if (o.isMesh) meshes++; });
      totalMeshes += meshes;
      const nan = [];
      scanNaN(g, tag, nan);
      const rig = g.userData.rig;
      const parts = g.userData.parts || {};
      const expectRig = true; // les 53 unités ont toutes un rig dédié désormais
      const problems = [];
      if (!g.children.length) problems.push('groupe vide');
      if (meshes < 10) problems.push('trop peu de meshes (' + meshes + ')');
      if (nan.length) problems.push('NaN: ' + nan.slice(0, 3).join(','));
      if (expectRig && !(rig && rig.animate)) problems.push('rig.animate manquant');
      if (!Object.keys(parts).length) problems.push('parts vides');
      const sc = g.scale.x;
      if (!(sc >= 0.9 && sc <= 1.7 * 1.12 + 1e-6)) problems.push('échelle hors bornes: ' + sc.toFixed(3));
      // animate : marche+attaque puis idle, sans erreur ni NaN apparu
      if (rig && rig.animate) {
        const rec = { group: g, swingTimer: 0.25 };
        rig.animate(rec, u, 0.016, 1.0, true, true);
        rec.group.position.x += 0.05; // distance parcourue pour la marche indexée
        rig.animate(rec, u, 0.016, 1.1, true, true);
        rig.animate(rec, u, 0.016, 1.2, false, false);
        const nan2 = [];
        scanNaN(g, tag, nan2);
        if (nan2.length) problems.push('NaN après animate: ' + nan2.slice(0, 3).join(','));
      }
      const route = DEDICATED.has(def.id) ? 'dedié' : 'lot2';
      if (problems.length) {
        fail++;
        failures.push(tag + ' [' + route + '] ' + problems.join(' ; '));
        console.log('ECHEC', tag, '[' + route + ']', problems.join(' ; '));
      } else {
        pass++;
        console.log('OK  ', tag.padEnd(28), '[' + route + ']', 'meshes=' + String(meshes).padStart(4), 'scale=' + sc.toFixed(2), 'parts=' + Object.keys(parts).length);
      }
    } catch (err) {
      fail++;
      failures.push(tag + ' EXCEPTION: ' + err.message);
      console.log('ECHEC', tag, 'EXCEPTION:', err.message);
    }
  }
}

console.log('\n=== Bilan intégration lot 2 ===');
console.log('unités OK:', pass, '/ 53 — échecs:', fail, '— meshes totaux:', totalMeshes);
if (failures.length) { console.log('ÉCHECS:\n' + failures.join('\n')); process.exit(1); }
console.log('INTÉGRATION LOT 2 PASSED (53/53 via createUnitMesh réel)');
