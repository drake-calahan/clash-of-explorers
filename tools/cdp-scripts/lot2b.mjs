// Lot 2b — vérification ciblée : hover des volantes (djinn/valkyrie) mesuré
// (group.position.y - altAt doit valoir ~1,6 ± 0,18, PAS ~2,8 = double hover),
// + cadrages propres de marshal / satrap / camel_rider / war_elephant.
// Usage : node tools/cdp-scripts/lot2b.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'lot2b';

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
    // volantes + cavaleries héros, toutes owner 1, zone dégagée ouest du gué
    const defs = [
      ['desert', 'djinn', 96, 112],
      ['vikings', 'valkyrie', 104, 112],
      ['kingdom', 'marshal', 96, 122],
      ['desert', 'satrap', 104, 122],
      ['desert', 'camel_rider', 112, 112],
      ['desert', 'war_elephant', 88, 122],
      ['vikings', 'pierrier', 112, 122],
    ];
    const out = {};
    window.__lot2b = {};
    for (const [fac, id, x, z] of defs) {
      const def = D.defOf(g, fac, id);
      if (!def) { out[id] = 'DEF MANQUANTE'; continue; }
      const u = D.makeUnit(g, 1, fac, def, x, z);
      u.facing = Math.PI * 0.25;
      out[id] = { id: u.id, x, z };
      window.__lot2b[id] = u.id;
    }
    return JSON.stringify(out);
  })()`);
  console.log('placed:', placed);
  await cdp.sleep(1500);

  // Mesure du hover : Y du groupe moins altitude du terrain, échantillonné 5×
  const hover = await cdp.eval(`(async () => {
    const s = window.__COE.state, D = window.__COE.debug;
    const res = {};
    for (let k = 0; k < 5; k++) {
      for (const id of ['djinn', 'valkyrie']) {
        const uid = window.__lot2b[id];
        const rec = s.entities.meshes.get(uid);
        const e = s.game.entities.get(uid);
        if (!rec || !e) continue;
        const alt = D.altAt(e.x, e.z);
        const h = rec.group.position.y - alt;
        (res[id] = res[id] || []).push(+h.toFixed(3));
      }
      await new Promise(r => setTimeout(r, 220));
    }
    return JSON.stringify(res);
  })()`);
  console.log('HOVER (attendu ~1.42..1.78, double hover = ~2.8+) :', hover);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(2)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 90000 });
    console.log('shot', label, 't=' + t);
  };
  const camOn = async (x, z, dist, pitch, yaw) => {
    await cdp.eval(`(() => {
      const s = window.__COE.state;
      s.camera.minDistance = 5;
      s.camera.desiredTarget.set(${x}, 0, ${z}); s.camera.target.set(${x}, 0, ${z});
      s.camera.desiredDistance = ${dist}; s.camera.distance = ${dist};
      s.camera.desiredPitch = ${pitch}; s.camera.pitch = ${pitch};
      s.camera.desiredYaw = ${yaw}; s.camera.yaw = ${yaw};
      return true;
    })()`);
    await cdp.sleep(900);
  };

  await camOn(100, 112, 14, 0.5, Math.PI * 0.25);
  await shot('1-volantes');
  await camOn(96, 112, 9, 0.5, Math.PI * 0.15);
  await shot('2-djinn-close');
  await camOn(104, 112, 9, 0.5, Math.PI * 0.35);
  await shot('3-valkyrie-close');
  await camOn(100, 122, 15, 0.5, Math.PI * 0.25);
  await shot('4-heros-cavalerie');
  await camOn(112, 117, 14, 0.5, Math.PI * 0.25);
  await shot('5-camelion-pierrier');
  await camOn(88, 122, 16, 0.5, Math.PI * 0.2);
  await shot('6-elephant');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 10)) console.log('  ', JSON.stringify(e).slice(0, 300));
} finally {
  await cdp.close();
}
