// Diagnostic KI-21 v2 — rigoureux. Le v1 était pollué : unités placées à 6 m =
// engagement automatique (acquireTarget) et combat pendant les captures.
// v2 : (1) reproduction EXACTE de la scène hudshots (mêmes positions, caméra
// 42 m/0.95) pour comparer avec hud1-jeu-1920x1080.png ; (2) vue à 25 m sur le
// groupe chevaliers+archers pour voir les "rectangles sombres" de près ;
// (3) inventaire des meshes au-dessus de 3 m autour du groupe, avec l'entité
// propriétaire la plus proche (defId) — pour savoir si ça flotte vraiment.
// Message d'aide masqué (DOM de test). Usage : node tools/cdp-scripts/dbg-floating.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'dbgfloat';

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
    // masque le message d'aide temporaire (DOM de test uniquement)
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    const kK = D.defOf(g, 'kingdom', 'heavy_knight');
    const kB = D.defOf(g, 'kingdom', 'longbowman');
    const eC = D.defOf(g, 'empire', 'conscript');
    if (!kK || !kB || !eC) return 'DEF MANQUANTE';
    // REPRO EXACTE hudshots.mjs : 6 chevaliers (104-108, 114-116), 4 archers
    // (100-102, 122-124), 6 conscrits (138-140, 114-116) — 30 m d'écart, pas
    // d'engagement automatique (vision 16-17 m).
    const ids = [];
    for (let i = 0; i < 6; i++) {
      const u = D.makeUnit(g, 1, 'kingdom', kK, 104 + (i % 3) * 2.4, 114 + Math.floor(i / 3) * 2.6);
      ids.push(u.id);
    }
    for (let i = 0; i < 4; i++) {
      const u = D.makeUnit(g, 1, 'kingdom', kB, 100 + (i % 2) * 2.4, 122 + Math.floor(i / 2) * 2.6);
      ids.push(u.id);
    }
    for (let i = 0; i < 6; i++) {
      D.makeUnit(g, 2, 'empire', eC, 138 + (i % 3) * 2.4, 114 + Math.floor(i / 3) * 2.6);
    }
    window.__dbgIds = ids;
    s.camera.desiredTarget.set(121, 0, 121); s.camera.target.set(121, 0, 121);
    s.camera.desiredDistance = 42; s.camera.distance = 42;
    s.camera.desiredPitch = 0.95; s.camera.pitch = 0.95;
    s.camera.desiredYaw = Math.PI * 0.25; s.camera.yaw = Math.PI * 0.25;
    return 'ok units=' + ids.length;
  })()`);
  console.log('placement:', placed);
  await cdp.sleep(1500);

  // 1) Repro hudshots (même caméra) — comparaison directe avec hud1-jeu-1920
  await cdp.shot(`shots/${PREFIX}2-repro.png`, { timeoutMs: 60000 });
  console.log('shot repro');

  // 2) Vue 25 m sur le groupe chevaliers+archers (centroïde ~104,118)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredTarget.set(104, 0, 118); s.camera.target.set(104, 0, 118);
    s.camera.desiredDistance = 25; s.camera.distance = 25;
    s.camera.desiredPitch = 0.6; s.camera.pitch = 0.6;
    return true;
  })()`);
  await cdp.sleep(800);
  await cdp.shot(`shots/${PREFIX}2-groupe25.png`, { timeoutMs: 60000 });
  console.log('shot groupe25');

  // 2b) Vue 12 m sur les archers seuls (100-102, 122-124)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredTarget.set(101, 0, 123); s.camera.target.set(101, 0, 123);
    s.camera.desiredDistance = 12; s.camera.distance = 12;
    s.camera.desiredPitch = 0.45; s.camera.pitch = 0.45;
    return true;
  })()`);
  await cdp.sleep(800);
  await cdp.shot(`shots/${PREFIX}2-archers12.png`, { timeoutMs: 60000 });
  console.log('shot archers12');

  // 3) Inventaire : meshes au-dessus de 3 m dans un rayon de 12 m autour du
  // groupe (104,118), avec l'unité la plus proche au sol (defId + distance).
  const inv = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const out = [];
    const v = s.camera.target.clone();
    const units = [...g.entities.values()].filter(e => e.type === 'unit' && !e.dead);
    s.sceneKit.scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      o.getWorldPosition(v);
      const dx = v.x - 104, dz = v.z - 118;
      if (dx * dx + dz * dz < 144 && v.y > 3.0) {
        let best = null, bestD = 1e9;
        for (const u of units) {
          const d = Math.hypot(u.x - v.x, u.z - v.z);
          if (d < bestD) { bestD = d; best = u; }
        }
        out.push({ y: +v.y.toFixed(2), x: +v.x.toFixed(1), z: +v.z.toFixed(1),
          geo: o.geometry && o.geometry.type,
          owner: best ? (best.defId + '@' + best.x.toFixed(1) + ',' + best.z.toFixed(1) + ' d=' + bestD.toFixed(1)) : 'none' });
      }
    });
    return JSON.stringify(out.slice(0, 50));
  })()`);
  console.log('meshes >3 m autour du groupe (104,118) :');
  for (const f of JSON.parse(inv)) console.log('  ', JSON.stringify(f));

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('dbg-floating v2 OK — erreurs console:', errors.length);
} finally {
  cdp.close();
}
