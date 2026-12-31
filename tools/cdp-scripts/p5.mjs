// Scénario phase 5 — preuve visuelle : stèles/Convergence + formations + fin.
// Jeu en PAUSE + ticks manuels via __COE.tick (déterministe, pas de dérive
// temps réel). Usage : node tools/cdp-scripts/p5.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const PREFIX = process.argv[2] || 'p5';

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

  // Setup : pause + IA off + fog off + messages cachés
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    s.paused = true;
    g.players[2].isAI = false;
    g.fog.explored.fill(1); g.fog.visible.fill(1); g.fogTimer = 1e9;
    s.terrain.updateFog(g);
    const msg = document.getElementById('messages');
    if (msg) msg.innerHTML = '';
    window.__ff = (seconds) => { const n = Math.round(seconds / window.__COE.DT); for (let i = 0; i < n; i++) window.__COE.tick(g, window.__COE.DT); return g.time; };
    window.__put = (fac, id, owner, x, z) => {
      const d = window.__COE.debug.defOf(g, fac, id);
      return window.__COE.debug.makeUnit(g, owner, fac, d, x, z).id;
    };
    return 'ok t=' + g.time.toFixed(1);
  })()`);

  const shot = async (label) => {
    const t = await cdp.eval('window.__COE.state.game.time.toFixed(1)');
    await cdp.shot(`shots/${PREFIX}-${label}-t${t}.png`, { timeoutMs: 90000 });
    console.log('shot', label, 't=' + t);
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
    await cdp.sleep(700);
  };
  const ff = async (sec) => cdp.eval(`window.__ff(${sec})`);

  // 1) Stèle inerte (avant 480 s) — calage déterministe sur t=479 quel que
  // soit le temps écoulé avant la pause (le jeu tourne ~3-4 s avant le setup).
  await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    window.__ff(Math.max(0, 479 - g.time));
    return g.time.toFixed(1);
  })()`);
  await camOn(121, 121, 22, 0.5, Math.PI * 0.25);
  await shot('1-stele-inerte');

  // 2) Éveil à 480 s
  await ff(2);
  await shot('2-stele-eveillée');

  // 3) Jauges en cours : 2 levy J1 sur la stèle centrale, 2 conscrits J2 au nord
  await cdp.eval(`(() => {
    window.__u = [];
    window.__u.push(window.__put('kingdom', 'levy', 1, 119, 121));
    window.__u.push(window.__put('kingdom', 'levy', 1, 123, 121));
    window.__u.push(window.__put('empire', 'conscript', 2, 119, 53));
    window.__u.push(window.__put('empire', 'conscript', 2, 123, 53));
    return window.__u.length;
  })()`);
  await ff(5);
  await camOn(121, 121, 20, 0.5, Math.PI * 0.25);
  await shot('3a-jauge-centrale');
  await camOn(121, 53, 20, 0.5, Math.PI * 0.25);
  await shot('3b-jauge-nord');

  // 4) Captures : centrale → J1, nord → J2 (11 s au total depuis la pose)
  await ff(6);
  await camOn(121, 121, 20, 0.5, Math.PI * 0.25);
  await shot('4-centrale-capturée-J1');
  await camOn(121, 53, 20, 0.5, Math.PI * 0.25);
  await shot('5-nord-capturée-J2');

  // 5) Contestation : 2 levy J1 arrivent sur la stèle nord (owner J2)
  await cdp.eval(`(() => {
    window.__u.push(window.__put('kingdom', 'levy', 1, 119, 53));
    window.__u.push(window.__put('kingdom', 'levy', 1, 123, 53));
    return window.__u.length;
  })()`);
  await ff(1);
  await shot('6-nord-contestée');

  // 6) Formation ligne puis dispersion sur 6 unités dans une zone dégagée
  await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    // ramasser 6 unités J1 près de (100,100) : les 4 levy + 2 nouvelles
    window.__u.push(window.__put('kingdom', 'levy', 1, 98, 98));
    window.__u.push(window.__put('kingdom', 'levy', 1, 102, 98));
    const ids = window.__u.filter(id => { const e = g.entities.get(id); return e && e.owner === 1; }).slice(0, 6);
    window.__grp = ids;
    const r = window.__COE.execute(g, { type: 'formation', unitIds: ids, formationId: 'line', x: 100, z: 100, facing: 0 }, 1);
    return JSON.stringify(r);
  })()`);
  await ff(4);
  await camOn(100, 100, 18, 0.5, Math.PI * 0.25);
  await shot('7-formation-ligne');
  await cdp.eval(`(() => {
    const g = window.__COE.state.game;
    return JSON.stringify(window.__COE.execute(g, { type: 'formation', unitIds: window.__grp, formationId: 'dispersion', x: 100, z: 100, facing: 0 }, 1));
  })()`);
  await ff(4);
  await shot('8-formation-dispersion');

  // 7) Alerte Convergence 180 s : J1 doit tenir 2 points actifs (owner === 1,
  // non contesté, non en neutralisation — la présence n'est requise que pour
  // faire bouger la jauge, pas pour le rendement). Nord : tuer les conscrits
  // J2, poser une présence J1 fraîche (les levy d'origine ont pu recevoir des
  // ordres de formation), puis laisser la jauge faire −10 → 0 (perte J2) →
  // +10 (capture J1), soit ~20 s.
  await cdp.eval(`(() => {
    const g = window.__COE.state.game, D = window.__COE.debug;
    for (const id of window.__u) {
      const e = g.entities.get(id);
      if (e && e.owner === 2) D.applyDamage(g, e, 99999, null, {});
    }
    window.__put('kingdom', 'levy', 1, 119, 53);
    window.__put('kingdom', 'levy', 1, 123, 53);
    window.__put('kingdom', 'levy', 1, 119, 121);
    window.__put('kingdom', 'levy', 1, 123, 121);
    return 'conscrits tués + présences posées';
  })()`);
  // Capture du nord par tranches de 5 s (max 40 s), journal de la jauge à chaque tranche
  let nordPret = false;
  for (let i = 0; i < 8 && !nordPret; i++) {
    await ff(5);
    const st = JSON.parse(await cdp.eval(`JSON.stringify(window.__COE.state.game.convergence.steles.map(s => ({ g: +s.gauge.toFixed(1), o: s.owner, c: s.contested, n: s.neutralizing })))`));
    console.log('steles:', JSON.stringify(st));
    nordPret = st[0].o === 1;
  }
  // Vérification des conditions de rendement : 2 points actifs pour J1
  const verif = JSON.parse(await cdp.eval(`(() => {
    const c = window.__COE.state.game.convergence;
    const actifs = c.steles.filter(s => s.owner === 1 && !s.contested && !s.neutralizing).length;
    return JSON.stringify({ actifsJ1: actifs, seconds: c.seconds, alertes: c.alerts });
  })()`));
  console.log('VERIF avant alerte:', JSON.stringify(verif));
  if (verif.actifsJ1 < 2) console.log('ECHEC PRECONDITION : moins de 2 points actifs J1');
  // Compteur forcé à 179.5 s : avec 2 points actifs il franchit 180 au tick
  // suivant → convergence_alert. Journal pour prouver l'accumulation réelle.
  await cdp.eval(`(() => { const g = window.__COE.state.game; g.convergence.seconds[1] = 179.5; return true; })()`);
  await ff(1);
  const alerte = JSON.parse(await cdp.eval(`(() => {
    const c = window.__COE.state.game.convergence;
    return JSON.stringify({ seconds1: +c.seconds[1].toFixed(2), alertes1: c.alerts[1] });
  })()`));
  console.log('ALERTE:', JSON.stringify(alerte));
  await camOn(121, 121, 26, 0.55, Math.PI * 0.25);
  await shot('9-alerte-convergence-180');

  // 8) Victoire par Convergence : compteur à 239.95 puis ticks — avec 2 points
  // actifs il franchit 240 → convergenceVictory → game.over (fin de tick).
  await cdp.eval(`(() => { const g = window.__COE.state.game; g.convergence.seconds[1] = 239.95; return true; })()`);
  await ff(0.5);
  await cdp.sleep(1500); // laisser onGameOver afficher l'écran de fin
  const over = await cdp.eval(`JSON.stringify(window.__COE.state.game.over)`);
  console.log('GAME OVER:', over);
  await shot('10-ecran-victoire-convergence');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 8)) console.log('  ', JSON.stringify(e).slice(0, 250));
} finally {
  await cdp.close();
}
