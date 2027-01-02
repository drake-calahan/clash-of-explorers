// HUD DOM : barre de ressources, panneau de sélection, carte de commandes,
// tooltips, messages, alertes, aide au placement. UI en français.
// Look « poste de commandement » V2 (look.json ui) : icônes SVG inline
// (emblems.js ICONS), aucun emoji, ids/classes existants préservés.

import { unitDef, buildingDef, defOf } from '../core/entity.js';
import { canAfford, hasCompletedBuilding } from '../core/commands.js';
import { EMBLEMS, ICONS } from './emblems.js';

const RES_META = [
  { id: 'food', label: 'Nourriture', short: 'Vivres', icon: 'food' },
  { id: 'wood', label: 'Bois', short: 'Bois', icon: 'wood' },
  { id: 'ironOre', label: 'Minerai de fer', short: 'Min. fer', icon: 'ironOre' },
  { id: 'goldOre', label: "Minerai d'or", short: 'Min. or', icon: 'goldOre' },
  { id: 'iron', label: 'Fer', short: 'Fer', icon: 'iron' },
  { id: 'gold', label: 'Or', short: 'Or', icon: 'gold' },
];

const TAG_LABELS = {
  worker: 'Ouvrier', cavalry: 'Cavalerie', ranged: 'À distance', siege: 'Siège',
  stealth: 'Furtif', detector: 'Détecteur', hero: 'Héros', beast: 'Bête',
  flying: 'Volant', brace: 'Brace (anti-charge)', fear: 'Aura de peur',
  moraleImmune: 'Moral infaillible', elite: 'Élite', packBeast: 'Dépôt mobile',
  antiCavalry: 'Anti-cavalerie', wall: 'Mur',
};

function fmt(n) {
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return Math.floor(n).toString();
}
function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }

// Cost string with inline SVG resource icons (no emoji). Output is HTML.
const COST_ICON = { food: 'food', wood: 'wood', iron: 'iron', gold: 'gold' };
function costStr(cost) {
  const parts = [];
  for (const r of ['food', 'wood', 'iron', 'gold']) {
    if (cost[r]) parts.push(`<span class="cost-part">${fmt(cost[r])}${ICONS[COST_ICON[r]]}</span>`);
  }
  return parts.join('') || 'gratuit';
}
function timeStr(s) {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export class HUD {
  constructor(game, actions) {
    this.game = game;
    this.actions = actions; // { onTrain, onCancelTrain, onBuildSelect, onPack, onUnpack, onMoveBaseMode, onStop, onHold, onAttackMoveMode, onPause, onMute, onQuit }
    this.root = document.getElementById('hud');
    this.resBar = document.getElementById('res-bar');
    this.popEl = document.getElementById('pop-indicator');
    this.mechEl = document.getElementById('mechanic-indicator');
    this.clockEl = document.getElementById('clock');
    this.selEmpty = document.getElementById('sel-empty');
    this.selContent = document.getElementById('sel-content');
    this.cmdPanel = document.getElementById('command-panel');
    this.messagesEl = document.getElementById('messages');
    this.alertEl = document.getElementById('alert-banner');
    this.placementEl = document.getElementById('placement-hint');
    this.tooltipEl = document.getElementById('tooltip');
    this.selection = [];
    this.lastRes = {};
    this.alertTimer = 0;
    this.buildGroupOpen = false;
    this._lastPop = null;
    this._lastMech = null;

    this._buildResBar();
    this._bindTopButtons();
    this.root.classList.remove('hidden');
  }

  _buildResBar() {
    this.resBar.innerHTML = '';
    this.chips = {};
    for (const r of RES_META) {
      const chip = document.createElement('div');
      chip.className = 'res-chip';
      chip.innerHTML = `<span class="icon res-ic res-ic-${r.id}">${ICONS[r.icon]}</span>
        <span class="label">${r.short}</span>
        <span class="val" data-res="${r.id}">0</span>
        <span class="delta"></span>`;
      chip.title = r.label;
      this.resBar.appendChild(chip);
      this.chips[r.id] = chip;
    }
  }

  _bindTopButtons() {
    // Inline SVG icons replace the former emoji glyphs; ids and handlers unchanged.
    const setIcon = (id, name) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = ICONS[name];
      return el;
    };
    const pauseBtn = setIcon('btn-pause', 'pause');
    if (pauseBtn) {
      pauseBtn.classList.remove('active');
      pauseBtn.onclick = () => this.actions.onPause();
    }
    const muteBtn = setIcon('btn-mute', 'sound');
    if (muteBtn) muteBtn.onclick = () => this.actions.onMute();
    const quitBtn = setIcon('btn-quit', 'quit');
    if (quitBtn) quitBtn.onclick = () => this.actions.onQuit();
    const idleBtn = document.getElementById('btn-idle-worker');
    if (idleBtn) {
      // keep the existing badge span (#idle-count.idle-badge), prepend the icon
      if (!idleBtn.querySelector('svg')) idleBtn.insertAdjacentHTML('afterbegin', ICONS.idle);
      idleBtn.onclick = () => this.actions.onIdleWorker && this.actions.onIdleWorker();
    }
    const helpBtn = setIcon('btn-help', 'help');
    if (helpBtn) helpBtn.onclick = () => this.actions.onHelp && this.actions.onHelp();
    const speedEl = document.getElementById('speed-indicator');
    if (speedEl) speedEl.onclick = () => this.actions.onSpeedCycle && this.actions.onSpeedCycle();
    this.alertEl.onclick = () => this.actions.onAlertClick && this.actions.onAlertClick();
    this.alertEl.title = 'Cliquer pour centrer la caméra sur le point menacé';
    this.idleCountEl = document.getElementById('idle-count');
    this.idleBtnEl = idleBtn;
    this.speedEl = speedEl;
  }

  setSpeed(speed) {
    if (this.speedEl) this.speedEl.textContent = '×' + speed;
  }

  setSelection(ids) {
    this.selection = ids;
    this.renderSelection();
    this.renderCommands();
  }

  // ---------- update par frame ----------
  update(dt) {
    const g = this.game;
    const p = g.players[1];
    // ressources
    for (const r of RES_META) {
      const v = p.resources[r.id] || 0;
      const el = this.chips[r.id].querySelector('.val');
      const txt = fmt(v);
      if (el.textContent !== txt) {
        const prev = this.lastRes[r.id];
        el.textContent = txt;
        if (prev !== undefined && v > prev + 0.5) {
          const d = this.chips[r.id].querySelector('.delta');
          d.textContent = '+' + fmt1(v - prev);
          this.chips[r.id].classList.remove('flash');
          void this.chips[r.id].offsetWidth;
          this.chips[r.id].classList.add('flash');
          setTimeout(() => { d.textContent = ''; }, 1200);
        }
        this.lastRes[r.id] = v;
      }
    }
    // pop & mécanique (icônes SVG + texte, mis à jour seulement si ça change)
    const popTxt = `${p.popUsed}/${p.popCap}`;
    if (this._lastPop !== popTxt) {
      this._lastPop = popTxt;
      this.popEl.innerHTML = `${ICONS.pop}<span class="pop-val">${popTxt}</span>`;
    }
    this.popEl.style.color = p.popUsed >= p.popCap ? '#e8a090' : '';
    const mech = g.factionMechanics[p.factionId];
    let mechHtml = '';
    let mechTxt = '';
    if (mech && mech.supply) {
      let unsupplied = 0;
      for (const e of g.entities.values()) {
        if (e.type === 'unit' && e.owner === 1 && !e.dead && !e.supplied) unsupplied++;
      }
      if (unsupplied > 0) {
        mechTxt = `Hors ravitaillement : ${unsupplied}`;
        mechHtml = `${ICONS.warn}<span class="mech-txt">${mechTxt}</span>`;
      } else {
        mechTxt = 'Ravitaillement OK';
        mechHtml = `${ICONS.check}<span class="mech-txt">${mechTxt}</span>`;
      }
      this.mechEl.style.color = unsupplied > 0 ? '#e8a090' : '#a8c898';
    } else if (p.upkeepGoldPerMin > 0) {
      mechTxt = `Entretien : ${fmt1(p.upkeepGoldPerMin)}/min`;
      mechHtml = `${ICONS.gold}`;
      if (p.starved) {
        mechTxt += ' — TRÉSOR VIDE';
        mechHtml += `${ICONS.warn}<span class="mech-txt mech-strong">${mechTxt}</span>`;
      } else {
        mechHtml += `<span class="mech-txt">${mechTxt}</span>`;
      }
      this.mechEl.style.color = p.starved ? '#e8a090' : '#e6c35c';
    }
    if (this._lastMech !== mechTxt) {
      this._lastMech = mechTxt;
      this.mechEl.innerHTML = mechHtml;
      this.mechEl.title = mechTxt;
    }
    this.clockEl.textContent = timeStr(g.time);

    // compteur d'ouvriers inactifs (bouton topbar + touche .)
    if (this.idleCountEl) {
      let idle = 0;
      for (const e of g.entities.values()) {
        if (e.type !== 'unit' || e.owner !== 1 || e.dead) continue;
        const d = unitDef(g, e);
        if (!(d.tags || []).includes('worker')) continue;
        if (!e.order && e.routing <= 0) idle++;
      }
      this.idleCountEl.textContent = idle;
      this.idleCountEl.classList.toggle('hidden', idle === 0);
      if (this.idleBtnEl) this.idleBtnEl.classList.toggle('zero', idle === 0);
    }

    // alerte Ancrage attaqué (calculé par main via setAlert)
    if (this.alertTimer > 0) {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) this.alertEl.classList.add('hidden');
    }

    // rafraîchit le panneau de sélection (barres vivantes)
    this._refreshSelectionBars();
  }

  setAlert(text, duration = 3, x, z) {
    // icon + text span: textContent of #alert-banner stays exactly `text`
    this.alertEl.innerHTML = `<span class="alert-ic">${ICONS.warn}</span><span class="alert-txt"></span>`;
    this.alertEl.querySelector('.alert-txt').textContent = text;
    this.alertEl.classList.remove('hidden');
    this.alertTimer = duration;
    this.alertPos = (x !== undefined && z !== undefined) ? { x, z } : null;
  }

  message(text, type = '', duration = 4) {
    const el = document.createElement('div');
    el.className = 'msg ' + type;
    const ic = (type === 'error' || type === 'warn') ? ICONS.warn : (type === 'good' ? ICONS.check : '');
    el.innerHTML = `${ic ? `<span class="msg-ic">${ic}</span>` : ''}<span class="msg-txt"></span>`;
    el.querySelector('.msg-txt').textContent = text;
    this.messagesEl.prepend(el);
    while (this.messagesEl.children.length > 1 &&
      (this.messagesEl.children.length > 3 || this.messagesEl.scrollHeight > this.messagesEl.clientHeight)) {
      this.messagesEl.lastChild.remove();
    }
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.5s'; setTimeout(() => el.remove(), 500); }, duration * 1000);
  }

  setPlacementHint(defName, lineInfo) {
    if (defName) {
      let txt = `Placement : ${defName} — clic gauche pour poser, clic droit / Échap pour annuler (Maj = enchaîner)`;
      if (lineInfo) {
        txt = `Mur : glissez pour tracer une ligne — ${lineInfo.count} segment${lineInfo.count > 1 ? 's' : ''}`
          + ` · coût total ${lineInfo.cost}`
          + ` — relâchez pour construire, Échap pour annuler`;
      }
      this.placementEl.textContent = txt;
      this.placementEl.classList.remove('hidden');
    } else {
      this.placementEl.classList.add('hidden');
    }
  }

  showPause(paused) {
    let el = document.getElementById('pause-overlay');
    const btn = document.getElementById('btn-pause');
    if (btn) btn.classList.toggle('active', !!paused);
    if (paused) {
      if (!el) {
        el = document.createElement('div');
        el.id = 'pause-overlay';
        el.innerHTML = '<div class="pause-word">PAUSE</div><div class="pause-sub">Simulation suspendue — P pour reprendre</div>';
        this.root.appendChild(el);
      }
      el.classList.remove('hidden');
    } else if (el) {
      el.classList.add('hidden');
    }
  }

  // ---------- panneau de sélection ----------
  renderSelection() {
    const g = this.game;
    const ents = this.selection.map(id => g.entities.get(id)).filter(e => e && !e.dead);
    if (ents.length === 0) {
      this.selEmpty.classList.remove('hidden');
      this.selContent.classList.add('hidden');
      return;
    }
    this.selEmpty.classList.add('hidden');
    this.selContent.classList.remove('hidden');

    if (ents.length > 1) {
      // multi-sélection : compteur par type + effectif agrégé
      const counts = new Map();
      let totalPop = 0;
      for (const e of ents) {
        const def = e.type === 'unit' ? unitDef(g, e) : buildingDef(g, e);
        const key = def.name;
        counts.set(key, (counts.get(key) || 0) + 1);
        totalPop += e.type === 'unit' ? (def.pop || 1) : 1;
      }
      const totalHp = ents.reduce((s, e) => s + e.hp, 0);
      const totalMax = ents.reduce((s, e) => s + e.maxHp, 0);
      this.selContent.innerHTML = `
        <div class="sel-head">
          <div class="sel-portrait" style="background:#3a2f28">${ents.length}</div>
          <div class="sel-id">
            <div class="sel-name">${ents.length} unités sélectionnées</div>
            <div class="sel-sub">${[...counts.entries()].map(([n, c]) => `${c}× ${n}`).join(' · ')}</div>
            <div class="sel-count">Effectif : <b>${totalPop}</b></div>
          </div>
        </div>
        <div class="bar-row"><span class="bar-label">PV</span><div class="bar bar-hp"><div style="width:${(totalHp / totalMax * 100).toFixed(0)}%"></div></div><span class="bar-num">${Math.ceil(totalHp)}/${totalMax}</span></div>`;
      return;
    }

    const e = ents[0];
    const def = e.type === 'unit' ? unitDef(g, e) : buildingDef(g, e);
    const faction = g.factions[e.factionId];
    const hpPct = Math.max(0, e.hp / e.maxHp) * 100;
    const emblem = EMBLEMS[e.factionId] || '';
    let html = `
      <div class="sel-head">
        <div class="sel-portrait" style="--fc:${faction ? faction.color : '#555'};--fa:${faction ? faction.accent : '#999'};background:rgba(0,0,0,0.35)">${emblem || def.name[0]}</div>
        <div class="sel-id">
          <div class="sel-name">${def.name}</div>
          <div class="sel-sub">${e.type === 'unit' ? (def.role || 'Unité') : 'Bâtiment'} · ${faction ? faction.shortName : ''}${e.owner !== 1 ? ' (ennemi)' : ''}</div>
          ${e.type === 'unit' ? `<div class="sel-count">Effectif : <b>${def.pop || 1}</b></div>` : ''}
        </div>
      </div>
      <div class="bar-row"><span class="bar-label">PV</span>
        <div class="bar bar-hp ${hpPct < 30 ? 'low' : ''}"><div id="sel-hp-fill" style="width:${hpPct.toFixed(0)}%"></div></div>
        <span id="sel-hp-text" class="bar-num">${Math.ceil(e.hp)}/${e.maxHp}</span>
      </div>`;

    if (e.type === 'unit') {
      const mPct = e.moraleMax > 0 ? (e.morale / e.moraleMax) * 100 : 100;
      html += `
        <div class="bar-row"><span class="bar-label">Moral</span>
          <div class="bar bar-morale ${mPct < 30 ? 'low' : ''}"><div id="sel-morale-fill" style="width:${mPct.toFixed(0)}%"></div></div>
          <span class="bar-num">${Math.round(e.morale)}</span>
        </div>`;
      const stateLabels = {
        idle: 'En attente', moving: 'En déplacement', attacking: 'Au combat', gathering: 'Récolte',
        returning: 'Retour au dépôt', building: 'Construction', holding: 'Position tenue',
        routing: 'En déroute !',
      };
      // état pertinent remonté au-dessus des stats détaillées (visible sans défilement)
      html += `
        <div class="sel-state ${e.routing > 0 ? 'warn' : ''}"><span class="bar-label">État</span><b>${stateLabels[e.state] || e.state}</b>${e.supplied === false ? '<span class="tag warn">Hors ravitaillement</span>' : ''}</div>`;
      const tags = (def.tags || []).map(t => `<span class="tag">${TAG_LABELS[t] || t}</span>`).join('');
      html += `
        <div class="stat-grid">
          <span>Armure <b>${def.armor}</b> (${def.armorClass})</span>
          <span>Dégâts <b>${def.damage}</b> ${def.damageType}</span>
          <span>Portée <b>${def.range}</b> m</span>
          <span>Cadence <b>${def.attackRate}/s</b></span>
          <span>Précision <b>${def.precision}</b></span>
          <span>Agilité <b>${def.agility}</b></span>
          <span>Vitesse <b>${def.speed}</b> m/s</span>
          <span>Vision <b>${def.vision}</b> m</span>
        </div>`;
      if (def.gather && e.carry) {
        html += `<div class="stat-grid"><span>Transporte <b>${fmt1(e.carry.amount)}/${def.gather.capacity}</b> ${{ food: 'nourriture', wood: 'bois', ironOre: 'minerai de fer', goldOre: "minerai d'or" }[e.carry.res] || e.carry.res}</span></div>`;
      }
      if (def.upkeep && (def.upkeep.gold || def.upkeep.food)) {
        html += `<div class="stat-grid"><span>Entretien <b>${fmt1(def.upkeep.gold || 0)} or/min</b></span></div>`;
      }
      if (def.respawn && !e.respawnUsed) html += `<div class="tag-row"><span class="tag">Revient à la mort (1×)</span></div>`;
      if (def.respawn && e.respawnUsed) html += `<div class="tag-row"><span class="tag warn">Immortalité épuisée</span></div>`;
      if (tags) html += `<div class="tag-row">${tags}</div>`;
    } else {
      // bâtiment
      const bDef = def;
      html += `<div class="stat-grid">
        <span>Armure <b>${bDef.armor}</b></span>
        <span>Vision <b>${bDef.vision}</b> m</span>
        ${bDef.popCap ? `<span>Population <b>+${bDef.popCap}</b></span>` : ''}
        ${bDef.attack ? `<span>Attaque <b>${bDef.attack.damage}</b> à ${bDef.attack.range} m</span>` : ''}
        ${bDef.produces ? `<span>Produit <b>+${bDef.produces.rate}/s</b> ${{ food: 'nourriture', gold: 'or' }[bDef.produces.resource] || bDef.produces.resource}</span>` : ''}
        ${bDef.refines ? `<span>Raffine <b>${bDef.refines.ratio}→1</b> ${{ ironOre: 'fer', goldOre: 'or' }[bDef.refines.input] || bDef.refines.input}</span>` : ''}
      </div>`;
      if (e.built < 1) {
        html += `<div class="bar-row"><span class="bar-label">Chantier</span><div class="bar bar-build"><div style="width:${(e.built * 100).toFixed(0)}%"></div></div><span class="bar-num">${(e.built * 100).toFixed(0)}%</span></div>`;
      }
      if (bDef.mobile) {
        html += `<div class="tag-row"><span class="tag">${e.packed ? 'Empaqueté (mobile)' : 'Déployé'}</span></div>`;
      }
      if (e.queue && e.queue.length > 0) {
        html += '<div class="queue-label">File de production :</div>';
        e.queue.forEach((job, i) => {
          const uDef = defOf(g, e.factionId, job.defId);
          const pct = (1 - job.timeLeft / job.total) * 100;
          html += `<div class="queue-row" data-queue-index="${i}">
            <span class="queue-name">${uDef ? uDef.name : job.defId}</span>
            <div class="bar bar-build"><div style="width:${pct.toFixed(0)}%"></div></div>
            <button data-cancel="${i}" title="Annuler (remboursé)">${ICONS.cross}</button>
          </div>`;
        });
      }
    }
    this.selContent.innerHTML = html;
    // boutons d'annulation de file
    this.selContent.querySelectorAll('button[data-cancel]').forEach(btn => {
      btn.onclick = () => this.actions.onCancelTrain(e.id, Number(btn.dataset.cancel));
    });
  }

  _refreshSelectionBars() {
    const g = this.game;
    const ents = this.selection.map(id => g.entities.get(id)).filter(e => e && !e.dead);
    if (ents.length !== 1) return;
    const e = ents[0];
    const hpFill = document.getElementById('sel-hp-fill');
    if (hpFill) {
      const pct = Math.max(0, e.hp / e.maxHp) * 100;
      hpFill.style.width = pct.toFixed(0) + '%';
      const txt = document.getElementById('sel-hp-text');
      if (txt) txt.textContent = `${Math.ceil(e.hp)}/${e.maxHp}`;
    }
    const mFill = document.getElementById('sel-morale-fill');
    if (mFill && e.type === 'unit') {
      mFill.style.width = (e.moraleMax > 0 ? (e.morale / e.moraleMax) * 100 : 100).toFixed(0) + '%';
    }
  }

  // ---------- carte de commandes ----------
  renderCommands() {
    const g = this.game;
    const p = g.players[1];
    const faction = g.factions[p.factionId];
    const ents = this.selection.map(id => g.entities.get(id)).filter(e => e && !e.dead && e.owner === 1);
    this.cmdPanel.innerHTML = '';
    if (ents.length === 0) return;

    const units = ents.filter(e => e.type === 'unit');
    const buildings = ents.filter(e => e.type === 'building');
    const workers = units.filter(u => (unitDef(g, u).tags || []).includes('worker'));
    const army = units.filter(u => !(unitDef(g, u).tags || []).includes('worker'));

    const addGroup = (label) => {
      const el = document.createElement('div');
      el.className = 'cmd-group-label';
      el.textContent = label;
      this.cmdPanel.appendChild(el);
    };
    const addBtn = (opts) => {
      const btn = document.createElement('button');
      btn.className = 'cmd-btn' + (opts.active ? ' active' : '');
      btn.disabled = !!opts.disabled;
      btn.innerHTML = `<span class="cmd-icon">${ICONS[opts.icon] || ICONS.dot}</span>
        <span class="cmd-name">${opts.name}</span>
        ${opts.cost && !(opts.disabled && opts.reason) ? `<span class="cmd-cost">${opts.cost}</span>` : ''}
        ${opts.key ? `<span class="cmd-key">${opts.key}</span>` : ''}
        ${opts.disabled && opts.reason ? `<span class="cmd-reason">${opts.reason}</span>` : ''}`;
      btn.onclick = opts.onClick;
      if (opts.tooltip) this._attachTooltip(btn, opts.tooltip);
      this.cmdPanel.appendChild(btn);
      return btn;
    };

    // --- ordres militaires ---
    if (army.length > 0 || workers.length > 0) {
      addGroup('Ordres');
      addBtn({ icon: 'attack', name: 'Attaque-dépl.', key: 'A', onClick: () => this.actions.onAttackMoveMode(), tooltip: { name: 'Attaque-déplacement (A)', desc: 'Avance en engageant tout ennemi rencontré.' } });
      addBtn({ icon: 'stop', name: 'Stop', key: 'S', onClick: () => this.actions.onStop(), tooltip: { name: 'Stop (S)', desc: 'Annule l\'ordre en cours.' } });
      addBtn({ icon: 'hold', name: 'Tenir', key: 'H', onClick: () => this.actions.onHold(), tooltip: { name: 'Tenir position (H)', desc: 'Reste sur place et n\'attaque que à portée.' } });
    }

    // --- construction (ouvriers) ---
    if (workers.length > 0) {
      addGroup('Construire (ouvriers)');
      for (const bDef of faction.buildings) {
        if (bDef.isAnchor) continue;
        const missing = (bDef.requires || []).filter(r => !hasCompletedBuilding(g, 1, r));
        const afford = canAfford(p, bDef.cost);
        const disabled = missing.length > 0 || !afford;
        let reqTxt = '';
        if (missing.length > 0) {
          reqTxt = 'Requiert : ' + missing.map(r => {
            const d = faction.buildings.find(b => b.id === r);
            return d ? d.name : r;
          }).join(', ');
        }
        addBtn({
          icon: bDef.attack ? 'tower' : (bDef.produces ? 'food' : (bDef.refines ? 'fire' : ((bDef.trains || []).length ? 'attack' : 'house'))),
          name: bDef.name.length > 16 ? bDef.name.slice(0, 15) + '…' : bDef.name,
          cost: costStr(bDef.cost),
          disabled,
          reason: missing.length > 0 ? reqTxt : (!afford ? 'Ressources insuffisantes' : ''),
          onClick: () => this.actions.onBuildSelect(bDef.id),
          tooltip: {
            name: bDef.name,
            desc: bDef.desc,
            stats: `PV ${bDef.hp} · Armure ${bDef.armor} · ${bDef.buildTime}s`,
            cost: 'Coût : ' + costStr(bDef.cost),
            req: reqTxt || (!afford ? 'Ressources insuffisantes' : ''),
          },
        });
      }
    }

    // --- production (bâtiments sélectionnés) ---
    for (const b of buildings) {
      const bDef = buildingDef(g, b);
      if (!(bDef.trains || []).length) continue;
      addGroup('Former — ' + bDef.name);
      for (const uId of bDef.trains) {
        const uDef = defOf(g, b.factionId, uId);
        if (!uDef) continue;
        const missing = (uDef.requires || []).filter(r => !hasCompletedBuilding(g, 1, r));
        const afford = canAfford(p, uDef.cost);
        const popOk = p.popUsed + b.queue.reduce((s, j) => s + j.pop, 0) + (uDef.pop || 1) <= p.popCap;
        const disabled = b.built < 1 || b.packed || missing.length > 0 || !afford || !popOk;
        let reqTxt = '';
        if (missing.length) reqTxt = 'Requiert : ' + missing.map(r => (faction.buildings.find(x => x.id === r) || {}).name || r).join(', ');
        else if (!popOk) reqTxt = 'Population maximale atteinte';
        else if (!afford) reqTxt = 'Ressources insuffisantes';
        // raison courte affichée sur la carte (le détail complet reste dans l'infobulle)
        let reason = '';
        if (b.built < 1) reason = 'Chantier en cours';
        else if (b.packed) reason = 'Base empaquetée';
        else if (missing.length) reason = reqTxt;
        else if (!popOk) reason = 'Population max';
        else if (!afford) reason = 'Ressources insuffisantes';
        const inQueue = b.queue.filter(j => j.defId === uId).length;
        addBtn({
          icon: (uDef.tags || []).includes('worker') ? 'idle' : ((uDef.tags || []).includes('ranged') ? 'bow' : ((uDef.tags || []).includes('cavalry') ? 'horse' : 'attack')),
          name: (uDef.name.length > 16 ? uDef.name.slice(0, 15) + '…' : uDef.name) + (inQueue ? ` (${inQueue})` : ''),
          cost: costStr(uDef.cost),
          disabled,
          reason,
          onClick: () => this.actions.onTrain(b.id, uId),
          tooltip: {
            name: uDef.name + (inQueue ? ` — ${inQueue} en file` : ''),
            desc: uDef.desc,
            stats: `PV ${uDef.hp} · Dégâts ${uDef.damage} ${uDef.damageType} · Armure ${uDef.armor} · Portée ${uDef.range}m · ${uDef.buildTime}s · Pop ${uDef.pop}`,
            cost: 'Coût : ' + costStr(uDef.cost) + (uDef.upkeep && uDef.upkeep.gold ? ` · Entretien ${uDef.upkeep.gold} or/min` : ''),
            req: reqTxt,
          },
        });
      }
    }

    // --- base mobile ---
    for (const b of buildings) {
      const bDef = buildingDef(g, b);
      if (!bDef.mobile) continue;
      addGroup('Base mobile');
      if (!b.packed) {
        addBtn({ icon: 'pack', name: 'Empaqueter', disabled: b.packTarget === 'pack', reason: 'En cours…', onClick: () => this.actions.onPack(b.id), tooltip: { name: 'Empaqueter la base', desc: `Prend ${bDef.mobile.packTime}s. Pendant le transport : plus de production ni dépôt.` } });
      } else {
        addBtn({ icon: 'unpack', name: 'Dépaqueter', disabled: b.packTarget === 'unpack', reason: 'En cours…', onClick: () => this.actions.onUnpack(b.id), tooltip: { name: 'Dépaqueter la base', desc: `Prend ${bDef.mobile.packTime}s pour redeployer.` } });
        addBtn({ icon: 'move', name: 'Déplacer', onClick: () => this.actions.onMoveBaseMode(b.id), tooltip: { name: 'Déplacer la base', desc: 'Puis clic droit sur le sol pour choisir la destination.' } });
      }
    }
  }

  _attachTooltip(btn, tt) {
    btn.addEventListener('mouseenter', () => {
      const rect = btn.getBoundingClientRect();
      this.tooltipEl.innerHTML = `
        <div class="tt-name">${tt.name}</div>
        ${tt.desc ? `<div class="tt-desc">${tt.desc}</div>` : ''}
        ${tt.stats ? `<div class="tt-stats">${tt.stats}</div>` : ''}
        ${tt.cost ? `<div class="tt-cost">${tt.cost}</div>` : ''}
        ${tt.req ? `<div class="tt-req">${tt.req}</div>` : ''}`;
      this.tooltipEl.classList.remove('hidden');
      // Largeur réelle mesurée au lieu de la constante 280 px : le max-width de
      // #tooltip est mis à l'échelle en CSS sur les grandes résolutions (KI-23,
      // media query ≥2000 px) — le centrage et le clamp droit doivent suivre la
      // largeur effective. Sans effet de bord à ≤1999 px (mesure ≈ constante).
      const tw = this.tooltipEl.offsetWidth;
      let x = rect.left + rect.width / 2 - tw / 2;
      x = Math.max(8, Math.min(window.innerWidth - tw - 8, x));
      this.tooltipEl.style.left = x + 'px';
      this.tooltipEl.style.top = Math.max(8, rect.top - this.tooltipEl.offsetHeight - 8) + 'px';
    });
    btn.addEventListener('mouseleave', () => this.tooltipEl.classList.add('hidden'));
  }

  setMuted(muted) {
    const button = document.getElementById('btn-mute');
    button.innerHTML = muted ? ICONS.muted : ICONS.sound;
    button.title = muted ? 'Réactiver le son (M)' : 'Couper le son (M)';
    button.setAttribute('aria-label','Son coupé');
    button.setAttribute('aria-pressed',String(muted));
    button.classList.toggle('active',muted);
  }

  destroy() {
    for (const id of ['btn-pause','btn-mute','btn-quit','btn-idle-worker','btn-help','speed-indicator']) {
      const el = document.getElementById(id);
      if (el) el.onclick = null;
    }
    this.alertEl.onclick = null;
    this.cmdPanel.replaceChildren();
    this.selContent.replaceChildren();
    this.root.classList.add('hidden');
    this.messagesEl.replaceChildren();
    this.alertEl.classList.add('hidden');
    this.placementEl.classList.add('hidden');
    this.tooltipEl.classList.add('hidden');
    const po = document.getElementById('pause-overlay');
    if (po) po.remove();
  }
}
