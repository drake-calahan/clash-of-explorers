// Menu de construction modal (touche B) : liste des bâtiments constructibles
// avec raccourcis clavier 1-9. UI en français. Présentation uniquement.

import { canAfford, hasCompletedBuilding } from '../core/commands.js';

const RES_ICON = { food: '🌾', wood: '🪵', ironOre: '⛏', iron: '⚙', goldOre: '⛏', gold: '🪙' };

function costStr(cost) {
  const parts = [];
  for (const r of ['food', 'wood', 'iron', 'gold']) {
    if (cost && cost[r]) parts.push(`${Math.floor(cost[r])} ${RES_ICON[r]}`);
  }
  return parts.join(' ') || 'gratuit';
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function iconFor(bDef) {
  if ((bDef.tags || []).includes('wall')) return '🧱';
  if (bDef.attack) return '🗼';
  if (bDef.produces) return '🌾';
  if (bDef.refines) return '🔥';
  if ((bDef.trains || []).length) return '⚔';
  if (bDef.popCap) return '🏠';
  return '🏗';
}

export class BuildMenu {
  constructor(game, actions) {
    this.game = game;
    this.actions = actions; // { onPick(defId), onClose() }
    this._open = false;
    this.entries = []; // { def, disabled, reason }
    this._build();
  }

  get isOpen() { return this._open; }

  _build() {
    const el = document.createElement('div');
    el.id = 'build-menu';
    el.className = 'hidden';
    el.innerHTML = `
      <div id="build-menu-backdrop"></div>
      <div id="build-menu-panel">
        <div id="build-menu-head">
          <span>🏗 Construction <span class="dim">(ouvrier sélectionné requis)</span></span>
          <button id="build-menu-close" title="Fermer (B ou Échap)">✕</button>
        </div>
        <div id="build-menu-list"></div>
        <div id="build-menu-foot">Touches <b>1-9</b> ou clic pour choisir · <b>Échap</b> pour fermer · les <b>murs</b> se tracent en glissant</div>
      </div>`;
    document.getElementById('app').appendChild(el);
    this.el = el;
    this.list = el.querySelector('#build-menu-list');
    el.querySelector('#build-menu-backdrop').addEventListener('click', () => this.close());
    el.querySelector('#build-menu-close').addEventListener('click', () => this.close());
  }

  open() {
    this._refresh();
    this._open = true;
    this.el.classList.remove('hidden');
  }

  close() {
    if (!this._open) return;
    this._open = false;
    this.el.classList.add('hidden');
    if (this.actions.onClose) this.actions.onClose();
  }

  toggle() {
    if (this._open) this.close(); else this.open();
  }

  _refresh() {
    const g = this.game;
    const p = g.players[1];
    const faction = g.factions[p.factionId];
    this.entries = [];
    for (const bDef of faction.buildings) {
      if (bDef.isAnchor) continue;
      const missing = (bDef.requires || []).filter(r => !hasCompletedBuilding(g, 1, r));
      const afford = canAfford(p, bDef.cost);
      let reason = '';
      if (missing.length) {
        reason = 'Requiert : ' + missing.map(r => {
          const d = faction.buildings.find(b => b.id === r);
          return d ? d.name : r;
        }).join(', ');
      } else if (!afford) {
        reason = 'Ressources insuffisantes';
      }
      this.entries.push({ def: bDef, disabled: missing.length > 0 || !afford, reason });
    }
    this.list.innerHTML = this.entries.map((e, i) => `
      <button class="build-menu-row" data-idx="${i}" ${e.disabled ? 'disabled' : ''}>
        <span class="bm-key">${i < 9 ? i + 1 : '·'}</span>
        <span class="bm-icon">${iconFor(e.def)}</span>
        <span class="bm-name">${esc(e.def.name)}${(e.def.tags || []).includes('wall') ? ' <span class="bm-wall">glisser = ligne</span>' : ''}</span>
        <span class="bm-cost">${costStr(e.def.cost)}</span>
        ${e.reason ? `<span class="bm-reason">${esc(e.reason)}</span>` : ''}
      </button>`).join('');
    this.list.querySelectorAll('.build-menu-row').forEach(btn => {
      btn.addEventListener('click', () => this.pick(Number(btn.dataset.idx)));
    });
  }

  // choisit l'entrée d'index idx (0-based) ; retourne true si choisies
  pick(idx) {
    const e = this.entries[idx];
    if (!e || e.disabled) return false;
    this.close();
    this.actions.onPick(e.def.id);
    return true;
  }

  // gestion clavier quand le menu est ouvert ; retourne true si l'événement est consommé
  handleKey(e) {
    if (!this._open) return false;
    if (e.code === 'Escape' || e.code === 'KeyB') { this.close(); return true; }
    const m = e.code.match(/^Digit([1-9])$/);
    if (m) {
      this.pick(Number(m[1]) - 1);
      return true;
    }
    return true; // modal : tout le reste est ignoré
  }

  destroy() {
    this.el.remove();
  }
}
