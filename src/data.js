// Chargement et validation des données de factions (data/factions/*.json).
// Pur (aucun DOM) : utilisable sous Node pour les tests.
// Toute donnée invalide lève une Error explicite au chargement.

export const RESOURCES = ['food', 'wood', 'ironOre', 'goldOre', 'iron', 'gold'];
export const SPENDABLE = ['food', 'wood', 'iron', 'gold']; // les *Ore ne se dépensent pas
export const ARMOR_CLASSES = ['light', 'medium', 'heavy', 'fortification', 'beast', 'spirit'];
export const DAMAGE_TYPES = ['slash', 'pierce', 'blunt', 'fire', 'magic'];
export const PROJECTILES = ['arrow', 'bolt', 'stone', 'sling', 'fire', 'magic', 'axe', 'spear'];
export const AURA_TYPES = ['fear', 'morale', 'supply', 'stealth', 'speed'];

const FACTION_FILES = ['vikings', 'empire', 'kingdom', 'desert'];

function err(ctx, msg) { throw new Error(`[data] ${ctx}: ${msg}`); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function isPos(v) { return isNum(v) && v > 0; }
function isNonNeg(v) { return isNum(v) && v >= 0; }

function checkCost(cost, ctx) {
  if (!cost || typeof cost !== 'object') err(ctx, 'cost manquant');
  for (const r of RESOURCES) {
    if (cost[r] !== undefined && !isNonNeg(cost[r])) err(ctx, `cost.${r} invalide`);
  }
}

function checkAura(aura, ctx) {
  if (!aura) return;
  if (!AURA_TYPES.includes(aura.type)) err(ctx, `aura.type invalide: ${aura.type}`);
  if (!isPos(aura.radius)) err(ctx, 'aura.radius invalide');
  if (!isNum(aura.value)) err(ctx, 'aura.value invalide');
}

function validateUnit(u, factionId) {
  const ctx = `${factionId}/units/${u.id || '?'}`;
  if (!u.id || typeof u.id !== 'string') err(ctx, 'id manquant');
  if (!u.name) err(ctx, 'name manquant');
  checkCost(u.cost, ctx);
  if (u.upkeep) checkCost(u.upkeep, ctx + '.upkeep');
  for (const k of ['pop', 'buildTime', 'hp', 'armor', 'damage', 'range', 'attackRate', 'precision', 'agility', 'moraleMax', 'speed', 'vision', 'radius']) {
    if (!isPos(u[k]) && !(k === 'armor' && isNonNeg(u[k]))) err(ctx, `${k} invalide (${u[k]})`);
  }
  if (!ARMOR_CLASSES.includes(u.armorClass)) err(ctx, `armorClass invalide: ${u.armorClass}`);
  if (!DAMAGE_TYPES.includes(u.damageType)) err(ctx, `damageType invalide: ${u.damageType}`);
  if (!Array.isArray(u.tags)) err(ctx, 'tags doit être un tableau');
  if (u.projectile && !PROJECTILES.includes(u.projectile)) err(ctx, `projectile invalide: ${u.projectile}`);
  if (u.gather && (!isPos(u.gather.rate) || !isPos(u.gather.capacity))) err(ctx, 'gather invalide');
  checkAura(u.aura, ctx); checkAura(u.aura2, ctx);
  if (u.respawn && (!isPos(u.respawn.delay) || !isPos(u.respawn.hpPct))) err(ctx, 'respawn invalide');
  if (!Array.isArray(u.trainsAt) || u.trainsAt.length === 0) err(ctx, 'trainsAt manquant');
  return true;
}

function validateBuilding(b, factionId) {
  const ctx = `${factionId}/buildings/${b.id || '?'}`;
  if (!b.id || typeof b.id !== 'string') err(ctx, 'id manquant');
  if (!b.name) err(ctx, 'name manquant');
  checkCost(b.cost, ctx);
  for (const k of ['buildTime', 'hp', 'vision']) {
    if (!isPos(b[k])) err(ctx, `${k} invalide`);
  }
  if (!isNonNeg(b.armor)) err(ctx, 'armor invalide');
  if (!ARMOR_CLASSES.includes(b.armorClass)) err(ctx, `armorClass invalide: ${b.armorClass}`);
  if (!b.footprint || !isPos(b.footprint.w) || !isPos(b.footprint.h)) err(ctx, 'footprint invalide');
  if (b.dropoff && (!Array.isArray(b.dropoff) || b.dropoff.some(r => !RESOURCES.includes(r)))) err(ctx, 'dropoff invalide');
  if (b.refines) {
    const r = b.refines;
    if (!RESOURCES.includes(r.input) || !RESOURCES.includes(r.output)) err(ctx, 'refines input/output invalide');
    if (!isPos(r.ratio) || !isPos(r.rate)) err(ctx, 'refines ratio/rate invalide');
  }
  if (b.produces && (!RESOURCES.includes(b.produces.resource) || !isPos(b.produces.rate))) err(ctx, 'produces invalide');
  if (b.attack) {
    const a = b.attack;
    if (!isPos(a.range) || !isPos(a.damage) || !isPos(a.attackRate) || !DAMAGE_TYPES.includes(a.damageType)) err(ctx, 'attack invalide');
  }
  if (b.mobile && (!isPos(b.mobile.speed) || !isPos(b.mobile.packTime))) err(ctx, 'mobile invalide');
  checkAura(b.aura, ctx);
  if (b.trains && !Array.isArray(b.trains)) err(ctx, 'trains doit être un tableau');
  if (b.requires && !Array.isArray(b.requires)) err(ctx, 'requires doit être un tableau');
  return true;
}

export function validateFaction(f) {
  const ctx = `faction/${f.id || '?'}`;
  if (!f.id || !f.name || !f.shortName) err(ctx, 'id/name/shortName manquants');
  if (!/^#[0-9a-fA-F]{6}$/.test(f.color || '')) err(ctx, 'color hex invalide');
  if (!f.anchor) err(ctx, 'anchor manquant');
  if (!f.startResources) err(ctx, 'startResources manquant');
  checkCost(f.startResources, ctx + '.startResources');
  if (!Array.isArray(f.units) || f.units.length < 12) err(ctx, `il faut >= 12 unités (trouvé ${f.units?.length})`);
  if (!Array.isArray(f.buildings) || f.buildings.length < 10) err(ctx, `il faut >= 10 bâtiments (trouvé ${f.buildings?.length})`);

  const unitIds = new Set(), bIds = new Set();
  for (const u of f.units) {
    if (unitIds.has(u.id)) err(ctx, `id d'unité dupliqué: ${u.id}`);
    unitIds.add(u.id);
    validateUnit(u, f.id);
  }
  for (const b of f.buildings) {
    if (bIds.has(b.id)) err(ctx, `id de bâtiment dupliqué: ${b.id}`);
    bIds.add(b.id);
    validateBuilding(b, f.id);
  }
  if (!bIds.has(f.anchor)) err(ctx, `anchor "${f.anchor}" introuvable dans les bâtiments`);
  const anchor = f.buildings.find(b => b.id === f.anchor);
  if (!anchor.isAnchor) err(ctx, `le bâtiment anchor doit avoir isAnchor: true`);

  // Références croisées
  for (const u of f.units) {
    for (const t of u.trainsAt) if (!bIds.has(t)) err(ctx, `unité ${u.id}: trainsAt inconnu ${t}`);
    for (const r of (u.requires || [])) if (!bIds.has(r)) err(ctx, `unité ${u.id}: requires inconnu ${r}`);
  }
  for (const b of f.buildings) {
    for (const t of (b.trains || [])) if (!unitIds.has(t)) err(ctx, `bâtiment ${b.id}: trains inconnu ${t}`);
    for (const r of (b.requires || [])) if (!bIds.has(r)) err(ctx, `bâtiment ${b.id}: requires inconnu ${r}`);
  }
  for (const s of (f.startUnits || [])) {
    if (!unitIds.has(s.defId)) err(ctx, `startUnits: defId inconnu ${s.defId}`);
    if (!isPos(s.count)) err(ctx, `startUnits: count invalide pour ${s.defId}`);
  }
  return true;
}

// Charge toutes les factions. En navigateur : fetch ; sous Node : fs (injecté).
export async function loadFactions(fetchJson) {
  const factions = {};
  for (const id of FACTION_FILES) {
    const f = await fetchJson(`data/factions/${id}.json`);
    validateFaction(f);
    factions[f.id] = f;
  }
  return factions;
}

// Index pratique : defId -> { def, kind, factionId }
export function buildIndex(factions) {
  const index = new Map();
  for (const f of Object.values(factions)) {
    for (const u of f.units) index.set(`${f.id}:${u.id}`, { def: u, kind: 'unit', factionId: f.id });
    for (const b of f.buildings) index.set(`${f.id}:${b.id}`, { def: b, kind: 'building', factionId: f.id });
  }
  return index;
}
