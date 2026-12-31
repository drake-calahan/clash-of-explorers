// Test décisif KI-21 : dans la repro 42 m (dbgfloat2-repro.png, viewport
// 1024×768), des traits sombres apparaissent au-dessus du groupe de chevaliers
// vers px (370-460, 75-110). On projette TOUS les meshes visibles de la scène
// et on liste ceux qui tombent dans cette zone pixel, avec leur distance
// caméra : s'ils sont lointains (>60 m), c'est du décor (lisière forestière)
// projeté au-dessus du groupe — pas un bug de rig, KI-21 se clôt en faux
// positif de composition. S'ils sont proches (<30 m) et hauts, c'est un vrai
// élément flottant à corriger.
// Usage : node tools/cdp-scripts/dbg-floating3.mjs
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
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

  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 30;
    s.terrain.updateFog(g);
    g.players[2].isAI = false;
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    const kK = D.defOf(g, 'kingdom', 'heavy_knight');
    const kB = D.defOf(g, 'kingdom', 'longbowman');
    const eC = D.defOf(g, 'empire', 'conscript');
    for (let i = 0; i < 6; i++) D.makeUnit(g, 1, 'kingdom', kK, 104 + (i % 3) * 2.4, 114 + Math.floor(i / 3) * 2.6);
    for (let i = 0; i < 4; i++) D.makeUnit(g, 1, 'kingdom', kB, 100 + (i % 2) * 2.4, 122 + Math.floor(i / 2) * 2.6);
    for (let i = 0; i < 6; i++) D.makeUnit(g, 2, 'empire', eC, 138 + (i % 3) * 2.4, 114 + Math.floor(i / 3) * 2.6);
    s.camera.desiredTarget.set(121, 0, 121); s.camera.target.set(121, 0, 121);
    s.camera.desiredDistance = 42; s.camera.distance = 42;
    s.camera.desiredPitch = 0.95; s.camera.pitch = 0.95;
    s.camera.desiredYaw = Math.PI * 0.25; s.camera.yaw = Math.PI * 0.25;
    return true;
  })()`);
  await cdp.sleep(1500);

  const res = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const cam = s.sceneKit.camera;
    const W = innerWidth, H = innerHeight;
    const v = s.camera.target.clone();
    const wp = s.camera.target.clone();
    const hits = [];
    s.sceneKit.scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      o.getWorldPosition(wp);
      v.copy(wp).project(cam);
      if (v.z >= 1) return;
      const px = (v.x * 0.5 + 0.5) * W, py = (-v.y * 0.5 + 0.5) * H;
      // zone des traits sombres dans dbgfloat2-repro.png (1024×768)
      if (px > 360 && px < 470 && py > 70 && py < 115) {
        const d = cam.position.distanceTo(wp);
        hits.push({ px: Math.round(px), py: Math.round(py), dist: +d.toFixed(1),
          y: +wp.y.toFixed(1), x: +wp.x.toFixed(1), z: +wp.z.toFixed(1),
          geo: o.geometry && o.geometry.type });
      }
    });
    hits.sort((a, b) => a.dist - b.dist);
    return JSON.stringify({ W, H, n: hits.length, hits: hits.slice(0, 30) });
  })()`);
  const data = JSON.parse(res);
  console.log('viewport', data.W + 'x' + data.H, '- meshes dans la zone des traits:', data.n);
  for (const h of data.hits) console.log('  ', JSON.stringify(h));

  await cdp.shot('shots/dbgfloat3-repro.png', { timeoutMs: 60000 });
  console.log('shot dbgfloat3-repro (pour référence de zone)');

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('dbg-floating3 OK — erreurs console:', errors.length);
} finally {
  cdp.close();
}
