// Scénario de jeu CDP : vérifie la boucle complète joueur (input souris réelle,
// récolte, construction, production, combat IA) + captures zoomées.
// Usage : node tools/cdp-scripts/play.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });
const cdp = await connect();
const log = (...a) => console.log(...a);

try {
  await cdp.navigate(BASE);
  await cdp.sleep(3500);

  // --- lancer une partie : vikings vs royaume ---
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'kingdom';
    document.getElementById('seed-input').value = 'play-test-1';
    document.getElementById('size-select').value = '96';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(4000);
  await cdp.shot('shots/10-wide.png');

  // --- zoom proche sur la base ---
  await cdp.eval(`(() => { const c = window.__COE.state.camera; c.desiredDistance = 16; c.desiredPitch = 0.75; return true; })()`);
  await cdp.sleep(2500);
  await cdp.shot('shots/11-close-base.png');

  // --- sélection souris réelle : clic sur une unité du joueur ---
  const unitScreen = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const u = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && e.defId === 'thrall');
    if (!u) return null;
    const alt = s.terrain.altitudeAt(u.x, u.z);
    const p = s.entities.projectToScreen(u.x, alt + 0.8, u.z);
    return { id: u.id, x: Math.round(p.x), y: Math.round(p.y), visible: p.visible };
  })()`);
  log('unité thrall à l\'écran:', JSON.stringify(unitScreen));
  if (unitScreen && unitScreen.visible) {
    await cdp.click(unitScreen.x, unitScreen.y);
    await cdp.sleep(600);
    const sel = await cdp.eval(`(() => {
      const s = window.__COE.state;
      return { selection: [...s.input.selection], hudName: document.querySelector('#sel-content .sel-name')?.textContent || null };
    })()`);
    log('après clic souris, sélection:', JSON.stringify(sel));
    await cdp.shot('shots/12-selected.png');
  }

  // --- ordres via l'API (équivalent clic droit) : tous les ouvriers récoltent le bois ---
  const gatherRes = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const workers = [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1 && e.defId === 'thrall');
    const trees = g.resources.filter(n => n.resType === 'wood' && n.amount > 0)
      .sort((a, b) => Math.hypot(a.x - workers[0].x, a.z - workers[0].z) - Math.hypot(b.x - workers[0].x, b.z - workers[0].z));
    const results = [];
    workers.forEach((w, i) => {
      const t = trees[i % Math.min(5, trees.length)];
      const r = window.__COE.execute(g, { type: 'gather', unitIds: [w.id], nodeId: t.id }, 1);
      results.push(r.ok);
    });
    return { workers: workers.length, ok: results.filter(Boolean).length, wood0: g.players[1].resources.wood };
  })()`);
  log('ordres gather:', JSON.stringify(gatherRes));

  // --- fast-forward 40 s de sim ---
  const ff1 = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const t0 = performance.now();
    for (let i = 0; i < 400; i++) { s.entities.snapshotPositions(); window.__COE.tick(g, 0.1); }
    return { ms: Math.round(performance.now() - t0), time: g.time.toFixed(1), wood: g.players[1].resources.wood.toFixed(1), food: g.players[1].resources.food.toFixed(1) };
  })()`);
  log('après 40s sim (récolte):', JSON.stringify(ff1));
  await cdp.sleep(1500);
  await cdp.shot('shots/13-gathering.png');

  // --- construction d'une longhouse par un ouvrier ---
  const buildRes = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    s.game.players[1].resources.wood = 500; s.game.players[1].resources.food = 500;
    const worker = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && e.defId === 'thrall');
    const anchor = [...g.entities.values()].find(e => e.type === 'building' && e.owner === 1 && e.defId === 'great_nef');
    const offsets = [[12,12],[14,-12],[-14,12],[16,0],[0,16],[-16,-14]];
    for (const [dx, dz] of offsets) {
      const r = window.__COE.execute(g, { type: 'build', unitIds: [worker.id], defId: 'longhouse', x: anchor.x + dx, z: anchor.z + dz }, 1);
      if (r.ok) {
        for (let i = 0; i < 400; i++) { s.entities.snapshotPositions(); window.__COE.tick(g, 0.1); }
        const b = g.entities.get(r.buildingId);
        return { ok: true, built: b ? b.built : null, hp: b ? Math.round(b.hp) : null, time: g.time.toFixed(1) };
      }
    }
    return { ok: false };
  })()`);
  log('construction longhouse:', JSON.stringify(buildRes));

  // --- production d'unités à l'ancre ---
  const trainRes = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const anchor = [...g.entities.values()].find(e => e.type === 'building' && e.owner === 1 && e.defId === 'great_nef');
    const before = [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1).length;
    const r = window.__COE.execute(g, { type: 'train', buildingId: anchor.id, defId: 'thrall', count: 3 }, 1);
    for (let i = 0; i < 500; i++) { s.entities.snapshotPositions(); window.__COE.tick(g, 0.1); }
    const after = [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1).length;
    return { trainOk: r.ok, err: r.error || null, before, after, pop: [g.players[1].popUsed, g.players[1].popCap] };
  })()`);
  log('production:', JSON.stringify(trainRes));

  // --- fast-forward 90 s : l'IA doit attaquer, du combat doit avoir lieu ---
  const ff2 = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const t0 = performance.now();
    let combatEvents = 0, deaths = 0;
    for (let i = 0; i < 900; i++) {
      s.entities.snapshotPositions();
      window.__COE.tick(g, 0.1);
      for (const ev of g.events) {
        if (ev.type === 'hit' || ev.type === 'swing' || ev.type === 'shot') combatEvents++;
        if (ev.type === 'death') deaths++;
      }
      g.events.length = 0;
      if (g.over) break;
    }
    const count = (owner, type) => [...g.entities.values()].filter(e => e.owner === owner && e.type === type && !e.dead).length;
    return {
      ms: Math.round(performance.now() - t0), time: g.time.toFixed(1), over: g.over,
      combatEvents, deaths,
      p1units: count(1, 'unit'), p2units: count(2, 'unit'),
      p1buildings: count(1, 'building'), p2buildings: count(2, 'building'),
      p2res: g.players[2].resources,
      aiBuildings: [...g.entities.values()].filter(e => e.type === 'building' && e.owner === 2).map(e => e.defId),
    };
  })()`);
  log('après 90s sim (IA + combat):', JSON.stringify(ff2, null, 1));
  await cdp.sleep(2000);
  await cdp.shot('shots/14-after-90s.png');

  // --- vue rapprochée d'un éventuel combat : centrer sur l'ancre ennemie si explorée ---
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const enemyAnchor = [...g.entities.values()].find(e => e.type === 'building' && e.owner === 2 && e.defId === 'castle');
    if (enemyAnchor) { s.camera.centerOn(enemyAnchor.x, enemyAnchor.z); s.camera.desiredDistance = 30; }
    return !!enemyAnchor;
  })()`);
  await cdp.sleep(2500);
  await cdp.shot('shots/15-enemy-base.png');

  // --- console ---
  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  log('== console ==');
  log('total:', cdp.console.length, 'erreurs:', errors.length);
  for (const m of errors.slice(0, 15)) log('  ', m.type, JSON.stringify(m.args).slice(0, 400));
} finally {
  cdp.close();
}
