// Overlay d'aide en jeu (F1) : Règles, Commandes, Codex (unités & bâtiments),
// Conseils, Options. UI en français. Présentation uniquement — ne touche jamais
// à l'état de simulation (les options passent par actions.onSettingChange).

import { TYPE_MULT } from '../core/combat.js';

const ARMOR_LABELS = { light: 'Légère', medium: 'Moyenne', heavy: 'Lourde', fortification: 'Fortification', beast: 'Bête', spirit: 'Esprit' };
const TYPE_LABELS = { slash: 'Tranchant', pierce: 'Perforant', blunt: 'Contondant', fire: 'Feu', magic: 'Magie' };
const RES_ICON = { food: '🌾', wood: '🪵', ironOre: '⛏', iron: '⚙', goldOre: '⛏', gold: '🪙' };
const TAG_LABELS = {
  worker: 'Ouvrier', cavalry: 'Cavalerie', ranged: 'À distance', siege: 'Siège',
  stealth: 'Furtif', detector: 'Détecteur', hero: 'Héros', beast: 'Bête',
  flying: 'Volant', brace: 'Brace (anti-charge)', fear: 'Aura de peur',
  moraleImmune: 'Moral infaillible', elite: 'Élite', packBeast: 'Dépôt mobile',
  antiCavalry: 'Anti-cavalerie', wall: 'Mur', healer: 'Soigneur',
};

function fmt(n) {
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return Math.floor(n).toString();
}
function costStr(cost) {
  const parts = [];
  for (const r of ['food', 'wood', 'ironOre', 'iron', 'goldOre', 'gold']) {
    if (cost && cost[r]) parts.push(`${fmt(cost[r])} ${RES_ICON[r]}`);
  }
  return parts.join(' ') || 'gratuit';
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// multiplicateurs d'un type de dégât contre chaque classe d'armure
export function effectiveness(damageType) {
  const row = TYPE_MULT[damageType] || {};
  return Object.entries(row).map(([cls, m]) => ({ cls, m }));
}
// types de dégâts qui font mal à une classe d'armure donnée (≥ 1.25)
export function threatsTo(armorClass) {
  const out = [];
  for (const [t, row] of Object.entries(TYPE_MULT)) {
    if ((row[armorClass] ?? 1) >= 1.25) out.push(t);
  }
  return out;
}

const COMMANDS_ROWS = [
  ['Clic gauche', 'Sélectionner · glisser = rectangle · double-clic = tout le même type à l\'écran'],
  ['Clic droit (sol)', 'Déplacer · <b>Maj + clic droit</b> = ajouter à la file d\'ordres'],
  ['Clic droit (ennemi)', 'Attaquer'],
  ['Clic droit (ressource)', 'Récolter avec les ouvriers sélectionnés'],
  ['Clic droit (bâtiment ami inachevé)', 'Assister la construction (ouvriers)'],
  ['Clic droit (bâtiment ami endommagé)', 'Réparer (ouvriers / ingénieurs)'],
  ['Clic droit (bâtiment de production sélectionné)', 'Définir le point de ralliement (sur une ressource = récolte auto)'],
  ['A puis clic droit', 'Attaque-déplacement (engage tout ennemi rencontré)'],
  ['S / H', 'Stop / Tenir position'],
  ['B', 'Menu de construction modal (touches 1-9 pour choisir)'],
  ['Glisser avec un mur sélectionné', 'Tracer une ligne de murs d\'un seul geste'],
  ['F1', 'Cette aide (Règles · Commandes · Codex · Conseils · Options)'],
  ['.', 'Sélectionner l\'ouvrier inactif suivant (et centrer la caméra)'],
  ['C', 'Suivre une unité sélectionnée ou retrouver la vue tactique'],
  ['F2 / F4', 'Sélectionner toute l\'armée / tous les ouvriers'],
  ['Ctrl+1..9 puis 1..9', 'Assigner / rappeler un groupe de contrôle (double-tap = centrer)'],
  ['Espace', 'Centrer sur votre Ancrage'],
  ['Clic sur la bannière d\'alerte', 'Centrer la caméra sur le point menacé'],
  ['Clic droit sur la minimap', 'Ordre de déplacement à cet endroit'],
  ['- / =', 'Ralentir / accélérer la partie (×0.5 à ×3)'],
  ['WASD / bords d\'écran', 'Déplacer la caméra · molette = zoom · Q/E = rotation'],
  ['P / M / Échap', 'Pause / son / annuler (placement, mode, sélection)'],
];

export class HelpOverlay {
  constructor(game, actions) {
    this.game = game;
    this.actions = actions; // { onClose, onSettingChange(key,value), getSettings() }
    this.tab = 'regles';
    this.codexFaction = game.players[1].factionId;
    this.codexSearch = '';
    this._open = false;
    this._build();
  }

  _build() {
    const el = document.createElement('div');
    el.id = 'help-overlay';
    el.className = 'hidden';
    el.innerHTML = `
      <div id="help-backdrop"></div>
      <div id="help-panel">
        <div id="help-head">
          <div id="help-title">📖 Aide — Clash of Explorers</div>
          <div id="help-tabs">
            <button data-tab="regles" class="active">Règles</button>
            <button data-tab="commandes">Commandes</button>
            <button data-tab="codex">Codex</button>
            <button data-tab="conseils">Conseils</button>
            <button data-tab="options">Options</button>
          </div>
          <button id="help-close" title="Fermer (F1 ou Échap)">✕</button>
        </div>
        <div id="help-body"></div>
        <div id="help-foot">F1 ou Échap pour fermer · la partie est en pause pendant la lecture</div>
      </div>`;
    document.getElementById('app').appendChild(el);
    this.el = el;
    this.body = el.querySelector('#help-body');
    el.querySelector('#help-backdrop').addEventListener('click', () => this.close());
    el.querySelector('#help-close').addEventListener('click', () => this.close());
    el.querySelectorAll('#help-tabs button').forEach(b => {
      b.addEventListener('click', () => this.setTab(b.dataset.tab));
    });
  }

  get isOpen() { return this._open; }

  open(tab) {
    if (tab) this.tab = tab;
    this._open = true;
    this.el.classList.remove('hidden');
    this.render();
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

  setTab(tab) {
    this.tab = tab;
    this.el.querySelectorAll('#help-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    this.render();
  }

  render() {
    this.el.querySelectorAll('#help-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === this.tab));
    switch (this.tab) {
      case 'regles': this.body.innerHTML = this._renderRules(); break;
      case 'commandes': this.body.innerHTML = this._renderCommands(); break;
      case 'codex': this._renderCodex(); break;
      case 'conseils': this.body.innerHTML = this._renderTips(); break;
      case 'options': this._renderOptions(); break;
    }
    this.body.scrollTop = 0;
  }

  // ---------- Règles ----------
  _renderRules() {
    const g = this.game;
    const rows = Object.entries(TYPE_MULT).map(([t, row]) => {
      const cells = Object.entries(row).map(([c, m]) => {
        const cls = m >= 1.25 ? 'good' : (m <= 0.75 ? 'bad' : '');
        return `<td class="${cls}">${m}×</td>`;
      }).join('');
      return `<tr><th>${TYPE_LABELS[t] || t}</th>${cells}</tr>`;
    }).join('');
    const armorHeaders = Object.keys(TYPE_MULT.slash).map(c => `<th>${ARMOR_LABELS[c] || c}</th>`).join('');
    const factionRows = Object.values(g.factions).map(f => `
      <tr><td style="color:${f.accent}"><b>${esc(f.shortName)}</b></td><td>${esc((f.bonuses || [])[0] || '')}</td><td>${esc((f.weaknesses || [])[0] || '')}</td></tr>`).join('');
    return `
      <h3>🎯 Objectif</h3>
      <p>Détruisez <b>l'Ancrage adverse</b> (château, Grande Nef, caravane… selon la faction).
      Chaque faction défend le sien : s'il tombe, son expédition est coupée du monde et la partie est perdue.</p>
      ${g.convergence?.steles?.length ? `<h3>Convergence</h3>
      <p>Les stèles s’éveillent après <b>${g.match.front?'15 secondes':'8 minutes'}</b>. Prenez deux des trois stèles et cumulez 240 secondes de contrôle. Une stèle contestée ou en cours de neutralisation ne rapporte rien. La troisième sécurise votre avance sans accélérer le décompte.</p>
      <p>Pour prendre une stèle neutre, maintenez au moins <b>2 points de population</b> de combattants terrestres dans un rayon de 7 m pendant 10 secondes sans opposition. Un seul combattant adverse suffit à contester. Les ouvriers, engins de siège, bêtes de somme, unités en fuite, invisibles ou volantes ne comptent pas.</p>
      <p>Cliquez sur Nord, Gué ou Sud pour voir le secteur. Un clic droit sur son nom y envoie votre sélection en attaque. Choisissez une formation au-dessus du panneau des ordres pour coordonner la marche.</p>` : ''}
      ${g.match.front ? `<h3>Fer de lance</h3>
      <p>La Garde et le Soutien attaquent le gué. La Percée part au ${g.map.spawns[0].x<g.convergence.steles[1].x?'sud':'nord'}. Sélectionnez un groupe à gauche, ou double-cliquez pour le retrouver. Sa barre indique les points de vie restants de ses membres en vie.</p>
      <p>À 25 secondes, choisissez une stèle puis appelez un détachement à droite. Il part de votre base, rejoint le groupe du même nom et mobilise 6 places. Les trois choix partagent un délai de 55 secondes. Prévoyez des logements avant de remplir vos files de recrutement.</p>` : ''}
      <p>Après 35 minutes, le temps de Convergence départage les camps, puis la proportion de vie restante de chaque Ancrage.</p>
      <h3>⛏ Ressources & raffinage</h3>
      <ul>
        <li><b>Nourriture</b> 🌾 et <b>bois</b> 🪵 : récoltés directement par vos ouvriers (clic droit sur la ressource).</li>
        <li><b>Minerai de fer</b> ⛏ et <b>minerai d'or</b> ⛏ sont des ressources <b>brutes</b> : ils doivent être
        <b>raffinés</b> (2 brut → 1 raffiné) dans un bâtiment dédié (bas-fourneau, fonderie…) pour devenir du
        <b>fer</b> ⚙ et de l'<b>or</b> 🪙 utilisables. Le raffinage est automatique tant que le bâtiment est debout.</li>
        <li>Dépôt des ressources : à l'Ancrage ou à tout bâtiment <b>point de dépôt</b>. Les nœuds s'épuisent.</li>
        <li>Chaque faction a sa propre source de nourriture : pêche/chasse (Vikings), rizières (Empire),
        fermes (Royaume), jardins d'oasis et troupeaux (Perles).</li>
      </ul>
      <h3>👥 Population</h3>
      <p>Chaque unité consomme de la population. Le plafond vient de vos <b>maisons/tentes</b> et de votre Ancrage. Fer de lance accorde 30 places supplémentaires.
      À court de pop ? Construisez des maisons.</p>
      <h3>⚔ Combat : types de dégâts × classes d'armure</h3>
      <p>Les dégâts sont multipliés selon le type d'attaque et la classe d'armure de la cible
      (<span class="good">vert ≥ 1.25×</span>, <span class="bad">rouge ≤ 0.75×</span>) :</p>
      <table class="help-table"><tr><th></th>${armorHeaders}</tr>${rows}</table>
      <ul>
        <li><b>Altitude</b> : tirer depuis &gt; 2 m plus haut donne +10 % de portée.</li>
        <li><b>Charge</b> (cavalerie) : bonus de dégâts à la charge ; les unités <b>brace</b> (piquiers) l'annulent et renvoient 50 % des dégâts.</li>
        <li><b>Embuscade</b> (furtifs, ou depuis une forêt) : première attaque ×1,5 + forte perte de moral adverse. Les <b>détecteurs</b> révèlent les furtifs.</li>
      </ul>
      <h3>💀 Moral</h3>
      <p>Le moral baisse avec les pertes, les alliés tués à proximité, les auras de peur.
      &gt; 60 stable · 30-60 <b>ébranlé</b> (-20 % dégâts) · &lt; 30 <b>chancelant</b> (-40 %) · 0 = <b>déroute</b> (fuite 8 s incontrôlable).
      Regen hors combat, accélérée près d'un héros ou de l'Ancrage. Les unités <b>moral infaillible</b> ne fuient jamais.</p>
      <h3>🏰 Mécaniques de faction</h3>
      <table class="help-table">
        <tr><th>Faction</th><th>Point fort</th><th>Point faible</th></tr>
        ${factionRows}
      </table>
      <ul>
        <li><b>Empire</b> : <b>ravitaillement</b> — à &gt; 40 m d'une source de supply : -25 % vitesse, -20 % dégâts. Étendez la zone avec des postes de ravitaillement.</li>
        <li><b>Royaume</b> : <b>entretien</b> — chaque soldat consomme de l'or/min. Trésor vide : -30 % dégâts puis désertions.</li>
        <li><b>Perles</b> : <b>Immortels</b> — reviennent à la vie une fois (15 s, 50 % pv).</li>
        <li><b>Vikings</b> : <b>Grande Nef mobile</b> (empaqueter/déplacer) et embuscades renforcées en forêt.</li>
      </ul>
      <h3>🗺 Brouillard de guerre</h3>
      <p>Les ennemis ne sont visibles que dans la <b>vision</b> de vos unités et bâtiments. Explorez avec des éclaireurs rapides.</p>`;
  }

  // ---------- Commandes ----------
  _renderCommands() {
    const rows = COMMANDS_ROWS.map(([k, v]) => `<tr><td class="cmd-key-cell">${k}</td><td>${v}</td></tr>`).join('');
    return `<h3>⌨ Commandes</h3><table class="help-table commands">${rows}</table>`;
  }

  // ---------- Codex ----------
  _renderCodex() {
    const g = this.game;
    const factions = Object.values(g.factions);
    if (!factions.find(f => f.id === this.codexFaction)) this.codexFaction = factions[0].id;
    const f = g.factions[this.codexFaction];
    const q = this.codexSearch.toLowerCase();
    const match = (d) => !q || d.name.toLowerCase().includes(q) || (d.desc || '').toLowerCase().includes(q) || (d.role || '').toLowerCase().includes(q);

    this.body.innerHTML = `
      <div id="codex-bar">
        <select id="codex-faction">${factions.map(x => `<option value="${x.id}" ${x.id === f.id ? 'selected' : ''}>${esc(x.shortName)}</option>`).join('')}</select>
        <input id="codex-search" type="text" placeholder="Rechercher (nom, rôle, description…)" value="${esc(this.codexSearch)}">
        <span id="codex-count"></span>
      </div>
      <div id="codex-list"></div>`;

    const sel = this.body.querySelector('#codex-faction');
    sel.addEventListener('change', () => { this.codexFaction = sel.value; this._renderCodex(); });
    const search = this.body.querySelector('#codex-search');
    search.addEventListener('input', () => { this.codexSearch = search.value; this._renderCodexList(); });
    this._renderCodexList();
    // garde le focus dans la recherche après re-render
    if (this.codexSearch) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
  }

  _renderCodexList() {
    const g = this.game;
    const f = g.factions[this.codexFaction];
    const q = this.codexSearch.toLowerCase();
    const match = (d) => !q || d.name.toLowerCase().includes(q) || (d.desc || '').toLowerCase().includes(q) || (d.role || '').toLowerCase().includes(q);
    const list = this.body.querySelector('#codex-list');
    if (!list) return;
    const nameOf = (id) => {
      const d = f.units.find(u => u.id === id) || f.buildings.find(b => b.id === id);
      return d ? d.name : id;
    };
    let html = '';
    let count = 0;

    const units = f.units.filter(match);
    if (units.length) {
      html += '<h3>⚔ Unités</h3>';
      for (const u of units) {
        count++;
        const eff = effectiveness(u.damageType).filter(e => e.m >= 1.25).map(e => ARMOR_LABELS[e.cls] || e.cls);
        const weak = threatsTo(u.armorClass).map(t => TYPE_LABELS[t] || t);
        const tags = (u.tags || []).map(t => `<span class="tag">${TAG_LABELS[t] || t}</span>`).join('');
        html += `
          <div class="codex-entry">
            <div class="codex-name">${esc(u.name)} <span class="codex-role">${esc(u.role || '')}</span></div>
            <div class="codex-desc">${esc(u.desc || '')}</div>
            <div class="codex-stats">
              <span>PV <b>${u.hp}</b></span><span>Armure <b>${u.armor}</b> (${ARMOR_LABELS[u.armorClass] || u.armorClass})</span>
              <span>Dégâts <b>${u.damage}</b> ${TYPE_LABELS[u.damageType] || u.damageType}</span><span>Portée <b>${u.range}</b> m</span>
              <span>Cadence <b>${u.attackRate}/s</b></span><span>Précision <b>${u.precision}</b></span>
              <span>Vitesse <b>${u.speed}</b> m/s</span><span>Vision <b>${u.vision}</b> m</span>
              <span>Moral max <b>${u.moraleMax}</b></span><span>Pop <b>${u.pop}</b></span>
            </div>
            <div class="codex-meta">
              <span>Coût : <b>${costStr(u.cost)}</b></span><span>Formation : <b>${u.buildTime}s</b></span>
              <span>Formé à : <b>${(u.trainsAt || []).map(nameOf).join(', ') || '—'}</b></span>
              ${(u.requires || []).length ? `<span>Requiert : <b>${u.requires.map(nameOf).join(', ')}</b></span>` : ''}
              ${u.upkeep && u.upkeep.gold ? `<span>Entretien : <b>${u.upkeep.gold} or/min</b></span>` : ''}
            </div>
            <div class="codex-meta">
              ${eff.length ? `<span class="good">Efficace contre : <b>${eff.join(', ')}</b></span>` : ''}
              ${weak.length ? `<span class="bad">Vulnérable à : <b>${weak.join(', ')}</b></span>` : ''}
            </div>
            ${tags ? `<div class="tag-row">${tags}</div>` : ''}
          </div>`;
      }
    }
    const buildings = f.buildings.filter(match);
    if (buildings.length) {
      html += '<h3>🏰 Bâtiments</h3>';
      for (const b of buildings) {
        count++;
        const tags = (b.tags || []).map(t => `<span class="tag">${TAG_LABELS[t] || t}</span>`).join('');
        const extra = [];
        if (b.popCap) extra.push(`Pop <b>+${b.popCap}</b>`);
        if (b.attack) extra.push(`Attaque <b>${b.attack.damage}</b> à <b>${b.attack.range} m</b>`);
        if (b.produces) extra.push(`Produit <b>+${b.produces.rate}/s</b> ${RES_ICON[b.produces.resource] || b.produces.resource}`);
        if (b.refines) extra.push(`Raffine <b>${b.refines.ratio}→1</b> ${RES_ICON[b.refines.input] || ''} → ${RES_ICON[b.refines.output] || b.refines.output}`);
        if (b.dropoff) extra.push('Point de dépôt');
        if (b.mobile) extra.push('Base mobile (empaquetable)');
        if (b.nearWater) extra.push('À construire près de l\'eau');
        html += `
          <div class="codex-entry">
            <div class="codex-name">${esc(b.name)} ${b.isAnchor ? '<span class="tag">Ancrage</span>' : ''}</div>
            <div class="codex-desc">${esc(b.desc || '')}</div>
            <div class="codex-stats">
              <span>PV <b>${b.hp}</b></span><span>Armure <b>${b.armor}</b></span>
              <span>Vision <b>${b.vision}</b> m</span><span>Empreinte <b>${b.footprint.w}×${b.footprint.h}</b></span>
              ${extra.map(e => `<span>${e}</span>`).join('')}
            </div>
            <div class="codex-meta">
              <span>Coût : <b>${costStr(b.cost)}</b></span><span>Construction : <b>${b.buildTime}s</b></span>
              ${(b.trains || []).length ? `<span>Forme : <b>${b.trains.map(nameOf).join(', ')}</b></span>` : ''}
              ${(b.requires || []).length ? `<span>Requiert : <b>${b.requires.map(nameOf).join(', ')}</b></span>` : ''}
            </div>
            ${tags ? `<div class="tag-row">${tags}</div>` : ''}
          </div>`;
      }
    }
    if (!count) html = '<p class="codex-empty">Aucun résultat.</p>';
    list.innerHTML = html;
    const countEl = this.body.querySelector('#codex-count');
    if (countEl) countEl.textContent = `${count} entrée${count > 1 ? 's' : ''}`;
  }

  // ---------- Conseils ----------
  _renderTips() {
    const g = this.game;
    const f = g.factions[g.players[1].factionId];
    const factionTips = Object.values(g.factions).map(x => `
      <div class="codex-entry">
        <div class="codex-name" style="color:${x.accent}">${esc(x.shortName)}</div>
        <ul class="tip-list">
          ${(x.bonuses || []).map(b => `<li class="pro">✔ ${esc(b)}</li>`).join('')}
          ${(x.weaknesses || []).map(w => `<li class="con">✘ ${esc(w)}</li>`).join('')}
        </ul>
      </div>`).join('');
    return `
      <h3>🌱 Bien débuter</h3>
      <ul class="tip-list">
        <li>Vos ouvriers <b>partent récolter seuls</b> à leur sortie (option dans Options). Gagnez du temps : ne les gérez plus au cas par cas.</li>
        <li><b>Clic droit sur un arbre/filon</b> avec un ouvrier sélectionné = récolte immédiate, sans menu.</li>
        <li>Ordonnez vos premiers bâtiments avec <b>B</b> puis les touches <b>1-9</b> : maison → caserne → raffinerie.</li>
        <li><b>Touche .</b> : sélectionne l'ouvrier inactif suivant. <b>F4</b> : tous les ouvriers. <b>F2</b> : toute l'armée.</li>
        <li><b>Maj + clic droit</b> empile les ordres (patrouille, récolte puis construction…).</li>
        <li>Avec un <b>mur</b> choisi dans le menu B, <b>glissez</b> pour tracer une ligne droite de palissades.</li>
        <li>Clic droit sur un <b>chantier ami</b> = aider à construire ; sur un bâtiment <b>endommagé</b> = réparer.</li>
        <li>Sélectionnez un bâtiment de production puis <b>clic droit</b> pour poser son <b>point de ralliement</b> (sur un arbre = les nouvelles unités récolteront).</li>
        <li>Ne négligez pas le <b>moral</b> : une unité qui déroute ne se contrôle plus pendant 8 s.</li>
        <li>Le minerai brut ne sert à rien sans <b>raffinerie</b> : pensez-y avant de pousser vos filons.</li>
      </ul>
      <h3>⚖ Forces & faiblesses des factions</h3>
      ${factionTips}
      <p class="dim">Votre faction : <b style="color:${f.accent}">${esc(f.shortName)}</b></p>`;
  }

  // ---------- Options ----------
  _renderOptions() {
    const s = this.actions.getSettings();
    this.body.innerHTML = `
      <h3>⚙ Options</h3>
      <div class="opt-row">
        <label><input type="checkbox" id="opt-autoassign" ${s.autoAssignWorkers ? 'checked' : ''}>
        <b>Auto-affectation des ouvriers</b> — les nouveaux ouvriers partent récolter seuls (ressource la plus proche, nourriture prioritaire si stock bas).</label>
      </div>
      <div class="opt-row">
        <label><input type="checkbox" id="opt-tips" ${s.tipsEnabled ? 'checked' : ''}>
        <b>Astuces contextuelles</b> — conseils affichés une seule fois au fil de la partie.</label>
      </div>
      <div class="opt-row">
        <span><b>Vitesse de partie</b> (touches - / = en jeu) :</span>
        <span id="opt-speed-btns">${[0.5, 1, 1.5, 2, 3].map(v => `<button data-speed="${v}" class="${s.speed === v ? 'active' : ''}">×${v}</button>`).join('')}</span>
      </div>
      <div class="opt-row">
        <button id="opt-reset-tips">Réinitialiser les astuces déjà vues</button>
      </div>
      <p class="dim">Les options sont sauvegardées localement (localStorage) et s'appliquent à toutes les parties.</p>`;
    this.body.querySelector('#opt-autoassign').addEventListener('change', (e) => this.actions.onSettingChange('autoAssignWorkers', e.target.checked));
    this.body.querySelector('#opt-tips').addEventListener('change', (e) => this.actions.onSettingChange('tipsEnabled', e.target.checked));
    this.body.querySelectorAll('#opt-speed-btns button').forEach(b => {
      b.addEventListener('click', () => {
        this.actions.onSettingChange('speed', Number(b.dataset.speed));
        this._renderOptions();
      });
    });
    this.body.querySelector('#opt-reset-tips').addEventListener('click', () => {
      if (this.actions.onResetTips) this.actions.onResetTips();
      this.body.querySelector('#opt-reset-tips').textContent = 'Astuces réinitialisées ✔';
    });
  }

  destroy() {
    this.el.remove();
  }
}
