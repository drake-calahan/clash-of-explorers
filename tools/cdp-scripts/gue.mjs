// ============================================================================
// SCÉNARIO ÉTALON « BATAILLE DU GUÉ » — scène reproductible de 20 secondes
// Mandat 00-MANDAT §2 « scène étalon de 20 secondes » — chantier phase 2e.
// Seul fichier de ce chantier : tools/cdp-scripts/gue.mjs.
//
// Usage (réservé à l'intégrateur, Chrome piloté en CDP sur serveur de build) :
//   node tools/cdp-scripts/gue.mjs
// Env : GAME_URL (défaut http://127.0.0.1:47822/), CDP_PORT (défaut 9333).
//
// BUT
//   Scène étalon documentée et reproductible de la bataille du gué central de
//   la carte M1 « Le Gué des Trois Lunes » (trois_lunes) : royaume (joueur 1,
//   humain) vs empire (joueur 2, IA), 10 unités contre 8 — approche, traversée
//   du gué, contact, mêlée, ordre de repli. Sert de référence de capture pour
//   les revues (art, terrain, combat, UI).
//
// REPRODUCTIBILITÉ
//   - Graine fixe : 'gue-etalon-1', saisie dans le champ seed du menu AVANT le
//     clic sur « Prendre la Passe » (champ disabled sur M1 mais .value lu par
//     btn-start). game.rng en dérive (createGame) : tirages de combat, facing
//     initial et shuffle de vague IA déterministes.
//   - Positions initiales exactes (mètres ; centre de case = (index+0.5)×2 m,
//     tileMeters=2) :
//       Royaume (owner 1, rive ouest, x 88-97 / z 110-124) :
//         6 heavy_knight : (89,111) (93,111) (97,111) (89,115) (93,115) (97,115)
//         4 longbowman  : (89,120) (93,120) (89,124) (93,124)
//       Empire (owner 2, rive est, x 138-145 / z 108-130) :
//         6 conscript   : (139,110) (144,110) (139,115) (144,115) (139,120) (144,120)
//         2 fire_lancer : (141,108) (141,130)
//     Géométrie M1 vérifiée (data/maps/trois_lunes.json + src/core/mapM1.js) :
//     rivière nord-sud sur x 115-127 m ; le gué central (cases 'G') couvre
//     z 109-137 m, centré sur (121,121) — pile sur la stèle centrale (60,60).
//     Toutes les positions ci-dessus sont sur terrain franchissable : seuls
//     'X' (roche) et 'W' (eau profonde) bloquent (CHAR_MAP de mapM1.js) ; aucun
//     site de ressource bloquant ne chevauche ces zones.
//   - Ordres (via __COE.execute, émis juste après la capture t0) :
//       chevaliers  attackMove -> (148,121)  traversée est du gué     player 1
//       archers     move       -> (104,121)  appui rive ouest        player 1
//       empire      attackMove -> (128,121)  rencontre au gué        player 2
//     Repli (après la capture +13 s) : survivants royaume move -> (95,121).
//   - Caméra fixée à chaque vue (target snap + desiredDistance/Pitch/Yaw) :
//       yaw = PI×0.25 partout (défaut RTSCamera, repris explicitement pour être
//       indépendant de l'état caméra précédent) ;
//       t0 « lignes » : centre gué (121,121), distance 75, pitch 0.95 ;
//       vues rapprochées : centroïde des unités du scénario vivantes (2 camps),
//       distance 18-22, pitch 0.45 ;
//       vues tactiques : même centroïde, distance 48, pitch 0.95.
//       (limites caméra : distance 14-150, pitch 0.35-1.35 — toutes nos valeurs
//       sont dedans, src/render/camera.js.)
//   - Captures : shots/gue-t<TICK>-<vue>.png avec TICK = Math.round(game.time)
//     lu dans un eval IMMÉDIATEMENT avant le shot — horodatage de la sim réel,
//     jamais du wall-clock. Résolution : PNG plein viewport, c.-à-d. la taille
//     de la fenêtre Chrome du run (loggée « [viewport] » en début de script) ;
//     pour figer une résolution, lancer Chrome avec p. ex. --window-size=1600,900.
//
// CORRESPONDANCE AVEC LES TEMPS DU MANDAT — repères de réalisation UNIQUEMENT,
//   JAMAIS des modifications de la simulation : le script ne touche ni au pas
//   fixe 10 Hz (DT=0.1), ni aux règles, ni à la vitesse de partie. Les sleeps
//   sont du wall-clock approximatif ; seul game.time (lu dans les logs et les
//   noms de fichiers) fait foi. Repères en ticks sim : tick ≈ round(t×10).
//     Phase mandat      Repère wall (après les ordres)   Capture (vue)
//     0-4 s  approche   t0 (juste avant les ordres)     lignes         (fixe gué, 75/0.95)
//                       +2,5 s                          approche-close (centroïde, 20/0.45)
//     4-8 s  traversée  +4 s                            traversee-close (centroïde, 20/0.45)
//                       +6 s                            contact-close   (centroïde, 18/0.45)
//     8-12 s contact    +9 s                            contact-tac     (centroïde, 48/0.95)
//     12-20 s mêlée     +13 s                           melee-tac       (centroïde, 48/0.95)
//            + repli    ~+17 s (ordre de repli vers ~+14 s, puis capture) repli-tac       (centroïde, 48/0.95)
//
// BROUILLARD DE GUERRE (révélé pour les captures — SANS effet sur la sim)
//   Appels prescrits : g.fog.explored.fill(1); g.fog.visible.fill(1);
//   s.terrain.updateFog(g), ré-appliqués avant CHAQUE capture. Le core
//   recalcule game.fog.visible toutes les 0,5 s de sim (tick → game.fogTimer)
//   à partir de la seule vision des unités owner 1 (16-17 m) : sans précaution
//   les unités empire hors de cette vision seraient invisibles à l'écran
//   (src/render/entities.js) dès la capture t0. Or RIEN dans src/core ne LIT
//   game.fog (l'IA l'ignore — vérifié par grep, seul game.js l'écrit) : on
//   repousse donc le recalcul (g.fogTimer = 30) le temps des captures. Effet
//   purement « information joueur 1 / rendu », aucun effet sur les résultats.
//
// LIMITES CONNUES (documentées) :
//   - L'IA empire est NEUTRALISÉE dans ce script (g.players[2].isAI = false au
//     placement, capture-only via le handle de debug) : sans cela updateAttack
//     (tick 2 s, cooldown 30 s) peut lancer UNE vague dès le placement (valeur
//     d'armée 695 ≥ seuil) et ré-ordonner ~70 % de l'armée empire vers l'Ancrage
//     royaume, décalant la mêlée de quelques mètres. L'IA est testée par ses
//     propres suites ; ici on veut une scène reproductible. Pour la réactiver,
//     retirer la ligne « isAI = false » du bloc placement.
//   - La vitesse de partie (state.speed, défaut 1 via settings) est loggée mais
//     NON modifiée : si elle diffère de 1, les repères wall-clock ne
//     correspondent plus aux secondes de sim (seul game.time fait foi).
//   - La désertion (trésor vide) est impossible dans la fenêtre de la scène :
//     elle exige 60 s de famine + 5 s (src/core/sim/economy.js).
//
// ROBUSTESSE
//   - Def introuvable (defOf null) : message « DEF MANQUANTE: … », exit code 1,
//     sortie propre — cdp.close() dans le finally dans tous les cas.
//   - Erreur d'ordre (execute !ok) : loggée « ERREUR:… », le scénario continue
//     (captures quand même utiles), exit code 1 en fin de run.
//   - Toute exception CDP/eval : attrapée, loggée, exit code 1, finally close.
//   - Le script imprime à chaque étape : game.time, unités vivantes par camp
//     (toutes unités + unités du scénario), centroïde des unités du scénario
//     vivantes ; et à la fin le nombre d'erreurs console (types error /
//     EXCEPTION / log-error) avec leurs 300 premiers caractères.
// ============================================================================

import { connect } from '../cdp.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:47822/';
const SEED = 'gue-etalon-1';
const YAW = Math.PI * 0.25; // fixed yaw for every view (reproducibility)
const FORD = { x: 121, z: 121 }; // central ford center, meters (M1 tile 60,60)

const cdp = await connect();
const sleep = (ms) => cdp.sleep(ms);
let hadOrderError = false;

// Read full status from the page: sim time, living units per camp (all units
// and scenario units), centroid of the living scenario units (both camps).
// Falls back to the ford center when no scenario unit is left alive.
async function status(label) {
  const st = await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    if (!g) return { err: 'no game' };
    const G = window.__gue || { all: [] };
    let a1 = 0, a2 = 0, s1 = 0, s2 = 0, cx = 0, cz = 0, n = 0;
    for (const e of g.entities.values()) {
      if (e.type !== 'unit' || e.dead) continue;
      if (e.owner === 1) a1++; else if (e.owner === 2) a2++;
    }
    for (const id of G.all) {
      const u = g.entities.get(id);
      if (!u || u.dead) continue;
      if (u.owner === 1) s1++; else if (u.owner === 2) s2++;
      cx += u.x; cz += u.z; n++;
    }
    if (n > 0) { cx /= n; cz /= n; } else { cx = ${FORD.x}; cz = ${FORD.z}; }
    return { t: g.time, speed: s.speed, seed: g.seed, a1: a1, a2: a2, s1: s1, s2: s2, cx: cx, cz: cz, n: n };
  })()`);
  if (!st || st.err) {
    console.log('[' + label + '] status indisponible: ' + (st && st.err ? st.err : 'eval vide'));
    return null;
  }
  console.log(`[${label}] t=${st.t.toFixed(1)}s speed=${st.speed} seed=${st.seed} | vivantes royaume=${st.a1} empire=${st.a2} | scenario royaume=${st.s1} empire=${st.s2} | centroide=(${st.cx.toFixed(1)},${st.cz.toFixed(1)}) n=${st.n}`);
  return st;
}

// Snap the camera (target + desired) and re-apply the prescribed fog reveal.
// fogTimer is pushed out so the core 0.5 s fog recompute (owner-1 vision only)
// cannot wipe `visible` between the reveal and the screenshot; the core never
// reads game.fog (the AI ignores it), so this is capture-only and sim-neutral.
async function cameraAndReveal(cx, cz, dist, pitch) {
  await cdp.eval(`(() => {
    const s = window.__COE.state, g = s.game;
    if (!g || !s.camera || !s.terrain) return 'not ready';
    s.camera.desiredTarget.set(${cx}, 0, ${cz});
    s.camera.target.set(${cx}, 0, ${cz});
    s.camera.desiredDistance = ${dist};
    s.camera.desiredPitch = ${pitch};
    s.camera.desiredYaw = ${YAW};
    g.fog.explored.fill(1);
    g.fog.visible.fill(1);
    g.fogTimer = 30;
    s.terrain.updateFog(g);
    return 'ok';
  })()`);
}

// Timestamped capture: shots/gue-t<TICK>-<vue>.png, TICK = round(game.time)
// read in an eval immediately before the shot (sim clock, not wall-clock).
async function capture(vue) {
  const t = await cdp.eval('window.__COE.state.game.time');
  const path = `shots/gue-t${Math.round(t)}-${vue}.png`;
  await cdp.shot(path);
  console.log(`[capture] ${path} (game.time=${Number(t).toFixed(2)}s)`);
}

// Main scenario flow. Early « return » statements are clean exits: the finally
// block always closes the CDP socket.
async function run() {
  try {
    // --- 1. boot menu -> kingdom vs empire on M1 (trois_lunes), fixed seed ---
    await cdp.navigate(BASE);
    await cdp.send('Page.bringToFront');
    await sleep(4000);
    const menu = await cdp.eval(`(() => {
      const card = document.querySelector('.faction-card[data-faction="kingdom"]');
      if (!card) return 'ERREUR: carte faction kingdom introuvable (menu pas pret)';
      const enemy = document.getElementById('enemy-select');
      const map = document.getElementById('map-select');
      const seed = document.getElementById('seed-input');
      const start = document.getElementById('btn-start');
      if (!enemy || !map || !seed || !start) return 'ERREUR: champs du menu manquants';
      card.click();
      enemy.value = 'empire';
      map.value = 'trois_lunes';
      seed.value = '${SEED}';
      start.click();
      return 'ok';
    })()`);
    console.log('[menu]', menu);
    if (menu !== 'ok') {
      console.error('[menu] arret propre:', menu);
      process.exitCode = 1;
      return;
    }
    await sleep(5000);
    const vp = await cdp.eval('window.innerWidth + "x" + window.innerHeight');
    console.log('[viewport] resolution de capture:', vp, '(viewport Chrome du run)');

    // --- 2. prescribed fog reveal + place the two lines (exact positions) ---
    const placed = await cdp.eval(`(() => {
      const s = window.__COE.state, g = s.game, D = window.__COE.debug;
      if (!g) return 'ERREUR: pas de game apres start';
      // Prescribed fog reveal (see header) + postpone the core fog recompute.
      g.fog.explored.fill(1);
      g.fog.visible.fill(1);
      g.fogTimer = 30;
      s.terrain.updateFog(g);
      // Étalon 100 % scripté : IA empire neutralisée (capture-only, via le handle
      // de debug — aucune modification de sim). Sans cela updateAttack peut lancer
      // une vague dès le placement et ré-ordonner ~70 % de l'armée empire vers
      // l'Ancrage royaume, décalant la mêlée de quelques mètres (phase wall-clock).
      g.players[2].isAI = false;
      const kKnight = D.defOf(g, 'kingdom', 'heavy_knight');
      const kBow = D.defOf(g, 'kingdom', 'longbowman');
      const eCon = D.defOf(g, 'empire', 'conscript');
      const eFire = D.defOf(g, 'empire', 'fire_lancer');
      if (!kKnight || !kBow || !eCon || !eFire) {
        return 'DEF MANQUANTE: kingdom/heavy_knight=' + (!!kKnight) +
          ' kingdom/longbowman=' + (!!kBow) +
          ' empire/conscript=' + (!!eCon) +
          ' empire/fire_lancer=' + (!!eFire);
      }
      const G = { knights: [], bows: [], cons: [], fires: [], empire: [], all: [] };
      const put = (arr, owner, faction, def, x, z) => {
        const u = D.makeUnit(g, owner, faction, def, x, z);
        arr.push(u.id);
        G.all.push(u.id);
      };
      // Kingdom, west bank (exact positions, see header)
      const KX = [89, 93, 97], KZ = [111, 115];
      for (let i = 0; i < KZ.length; i++) {
        for (let j = 0; j < KX.length; j++) put(G.knights, 1, 'kingdom', kKnight, KX[j], KZ[i]);
      }
      const BX = [89, 93], BZ = [120, 124];
      for (let i = 0; i < BZ.length; i++) {
        for (let j = 0; j < BX.length; j++) put(G.bows, 1, 'kingdom', kBow, BX[j], BZ[i]);
      }
      // Empire, east bank
      const CX = [139, 144], CZ = [110, 115, 120];
      for (let i = 0; i < CZ.length; i++) {
        for (let j = 0; j < CX.length; j++) put(G.cons, 2, 'empire', eCon, CX[j], CZ[i]);
      }
      put(G.fires, 2, 'empire', eFire, 141, 108);
      put(G.fires, 2, 'empire', eFire, 141, 130);
      G.empire = G.cons.concat(G.fires);
      window.__gue = G;
      return 'ok knights=' + G.knights.length + ' bows=' + G.bows.length +
        ' cons=' + G.cons.length + ' fires=' + G.fires.length + ' seed=' + g.seed;
    })()`);
    console.log('[placement]', placed);
    if (typeof placed !== 'string' || placed.slice(0, 3) !== 'ok ') {
      console.error('[placement] arret propre:', placed);
      process.exitCode = 1;
      return; // clean exit: the finally block closes the CDP socket
    }
    await status('placement');

    // --- 3. t0 capture: the two lines facing each other, fixed camera on the ford ---
    await sleep(1200);
    await status('t0-lignes');
    await cameraAndReveal(FORD.x, FORD.z, 75, 0.95);
    await sleep(900);
    await capture('lignes');

    // --- 4. orders, issued right after the t0 capture ---
    const orders = await cdp.eval(`(() => {
      const g = window.__COE.state.game, E = window.__COE.execute, G = window.__gue;
      if (!g || !G) return 'ERREUR: etat absent';
      const fmt = (r) => (r && r.ok === true) ? 'ok' : ('ERREUR:' + (r && r.error ? r.error : JSON.stringify(r)));
      const r1 = E(g, { type: 'attackMove', unitIds: G.knights, x: 148, z: 121 }, 1);
      const r2 = E(g, { type: 'move', unitIds: G.bows, x: 104, z: 121 }, 1);
      const r3 = E(g, { type: 'attackMove', unitIds: G.empire, x: 128, z: 121 }, 2);
      return 'chevaliers(attackMove 148,121)=' + fmt(r1) +
        ' archers(move 104,121)=' + fmt(r2) +
        ' empire(attackMove 128,121)=' + fmt(r3);
    })()`);
    console.log('[ordres]', orders);
    if (typeof orders !== 'string' || orders.indexOf('ERREUR') >= 0) hadOrderError = true;
    await status('ordres');
    const tOrdersWall = Date.now();

    // --- 5. timed captures at +2.5 / +4 / +6 / +9 / +13 s wall after the orders
    // (wall-clock markers only — the sim clock game.time is what gets logged and
    // stamped into the file names). Close views first (18-22 / 0.45), then
    // tactical views (48 / 0.95), all centered on the living-units centroid. ---
    const plan = [
      { vue: 'approche-close',  at: 2500,  dist: 20, pitch: 0.45 }, // mandat 0-4 s approche
      { vue: 'traversee-close', at: 4000,  dist: 20, pitch: 0.45 }, // mandat 4-8 s traversée
      { vue: 'contact-close',   at: 6000,  dist: 18, pitch: 0.45 }, // mandat 4-8 s traversée/contact
      { vue: 'contact-tac',     at: 9000,  dist: 48, pitch: 0.95 }, // mandat 8-12 s contact
      { vue: 'melee-tac',       at: 13000, dist: 48, pitch: 0.95 }, // mandat 12-20 s mêlée
    ];
    for (const step of plan) {
      const wait = (step.at - 800) - (Date.now() - tOrdersWall);
      if (wait > 0) await sleep(wait);
      const st = await status(step.vue);
      if (!st) continue;
      await cameraAndReveal(st.cx, st.cz, step.dist, step.pitch);
      await sleep(700); // let the camera lerp and a few frames render
      await capture(step.vue);
    }

    // --- 6. retreat: surviving kingdom units move to (95,121), final capture ---
    const repli = await cdp.eval(`(() => {
      const g = window.__COE.state.game, E = window.__COE.execute, G = window.__gue;
      if (!g || !G) return 'ERREUR: etat absent';
      const alive = [];
      for (const id of G.all) {
        const u = g.entities.get(id);
        if (u && !u.dead && u.owner === 1) alive.push(id);
      }
      if (alive.length === 0) return 'aucun survivant royaume';
      const r = E(g, { type: 'move', unitIds: alive, x: 95, z: 121 }, 1);
      return 'survivants=' + alive.length + ' move(95,121)=' +
        ((r && r.ok === true) ? 'ok' : ('ERREUR:' + (r && r.error ? r.error : JSON.stringify(r))));
    })()`);
    console.log('[repli]', repli);
    if (typeof repli !== 'string' || repli.indexOf('ERREUR') >= 0) hadOrderError = true;
    await status('repli');
    await sleep(3000);
    const stF = await status('finale');
    if (stF) {
      await cameraAndReveal(stF.cx, stF.cz, 48, 0.95);
      await sleep(700);
      await capture('repli-tac');
    }

    // --- 7. console errors (error / EXCEPTION / log-error), first 300 chars ---
    const errors = cdp.console.filter((m) => m.type === 'error' || m.type === 'EXCEPTION' || m.type === 'log-error');
    console.log('[console] erreurs: ' + errors.length);
    for (const e of errors.slice(0, 10)) {
      console.log('  ' + JSON.stringify(e.args).slice(0, 300));
    }
    if (errors.length > 10) console.log('  ... et ' + (errors.length - 10) + ' autres');
  } catch (e) {
    console.error('[gue] ECHEC:', e && e.message ? e.message : String(e));
    process.exitCode = 1;
  } finally {
    cdp.close();
  }
}

await run();
if (hadOrderError) process.exitCode = 1;
console.log(hadOrderError ? "[gue] termine avec des erreurs d'ordres (voir logs)" : '[gue] termine OK');
