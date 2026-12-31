// Galerie phase 4 lot 2 : les 45 nouvelles unités (4 factions) + références
// de scale (heavy_knight, iron_guard, longbowman, conscript) pour vérifier la
// cohérence d'échelle. Tous owner 1 (pas d'engagement automatique), fogTimer=30,
// blocs à l'ouest (x<=108) et à l'est (x>=130) de la rivière (x 115-127).
// Usage : node tools/cdp-scripts/lot2.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'lot2';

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

  // Placement : 4 blocs de faction + références. Grille par bloc.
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
    const out = {};
    window.__lot2 = {};
    for (const [fac, b] of Object.entries(blocks)) {
      out[fac] = {};
      b.units.forEach((id, i) => {
        const def = D.defOf(g, fac, id);
        if (!def) { out[fac][id] = 'DEF MANQUANTE'; return; }
        const x = b.origin[0] + (i % b.cols) * b.gap;
        const z = b.origin[1] + Math.floor(i / b.cols) * b.gap;
        const u = D.makeUnit(g, 1, fac, def, x, z);
        u.facing = Math.PI * 0.25; // face caméra 3/4
        out[fac][id] = { id: u.id, x, z };
        window.__lot2[u.id] = fac + '/' + id;
      });
    }
    return JSON.stringify(out);
  })()`);
  console.log('placed:', placed.slice(0, 400));

  // Vérification rig câblé pour chaque unité placée (après un tick de render)
  await cdp.sleep(1500);
  const rigCheck = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const res = { total: 0, rig: 0, missing: [] };
    for (const [id, label] of Object.entries(window.__lot2)) {
      const rec = s.entities.meshes.get(Number(id));
      res.total++;
      if (rec && rec.group.userData.rig && rec.group.userData.rig.animate) res.rig++;
      else res.missing.push(label);
    }
    return JSON.stringify(res);
  })()`);
  console.log('rigCheck:', rigCheck);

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

  // Vue d'ensemble par faction (bloc entier) + rapproché sur la 1re rangée
  const blocks = {
    kingdom: { cx: 98, cz: 102, rowz: 98, rowx: 98 },
    empire: { cx: 140, cz: 102, rowz: 98, rowx: 140 },
    vikings: { cx: 100, cz: 134, rowz: 130, rowx: 100 },
    desert: { cx: 139, cz: 134.5, rowz: 130, rowx: 139 },
  };
  let n = 0;
  for (const [fac, b] of Object.entries(blocks)) {
    n++;
    await camOn(b.cx, b.cz, 26, 0.55, Math.PI * 0.25);
    await shot(n + '-' + fac + '-vue');
    await camOn(b.rowx, b.rowz, 13, 0.5, Math.PI * 0.25);
    await shot(n + '-' + fac + '-rangee');
  }
  // Comparaison des cavaleries héroïques (scale) : marshal, jarl, satrap + heavy_knight
  await camOn(98, 98, 16, 0.5, Math.PI * 0.1);
  await shot('5-cavaleries-kingdom');
  await camOn(139, 130, 16, 0.5, Math.PI * 0.1);
  await shot('6-cavaleries-desert');

  // Erreurs console collectées pendant tout le run
  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 10)) console.log('  ', JSON.stringify(e).slice(0, 300));
} finally {
  await cdp.close();
}
