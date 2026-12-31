// Debug ciblé : échecs qol « ligne de murs » (phase 2e/3). Rejoue la séquence
// murs de qol.mjs avec instrumentation : rects de TOUTES les lignes du menu B,
// visibilité viewport, elementFromPoint aux coordonnées de clic (quel élément
// DOM capte réellement le clic), scroll de la ligne palissade si besoin.
// Usage : node tools/cdp-scripts/dbg-walls.mjs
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

  // sélection ouvrier + ouverture menu B (comme qol)
  await cdp.eval(`(() => {
    const s = window.__COE.state;
    const w = [...s.game.entities.values()].find(e => e.type === 'unit' && e.owner === 1 && window.__COE.debug.unitDef(s.game, e).tags.includes('worker'));
    s.input.selection = new Set([w.id]);
    s.input._selectionChanged();
    return w.id;
  })()`);
  await cdp.eval(`(() => { window.__COE.buildMenu.open(); return true; })()`);
  await cdp.sleep(300);

  // Inventaire des lignes : index, id, rect, visible viewport, elementFromPoint au centre
  const inv = await cdp.eval(`(() => {
    const bm = window.__COE.buildMenu;
    const rows = [...document.querySelectorAll('.build-menu-row')];
    const out = rows.map((row, i) => {
      const r = row.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const el = document.elementFromPoint(cx, cy);
      return {
        i, id: bm.entries[i] ? bm.entries[i].def.id : '?',
        top: Math.round(r.top), bottom: Math.round(r.bottom),
        inViewport: r.top >= 0 && r.bottom <= innerHeight,
        hit: el ? (el.className || el.id || el.tagName) : 'null',
        hitSelf: el === row || row.contains(el),
      };
    });
    return JSON.stringify({ vw: innerWidth, vh: innerHeight, n: rows.length, rows: out });
  })()`);
  const data = JSON.parse(inv);
  console.log('viewport', data.vw + 'x' + data.vh, 'lignes:', data.n);
  for (const r of data.rows) {
    console.log(`  [${r.i}] ${r.id} top=${r.top} bottom=${r.bottom} inVp=${r.inViewport} hit=${r.hitSelf ? 'SELF' : r.hit}`);
  }
  const wall = data.rows.find(r => r.id === 'palisade');
  console.log('palissade:', JSON.stringify(wall));

  // Si la palissade est hors viewport : scroll la liste puis re-mesure
  if (wall && !wall.inViewport) {
    const after = await cdp.eval(`(() => {
      const bm = window.__COE.buildMenu;
      const i = bm.entries.findIndex(e => e.def.id === 'palisade');
      const row = document.querySelectorAll('.build-menu-row')[i];
      row.scrollIntoView({ block: 'center' });
      const r = row.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const el = document.elementFromPoint(cx, cy);
      return JSON.stringify({ i, cx: Math.round(cx), cy: Math.round(cy),
        top: Math.round(r.top), bottom: Math.round(r.bottom),
        hit: el ? (el.className || el.id || el.tagName) : 'null',
        hitSelf: el === row || row.contains(el) });
    })()`);
    console.log('après scrollIntoView:', after);
    const a = JSON.parse(after);
    await cdp.click(a.cx, a.cy);
    await cdp.sleep(250);
    const st = await cdp.eval(`(() => ({
      placement: window.__COE.state.input.placementDefId,
      menuClosed: document.getElementById('build-menu').classList.contains('hidden'),
    }))()`);
    console.log('après clic palissade (scrollé):', JSON.stringify(st));
    await cdp.eval(`(() => { window.__COE.state.input.cancelPlacement && window.__COE.state.input.cancelPlacement(); return true; })()`).catch(() => {});
    await pressEscape();
  }

  async function pressEscape() {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.sleep(150);
  }

  // Segment de murs : coordonnées écran + elementFromPoint (comme qol)
  const line = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game, dbg = window.__COE.debug;
    const anchor = dbg.findAnchor(g, 1);
    const def = g.factions[g.players[1].factionId].buildings.find(b => b.id === 'palisade');
    for (let dz = -14; dz <= 14; dz += 2) {
      const x = anchor.x + 18, z0 = anchor.z + dz;
      let ok = true; const pts = [];
      for (let i = 0; i < 6; i++) {
        const z = z0 + i * 2;
        const c = dbg.snapToTile(g.map, x, z);
        if (!dbg.buildingTilesFree(g, def, c.x, c.z)) { ok = false; break; }
        pts.push(c);
      }
      if (ok) {
        const a = s.entities.projectToScreen(pts[0].x, s.terrain.altitudeAt(pts[0].x, pts[0].z) + 0.5, pts[0].z);
        const b = s.entities.projectToScreen(pts[5].x, s.terrain.altitudeAt(pts[5].x, pts[5].z) + 0.5, pts[5].z);
        if (a.visible && b.visible) {
          const elA = document.elementFromPoint(a.x, a.y);
          const elB = document.elementFromPoint(b.x, b.y);
          return JSON.stringify({ ax: Math.round(a.x), ay: Math.round(a.y), bx: Math.round(b.x), by: Math.round(b.y),
            hitA: elA ? (elA.id || elA.className || elA.tagName) : 'null',
            hitB: elB ? (elB.id || elB.className || elB.tagName) : 'null',
            hudBottom: document.getElementById('bottom-bar').getBoundingClientRect().top });
        }
      }
    }
    return null;
  })()`);
  console.log('segment:', line);

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  console.log('dbg-walls OK — erreurs console:', errors.length);
} finally {
  cdp.close();
}
