// Preuve visuelle in-game — unités stack Codex V7 sur NOTRE carte (trois_lunes),
// NOTRE sim, NOTRE HUD. Jeu en PAUSE + ticks manuels (déterministe).
// Usage : node tools/cdp-scripts/codex-ingame.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'cx';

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

  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    s.paused = true;
    g.players[2].isAI = false;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 1e9;
    s.terrain.updateFog(g);
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    window.__ff = (seconds) => { const n = Math.round(seconds / window.__COE.DT); for (let i = 0; i < n; i++) window.__COE.tick(g, window.__COE.DT); return g.time; };
    window.__put = (fac, id, owner, x, z) => {
      const d = window.__COE.debug.defOf(g, fac, id);
      return window.__COE.debug.makeUnit(g, owner, fac, d, x, z).id;
    };
    return 'ok t=' + g.time.toFixed(1);
  })()`);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(1)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 90000 });
    console.log('shot', label, 't=' + t);
  };
  const camOn = async (x, z, dist, pitch, yaw) => {
    await cdp.eval(`(() => {
      const s = window.__COE.state, D = window.__COE.debug;
      const alt = D.altAt(${x}, ${z});
      s.camera.minDistance = 5;
      s.camera.desiredTarget.set(${x}, alt + 1.0, ${z}); s.camera.target.set(${x}, alt + 1.0, ${z});
      s.camera.desiredDistance = ${dist}; s.camera.distance = ${dist};
      s.camera.desiredPitch = ${pitch}; s.camera.pitch = ${pitch};
      s.camera.desiredYaw = ${yaw}; s.camera.yaw = ${yaw};
      return true;
    })()`);
    await cdp.sleep(700);
  };
  const ff = async (sec) => cdp.eval(`window.__ff(${sec})`);

  // Zone dégagée près du gué central (121,121) — corps des unités à hauteur cible +1 m
  // 1) Jarls : huskarl + berserkr côte à côte, idle
  await cdp.eval(`(() => {
    window.__put('vikings', 'huskarl', 1, 116, 116);
    window.__put('vikings', 'berserkr', 1, 119, 116);
    return true;
  })()`);
  await ff(0.5);
  await camOn(117.5, 116, 9, 0.35, Math.PI * 0.15);
  await shot('1-jarls-idle');

  // 2) Marche : ordre move vers le gué, capture en plein pas
  await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    const ids = [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1 && e.defId !== 'serf').map(e => e.id);
    window.__COE.execute(g, { type: 'move', unitIds: ids, x: 121, z: 124 }, 1);
    return ids.length;
  })()`);
  await ff(1.2);
  await camOn(118.5, 119, 10, 0.35, Math.PI * 0.15);
  await shot('2-jarls-marche');

  // 3) Mêlée : conscrits empire en face → engagement auto
  await cdp.eval(`(() => {
    window.__put('empire', 'conscript', 2, 121, 126);
    window.__put('empire', 'conscript', 2, 124, 126);
    return true;
  })()`);
  await ff(2.5);
  await camOn(120, 123, 11, 0.4, Math.PI * 0.15);
  await shot('3-jarls-melee');

  // 4) Marches : chevalier lourd + grand archer (longbowman)
  await cdp.eval(`(() => {
    window.__put('kingdom', 'heavy_knight', 1, 112, 112);
    window.__put('kingdom', 'longbowman', 1, 115, 112);
    return true;
  })()`);
  await ff(0.5);
  await camOn(113.5, 112, 11, 0.35, Math.PI * 0.15);
  await shot('4-marches-idle');
  await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    const ids = [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1 && (e.defId === 'heavy_knight' || e.defId === 'longbowman')).map(e => e.id);
    window.__COE.execute(g, { type: 'move', unitIds: ids, x: 118, z: 118 }, 1);
    return ids.length;
  })()`);
  await ff(1.5);
  await camOn(115.5, 115, 12, 0.35, Math.PI * 0.15);
  await shot('5-marches-galop-tir');

  // 5) Empire : garde impériale
  await cdp.eval(`(() => { window.__put('empire', 'iron_guard', 2, 128, 118); return true; })()`);
  await ff(0.5);
  await camOn(128, 118, 8, 0.35, Math.PI * 0.85);
  await shot('6-garde-imperiale');

  // 6) Perles : satrape + éléphant de guerre
  await cdp.eval(`(() => {
    window.__put('desert', 'satrap', 1, 108, 128);
    window.__put('desert', 'war_elephant', 1, 112, 128);
    return true;
  })()`);
  await ff(0.5);
  await camOn(110, 128, 14, 0.4, Math.PI * 0.15);
  await shot('7-perles-idle');

  // 7) Pierrier léger (Jarls)
  await cdp.eval(`(() => { window.__put('vikings', 'pierrier', 1, 104, 120); return true; })()`);
  await ff(0.5);
  await camOn(104, 120, 9, 0.4, Math.PI * 0.3);
  await shot('8-pierrier');

  // 8) Zoom gameplay : mêlée de masse au gué (unités Codex + rigs historiques)
  await cdp.eval(`(() => {
    for (let i = 0; i < 6; i++) {
      window.__put('vikings', 'huskarl', 1, 114 + i * 1.6, 130);
      window.__put('empire', 'iron_guard', 2, 114 + i * 1.6, 136);
    }
    return true;
  })()`);
  await ff(3);
  await camOn(119, 133, 30, 0.75, Math.PI * 0.25);
  await shot('9-zoom-gameplay-melee');

  // 9) LOD : même groupe vu de loin (> 29 m → petites pièces masquées)
  await camOn(119, 133, 55, 0.9, Math.PI * 0.25);
  await ff(0.3);
  await shot('10-lod-lointain');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 8)) console.log('  ', JSON.stringify(e).slice(0, 250));
} finally {
  await cdp.close();
}
