// Préférences joueur persistées (localStorage). Pas de core : présentation uniquement.

const KEY = 'coe_settings';

const DEFAULTS = {
  autoAssignWorkers: true, // les nouveaux ouvriers partent récolter seuls
  tipsEnabled: true,       // astuces contextuelles une seule fois
  speed: 1,                // multiplicateur de vitesse de partie
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* quota / mode privé : on ignore */ }
}
