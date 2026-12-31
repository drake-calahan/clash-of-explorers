// Diagnostic 404 v2 — démarre une partie, spawn une unité Codex (déclenche
// le shader forge au rendu), puis dump ressources + responseStatus + console.
import { connect } from '../cdp.mjs';
const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.sleep(4000);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="kingdom"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('map-select').value = 'trois_lunes';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(5000);
  const spawn = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    s.paused = true;
    const d = D.defOf(g, 'vikings', 'huskarl');
    const u = D.makeUnit(g, 1, 'vikings', d, 121, 121);
    // caméra sur l'unité pour forcer son rendu
    s.camera.desiredTarget.set(121, D.altAt(121, 121) + 1, 121);
    s.camera.target.set(121, D.altAt(121, 121) + 1, 121);
    s.camera.desiredDistance = 8; s.camera.distance = 8;
    return 'spawned ' + u.id;
  })()`);
  console.log(spawn);
  await cdp.sleep(4000); // laisser le rendu compiler le shader forge
  const res = await cdp.eval(`JSON.stringify(performance.getEntriesByType('resource')
    .filter(r => r.name.includes('forge') || r.name.includes('favicon') || r.responseStatus >= 400)
    .map(r => r.responseStatus + ' ' + r.name))`);
  console.log('RESSOURCES CIBLES:', res);
  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 6)) console.log('  ', JSON.stringify(e).slice(0, 400));
} finally {
  await cdp.close();
}
