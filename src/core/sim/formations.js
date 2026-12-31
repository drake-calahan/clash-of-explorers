// Formations — slice règles phase 5, section « Ordres et espace » de 01-REGLES.md
// (règles v1.0 « Les lignes de rupture » — chiffres contractuels).
//
// Chiffres contractuels implémentés :
//   - Ligne : sur deux rangs, intervalle de 0,5 m ENTRE BORDS (edge gap) pour arrêter une charge.
//   - Colonne : de trois de front pour transiter.
//   - Dispersion : à 2,5 m entre bords pour diluer les zones (splash).
//   - Coin de cavalerie : par rangs impairs 1/3/5 (le rang r offre 2r-1 places).
//   - Les unités se rendent PHYSIQUEMENT aux places les plus proches : assignation
//     gloutonne au plus proche, tri stable par identifiant ; les gabarits ne se
//     superposent pas (distance entre centres >= r1 + r2 + gapEdge, rayon = def.radius || 0,45).
//   - Vitesse du plus lent en cohésion ; l'ordre « rompre » rend les vitesses individuelles.
//   - Un étranglement réduit le nombre de files SANS téléportation : narrowPassageFiles
//     est un pur calcul, le déplacement reste physique (slotSeekStep, pas borné).
//   - Le changement de formation ne remet AUCUN délai à zéro.
//
// CONSTATS contractuels à préserver au câblage :
//   1. Groupe temporaire SANS bonus caché : aucune formation ne donne de bonus de
//      dégâts ni de déplacement. Ce module ne calcule que des positions de slots et
//      une vitesse de cohésion (minimum du groupe) ; tout bonus ajouté par
//      l'intégrateur (computeDamage, movementSpeed…) violerait la règle.
//   2. Changement de formation : AUCUN cooldown/timer remis à zéro. changeFormation
//      ne touche délibérément à aucun champ timer (attackCd, chargeCd, repathTimer,
//      braceTimer…) ; l'intégrateur ne doit pas non plus en réinitialiser en câblant.
//
// Déterminisme : module pur — aucun RNG, aucun DOM, aucun import, aucun état module
// mutable (FORMATIONS est gelé), tri stable par identifiant, itération en ordre stable.
// Repère : facing en radians, 0 = +Z (convention du jeu, cf. sim/movement.js) ;
// vecteur avant = (sin f, cos f), vecteur droite = (cos f, -sin f).
// rank = rang 1-based (1 = rang de tête, le plus avancé dans la direction facing) ;
// file = index 0-based dans le rang, dans le sens lx croissant (gauche -> droite vu
// de derrière la formation).
//
// Géométrie : espacement uniforme s = 2*Rmax + gapEdge (Rmax = plus grand rayon du
// groupe) en largeur ET en profondeur ; toute paire de slots est donc à distance
// >= s >= r_i + r_j + gapEdge quel que soit l'assignation. Choix conservateur documenté :
// un groupe à rayons mixtes s'espace comme si toutes les unités avaient le plus grand
// rayon. gapEdge par défaut : 0,5 m pour line/column/wedge (la règle ne chiffre que
// la ligne à 0,5 m et la dispersion à 2,5 m ; 0,5 m est le défaut documenté pour la
// colonne et le coin), 2,5 m pour dispersion. Surcharge possible via opts.gapEdge.
//
// Hors scope sim (UI/commandes, pour l'intégrateur) : clic droit contextuel, glisser
// pour orienter le front, Maj pour les files, affichage de l'empreinte et du temps
// avant alignement.

export const DEFAULT_RADIUS = 0.45; // rayon par défaut : def.radius || 0,45 (convention entity.js / movement.js)
export const DEFAULT_SPEED = 3;     // m/s si def.speed absent (catalogue réel : 1,2 à 5,8 m/s)
export const ARRIVED_EPS = 0.15;    // « arrived » quand il reste <= 0,15 m au slot (m)

// Paramètres contractuels des formations (gelé : aucun état module mutable).
export const FORMATIONS = Object.freeze({
  line: Object.freeze({
    id: 'line', label: 'Ligne', ranks: 2, gapEdge: 0.5,
    rule: 'Ligne sur deux rangs à intervalle de 0,5 m entre bords (arrêter une charge)',
  }),
  column: Object.freeze({
    id: 'column', label: 'Colonne', files: 3, gapEdge: 0.5,
    rule: 'Colonne de trois de front pour transiter',
  }),
  dispersion: Object.freeze({
    id: 'dispersion', label: 'Dispersion', gapEdge: 2.5,
    rule: 'Dispersion à 2,5 m entre bords pour diluer les zones',
  }),
  wedge: Object.freeze({
    id: 'wedge', label: 'Coin de cavalerie', gapEdge: 0.5, oddRanks: true,
    rule: 'Coin de cavalerie par rangs impairs 1/3/5 (rang r : 2r-1 places)',
  }),
});

function cmpId(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }

// Rayon d'une unité : u.radius prioritaire, sinon u.def.radius, sinon 0,45.
// Dans le jeu : résoudre u.def au préalable (unitDef(game, u) le met en cache) ou
// passer opts.radiusOf = (u) => unitDef(game, u) à computeSlots.
export function radiusOf(u) {
  if (u && typeof u.radius === 'number') return u.radius;
  if (u && u.def && typeof u.def.radius === 'number') return u.def.radius;
  return DEFAULT_RADIUS;
}

// Nombre d'unités par rang (du rang de tête vers l'arrière) selon la formation.
function rankCounts(formationId, n) {
  const counts = [];
  if (n <= 0) return counts;
  if (formationId === 'line') {
    // Deux rangs : le rang de tête prend ceil(n/2), le second le reste.
    const front = Math.ceil(n / 2);
    counts.push(front);
    if (n - front > 0) counts.push(n - front);
  } else if (formationId === 'column') {
    // Trois de front : rangs de 3, le dernier rang (incomplet) est centré.
    let rest = n;
    while (rest > 0) { const k = Math.min(FORMATIONS.column.files, rest); counts.push(k); rest -= k; }
  } else if (formationId === 'dispersion') {
    // Grille quasi carrée : cols = ceil(sqrt(n)), remplie rang par rang depuis la tête.
    const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
    let rest = n;
    while (rest > 0) { const k = Math.min(cols, rest); counts.push(k); rest -= k; }
  } else if (formationId === 'wedge') {
    // Coin : le rang r (1-based) offre 2r-1 places (1/3/5/…) ; dernier rang tronqué puis centré.
    let rest = n, r = 1;
    while (rest > 0) {
      const k = Math.min(2 * r - 1, rest);
      counts.push(k); rest -= k; r++;
    }
  }
  return counts;
}

// Calcule les slots d'une formation et les assigne aux unités.
// units : [{ id, x, z, radius? | def? }] — unités VIVANTES du groupe uniquement.
// formationId : clé de FORMATIONS (erreur si inconnue).
// (cx, cz) : centre de la formation (m) ; facing : orientation du front (radians, 0 = +Z).
// opts : { gapEdge?: number, radiusOf?: (u) => number } — surcharges documentées.
// Retour : [{ unitId, x, z, rank, file }] trié par unitId croissant (stable).
// Assignation gloutonne : unités triées par id, chacune prend le slot libre le plus
// proche de SA position actuelle ; à distance égale, le slot généré en premier gagne.
// Garantie : toute paire de slots assignés est à distance >= r1 + r2 + gapEdge.
export function computeSlots(units, formationId, cx, cz, facing, opts = {}) {
  const formation = FORMATIONS[formationId];
  if (!formation) throw new Error('computeSlots: formation inconnue « ' + formationId + ' »');
  const list = (units || []).filter(u => u && u.id !== undefined);
  if (list.length === 0) return [];
  const ox = typeof cx === 'number' ? cx : 0;
  const oz = typeof cz === 'number' ? cz : 0;
  const f = typeof facing === 'number' ? facing : 0;
  const gapEdge = typeof opts.gapEdge === 'number' ? opts.gapEdge : formation.gapEdge;
  const radiusFn = typeof opts.radiusOf === 'function' ? opts.radiusOf : radiusOf;

  // Espacement conservateur basé sur le plus grand rayon du groupe.
  let rMax = 0;
  for (const u of list) { const r = radiusFn(u); if (r > rMax) rMax = r; }
  const s = 2 * rMax + gapEdge;

  // Slots en repère local (lx = droite, lz = avant), rangs de la tête vers l'arrière,
  // formation centrée sur (cx, cz) en largeur comme en profondeur.
  const counts = rankCounts(formationId, list.length);
  const R = counts.length;
  const cosF = Math.cos(f), sinF = Math.sin(f);
  const slots = [];
  for (let r = 0; r < R; r++) {
    const lz = ((R - 1) / 2 - r) * s; // rang 0 = tête (lz maximal)
    const n = counts[r];
    for (let i = 0; i < n; i++) {
      const lx = (i - (n - 1) / 2) * s; // rang centré sur l'axe du front
      slots.push({
        x: ox + lx * cosF + lz * sinF,
        z: oz - lx * sinF + lz * cosF,
        rank: r + 1,
        file: i,
      });
    }
  }

  // Assignation gloutonne au plus proche, tri stable par id (déterministe).
  const order = [...list].sort((a, b) => cmpId(a.id, b.id));
  const taken = new Array(slots.length).fill(false);
  const out = [];
  for (const u of order) {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < slots.length; i++) {
      if (taken[i]) continue;
      const dx = slots[i].x - u.x, dz = slots[i].z - u.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = i; } // égalité : le plus petit indice gagne
    }
    if (best < 0) best = taken.indexOf(false); // garde-fou (positions non numériques)
    taken[best] = true;
    out.push({ unitId: u.id, x: slots[best].x, z: slots[best].z, rank: slots[best].rank, file: slots[best].file });
  }
  return out;
}

// Vitesse de cohésion : la plus lente du groupe (le groupe avance à la vitesse du
// plus lent tant que la cohésion est active). defOf : résolveur optionnel (u) => def
// (dans le jeu : (u) => unitDef(game, u)) ; à défaut u.def est lu, puis u.speed,
// puis DEFAULT_SPEED. Groupe vide -> 0.
export function cohesionSpeed(units, defOf = null) {
  const list = units || [];
  if (list.length === 0) return 0;
  let min = Infinity;
  for (const u of list) {
    const def = defOf ? defOf(u) : (u.def || null);
    let sp = def && typeof def.speed === 'number' ? def.speed : null;
    if (sp === null && u && typeof u.speed === 'number') sp = u.speed;
    if (sp === null) sp = DEFAULT_SPEED;
    if (sp < min) min = sp;
  }
  return min;
}

// Nombre de files qui tiennent côte à côte dans un passage de largeur widthMeters.
// Formule : n files occupent n*(2r) + (n-1)*gapEdge <= largeur
//           <=> n <= (largeur + gapEdge) / (2r + gapEdge)
//           -> n = floor((largeur + gapEdge) / (2r + gapEdge)), borné à >= 1.
// Pur calcul, SANS téléportation : le mouvement reste physique (slotSeekStep) et la
// separationPass existante résorbe les frottements. Une largeur dégénérée (<= 0)
// retourne 1 : une file passe toujours.
export function narrowPassageFiles(widthMeters, unitRadius = DEFAULT_RADIUS, gapEdge = FORMATIONS.line.gapEdge) {
  if (!Number.isFinite(widthMeters) || widthMeters <= 0) return 1;
  const dia = 2 * unitRadius;
  const n = Math.floor((widthMeters + gapEdge) / (dia + gapEdge));
  return Math.max(1, n);
}

// Un pas de déplacement PHYSIQUE vers un slot (pur : ne mute pas u).
// Avance de min(speed*dt, distance) dans la direction du slot — jamais plus, jamais
// de téléportation ni de dépassement. arrived = true quand la distance restante est
// <= ARRIVED_EPS (0,15 m). L'intégrateur écrit le résultat dans u.x / u.z.
export function slotSeekStep(u, slot, speed, dt) {
  const dx = slot.x - u.x, dz = slot.z - u.z;
  const d = Math.hypot(dx, dz);
  const step = Math.max(0, speed * dt);
  if (d <= 1e-12) return { x: u.x, z: u.z, arrived: true };
  const advance = Math.min(step, d);
  const nx = u.x + (dx / d) * advance;
  const nz = u.z + (dz / d) * advance;
  return { x: nx, z: nz, arrived: (d - advance) <= ARRIVED_EPS };
}

// Fabrique l'état d'un groupe de formation (à stocker côté game, ex. game.formations).
// unitIds est trié par id (stable). slots est rempli par computeSlots (intégrateur).
export function makeFormationState({ id, unitIds, formationId, cx, cz, facing }) {
  if (!FORMATIONS[formationId]) throw new Error('makeFormationState: formation inconnue « ' + formationId + ' »');
  return {
    id,
    formationId,
    unitIds: [...(unitIds || [])].sort(cmpId),
    cx: typeof cx === 'number' ? cx : 0,
    cz: typeof cz === 'number' ? cz : 0,
    facing: typeof facing === 'number' ? facing : 0,
    cohesive: true, // cohésion active : le groupe avance à la vitesse du plus lent
    slots: [],
  };
}

// Ordre « rompre » : fin de cohésion -> les vitesses redeviennent individuelles.
// Ne touche NI aux slots (les unités finissent d'aller à leur place), NI à
// formationId, NI à aucun timer/cooldown. L'intégrateur émet l'événement et retire
// le groupe quand toutes les unités sont arrivées.
export function breakFormation(state) {
  if (!state) return state;
  state.cohesive = false;
  return state;
}

// Changement de formation : met à jour formationId et réactive la cohésion.
// RÈGLE CONTRACTUELLE : ne remet AUCUN délai à zéro — ce helper ne touche
// délibérément à aucun champ timer/cooldown (attackCd, chargeCd, repathTimer,
// braceTimer…) ; ne pas en réinitialiser non plus au câblage. Erreur si la
// formation est inconnue.
export function changeFormation(state, formationId) {
  if (!FORMATIONS[formationId]) throw new Error('changeFormation: formation inconnue « ' + formationId + ' »');
  if (!state) return state;
  state.formationId = formationId;
  state.cohesive = true;
  return state;
}
