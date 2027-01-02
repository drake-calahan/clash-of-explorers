// Emblèmes héraldiques inline (SVG, zéro image externe) — direction artistique §5.
// Partagés entre le menu (main.js) et le HUD (hud.js).
// --fc = couleur de champ, --fa = couleur d'accent (variables CSS posées par l'appelant).

const SHIELD = 'M24 2 L44 8 V28 C44 42 34 50 24 54 C14 50 4 42 4 28 V8 Z';

export const EMBLEMS = {
  vikings: `<svg viewBox="0 0 48 56" aria-hidden="true"><path d="${SHIELD}" fill="var(--fc)" stroke="var(--fa)" stroke-width="2"/><path d="M15 38 L33 14 M15 14 L33 38" stroke="var(--fa)" stroke-width="3.5" stroke-linecap="round"/><circle cx="15" cy="38" r="3" fill="var(--fa)"/><circle cx="33" cy="38" r="3" fill="var(--fa)"/></svg>`,
  empire: `<svg viewBox="0 0 48 56" aria-hidden="true"><path d="${SHIELD}" fill="var(--fc)" stroke="var(--fa)" stroke-width="2"/><path d="M12 22 L24 13 L36 22 M12 31 L24 22 L36 31 M12 40 L24 31 L36 40" fill="none" stroke="var(--fa)" stroke-width="3" stroke-linejoin="round"/></svg>`,
  kingdom: `<svg viewBox="0 0 48 56" aria-hidden="true"><path d="${SHIELD}" fill="var(--fc)" stroke="var(--fa)" stroke-width="2"/><path d="M17 42 V24 h4 v-5 h3 v5 h4 v-5 h3 v5 h4 v18 Z" fill="var(--fa)"/><rect x="22" y="33" width="4" height="9" fill="var(--fc)"/></svg>`,
  desert: `<svg viewBox="0 0 48 56" aria-hidden="true"><path d="${SHIELD}" fill="var(--fc)" stroke="var(--fa)" stroke-width="2"/><circle cx="23" cy="29" r="11" fill="var(--fa)"/><circle cx="28.5" cy="24.5" r="9" fill="var(--fc)"/><circle cx="34" cy="17" r="2.2" fill="var(--fa)"/></svg>`,
};

export const FACTION_ROLES = {
  vikings: 'Déplacez la Grande Nef et frappez depuis les bois.',
  empire: 'Tenez la ligne avec vos lances à feu et vos relais de ravitaillement.',
  kingdom: 'Brisez les rangs à cheval et financez vos élites en or.',
  desert: 'Harcelez à cheval. Les Immortels reviennent une fois à la base.',
};

// ---------------------------------------------------------------------------
// ICONS — hand-drawn inline SVG icon set for the HUD (mandat V2 §3: no emoji,
// zero external image, stroke brass/ivory, sober fills). 24x24 grid, drawn with
// currentColor strokes; accent fills use var(--ic-accent, brass) so the caller
// can tint per resource through CSS. Size is controlled by the container CSS.
// ---------------------------------------------------------------------------

const svg = (inner, sw = 1.7) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const ACCENT = 'var(--ic-accent,#e6c35c)';

export const ICONS = {
  // --- resources (6 distinct silhouettes) ---
  // food: wheat sheaf (stem + 3 grain pairs + awns)
  food: svg(
    `<path d="M12 21.5V3"/>` +
    `<path d="M12 9.5C12 6.5 10 4.5 7 4c0 3 2 5.5 5 5.5Z" fill="${ACCENT}" fill-opacity=".14"/>` +
    `<path d="M12 9.5c0-3 2-5 5-5.5 0 3-2 5.5-5 5.5Z" fill="${ACCENT}" fill-opacity=".14"/>` +
    `<path d="M12 13.5c0-3-2-5-5-5.5 0 3 2 5.5 5 5.5Z" fill="${ACCENT}" fill-opacity=".14"/>` +
    `<path d="M12 13.5c0-3 2-5 5-5.5 0 3-2 5.5-5 5.5Z" fill="${ACCENT}" fill-opacity=".14"/>` +
    `<path d="M12 17.5c0-3-2-5-5-5.5 0 3 2 5.5 5 5.5Z" fill="${ACCENT}" fill-opacity=".14"/>` +
    `<path d="M12 17.5c0-3 2-5 5-5.5 0 3-2 5.5-5 5.5Z" fill="${ACCENT}" fill-opacity=".14"/>` +
    `<path d="M12 6.5 9.5 3.5M12 6.5l2.5-3" stroke-width="1.3"/>`
  ),
  // wood: two stacked logs with end rings + branch stub
  wood: svg(
    `<rect x="4.5" y="6.5" width="16" height="5.4" rx="2.7"/>` +
    `<rect x="3.5" y="13.6" width="16" height="5.4" rx="2.7"/>` +
    `<circle cx="7.2" cy="9.2" r="1.6" stroke-width="1.3"/>` +
    `<circle cx="6.2" cy="16.3" r="1.6" stroke-width="1.3"/>` +
    `<path d="M17.5 6.5 20 4" stroke-width="1.3"/>`
  ),
  // ironOre : roc de minerai aux arêtes brisées — silhouette anguleuse à deux pics
  // et encoche (KI-24 : ne partage plus la silhouette de goldOre, et reste distinct
  // du lingot trapézoïdal de iron ; la distinction porte sur la FORME, pas la couleur)
  ironOre: svg(
    `<path d="M4 19.5 6 11l2.5 2L11.5 5.5 14 10.5l2.5-2.5L20 19.5Z" fill="${ACCENT}" fill-opacity=".08"/>` +
    `<path d="M8 16.5l2.2-3.4 2.4 1.6" stroke="${ACCENT}" stroke-width="1.3"/>` +
    `<path d="M14.6 17.6l1.8-3.8" stroke="${ACCENT}" stroke-width="1.3"/>`
  ),
  // goldOre : pépites rondes empilées sur une ligne de sol + étincelle à 4 branches —
  // silhouette en bosse pleine, opposée au roc anguleux de ironOre (KI-24). Le nom
  // complet reste disponible au survol via le title du chip (hud.js _buildResBar).
  goldOre: svg(
    `<path d="M4.5 19.5h15" stroke-width="1.3"/>` +
    `<circle cx="8.6" cy="16.2" r="3.3" fill="${ACCENT}" stroke="none"/>` +
    `<circle cx="15.4" cy="16.6" r="2.9" fill="${ACCENT}" stroke="none"/>` +
    `<circle cx="12" cy="12.4" r="2.5" fill="${ACCENT}" stroke="none"/>` +
    `<path d="M18.6 3.6l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9Z" fill="${ACCENT}" stroke="none"/>`
  ),
  // iron: trapezoid ingot with top ridge
  iron: svg(
    `<path d="M7.2 9.5h9.6l2.7 6.8H4.5Z" fill="${ACCENT}" fill-opacity=".12"/>` +
    `<path d="M7.2 9.5 9 6.2h6l1.8 3.3"/>` +
    `<path d="M9.4 13h5.2" stroke-width="1.3"/>`
  ),
  // gold: minted coin (concentric rings + centre diamond)
  gold: svg(
    `<circle cx="12" cy="12" r="7.6"/>` +
    `<circle cx="12" cy="12" r="4.6" stroke-width="1.2"/>` +
    `<path d="M12 9.4 14.6 12 12 14.6 9.4 12Z" fill="${ACCENT}" fill-opacity=".55" stroke="none"/>`
  ),

  // --- top bar indicators ---
  pop: svg(
    `<circle cx="9.2" cy="7.8" r="3"/>` +
    `<path d="M3.8 20c0-4.2 2.4-6.4 5.4-6.4s5.4 2.2 5.4 6.4"/>` +
    `<circle cx="17.2" cy="9.4" r="2.3"/>` +
    `<path d="M16 20c0-3.2 1.4-5 3.6-5s3.4 1.8 3.4 5"/>`
  ),
  clock: svg(
    `<circle cx="12" cy="12" r="8.2"/>` +
    `<path d="M12 7.2V12l3.4 2"/>` +
    `<path d="M12 3.8v1.6M12 18.6v1.6M3.8 12h1.6M18.6 12h1.6" stroke-width="1.3"/>`
  ),
  speed: svg(
    `<path d="M5.5 6.5 11 12l-5.5 5.5"/>` +
    `<path d="M12.5 6.5 18 12l-5.5 5.5"/>`
  ),
  idle: svg( // pickaxe = idle worker
    `<path d="M4.5 19.5 12.8 11.2"/>` +
    `<path d="M8.8 5.2C12.4 3.2 17 4 20 8.6c-3.2-2.4-6.8-2.6-10-.9Z" fill="${ACCENT}" fill-opacity=".14"/>`
  ),
  help: svg(
    `<circle cx="12" cy="12" r="8.4"/>` +
    `<path d="M9.4 9.4c0-1.9 1.2-3 2.7-3 1.6 0 2.8 1.1 2.8 2.7 0 1.8-2.9 2.1-2.9 4.1"/>` +
    `<circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none"/>`
  ),
  pause: svg(
    `<rect x="6.8" y="5.2" width="3.6" height="13.6" rx="1.2" fill="currentColor" stroke="none"/>` +
    `<rect x="13.6" y="5.2" width="3.6" height="13.6" rx="1.2" fill="currentColor" stroke="none"/>`
  ),
  sound: svg(
    `<path d="M4 9.6h3.4L12 5.4v13.2l-4.6-4.2H4Z" fill="${ACCENT}" fill-opacity=".12"/>` +
    `<path d="M15.2 9.4c1.6 1.4 1.6 3.8 0 5.2"/>` +
    `<path d="M17.8 6.8c3 2.8 3 7.6 0 10.4"/>`
  ),
  muted: svg(
    '<path d="M4 9.6h3.4L12 5.4v13.2l-4.6-4.2H4Z M15 9l6 6m0-6-6 6"/>'
  ),
  quit: svg( // door + outgoing arrow
    `<path d="M13.4 4.5H6.6v15h6.8"/>` +
    `<path d="M10.4 12h9.2"/>` +
    `<path d="M16.4 8.6 19.8 12l-3.4 3.4"/>`
  ),
  warn: svg(
    `<path d="M12 4 21 19.6H3Z" fill="${ACCENT}" fill-opacity=".1"/>` +
    `<path d="M12 9.8v4.4"/>` +
    `<circle cx="12" cy="16.9" r=".95" fill="currentColor" stroke="none"/>`
  ),
  check: svg(`<path d="M4.5 12.6 9.6 17.6 19.5 6.4"/>`),

  // --- command card icons ---
  attack: svg( // crossed swords
    `<path d="M6.2 17.8 18.4 5.6"/>` +
    `<path d="M4.4 15.2 8.8 19.6"/>` +
    `<path d="M6.2 17.8 3.8 20.2"/>` +
    `<path d="M17.8 17.8 5.6 5.6"/>` +
    `<path d="M15.2 19.6 19.6 15.2"/>` +
    `<path d="M17.8 17.8l2.4 2.4"/>` +
    `<path d="M18.4 5.6v3M18.4 5.6h-3" stroke-width="1.3"/>` +
    `<path d="M5.6 5.6v3M5.6 5.6h3" stroke-width="1.3"/>`
  ),
  stop: svg( // double octagon = halt
    `<path d="M8.6 4.2h6.8l4.4 4.4v6.8l-4.4 4.4H8.6L4.2 15.4V8.6Z" fill="${ACCENT}" fill-opacity=".08"/>` +
    `<path d="M9.6 7.2h4.8l2.4 2.4v4.8l-2.4 2.4H9.6L7.2 14.4V9.6Z" stroke-width="1.2"/>`
  ),
  hold: svg( // shield
    `<path d="M12 3.4 19 6.4v5.4c0 4.6-3 7.6-7 9.2-4-1.6-7-4.6-7-9.2V6.4Z" fill="${ACCENT}" fill-opacity=".08"/>` +
    `<circle cx="12" cy="11" r="2.1" stroke-width="1.3"/>` +
    `<path d="M12 13.1v3.4" stroke-width="1.3"/>`
  ),
  tower: svg(
    `<path d="M7.4 20.4V9.2h9.2v11.2"/>` +
    `<path d="M7.4 9.2V5.4h3v3.8h3.2V5.4h3v3.8"/>` +
    `<path d="M10.6 20.4v-4h2.8v4"/>` +
    `<path d="M5.4 20.4h13.2"/>` +
    `<circle cx="12" cy="12.4" r="1" stroke-width="1.2"/>`
  ),
  fire: svg(
    `<path d="M12 3.4c1.6 3.4 5 5 5 9.2a5 5 0 0 1-10 0c0-2.4 1.4-3.9 2.5-5.4.2 2 1 3 2 3.3-.5-2.8-.5-5 1.5-7.1Z" fill="${ACCENT}" fill-opacity=".14"/>` +
    `<path d="M12 12.2c.9 1.4 2 2.1 2 3.6a2 2 0 1 1-4 0c0-1.3 1-2.2 2-3.6Z" fill="${ACCENT}" fill-opacity=".3" stroke="none"/>`
  ),
  house: svg(
    `<path d="M3.6 11.4 12 4.4l8.4 7"/>` +
    `<path d="M6 9.8v10.6h12V9.8"/>` +
    `<path d="M10.4 20.4v-4.6h3.2v4.6"/>`
  ),
  bow: svg(
    `<path d="M8 3.8c6 3 6 13.4 0 16.4"/>` +
    `<path d="M8 3.8v16.4" stroke-width="1.2"/>` +
    `<path d="M3.6 12h13"/>` +
    `<path d="M13.4 9.2 16.6 12l-3.2 2.8"/>`
  ),
  horse: svg( // chess-knight silhouette = cavalry
    `<path d="M6.4 20.4h11.2v-2.6l2-2.4c0-5.4-3.4-8.8-7.8-9.4l1.4-3-4.4 2.2c-2.8 1-4.2 3.8-3.4 6.6l1.4 3.4v5.2Z" fill="${ACCENT}" fill-opacity=".1"/>` +
    `<circle cx="9.4" cy="8.6" r=".8" fill="currentColor" stroke="none"/>`
  ),
  pack: svg( // crate
    `<path d="M12 3.6 20 7.4v9.2l-8 3.8-8-3.8V7.4Z" fill="${ACCENT}" fill-opacity=".08"/>` +
    `<path d="M4 7.4l8 3.8 8-3.8M12 11.2v9.2" stroke-width="1.3"/>`
  ),
  unpack: svg( // tent
    `<path d="M12 4.2 3.4 20h17.2Z" fill="${ACCENT}" fill-opacity=".08"/>` +
    `<path d="M12 4.2V20" stroke-width="1.3"/>` +
    `<path d="M2.4 20h19.2"/>`
  ),
  move: svg( // arrow over a marked destination ground line
    `<path d="M3.6 12h13.2"/>` +
    `<path d="M13.4 8.6 16.8 12l-3.4 3.4"/>` +
    `<path d="M5 19.4h14" stroke-width="1.3"/>` +
    `<path d="M8 19.4v-2.2M16 19.4v-2.2" stroke-width="1.3"/>`
  ),
  cross: svg(`<path d="M6.4 6.4 17.6 17.6M17.6 6.4 6.4 17.6"/>`),
  dot: svg(`<circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/>`),
};
