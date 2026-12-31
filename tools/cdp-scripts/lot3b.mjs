// Galerie phase 4 lot 3 — session B v2 : blocs VIKINGS + DÉSERT + ancres
// mobiles (great_nef / mother_caravan via findAnchor). Placement en spirale,
// caméras sur positions réelles. Usage : node tools/cdp-scripts/lot3b.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'lot3b';

const cdp = await connect();
try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'desert';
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
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    for (const p of [g.players[1], g.players[2]]) {
      for (const k of Object.keys(p.resources)) p.resources[k] = 99999;
    }
    for (const fac of ['vikings', 'desert']) {
      for (const bd of g.factions[fac].buildings) { bd.requires = []; bd.nearWater = false; }
    }
    function tryPlace(player, wid, id, ox, oz) {
      for (let r = 0; r <= 16; r += 2) {
        const steps = r === 0 ? 1 : 8;
        for (let a = 0; a < steps; a++) {
          const x = ox + Math.cos(a * Math.PI / 4) * r;
          const z = oz + Math.sin(a * Math.PI / 4) * r;
          const res = window.__COE.execute(g, { type: 'build', defId: id, x, z, unitIds: [wid] }, player);
          if (res && res.ok) return res;
        }
      }
      return null;
    }
    const blocks = {
      vikings: { player: 1, worker: 'thrall', origin: [70, 140], ids: ['longhouse','fishing_hut','hunting_lodge','lumber_camp','bloomery','fur_trade_post','warrior_hall','watchtower','shrine','ambush_cache','jarl_hall','palisade'] },
      desert: { player: 2, worker: 'nomad', origin: [132, 140], ids: ['tent','oasis_garden','goat_pen','campement','smelting_pit','souk','training_camp','nomad_stable','fire_temple','sand_palace','light_tower','dune_palisade'] },
    };
    const out = {};
    window.__lot3b = {};
    for (const [fac, blk] of Object.entries(blocks)) {
      const wDef = D.defOf(g, fac, blk.worker);
      const w = D.makeUnit(g, blk.player, fac, wDef, blk.origin[0] - 8, blk.origin[1] - 8);
      out[fac] = {};
      blk.ids.forEach((id, i) => {
        const ox = blk.origin[0] + (i % 4) * 13;
        const oz = blk.origin[1] + Math.floor(i / 4) * 13;
        const r = tryPlace(blk.player, w.id, id, ox, oz);
        if (r && r.ok) {
          const b = g.entities.get(r.buildingId);
          b.built = 1; b.hp = b.maxHp; // fix galerie : hp initial 10% sinon barre de vie visible
          out[fac][id] = { id: b.id, x: +b.x.toFixed(1), z: +b.z.toFixed(1) };
          window.__lot3b[b.id] = fac + '/' + id;
        } else {
          out[fac][id] = 'ECHEC';
        }
      });
    }
    const a1 = D.findAnchor(g, 1), a2 = D.findAnchor(g, 2);
    window.__ancresB = { a1: a1 && a1.id, a2: a2 && a2.id };
    out.ancres = {
      a1: a1 ? { defId: a1.defId, x: a1.x, z: a1.z } : null,
      a2: a2 ? { defId: a2.defId, x: a2.x, z: a2.z } : null,
    };
    return JSON.stringify(out);
  })()`);
  console.log('placed:', placed);
  await cdp.sleep(2000);

  const rigCheck = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const res = { total: 0, rig: 0, missing: [] };
    for (const [id, label] of Object.entries(window.__lot3b)) {
      const rec = s.entities.meshes.get(Number(id));
      res.total++;
      if (rec && rec.group.userData.rig && rec.group.userData.rig.animate) res.rig++;
      else res.missing.push(label);
    }
    for (const k of ['a1', 'a2']) {
      const id = window.__ancresB[k];
      if (!id) continue;
      const rec = s.entities.meshes.get(id);
      res.total++;
      if (rec && rec.group.userData.rig && rec.group.userData.rig.animate) res.rig++;
      else res.missing.push('ancre-' + k);
    }
    return JSON.stringify(res);
  })()`);
  console.log('rigCheck:', rigCheck);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(2)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 90000 });
    console.log('shot', label);
  };
  const camOn = async (x, z, dist, pitch, yaw) => {
    await cdp.eval(`(() => {
      const s = window.__COE.state, D = window.__COE.debug;
      const alt = D.altAt(${x}, ${z});
      s.camera.minDistance = 5;
      s.camera.desiredTarget.set(${x}, alt, ${z}); s.camera.target.set(${x}, alt, ${z});
      s.camera.desiredDistance = ${dist}; s.camera.distance = ${dist};
      s.camera.desiredPitch = ${pitch}; s.camera.pitch = ${pitch};
      s.camera.desiredYaw = ${yaw}; s.camera.yaw = ${yaw};
      return true;
    })()`);
    await cdp.sleep(900);
  };

  const cents = await cdp.eval(`(() => {
    const out = {};
    for (const fac of ['vikings', 'desert']) {
      const items = Object.entries(window.__lot3b).filter(([id, l]) => l.startsWith(fac + '/'))
        .map(([id]) => { const e = window.__COE.state.game.entities.get(Number(id)); return e ? { x: e.x, z: e.z } : null; }).filter(Boolean);
      if (!items.length) continue;
      const cx = items.reduce((a, b) => a + b.x, 0) / items.length;
      const cz = items.reduce((a, b) => a + b.z, 0) / items.length;
      const minZ = Math.min(...items.map(i => i.z));
      const row = items.filter(i => i.z <= minZ + 2);
      const rx = row.reduce((a, b) => a + b.x, 0) / row.length;
      out[fac] = { cx: +cx.toFixed(1), cz: +cz.toFixed(1), rx: +rx.toFixed(1), rz: +minZ.toFixed(1), n: items.length };
    }
    return JSON.stringify(out);
  })()`);
  console.log('centres:', cents);
  const C = JSON.parse(cents);

  let n = 0;
  for (const fac of ['vikings', 'desert']) {
    if (!C[fac]) continue;
    n++;
    await camOn(C[fac].cx, C[fac].cz, 30, 0.55, Math.PI * 0.25); await shot(n + '-' + fac + '-vue');
    await camOn(C[fac].rx, C[fac].rz, 15, 0.5, Math.PI * 0.25); await shot(n + '-' + fac + '-rangee');
    await camOn(C[fac].cx, C[fac].cz, 42, 0.62, Math.PI * 0.25); await shot(n + '-' + fac + '-42m');
  }

  // ancres mobiles à leur spawn
  const anc = await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    const out = {};
    for (const k of ['a1', 'a2']) {
      const id = window.__ancresB[k];
      if (!id) continue;
      const e = g.entities.get(id);
      if (e) out[k] = { x: e.x, z: e.z, defId: e.defId };
    }
    return JSON.stringify(out);
  })()`);
  console.log('ancres:', anc);
  const AN = JSON.parse(anc);
  if (AN.a1) {
    await camOn(AN.a1.x, AN.a1.z, 26, 0.55, Math.PI * 0.25); await shot('7-great_nef-vue');
    await camOn(AN.a1.x, AN.a1.z, 14, 0.5, Math.PI * 0.4); await shot('8-great_nef-close');
    await cdp.eval(`(() => { const g = window.__COE.state.game; const e = g.entities.get(window.__ancresB.a1); if (e) e.packed = true; return true; })()`);
    await cdp.sleep(1200);
    await camOn(AN.a1.x, AN.a1.z, 20, 0.55, Math.PI * 0.25); await shot('9-great_nef-packed');
    await cdp.eval(`(() => { const g = window.__COE.state.game; const e = g.entities.get(window.__ancresB.a1); if (e) e.packed = false; return true; })()`);
  }
  if (AN.a2) {
    await camOn(AN.a2.x, AN.a2.z, 26, 0.55, Math.PI * 0.25); await shot('10-mother_caravan-vue');
    await camOn(AN.a2.x, AN.a2.z, 14, 0.5, Math.PI * 0.4); await shot('11-mother_caravan-close');
  }

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 8)) console.log('  ', JSON.stringify(e).slice(0, 250));
} finally {
  await cdp.close();
}
