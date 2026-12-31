// Scenario CDP QoL : vérifie la passe « jouabilité » dans un vrai Chrome.
// Aide F1 (onglets, codex, options), menu B (touches 1-9), ligne de murs par
// glisser, file d'ordres Maj+clic droit, ouvrier inactif (.), F2/F4, vitesse
// -/=, clic droit minimap, infobulle de survol, ralliement, réparation,
// bannière d'alerte cliquable. Captures dans shots/.
// Usage : node tools/cdp-scripts/qol.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

// touche clavier complète (rawKeyDown + keyUp) avec code DOM + VK Windows
const VK = { F1: 112, F2: 113, F4: 115, Escape: 27, KeyB: 66, Period: 190, Equal: 187, Minus: 189, Digit1: 49, Digit2: 50, Digit3: 51, Digit4: 52, Digit5: 53, Digit6: 54, Digit7: 55, Digit8: 56, Digit9: 57 };
async function pressKey(cdp, code, modifiers = 0) {
  const key = code.startsWith('Digit') ? code.slice(5) : (code === 'Period' ? '.' : code === 'Equal' ? '=' : code === 'Minus' ? '-' : code);
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: VK[code], modifiers });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: VK[code], modifiers });
  await cdp.sleep(120);
}
const SHIFT = 8;

const cdp = await connect();
try {
  // ---------- boot + partie ----------
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  await cdp.sleep(4000);
  // vrai clic sur le canvas : focus renderer + vérif que le clic sélectionne sans erreur
  await cdp.click(800, 450);
  await cdp.sleep(300);
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('seed-input').value = 'qol-cdp-1';
    document.getElementById('size-select').value = '96';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(5000);
  const boot = await cdp.eval(`(() => {
    const s = window.__COE.state;
    return { running: s.running, hasGame: !!s.game, help: !!s.help, buildMenu: !!s.buildMenu, tips: !!s.tips };
  })()`);
  check('partie lancée avec modules QoL', boot.running && boot.hasGame && boot.help && boot.buildMenu && boot.tips, JSON.stringify(boot));

  // ressources pour les tests de construction
  await cdp.eval(`(() => {
    const p = window.__COE.state.game.players[1];
    Object.assign(p.resources, { food: 2000, wood: 3000, iron: 500, gold: 500, ironOre: 100, goldOre: 100 });
    return true;
  })()`);

  // ---------- F1 : overlay d'aide ----------
  // Note : en CDP, la vraie touche F1 est interceptée par Chrome (raccourci
  // navigateur « aide ») avant d'atteindre la page — particularité de
  // l'environnement de test, pas du jeu. On valide donc le câblage avec un
  // KeyboardEvent synthétique (même code 'F1'), et on tentera la vraie touche
  // en fin de scenario à titre informatif.
  await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F1', key: 'F1', bubbles: true, cancelable: true }))`);
  await cdp.sleep(250);
  let st = await cdp.eval(`(() => ({
    visible: !document.getElementById('help-overlay').classList.contains('hidden'),
    open: window.__COE.help.isOpen,
    tab: window.__COE.help.tab,
  }))()`);
  check('F1 ouvre l\'aide (onglet Règles) — event synthétique', st.visible && st.open && st.tab === 'regles', JSON.stringify(st));
  await cdp.shot('shots/10-qol-aide-regles.png');

  // onglet Codex + recherche
  await cdp.eval(`document.querySelector('#help-tabs button[data-tab="codex"]').click()`);
  await cdp.sleep(300);
  const codex = await cdp.eval(`(() => ({
    entries: document.querySelectorAll('.codex-entry').length,
    hasSearch: !!document.getElementById('codex-search'),
    hasFactionSelect: !!document.getElementById('codex-faction'),
  }))()`);
  check('Codex liste unités & bâtiments', codex.entries >= 20 && codex.hasSearch && codex.hasFactionSelect, JSON.stringify(codex));
  await cdp.eval(`(() => {
    const s = document.getElementById('codex-search');
    s.value = 'huskarl';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await cdp.sleep(300);
  const search = await cdp.eval(`(() => ({
    entries: document.querySelectorAll('.codex-entry').length,
    names: [...document.querySelectorAll('.codex-name')].map(e => e.textContent.trim().slice(0, 30)),
  }))()`);
  check('recherche codex « huskarl » filtre', search.entries >= 1 && search.entries <= 3 && search.names.some(n => /huskarl/i.test(n)), JSON.stringify(search));
  await cdp.shot('shots/11-qol-aide-codex.png');

  // onglet Options : toggle auto-affectation persisté
  await cdp.eval(`document.querySelector('#help-tabs button[data-tab="options"]').click()`);
  await cdp.sleep(200);
  await cdp.eval(`(() => {
    const c = document.getElementById('opt-autoassign');
    c.checked = false;
    c.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await cdp.sleep(200);
  const opt = await cdp.eval(`(() => ({
    saved: JSON.parse(localStorage.getItem('coe_settings') || '{}').autoAssignWorkers,
    game: window.__COE.state.game.settings.autoAssignWorkers,
  }))()`);
  check('option auto-affectation persistée (localStorage + game)', opt.saved === false && opt.game === false, JSON.stringify(opt));
  // restaurer
  await cdp.eval(`(() => {
    const c = document.getElementById('opt-autoassign');
    c.checked = true;
    c.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await cdp.shot('shots/12-qol-aide-options.png');

  // Échap ferme l'aide
  await pressKey(cdp, 'Escape');
  st = await cdp.eval(`({ visible: !document.getElementById('help-overlay').classList.contains('hidden') })`);
  check('Échap ferme l\'aide', !st.visible);

  // ---------- B : menu de construction modal ----------
  // sélectionne un ouvrier (via le handle de debug, le clic réel est testé ailleurs)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    const w = [...s.game.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && window.__COE.debug.unitDef(s.game, e).tags.includes('worker'));
    s.input.selection = new Set([w.id]);
    s.input._selectionChanged();
    return w.id;
  })()`);
  await pressKey(cdp, 'KeyB');
  st = await cdp.eval(`(() => ({
    visible: !document.getElementById('build-menu').classList.contains('hidden'),
    rows: document.querySelectorAll('.build-menu-row').length,
    open: window.__COE.buildMenu.isOpen,
  }))()`);
  check('B ouvre le menu de construction', st.visible && st.open && st.rows >= 8, JSON.stringify(st));
  await cdp.shot('shots/13-qol-menu-b.png');

  // touche 1 = premier bâtiment
  await pressKey(cdp, 'Digit1');
  st = await cdp.eval(`(() => ({
    menuClosed: document.getElementById('build-menu').classList.contains('hidden'),
    placement: window.__COE.state.input.placementDefId,
    firstEntry: window.__COE.buildMenu.entries[0] ? window.__COE.buildMenu.entries[0].def.id : null,
  }))()`);
  check('touche 1 choisit le 1er bâtiment (placement actif)', st.menuClosed && st.placement && st.placement === st.firstEntry, JSON.stringify(st));
  await pressKey(cdp, 'Escape'); // annule le placement

  // ---------- ligne de murs par glisser ----------
  // choisit la palissade dans le menu B par un vrai clic sur sa ligne
  // (les touches 1-9 ne couvrent que les 9 premières entrées)
  const wallRow = await cdp.eval(`(() => {
    const bm = window.__COE.buildMenu;
    bm.open();
    const i = bm.entries.findIndex(e => (e.def.tags || []).includes('wall'));
    if (i < 0) { bm.close(); return null; }
    const row = document.querySelectorAll('.build-menu-row')[i];
    // La ligne peut être hors de la zone scrollée du menu (panel max-height
    // 80vh) : son rect déborde alors sous le panel et un clic CDP tomberait sur
    // le backdrop. Un utilisateur scroll avant de cliquer — le test fait pareil.
    row.scrollIntoView({ block: 'center' });
    const r = row.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const el = document.elementFromPoint(cx, cy);
    return { i, cx, cy, name: bm.entries[i].def.name,
      hitSelf: !!el && (el === row || row.contains(el)) };
  })()`);
  check('palissade présente dans le menu B', !!wallRow && wallRow.hitSelf, wallRow ? wallRow.name + ' (index ' + wallRow.i + (wallRow.hitSelf ? '' : ', HORS ZONE CLICKABLE') + ')' : 'absente');
  if (wallRow) {
    await cdp.click(wallRow.cx, wallRow.cy);
    await cdp.sleep(200);
    st = await cdp.eval(`(() => ({
      placement: window.__COE.state.input.placementDefId,
      menuClosed: document.getElementById('build-menu').classList.contains('hidden'),
    }))()`);
    check('clic sur la ligne palissade = placement actif', st.placement === 'palisade' && st.menuClosed, JSON.stringify(st));
  }

  // deux points écran valides pour la ligne (tuiles libres à l'est de l'ancre)
  const lineWorld = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const dbg = window.__COE.debug;
    const anchor = dbg.findAnchor(g, 1);
    const def = g.factions[g.players[1].factionId].buildings.find(b => b.id === 'palisade');
    // cherche un segment vertical de 6 tuiles libres à l'est de l'ancre
    for (let dz = -14; dz <= 14; dz += 2) {
      const x = anchor.x + 18, z0 = anchor.z + dz;
      let ok = true;
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const z = z0 + i * 2;
        const c = dbg.snapToTile(g.map, x, z);
        if (!dbg.buildingTilesFree(g, def, c.x, c.z)) { ok = false; break; }
        pts.push(c);
      }
      if (ok) {
        // Recentre la caméra sur le segment (un joueur cadre sa zone avant de
        // tracer) : sans cela les points projetés peuvent tomber sous le HUD
        // et les clics CDP frapperaient l'interface au lieu du monde.
        const mx = (pts[0].x + pts[5].x) / 2, mz = (pts[0].z + pts[5].z) / 2;
        s.camera.desiredTarget.set(mx, 0, mz); s.camera.target.set(mx, 0, mz);
        s.camera.desiredDistance = 40; s.camera.distance = 40;
        s.camera.desiredPitch = 0.95; s.camera.pitch = 0.95;
        window.__qolLineWorld = { pts, wood0: g.players[1].resources.wood };
        return true;
      }
    }
    return null;
  })()`);
  // Étape 2 : après un sleep (le renderer met à jour les matrices caméra),
  // projette les extrémités et vérifie que les clics ne tombent pas sur le HUD.
  let line = null;
  if (lineWorld) {
    await cdp.sleep(400);
    line = await cdp.eval(`(() => {
      const s = window.__COE.state;
      const { pts, wood0 } = window.__qolLineWorld;
      const a = s.entities.projectToScreen(pts[0].x, s.terrain.altitudeAt(pts[0].x, pts[0].z) + 0.5, pts[0].z);
      const b = s.entities.projectToScreen(pts[5].x, s.terrain.altitudeAt(pts[5].x, pts[5].z) + 0.5, pts[5].z);
      if (!a.visible || !b.visible) return null;
      const elA = document.elementFromPoint(a.x, a.y);
      const elB = document.elementFromPoint(b.x, b.y);
      const inHud = (el) => !!el && !!el.closest && !!el.closest('#hud');
      return { ax: a.x, ay: a.y, bx: b.x, by: b.y, n: pts.length, wood0,
        hitA: elA ? (elA.id || elA.className || elA.tagName) : 'null',
        hitB: elB ? (elB.id || elB.className || elB.tagName) : 'null',
        clearA: !inHud(elA), clearB: !inHud(elB) };
    })()`);
  }
  check('segment de 6 tuiles libres trouvé à l\'écran', !!line && line.clearA && line.clearB,
    line ? `n=${line.n} hitA=${line.hitA} hitB=${line.hitB}` : 'aucun');

  if (line) {
    // glisser réel : pressed -> moves -> released
    await cdp.mouse('mousePressed', line.ax, line.ay, { button: 'left', clickCount: 1 });
    for (let i = 1; i <= 6; i++) {
      const x = line.ax + (line.bx - line.ax) * i / 6;
      const y = line.ay + (line.by - line.ay) * i / 6;
      await cdp.mouse('mouseMoved', x, y, { button: 'left' });
      await cdp.sleep(60);
    }
    const midDrag = await cdp.eval(`(() => ({
      lineDrag: !!window.__COE.state.input.lineDrag,
      ghosts: window.__COE.state.input.lineGhosts.filter(g => g.visible).length,
      hint: document.getElementById('placement-hint').textContent,
    }))()`);
    check('glisser affiche les fantômes de la ligne', midDrag.lineDrag && midDrag.ghosts >= 4, JSON.stringify(midDrag));
    await cdp.shot('shots/14-qol-murs-glisser.png');
    await cdp.mouse('mouseReleased', line.bx, line.by, { button: 'left', clickCount: 1 });
    await cdp.sleep(400);
    const after = await cdp.eval(`(() => {
      const g = window.__COE.state.game;
      let walls = 0;
      for (const e of g.entities.values()) {
        if (e.type === 'building' && e.owner === 1 && e.defId === 'palisade') walls++;
      }
      return { walls, wood: g.players[1].resources.wood, placement: window.__COE.state.input.placementDefId };
    })()`);
    check('ligne de murs construite (bâtiments + bois débité)',
      after.walls >= 4 && after.wood < line.wood0 && after.placement === null,
      JSON.stringify(after) + ` wood0=${line.wood0}`);
    await cdp.shot('shots/15-qol-murs-poses.png');
  }

  // ---------- file d'ordres Maj + clic droit ----------
  // Recentre d'abord la caméra sur la zone des ordres : le test « murs "
  // précédent l'a déplacée à l'est de l'ancre, et les points à l'ouest
  // projetteraient hors champ. Étape 1 : sélection + cadrage.
  const q = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const u = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && e.defId === 'bondir');
    s.input.selection = new Set([u.id]);
    s.input._selectionChanged();
    const dbg = window.__COE.debug;
    const anchor = dbg.findAnchor(g, 1);
    s.camera.desiredTarget.set(anchor.x - 16, 0, anchor.z); s.camera.target.set(anchor.x - 16, 0, anchor.z);
    s.camera.desiredDistance = 40; s.camera.distance = 40;
    s.camera.desiredPitch = 0.95; s.camera.pitch = 0.95;
    window.__qolQ = { uid: u.id, ax: anchor.x, az: anchor.z };
    return true;
  })()`);
  await cdp.sleep(400); // matrices caméra à jour côté renderer
  // Étape 2 : projette les deux points au sol à l'ouest de l'ancre
  const qp = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const { uid, ax, az } = window.__qolQ;
    const p1 = s.entities.projectToScreen(ax - 16, s.terrain.altitudeAt(ax - 16, az - 8) + 0.5, az - 8);
    const p2 = s.entities.projectToScreen(ax - 16, s.terrain.altitudeAt(ax - 16, az + 8) + 0.5, az + 8);
    return { uid, p1: { x: p1.x, y: p1.y, v: p1.visible }, p2: { x: p2.x, y: p2.y, v: p2.visible } };
  })()`);
  if (qp.p1.v && qp.p2.v) {
    await cdp.mouse('mousePressed', qp.p1.x, qp.p1.y, { button: 'right', clickCount: 1 });
    await cdp.mouse('mouseReleased', qp.p1.x, qp.p1.y, { button: 'right', clickCount: 1 });
    await cdp.sleep(150);
    await cdp.mouse('mousePressed', qp.p2.x, qp.p2.y, { button: 'right', clickCount: 1, modifiers: SHIFT });
    await cdp.mouse('mouseReleased', qp.p2.x, qp.p2.y, { button: 'right', clickCount: 1, modifiers: SHIFT });
    await cdp.sleep(150);
    const qs = await cdp.eval(`(() => {
      const u = window.__COE.state.game.entities.get(${qp.uid});
      return { queue: u.orderQueue.length, order: u.order ? u.order.type : null };
    })()`);
    check('Maj+clic droit empile un 2e ordre', qs.queue === 1 && qs.order === 'move', JSON.stringify(qs));
  } else {
    check('Maj+clic droit empile un 2e ordre', false, 'points hors écran');
  }

  // ---------- touche . : ouvrier inactif ----------
  const idle = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    // rend 2 ouvriers inactifs pour le test
    const ws = [...g.entities.values()].filter(e => e.type === 'unit' && e.owner === 1 && window.__COE.debug.unitDef(g, e).tags.includes('worker'));
    for (const w of ws.slice(0, 2)) { w.order = null; w.path = null; }
    s.input.selection = new Set();
    s.input._selectionChanged();
    return ws.length;
  })()`);
  await pressKey(cdp, 'Period');
  const idleSel = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const sel = [...s.input.selection].map(id => s.game.entities.get(id));
    const u = sel[0];
    return {
      n: sel.length,
      isWorker: u ? window.__COE.debug.unitDef(s.game, u).tags.includes('worker') : false,
      idle: u ? !u.order : false,
      camDist: u ? Math.hypot(s.camera.target.x - u.x, s.camera.target.z - u.z) : -1,
    };
  })()`);
  check('touche . sélectionne un ouvrier inactif et centre la caméra',
    idleSel.n === 1 && idleSel.isWorker && idleSel.idle && idleSel.camDist < 30, JSON.stringify(idleSel));

  // ---------- F2 / F4 ----------
  await pressKey(cdp, 'F2');
  const f2 = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    let army = 0;
    for (const e of g.entities.values()) {
      if (e.type === 'unit' && e.owner === 1 && !e.dead && !window.__COE.debug.unitDef(g, e).tags.includes('worker')) army++;
    }
    return { sel: s.input.selection.size, army };
  })()`);
  check('F2 sélectionne toute l\'armée', f2.sel === f2.army && f2.army > 0, JSON.stringify(f2));
  await pressKey(cdp, 'F4');
  const f4 = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    let workers = 0;
    for (const e of g.entities.values()) {
      if (e.type === 'unit' && e.owner === 1 && !e.dead && window.__COE.debug.unitDef(g, e).tags.includes('worker')) workers++;
    }
    return { sel: s.input.selection.size, workers };
  })()`);
  check('F4 sélectionne tous les ouvriers', f4.sel === f4.workers && f4.workers > 0, JSON.stringify(f4));

  // ---------- vitesse - / = ----------
  await pressKey(cdp, 'Equal');
  let sp = await cdp.eval(`({ speed: window.__COE.state.speed, txt: document.getElementById('speed-indicator').textContent })`);
  check('= accélère (×1.5)', sp.speed === 1.5 && sp.txt === '×1.5', JSON.stringify(sp));
  await pressKey(cdp, 'Minus');
  sp = await cdp.eval(`({ speed: window.__COE.state.speed, txt: document.getElementById('speed-indicator').textContent })`);
  check('- ralentit (×1)', sp.speed === 1 && sp.txt === '×1', JSON.stringify(sp));

  // ---------- clic droit minimap = ordre ----------
  const mm = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const u = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && e.defId === 'bondir');
    s.input.selection = new Set([u.id]);
    s.input._selectionChanged();
    const r = document.getElementById('minimap').getBoundingClientRect();
    return { uid: u.id, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  })()`);
  await cdp.mouse('mousePressed', mm.cx, mm.cy, { button: 'right', clickCount: 1 });
  await cdp.mouse('mouseReleased', mm.cx, mm.cy, { button: 'right', clickCount: 1 });
  await cdp.sleep(200);
  const mmOrder = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const u = s.game.entities.get(${mm.uid});
    const g = s.game;
    const cx = g.map.w * g.map.tileSize / 2, cz = g.map.h * g.map.tileSize / 2;
    return {
      order: u.order ? u.order.type : null,
      dist: u.order && u.order.x !== undefined ? Math.hypot(u.order.x - cx, u.order.z - cz) : -1,
    };
  })()`);
  check('clic droit minimap donne un ordre de déplacement', mmOrder.order === 'move' && mmOrder.dist >= 0 && mmOrder.dist < 60, JSON.stringify(mmOrder));

  // ---------- infobulle de survol ----------
  const hv = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const anchor = window.__COE.debug.findAnchor(g, 1);
    const p = s.entities.projectToScreen(anchor.x, s.terrain.altitudeAt(anchor.x, anchor.z) + 2, anchor.z);
    return { x: p.x, y: p.y, v: p.visible, name: window.__COE.debug.buildingDef(g, anchor).name };
  })()`);
  if (hv.v) {
    await cdp.mouse('mouseMoved', hv.x, hv.y, { button: 'none' });
    await cdp.sleep(400);
    const tip = await cdp.eval(`(() => ({
      visible: !document.getElementById('hover-tip').classList.contains('hidden'),
      text: document.getElementById('hover-tip').textContent,
    }))()`);
    check('infobulle de survol sur l\'ancre', tip.visible && tip.text.includes(hv.name), JSON.stringify(tip).slice(0, 120));
    await cdp.shot('shots/16-qol-survol.png');
  } else {
    check('infobulle de survol sur l\'ancre', false, 'ancre hors écran');
  }

  // ---------- point de ralliement (bâtiment sélectionné + clic droit) ----------
  const ral = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const anchor = window.__COE.debug.findAnchor(g, 1);
    s.input.selection = new Set([anchor.id]);
    s.input._selectionChanged();
    const x = anchor.x - 10, z = anchor.z - 10;
    const p = s.entities.projectToScreen(x, s.terrain.altitudeAt(x, z) + 0.5, z);
    return { bid: anchor.id, x: p.x, y: p.y, v: p.visible, wx: x, wz: z };
  })()`);
  if (ral.v) {
    await cdp.mouse('mousePressed', ral.x, ral.y, { button: 'right', clickCount: 1 });
    await cdp.mouse('mouseReleased', ral.x, ral.y, { button: 'right', clickCount: 1 });
    await cdp.sleep(200);
    const rs = await cdp.eval(`(() => {
      const b = window.__COE.state.game.entities.get(${ral.bid});
      return { rally: b.rally ? { x: Math.round(b.rally.x), z: Math.round(b.rally.z) } : null };
    })()`);
    check('clic droit avec bâtiment sélectionné = point de ralliement',
      rs.rally && Math.abs(rs.rally.x - Math.round(ral.wx)) <= 2 && Math.abs(rs.rally.z - Math.round(ral.wz)) <= 2,
      JSON.stringify(rs));
  } else {
    check('clic droit avec bâtiment sélectionné = point de ralliement', false, 'point hors écran');
  }

  // ---------- réparation (clic droit sur bâtiment endommagé) ----------
  const rep = await cdp.eval(`(() => {
    const s = window.__COE.state;
    const g = s.game;
    const dbg = window.__COE.debug;
    const anchor = dbg.findAnchor(g, 1);
    dbg.applyDamage(g, anchor, 400, null);
    const w = [...g.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && dbg.unitDef(g, e).tags.includes('worker') && !e.order);
    s.input.selection = new Set([w.id]);
    s.input._selectionChanged();
    const p = s.entities.projectToScreen(anchor.x, s.terrain.altitudeAt(anchor.x, anchor.z) + 2, anchor.z);
    return { wid: w.id, aid: anchor.id, x: p.x, y: p.y, v: p.visible, hp: anchor.hp };
  })()`);
  if (rep.v) {
    await cdp.mouse('mousePressed', rep.x, rep.y, { button: 'right', clickCount: 1 });
    await cdp.mouse('mouseReleased', rep.x, rep.y, { button: 'right', clickCount: 1 });
    await cdp.sleep(200);
    const rs = await cdp.eval(`(() => {
      const u = window.__COE.state.game.entities.get(${rep.wid});
      return { order: u.order ? u.order.type : null, target: u.order ? u.order.targetId : null };
    })()`);
    check('clic droit sur bâtiment endommagé = réparation', rs.order === 'repair' && rs.target === rep.aid, JSON.stringify(rs));
  } else {
    check('clic droit sur bâtiment endommagé = réparation', false, 'ancre hors écran');
  }

  // ---------- bannière d'alerte cliquable ----------
  await cdp.eval(`window.__COE.hud.setAlert('🚨 Test alerte QoL', 10, 100, 100)`);
  await cdp.sleep(150);
  await cdp.eval(`document.getElementById('alert-banner').click()`);
  await cdp.sleep(300);
  const alert = await cdp.eval(`(() => {
    // centerOn agit sur desiredTarget immédiatement (target lerpe ensuite)
    const t = window.__COE.state.camera.desiredTarget;
    return { x: Math.round(t.x), z: Math.round(t.z) };
  })()`);
  check('clic sur la bannière d\'alerte centre la caméra', Math.abs(alert.x - 100) < 25 && Math.abs(alert.z - 100) < 25, JSON.stringify(alert));

  // ---------- Bilan ----------
  const errors = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  check('aucune erreur console', errors.length === 0, errors.slice(0, 3).map(e => String(e.args[0]).slice(0, 160)).join(' | '));
} finally {
  const passed = results.filter(r => r.ok).length;
  console.log(`\n== Bilan QoL : ${passed}/${results.length} vérifications passées ==`);
  if (passed < results.length) {
    console.log('Échecs :');
    for (const r of results.filter(r => !r.ok)) console.log(' - ' + r.name + (r.detail ? ' — ' + r.detail : ''));
  }
  cdp.close();
  process.exit(passed === results.length ? 0 : 1);
}
