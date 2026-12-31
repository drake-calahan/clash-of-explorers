// Vérification visuelle des effets différenciés (phase 2e) — v3.
// Leçons des v1/v2 : (1) Y calculés depuis altAt réel ; (2) caméra forcée
// courant+desiré ; (3) scène sur le GUÉ central (121,121), dégagé — la berge
// ouest est en forêt et occulte tout ; (4) rafale RÉPÉTÉE d'impacts (setInterval
// 160 ms) qui simule une mêlée continue : les effets brefs (flash 0,1 s,
// étincelles 0,35 s) sont sinon impossibles à attraper avec la latence CDP ;
// (5) deux zooms : rapproché 12 m puis tactique 42 m (conditions de jeu).
// Usage : node tools/cdp-scripts/fxcheck.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'fx';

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

  // Révèle la carte + points de la scène : tout au-dessus du gué central
  // (dégagé), + un point d'eau trouvé par scan autour du gué.
  const spots = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    g.fog.explored.fill(1); g.fog.visible.fill(1);
    // repousse le recalcul du brouillard (toutes les 0,5 s de sim, vision
    // owner 1 uniquement) : sans cela la pénombre REAPPAÎT autour du gué
    // (aucune unité owner 1 à proximité dans ce script) et assombrit les
    // captures — artefact de test documenté cycle 6, pas un défaut du jeu.
    g.fogTimer = 30;
    s.terrain.updateFog(g);
    const wl = D.WATER_LEVEL;
    let water = null;
    for (let r = 4; r <= 26 && !water; r += 2) {
      for (let a = 0; a < 12 && !water; a++) {
        const x = Math.round(121 + Math.cos(a * Math.PI / 6) * r);
        const z = Math.round(121 + Math.sin(a * Math.PI / 6) * r);
        if (D.altAt(x, z) < wl - 0.05) water = { x, z };
      }
    }
    const P = {
      steel:  { x: 118, z: 121, y: D.altAt(118, 121) + 1.2 },
      wood:   { x: 120, z: 118, y: D.altAt(120, 118) + 1.2 },
      stone:  { x: 124, z: 121, y: D.altAt(124, 121) + 0.3 },
      powder: { x: 121, z: 124, y: D.altAt(121, 124) + 1.4 },
      hoof:   { x: 119, z: 123, y: D.altAt(119, 123) + 0.1 },
      water:  water ? { x: water.x, z: water.z, y: wl } : null,
    };
    window.__fxPts = P;
    return JSON.stringify({ wl, water, alts: {
      steel: +P.steel.y.toFixed(2), stone: +P.stone.y.toFixed(2), powder: +P.powder.y.toFixed(2) } });
  })()`);
  console.log('spots:', spots);
  const hasWater = JSON.parse(spots).water !== null;

  // Caméra FORCÉE au rapproché sur le gué
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.minDistance = 6;
    s.camera.desiredTarget.set(121, 0, 121); s.camera.target.set(121, 0, 121);
    s.camera.desiredDistance = 12; s.camera.distance = 12;
    s.camera.desiredPitch = 0.5; s.camera.pitch = 0.5;
    s.camera.desiredYaw = Math.PI * 0.25; s.camera.yaw = Math.PI * 0.25;
    return true;
  })()`);
  await cdp.sleep(1000);

  // Projection écran des points (contrôle cadrage)
  const proj = await cdp.eval(`(() => {
    const s = window.__COE.state, cam = s.sceneKit.camera, P = window.__fxPts;
    const out = { camPos: cam.position.toArray().map(v => +v.toFixed(1)), pts: {} };
    for (const [k, p] of Object.entries(P)) {
      if (!p) continue;
      const v = s.camera.target.clone(); v.set(p.x, p.y, p.z); v.project(cam);
      out.pts[k] = [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)];
    }
    return JSON.stringify(out);
  })()`);
  console.log('projection:', proj);

  // Témoin géant au-dessus du gué : valide le pipeline en zone dégagée
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.particles.spawn('powder_smoke', 121, s.game ? 4.5 : 4.5, 121, { count: 3, scale: 5, life: 6, lifeJitter: false, spread: 0.5 });
    return 'actives=' + s.particles.active.length;
  })()`).then(r => console.log('témoin:', r));
  await cdp.sleep(400);
  await cdp.shot(`shots/${PREFIX}3-witness.png`);
  await cdp.eval(`(() => { window.__COE.state.particles.clear(); return true; })()`);
  await cdp.sleep(200);

  // Rafale répétée : un impact de chaque type en rotation toutes les 160 ms
  // (simule une mêlée continue). window.__fxBurst = id d'interval.
  const startBurst = async () => cdp.eval(`(() => {
    const s = window.__COE.state, P = window.__fxPts;
    if (window.__fxBurst) clearInterval(window.__fxBurst);
    const kinds = ['steel', 'wood', 'stone', 'powder', 'hoof'${hasWater ? ", 'water'" : ''}];
    let i = 0;
    window.__fxBurst = setInterval(() => {
      const k = kinds[i++ % kinds.length], p = P[k];
      if (!p) return;
      try {
        if (k === 'steel') s.impacts.spawnSteelImpact(p.x, p.y, p.z, 1, 0.3, 12);
        else if (k === 'wood') s.impacts.spawnWoodImpact(p.x, p.y, p.z, 1, 0, 12);
        else if (k === 'stone') s.impacts.spawnStoneImpact(p.x, p.y, p.z, 12);
        else if (k === 'powder') s.impacts.spawnPowderImpact(p.x, p.y, p.z, 12);
        else if (k === 'hoof') s.impacts.spawnHoofDust(p.x, p.z, p.y, 2);
        else if (k === 'water') s.impacts.spawnWaterImpact(p.x, p.z, p.y, 12);
      } catch (e) { /* loggué via compteur */ window.__fxErr = (window.__fxErr || 0) + 1; }
    }, 160);
    return 'burst démarré, kinds=' + kinds.join(',');
  })()`);
  const stopBurst = async () => cdp.eval(`(() => {
    if (window.__fxBurst) clearInterval(window.__fxBurst);
    window.__fxBurst = null;
    const s = window.__COE.state;
    const r = 'err=' + (window.__fxErr || 0) + ' actives=' + s.particles.active.length;
    s.particles.clear(); if (s.impacts) s.impacts.clear();
    return r;
  })()`);

  const burst = async (label, waitMs) => {
    if (waitMs) await cdp.sleep(waitMs);
    const t = await cdp.eval(`(() => window.__COE.state.game.time.toFixed(2))()`);
    await cdp.shot(`shots/${PREFIX}3-${label}-t${t}.png`);
    console.log('shot', label, 'game.time =', t);
  };

  // Vague 1 — rapproché 12 m
  console.log(await startBurst());
  await burst('close-0', 250);
  await burst('close-1', 350);
  await burst('close-2', 400);
  await burst('close-3', 500);
  await burst('close-4', 800);
  console.log(await stopBurst());

  // Vague 2 — zoom tactique 42 m (conditions réelles de jeu)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    s.camera.desiredDistance = 42; s.camera.distance = 42;
    s.camera.desiredPitch = 0.95; s.camera.pitch = 0.95;
    return true;
  })()`);
  await cdp.sleep(600);
  console.log(await startBurst());
  await burst('tac-0', 250);
  await burst('tac-1', 400);
  await burst('tac-2', 600);
  await burst('tac-3', 900);
  console.log(await stopBurst());

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('fxcheck3 OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 6)) console.log('  ', JSON.stringify(e.args).slice(0, 300));
} finally {
  cdp.close();
}
