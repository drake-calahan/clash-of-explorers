// Validation visuelle : fortification DESTRUCTIBLE (phase 4 lot 1, mandat phase 2).
// Place une ligne de 3 murs de pierre (kingdom/stone_wall) déjà construits,
// puis descend hp par paliers pour capturer chaque état de ruine progressive :
// intact → corniche tombée (75%) → merlon central + débris + affaissement (50%)
// → merlons latéraux + fumée/braises (25%) → destruction (rubble).
// hp est setté directement (test render pur, la sim n'est pas modifiée).
// Usage : node tools/cdp-scripts/dbg-wall.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'dbgwall';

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
    const s = window.__COE.state, g = s.game, D = window.__COE.debug, E = window.__COE.execute;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 30;
    s.terrain.updateFog(g);
    g.players[2].isAI = false;
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    Object.assign(g.players[1].resources, { food: 2000, wood: 3000, iron: 500, gold: 500 });
    // un ouvrier pour la commande build
    const w = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && D.unitDef(g, e).tags.includes('worker'));
    if (!w) return 'pas d ouvrier';
    // 3 murs côte à côte à l'ouest du gué, sur l'herbe (x 100-104, z 118)
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const r = E(g, { type: 'build', defId: 'stone_wall', x: 100 + i * 2, z: 118, unitIds: [w.id] }, 1);
      if (!r || !r.ok) return 'build failed: ' + JSON.stringify(r);
      ids.push(r.buildingId);
    }
    // marque-les construits (test render) et dégage les ouvriers
    for (const id of ids) {
      const b = g.entities.get(id);
      if (b) { b.built = 1; b.hp = b.maxHp; }
    }
    w.order = null; w.path = null;
    window.__wallIds = ids;
    s.camera.minDistance = 5;
    s.camera.desiredTarget.set(102, 0, 118); s.camera.target.set(102, 0, 118);
    s.camera.desiredDistance = 13; s.camera.distance = 13;
    s.camera.desiredPitch = 0.42; s.camera.pitch = 0.42;
    s.camera.desiredYaw = Math.PI * 0.25; s.camera.yaw = Math.PI * 0.25;
    return 'ok walls=' + ids.join(',');
  })()`);
  console.log('placement:', placed);
  await cdp.sleep(1500);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(2)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 60000 });
    console.log('shot', label, 't=' + t);
  };
  const setHp = async (pct) => cdp.eval(`(() => {
    const g = window.__COE.state.game;
    for (const id of window.__wallIds) {
      const b = g.entities.get(id);
      if (b) b.hp = Math.max(1, b.maxHp * ${pct});
    }
    return true;
  })()`);

  await shot('0-intact');
  await setHp(0.7); await cdp.sleep(600); await shot('1-tier1-corniche');
  await setHp(0.45); await cdp.sleep(600); await shot('2-tier2-merlon');
  await setHp(0.2); await cdp.sleep(900); await shot('3-tier3-fumee');
  // destruction réelle du mur central via applyDamage (corpse rubble)
  await cdp.eval(`(() => {
    const g = window.__COE.state.game, D = window.__COE.debug;
    const b = g.entities.get(window.__wallIds[1]);
    if (b) D.applyDamage(g, b, 99999, null, { dmgType: 'blunt' });
    return true;
  })()`);
  await cdp.sleep(800);
  await shot('4-detruit');

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('dbg-wall OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 5)) console.log('  ', JSON.stringify(e.args).slice(0, 200));
} finally {
  cdp.close();
}
