// Smoke test CDP : menu -> lancer une partie -> captures -> état -> erreurs console.
// Usage : node tools/cdp-scripts/smoke.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });

const cdp = await connect();
try {
  console.log('== navigation ==');
  await cdp.navigate(BASE);
  await cdp.sleep(4000);

  const boot = await cdp.eval(`({
    hasCOE: typeof window.__COE !== 'undefined',
    factions: window.__COE ? Object.keys(window.__COE.state.factions || {}) : [],
    loadingHidden: document.getElementById('loading').classList.contains('hidden'),
    menuVisible: !document.getElementById('menu').classList.contains('hidden'),
    cards: document.querySelectorAll('.faction-card').length,
  })`);
  console.log('boot:', JSON.stringify(boot));
  await cdp.shot('shots/01-menu.png');

  console.log('== lancer une partie (vikings vs empire) ==');
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('seed-input').value = 'cdp-smoke-1';
    document.getElementById('size-select').value = '96';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(6000);

  const gameState = await cdp.eval(`(() => {
    const s = window.__COE.state;
    if (!s.game) return { error: 'pas de game' };
    const g = s.game;
    let units = 0, buildings = 0, projectiles = 0;
    for (const e of g.entities.values()) {
      if (e.type === 'unit') units++;
      else if (e.type === 'building') buildings++;
      else if (e.type === 'projectile') projectiles++;
    }
    return {
      time: g.time.toFixed(1),
      over: g.over,
      units, buildings, projectiles,
      resources: g.resources.length,
      playerRes: g.players[1].resources,
      pop: [g.players[1].popUsed, g.players[1].popCap],
      running: s.running,
      rendererInfo: s.sceneKit ? s.sceneKit.renderer.info.render : null,
      cameraPos: s.camera ? [s.camera.camera.position.x.toFixed(1), s.camera.camera.position.y.toFixed(1), s.camera.camera.position.z.toFixed(1)] : null,
    };
  })()`);
  console.log('gameState:', JSON.stringify(gameState, null, 1));
  await cdp.shot('shots/02-game-start.png');

  // laisser tourner 20 s de jeu réel pour voir l'IA et l'économie vivre
  await cdp.sleep(20000);
  const later = await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    let units = 0, buildings = 0;
    const byOwner = { 1: 0, 2: 0 };
    for (const e of g.entities.values()) {
      if (e.type === 'unit') { units++; byOwner[e.owner]++; }
      else if (e.type === 'building') buildings++;
    }
    return {
      time: g.time.toFixed(1), units, buildings, byOwner,
      p1: g.players[1].resources, p2: g.players[2].resources,
      p2buildings: [...g.entities.values()].filter(e => e.type === 'building' && e.owner === 2).map(e => e.defId),
      over: g.over,
      fps: window.__COE.state.sceneKit.renderer.info.render.frame,
    };
  })()`);
  console.log('after 20s:', JSON.stringify(later, null, 1));
  await cdp.shot('shots/03-game-20s.png');

  console.log('== console ==');
  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('messages console totaux:', cdp.console.length, '— erreurs:', errors.length);
  for (const m of errors.slice(0, 20)) console.log('  ', m.type, JSON.stringify(m.args).slice(0, 300));
  for (const m of cdp.console.filter(m => m.type === 'warning').slice(0, 10)) console.log('  warn:', JSON.stringify(m.args).slice(0, 200));
} finally {
  cdp.close();
}
