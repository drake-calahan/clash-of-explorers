// Partie complète CDP : victoire par destruction de l'Ancrage adverse + défaite.
// Usage : node tools/cdp-scripts/fullgame.mjs
import { connect } from '../cdp.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
await mkdir('shots', { recursive: true });
const cdp = await connect();
const log = (...a) => console.log(...a);

async function startGame(player, enemy, seed) {
  await cdp.eval(`(() => {
    document.querySelector('.faction-card[data-faction="${player}"]').click();
    document.getElementById('enemy-select').value = '${enemy}';
    document.getElementById('seed-input').value = '${seed}';
    document.getElementById('size-select').value = '96';
    document.getElementById('btn-start').click();
    return true;
  })()`);
  await cdp.sleep(3500);
}

try {
  await cdp.navigate(BASE);
  await cdp.sleep(3500);

  // ============ PARTIE 1 : VICTOIRE (perles vs empire) ============
  log('== partie 1 : perles vs empire — victoire ==');
  await startGame('desert', 'empire', 'fullgame-1');

  // laisse l'IA se développer 60 s
  await cdp.eval(`(() => {
    const s = window.__COE.state; const g = s.game;
    for (let i = 0; i < 600; i++) { s.entities.snapshotPositions(); window.__COE.tick(g, 0.1); }
    g.events.length = 0;
    return g.time.toFixed(1);
  })()`);

  // le joueur lève une armée d'Immortels + Djinn près de l'ancre ennemie et attaque
  const battle = await cdp.eval(`(() => {
    const s = window.__COE.state; const g = s.game;
    const D = window.__COE.debug;
    const enemyAnchor = D.findAnchor(g, 2);
    if (!enemyAnchor) return { error: 'pas d ancre ennemie' };
    const p = g.players[1];
    p.resources.food = 2000; p.resources.wood = 2000; p.resources.iron = 500; p.resources.gold = 500;
    // armée de test : 6 immortels + 2 djinns + 1 satrap, déployés à 25 m de l'ancre ennemie
    const army = [];
    const defs = [['immortal', 6], ['djinn', 2], ['satrap', 1]];
    let k = 0;
    for (const [defId, count] of defs) {
      const def = D.defOf(g, 'desert', defId);
      for (let i = 0; i < count; i++) {
        const ang = (k / 9) * Math.PI * 2;
        const u = D.makeUnit(g, 1, 'desert', def, enemyAnchor.x + Math.cos(ang) * 25, enemyAnchor.z + Math.sin(ang) * 25);
        army.push(u.id); k++;
      }
    }
    const r = window.__COE.execute(g, { type: 'attackMove', unitIds: army, x: enemyAnchor.x, z: enemyAnchor.z }, 1);
    // fast-forward jusqu'à la fin (max 240 s sim)
    let combat = 0, deaths = 0;
    for (let i = 0; i < 2400; i++) {
      s.entities.snapshotPositions();
      window.__COE.tick(g, 0.1);
      for (const ev of g.events) {
        if (ev.type === 'hit' || ev.type === 'shot' || ev.type === 'swing') combat++;
        if (ev.type === 'death') deaths++;
      }
      g.events.length = 0;
      if (g.over) break;
    }
    return {
      attackOk: r.ok, time: g.time.toFixed(1), over: g.over, combat, deaths,
      enemyAnchorHp: enemyAnchor.hp !== undefined ? Math.round(enemyAnchor.hp) : 'détruite',
      playerArmyAlive: army.filter(id => g.entities.get(id) && !g.entities.get(id).dead).length,
    };
  })()`);
  log('bataille:', JSON.stringify(battle, null, 1));
  await cdp.sleep(2500);
  await cdp.shot('shots/30-victory.png');

  const endState = await cdp.eval(`(() => ({
    endVisible: !document.getElementById('end-screen').classList.contains('hidden'),
    title: document.getElementById('end-title').textContent,
    subtitle: document.getElementById('end-subtitle').textContent,
    stats: document.getElementById('end-stats').textContent.replace(/\\s+/g, ' ').trim(),
  }))()`);
  log('écran de fin:', JSON.stringify(endState, null, 1));

  // ============ PARTIE 2 : DÉFAITE (retour menu puis nouvelle partie) ============
  log('== partie 2 : défaite ==');
  await cdp.eval(`document.getElementById('btn-menu').click()`);
  await cdp.sleep(1500);
  await startGame('vikings', 'kingdom', 'fullgame-2');
  const defeat = await cdp.eval(`(() => {
    const s = window.__COE.state; const g = s.game;
    const D = window.__COE.debug;
    const anchor = D.findAnchor(g, 1);
    D.applyDamage(g, anchor, 999999, null, {});
    return { over: g.over };
  })()`);
  log('défaite forcée:', JSON.stringify(defeat));
  await cdp.sleep(2000);
  const endState2 = await cdp.eval(`(() => ({
    endVisible: !document.getElementById('end-screen').classList.contains('hidden'),
    title: document.getElementById('end-title').textContent,
    cls: document.getElementById('end-title').className,
  }))()`);
  log('écran de fin 2:', JSON.stringify(endState2));
  await cdp.shot('shots/31-defeat.png');

  // ============ console ============
  const errors = cdp.console.filter(m => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
  log('== console ==');
  log('total:', cdp.console.length, 'erreurs:', errors.length);
  for (const m of errors.slice(0, 10)) log('  ', m.type, JSON.stringify(m.args).slice(0, 300));
} finally {
  cdp.close();
}
