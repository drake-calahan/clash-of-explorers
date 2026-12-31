// Lot 2d — passe « distance de jeu » : les 4 blocs de faction à 42 m (zoom
// tactique) pour compléter la preuve visuelle à 3 distances (42/26/13 m) et
// juger la lisibilité des silhouettes à distance réelle de jeu.
// Usage : node tools/cdp-scripts/lot2d.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'lot2d';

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
    const blocks = {
      kingdom: { origin: [92, 98], cols: 4, gap: 4.0, units: ['serf','levy','man_at_arms','crossbowman','light_cavalry','chaplain','military_engineer','mercenary','marshal','heavy_knight','longbowman'] },
      empire:  { origin: [134, 98], cols: 4, gap: 4.0, units: ['peasant','levy_archer','horse_scout','engineer','mandarin','chu_ko_nu','samurai','ninja','warrior_monk','iron_guard','conscript'] },
      vikings: { origin: [92, 130], cols: 5, gap: 4.0, units: ['thrall','bondir','axe_thrower','archer','seaxman','ranger','war_hounds','hirdman','pierrier','volva','huskarl','berserkr','valkyrie','jarl'] },
      desert:  { origin: [130, 130], cols: 5, gap: 4.5, units: ['nomad','desert_spear','foot_archer','slinger','horse_archer','camel_rider','pack_camel','sand_assassin','fire_priest','satrap','immortal','djinn','war_elephant'] },
    };
    let count = 0;
    for (const [fac, b] of Object.entries(blocks)) {
      b.units.forEach((id, i) => {
        const def = D.defOf(g, fac, id);
        if (!def) return;
        const x = b.origin[0] + (i % b.cols) * b.gap;
        const z = b.origin[1] + Math.floor(i / b.cols) * b.gap;
        const u = D.makeUnit(g, 1, fac, def, x, z);
        u.facing = Math.PI * 0.25;
        count++;
      });
    }
    return 'unites placees: ' + count;
  })()`);
  console.log(placed);
  await cdp.sleep(1500);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(2)');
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
    await cdp.sleep(900);
  };

  // 42 m = zoom tactique par défaut (distance=42) — lisibilité à distance de jeu
  const blocks = { kingdom: [98, 102], empire: [140, 102], vikings: [100, 134], desert: [139, 134.5] };
  let n = 0;
  for (const [fac, c] of Object.entries(blocks)) {
    n++;
    await camOn(c[0], c[1], 42, 0.62, Math.PI * 0.25);
    await shot(n + '-' + fac + '-42m');
  }

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 10)) console.log('  ', JSON.stringify(e).slice(0, 300));
} finally {
  await cdp.close();
}
