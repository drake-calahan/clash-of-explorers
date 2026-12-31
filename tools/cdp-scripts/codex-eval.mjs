// Évaluation visuelle de l'édition Codex (V7) — hors dépôt canonique.
// Serveur Codex attendu sur http://127.0.0.1:47842/ (GAME_URL surchargeable).
// Usage : GAME_URL=http://127.0.0.1:47842/ node tools/cdp-scripts/codex-eval.mjs [prefixe]
import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47842/';
const PREFIX = process.argv[2] || 'codex';

const cdp = await connect();
const ev = async (js, label) => {
  try { return await cdp.eval(js); }
  catch (e) { console.log('EVAL FAIL', label || '', String(e.message || e).slice(0, 200)); return null; }
};
const shot = async (label) => {
  await cdp.shot(`shots/${PREFIX}-${label}.png`, { timeoutMs: 90000 });
  console.log('shot', label);
};
const clickUnit = async (name) => ev(`(() => {
  const btns = [...document.querySelectorAll('#arsenal #catalog button')];
  const b = btns.find(x => x.textContent.trim() === ${JSON.stringify(name)});
  if (!b) return 'ABSENT:' + btns.map(x => x.textContent.trim()).join('|');
  b.click(); return 'ok';
})()`, 'clickUnit ' + name);
const house = async (fac) => {
  await ev(`(() => { const h = document.querySelector('#arsenal #house'); h.value = '${fac}'; h.dispatchEvent(new Event('change')); return h.value; })()`, 'house');
  await cdp.sleep(1200);
};

try {
  await cdp.navigate(BASE);
  await cdp.send('Page.bringToFront');
  // Attendre le boot (menu + images chargées)
  let ready = false;
  for (let i = 0; i < 40 && !ready; i++) {
    await cdp.sleep(1000);
    ready = await ev(`(() => {
      const v = document.getElementById('vault');
      const l = document.getElementById('loading');
      return !!v && (!l || l.classList.contains('hidden') || getComputedStyle(l).display === 'none');
    })()`, 'boot');
  }
  console.log('boot ready:', ready);
  await cdp.sleep(3000); // laisser les images/textures se charger

  // ---- Arsenal 3D ----
  await ev(`document.getElementById('vault').click()`, 'open vault');
  await cdp.sleep(2500);
  const dlgOpen = await ev(`!!document.querySelector('dialog#arsenal[open]')`, 'dlg open');
  console.log('arsenal open:', dlgOpen);
  // Figer la rotation pour des captures stables
  await ev(`(() => { const r = document.querySelector('#arsenal #rotate'); if (r.classList.contains('picked')) r.click(); return r.className; })()`, 'freeze rotation');
  await cdp.sleep(400);

  // Vikings : Huskarl
  await house('vikings');
  console.log('huskarl:', await clickUnit('Huskarl'));
  await cdp.sleep(1500);
  await shot('1-huskarl-idle');
  await ev(`document.querySelector('#arsenal #motion').click()`, 'marche on');
  await cdp.sleep(1600);
  await shot('2-huskarl-marche');
  await ev(`document.querySelector('#arsenal #motion').click()`, 'marche off');
  await ev(`document.querySelector('#arsenal #strike').click()`, 'strike');
  await cdp.sleep(280);
  await shot('3-huskarl-attaque');

  // Berserkr (double hache, alternance)
  console.log('berserkr:', await clickUnit('Berserkr'));
  await cdp.sleep(1500);
  await shot('4-berserkr-idle');
  await ev(`document.querySelector('#arsenal #strike').click()`, 'strike');
  await cdp.sleep(280);
  await shot('5-berserkr-attaque');

  // Pierrier léger (engin : cordage, nacelle, pierre, roues)
  console.log('pierrier:', await clickUnit('Pierrier léger'));
  await cdp.sleep(1500);
  await shot('6-pierrier-idle');
  await ev(`document.querySelector('#arsenal #strike').click()`, 'strike');
  await cdp.sleep(350);
  await shot('7-pierrier-tir');

  // Kingdom : Grand archer (cycle de tir complet)
  await house('kingdom');
  console.log('archer:', await clickUnit('Grand archer (longbow)'));
  await cdp.sleep(1500);
  await shot('8-grand-archer-idle');
  await ev(`document.querySelector('#arsenal #strike').click()`, 'strike');
  await cdp.sleep(300);
  await shot('9-grand-archer-armement');
  await ev(`document.querySelector('#arsenal #strike').click()`, 'strike2');
  await cdp.sleep(450);
  await shot('10-grand-archer-lâcher');

  // Chevalier lourd (monture)
  console.log('chevalier:', await clickUnit('Chevalier lourd'));
  await cdp.sleep(1500);
  await shot('11-chevalier-lourd-idle');
  await ev(`document.querySelector('#arsenal #motion').click()`, 'marche on');
  await cdp.sleep(1600);
  await shot('12-chevalier-lourd-galop');
  await ev(`document.querySelector('#arsenal #motion').click()`, 'marche off');

  // Empire : Garde Impériale
  await house('empire');
  console.log('garde:', await clickUnit('Garde Impériale'));
  await cdp.sleep(1500);
  await shot('13-garde-imperiale-idle');
  await ev(`document.querySelector('#arsenal #strike').click()`, 'strike');
  await cdp.sleep(280);
  await shot('14-garde-imperiale-attaque');

  // ---- Bataille du gué (mode 1) ----
  await ev(`document.querySelector('#arsenal #leave-vault').click()`, 'leave vault');
  await cdp.sleep(800);
  await ev(`(() => {
    document.querySelector('.faction-card[data-faction="vikings"]').click();
    document.getElementById('enemy-select').value = 'empire';
    document.getElementById('size-select').value = '1';
    document.getElementById('size-select').dispatchEvent(new Event('change'));
    document.getElementById('btn-start').click();
    return true;
  })()`, 'start battle');
  await cdp.sleep(9000); // déploiement + engagement auto après 5 s
  await shot('15-bataille-gue-wide');
  await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', code: 'KeyC', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', code: 'KeyC', bubbles: true }));`, 'cinema C');
  await cdp.sleep(2500);
  await shot('16-bataille-cinema');
  await cdp.sleep(4000);
  await shot('17-bataille-cinema-2');

  const errs = cdp.console.filter(m => m.type === 'EXCEPTION' || m.type === 'error' || m.type === 'log-error');
  console.log('CONSOLE ERRORS:', errs.length);
  for (const e of errs.slice(0, 8)) console.log('  ', JSON.stringify(e).slice(0, 250));
} finally {
  await cdp.close();
}
