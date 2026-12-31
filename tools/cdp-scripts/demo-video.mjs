// Démo vidéo v2 — réalisateur déterministe. 300 frames @10 fps (30 s), 1 tick
// de sim par frame, événements d'ordres datés rejoués à l'identique dans chaque
// segment (ffTo conscient des événements), caméra interpolée par keyframes.
// Usage : node tools/cdp-scripts/demo-video.mjs <seg 0..3>
import { connect } from '../cdp.mjs';
import { mkdirSync, rmSync } from 'node:fs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const SEG = Number(process.argv[2] || 0);
const SEGS = [[0, 74], [75, 149], [150, 224], [225, 299]];
const [F0, F1] = SEGS[SEG] || SEGS[0];
const START = 20; // frame du clic « Entrer en bataille »
const FRAMES_DIR = 'shots/demo-frames';

// Keyframes caméra v2 : [frame, targetX, targetZ, distance, pitch, yaw]
const KEYS = [
  [20, 121, 132, 62, 0.95, 0.6],
  [59, 121, 132, 44, 0.82, 0.9],
  [60, 118, 132, 22, 0.52, 1.2],
  [99, 119, 132, 17, 0.45, 1.5],
  [100, 102, 114, 18, 0.42, 0.8],
  [139, 118, 128, 13, 0.35, 1.1],
  [140, 106, 120, 20, 0.50, 0.9],
  [179, 112, 130, 17, 0.45, 1.0],
  [180, 98, 120, 26, 0.55, 0.7],
  [219, 110, 130, 20, 0.50, 0.9],
  [220, 119, 133, 34, 0.82, 0.5],
  [259, 119, 133, 27, 0.72, 0.8],
  [260, 118, 132, 8, 0.30, 0.2],
  [289, 118, 132, 7, 0.30, 1.6],
  [290, 121, 132, 55, 0.95, 0.6],
  [299, 121, 132, 55, 0.95, 0.6],
];
function camAt(f) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    if (f >= KEYS[i][0] && f <= KEYS[i + 1][0]) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  }
  const span = Math.max(1, b[0] - a[0]);
  let t = Math.max(0, Math.min(1, (f - a[0]) / span));
  t = t * t * (3 - 2 * t);
  const L = (i) => a[i] + (b[i] - a[i]) * t;
  return { tx: L(1), tz: L(2), dist: L(3), pitch: L(4), yaw: L(5) };
}

const cdp = await connect();
const ev = (js) => cdp.eval(js);
const t0 = Date.now();
try {
  if (SEG === 0) rmSync(FRAMES_DIR, { recursive: true, force: true });
  mkdirSync(FRAMES_DIR, { recursive: true });

  await cdp.navigate(BASE);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4500);

  if (SEG === 0) {
    for (let f = 0; f < START; f++) {
      await cdp.shot(`${FRAMES_DIR}/f${String(f).padStart(4, '0')}.jpg`, { format: 'jpeg', quality: 85, timeoutMs: 60000 });
    }
    console.log('menu frames ok', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }

  await ev(`(() => {
    document.querySelector('.faction-card[data-faction="kingdom"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('map-select').value = 'trois_lunes';
    document.getElementById('seed-input').value = 'demo-outremer';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(6000);

  // Setup v2 : lignes espacées de 20 m, cibles étalées par unité, événements datés
  await ev(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    s.paused = true;
    g.players[2].isAI = false;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 1e9;
    s.terrain.updateFog(g);
    const X = window.__COE.execute;
    window.__put = (fac, id, owner, x, z) => {
      const d = D.defOf(g, fac, id);
      return D.makeUnit(g, owner, fac, d, x, z).id;
    };
    window.__fc = 0; (function loop() { window.__fc++; requestAnimationFrame(loop); })();
    // Jarls (owner 1) — ligne sud, z=122
    window.__jarls = [];
    const jx = [113, 115.5, 118, 120.5];
    for (const x of jx) window.__jarls.push(window.__put('vikings', 'huskarl', 1, x, 122));
    window.__jarls.push(window.__put('vikings', 'berserkr', 1, 123, 122));
    window.__jarls.push(window.__put('vikings', 'berserkr', 1, 125.5, 122));
    // Empire (owner 2) — ligne nord, z=142
    window.__empire = [];
    for (const x of jx) window.__empire.push(window.__put('empire', 'iron_guard', 2, x, 142));
    window.__empire.push(window.__put('empire', 'conscript', 2, 123, 142));
    window.__empire.push(window.__put('empire', 'conscript', 2, 125.5, 142));
    // Autres groupes (ordres datés plus bas)
    window.__pierrier = window.__put('vikings', 'pierrier', 1, 106, 128);
    window.__knight = window.__put('kingdom', 'heavy_knight', 1, 98, 110);
    window.__archers = [window.__put('kingdom', 'longbowman', 1, 104, 114), window.__put('kingdom', 'longbowman', 1, 106.5, 116)];
    window.__elephant = window.__put('desert', 'war_elephant', 1, 92, 118);
    window.__satrap = window.__put('desert', 'satrap', 1, 89, 120);
    // Ordres initiaux : les deux lignes avancent l'une vers l'autre (cibles étalées)
    window.__jarls.forEach((id, i) => X(g, { type: 'attackMove', unitIds: [id], x: jx[i] !== undefined ? jx[i] : 124, z: 136 }, 1));
    window.__empire.forEach((id, i) => X(g, { type: 'attackMove', unitIds: [id], x: jx[i] !== undefined ? jx[i] : 124, z: 128 }, 2));
    // Événements datés (frame absolue)
    window.__events = [
      { f: 100, js: "X(g,{type:'attackMove',unitIds:[window.__knight],x:120,z:130},1)" },
      { f: 120, js: "X(g,{type:'attackMove',unitIds:[window.__pierrier],x:112,z:138},1)" },
      { f: 130, js: "X(g,{type:'attackMove',unitIds:window.__archers,x:113,z:129},1)" },
      { f: 170, js: "X(g,{type:'attackMove',unitIds:[window.__elephant,window.__satrap],x:110,z:132},1)" },
    ];
    window.__curFrame = ${START};
    window.__stepFrame = () => {
      window.__curFrame++;
      for (const e of window.__events) if (e.f === window.__curFrame) eval(e.js);
      window.__COE.tick(g, window.__COE.DT);
    };
    window.__ffTo = (target) => { while (window.__curFrame < target) window.__stepFrame(); return window.__curFrame; };
    return 'setup v2 ok t=' + g.time.toFixed(1);
  })()`);

  // Alignement déterministe sur le début du segment (événements rejoués)
  if (F0 > START) await ev(`window.__ffTo(${F0})`);

  for (let f = F0; f <= F1; f++) {
    const c = camAt(f);
    const fc0 = await ev('window.__fc');
    await ev(`(() => {
      const s = window.__COE.state, D = window.__COE.debug;
      const alt = D.altAt(${c.tx.toFixed(2)}, ${c.tz.toFixed(2)}) + 1.2;
      s.camera.minDistance = 3;
      s.camera.desiredTarget.set(${c.tx.toFixed(2)}, alt, ${c.tz.toFixed(2)});
      s.camera.target.set(${c.tx.toFixed(2)}, alt, ${c.tz.toFixed(2)});
      s.camera.desiredDistance = ${c.dist.toFixed(2)}; s.camera.distance = ${c.dist.toFixed(2)};
      s.camera.desiredPitch = ${c.pitch.toFixed(3)}; s.camera.pitch = ${c.pitch.toFixed(3)};
      s.camera.desiredYaw = ${c.yaw.toFixed(3)}; s.camera.yaw = ${c.yaw.toFixed(3)};
      return true;
    })()`);
    let waited = 0;
    while (waited < 4000) {
      await cdp.sleep(120);
      waited += 120;
      const fc = await ev('window.__fc');
      if (fc > fc0) break;
    }
    await cdp.shot(`${FRAMES_DIR}/f${String(f).padStart(4, '0')}.jpg`, { format: 'jpeg', quality: 85, timeoutMs: 60000 });
    await ev('window.__stepFrame()');
    if (f % 25 === 0) console.log('frame', f, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  console.log('SEGMENT', SEG, 'TERMINE frames', F0, '-', F1, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
} finally {
  await cdp.close();
}
