// Captures HUD aux 3 résolutions du mandat (phase 3) : 1366×768, 1920×1080,
// 2560×1440. Résolution pilotée par CDP Emulation.setDeviceMetricsOverride
// (déclenche le resize fenêtre → renderer + CSS responsive du jeu).
// Scène : menu (prestige, réf. direction/C.png) puis jeu avec une sélection
// d'unités pour remplir le panneau de sélection et la carte de commandes.
// Usage : node tools/cdp-scripts/hudshots.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'hud';
const RES = [[1366, 768], [1920, 1080], [2560, 1440]];

const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);

  const setRes = async (w, h) => {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: w, height: h, deviceScaleFactor: 1, mobile: false,
    });
    await cdp.sleep(700);
  };

  // 1) Menu aux 3 résolutions
  for (const [w, h] of RES) {
    await setRes(w, h);
    await cdp.shot(`shots/${PREFIX}-menu-${w}x${h}.png`);
    console.log('shot menu', w + 'x' + h);
  }

  // 2) Partie : kingdom vs empire sur trois_lunes, scène vivante + sélection
  await setRes(1920, 1080);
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
    const kKnight = D.defOf(g, 'kingdom', 'heavy_knight');
    const kBow = D.defOf(g, 'kingdom', 'longbowman');
    const eCon = D.defOf(g, 'empire', 'conscript');
    if (!kKnight || !kBow || !eCon) return 'DEF MANQUANTE';
    const ids = [];
    for (let i = 0; i < 6; i++) {
      const u = D.makeUnit(g, 1, 'kingdom', kKnight, 104 + (i % 3) * 2.4, 114 + Math.floor(i / 3) * 2.6);
      ids.push(u.id);
    }
    for (let i = 0; i < 4; i++) {
      const u = D.makeUnit(g, 1, 'kingdom', kBow, 100 + (i % 2) * 2.4, 122 + Math.floor(i / 2) * 2.6);
      ids.push(u.id);
    }
    for (let i = 0; i < 6; i++) {
      D.makeUnit(g, 2, 'empire', eCon, 138 + (i % 3) * 2.4, 114 + Math.floor(i / 3) * 2.6);
    }
    // sélection de 3 chevaliers → panneau de sélection + carte de commandes remplis
    s.entities.setSelection(ids.slice(0, 3));
    if (s.hud) s.hud.setSelection(ids.slice(0, 3));
    s.camera.desiredTarget.set(121, 0, 121); s.camera.target.set(121, 0, 121);
    s.camera.desiredDistance = 42; s.camera.desiredPitch = 0.95;
    return 'ok units=' + ids.length;
  })()`);
  console.log('placement:', placed);
  await cdp.sleep(1500);

  // 3) Jeu aux 3 résolutions. À 2560×1440 le rendu software GL (Chrome CDP en
  // session SSH, sans GPU) peut dépasser le timeout CDP de 30 s : timeout étendu
  // à 150 s et jpeg qualité 85 (encodage bien plus léger que png à cette taille).
  for (const [w, h] of RES) {
    try {
      console.log('setRes jeu', w + 'x' + h, '...');
      await setRes(w, h);
      console.log('shot jeu', w + 'x' + h, '...');
      const big = w >= 2560;
      await cdp.shot(`shots/${PREFIX}-jeu-${w}x${h}.${big ? 'jpg' : 'png'}`,
        big ? { format: 'jpeg', quality: 85, timeoutMs: 150000 } : {});
      console.log('shot jeu', w + 'x' + h, 'OK');
    } catch (e) {
      console.log('ERREUR jeu', w + 'x' + h, ':', e && e.message ? e.message : String(e));
    }
  }

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('hudshots OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 6)) console.log('  ', JSON.stringify(e.args).slice(0, 300));
} finally {
  cdp.close();
}
