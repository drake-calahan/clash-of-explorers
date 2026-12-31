// Scénario phase 5 bis — preuve visuelle des 4 formations (ligne, colonne,
// coins, dispersion) sur 6 unités fraîches sans mêlée ni ordres parasites.
// Jeu en PAUSE + ticks manuels via __COE.tick (déterministe).
// Usage : node tools/cdp-scripts/p5b.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'p5b';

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

  // Setup : pause + IA off + fog off + messages cachés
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
    // 6 levy fraîches autour de (100,100), zone dégagée, aucun ennemi à <20 m
    window.__grp = [];
    for (const [x, z] of [[97, 97], [100, 97], [103, 97], [97, 103], [100, 103], [103, 103]]) {
      window.__grp.push(window.__put('kingdom', 'levy', 1, x, z));
    }
    return 'ok t=' + g.time.toFixed(1) + ' grp=' + window.__grp.length;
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
      s.camera.desiredTarget.set(${x}, alt, ${z}); s.camera.target.set(${x}, alt, ${z});
      s.camera.desiredDistance = ${dist}; s.camera.distance = ${dist};
      s.camera.desiredPitch = ${pitch}; s.camera.pitch = ${pitch};
      s.camera.desiredYaw = ${yaw}; s.camera.yaw = ${yaw};
      return true;
    })()`);
    await cdp.sleep(700);
  };
  const ff = async (sec) => cdp.eval(`window.__ff(${sec})`);
  const form = async (formationId) => {
    const r = await cdp.eval(`(() => {
      const g = window.__COE.state.game;
      return JSON.stringify(window.__COE.execute(g, { type: 'formation', unitIds: window.__grp, formationId: '${formationId}', x: 100, z: 100, facing: 0 }, 1));
    })()`);
    console.log('formation', formationId, '->', r);
  };
  // Positions réelles des 6 unités (preuve chiffrée de la forme)
  const positions = async () => {
    const p = JSON.parse(await cdp.eval(`(() => {
      const g = window.__COE.state.game;
      return JSON.stringify(window.__grp.map(id => { const e = g.entities.get(id); return e ? [+e.x.toFixed(2), +e.z.toFixed(2)] : null; }));
    })()`));
    console.log('positions:', JSON.stringify(p));
    return p;
  };

  // Vue assez plongeante pour lire la forme de la formation
  await camOn(100, 100, 24, 0.9, Math.PI * 0.25);

  await form('line');
  await ff(5);
  await positions();
  await shot('1-formation-ligne');

  await form('column');
  await ff(5);
  await positions();
  await shot('2-formation-colonne');

  await form('wedge');
  await ff(5);
  await positions();
  await shot('3-formation-coins');

  await form('dispersion');
  await ff(5);
  await positions();
  await shot('4-formation-dispersion');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 8)) console.log('  ', JSON.stringify(e).slice(0, 250));
} finally {
  await cdp.close();
}
