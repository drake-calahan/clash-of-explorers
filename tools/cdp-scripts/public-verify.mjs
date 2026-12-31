// Vérification de la publication publique GitHub Pages : boot réel du jeu
// depuis l'URL publique, menu -> bataille via DOM (sans __COE), captures +
// erreurs console + contrôle que le handle de debug n'est PAS exposé.
// Usage : GAME_URL=https://drake-calahan.github.io/clash-of-explorers/ node tools/cdp-scripts/public-verify.mjs
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'https://drake-calahan.github.io/clash-of-explorers/';
const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(9000);
  const menuOk = await cdp.eval(`!!document.getElementById('btn-start') && !!document.querySelector('.faction-card')`);
  console.log('menu public OK:', menuOk);
  console.log('__COE exposé sur page publique:', await cdp.eval('typeof window.__COE !== "undefined"'));
  await cdp.shot('shots/public-1-menu.png', { timeoutMs: 90000 });
  console.log('shot public-1-menu');

  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="kingdom"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('map-select').value = 'trois_lunes';
    document.getElementById('seed-input').value = 'public-demo';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(9000);
  const inGame = await cdp.eval(`(() => {
    const hud = document.getElementById('hud');
    return hud && !hud.classList.contains('hidden');
  })()`);
  console.log('partie démarrée (HUD visible):', inGame);
  await cdp.shot('shots/public-2-bataille.png', { timeoutMs: 90000 });
  console.log('shot public-2-bataille');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 6)) console.log('  ', JSON.stringify(e).slice(0, 250));
} finally {
  await cdp.close();
}
