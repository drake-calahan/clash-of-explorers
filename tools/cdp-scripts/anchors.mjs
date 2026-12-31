// Captures des 4 ancres (château, citadelle, grande nef, caravane) pour revue visuelle.
// Usage : node tools/cdp-scripts/anchors.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });
const cdp = await connect();

try {
  await cdp.navigate(BASE);
  await cdp.sleep(3500);
  const matchups = [
    ['vikings', 'kingdom', '40-nef-vs-castle'],
    ['empire', 'desert', '41-citadel-vs-caravan'],
  ];
  for (const [player, enemy, name] of matchups) {
    await cdp.eval(`(() => {
      const menu = document.getElementById('menu');
      if (menu.classList.contains('hidden')) document.getElementById('btn-quit')?.click();
      return true;
    })()`);
    await cdp.sleep(800);
    await cdp.eval(`(() => {
      document.querySelector('.faction-card[data-faction="${player}"]').click();
      document.getElementById('enemy-select').value = '${enemy}';
      document.getElementById('seed-input').value = 'anchors-1';
      document.getElementById('size-select').value = '96';
      document.getElementById('btn-start').click();
      return true;
    })()`);
    await cdp.sleep(3500);
    // vue sur sa propre ancre
    await cdp.eval(`(() => {
      const s = window.__COE.state; const g = s.game;
      const a = window.__COE.debug.findAnchor(g, 1);
      s.camera.centerOn(a.x, a.z); s.camera.target.set(a.x, 0, a.z); s.camera.desiredTarget.set(a.x, 0, a.z);
      s.camera.desiredDistance = 22; s.camera.desiredPitch = 0.7;
      return true;
    })()`);
    await cdp.sleep(2500);
    await cdp.shot(`shots/${name}-own.png`);
    // vue sur l'ancre ennemie (caméra libre, le fog ne masque pas la caméra)
    await cdp.eval(`(() => {
      const s = window.__COE.state; const g = s.game;
      const a = window.__COE.debug.findAnchor(g, 2);
      s.camera.centerOn(a.x, a.z); s.camera.target.set(a.x, 0, a.z); s.camera.desiredTarget.set(a.x, 0, a.z);
      s.camera.desiredDistance = 24; s.camera.desiredPitch = 0.7;
      // révèle la zone pour la capture
      const ts = g.map.tileSize;
      const cx = Math.floor(a.x / ts), cz = Math.floor(a.z / ts);
      for (let dz = -12; dz <= 12; dz++) for (let dx = -12; dx <= 12; dx++) {
        const tx = cx + dx, tz = cz + dz;
        if (tx < 0 || tz < 0 || tx >= g.map.w || tz >= g.map.h) continue;
        g.fog.explored[tz * g.map.w + tx] = 1; g.fog.visible[tz * g.map.w + tx] = 1;
      }
      s.terrain.updateFog(g);
      return true;
    })()`);
    await cdp.sleep(2500);
    await cdp.shot(`shots/${name}-enemy.png`);
    console.log('captures', name, 'ok');
  }
  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('erreurs console:', errors.length);
  for (const m of errors.slice(0, 5)) console.log('  ', JSON.stringify(m.args).slice(0, 200));
} finally {
  cdp.close();
}
