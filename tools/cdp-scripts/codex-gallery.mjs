// Galerie in-game — généralisation Codex 53/53 : lignes par faction + cas
// particuliers (volantes avec hover, war_hounds, pack_camel). Notre carte,
// notre sim, notre HUD. Usage : node tools/cdp-scripts/codex-gallery.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'cg';

const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="kingdom"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('map-select').value = 'trois_lunes';
    document.getElementById('seed-input').value = 'galerie-codex';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(5000);

  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    s.paused = true;
    g.players[2].isAI = false;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 1e9;
    s.terrain.updateFog(g);
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    window.__ff = (sec) => { const n = Math.round(sec / window.__COE.DT); for (let i = 0; i < n; i++) window.__COE.tick(g, window.__COE.DT); return g.time; };
    window.__put = (fac, id, owner, x, z) => {
      const d = D.defOf(g, fac, id);
      return D.makeUnit(g, owner, fac, d, x, z).id;
    };
    window.__line = (fac, ids, owner, x0, z) => ids.forEach((id, i) => window.__put(fac, id, owner, x0 + i * 3.2, z));
    return 'ok';
  })()`);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(1)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 90000 });
    console.log('shot', label, 't=' + t);
  };
  const camOn = async (x, z, dist, pitch, yaw, dy = 1.2) => {
    await cdp.eval(`(() => {
      const s = window.__COE.state, D = window.__COE.debug;
      const alt = D.altAt(${x}, ${z}) + ${dy};
      s.camera.minDistance = 3;
      s.camera.desiredTarget.set(${x}, alt, ${z}); s.camera.target.set(${x}, alt, ${z});
      s.camera.desiredDistance = ${dist}; s.camera.distance = ${dist};
      s.camera.desiredPitch = ${pitch}; s.camera.pitch = ${pitch};
      s.camera.desiredYaw = ${yaw}; s.camera.yaw = ${yaw};
      return true;
    })()`);
    await cdp.sleep(800);
  };

  // Lignes par faction (toutes les unités, owner 1 sauf empire en owner 2 pour les couleurs)
  await cdp.eval(`(() => {
    window.__line('vikings', ['thrall','bondir','axe_thrower','archer','seaxman','ranger','war_hounds','hirdman','pierrier','volva','huskarl','berserkr','valkyrie','jarl'], 1, 86, 108);
    return true;
  })()`);
  await cdp.eval('window.__ff(0.5)');
  await camOn(107, 108, 34, 0.55, 0.35, 1.5);
  await shot('1-ligne-jarls');

  await cdp.eval(`(() => {
    window.__line('kingdom', ['serf','levy','man_at_arms','longbowman','crossbowman','pikeman','light_cavalry','chaplain','military_engineer','heavy_knight','mercenary','mangonel','marshal'], 1, 86, 117);
    return true;
  })()`);
  await cdp.eval('window.__ff(0.5)');
  await camOn(105, 117, 32, 0.55, 0.35, 1.5);
  await shot('2-ligne-marches');

  await cdp.eval(`(() => {
    window.__line('empire', ['peasant','conscript','levy_archer','horse_scout','engineer','fire_lancer','iron_guard','mandarin','chu_ko_nu','samurai','ninja','trebuchet','warrior_monk'], 2, 86, 126);
    return true;
  })()`);
  await cdp.eval('window.__ff(0.5)');
  await camOn(105, 126, 32, 0.55, 0.35, 1.5);
  await shot('3-ligne-empire');

  await cdp.eval(`(() => {
    window.__line('desert', ['nomad','desert_spear','foot_archer','slinger','horse_archer','camel_rider','pack_camel','sand_assassin','fire_priest','satrap','immortal','djinn','war_elephant'], 1, 86, 135);
    return true;
  })()`);
  await cdp.eval('window.__ff(0.5)');
  await camOn(105, 135, 34, 0.55, 0.35, 1.8);
  await shot('4-ligne-perles');

  // Cas particuliers : volantes (hover) + chiens/chameau de près
  await cdp.eval(`(() => {
    window.__put('vikings', 'valkyrie', 1, 98, 143);
    window.__put('desert', 'djinn', 1, 103, 143);
    window.__put('vikings', 'war_hounds', 1, 93, 147);
    window.__put('desert', 'pack_camel', 1, 108, 147);
    return true;
  })()`);
  await cdp.eval('window.__ff(0.5)');
  await camOn(100, 145, 16, 0.35, 0.25, 2.2);
  await shot('5-volantes-chiens-chameau');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 6)) console.log('  ', JSON.stringify(e).slice(0, 250));
} finally {
  await cdp.close();
}
