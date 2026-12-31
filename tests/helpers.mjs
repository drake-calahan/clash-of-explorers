// Helpers de test minimalistes (zéro dépendance).
import { readFile } from 'node:fs/promises';
import { loadFactions, buildIndex } from '../src/data.js';

export function assert(cond, msg) {
  if (!cond) throw new Error('assert failed: ' + (msg || ''));
}
export function assertEq(a, b, msg) {
  if (a !== b) throw new Error(`assertEq failed: ${a} !== ${b} ${msg || ''}`);
}
export function assertClose(a, b, eps, msg) {
  if (Math.abs(a - b) > eps) throw new Error(`assertClose failed: ${a} ~ ${b} (eps ${eps}) ${msg || ''}`);
}
export function assertThrows(fn, msg) {
  let threw = false;
  try { fn(); } catch { threw = true; }
  if (!threw) throw new Error('assertThrows failed: ' + (msg || ''));
}

export async function loadFactionsFs() {
  const fetchJson = async (p) => JSON.parse(await readFile(new URL('../' + p, import.meta.url), 'utf8'));
  const factions = await loadFactions(fetchJson);
  return { factions, index: buildIndex(factions) };
}

// Exécute la simulation jusqu'à ce que pred(game) soit vrai ou timeout (en ticks)
export function runUntil(game, pred, maxTicks, dt = 0.1, tickFn) {
  for (let i = 0; i < maxTicks; i++) {
    tickFn(game, dt);
    if (pred(game)) return i;
  }
  return -1;
}
