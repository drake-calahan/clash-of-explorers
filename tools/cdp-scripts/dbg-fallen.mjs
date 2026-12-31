// Validation visuelle KI-22 : pose couchée des unités fallen/gettingUp.
// Déclenchement DIRECT des timers de sim (u.fallen = 1.2 puis gettingUp) sur
// deux unités ALLIÉES (même owner → pas d'engagement automatique), captures
// à chaque phase : bascule, couché, relevé, debout. usage :
// node tools/cdp-scripts/dbg-fallen.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'dbgfall';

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

  const placed = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 30;
    s.terrain.updateFog(g);
    g.players[2].isAI = false;
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    const kK = D.defOf(g, 'kingdom', 'heavy_knight');
    const kB = D.defOf(g, 'kingdom', 'longbowman');
    if (!kK || !kB) return 'DEF MANQUANTE';
    // deux unités ALLIÉES (owner 1) : pas d'engagement automatique entre elles
    const u1 = D.makeUnit(g, 1, 'kingdom', kK, 100, 118);
    const u2 = D.makeUnit(g, 1, 'kingdom', kB, 104, 118);
    window.__fallIds = [u1.id, u2.id];
    s.camera.minDistance = 5;
    s.camera.desiredTarget.set(102, 0, 118); s.camera.target.set(102, 0, 118);
    s.camera.desiredDistance = 14; s.camera.distance = 14;
    s.camera.desiredPitch = 0.45; s.camera.pitch = 0.45;
    s.camera.desiredYaw = Math.PI * 0.25; s.camera.yaw = Math.PI * 0.25;
    return 'ok ' + window.__fallIds.join(',');
  })()`);
  console.log('placement:', placed);
  await cdp.sleep(1200);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(2)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 60000 });
    console.log('shot', label, 't=' + t);
  };

  await shot('0-debout');

  // Chute des DEUX unités en même temps (fallen = 1,2 s côté sim)
  await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    for (const id of window.__fallIds) {
      const u = g.entities.get(id);
      if (u) { u.fallen = 1.2; u.gettingUp = 0; }
    }
    return true;
  })()`);
  await cdp.sleep(250);
  await shot('1-bascule');
  await cdp.sleep(500);
  await shot('2-couche');
  await cdp.sleep(700); // fallen expire → gettingUp 0,8 s démarre tout seul (sim)
  await shot('3-releve');
  await cdp.sleep(900);
  await shot('4-debout');

  // état final des timers pour vérifier que la sim a bien enchaîné
  const st = await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    return JSON.stringify(window.__fallIds.map(id => {
      const u = g.entities.get(id);
      return u ? { id, fallen: +u.fallen.toFixed(2), gettingUp: +u.gettingUp.toFixed(2) } : { id, gone: true };
    }));
  })()`);
  console.log('timers finaux:', st);

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('dbg-fallen OK — erreurs console:', errors.length);
} finally {
  cdp.close();
}
