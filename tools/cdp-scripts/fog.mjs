// Test de régression brouillard de guerre (bugs trouvés au playtest 2026-12-27) :
// 1. la texture de fog du terrain doit se rafraîchir pendant le jeu (zones
//    explorées qui s'éclairent) ;
// 2. les ressources 3D ne doivent pas percer à travers le brouillard.
// Usage : node tools/cdp-scripts/fog.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('seed-input').value = 'fog-test-1';
    document.getElementById('size-select').value = '96';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(5000);

  // état initial : nœuds proches visibles, nœuds lointains masqués
  const initial = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, t = s.terrain;
    const anchor = window.__COE.debug.findAnchor(g, 1);
    let nearVisible = 0, farHidden = 0, farTotal = 0;
    for (const n of g.resources) {
      const rec = t.nodeInstance.get(n.id);
      if (!rec) continue;
      const d = Math.hypot(n.x - anchor.x, n.z - anchor.z);
      if (d < 25) { if (!rec.fogHidden) nearVisible++; }
      else { farTotal++; if (rec.fogHidden) farHidden++; }
    }
    return { nearVisible, farHidden, farTotal };
  })()`);
  check('nœuds proches visibles, lointains masqués au départ',
    initial.nearVisible > 0 && initial.farTotal > 0 && initial.farHidden === initial.farTotal,
    JSON.stringify(initial));

  // caméra sur une zone lointaine non explorée → capture (doit être sombre SANS arbres)
  const far = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const anchor = window.__COE.debug.findAnchor(g, 1);
    const enemy = window.__COE.debug.findAnchor(g, 2);
    const mx = (anchor.x + enemy.x) / 2, mz = (anchor.z + enemy.z) / 2;
    s.camera.target.set(mx, 0, mz); s.camera.desiredTarget.set(mx, 0, mz);
    return { mx, mz };
  })()`);
  await cdp.sleep(800);
  await cdp.shot('shots/30-fog-avant-exploration.png');

  // envoie une unité éclaireur au centre (elle explore) puis laisse le fog se mettre à jour
  const scout = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const u = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && e.defId === 'bondir');
    u.x = ${far.mx}; u.z = ${far.mz}; u.order = null; u.path = null;
    for (let i = 0; i < 30; i++) window.__COE.tick(g, window.__COE.DT);
    // vérifie que le core a bien marqué la zone visible
    const ts = g.map.tileSize;
    const tx = Math.floor(${far.mx} / ts), tz = Math.floor(${far.mz} / ts);
    return { coreVisible: !!g.fog.visible[tz * g.map.w + tx], uid: u.id };
  })()`);
  check('le core marque la zone du éclaireur visible', scout.coreVisible, JSON.stringify(scout));
  await cdp.sleep(600); // laisse terrain.updateFog (4 Hz) tourner
  const after = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, t = s.terrain;
    let revealed = 0, stillHiddenFar = 0;
    for (const n of g.resources) {
      const rec = t.nodeInstance.get(n.id);
      if (!rec) continue;
      const d = Math.hypot(n.x - ${far.mx}, n.z - ${far.mz});
      if (d < 20) { if (!rec.fogHidden) revealed++; }
      else if (Math.hypot(n.x - ${far.mx}, n.z - ${far.mz}) > 60) { if (rec.fogHidden) stillHiddenFar++; }
    }
    return { revealed, stillHiddenFar };
  })()`);
  check('les nœuds autour du éclaireur sont révélés (fog terrain rafraîchi)', after.revealed > 0, JSON.stringify(after));
  check('les nœuds très lointains restent masqués', after.stillHiddenFar > 0, JSON.stringify(after));
  await cdp.shot('shots/31-fog-apres-exploration.png');

  const errors = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  check('aucune erreur console', errors.length === 0, errors.slice(0, 2).map(e => String(e.args[0]).slice(0, 140)).join(' | '));
} finally {
  const passed = results.filter(r => r.ok).length;
  console.log(`\n== Bilan fog : ${passed}/${results.length} ==`);
  for (const r of results.filter(r => !r.ok)) console.log(' ÉCHEC: ' + r.name + (r.detail ? ' — ' + r.detail : ''));
  cdp.close();
  process.exit(passed === results.length ? 0 : 1);
}
