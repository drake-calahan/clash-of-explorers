// Diagnostic 404 + re-vérification visuelle après correctifs (arbres, IA, eau).
// Usage : node tools/cdp-scripts/diag.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });
const cdp = await connect();
const log = (...a) => console.log(...a);

try {
  await cdp.navigate(BASE);
  await cdp.sleep(3500);

  // ressources chargées et leurs statuts
  const resources = await cdp.eval(`(async () => {
    const entries = performance.getEntriesByType('resource').map(r => r.name);
    const results = [];
    for (const url of entries) {
      try {
        const r = await fetch(url, { method: 'HEAD' });
        if (!r.ok) results.push({ url, status: r.status });
      } catch (e) { results.push({ url, error: String(e) }); }
    }
    return { count: entries.length, bad: results };
  })()`);
  log('ressources HTTP:', JSON.stringify(resources, null, 1));

  // lancer une partie
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'kingdom';
    document.getElementById('seed-input').value = 'play-test-1';
    document.getElementById('size-select').value = '96';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(4000);
  await cdp.shot('shots/20-wide-fixed.png');

  await cdp.eval(`(() => { const c = window.__COE.state.camera; c.desiredDistance = 20; c.desiredPitch = 0.8; return true; })()`);
  await cdp.sleep(2500);
  await cdp.shot('shots/21-close-fixed.png');

  // fast-forward jusqu'à 300 s pour voir l'IA travailler (économie + armée + attaque)
  const ff = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    let combat = 0, deaths = 0, waves = 0, routs = 0;
    for (let i = 0; i < 3000; i++) {
      s.entities.snapshotPositions();
      window.__COE.tick(g, 0.1);
      for (const ev of g.events) {
        if (ev.type === 'hit' || ev.type === 'swing' || ev.type === 'shot') combat++;
        if (ev.type === 'death') deaths++;
        if (ev.type === 'ai_wave') waves++;
        if (ev.type === 'rout') routs++;
      }
      g.events.length = 0;
      if (g.over) break;
    }
    const count = (o, t) => [...g.entities.values()].filter(e => e.owner === o && e.type === t && !e.dead).length;
    return {
      time: g.time.toFixed(1), over: g.over, combat, deaths, waves, routs,
      p1: { units: count(1, 'unit'), buildings: count(1, 'building'), res: g.players[1].resources },
      p2: { units: count(2, 'unit'), buildings: count(2, 'building'), res: g.players[2].resources },
      aiBuildings: [...g.entities.values()].filter(e => e.type === 'building' && e.owner === 2).map(e => e.defId + (e.built < 1 ? '(chantier)' : '')),
    };
  })()`);
  log('après hasta 300s sim:', JSON.stringify(ff, null, 1));
  await cdp.sleep(2000);
  await cdp.shot('shots/22-after-300s.png');

  // centrer sur l'ancre du joueur (l'IA a pu l'attaquer)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const anchor = [...g.entities.values()].find(e => e.type === 'building' && e.owner === 1 && e.defId === 'great_nef');
    if (anchor) { s.camera.centerOn(anchor.x, anchor.z); s.camera.desiredDistance = 30; }
    return !!anchor;
  })()`);
  await cdp.sleep(2500);
  await cdp.shot('shots/23-player-base.png');

  // centrer sur un combat éventuel : position d'une unité ennemie visible
  const combatPos = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const enemy = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 2 && !e.dead);
    if (enemy) { s.camera.centerOn(enemy.x, enemy.z); s.camera.desiredDistance = 25; return { x: enemy.x, z: enemy.z, defId: enemy.defId }; }
    return null;
  })()`);
  log('position ennemie:', JSON.stringify(combatPos));
  await cdp.sleep(2500);
  await cdp.shot('shots/23-combat-view.png');

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  log('== console ==');
  log('total:', cdp.console.length, 'erreurs:', errors.length);
  for (const m of errors.slice(0, 15)) log('  ', m.type, JSON.stringify(m.args).slice(0, 400));
} finally {
  cdp.close();
}
