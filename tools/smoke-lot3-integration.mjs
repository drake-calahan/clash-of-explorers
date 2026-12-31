// Smoke test d'intégration phase 4 lot 3 — passe par la VRAIE factory
// createBuildingMesh (src/render/meshFactory.js) pour les 54 bâtiments des
// 4 factions (50 builders lot 3 + castle/citadel/stone_wall/wall historiques).
// Vérifie le routage, la construction, les hooks propagés sur le group externe
// (crystal/ember/coin/damageParts/wallBody/wallDebris), l'emprise et rig.animate.
// Run : node tools/smoke-lot3-integration.mjs
import * as THREE from '../vendor/three.module.js';
import { createBuildingMesh } from '../src/render/meshFactory.js';
import fs from 'fs';

const FACTIONS = ['kingdom', 'empire', 'vikings', 'desert'];
// defId NON couverts par les tables lot 3 (branches historiques)
const HISTORICAL = new Set(['castle', 'citadel', 'stone_wall', 'wall']);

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
    if (v && [v.x, v.y, v.z, v.w].some(n => n !== undefined && Number.isNaN(n))) out.push(path + '.' + name);
  }
  for (const c of obj.children || []) scanNaN(c, path + '/' + (c.name || c.type), out);
}

for (const f of FACTIONS) {
  const defs = JSON.parse(fs.readFileSync(new URL('../data/factions/' + f + '.json', import.meta.url), 'utf8')).buildings;
  for (const def of defs) {
    const b = {
      id: 1, owner: 1, factionId: f, x: 0, z: 0, built: 1, packed: false,
      hp: def.hp, maxHp: def.hp,
      wM: def.footprint.w * 2, hM: def.footprint.h * 2,
    };
    const tag = f + '/' + def.id;
    try {
      const g = createBuildingMesh(game, b, def);
      let meshes = 0;
      g.traverse(o => { if (o.isMesh) meshes++; });
      totalMeshes += meshes;
      const nan = [];
      scanNaN(g, tag, nan);
      const ud = g.userData;
      const problems = [];
      if (!g.children.length) problems.push('groupe vide');
      if (meshes < 10) problems.push('trop peu de meshes (' + meshes + ')');
      if (nan.length) problems.push('NaN: ' + nan.slice(0, 3).join(','));
      // emprise au sol dans w×d (+20 % de tolérance pour débords de toit)
      const w = Math.min(b.wM, 10), d = Math.min(b.hM, 10);
      const box = new THREE.Box3().setFromObject(g, true);
      const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
      if (sx > w * 1.2 + 0.01 || sz > d * 1.2 + 0.01) {
        problems.push('emprise ' + sx.toFixed(2) + '×' + sz.toFixed(2) + ' > ' + w + '×' + d + ' (+20%)');
      }
      if (box.min.y < -0.30) problems.push('sous le sol: min.y=' + box.min.y.toFixed(2));
      // Note : de petits dépassements sous y=0 (jusqu'à -0,30) sont INTENTIONNELS
      // pour les props plantés dans le sol (débris de mur à moitié enfouis,
      // jambes de tour, buttes de terre de cache, piquets de tente) — ils évitent
      // le flotttement sur terrain irrégulier. Vérifié par diagnostic mesh par
      // mesh le 2026-12-30 (stone_wall/wall, watchtower, ambush_cache, tent).
      // rig : tous les builders lot 3 + ancres héros en ont un
      const route = HISTORICAL.has(def.id) ? 'historique' : 'lot3';
      if (route === 'lot3' && !(ud.rig && ud.rig.animate)) problems.push('rig.animate manquant');
      // hooks propagés sur le group externe
      if (route === 'lot3') {
        // au moins parts non vide
        if (!ud.parts || !Object.keys(ud.parts).length) problems.push('parts vides');
      }
      // murs : contrat de destruction présent (lot 3 ou générique)
      if ((def.tags || []).includes('wall')) {
        if (!ud.damageParts || !ud.damageParts.length) problems.push('damageParts manquant');
        else {
          const tiers = new Set(ud.damageParts.map(p => p.userData.damageTier));
          if (!tiers.has(2) && !tiers.has(3)) problems.push('damageParts sans tiers 2/3');
        }
        if (!ud.wallBody) problems.push('wallBody manquant');
      }
      // animate sans erreur ni NaN apparu
      if (ud.rig && ud.rig.animate) {
        const rec = { group: g };
        ud.rig.animate(rec, b, 0.016, 1.0);
        ud.rig.animate(rec, b, 0.016, 2.5);
        const nan2 = [];
        scanNaN(g, tag, nan2);
        if (nan2.length) problems.push('NaN après animate: ' + nan2.slice(0, 3).join(','));
      }
      const hooks = ['crystal', 'ember', 'coin', 'damageParts', 'wallBody', 'wallDebris'].filter(k => ud[k] !== undefined);
      if (problems.length) {
        fail++;
        failures.push(tag + ' [' + route + '] ' + problems.join(' ; '));
        console.log('ECHEC', tag, '[' + route + ']', problems.join(' ; '));
      } else {
        pass++;
        console.log('OK  ', tag.padEnd(30), '[' + route + ']', 'meshes=' + String(meshes).padStart(4),
          'box=' + sx.toFixed(1) + '×' + sz.toFixed(1) + '×h' + (box.max.y - box.min.y).toFixed(1),
          hooks.length ? 'hooks=' + hooks.join(',') : '');
      }
    } catch (err) {
      fail++;
      failures.push(tag + ' EXCEPTION: ' + err.message);
      console.log('ECHEC', tag, 'EXCEPTION:', err.message);
    }
  }
}

console.log('\n=== Bilan intégration lot 3 ===');
console.log('bâtiments OK:', pass, '/ 54 — échecs:', fail, '— meshes totaux:', totalMeshes);
if (failures.length) { console.log('ÉCHECS:\n' + failures.join('\n')); process.exit(1); }
console.log('INTÉGRATION LOT 3 PASSED (54/54 via createBuildingMesh réel)');
