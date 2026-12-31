// Galerie visuelle : une partie par faction, capture de l'ancre de près +
// vue d'ensemble. Sert de contrôle avant/après pour la passe artistique.
// Usage : node tools/cdp-scripts/gallery.mjs [prefixe]
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'gal';
await mkdir('shots', { recursive: true });

const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);
  await cdp.shot(`shots/${PREFIX}-menu.png`);

  for (const faction of ['vikings', 'empire', 'kingdom', 'desert']) {
    await cdp.eval(`(() => {
      document.getElementById('btn-menu')?.click();
      return true;
    })()`).catch(() => {});
    await cdp.sleep(400);
    await cdp.eval(`(() => {
      const menu = document.getElementById('menu');
      if (menu.classList.contains('hidden')) { document.getElementById('btn-quit')?.click(); }
      return true;
    })()`);
    await cdp.sleep(600);
    await cdp.eval(`(() => {
      document.querySelector('.faction-card[data-faction="${faction}"]').click();
      document.getElementById('enemy-select').value = '${faction === 'vikings' ? 'empire' : 'vikings'}';
      document.getElementById('seed-input').value = 'gal-${faction}';
      document.getElementById('size-select').value = '96';
      document.getElementById('btn-start').click();
      return true;
    })()`);
    await cdp.sleep(5000);
    // caméra rapprochée sur l'ancre du joueur
    await cdp.eval(`(() => {
      const s = window.__COE.state, g = s.game;
      const a = window.__COE.debug.findAnchor(g, 1);
      s.camera.target.set(a.x, 0, a.z);
      s.camera.desiredTarget.set(a.x, 0, a.z);
      s.camera.desiredDistance = 24;
      return true;
    })()`);
    await cdp.sleep(1500);
    await cdp.shot(`shots/${PREFIX}-ancre-${faction}.png`);
    // vue large
    await cdp.eval(`(() => { const s = window.__COE.state; s.camera.desiredDistance = 70; return true; })()`);
    await cdp.sleep(900);
    await cdp.shot(`shots/${PREFIX}-large-${faction}.png`);
    console.log('capturé:', faction);
  }
  const errors = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('erreurs console:', errors.length);
  for (const e of errors.slice(0, 5)) console.log(' ', String(e.args[0]).slice(0, 200));
} finally {
  cdp.close();
}
