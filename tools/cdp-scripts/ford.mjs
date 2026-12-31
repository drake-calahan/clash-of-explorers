// Capture du gué central de M1 (caméra tactique + rapprochée).
// Révèle le brouillard pour la capture de test uniquement (aucun impact simulation).
// Usage : node tools/cdp-scripts/ford.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'ford';

const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);

  // Royaume vs Empire sur la carte canonique M1
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="kingdom"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('map-select').value = 'trois_lunes';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(5000);

  // Révèle toute la carte pour la capture (test visuel uniquement)
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    g.fog.explored.fill(1);
    g.fog.visible.fill(1);
    s.terrain.updateFog(g);
    return true;
  })()`);

  // Vue tactique sur le gué central (case 60,60 -> mètres 121,121)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.target.set(121, 0, 121);
    s.camera.desiredTarget.set(121, 0, 121);
    s.camera.desiredDistance = 60;
    return true;
  })()`);
  await cdp.sleep(2500);
  await cdp.shot(`shots/${PREFIX}-large.png`);

  // Vue rapprochée
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredDistance = 24;
    return true;
  })()`);
  await cdp.sleep(2000);
  await cdp.shot(`shots/${PREFIX}-close.png`);

  // Vue sur la rive ouest du gué (approche des chevaliers)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.target.set(95, 0, 121);
    s.camera.desiredTarget.set(95, 0, 121);
    s.camera.desiredDistance = 35;
    return true;
  })()`);
  await cdp.sleep(2000);
  await cdp.shot(`shots/${PREFIX}-west.png`);

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('captures ford OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 5)) console.log('  ', JSON.stringify(e.args).slice(0, 200));
} finally {
  cdp.close();
}
