// Debug visuel du gué : vue plongeante + captures avec/sans eau et sans écume.
// Usage : node tools/cdp-scripts/debug-ford.mjs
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
    const s = window.__COE.state, g = s.game;
    g.fog.explored.fill(1); g.fog.visible.fill(1);
    s.terrain.updateFog(g);
    // caméra plongeante au-dessus du gué central
    s.camera.target.set(121, 0, 121);
    s.camera.desiredTarget.set(121, 0, 121);
    s.camera.desiredDistance = 70;
    if (s.camera.desiredPitch !== undefined) s.camera.desiredPitch = 1.35; // ~77°
    if (s.camera.pitch !== undefined) s.camera.pitch = 1.35;
    return Object.keys(s.camera);
  })()`).then(r => console.log('camera keys:', JSON.stringify(r)));
  await cdp.sleep(2500);
  await cdp.shot('shots/dbg-topdown.png');

  // masque l'eau
  await cdp.eval(`(() => { window.__COE.state.terrain.water.visible = false; return true; })()`);
  await cdp.sleep(800);
  await cdp.shot('shots/dbg-nowater.png');

  // remet l'eau, masque le plan d'écume (cherché dans le groupe)
  await cdp.eval(`(() => {
    const t = window.__COE.state.terrain;
    t.water.visible = true;
    let hidden = 0;
    t.group.children.forEach(c => {
      if (c.material && c.material.map && c.material.transparent && c !== t.water && c.geometry && c.geometry.type === 'PlaneGeometry') { c.visible = false; hidden++; }
    });
    return hidden;
  })()`).then(r => console.log('plans masqués (écume?):', JSON.stringify(r)));
  await cdp.sleep(800);
  await cdp.shot('shots/dbg-nofoam.png');

  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION');
  console.log('debug captures OK — erreurs:', errors.length);
} finally {
  cdp.close();
}
