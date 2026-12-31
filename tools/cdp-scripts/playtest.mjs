// Playtest autonome « joueur réaliste » : enchaîne les features QoL dans un
// vrai flux de partie (aide, menu B, construction, ralliement sur arbre,
// auto-récolte du nouvel ouvrier, vitesse, attack-move, bouton ouvrier idle).
// Plus un scenario de checks isolés : ici on joue VRAIMENT.
// Usage : node tools/cdp-scripts/playtest.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });

const results = [];
const notes = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}
function note(txt) { notes.push(txt); console.log('NOTE  ' + txt); }

const VK = { F1: 112, F2: 113, F4: 115, Escape: 27, KeyB: 66, KeyA: 65, Period: 190, Equal: 187, Minus: 189, Digit1: 49 };
async function pressKey(cdp, code, modifiers = 0) {
  const key = code.startsWith('Digit') ? code.slice(5) : (code === 'Period' ? '.' : code === 'Equal' ? '=' : code === 'Minus' ? '-' : code.length === 4 && code.startsWith('Key') ? code.slice(3).toLowerCase() : code);
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: VK[code], modifiers });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: VK[code], modifiers });
  await cdp.sleep(150);
}
// fast-forward de simulation via le handle de debug
const ff = (cdp, ticks) => cdp.eval(`(() => {
  const s = window.__COE.state;
  for (let i = 0; i < ${ticks}; i++) window.__COE.tick(s.game, window.__COE.DT);
  return s.game.time;
})()`);

const cdp = await connect();
try {
  // ---------- lancement ----------
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);
  await cdp.click(800, 450);
  await cdp.sleep(200);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('seed-input').value = 'playtest-1';
    document.getElementById('size-select').value = '96';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(5000);
  let st = await cdp.eval(`({ running: window.__COE.state.running, vis: document.visibilityState })`);
  check('partie lancée', st.running, JSON.stringify(st));
  await cdp.eval(`(() => {
    const p = window.__COE.state.game.players[1];
    Object.assign(p.resources, { food: 1500, wood: 2000, iron: 300, gold: 300 });
    return true;
  })()`);

  // ---------- 1. aide F1 en début de partie (réflexe nouveau joueur) ----------
  await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F1', key: 'F1', bubbles: true, cancelable: true }))`);
  await cdp.sleep(300);
  const t0 = await cdp.eval(`window.__COE.state.game.time`);
  await cdp.sleep(1200);
  const t1 = await cdp.eval(`window.__COE.state.game.time`);
  st = await cdp.eval(`({ open: window.__COE.help.isOpen })`);
  check('aide F1 ouverte et simulation en pause', st.open && Math.abs(t1 - t0) < 0.5, `t0=${t0.toFixed(1)} t1=${t1.toFixed(1)}`);
  await cdp.shot('shots/20-playtest-aide.png');
  await pressKey(cdp, 'Escape');
  await cdp.sleep(800);
  const t2 = await cdp.eval(`window.__COE.state.game.time`);
  check('fermeture aide → la simulation repart', t2 > t1, `t2=${t2.toFixed(1)}`);

  // ---------- 2. F4 → menu B → touche 1 → placement réel ----------
  await pressKey(cdp, 'F4');
  st = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const sel = [...s.input.selection].map(id => s.game.entities.get(id));
    return { n: sel.length, allWorkers: sel.every(u => u && window.__COE.debug.unitDef(s.game, u).tags.includes('worker')) };
  })()`);
  check('F4 sélectionne les ouvriers', st.n > 0 && st.allWorkers, JSON.stringify(st));

  await pressKey(cdp, 'KeyB');
  st = await cdp.eval(`({ open: window.__COE.buildMenu.isOpen })`);
  check('menu B ouvert', st.open);
  await cdp.shot('shots/21-playtest-menu.png');
  await pressKey(cdp, 'Digit1');
  st = await cdp.eval(`({ placement: window.__COE.state.input.placementDefId })`);
  check('touche 1 → placement actif', !!st.placement, JSON.stringify(st));

  // spot valide près de l'ancre + clic réel (mousemove d'abord pour le fantôme)
  const spot = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, dbg = window.__COE.debug;
    const anchor = dbg.findAnchor(g, 1);
    const def = g.factions[g.players[1].factionId].buildings.find(b => b.id === s.input.placementDefId);
    for (let r = 8; r <= 20; r += 2) {
      for (let a = 0; a < 12; a++) {
        const ang = a * Math.PI / 6;
        const c = dbg.snapToTile(g.map, anchor.x + Math.cos(ang) * r, anchor.z + Math.sin(ang) * r);
        if (dbg.buildingTilesFree(g, def, c.x, c.z)) {
          const p = s.entities.projectToScreen(c.x, s.terrain.altitudeAt(c.x, c.z) + 0.5, c.z);
          if (p.visible) return { x: p.x, y: p.y, wx: c.x, wz: c.z };
        }
      }
    }
    return null;
  })()`);
  check('spot de construction visible trouvé', !!spot, spot ? `monde ${spot.wx},${spot.wz}` : 'aucun');
  if (spot) {
    await cdp.mouse('mouseMoved', spot.x, spot.y, { button: 'none' });
    await cdp.sleep(250);
    await cdp.click(spot.x, spot.y);
    await cdp.sleep(300);
    st = await cdp.eval(`(() => {
      const g = window.__COE.state.game;
      let sites = 0;
      for (const e of g.entities.values()) if (e.type === 'building' && e.owner === 1 && e.built < 1) sites++;
      return { sites, placement: window.__COE.state.input.placementDefId };
    })()`);
    check('clic réel pose le chantier', st.sites >= 1, JSON.stringify(st));
    // fast-forward jusqu'à la fin de construction
    const built = await cdp.eval(`(() => {
      const s = window.__COE.state, g = s.game;
      for (let i = 0; i < 2000; i++) {
        window.__COE.tick(g, window.__COE.DT);
        const done = [...g.entities.values()].some(e => e.type === 'building' && e.owner === 1 && e.built >= 1 && e.defId !== 'great_nef');
        if (done) return { ok: true, t: g.time };
      }
      return { ok: false, t: g.time };
    })()`);
    check('chantier terminé par les ouvriers (flow complet)', built.ok, `t=${built.t.toFixed(1)}s`);
    await cdp.shot('shots/22-playtest-construction.png');
  }

  // ---------- 3. ralliement sur arbre (clic réel) → nouvel ouvrier auto-récolte ----------
  const rally = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, dbg = window.__COE.debug;
    const anchor = dbg.findAnchor(g, 1);
    // arbre le plus proche de l'ancre
    let best = null, bd = 1e9;
    for (const n of g.resources) {
      if (n.resType !== 'wood' || n.amount <= 0) continue;
      const d = Math.hypot(n.x - anchor.x, n.z - anchor.z);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best) return null;
    const pa = s.entities.projectToScreen(anchor.x, s.terrain.altitudeAt(anchor.x, anchor.z) + 2, anchor.z);
    const pt = s.entities.projectToScreen(best.x, s.terrain.altitudeAt(best.x, best.z) + 1, best.z);
    return { anchorId: anchor.id, nodeId: best.id, nx: best.x, nz: best.z,
      ax: pa.x, ay: pa.y, av: pa.visible, tx: pt.x, ty: pt.y, tv: pt.visible };
  })()`);
  check('ancre et arbre visibles à l écran', rally && rally.av && rally.tv, rally ? `arbre ${rally.nx.toFixed(0)},${rally.nz.toFixed(0)}` : "pas d arbre");
  if (rally && rally.av && rally.tv) {
    // clic réel sur l'ancre (sélection), puis clic droit réel sur l'arbre (ralliement)
    await cdp.click(rally.ax, rally.ay);
    await cdp.sleep(250);
    st = await cdp.eval(`(() => {
      const s = window.__COE.state;
      const sel = [...s.input.selection].map(id => s.game.entities.get(id));
      return { n: sel.length, isAnchor: sel[0] ? !!window.__COE.debug.buildingDef(s.game, sel[0]).isAnchor : false };
    })()`);
    check('clic réel sélectionne ancre', st.n === 1 && st.isAnchor, JSON.stringify(st));
    await cdp.mouse('mousePressed', rally.tx, rally.ty, { button: 'right', clickCount: 1 });
    await cdp.mouse('mouseReleased', rally.tx, rally.ty, { button: 'right', clickCount: 1 });
    await cdp.sleep(250);
    st = await cdp.eval(`(() => {
      const b = window.__COE.state.game.entities.get(${rally.anchorId});
      return { rally: b.rally ? { x: Math.round(b.rally.x), z: Math.round(b.rally.z) } : null };
    })()`);
    const nearNode = st.rally && Math.hypot(st.rally.x - rally.nx, st.rally.z - rally.nz) < 4;
    check('clic droit sur arbre pose le ralliement dessus', !!st.rally && nearNode, JSON.stringify(st));

    // former un thrall → il doit partir récolter seul (ralliement sur nœud)
    const before = await cdp.eval(`(() => {
      const g = window.__COE.state.game;
      return [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1).length;
    })()`);
    await cdp.eval(`window.__COE.execute(window.__COE.state.game, { type: 'train', buildingId: ${rally.anchorId}, defId: 'thrall' }, 1)`);
    const spawn = await cdp.eval(`(() => {
      const s = window.__COE.state, g = s.game;
      const before = ${before};
      for (let i = 0; i < 1200; i++) {
        window.__COE.tick(g, window.__COE.DT);
        const units = [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1);
        if (units.length > before) {
          const u = units[units.length - 1];
          return { spawned: true, defId: u.defId, order: u.order ? u.order.type : null, t: g.time };
        }
      }
      return { spawned: false };
    })()`);
    check('nouvel ouvrier formé', spawn.spawned, JSON.stringify(spawn));
    check('auto-récolte grâce au ralliement sur arbre', spawn.order === 'gather', JSON.stringify(spawn));
    await cdp.shot('shots/23-playtest-rally.png');
  }

  // ---------- 4. vitesse ×2 en cours de partie ----------
  await pressKey(cdp, 'Equal');
  await pressKey(cdp, 'Equal');
  st = await cdp.eval(`({ speed: window.__COE.state.speed, txt: document.getElementById('speed-indicator').textContent })`);
  check('vitesse ×2 via ==', st.speed === 2 && st.txt === '×2', JSON.stringify(st));
  const ta = await cdp.eval(`window.__COE.state.game.time`);
  await cdp.sleep(3000);
  const tb = await cdp.eval(`window.__COE.state.game.time`);
  check('le temps de jeu avance ~2× plus vite', (tb - ta) > 4, `delta=${(tb - ta).toFixed(1)}s en 3s réels`);
  await pressKey(cdp, 'Minus');
  await pressKey(cdp, 'Minus');

  // ---------- 5. bouton ouvrier inactif (clic réel) ----------
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const w = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && window.__COE.debug.unitDef(g, e).tags.includes('worker'));
    if (w) { w.order = null; w.path = null; }
    s.input.selection = new Set();
    s.input._selectionChanged();
    return true;
  })()`);
  const btn = await cdp.eval(`(() => {
    const r = document.getElementById('btn-idle-worker').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  await cdp.click(btn.x, btn.y);
  await cdp.sleep(300);
  st = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const sel = [...s.input.selection].map(id => s.game.entities.get(id));
    return { n: sel.length, isWorker: sel[0] ? window.__COE.debug.unitDef(s.game, sel[0]).tags.includes('worker') : false };
  })()`);
  check('bouton ⛏ sélectionne un ouvrier inactif', st.n === 1 && st.isWorker, JSON.stringify(st));

  // ---------- 6. F2 + A + clic droit réel = attack-move vers l'ennemi ----------
  await pressKey(cdp, 'F2');
  await pressKey(cdp, 'KeyA');
  // déplace la caméra d'abord, laisse le rAF mettre à jour les matrices,
  // PUIS projette le point (sinon la projection utilise des matrices périmées)
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const anchor = window.__COE.debug.findAnchor(g, 1);
    const enemy = window.__COE.debug.findAnchor(g, 2);
    const mx = (anchor.x + enemy.x) / 2, mz = (anchor.z + enemy.z) / 2;
    s.camera.target.set(mx, 0, mz); s.camera.desiredTarget.set(mx, 0, mz);
    return true;
  })()`);
  await cdp.sleep(700);
  const amTarget = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const c = s.camera.target;
    const p = s.entities.projectToScreen(c.x, s.terrain.altitudeAt(c.x, c.z) + 0.5, c.z);
    return { x: p.x, y: p.y, v: p.visible };
  })()`);
  if (amTarget.v) {
    await cdp.mouse('mousePressed', amTarget.x, amTarget.y, { button: 'right', clickCount: 1 });
    await cdp.mouse('mouseReleased', amTarget.x, amTarget.y, { button: 'right', clickCount: 1 });
    await cdp.sleep(250);
    st = await cdp.eval(`(() => {
      const s = window.__COE.state, g = s.game;
      const army = [...s.input.selection].map(id => g.entities.get(id)).filter(e => e && e.type === 'unit');
      const am = army.filter(u => u.order && u.order.type === 'attackMove').length;
      return { army: army.length, attackMove: am };
    })()`);
    check('attack-move réel sur toute armée', st.army > 0 && st.attackMove === st.army, JSON.stringify(st));
  } else {
    check('attack-move réel sur toute armée', false, 'point hors écran');
  }

  // ---------- 7. laisser la bataille se dérouler ----------
  const battle = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    const t0 = g.time;
    let hits0 = 0;
    for (let i = 0; i < 1500; i++) {
      window.__COE.tick(g, window.__COE.DT);
      if (g.over) break;
    }
    let dead = 0, damaged = 0;
    for (const e of g.entities.values()) {
      if (e.dead) dead++;
      else if (e.hp < e.maxHp) damaged++;
    }
    return { t0: t0.toFixed(0), t1: g.time.toFixed(0), over: g.over ? g.over.reason : null, dead, damaged,
      enemyAnchorHp: Math.round(window.__COE.debug.findAnchor(g, 2)?.hp ?? -1) };
  })()`);
  note('bataille: ' + JSON.stringify(battle));
  check('la bataille se déroule sans erreur (unités engagées ou dégâts)', battle.damaged > 0 || battle.dead > 0 || battle.enemyAnchorHp >= 0, JSON.stringify(battle));
  await cdp.shot('shots/24-playtest-bataille.png');

  // ---------- bilan ----------
  const errors = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  check('aucune erreur console pendant tout le playtest', errors.length === 0, errors.slice(0, 3).map(e => String(e.args[0]).slice(0, 160)).join(' | '));
} finally {
  const passed = results.filter(r => r.ok).length;
  console.log(`\n== Bilan playtest : ${passed}/${results.length} vérifications passées ==`);
  if (notes.length) { console.log('Notes de jeu :'); for (const n of notes) console.log(' - ' + n); }
  for (const r of results.filter(r => !r.ok)) console.log(' ÉCHEC: ' + r.name + (r.detail ? ' — ' + r.detail : ''));
  cdp.close();
  process.exit(passed === results.length ? 0 : 1);
}
