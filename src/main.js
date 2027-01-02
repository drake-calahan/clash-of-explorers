// Point d'entrée : boot, menu, boucle de jeu (pas fixe 10 Hz + interpolation),
// consommation des events de simulation, écran de fin, cycle de vie.

import { loadFactions } from './data.js';
import { createGame, tick, DT } from './core/game.js';
import { execute } from './core/commands.js';
import { unitDef, buildingDef, defOf, dist, findAnchor, makeUnit, applyDamage, buildingTilesFree, snapToTile } from './core/entity.js';
import { altAt, WATER_LEVEL } from './core/mapgen.js';
import { createScene, releaseBattleResources } from './render/scene.js';
import { RTSCamera } from './render/camera.js';
import { createTerrain } from './render/terrain.js';
import { EntityRenderer } from './render/entities.js';
import { ParticleSystem } from './render/effects.js';
import { createImpactEffects } from './render/fx/impacts.js';
import { createSteleMarkers, updateSteleMarkers } from './render/steles.js';
import { HUD } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { HelpOverlay } from './ui/help.js';
import { BuildMenu } from './ui/buildMenu.js';
import { Tips } from './ui/tips.js';
import { EMBLEMS, FACTION_ROLES } from './ui/emblems.js';
import { loadSettings, saveSettings } from './settings.js';
import { InputController } from './input.js';
import { GameAudio, contactMix } from './audio.js';
import { openStudio } from './ui/studio.js';

const SPEEDS = [0.5, 1, 1.5, 2, 3];

const state = {
  inSight: pos=>fogVisibleAt(state.game,pos.x,pos.z),
  factions: null,
  game: null,
  sceneKit: null,
  camera: null,
  terrain: null,
  entities: null,
  particles: null,
  hoofFx: new Map(), // poussière de galop : dernier échantillon par cavalier (render only)
  hud: null,
  minimap: null,
  input: null,
  help: null,
  buildMenu: null,
  tips: null,
  settings: loadSettings(),
  speed: 1,
  audio: new GameAudio(),
  running: false,
  paused: false,
  acc: 0,
  lastFrame: 0,
  rafId: null,
  config: null,
  stats: { trained: 0, lost: 0, killed: 0, built: 0 },
  anchorAlertTimer: 0,
  tipsTimer: 0,
  fogTimer: 0,
  endShown: false,
  selectedFaction: 'vikings',
};

const $ = (id) => document.getElementById(id);

// ---------- boot ----------
import {saveMatch,readMatch,restoreMatch} from './core/checkpoint.js';
import {commandPost,crossings} from './ui/front.js';
const slot='outremer.beta1';
function save(){
  if(!state.game||state.game.over)return;
  const c=state.camera;
  try {
    localStorage.setItem(slot,saveMatch(state.game,state.config,state.stats,state.post?.tacticalCamera() || {x:c.target.x,z:c.target.z,yaw:c.yaw,pitch:c.pitch,distance:c.distance}));
    $('continue').hidden=false;
    state.autoSave=state.game.time+30;
  }catch{state.autoSave=Infinity;state.hud.message('Sauvegarde locale indisponible','error')}
}
window.addEventListener('pagehide',save);
window.addEventListener('keydown',e=>{
  if(e.code==='KeyC' && state.running && !e.repeat && !state.help?.isOpen && !e.ctrlKey) $('follow').click();
});
async function boot() {
  $('loading').textContent='Chargement des civilisations…';
  try {
    const fetchJson = (p) => globalThis.localData?.[p] ? Promise.resolve(globalThis.localData[p]) : fetch(p).then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' sur ' + p);
      return r.json();
    });
    state.factions = await loadFactions(fetchJson);
    $('loading').textContent='Lecture du Gué des Trois Lunes…';
    state.mapData = await fetchJson('data/maps/trois_lunes.json').catch(() => null);
  } catch (err) {
    $('loading').textContent = 'Erreur de chargement des données : ' + err.message;
    console.error(err);
    return;
  }
  state.audio.setMuted(state.settings.muted===true);
  buildMenu();
  if(!state.mapData){
    $('map-select').querySelector('[value="trois_lunes"]').disabled=true;
    $('map-select').value='procgen';
    $('map-select').onchange();
    $('resume-error').textContent='Le Gué est indisponible. Rechargez la page ou jouez en escarmouche procédurale.';
  }
  $('loading').classList.add('hidden');
  $('menu').classList.remove('hidden');
}

function buildMenu() {
  const quality=$('quality');
  if(['high','medium','low'].includes(state.settings.quality))quality.value=state.settings.quality;
  quality.onchange=()=>{state.settings.quality=quality.value;saveSettings(state.settings)};
  const cards = $('faction-cards');
  cards.innerHTML = '';
  for (const f of Object.values(state.factions)) {
    const card = document.createElement('div');
    card.className = 'faction-card' + (f.id === state.selectedFaction ? ' selected' : '');
    card.dataset.faction = f.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', f.id === state.selectedFaction ? 'true' : 'false');
    const fullFacts = [...(f.bonuses || []), ...(f.weaknesses || [])].join(' · ');
    card.title = fullFacts; // accès à la liste complète (plancher ui-ux)
    card.innerHTML = `
      <div class="fc-top">
        <div class="fc-emblem" style="--fc:${f.color};--fa:${f.accent}">${EMBLEMS[f.id] || ''}</div>
        <div class="fc-chips" aria-hidden="true">
          <span style="background:${f.color}"></span><span style="background:${f.accent}"></span>
        </div>
      </div>
      <h3 style="color:${f.accent}">${f.shortName}</h3>
      <div class="fc-short">${f.name}</div>
      <div class="fc-role">${FACTION_ROLES[f.id] || ''}</div>
      <ul class="fc-facts">
        ${(f.bonuses || []).slice(0, 2).map(b => `<li class="pro">${b}</li>`).join('')}
        ${(f.weaknesses || []).slice(0, 1).map(w => `<li class="con">${w}</li>`).join('')}
      </ul>`;
    const select = () => {
      state.selectedFaction = f.id;
      cards.querySelectorAll('.faction-card').forEach(c => {
        const on = c.dataset.faction === f.id;
        c.classList.toggle('selected', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      state.audio.playEvent('click');
    };
    card.onclick = select;
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); }
    };
    cards.appendChild(card);
  }

  const enemySelect = $('enemy-select');
  enemySelect.innerHTML = '';
  const randOpt = document.createElement('option');
  randOpt.value = 'random';
  randOpt.textContent = '🎲 Aléatoire';
  enemySelect.appendChild(randOpt);
  for (const f of Object.values(state.factions)) {
    const o = document.createElement('option');
    o.value = f.id;
    o.textContent = f.shortName;
    enemySelect.appendChild(o);
  }
  enemySelect.value = 'empire';

  $('seed-input').value = '';
  $('seed-input').placeholder = 'aléatoire (ex: outremer-42)';

  const help = $('help-grid');
  help.innerHTML = `
    <div><b>Clic gauche</b> Sélection / glisser = rectangle</div>
    <div><b>Double-clic</b> Tout le même type à l'écran</div>
    <div><b>Clic droit</b> Ordre contextuel (déplacer / attaquer / récolter / assister / réparer)</div>
    <div><b>Maj + clic droit</b> Ajouter l'ordre à la file</div>
    <div><b>A</b> puis clic droit = attaque-déplacement</div>
    <div><b>S</b> Stop · <b>H</b> Tenir position</div>
    <div><b>B</b> Menu construction (touches 1-9) · <b>murs</b> : glisser = ligne</div>
    <div><b>F1</b> Aide en jeu (règles, commandes, codex, options)</div>
    <div><b>.</b> Ouvrier inactif suivant · <b>F2</b> armée · <b>F4</b> ouvriers</div>
    <div><b>Ctrl+1..9</b> Assigner un groupe · <b>1..9</b> Rappeler</div>
    <div><b>Espace</b> Centrer sur l'Ancrage · <b>clic alerte</b> = centrer sur la menace</div>
    <div><b>Clic droit minimap</b> = ordre de déplacement</div>
    <div><b>-</b> / <b>=</b> Vitesse de partie (×0.5 à ×3)</div>
    <div><b>WASD</b> / bords = caméra · <b>Molette</b> zoom</div>
    <div><b>Q</b>/<b>E</b> rotation · <b>Glisser milieu</b> inclinaison</div>
    <div><b>C</b> Suivre une unité · <b>P</b> Pause et sauvegarde locale</div>
    <div><b>Renforts</b> Choisissez la stèle en haut, puis le détachement à droite. Clic droit sur une stèle pour y envoyer la sélection.</div>
    <div><b>M</b> Son · <b>Échap</b> Annuler</div>
    <div><b>Objectif</b> Détruire l'Ancrage adverse ou tenir deux stèles pendant 240 s cumulées sur le Gué des Trois Lunes</div>`;

  try{$('continue').hidden=!localStorage.getItem(slot)}catch{}
  $('continue').onclick=()=>{
    try {
      const file=readMatch(localStorage.getItem(slot));
      startGame(file.config,file);
    }catch(err){$('resume-error').textContent='Impossible de reprendre. '+err.message;}
  };
  $('btn-studio').onclick = () => {
    try { openStudio(state.factions); }
    catch {
      $('om02')?.remove();
      $('resume-error').textContent='Atelier indisponible. Vérifiez WebGL et l’accélération graphique du navigateur.';
    }
  };
  $('btn-start').onclick = () => {
    const seed = $('seed-input').value.trim() || ('outremer-' + Math.floor(Math.random() * 1e9));
    let enemy = $('enemy-select').value;
    if (enemy === 'random') {
      const ids = Object.keys(state.factions).filter(id => id !== state.selectedFaction);
      enemy = ids[Math.floor(Math.random() * ids.length)];
    }
    const size = Number($('size-select').value);
    const mapId = $('map-select').value;
    startGame({ playerFaction: state.selectedFaction, enemyFaction: enemy, seed, size, mapId,
      east:mapId==='trois_lunes' && $('bank').value==='east',
      front:mapId==='trois_lunes' && $('start-mode').value==='front', difficulty:Number($('difficulty').value) });
  };

  // La taille ne s'applique qu'à la carte procédurale
  const mapSelect = $('map-select');
  const syncSizeState = () => {
    const procgen = mapSelect.value === 'procgen';
    $('size-select').parentElement.hidden=!procgen;
    $('seed-input').parentElement.hidden=!procgen;
    $('start-mode').parentElement.hidden=procgen;
    $('bank').parentElement.hidden=procgen;
    const flank=$('bank').value==='east'?'nord':'sud';
    $('briefing').textContent=procgen?'Développez votre base et détruisez l’Ancrage adverse. Départage après 35 min.':
    ($('start-mode').value==='front'?'Deux détachements au gué, un au '+flank+'. Renforts dès 25 s. ':'Construisez votre base. Les stèles s’éveillent après 8 min. ')+
    'Tenez deux stèles pendant 240 s cumulées ou détruisez l’Ancrage adverse.';
    $('seed-input').disabled = !procgen;
  };
  mapSelect.onchange = $('start-mode').onchange = $('bank').onchange = syncSizeState;
  syncSizeState();
}

// ---------- cycle de vie d'une partie ----------
function cleanupGame() {
  state.running = false;
  state.post?.destroy();
  state.post=null;
  $('game-canvas').style.cursor='';
  document.body.classList.remove('in-action');
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = null;
  if (state.input) { state.input.detach(); state.input = null; }
  if (state.help) { state.help.destroy(); state.help = null; }
  if (state.buildMenu) { state.buildMenu.destroy(); state.buildMenu = null; }
  state.tips = null;
  if (state.hud) { state.hud.destroy(); state.hud = null; }
  if (state.sceneKit) releaseBattleResources(state.sceneKit.scene,state.terrain);
  if (state.entities) { state.entities.dispose(); state.entities = null; }
  if (state.particles) { state.particles.clear(); state.particles = null; }
  if (state.impacts) { state.impacts.clear(); state.impacts = null; }
  state.hoofFx.clear();
  if (state.sceneKit) {
    window.removeEventListener('resize',state.sceneKit.onResize);
    state.camera?.listeners.abort();
    state.sceneKit.renderer.dispose();
    state.sceneKit = null;
  }
  state.game = null;
  state.terrain = null;
  state.camera = null;
  state.minimap?.listeners.abort();
  state.minimap = null;
  state.steleMarkers=null;
  $('end-screen').classList.add('hidden');
}

function startGame(config,snapshot) {
  try {
    if(config.mapId==='trois_lunes'&&!state.mapData)throw Error('Carte du Gué indisponible. Rechargez la page.');
    $('resume-error').textContent='';
    beginBattle(config,snapshot);
  } catch(error) {
    cleanupGame();
    $('menu').classList.remove('hidden');
    $('resume-error').textContent=/webgl|context/i.test(error.message)?
      'WebGL indisponible. Activez l’accélération graphique et relancez votre navigateur.':
      'Partie indisponible. '+error.message;
  }
}

function beginBattle(config,snapshot) {
  cleanupGame();
  state.config = config;
  state.stats = { trained: 0, lost: 0, killed: 0, built: 0 };
  state.paused = false;
  state.acc = 0;
  state.endShown = false;
  state.anchorThreat=false;
  state.fogTimer=state.anchorAlertTimer=state.tipsTimer=0;

  const useM1 = config.mapId === 'trois_lunes' && state.mapData;
  const options = {
    front:config.front,difficulty:config.difficulty,
    seed: config.seed,
    factions: state.factions,
    playerFactionId: config.playerFaction,
    enemyFactionId: config.enemyFaction,
    mapOpts: useM1 ? { mapData: state.mapData, east:config.east } : { w: config.size, h: config.size },
  };
  const game=snapshot?restoreMatch(snapshot,options):createGame(options);
  state.stats=snapshot?.stats||state.stats;
  state.autoSave=game.time+30;
  state.game = game;
  // préférences persistées
  state.settings = loadSettings();
  state.speed = SPEEDS.includes(state.settings.speed) ? state.settings.speed : 1;
  game.settings.autoAssignWorkers = state.settings.autoAssignWorkers !== false;

  // rendu
  const canvas = $('game-canvas');
  const sceneKit = createScene(canvas,$('quality').value);
  state.sceneKit = sceneKit;
  const terrain = createTerrain(game, sceneKit.scene);
  state.terrain = terrain;
  const mapW = game.map.w * game.map.tileSize;
  const mapH = game.map.h * game.map.tileSize;
  const camera = new RTSCamera(sceneKit.camera, canvas, mapW, mapH);
  state.camera = camera;
  const side = config.east ? -1 : 1;
  const spawn = snapshot?.camera || (game.match.front ? {x:game.convergence.steles[1].x-5*side,z:game.convergence.steles[1].z+side} : game.map.spawns[0]);
  camera.distance=camera.desiredDistance=spawn.distance??(game.match.front?22:38);
  camera.pitch=camera.desiredPitch=spawn.pitch??(game.match.front?.66:.96);
  camera.yaw=camera.desiredYaw=spawn.yaw??(config.east?Math.PI-.35:-.35);
  camera.centerOn(spawn.x, spawn.z);
  camera.target.set(spawn.x, 0, spawn.z);
  camera.desiredTarget.set(spawn.x, 0, spawn.z);
  const entities = new EntityRenderer(game, sceneKit.scene, sceneKit.camera, terrain);
  state.entities = entities;
  // Phase 5 : marqueurs de stèles (menhirs + disques de capture + jauges)
  state.steleMarkers = createSteleMarkers(sceneKit.scene, game);
  const particles = new ParticleSystem(sceneKit.scene);
  state.particles = particles;
  state.impacts = createImpactEffects({ scene: sceneKit.scene, particles });

  // UI
  const actions = {
    onSelectionChange: (ids) => {
      entities.setSelection(ids);
      if (state.hud) state.hud.setSelection(ids);
    },
    onTrain: (buildingId, defId) => {
      const res = execute(game, { type: 'train', buildingId, defId }, 1);
      if (!res.ok) { state.hud.message(res.error, 'error'); state.audio.playEvent('error'); }
      else state.audio.playEvent('click');
      state.hud.renderCommands();
    },
    onCancelTrain: (buildingId, index) => {
      const res = execute(game, { type: 'cancelTrain', buildingId, index }, 1);
      if (!res.ok) state.hud.message(res.error, 'error');
      state.hud.renderSelection();
      state.hud.renderCommands();
    },
    onBuildSelect: (defId) => state.input.startPlacement(defId),
    onPack: (buildingId) => {
      const res = execute(game, { type: 'pack', buildingId }, 1);
      if (!res.ok) state.hud.message(res.error, 'error');
      state.hud.renderCommands();
    },
    onUnpack: (buildingId) => {
      const res = execute(game, { type: 'unpack', buildingId }, 1);
      if (!res.ok) state.hud.message(res.error, 'error');
      state.hud.renderCommands();
    },
    onMoveBaseMode: (buildingId) => state.input.startMoveBase(buildingId),
    onStop: () => {
      const ids = [...state.input.selection].filter(id => {
        const e = game.entities.get(id);
        return e && e.type === 'unit' && e.owner === 1;
      });
      if (ids.length) execute(game, { type: 'stop', unitIds: ids }, 1);
    },
    onHold: () => {
      const ids = [...state.input.selection].filter(id => {
        const e = game.entities.get(id);
        return e && e.type === 'unit' && e.owner === 1;
      });
      if (ids.length) execute(game, { type: 'hold', unitIds: ids }, 1);
    },
    onAttackMoveMode: () => {
      state.input.attackMoveMode = true;
      canvas.style.cursor = 'crosshair';
      state.hud.message('Attaque-déplacement : clic droit sur la destination', '', 2.5);
    },
    onPause: () => togglePause(),
    onMute: () => {
      const m = state.audio.toggleMute();
      state.hud.setMuted(m);
      state.settings.muted=m;
      saveSettings(state.settings);
      state.hud.message(m ? 'Son coupé' : 'Son activé', '', 1.5);
    },
    onQuit: () => { save();cleanupGame(); $('menu').classList.remove('hidden'); },
    onCenter: (x, z) => camera.centerOn(x, z),
    // ----- QoL -----
    onIdleWorker: () => { if (state.input) state.input.selectNextIdleWorker(); },
    onHelp: () => { if (state.help) state.help.toggle(); },
    onSpeedChange: (dir) => changeSpeed(dir),
    onSpeedCycle: () => changeSpeed(1),
    onAlertClick: () => {
      const pos = state.hud && state.hud.alertPos;
      if (pos) camera.centerOn(pos.x, pos.z);
      else { const a = findAnchor(game, 1); if (a) camera.centerOn(a.x, a.z); }
    },
    onSettingChange: (key, value) => {
      state.settings[key] = value;
      saveSettings(state.settings);
      if (key === 'autoAssignWorkers') game.settings.autoAssignWorkers = value !== false;
      if (key === 'speed') { state.speed = value; hud.setSpeed(value); }
    },
    onResetTips: () => { if (state.tips) state.tips.reset(); },
  };

  const hud = new HUD(game, actions);
  state.hud = hud;
  hud.setSelection([]);
  hud.setSpeed(state.speed);
  hud.setMuted(state.audio.muted);
  hud.showPause(false);
  const help = new HelpOverlay(game, {
    onClose: () => {},
    onSettingChange: actions.onSettingChange,
    getSettings: () => state.settings,
    onResetTips: actions.onResetTips,
  });
  state.help = help;
  const buildMenu = new BuildMenu(game, {
    onPick: (defId) => { if (state.input) state.input.startPlacement(defId); },
    onClose: () => {},
  });
  state.buildMenu = buildMenu;
  state.tips = new Tips(hud, () => state.settings);
  const minimap = new Minimap(game, $('minimap'), (x, z) => camera.centerOn(x, z),
    (x, z, queue) => { if (state.input) state.input.orderMoveAt(x, z, queue); });
  state.minimap = minimap;
  const input = new InputController({
    canvas, camera, game, entityRenderer: entities, terrain, hud,
    scene: sceneKit.scene, actions, help, buildMenu,
  });
  state.input = input;

  $('menu').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  state.post=commandPost(state);
  if(snapshot){state.paused=true;hud.showPause(true);}
  else if(game.match.front){
    hud.message('Protégez votre Ancrage · Espace pour le retrouver', 'good',5);
    for(const e of game.entities.values())if(e.type==='unit' && e.owner===1 && unitDef(game,e)?.tags?.includes('worker')){
      const res=[...game.resources].filter(n=>n.amount>0 && n.resType===(e.id%2?'wood':'food')).sort((a,b)=>dist(e.x,e.z,a.x,a.z)-dist(e.x,e.z,b.x,b.z))[0];
      if(res)execute(game,{type:'gather',unitIds:[e.id],nodeId:res.id},1);
    }
  }else hud.message("Développez votre base et détruisez l’Ancrage adverse.",'good',5);
  state.running = true;
  state.lastFrame = performance.now();
  state.rafId = requestAnimationFrame(frame);
}

function togglePause() {
  if (!state.running || !state.game || state.game.over) return;
  state.paused = !state.paused;
  state.hud.showPause(state.paused);
  if(state.paused)save();
}

// vitesse de partie : - / = (ou clic sur l'indicateur)
function changeSpeed(dir) {
  if (!state.running || !state.game) return;
  const i = SPEEDS.indexOf(state.speed);
  const next = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 1 : i) + dir))];
  if (next === state.speed) return;
  state.speed = next;
  state.settings.speed = next;
  saveSettings(state.settings);
  state.hud.setSpeed(next);
  state.hud.message(`Vitesse ×${next}`, '', 1.2);
}

// ---------- boucle de jeu ----------
function frame(now) {
  if (!state.running) return;
  state.rafId = requestAnimationFrame(frame);
  const game = state.game;
  if (!game) return;
  const dtReal = Math.min(0.25, (now - state.lastFrame) / 1000);
  state.lastFrame = now;

  // l'overlay d'aide met la simulation en pause (pas le menu B, trop bref)
  const helpOpen = state.help && state.help.isOpen;
  if (!state.paused && !game.over && !helpOpen) {
    state.acc += dtReal * state.speed;
    let steps = 0;
    while (state.acc >= DT && steps < 8) {
      state.entities.snapshotPositions();
      tick(game, DT);
      state.acc -= DT;
      steps++;
    }
    if (steps >= 8) state.acc = 0; // garde-fou spirale
  }
  const alpha = state.paused || game.over || helpOpen ? 1 : Math.min(1, state.acc / DT);

  const delta=state.paused||game.over||helpOpen?0:Math.min(.8,dtReal*state.speed);

  state.post.update();
  const close=state.entities.focus!=null;
  state.terrain.fogMesh.material.opacity=close?.68:1;
  state.sceneKit.scene.fog.near=close?7:100;
  state.sceneKit.scene.fog.far=close?34:360;
  state.camera.update(dtReal);
  state.sceneKit.updateSun(state.camera.target.x, state.camera.target.z);
  state.terrain.update(delta);
  // brouillard de guerre : rafraîchi 4×/s (texture + masquage des ressources)
  state.fogTimer -= dtReal;
  if (state.fogTimer <= 0) {
    state.fogTimer = 0.25;
    state.terrain.updateFog(game);
  }
  state.entities.sync(alpha, delta);
  if (state.steleMarkers) updateSteleMarkers(state.steleMarkers, game, game.time);
  state.particles.update(delta, state.sceneKit.camera,state.inSight);
  if (state.impacts) state.impacts.update(delta,state.inSight);
  // traînées lumineuses des projectiles en vol
  for (const e of game.entities.values()) {
    if (e.type !== 'projectile' || e.dead) continue;
    if (delta>0 && fogVisibleAt(game,e.x,e.z) && Math.random() < 0.6) {
      state.particles.spawn('trail', e.x, altAt(game.map, e.x, e.z) + 1.0, e.z, { count: 1 });
    }
  }
  consumeEvents();
  if(game.time>=state.autoSave)save();
  updateHoofDust(delta, game);
  updateBuildingDamageFx(delta, game);
  // filet de sécurité : si l'event game_over a été perdu (cap d'events, purge),
  // on détecte la fin directement sur l'état
  if (game.over && !state.endShown) onGameOver(game.over);
  checkAnchorAlert(dtReal);
  checkTips(dtReal);
  state.hud.update(dtReal);
  state.minimap.update(dtReal, state.camera);
  state.sceneKit.renderer.render(state.sceneKit.scene, state.sceneKit.camera);
  state.input.refreshInspection();
}

// ---------- events de simulation -> feedback ----------
// Visibilité brouillard d'une position monde : aucun effet (particule, flash,
// trace, son) ne doit fuiter une information hors vision (mandat V2 §3).
function fogVisibleAt(game, x, z) {
  const ts = game.map.tileSize;
  const tx = Math.floor(x / ts), tz = Math.floor(z / ts);
  if (tx < 0 || tz < 0 || tx >= game.map.w || tz >= game.map.h) return false;
  return !!game.fog.visible[tz * game.map.w + tx];
}

// Fumée et braises des fortifications endommagées (mandat phase 2 :
// « conséquences durables d'une bataille sur le paysage »). Render only, borné :
// ~8 Hz max, 6 bâtiments suivis max, visibilité brouillard respectée, pool
// particles partagé (quelques particules/s — négligeable vs budget 400).
let dmgFxAcc = 0;
function updateBuildingDamageFx(dtReal, game) {
  if (!state.particles || !game) return;
  dmgFxAcc += dtReal;
  if (dmgFxAcc < 0.12) return;
  dmgFxAcc = 0;
  let n = 0;
  for (const e of game.entities.values()) {
    if (e.type !== 'building' || e.dead || e.built < 1) continue;
    const hpPct = e.hp / e.maxHp;
    if (hpPct >= 0.6 || n >= 6) continue;
    if (!fogVisibleAt(game, e.x, e.z)) continue;
    const alt = altAt(game.map, e.x, e.z);
    const h = (e.hM || 2) * 0.6;
    const ox = (Math.random() - 0.5) * 1.5, oz = (Math.random() - 0.5) * 1.5;
    if (hpPct < 0.3 && Math.random() < 0.5) {
      state.particles.spawn('ember', e.x + ox, alt + h * 0.5, e.z + oz, { count: 1 });
    } else if (Math.random() < 0.6) {
      state.particles.spawn('stone_dust', e.x + ox, alt + h * 0.7, e.z + oz, { count: 1, scale: 0.8 });
    }
    n++;
  }
}

// Poussière de galop des cavaliers (lisibilité KI-06 : une charge se VOIT).
// Effet ambiant : budget protégé par la réserve HOOF_DUST_RESERVE côté
// impacts.js. Vitesse mesurée frame à frame sur state.hoofFx (render only,
// aucune écriture dans la sim). Bornes : 8 cavaliers suivis max par frame,
// un spawn toutes les 0,14 s par cavalier, visibilité brouillard + 55 m caméra.
function updateHoofDust(dtReal, game) {
  if (!state.impacts || !game) return;
  const fx = state.hoofFx;
  let followed = 0;
  for (const u of game.entities.values()) {
    if (u.type !== 'unit' || u.dead || u.owner === 0 || u.stealthActive) continue;
    const def = unitDef(game, u);
    if (!def || !(def.tags || []).includes('cavalry')) continue;
    const prev = fx.get(u.id);
    const cur = { x: u.x, z: u.z, t: prev ? prev.t - dtReal : 0 };
    if (prev && followed < 8 && cur.t <= 0) {
      const speed = Math.hypot(u.x - prev.x, u.z - prev.z) / Math.max(dtReal, 1e-3);
      const camDist = Math.hypot(state.camera.target.x - u.x, state.camera.target.z - u.z);
      if (speed > 3 && camDist < 55 && fogVisibleAt(game, u.x, u.z)) {
        const height=altAt(game.map,u.x,u.z),water=game.map.waterLevel??WATER_LEVEL;
        if(height<water){
          state.particles.spawn('water_drop',u.x,water+.05,u.z,{count:3,up:1.35,speed:1.2,floorY:water,killOnFloor:true});
        }else state.impacts.spawnHoofDust(u.x,u.z,height,Math.min(2,speed/5));
        cur.t = 0.14;
        followed++;
      }
    }
    fx.set(u.id, cur);
  }
  // purge bornée : ids morts ou disparus (la map ne doit pas croître indéfiniment)
  if (fx.size > 100) {
    for (const id of fx.keys()) {
      const e = game.entities.get(id);
      if (!e || e.dead) fx.delete(id);
    }
  }
}

const localFeedback = new Set(['building_placed','building_complete','unit_trained',
  'deposit','refined','rout','ambush','brace','hero_slain','respawn']);
function consumeEvents() {
  const game = state.game;
  if (!game || game.events.length === 0) return;
  const events = game.events;
  game.events = [];
  for (const ev of events) {
    // Strategic objectives are public. Local feedback follows the current sight mask.
    if (ev.owner !== 1 && ev.x != null && !fogVisibleAt(game,ev.x,ev.z)
        && localFeedback.has(ev.type)) continue;
    switch (ev.type) {
      case 'shot':
        if(fogVisibleAt(game,ev.x,ev.z)) state.audio.playEvent('shot', contactMix(state.camera,ev));
        if (ev.sourceId) state.entities.onSwing(ev.sourceId);
        break;
      case 'swing':
        if(fogVisibleAt(game,ev.x,ev.z)) state.audio.playEvent('swing', contactMix(state.camera,ev));
        if (ev.sourceId) state.entities.onSwing(ev.sourceId);
        break;
      case 'hit': {
        if (ev.projectile === 'fire' || ev.projectile === 'stone') break;
        // Aucun effet hors vision (brouillard de guerre — mandat V2)
        if (!fogVisibleAt(game, ev.x, ev.z)) break;
        const y = altAt(game.map, ev.x, ev.z) + 1.1;
        const t = ev.dmgType || 'slash';
        // Impact différencié par matériau (mandat §3) : armure lourde/élite → acier
        const target = ev.targetId ? game.entities.get(ev.targetId) : null;
        const tdef = target ? (target.type === 'unit' ? unitDef(game, target) : buildingDef(game, target)) : null;
        const tTags = (tdef && tdef.tags) || [];
        const src = game.entities.get(ev.sourceId);
        const seen = src && fogVisibleAt(game,src.x,src.z) && !src.stealthActive;
        const dx = seen ? ev.x-src.x : 0, dz = seen ? ev.z-src.z : 0;
        const camDist = Math.hypot(state.camera.target.x - ev.x, state.camera.target.z - ev.z);
        let material;
        if (state.impacts && target && target.type === 'unit'
            && (tdef.armorClass === 'heavy' || tTags.includes('elite') || tTags.includes('hero') || tTags.includes('cavalry'))) {
          material = 'steel';
          state.impacts.spawnSteelImpact(ev.x, y, ev.z, dx, dz, camDist);
        } else if (state.impacts && target && target.type === 'building' && t === 'pierce') {
          material = 'wood';
          state.impacts.spawnWoodImpact(ev.x, y, ev.z, dx, dz, camDist);
        } else {
          // KI-25 (cycle 6) : les impacts génériques hit_* (cibles non lourdes)
          // receives aussi une taille écran minimale au zoom tactique — sans
          // cela une mêlée de conscrits reste invisible à 42 m. Rapproché
          // <20 m strictement inchangé (mécanisme de effects.js).
          const hitType = ['slash', 'pierce', 'blunt', 'fire', 'magic'].includes(t) ? t : 'slash';
          const minPx = { slash: 6, pierce: 6, blunt: 7, fire: 8, magic: 8 }[hitType];
          state.particles.spawn('hit_' + hitType, ev.x, y, ev.z, { count: 4, minScreenPx: minPx });
        }
        state.audio.playEvent('hit', contactMix(state.camera,ev,material));
        break;
      }
      case 'miss': {
        if (ev.projectile) break; // The landing event owns this effect.
        // Flèche tombant à l'eau : couronne + onde (si visible)
        if (state.impacts && ev.x !== undefined && fogVisibleAt(game, ev.x, ev.z)) {
          const wl = game.map.waterLevel ?? WATER_LEVEL;
          if (altAt(game.map, ev.x, ev.z) < wl - 0.02) state.impacts.spawnWaterImpact(ev.x, ev.z, wl, 0);
        }
        break;
      }
      case 'impact': {
        if (ev.directHit && ev.kind !== 'fire' && ev.kind !== 'stone') break;
        if (!fogVisibleAt(game, ev.x, ev.z)) break;
        const alt = altAt(game.map, ev.x, ev.z);
        const wl = game.map.waterLevel ?? WATER_LEVEL;
        const camDist = Math.hypot(state.camera.target.x - ev.x, state.camera.target.z - ev.z);
        if (state.impacts && alt < wl - 0.02) {
          state.impacts.spawnWaterImpact(ev.x, ev.z, wl, camDist);
        } else if (state.impacts && ev.kind === 'stone') {
          state.impacts.spawnStoneImpact(ev.x, alt + 0.2, ev.z, camDist);
        } else if (state.impacts && ev.kind === 'fire') {
          state.impacts.spawnPowderImpact(ev.x, alt + 0.5, ev.z, camDist);
        } else {
          const y = alt + 0.4;
          // KI-25 (cycle 6) : taille écran minimale aussi pour les impacts de
          // projectiles génériques (flèche dans le sol, etc.).
          state.particles.spawn(ev.splash > 0 ? 'dust' : 'hit_blunt', ev.x, y, ev.z,
            { count: ev.splash > 0 ? 10 : 4, scale: ev.splash > 0 ? 1.6 : 1, minScreenPx: 7 });
        }
        state.audio.playEvent('impact', contactMix(state.camera,ev,alt < wl - .02 ? 'water' : ev.kind));
        break;
      }
      case 'brace_riposte': {
        // KI-07 : riposte du piquier en garde — étincelles sur le chargeur
        if (!state.impacts || !fogVisibleAt(game, ev.x, ev.z)) break;
        const t = ev.targetId ? game.entities.get(ev.targetId) : null;
        const px = t ? t.x : ev.x, pz = t ? t.z : ev.z;
        if (!fogVisibleAt(game,px,pz) || t?.stealthActive) break;
        const y = altAt(game.map, px, pz) + 1.1;
        state.impacts.spawnSteelImpact(px, y, pz, 0, 0, 0);
        state.audio.playEvent('hit', contactMix(state.camera,ev,'steel'));
        break;
      }
      case 'charge_impact': {
        // KI-06 : contact de charge — impact acier + poussière ; la chute (fall)
        // est marquée par une bouffée plus large (lisibilité de la mécanique).
        if (!state.impacts || !fogVisibleAt(game, ev.x, ev.z)) break;
        const alt = altAt(game.map, ev.x, ev.z);
        const camDist = Math.hypot(state.camera.target.x - ev.x, state.camera.target.z - ev.z);
        state.impacts.spawnSteelImpact(ev.x, alt + 1.0, ev.z, 0, 0, camDist);
        state.particles.spawn('dust', ev.x, alt + 0.3, ev.z, { count: ev.fall ? 10 : 5, scale: ev.fall ? 2.0 : 1.2 });
        state.audio.playEvent('hit', contactMix(state.camera,ev,'steel'));
        break;
      }
      case 'fall': {
        // KI-08 : chute — bouffée de poussière au point de chute
        if (!fogVisibleAt(game, ev.x, ev.z)) break;
        state.particles.spawn('dust', ev.x, altAt(game.map, ev.x, ev.z) + 0.3, ev.z, { count: 8, scale: 1.8 });
        state.audio.playEvent('death');
        break;
      }
      case 'getup': {
        // KI-08 : relevé — petite poussière discrète
        if (!fogVisibleAt(game, ev.x, ev.z)) break;
        state.particles.spawn('dust', ev.x, altAt(game.map, ev.x, ev.z) + 0.2, ev.z, { count: 4, scale: 1.0 });
        break;
      }
      case 'death':
        state.entities.notifyDeath(ev.id);
        if(fogVisibleAt(game,ev.x,ev.z)){
          state.particles.spawn('death', ev.x, altAt(game.map, ev.x, ev.z) + 0.6, ev.z);
          state.audio.playEvent('death');
        }
        if (ev.owner === 1 && ev.kind === 'unit') state.stats.lost++;
        if (ev.owner === 2 && ev.kind === 'unit') state.stats.killed++;
        break;
      case 'building_placed':
        state.particles.spawn('build', ev.x, altAt(game.map, ev.x, ev.z) + 0.5, ev.z);
        state.audio.playEvent('building_placed');
        if (ev.owner === 1) {
          state.stats.built++;
          if (state.tips) {
            const def = defOf(game, game.players[1].factionId, ev.defId);
            if (def && (def.tags || []).includes('wall')) {
              state.tips.maybe('wall_line', 'Pour tracer une ligne de murs, choisissez le mur avec B puis faites glisser la souris.');
            }
          }
        }
        break;
      case 'building_complete': {
        const def = defOf(game, game.players[ev.owner].factionId, ev.defId);
        if (ev.owner === 1) {
          state.hud.message(`✔ Bâtiment terminé : ${def ? def.name : ev.defId}`, 'good');
          state.audio.playEvent('building_complete');
          state.hud.renderCommands();
          if (state.tips && def && (def.trains || []).length > 0) {
            state.tips.maybe('first_production', 'Caserne terminée. Sélectionnez-la puis faites un clic droit au sol pour fixer le ralliement.', '', 8);
          }
        }
        state.particles.spawn('build', ev.x, altAt(game.map, ev.x, ev.z) + 1, ev.z, { count: 10 });
        break;
      }
      case 'unit_trained':
        state.audio.playEvent('unit_trained', { owner: ev.owner });
        if (ev.owner === 1) {
          state.stats.trained++;
          state.hud.renderCommands();
        }
        break;
      case 'deposit':
        state.particles.spawn('deposit', ev.x, altAt(game.map, ev.x, ev.z) + 1, ev.z, { count: 4 });
        state.audio.playEvent('deposit', { owner: ev.owner });
        if (ev.owner === 1 && state.tips) {
          state.tips.maybe('first_gather', 'Premier dépôt. Clic droit sur une ressource pour y affecter les ouvriers. Réglages de récolte dans F1.');
          if ((ev.res === 'ironOre' || ev.res === 'goldOre')) {
            const faction = game.factions[game.players[1].factionId];
            const hasRefinery = [...game.entities.values()].some(b => {
              if (b.type !== 'building' || b.owner !== 1 || b.dead || b.built < 1) return false;
              const d = buildingDef(game, b);
              return d.refines && d.refines.input === ev.res;
            });
            if (!hasRefinery) {
              state.tips.maybe('ore_no_refinery', 'Construisez une raffinerie avec B pour transformer le minerai brut en fer ou en or.', 'warn', 8);
            }
          }
        }
        break;
      case 'refined':
        if (Math.random() < 0.3) state.particles.spawn('refined', ev.x, altAt(game.map, ev.x, ev.z) + 1.5, ev.z, { count: 3 });
        break;
      case 'node_depleted':
        state.terrain.hideNode(ev.nodeId);
        break;
      case 'rout':
        state.audio.playEvent('rout');
        if (ev.owner === 1) state.hud.message('🚨 Des unités paniquent et fuient !', 'warn');
        else state.hud.message('L\'ennemi panique !', 'good', 2.5);
        break;
      case 'rally':
        break;
      case 'ambush':
        state.particles.spawn('ambush', ev.x, altAt(game.map, ev.x, ev.z) + 1, ev.z);
        state.audio.playEvent('ambush');
        state.hud.message('💀 Embuscade !', 'warn', 2);
        break;
      case 'brace':
        state.particles.spawn('hit_pierce', ev.x, altAt(game.map, ev.x, ev.z) + 1, ev.z, { count: 6 });
        break;
      // Phase 5 — Convergence / stèles / formations
      case 'stele_awakened':
        state.hud.message('Capture · 2 points de population militaire au sol pendant 10 s sans opposition', '', 6);
        break;
      case 'stele_captured':
        if (ev.owner === 1) state.hud.message(crossings[ev.steleIndex]+' · Stèle capturée', 'good', 3);
        else state.hud.message(crossings[ev.steleIndex]+' · Stèle prise par l’ennemi', 'warn', 3);
        state.audio.playEvent('click');
        break;
      case 'stele_lost':
        if (ev.oldOwner === 1) state.hud.message(crossings[ev.steleIndex]+' · Stèle perdue', 'warn', 3);
        else state.hud.message(crossings[ev.steleIndex]+' · Stèle neutralisée', 'good', 2.5);
        break;
      case 'stele_contested':
        state.hud.message(crossings[ev.steleIndex]+' · Stèle contestée', '', 2.5);
        break;
      case 'convergence_alert': {
        const who = ev.owner === 1 ? 'Votre Convergence' : 'Convergence ennemie';
        state.hud.setAlert(`${who} · ${ev.threshold} / 240 s`, 5);
        state.audio.playEvent('alert');
        break;
      }
      case 'anchor_destroyed':
        state.hud.setAlert(ev.owner === 1 ? 'VOTRE ANCRAGE EST DÉTRUIT' : 'Ancrage ennemi détruit', 5);
        state.audio.playEvent('alert');
        break;
      case 'formation_set':
        if (ev.owner !== 1) break;
        state.hud.message(`Formation ${ev.formationId} — ${ev.count} unités`, '', 2);
        break;
      case 'formation_broken':
        state.hud.message('Formation rompue — vitesses individuelles', '', 2);
        break;
      case 'hero_slain':
        if (ev.owner === 1) {
          state.hud.setAlert('Votre héros est tombé !', 4);
          state.audio.playEvent('alert');
        } else {
          state.hud.message('Le héros ennemi est tombé !', 'good', 3);
        }
        break;
      case 'respawn':
        if (ev.owner === 1) {
          state.hud.message('✨ Un Immortel est revenu de la mort !', 'good', 3);
          state.audio.playEvent('respawn');
        }
        state.particles.spawn('hit_magic', ev.x, altAt(game.map, ev.x, ev.z) + 1, ev.z, { count: 10 });
        break;
      case 'respawn_scheduled':
        if (ev.owner === 1) state.hud.message(`Un Immortel reviendra dans ${ev.delay}s…`, '', 2.5);
        break;
      case 'worker_flee':
        if (ev.unitId && game.entities.get(ev.unitId)?.owner === 1) state.hud.message('Un ouvrier fuit vers l\'Ancrage !', 'warn', 2.5);
        break;
      case 'desertion':
        if (ev.owner === 1) state.hud.message('💸 Désertion : un soldat abandonne (trésor vide) !', 'error', 4);
        break;
      case 'gather_empty':
        break;
      case 'base_packed':
        if (ev.owner === 1) state.hud.message('📦 Base empaquetée — clic droit pour la déplacer', '', 3);
        state.hud.renderCommands();
        break;
      case 'base_unpacked':
        if (ev.owner === 1) state.hud.message('⛺ Base redéployée', 'good', 2.5);
        state.hud.renderCommands();
        break;
      case 'base_arrived':
        if (ev.owner === 1) state.hud.message('La base est arrivée. Dépaquetez-la !', '', 3);
        break;
      case 'base_blocked':
        if (ev.owner === 1) state.hud.message('Déplacement bloqué (terrain ou bâtiment)', 'error', 3);
        break;
      case 'ai_wave': {
        const pos = ev.unitIds?.map(id=>game.entities.get(id)).find(e=>e && !e.dead &&
          !e.stealthActive && fogVisibleAt(game,e.x,e.z));
        if (!pos) break;
        state.hud.setAlert('Troupes ennemies en marche · Cliquer pour centrer',4,pos.x,pos.z);
        state.audio.playEvent('alert');
        if (state.tips) state.tips.maybe('first_enemy', 'F2 sélectionne votre armée. Appuyez sur A puis faites un clic droit pour avancer en combattant.', 'warn', 8);
        break;
      }
      case 'ai_error':
        console.warn('IA:', ev.message);
        break;
      case 'game_over':
        onGameOver(ev);
        break;
      case 'detected':
        break;
      case 'game_start':
        break;
    }
  }
}

// Alerte « Ancrage attaqué » (vérifiée 2×/s)
function checkAnchorAlert(dt) {
  const game = state.game;
  if (!game || game.over) return;
  state.anchorAlertTimer -= dt;
  if (state.anchorAlertTimer > 0) return;
  state.anchorAlertTimer = 0.5;
  const anchor = findAnchor(game, 1);
  if (!anchor) return;
  let threatened = false;
  for (const e of game.entities.values()) {
    if (e.dead || e.owner === 1 || e.owner === 0 || e.type !== 'unit') continue;
    if (dist(e.x,e.z,anchor.x,anchor.z)<28 && state.entities.meshes.get(e.id)?.group.visible) { threatened=true;break; }
  }
  if (threatened && !state.anchorThreat) {
    state.hud.setAlert('Ennemis près de votre Ancrage · Cliquer pour centrer',4,anchor.x,anchor.z);
    state.audio.playEvent('alert');
  }
  state.anchorThreat=threatened;
}

// ---------- astuces contextuelles (une seule fois chacune) ----------
function checkTips(dt) {
  const game = state.game;
  const tips = state.tips;
  if (!game || !tips || game.over) return;
  state.tipsTimer -= dt;
  if (state.tipsTimer > 0) return;
  state.tipsTimer = 2;
  const p = game.players[1];
  let workers = 0, idleWorkers = 0, army = 0;
  for (const e of game.entities.values()) {
    if (e.type !== 'unit' || e.owner !== 1 || e.dead) continue;
    const d = unitDef(game, e);
    if ((d.tags || []).includes('worker')) {
      workers++;
      if (!e.order && e.routing <= 0) idleWorkers++;
    } else army++;
  }
  if (game.time > 20 && idleWorkers >= 3) {
    tips.maybe('idle_workers', `${idleWorkers} ouvriers inactifs. Appuyez sur la touche point pour les sélectionner un par un.`);
  }
  if (game.time > 45 && workers === 0) {
    tips.maybe('no_workers', 'Plus aucun ouvrier ! Formez-en à votre Ancrage (sélectionnez-le, panneau de droite).', 'warn');
  }
  if (p.popUsed >= p.popCap && game.time > 30) {
    tips.maybe('pop_cap', 'Population maximale atteinte ! Construisez des maisons/tentes (touche B).', 'warn');
  }
  if (game.time > 60 && army === 0) {
    tips.maybe('no_army', 'Aucune unité militaire ! Construisez une caserne puis formez des soldats.', 'warn');
  }
}

// ---------- fin de partie ----------
function onGameOver(ev) {
  const game = state.game;
  if (state.endShown) return; // idempotent
  state.endShown = true;
  try {localStorage.removeItem(slot);$('continue').hidden=true}catch{}
  const draw = ev.winner === 0;
  const victory = ev.winner === 1;
  state.audio.playEvent(victory ? 'game_over_victory' : 'game_over_defeat');
  const title = $('end-title');
  title.textContent = draw ? 'ÉGALITÉ' : (victory ? 'VICTOIRE' : 'DÉFAITE');
  title.className = victory ? 'victory' : 'defeat';
  const enemyName = state.factions[game.players[2].factionId].shortName;
  const playerName = state.factions[game.players[1].factionId].shortName;
  // Phase 5 : sous-titre selon la raison de fin (01-REGLES.md).
  let subtitle;
  switch (ev.reason) {
    case 'anchor_simultaneous':
      subtitle = 'Les deux Ancrages tombent dans le même tick — match nul.';
      break;
    case 'convergence':
      subtitle = victory
        ? `Votre Convergence est accomplie (240 s). L'expédition ${playerName} maîtrise les gués.`
        : `${enemyName} a cumulé 240 s de contrôle. Contestez une stèle adverse pour ramener ce camp sous deux stèles actives.`;
      break;
    case 'abandon':
      subtitle = victory ? `L'expédition ${enemyName} a abandonné.` : `Vous avez abandonné la partie.`;
      break;
    default:
      if (ev.reason && ev.reason.startsWith('tiebreak_')) {
        subtitle = 'Après 35 minutes, '+(draw?'les deux camps sont à égalité.':
          (victory?'vous remportez':'vous perdez')+' le départage '+(ev.reason.endsWith('seconds')?'au temps de Convergence.':'à la proportion de vie des Ancrages.'));
      } else {
        subtitle = victory
          ? `L'Ancrage ${enemyName} est détruit. Votre expédition ${playerName} reste maîtresse d'Outremer.`
          : 'Votre Ancrage est détruit. Gardez une réserve près de la base et revenez avec Espace dès l’alerte.';
      }
  }
  $('end-subtitle').textContent = subtitle;
  const mins = Math.floor(game.time / 60), secs = Math.floor(game.time % 60);
  $('end-stats').innerHTML = `
    Durée : <b>${mins}:${secs.toString().padStart(2, '0')}</b><br>
    Unités formées : <b>${state.stats.trained}</b> · perdues : <b>${state.stats.lost}</b><br>
    Ennemis tués : <b>${state.stats.killed}</b> · bâtiments construits : <b>${state.stats.built}</b><br>
    ${game.convergence.steles.length?'Convergence &nbsp; '+Math.floor(game.convergence.seconds[1]+1e-6)+' – '+Math.floor(game.convergence.seconds[2]+1e-6)+' s<br>':''}
    <b id="end-seed"></b>`;
  $('end-seed').textContent=game.seed;
  $('end-screen').classList.remove('hidden');
  state.paused = true;
}

// ---------- boutons de fin ----------
$('btn-again').onclick = () => {
  if (state.config) startGame({ ...state.config, seed: state.config.seed + '-r' + Math.floor(Math.random() * 1000) });
};
$('btn-menu').onclick = () => {
  cleanupGame();
  $('menu').classList.remove('hidden');
};

// débloque l'audio au premier geste utilisateur (politique navigateurs)
window.addEventListener('pointerdown', () => state.audio.ensure(), { once: true });

// Public query strings must never enable test commands.
const localTest = ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  || (location.protocol==='file:' && new URLSearchParams(location.search).get('debug')==='1');
if (localTest) {
  window.__COE = {
    state, execute, tick, DT, frame,
    debug: { makeUnit, applyDamage, defOf, findAnchor, unitDef, buildingDef, dist, buildingTilesFree, snapToTile,
      altAt: (x, z) => altAt(state.game.map, x, z), WATER_LEVEL },
    get input() { return state.input; },
    get help() { return state.help; },
    get buildMenu() { return state.buildMenu; },
    get hud() { return state.hud; },
  };
}

boot();
