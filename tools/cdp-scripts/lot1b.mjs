// Captures lot 1b phase 4 : les deux ANCRes héros en situation réelle (elles
// existent déjà aux spawns de la partie M1) + la Garde Impériale bien cadrée
// (le cadrage « close » de lot1.mjs coupait le haut du corps : la caméra vise
// le sol — ici pitch 0.55 / distance 11 pour voir le corps entier).
// Vérifie aussi que les ancres ont bien leur rig animé câblé (userData.rig).
// Usage : node tools/cdp-scripts/lot1b.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'lot1b';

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

  const info = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, D = window.__COE.debug;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 30;
    s.terrain.updateFog(g);
    g.players[2].isAI = false;
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    const a1 = D.findAnchor(g, 1), a2 = D.findAnchor(g, 2);
    const rig1 = a1 ? !!window.__COE.state.entities.meshes.get(a1.id)?.group.userData.rig : null;
    const rig2 = a2 ? !!window.__COE.state.entities.meshes.get(a2.id)?.group.userData.rig : null;
    window.__anchors = { a1: a1 && a1.id, a2: a2 && a2.id };
    return JSON.stringify({
      a1: a1 && { id: a1.id, defId: a1.defId, x: a1.x, z: a1.z, rig: rig1 },
      a2: a2 && { id: a2.id, defId: a2.defId, x: a2.x, z: a2.z, rig: rig2 },
    });
  })()`);
  console.log('ancres:', info);
  const A = JSON.parse(info);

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

  // Château-Ancre (royaume) : vue 3/4 à 30 m puis rapproché 18 m
  if (A.a1) {
    await camOn(A.a1.x, A.a1.z, 30, 0.55, Math.PI * 0.25);
    await shot('1-chateau-30m');
    await camOn(A.a1.x, A.a1.z, 18, 0.45, Math.PI * 0.6);
    await shot('2-chateau-18m');
  }
  // Citadelle Céleste (empire) : idem
  if (A.a2) {
    await camOn(A.a2.x, A.a2.z, 30, 0.55, Math.PI * 0.25);
    await shot('3-citadelle-30m');
    await camOn(A.a2.x, A.a2.z, 18, 0.45, Math.PI * 0.6);
    await shot('4-citadelle-18m');
  }

  // Garde Impériale bien cadrée (corps entier) : une unité seule, owner 1
  const g = await cdp.eval(`(() => {
    const s = window.__COE.state, g2 = s.game, D = window.__COE.debug;
    const def = D.defOf(g2, 'empire', 'iron_guard');
    if (!def) return 'DEF MANQUANTE';
    const u = D.makeUnit(g2, 1, 'empire', def, 110, 130);
    window.__guardId = u.id;
    return 'ok ' + u.id;
  })()`);
  console.log('garde:', g);
  if (String(g).startsWith('ok')) {
    await camOn(110, 130, 11, 0.55, Math.PI * 0.25);
    await shot('5-garde-face');
    await camOn(110, 130, 11, 0.55, Math.PI * 0.75);
    await shot('6-garde-3-4');
    await camOn(110, 130, 11, 0.55, Math.PI * 1.25);
    await shot('7-garde-dos');
  }

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('lot1b OK — erreurs console:', errors.length);
  for (const e of errors.slice(0, 6)) console.log('  ', JSON.stringify(e.args).slice(0, 250));
} finally {
  cdp.close();
}
