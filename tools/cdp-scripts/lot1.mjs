// Galerie du lot 1 phase 4 : les nouveaux assets de la vertical slice en scène.
// Place et capture : E17 Garde Impériale (idle + attaque), R23 Mangonneau et
// E23 Trébuchet (idle + tir), et les ancres R25 Château-Ancre / E25 Citadelle
// Céleste si leurs builders sont câblés (sinon logue « pas câblé »).
// Usage : node tools/cdp-scripts/lot1.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'lot1';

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
    const out = {};
    // unités du lot 1 — même owner pour éviter l'engagement automatique
    const defs = [['empire', 'iron_guard'], ['kingdom', 'mangonel'], ['empire', 'trebuchet']];
    let x = 98;
    for (const [fac, id] of defs) {
      const def = D.defOf(g, fac, id);
      if (!def) { out[id] = 'DEF MANQUANTE'; continue; }
      const u = D.makeUnit(g, 1, fac, def, x, 116);
      out[id] = u.id;
      x += 4;
    }
    window.__lot1 = out;
    s.camera.minDistance = 5;
    s.camera.desiredTarget.set(102, 0, 116); s.camera.target.set(102, 0, 116);
    s.camera.desiredDistance = 16; s.camera.distance = 16;
    s.camera.desiredPitch = 0.42; s.camera.pitch = 0.42;
    s.camera.desiredYaw = Math.PI * 0.25; s.camera.yaw = Math.PI * 0.25;
    return JSON.stringify(out);
  })()`);
  console.log('placement:', placed);
  await cdp.sleep(1500);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(2)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 60000 });
    console.log('shot', label, 't=' + t);
  };

  await shot('0-idle');

  // Garde Impériale : posture plantée de près
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredTarget.set(98, 0, 116); s.camera.target.set(98, 0, 116);
    s.camera.desiredDistance = 8; s.camera.distance = 8;
    s.camera.desiredPitch = 0.35; s.camera.pitch = 0.35;
    return true;
  })()`);
  await cdp.sleep(700);
  await shot('1-guard-close');

  // Machines de siège de près
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredTarget.set(104, 0, 116); s.camera.target.set(104, 0, 116);
    s.camera.desiredDistance = 10; s.camera.distance = 10;
    s.camera.desiredPitch = 0.4; s.camera.pitch = 0.4;
    return true;
  })()`);
  await cdp.sleep(700);
  await shot('2-siege-close');

  // Tir des machines : ordre attackMove vers une cible factice lointaine
  // (les machines ont range 24-25 ; on déclenche onSwing via une attaque)
  const fired = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug, E = window.__COE.execute;
    const out = window.__lot1;
    // cible factice ennemie à 20 m pour déclencher le tir des machines
    const eDef = D.defOf(g, 'empire', 'conscript');
    const target = D.makeUnit(g, 2, 'empire', eDef, 104, 136);
    window.__lot1Target = target.id;
    const ids = [out.mangonel, out.trebuchet].filter(v => typeof v === 'number');
    const r = E(g, { type: 'attackMove', unitIds: ids, x: 104, z: 130 }, 1);
    return JSON.stringify({ r, ids });
  })()`);
  console.log('ordre tir:', fired);
  await cdp.sleep(400);
  await shot('3-tir-a');
  await cdp.sleep(500);
  await shot('4-tir-b');
  await cdp.sleep(800);
  await shot('5-tir-c');

  // Attaque de la garde : ordre attackMove vers la cible
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, E = window.__COE.execute;
    const out = window.__lot1;
    if (typeof out.iron_guard === 'number') {
      E(g, { type: 'attackMove', unitIds: [out.iron_guard], x: 98, z: 130 }, 1);
    }
    const s2 = window.__COE.state;
    s2.camera.desiredTarget.set(98, 0, 122); s2.camera.target.set(98, 0, 122);
    s2.camera.desiredDistance = 9; s2.camera.distance = 9;
    return true;
  })()`);
  await cdp.sleep(600);
  await shot('6-guard-charge');
  await cdp.sleep(700);
  await shot('7-guard-attack');

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('lot1 OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 6)) console.log('  ', JSON.stringify(e.args).slice(0, 250));
} finally {
  cdp.close();
}
