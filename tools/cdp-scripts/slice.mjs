// Scène slice complète : Royaume (6 R21 + 4 R14) rive ouest vs Empire
// (6 E12 + 2 E16) rive est, de part et d'autre du gué central. Charge, contact,
// captures rapprochées et tactiques à plusieurs instants.
// Usage : node tools/cdp-scripts/slice.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'slice';

const cdp = await connect();
const sleep = (ms) => cdp.sleep(ms);
async function centerOn(cx, cz, dist, pitch) {
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredTarget.set(${cx}, 0, ${cz});
    s.camera.target.set(${cx}, 0, ${cz});
    s.camera.desiredDistance = ${dist};
    s.camera.desiredPitch = ${pitch};
    return true;
  })()`);
}

try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await sleep(4000);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="kingdom"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('map-select').value = 'trois_lunes';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await sleep(5000);

  // Placement des deux lignes + brouillard révélé (test visuel)
  const placed = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    g.fog.explored.fill(1); g.fog.visible.fill(1);
    s.terrain.updateFog(g);
    const kKnight = D.defOf(g, 'kingdom', 'heavy_knight');
    const kBow = D.defOf(g, 'kingdom', 'longbowman');
    const eCon = D.defOf(g, 'empire', 'conscript');
    const eFire = D.defOf(g, 'empire', 'fire_lancer');
    if (!kKnight || !kBow || !eCon || !eFire) return 'def manquante: ' + [!!kKnight, !!kBow, !!eCon, !!eFire].join(',');
    window.__k = { knights: [], bows: [], cons: [], fires: [] };
    for (let i = 0; i < 6; i++) window.__k.knights.push(D.makeUnit(g, 1, 'kingdom', kKnight, 92 + (i % 3) * 2.4, 110 + Math.floor(i / 3) * 2.6).id);
    for (let i = 0; i < 4; i++) window.__k.bows.push(D.makeUnit(g, 1, 'kingdom', kBow, 86 + (i % 2) * 2.0, 116 + Math.floor(i / 2) * 2.2).id);
    for (let i = 0; i < 6; i++) window.__k.cons.push(D.makeUnit(g, 2, 'empire', eCon, 142 + (i % 3) * 2.2, 112 + Math.floor(i / 3) * 2.6).id);
    for (let i = 0; i < 2; i++) window.__k.fires.push(D.makeUnit(g, 2, 'empire', eFire, 138, 108 + i * 26).id);
    return 'ok ' + window.__k.knights.length + '/' + window.__k.bows.length + '/' + window.__k.cons.length + '/' + window.__k.fires.length;
  })()`);
  console.log('placement:', JSON.stringify(placed));
  await sleep(1500);

  // Vue d'ensemble des deux lignes
  await centerOn(117, 118, 75, 0.95);
  await sleep(2500);
  await cdp.shot(`shots/${PREFIX}-lines.png`);

  // Ordres : charge des chevaliers à travers le gué, archers en appui, empire à la rencontre
  await cdp.eval(`(() => {
    const g = window.__COE.state.game, E = window.__COE.execute, K = window.__k;
    const r1 = E(g, { type: 'attackMove', unitIds: K.knights, x: 148, z: 121 }, 1);
    const r2 = E(g, { type: 'move', unitIds: K.bows, x: 104, z: 121 }, 1);
    const r3 = E(g, { type: 'attackMove', unitIds: K.cons, x: 128, z: 121 }, 2);
    const r4 = E(g, { type: 'attackMove', unitIds: K.fires, x: 132, z: 121 }, 2);
    return [r1, r2, r3, r4].map(r => r && r.ok !== undefined ? r.ok : JSON.stringify(r)).join(',');
  })()`).then(r => console.log('ordres:', r));

  // Contact : captures rapprochées successives sur le gué
  await sleep(2600);
  await centerOn(124, 121, 20, 0.45);
  await sleep(600);
  await cdp.shot(`shots/${PREFIX}-contact1.png`);
  await sleep(900);
  await cdp.shot(`shots/${PREFIX}-contact2.png`);
  await sleep(900);
  await cdp.shot(`shots/${PREFIX}-contact3.png`);

  // Vue tactique de la mêlée
  await centerOn(126, 121, 48, 0.95);
  await sleep(1000);
  await cdp.shot(`shots/${PREFIX}-melee-tac.png`);
  await sleep(1500);
  await cdp.shot(`shots/${PREFIX}-melee-tac2.png`);

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('captures slice OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 6)) console.log('  ', JSON.stringify(e.args).slice(0, 300));
} finally {
  cdp.close();
}
