// Fabrique d'entités + helpers partagés de simulation. Pur (aucun DOM).
// Les entités sont des objets plats sérialisables (objectif : snapshots LAN).

import { altAt, BIOME } from './mapgen.js';

export function defOf(game, factionId, defId) {
  const f = game.factions[factionId];
  if (!f) return null;
  return f.units.find(u => u.id === defId) || f.buildings.find(b => b.id === defId) || null;
}

export function isUnitDef(def) { return def && def.trainsAt !== undefined; }

let idCounter = 1;
export function resetIds(start=1) { idCounter = start; }
export function peekId() { return idCounter; }
export function nextId() { return idCounter++; }

export function makeUnit(game, owner, factionId, def, x, z) {
  const u = {
    id: nextId(),
    type: 'unit',
    owner,
    factionId,
    defId: def.id,
    x, z,
    facing: game.rng ? game.rng.float() * Math.PI * 2 : 0,
    hp: def.hp,
    maxHp: def.hp,
    morale: def.moraleMax,
    moraleMax: def.moraleMax,
    order: null,
    orderQueue: [],       // file d'ordres (Shift+clic droit)
    lastGather: null,     // dernière tâche de récolte (reprise après chantier)
    path: null,
    pathIdx: 0,
    repathTimer: 0,
    targetId: null,
    attackCd: 0,
    acquireTimer: (game.rng ? game.rng.float() : 0) * 0.5,
    state: 'idle',
    carry: null,
    gatherNodeId: null,
    leashX: x, leashZ: z,
    chargeDist: 0,
    // Slice règles KI-06/07/08 (sim/charge.js) — état élan / garde / chute.
    // Champs initialisés ici pour garder des entités plates sérialisables.
    chargeReady: false,   // élan actif (« lancée »)
    chargeRunDist: 0,     // accumulateur d'élan (champ dédié, voir sim/charge.js)
    chargeTurn: 0,        // virage cumulé sur la course (radians)
    chargeDir: null,      // dernière direction de déplacement (radians)
    chargePrevX: x, chargePrevZ: z, // position au tick précédent (mesure du déplacement)
    chargeCd: 0,          // recharge d'élan (s)
    braced: false,        // garde de pique active
    braceTimer: 0,        // immobilité cumulée (s)
    braceTurn: 0,         // rotation cumulée (radians)
    bracePrevFacing: null,
    braceFacing: 0,
    braceRiposteCd: 0,    // limitation de la riposte spéciale (s)
    fallen: 0,            // chute en cours (s)
    gettingUp: 0,         // relevé en cours (s)
    fallImmune: 0,        // immunité au contrôle forcé (s)
    interrupted: 0,       // interruption (s)
    inCombatTimer: 99,
    supplied: true,
    stealthActive: !!(def.tags || []).includes('stealth'),
    revealedTimer: 0,
    // Phase 5 (règles v1) — champs lus par sim/attackDetails.js et
    // sim/moraleDetails.js (contrat documenté dans les headers de ces modules).
    stealthSince: (def.tags || []).includes('stealth') ? 0 : null, // début de furtivité (s)
    ambushReadyAt: null,     // recharge d'embuscade (15 s après usage)
    dorsalAt: null,          // dernier contact dorsal appliqué (délai 6 s)
    routingTime: 0,          // temps de fuite cumulé (s)
    outOfMeleeTime: 0,       // temps hors mêlée (miroir de inCombatTimer)
    fearResistUntil: 0,      // résistance à la peur après ralliement (s)
    lastChefRallyAt: null,   // dernier ralliement de chef (cd 25 s)
    lastMoraleCause: null,   // cause dominante du décrochage (affichage)
    siegeStillTimer: 0,      // immobilité cumulée avant tir de siège (s)
    cohesionSpeedCap: 0,     // plafond de vitesse de cohésion (0 = pas de plafond)
    formationGroup: null,    // groupe de formation (game.formations)
    respawnUsed: false,
    routing: 0,
    fleetTimer: 0,
    buildTargetId: null,
    homeId: null,
  };
  game.entities.set(u.id, u);
  return u;
}

export function makeBuilding(game, owner, factionId, def, x, z, opts = {}) {
  const ts = game.map.tileSize;
  const wM = def.footprint.w * ts, hM = def.footprint.h * ts;
  const b = {
    id: nextId(),
    type: 'building',
    owner,
    factionId,
    defId: def.id,
    x, z, // centre (mètres)
    wM, hM,
    hp: opts.complete ? def.hp : Math.max(1, def.hp * 0.1),
    maxHp: def.hp,
    built: opts.complete ? 1 : 0,
    queue: [],
    rally: null,
    packed: false,
    packTimer: 0,
    packTarget: null, // 'pack' | 'unpack'
    attackCd: 0,
    targetId: null,
    acquireTimer: 0,
    refineAcc: 0,
    movePath: null,
    movePathIdx: 0,
  };
  game.entities.set(b.id, b);
  if (opts.complete !== false) occupyBuilding(game, b, true);
  return b;
}

// Marque/libère les tuiles d'un bâtiment dans la grille `occupied`
export function occupyBuilding(game, b, occupy) {
  const ts = game.map.tileSize;
  const tx0 = Math.floor((b.x - b.wM / 2) / ts);
  const tz0 = Math.floor((b.z - b.hM / 2) / ts);
  const tx1 = Math.floor((b.x + b.wM / 2 - 0.01) / ts);
  const tz1 = Math.floor((b.z + b.hM / 2 - 0.01) / ts);
  for (let tz = tz0; tz <= tz1; tz++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || tz < 0 || tx >= game.map.w || tz >= game.map.h) continue;
      game.occupied[tz * game.map.w + tx] = occupy ? b.id : 0;
    }
  }
}

export function buildingTilesFree(game, def, x, z) {
  const ts = game.map.tileSize;
  const wM = def.footprint.w * ts, hM = def.footprint.h * ts;
  const tx0 = Math.floor((x - wM / 2) / ts);
  const tz0 = Math.floor((z - hM / 2) / ts);
  const tx1 = Math.floor((x + wM / 2 - 0.01) / ts);
  const tz1 = Math.floor((z + hM / 2 - 0.01) / ts);
  for (let tz = tz0; tz <= tz1; tz++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || tz < 0 || tx >= game.map.w || tz >= game.map.h) return false;
      const i = tz * game.map.w + tx;
      if (game.map.blocked[i] || game.occupied[i]) return false;
      // pas de construction sur une ressource bloquante
      for (const n of game.resources) {
        if (!n.blocks) continue;
        const nx = Math.floor(n.x / ts), nz = Math.floor(n.z / ts);
        if (nx === tx && nz === tz) return false;
      }
    }
  }
  return true;
}

export function nearWater(game, x, z, radiusM = 6) {
  const ts = game.map.tileSize;
  const cx = Math.floor(x / ts), cz = Math.floor(z / ts);
  const r = Math.ceil(radiusM / ts);
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      const tx = cx + dx, tz = cz + dz;
      if (tx < 0 || tz < 0 || tx >= game.map.w || tz >= game.map.h) continue;
      if (game.map.biome[tz * game.map.w + tx] === BIOME.WATER) return true;
    }
  }
  return false;
}

export function emit(game, type, data = {}) {
  game.events.push({ type, t: game.time, ...data });
  if (game.events.length > 800) game.events.splice(0, game.events.length - 800);
}

// Applique des dégâts déjà calculés (armure déduite en amont par combat.js).
// Gère la mort, les chocs de moral, la respawn des Immortels, la fin de partie.
export function applyDamage(game, target, amount, source, opts = {}) {
  if (target.hp <= 0) return;
  target.hp -= amount;
  target.inCombatTimer = 0;
  if (target.type === 'unit') {
    // Phase 5 (01-REGLES.md « Peur, cohésion ») : perte de PV → perte de moral
    // de 40 × fraction des PV max perdus. Constante miroir de
    // sim/moraleDetails.js (MORALE_LOSS_PER_HP_FRACTION = 40) — recopiée ici
    // pour éviter un import circulaire entity.js ↔ moraleDetails.js.
    const MORALE_LOSS_PER_HP_FRACTION = 40;
    if (target.maxHp > 0 && amount > 0) {
      target.morale = Math.max(0, target.morale - MORALE_LOSS_PER_HP_FRACTION * (amount / target.maxHp));
      target.lastMoraleCause = 'damage';
    }
    // les ouvriers fuient vers l'Ancrage quand on les attaque
    const def = target.def || defOf(game, target.factionId, target.defId);
    if (def && (def.tags || []).includes('worker') && target.order && target.order.type === 'gather' && amount > 0) {
      const anchor = findAnchor(game, target.owner);
      if (anchor) {
        target.order = { type: 'move', x: anchor.x, z: anchor.z };
        target.path = null;
        emit(game, 'worker_flee', { unitId: target.id });
      }
    }
  }
  emit(game, 'hit', { x: target.x, z: target.z, amount: Math.round(amount * 10) / 10, targetId: target.id, dmgType: opts.dmgType,
    sourceId: source?.id, projectile: opts.projectile });
  if (target.hp <= 0) killEntity(game, target, source);
}

export function killEntity(game, e, source) {
  if (e.dead) return;
  e.dead = true;
  const def = e.def || defOf(game, e.factionId, e.defId);
  emit(game, 'death', { x: e.x, z: e.z, id: e.id, kind: e.type, defId: e.defId, owner: e.owner });

  if (e.type === 'unit') {
    const eTags = (def && def.tags) || [];
    const isMilitary = !eTags.includes('worker');
    // Phase 5 (01-REGLES.md) : mort d'un allié MILITAIRE à 8 m → −5, plafond
    // −15 par seconde et par unité. Constantes miroir de sim/moraleDetails.js
    // (import circulaire évité, voir applyDamage).
    if (isMilitary) {
      const allies = game.spatial.queryCircle(e.x, e.z, 8, o => o.type === 'unit' && o.owner === e.owner && o.id !== e.id && !o.dead);
      const sec = Math.floor(game.time);
      for (const a of allies) {
        if (a._allyDeathSec !== sec) { a._allyDeathSec = sec; a._allyDeathSum = 0; }
        const hit = Math.min(5, Math.max(0, 15 - (a._allyDeathSum || 0)));
        if (hit > 0) {
          a.morale = Math.max(0, a.morale - hit);
          a._allyDeathSum = (a._allyDeathSum || 0) + hit;
          a.lastMoraleCause = 'allyDeath';
        }
      }
    }
    // mort du chef (héros) : alliés à 16 m → −18, une seule fois (la mort
    // n'arrive qu'une fois par entité). Remplace l'ancien −20 global.
    if (def && eTags.includes('hero')) {
      const near = game.spatial.queryCircle(e.x, e.z, 16, o => o.type === 'unit' && o.owner === e.owner && o.id !== e.id && !o.dead);
      for (const o of near) {
        o.morale = Math.max(0, o.morale - 18);
        o.lastMoraleCause = 'chefDeath';
      }
      emit(game, 'hero_slain', { owner: e.owner, x: e.x, z: e.z });
    }
    // Immortels : revient une fois
    if (def && def.respawn && !e.respawnUsed) {
      game.respawnQueue.push({
        owner: e.owner, factionId: e.factionId, defId: e.defId,
        time: def.respawn.delay, hpPct: def.respawn.hpPct, company:e.company,
      });
      emit(game, 'respawn_scheduled', { owner: e.owner, defId: e.defId, delay: def.respawn.delay });
    }
  }
  if (e.type === 'building') {
    occupyBuilding(game, e, false);
    if (def && def.isAnchor) {
      // Phase 5 : la victoire par destruction d'Ancrage est évaluée EN FIN DE
      // TICK par checkVictory (game.js) — « gagne immédiatement en fin de
      // tick, destruction simultanée = nul ». On émet seulement l'événement ;
      // ne plus poser game.over ici (sinon le 1er anchor mort décide avant
      // de savoir si l'autre meurt dans le même tick).
      emit(game, 'anchor_destroyed', { owner: e.owner, x: e.x, z: e.z });
    }
  }
  game.entities.delete(e.id);
}

export function findAnchor(game, owner) {
  for (const e of game.entities.values()) {
    if (e.type !== 'building' || e.owner !== owner || e.dead) continue;
    const def = e.def || defOf(game, e.factionId, e.defId);
    if (def && def.isAnchor) return e;
  }
  return null;
}

export function unitDef(game, u) {
  return u.def || (u.def = defOf(game, u.factionId, u.defId));
}

export function buildingDef(game, b) {
  return b.def || (b.def = defOf(game, b.factionId, b.defId));
}

export function altOf(game, e) {
  return altAt(game.map, e.x, e.z);
}

export function dist2(ax, az, bx, bz) {
  const dx = ax - bx, dz = az - bz;
  return dx * dx + dz * dz;
}

export function dist(ax, az, bx, bz) {
  return Math.sqrt(dist2(ax, az, bx, bz));
}

// Distance d'un point au rectangle d'empreinte d'un bâtiment (0 si inside)
export function distToRect(b, x, z) {
  const dx = Math.max(Math.abs(x - b.x) - b.wM / 2, 0);
  const dz = Math.max(Math.abs(z - b.z) - b.hM / 2, 0);
  return Math.hypot(dx, dz);
}

// Aligne une position sur le centre de sa tuile (grille de construction).
// Garantit que les voisins libres alignés sur les axes tombent à 1-2 m du
// rect, dans la portée d'interaction (2.2 m) — voir approachPoint.
export function snapToTile(map, x, z) {
  const ts = map.tileSize;
  return { x: (Math.floor(x / ts) + 0.5) * ts, z: (Math.floor(z / ts) + 0.5) * ts };
}

// Point d'approche d'un bâtiment pour un ordre d'interaction (construction,
// réparation, dépôt) : centre de la tuile libre située dans la portée
// (maxDist du rect) la plus proche de (ux,uz). Sans cela, pathfinder vers le
// centre du bâtiment redirige vers n'importe quelle tuile libre (parfois en
// diagonale, à 2.8 m du rect) et l'unité reste hors de portée pour toujours.
// Repli : tuile libre la plus proche du rect (ring élargi), puis centre.
export function approachPoint(game, b, ux, uz, maxDist = 2.1) {
  const ts = game.map.tileSize;
  const W = game.map.w, H = game.map.h;
  const cx0 = Math.floor((b.x - b.wM / 2) / ts), cx1 = Math.floor((b.x + b.wM / 2) / ts);
  const cz0 = Math.floor((b.z - b.hM / 2) / ts), cz1 = Math.floor((b.z + b.hM / 2) / ts);
  let best = null, bestDu = Infinity;
  let fb = null, fbDr = Infinity, fbDu = Infinity;
  for (let ring = 1; ring <= 2; ring++) {
    for (let tx = cx0 - ring; tx <= cx1 + ring; tx++) {
      for (let tz = cz0 - ring; tz <= cz1 + ring; tz++) {
        if (tx < 0 || tz < 0 || tx >= W || tz >= H) continue;
        const i = tz * W + tx;
        if (game.map.blocked[i] || game.occupied[i]) continue;
        const cx = (tx + 0.5) * ts, cz = (tz + 0.5) * ts;
        const dr = distToRect(b, cx, cz);
        const du = dist2(ux, uz, cx, cz);
        if (dr <= maxDist && du < bestDu) { bestDu = du; best = { x: cx, z: cz }; }
        if (dr < fbDr || (dr === fbDr && du < fbDu)) { fbDr = dr; fbDu = du; fb = { x: cx, z: cz }; }
      }
    }
    if (best) return best;
  }
  return best || fb || { x: b.x, z: b.z };
}

// Portée effective d'attaque (altitude : +10 % en hauteur pour les tirs)
export function effectiveRange(game, attacker, aDef, target) {
  let r = aDef.range + (target.radius || (target.wM ? Math.max(target.wM, target.hM) / 2 : 0.4));
  if ((aDef.tags || []).includes('ranged') || aDef.range > 3) {
    const dAlt = altOf(game, attacker) - altOf(game, target);
    if (dAlt > 2) r *= 1.1;
  }
  return r;
}
