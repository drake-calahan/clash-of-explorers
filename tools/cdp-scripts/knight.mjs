// Capture du R21 Chevalier lourd : 6 cavaliers placés sur la rive ouest du gué
// central, capture idle puis galop vers le gué (vues rapprochée et tactique).
// Usage : node tools/cdp-scripts/knight.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'knight';

const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="kingdom"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('map-select').value = 'trois_lunes';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(5000);

  // Révèle la carte + place 6 chevaliers lourds sur la rive ouest (approche du gué)
  const placed = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    g.fog.explored.fill(1); g.fog.visible.fill(1);
    s.terrain.updateFog(g);
    const def = window.__COE.debug.defOf(g, 'kingdom', 'heavy_knight');
    if (!def) return 'def introuvable';
    const ids = [];
    for (let i = 0; i < 6; i++) {
      const u = window.__COE.debug.makeUnit(g, 1, 'kingdom', def, 92 + (i % 3) * 2.4, 112 + Math.floor(i / 3) * 2.6);
      ids.push(u.id);
    }
    window.__knightIds = ids;
    return ids.length + ' chevaliers places';
  })()`);
  console.log('placement:', JSON.stringify(placed));
  await cdp.sleep(1500);

  // Caméra sur le groupe — vue rapprochée idle
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredTarget.set(95, 0, 113);
    s.camera.target.set(95, 0, 113);
    s.camera.desiredDistance = 16;
    s.camera.desiredPitch = 0.42;
    s.camera.desiredYaw = Math.PI * 0.35;
    return true;
  })()`);
  await cdp.sleep(2500);
  await cdp.shot(`shots/${PREFIX}-idle-close.png`);

  // Vue tactique idle
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredDistance = 42;
    s.camera.desiredPitch = 0.95;
    return true;
  })()`);
  await cdp.sleep(2000);
  await cdp.shot(`shots/${PREFIX}-idle-tac.png`);

  // Ordre de charge vers le gué (traversée est) puis captures en galop
  await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    const r = window.__COE.execute(g, { type: 'move', unitIds: window.__knightIds, x: 150, z: 121 }, 1);
    return JSON.stringify(r);
  })()`).then(r => console.log('ordre move:', r));
  await cdp.sleep(1200); // ils prennent de l'élan

  // Suit le groupe en rapproché pendant le galop
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const ids = window.__knightIds;
    let cx = 0, cz = 0, n = 0;
    for (const id of ids) { const u = g.entities.get(id); if (u) { cx += u.x; cz += u.z; n++; } }
    if (n) { cx /= n; cz /= n; }
    s.camera.desiredTarget.set(cx, 0, cz);
    s.camera.desiredDistance = 18;
    s.camera.desiredPitch = 0.42;
    return n + ' suivis, centre ' + cx.toFixed(1) + ',' + cz.toFixed(1);
  })()`).then(r => console.log('suivi:', r));
  await cdp.sleep(900);
  await cdp.shot(`shots/${PREFIX}-galop-close.png`);
  await cdp.sleep(700);
  await cdp.shot(`shots/${PREFIX}-galop-close2.png`);

  // Vue tactique du galop (recentré sur le groupe)
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const ids = window.__knightIds;
    let cx = 0, cz = 0, n = 0;
    for (const id of ids) { const u = g.entities.get(id); if (u) { cx += u.x; cz += u.z; n++; } }
    if (n) { cx /= n; cz /= n; }
    s.camera.desiredTarget.set(cx, 0, cz);
    s.camera.target.set(cx, 0, cz);
    s.camera.desiredDistance = 46;
    s.camera.desiredPitch = 0.95;
    return n;
  })()`);
  await cdp.sleep(1200);
  await cdp.shot(`shots/${PREFIX}-galop-tac.png`);

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('captures knight OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 6)) console.log('  ', JSON.stringify(e.args).slice(0, 300));
} finally {
  cdp.close();
}
