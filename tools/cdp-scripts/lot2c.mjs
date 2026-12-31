// Lot 2c — diagnostic djinn/valkyrie : Box3 du modèle (étendue verticale dans
// l'espace du groupe), altitude terrain, puis close-ups avec caméra visant à
// alt+0.8 (les scripts précédents visaient y=0 → cadrage raté sur terrain haut).
// Usage : node tools/cdp-scripts/lot2c.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'lot2c';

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
    // zone basse près du gué (alt faible) pour des cadrages fiables
    const defs = [['desert', 'djinn', 110, 116], ['vikings', 'valkyrie', 118, 116]];
    const out = {};
    window.__lot2c = {};
    for (const [fac, id, x, z] of defs) {
      const def = D.defOf(g, fac, id);
      const u = D.makeUnit(g, 1, fac, def, x, z);
      u.facing = Math.PI * 0.25;
      window.__lot2c[id] = u.id;
      out[id] = { id: u.id, x, z, alt: +D.altAt(x, z).toFixed(2) };
    }
    return JSON.stringify(out);
  })()`);
  console.log('placed:', info);
  await cdp.sleep(1500);

  // Box3 des modèles + position monde
  const box = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const THREE = window.__THREE__;
    const res = {};
    for (const id of ['djinn', 'valkyrie']) {
      const rec = s.entities.meshes.get(window.__lot2c[id]);
      if (!rec) { res[id] = 'pas de rec'; continue; }
      const g = rec.group;
      // Box3 manuel (pas d'import THREE dans la page) : parcours des géométries
      let minY = Infinity, maxY = -Infinity, meshes = 0;
      g.updateWorldMatrix(true, true);
      g.traverse(o => {
        if (!o.isMesh) return;
        meshes++;
        const pos = o.geometry.attributes.position;
        const v = { x: 0, y: 0, z: 0 };
        for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 50))) {
          v.x = pos.getX(i); v.y = pos.getY(i); v.z = pos.getZ(i);
          const e = o.matrixWorld.elements;
          const wy = e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13];
          if (wy < minY) minY = wy;
          if (wy > maxY) maxY = wy;
        }
      });
      res[id] = {
        meshes,
        groupY: +g.position.y.toFixed(2),
        worldMinY: +minY.toFixed(2), worldMaxY: +maxY.toFixed(2),
        hauteurMonde: +(maxY - minY).toFixed(2),
      };
    }
    return JSON.stringify(res);
  })()`);
  console.log('BOX:', box);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(2)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 90000 });
    console.log('shot', label, 't=' + t);
  };
  // caméra visant à alt+0.8 (corps des volantes), pas y=0
  const camOn = async (x, z, dist, pitch, yaw) => {
    await cdp.eval(`(() => {
      const s = window.__COE.state, D = window.__COE.debug;
      const alt = D.altAt(${x}, ${z});
      s.camera.minDistance = 5;
      s.camera.desiredTarget.set(${x}, alt + 0.8, ${z}); s.camera.target.set(${x}, alt + 0.8, ${z});
      s.camera.desiredDistance = ${dist}; s.camera.distance = ${dist};
      s.camera.desiredPitch = ${pitch}; s.camera.pitch = ${pitch};
      s.camera.desiredYaw = ${yaw}; s.camera.yaw = ${yaw};
      return alt;
    })()`);
    await cdp.sleep(900);
  };

  await camOn(114, 116, 13, 0.42, Math.PI * 0.25);
  await shot('1-volantes-couple');
  await camOn(110, 116, 8, 0.35, Math.PI * 0.15);
  await shot('2-djinn-close');
  await camOn(110, 116, 8, 0.35, Math.PI * 0.85);
  await shot('3-djinn-autre-angle');
  await camOn(118, 116, 8, 0.35, Math.PI * 0.25);
  await shot('4-valkyrie-close');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 10)) console.log('  ', JSON.stringify(e).slice(0, 300));
} finally {
  await cdp.close();
}
