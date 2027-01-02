// Astuces contextuelles : chaque astuce ne s'affiche qu'une fois (localStorage).
// Déclenchées par main.js sur events de simulation ou checks périodiques.

const KEY = 'coe_tips_seen';

export class Tips {
  constructor(hud, getSettings) {
    this.hud = hud;
    this.getSettings = getSettings; // () => settings courants
    this.seen = new Set();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) for (const k of JSON.parse(raw)) this.seen.add(k);
    } catch { /* ignore */ }
    this._dirty = false;
  }

  // Affiche l'astuce si jamais vue et si les tips sont activés. Retourne true si affichée.
  maybe(key, text, type = '', duration = 7) {
    const s = this.getSettings();
    if (!s.tipsEnabled || this.seen.has(key)) return false;
    this.seen.add(key);
    this._dirty = true;
    this.hud.message(text, type, duration);
    this._flush();
    return true;
  }

  _flush() {
    if (!this._dirty) return;
    this._dirty = false;
    try {
      localStorage.setItem(KEY, JSON.stringify([...this.seen]));
    } catch { /* ignore */ }
  }

  reset() {
    this.seen.clear();
    this._dirty = true;
    this._flush();
  }
}
