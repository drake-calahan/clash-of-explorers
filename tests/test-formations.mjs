// Tests du module Formations (slice règles phase 5) — src/core/sim/formations.js.
// Section « Ordres et espace » de 01-REGLES.md (chiffres contractuels) : ligne sur
// deux rangs à 0,5 m entre bords, colonne de trois de front, dispersion à 2,5 m entre
// bords, coin de cavalerie par rangs impairs 1/3/5, assignation au plus proche sans
// superposition des gabarits, vitesse du plus lent en cohésion, ordre « rompre »,
// étranglement sans téléportation, aucun reset de délai au changement de formation,
// groupe temporaire sans bonus caché.
// Patterns : helpers.mjs (assert*) ; unités mockées minimales { id, x, z, def } +
// un test sur les vraies defs du catalogue (loadFactionsFs + defOf sur game mocké).
import { assert, assertEq, assertClose, assertThrows, loadFactionsFs } from './helpers.mjs';
import { defOf } from '../src/core/entity.js';
import {
  FORMATIONS, DEFAULT_RADIUS, DEFAULT_SPEED, ARRIVED_EPS,
  radiusOf, computeSlots, cohesionSpeed, narrowPassageFiles, slotSeekStep,
  makeFormationState, breakFormation, changeFormation,
} from '../src/core/sim/formations.js';

const EPS = 1e-9;

// Unité mockée minimale réaliste (champs lus par le module : id, x, z, def.radius, def.speed).
function mkUnit(id, x, z, radius, speed) {
  const def = { radius };
  if (speed !== undefined) def.speed = speed;
  return { id, type: 'unit', x, z, def };
}

function dist(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

// Toute paire de slots assignés : distance entre centres >= r1 + r2 + gapEdge (mesuré entre bords).
function pairCheck(slots, unitsById, gapEdge, msg) {
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const ri = radiusOf(unitsById.get(slots[i].unitId));
      const rj = radiusOf(unitsById.get(slots[j].unitId));
      const d = dist(slots[i].x, slots[i].z, slots[j].x, slots[j].z);
      assert(d >= ri + rj + gapEdge - EPS,
        msg + ' : paire ' + slots[i].unitId + '/' + slots[j].unitId +
        ' d=' + d.toFixed(6) + ' < ' + ri + '+' + rj + '+' + gapEdge);
    }
  }
}

function rankCountsOf(slots) {
  const m = new Map();
  for (const s of slots) m.set(s.rank, (m.get(s.rank) || 0) + 1);
  return m;
}

function groupByRank(slots) {
  const m = new Map();
  for (const s of slots) {
    if (!m.has(s.rank)) m.set(s.rank, []);
    m.get(s.rank).push(s);
  }
  return m;
}

// Nombre de valeurs deux à deux distantes de plus de eps.
function distinctCount(arr, eps = 1e-6) {
  const seen = [];
  for (const v of arr) {
    if (!seen.some(w => Math.abs(w - v) <= eps)) seen.push(v);
  }
  return seen.length;
}

export const tests = [
  {
    name: 'formations: ligne de 6 (r=0,45) — 2 rangs de 3, edge gap 0,5 m entre bords respecté',
    fn: () => {
      const units = [
        mkUnit(1, -4, 2, 0.45), mkUnit(2, 3, -1, 0.45), mkUnit(3, 0, 5, 0.45),
        mkUnit(4, 6, 4, 0.45), mkUnit(5, -2, -3, 0.45), mkUnit(6, 1, 0, 0.45),
      ];
      const slots = computeSlots(units, 'line', 0, 0, 0);
      assertEq(slots.length, 6, '6 slots');
      const counts = rankCountsOf(slots);
      assertEq(counts.size, 2, 'exactement 2 rangs');
      assertEq(counts.get(1), 3, 'rang 1 (tête) = 3 unités');
      assertEq(counts.get(2), 3, 'rang 2 = 3 unités');
      const byId = new Map(units.map(u => [u.id, u]));
      pairCheck(slots, byId, FORMATIONS.line.gapEdge, 'ligne 6');
      // Distance minimale entre centres = 0,45+0,45+0,5 = 1,4 m (atteinte par les voisins).
      let minD = Infinity;
      for (let i = 0; i < slots.length; i++) {
        for (let j = i + 1; j < slots.length; j++) {
          minD = Math.min(minD, dist(slots[i].x, slots[i].z, slots[j].x, slots[j].z));
        }
      }
      assertClose(minD, 1.4, EPS, 'voisins à 1,4 m entre centres (0,9 m de gabarits + 0,5 m entre bords)');
      // Formation centrée sur (cx, cz).
      const mx = slots.reduce((a, s) => a + s.x, 0) / slots.length;
      const mz = slots.reduce((a, s) => a + s.z, 0) / slots.length;
      assertClose(mx, 0, EPS, 'centrée en x');
      assertClose(mz, 0, EPS, 'centrée en z');
    },
  },
  {
    name: 'formations: colonne de 6 — 3 de front × 2 rangs (4 -> 3+1, 7 -> 3+3+1)',
    fn: () => {
      const mk = (n) => Array.from({ length: n }, (_, i) => mkUnit(i + 1, (i % 3) * 4 - 4, Math.floor(i / 3) * 4 - 2, 0.45));
      const slots6 = computeSlots(mk(6), 'column', 0, 0, 0);
      assertEq(slots6.length, 6, '6 slots');
      const c6 = rankCountsOf(slots6);
      assertEq(c6.size, 2, '2 rangs de profondeur');
      assertEq(c6.get(1), 3, 'rang 1 = 3 de front');
      assertEq(c6.get(2), 3, 'rang 2 = 3 de front');
      for (const [rank, arr] of groupByRank(slots6)) {
        assertEq(arr.map(s => s.file).sort().join(','), '0,1,2', 'rang ' + rank + ' : 3 files (3 de front)');
      }
      pairCheck(slots6, new Map(mk(6).map(u => [u.id, u])), FORMATIONS.column.gapEdge, 'colonne 6');
      // Autres effectifs : 4 -> rangs [3,1] ; 7 -> rangs [3,3,1].
      const c4 = rankCountsOf(computeSlots(mk(4), 'column', 0, 0, 0));
      assertEq(c4.get(1), 3, 'colonne de 4 : rang 1 = 3');
      assertEq(c4.get(2), 1, 'colonne de 4 : rang 2 = 1 (centré)');
      const c7 = rankCountsOf(computeSlots(mk(7), 'column', 0, 0, 0));
      assertEq(c7.get(1), 3, 'colonne de 7 : rang 1 = 3');
      assertEq(c7.get(2), 3, 'colonne de 7 : rang 2 = 3');
      assertEq(c7.get(3), 1, 'colonne de 7 : rang 3 = 1');
    },
  },
  {
    name: 'formations: dispersion de 4 — edge gap 2,5 m respecté entre tous les centres',
    fn: () => {
      const units = [mkUnit(1, -6, 1, 0.45), mkUnit(2, 5, -3, 0.45), mkUnit(3, 2, 6, 0.45), mkUnit(4, -1, -5, 0.45)];
      const slots = computeSlots(units, 'dispersion', 3, -2, 0);
      assertEq(slots.length, 4, '4 slots');
      pairCheck(slots, new Map(units.map(u => [u.id, u])), FORMATIONS.dispersion.gapEdge, 'dispersion 4');
      // Grille 2×2 (facing 0) : 2 x distincts et 2 z distincts, centrée sur (3, -2).
      assertEq(distinctCount(slots.map(s => s.x)), 2, '2 colonnes');
      assertEq(distinctCount(slots.map(s => s.z)), 2, '2 rangs');
      const mx = slots.reduce((a, s) => a + s.x, 0) / 4;
      const mz = slots.reduce((a, s) => a + s.z, 0) / 4;
      assertClose(mx, 3, EPS, 'centrée en x sur cx');
      assertClose(mz, -2, EPS, 'centrée en z sur cz');
      // Distance minimale = 2*0,45 + 2,5 = 3,4 m entre centres.
      let minD = Infinity;
      for (let i = 0; i < slots.length; i++) {
        for (let j = i + 1; j < slots.length; j++) {
          minD = Math.min(minD, dist(slots[i].x, slots[i].z, slots[j].x, slots[j].z));
        }
      }
      assertClose(minD, 3.4, EPS, 'voisins à 3,4 m entre centres (0,9 + 2,5 entre bords)');
    },
  },
  {
    name: 'formations: coin de cavalerie de 6 — rangs 1/3/2, rang 1 devant et centré',
    fn: () => {
      const units = Array.from({ length: 6 }, (_, i) => mkUnit(i + 1, Math.cos(i * 2.1) * 7, Math.sin(i * 2.1) * 7, 0.6));
      const slots = computeSlots(units, 'wedge', 0, 0, 0);
      assertEq(slots.length, 6, '6 slots');
      const counts = rankCountsOf(slots);
      assertEq(counts.get(1), 1, 'rang 1 = 1 (rangs impairs 1/3/5)');
      assertEq(counts.get(2), 3, 'rang 2 = 3');
      assertEq(counts.get(3), 2, 'rang 3 = 2 (6 = 1+3+2, rang 3 tronqué sur 5 places)');
      assertEq(counts.size, 3, '3 rangs');
      const byRank = groupByRank(slots);
      const zOf = (r) => byRank.get(r).map(s => s.z);
      const xOf = (r) => byRank.get(r).map(s => s.x);
      // Rang 1 devant (facing 0 = +Z) et centré sur l'axe.
      assert(Math.min(...zOf(1)) > Math.max(...zOf(2)), 'rang 1 devant le rang 2');
      assert(Math.min(...zOf(2)) > Math.max(...zOf(3)), 'rang 2 devant le rang 3');
      assertClose(xOf(1)[0], 0, EPS, 'rang 1 centré (x = cx)');
      // Forme en coin : le rang 2 s'étend plus largement que le rang 1.
      assert(Math.max(...xOf(2).map(Math.abs)) > Math.max(...xOf(1).map(Math.abs)), 'coin : rang 2 plus large que rang 1');
      // Rang 3 tronqué à 2 places, centré : x symétriques à ±s/2 (s = 2*0,6+0,5 = 1,7).
      const x3 = xOf(3).sort((a, b) => a - b);
      assertClose(x3[0] + x3[1], 0, EPS, 'rang 3 symétrique autour de l axe');
      assertClose(Math.abs(x3[0]), 0.85, EPS, 'rang 3 à ±s/2 = ±0,85 m');
      pairCheck(slots, new Map(units.map(u => [u.id, u])), FORMATIONS.wedge.gapEdge, 'coin 6');
    },
  },
  {
    name: 'formations: assignation au plus proche gloutonne stable par id — pas de double assignation, déterministe',
    fn: () => {
      // (a) Preuve du glouton PAR ID (et non optimum global) : ligne de 2 -> slots
      // A(0, +0,7) rang 1 et B(0, -0,7) rang 2 (s = 1,4). u1 (id 1) est à 0,1 m de A,
      // u2 (id 2) à 0,05 m de A : le glouton donne A à u1 et B à u2, alors que
      // l'optimum global (somme des distances) serait u1->B, u2->A.
      const u1 = mkUnit(1, 0, 0.6, 0.45);
      const u2 = mkUnit(2, 0, 0.65, 0.45);
      const two = computeSlots([u1, u2], 'line', 0, 0, 0);
      const s1 = two.find(s => s.unitId === 1);
      const s2 = two.find(s => s.unitId === 2);
      assertEq(s1.rank, 1, 'u1 (plus petit id) prend le slot le plus proche : rang de tête');
      assertClose(s1.z, 0.7, EPS, 'u1 sur le slot A (z = +0,7)');
      assertEq(s2.rank, 2, 'u2 reçoit le slot restant bien que A soit plus proche pour elle');
      assertClose(s2.z, -0.7, EPS, 'u2 sur le slot B (z = -0,7)');
      // (b) 4 unités dispersées : pas de double assignation, invariant glouton, déterminisme.
      const units = [
        mkUnit(1, 8, 10.7, 0.45), mkUnit(2, 12, 10.7, 0.45),
        mkUnit(3, 8, 9.3, 0.45), mkUnit(4, 12, 9.3, 0.45),
      ];
      const a = computeSlots(units, 'line', 10, 10, 0);
      assertEq(new Set(a.map(s => s.unitId)).size, 4, 'unitIds uniques (pas de double assignation)');
      assertEq(distinctCount(a.map(s => s.x + Math.SQRT2 * s.z), 1e-6), 4, 'positions de slots distinctes');
      const assign = new Map(a.map(s => [s.unitId, s]));
      assertEq(assign.get(1).rank, 1, 'u1 au rang de tête');
      assertEq(assign.get(1).file, 0, 'u1 à gauche (file 0)');
      assertClose(assign.get(1).x, 9.3, EPS, 'u1 sur le slot le plus proche (9,3 ; 10,7)');
      assertClose(assign.get(1).z, 10.7, EPS, 'u1 z = 10,7');
      assertEq(assign.get(2).file, 1, 'u2 à droite (file 1)');
      assertEq(assign.get(3).rank, 2, 'u3 au rang 2');
      assertEq(assign.get(4).rank, 2, 'u4 au rang 2');
      // Invariant glouton : pour chaque unité (ordre id croissant), son slot est le plus
      // proche parmi ceux non pris par les unités d'id inférieur.
      const sorted = [...units].sort((p, q) => p.id - q.id);
      for (let k = 0; k < sorted.length; k++) {
        const u = sorted[k];
        const mine = assign.get(u.id);
        const dMine = dist(u.x, u.z, mine.x, mine.z);
        for (let j = k + 1; j < sorted.length; j++) {
          const other = assign.get(sorted[j].id);
          const dOther = dist(u.x, u.z, other.x, other.z);
          assert(dMine <= dOther + EPS, 'invariant glouton violé pour l unité ' + u.id);
        }
      }
      // Déterminisme : même entrée -> même sortie ; ordre du tableau d'entrée sans effet.
      const b = computeSlots(units, 'line', 10, 10, 0);
      assertEq(JSON.stringify(a), JSON.stringify(b), 'même entrée -> même sortie');
      const shuffled = [units[2], units[0], units[3], units[1]];
      const c = computeSlots(shuffled, 'line', 10, 10, 0);
      assertEq(JSON.stringify(a), JSON.stringify(c), 'tri stable par id : ordre d entrée sans effet');
    },
  },
  {
    name: 'formations: pas de superposition avec rayons différents (0,4 / 0,65) — r1+r2+gap pour toute paire',
    fn: () => {
      const units = [
        mkUnit(1, -3, 1, 0.4), mkUnit(2, 2, -2, 0.65), mkUnit(3, 0, 4, 0.4),
        mkUnit(4, 5, 0, 0.65), mkUnit(5, -1, -4, 0.4), mkUnit(6, 3, 3, 0.65),
      ];
      const byId = new Map(units.map(u => [u.id, u]));
      const line = computeSlots(units, 'line', 0, 0, 0);
      pairCheck(line, byId, FORMATIONS.line.gapEdge, 'ligne rayons mixtes (Rmax 0,65 -> s = 1,8)');
      const disp = computeSlots(units, 'dispersion', 0, 0, 0);
      pairCheck(disp, byId, FORMATIONS.dispersion.gapEdge, 'dispersion rayons mixtes');
      const wedge = computeSlots(units, 'wedge', 0, 0, 0);
      pairCheck(wedge, byId, FORMATIONS.wedge.gapEdge, 'coin rayons mixtes');
      // Rayon par défaut 0,45 quand ni u.radius ni u.def.radius n'est renseigné.
      const noDef = [{ id: 1, x: 0, z: 0 }, { id: 2, x: 5, z: 0 }, { id: 3, x: 0, z: 5 }, { id: 4, x: 5, z: 5 }];
      const d4 = computeSlots(noDef, 'line', 0, 0, 0);
      pairCheck(d4, new Map(noDef.map(u => [u.id, u])), FORMATIONS.line.gapEdge, 'défaut 0,45 (paires >= 0,45+0,45+0,5)');
      assertEq(radiusOf({}), DEFAULT_RADIUS, 'radiusOf : défaut 0,45');
      assertEq(radiusOf({ def: { radius: 0.65 } }), 0.65, 'radiusOf : def.radius');
      assertEq(radiusOf({ radius: 0.4, def: { radius: 0.65 } }), 0.4, 'radiusOf : u.radius prioritaire');
    },
  },
  {
    name: 'formations: cohesionSpeed — vitesse du plus lent (2,8), défaut documenté, groupe vide',
    fn: () => {
      const units = [mkUnit(1, 0, 0, 0.45, 3.2), mkUnit(2, 0, 0, 0.45, 2.8), mkUnit(3, 0, 0, 0.45, 3.0)];
      assertEq(cohesionSpeed(units), 2.8, 'min des def.speed sans résolveur (u.def)');
      assertEq(cohesionSpeed(units, (u) => u.def), 2.8, 'min avec résolveur (u) => def');
      // def sans speed -> DEFAULT_SPEED documenté (3 m/s).
      const noSpeed = [mkUnit(1, 0, 0, 0.45, 3.2), mkUnit(2, 0, 0, 0.45)];
      assertEq(cohesionSpeed(noSpeed), Math.min(3.2, DEFAULT_SPEED), 'défaut si def.speed absent');
      assertEq(DEFAULT_SPEED, 3, 'DEFAULT_SPEED documenté = 3 m/s');
      assertEq(cohesionSpeed([]), 0, 'groupe vide -> 0');
      assertEq(cohesionSpeed(null), 0, 'null -> 0');
    },
  },
  {
    name: 'formations: narrowPassageFiles — n = floor((L+gap)/(2r+gap)) borné à >= 1, sans téléportation',
    fn: () => {
      // Formule documentée : n files côte à côte occupent n*2r + (n-1)*gap <= L.
      assertEq(narrowPassageFiles(5, 0.45, 0.5), 3,
        'L=5 : 3 files (3*0,9+2*0,5 = 3,7 <= 5 ; 4 files = 5,1 > 5)');
      assertEq(narrowPassageFiles(2.0, 0.45, 0.5), 1,
        'L=2,0 : 1 seule file (2 files = 2*0,9+0,5 = 2,3 > 2,0)');
      assertEq(narrowPassageFiles(2.31, 0.45, 0.5), 2, 'L=2,31 : 2 files tiennent');
      assertEq(narrowPassageFiles(2.29, 0.45, 0.5), 1, 'L=2,29 : 2 files ne tiennent pas');
      assertEq(narrowPassageFiles(14, 0.45, 0.5), 10,
        'L=14 : 10 files (10*0,9+9*0,5 = 13,5 <= 14 ; 11 files = 14,9 > 14)');
      assertEq(narrowPassageFiles(5), 3, 'défauts r=0,45 gap=0,5');
      assertEq(narrowPassageFiles(0), 1, 'largeur nulle -> 1 file minimum (jamais 0)');
      assertEq(narrowPassageFiles(-3), 1, 'largeur négative -> 1 file minimum');
    },
  },
  {
    name: 'formations: slotSeekStep — pas borné à speed*dt, arrived < 0,15 m, jamais de téléportation, pur',
    fn: () => {
      const slot = { x: 10, z: 0 };
      const u = { id: 1, x: 0, z: 0 };
      const r1 = slotSeekStep(u, slot, 3, 0.1);
      assertClose(r1.x, 0.3, EPS, 'avance de speed*dt = 0,3 m');
      assertClose(r1.z, 0, EPS, 'pas de dérive latérale');
      assertEq(r1.arrived, false, 'loin du slot : pas arrived');
      assertEq(u.x, 0, 'pur : u.x non muté');
      assertEq(u.z, 0, 'pur : u.z non muté');
      // Convergence sans téléportation : chaque pas <= speed*dt + eps, rapprochement monotone.
      let cur = { x: 0, z: 0 };
      let steps = 0, arrived = false;
      while (!arrived && steps < 200) {
        const r = slotSeekStep(cur, slot, 3, 0.1);
        const d = dist(cur.x, cur.z, r.x, r.z);
        assert(d <= 3 * 0.1 + EPS, 'pas <= speed*dt (pas de téléportation), d=' + d);
        assert(dist(r.x, r.z, slot.x, slot.z) <= dist(cur.x, cur.z, slot.x, slot.z) + EPS,
          'rapprochement monotone (pas de dépassement)');
        cur = { x: r.x, z: r.z };
        arrived = r.arrived;
        steps++;
      }
      assert(arrived, 'arrivé en moins de 200 pas');
      assert(dist(cur.x, cur.z, slot.x, slot.z) <= ARRIVED_EPS + EPS, 'arrived à moins de 0,15 m du slot');
      // Proche du slot : atterrissage exact si le pas couvre la distance restante.
      const near = slotSeekStep({ x: 9.9, z: 0 }, slot, 3, 0.1);
      assertClose(near.x, 10, EPS, 'atterrit sur le slot');
      assertEq(near.arrived, true, 'arrived');
      // Unité lente (pas 0,04 m) : arrived déclenché sous 0,15 m sans téléportation.
      const slow1 = slotSeekStep({ x: 9.8, z: 0 }, slot, 0.4, 0.1);
      assertClose(slow1.x, 9.84, EPS, 'pas de 0,04 m');
      assertEq(slow1.arrived, false, 'reste à ~0,16 m > 0,15 : pas arrived');
      const slow2 = slotSeekStep({ x: slow1.x, z: 0 }, slot, 0.4, 0.1);
      assertClose(slow2.x, 9.88, EPS, 'pas de 0,04 m');
      assertEq(slow2.arrived, true, 'reste à ~0,12 m <= 0,15 : arrived');
      // dt nul / vitesse nulle : aucun mouvement.
      const zero = slotSeekStep({ x: 0, z: 0 }, slot, 3, 0);
      assertEq(zero.x, 0, 'dt=0 : pas de mouvement');
      assertEq(zero.arrived, false, 'dt=0 loin du slot : pas arrived');
      const still = slotSeekStep({ x: 9.9, z: 0 }, slot, 0, 0.1);
      assertEq(still.x, 9.9, 'speed=0 : pas de mouvement');
      assertEq(still.arrived, true, 'speed=0 à 0,1 m : arrived (déjà à moins de 0,15 m)');
      // Direction quelconque (slot derrière) : avance sans dépassement.
      const back = slotSeekStep({ x: 0, z: 0 }, { x: -5, z: 0 }, 3, 0.1);
      assertClose(back.x, -0.3, EPS, 'avance vers l arrière bornée à speed*dt');
    },
  },
  {
    name: 'formations: orientation — facing = π/2 tourne la ligne (rangs perpendiculaires, rang 1 devant)',
    fn: () => {
      const cx = 10, cz = 20;
      const units = Array.from({ length: 6 }, (_, i) =>
        mkUnit(i + 1, cx + Math.cos(i * Math.PI / 3) * 8, cz + Math.sin(i * Math.PI / 3) * 8, 0.45));
      const s0 = computeSlots(units, 'line', cx, cz, 0);
      const s90 = computeSlots(units, 'line', cx, cz, Math.PI / 2);
      // facing 0 : dans un rang, z constant (le rang s'étend en x) ; rang 1 devant en +Z.
      for (const [rank, arr] of groupByRank(s0)) {
        const zs = arr.map(s => s.z);
        assert(Math.max(...zs) - Math.min(...zs) < EPS, 'facing 0 : rang ' + rank + ' aligné en z');
      }
      const z1 = s0.filter(s => s.rank === 1).map(s => s.z);
      const z2 = s0.filter(s => s.rank === 2).map(s => s.z);
      assert(Math.min(...z1) > Math.max(...z2), 'facing 0 : rang 1 devant (z plus grand)');
      // facing π/2 : dans un rang, x constant (le rang s'étend en z — perpendiculaire) ; rang 1 devant en +X.
      for (const [rank, arr] of groupByRank(s90)) {
        const xs = arr.map(s => s.x);
        assert(Math.max(...xs) - Math.min(...xs) < EPS, 'facing π/2 : rang ' + rank + ' aligné en x');
      }
      const x1 = s90.filter(s => s.rank === 1).map(s => s.x);
      const x2 = s90.filter(s => s.rank === 2).map(s => s.x);
      assert(Math.min(...x1) > Math.max(...x2), 'facing π/2 : rang 1 devant (+X)');
      // Les positions tournent avec facing : ensemble(s90) = rotation de 90° de ensemble(s0).
      // Rotation locale (lx, lz) -> (lz, -lx), soit en monde autour de (cx, cz) : (x, z) -> (cx + (z-cz), cz - (x-cx)).
      const rot = s0.map(s => ({ x: cx + (s.z - cz), z: cz - (s.x - cx) }));
      const used = new Array(s90.length).fill(false);
      for (const p of rot) {
        let found = -1;
        for (let i = 0; i < s90.length; i++) {
          if (used[i]) continue;
          if (dist(p.x, p.z, s90[i].x, s90[i].z) < 1e-6) { found = i; break; }
        }
        assert(found >= 0, 'position tournée retrouvée à facing π/2 : ' + p.x.toFixed(6) + ',' + p.z.toFixed(6));
        used[found] = true;
      }
    },
  },
  {
    name: 'formations: rompre / changer de formation — fin de cohésion, AUCUN reset de cooldown, erreurs',
    fn: () => {
      const state = makeFormationState({ id: 'g1', unitIds: [3, 1, 2], formationId: 'line', cx: 0, cz: 0, facing: 0 });
      assertEq(JSON.stringify(state.unitIds), JSON.stringify([1, 2, 3]), 'unitIds triés par id');
      assertEq(state.cohesive, true, 'cohésion active à la création');
      assertEq(state.formationId, 'line', 'formation initiale');
      assertEq(state.slots.length, 0, 'slots vides à la création');
      // Timers portés par l'état (côté intégrateur) — ne doivent JAMAIS être remis à zéro.
      state.attackCd = 5; state.chargeCd = 12; state.repathTimer = 1; state.braceTimer = 0.5;
      state.slots = [{ unitId: 1, x: 0, z: 0, rank: 1, file: 0 }];
      breakFormation(state);
      assertEq(state.cohesive, false, 'rompre -> fin de cohésion (vitesses individuelles)');
      assertEq(state.attackCd, 5, 'rompre : aucun reset de attackCd');
      assertEq(state.chargeCd, 12, 'rompre : aucun reset de chargeCd');
      assertEq(state.repathTimer, 1, 'rompre : aucun reset de repathTimer');
      assertEq(state.braceTimer, 0.5, 'rompre : aucun reset de braceTimer');
      assertEq(state.formationId, 'line', 'rompre : formation conservée');
      assertEq(state.slots.length, 1, 'rompre : slots conservés (les unités finissent d y aller)');
      changeFormation(state, 'wedge');
      assertEq(state.formationId, 'wedge', 'changement de formation appliqué');
      assertEq(state.cohesive, true, 'un ordre de formation réactive la cohésion');
      assertEq(state.attackCd, 5, 'changement : aucun reset de attackCd');
      assertEq(state.chargeCd, 12, 'changement : aucun reset de chargeCd');
      assertEq(state.repathTimer, 1, 'changement : aucun reset de repathTimer');
      assertThrows(() => changeFormation(state, 'inexistant'), 'changeFormation rejette une formation inconnue');
      assertThrows(() => makeFormationState({ id: 'g2', unitIds: [1], formationId: 'inexistant', cx: 0, cz: 0, facing: 0 }),
        'makeFormationState rejette une formation inconnue');
      assertThrows(() => computeSlots([{ id: 1, x: 0, z: 0 }], 'inexistant', 0, 0, 0),
        'computeSlots rejette une formation inconnue');
      assertEq(computeSlots([], 'line', 0, 0, 0).length, 0, 'groupe vide -> aucun slot');
      // Unité seule : slot unique exactement au centre demandé.
      const solo = computeSlots([{ id: 7, x: 3, z: 4, def: { radius: 0.45 } }], 'line', 5, 5, 0);
      assertEq(solo.length, 1, '1 slot');
      assertClose(solo[0].x, 5, EPS, 'slot au centre (x = cx)');
      assertClose(solo[0].z, 5, EPS, 'slot au centre (z = cz)');
      assertEq(solo[0].rank, 1, 'rang 1');
      assertEq(solo[0].file, 0, 'file 0');
    },
  },
  {
    name: 'formations: données réelles du catalogue (kingdom) — vitesses et rayons des defs',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      const mockGame = { factions }; // defOf ne lit que game.factions
      const ids = ['levy', 'pikeman', 'light_cavalry', 'heavy_knight'];
      const defs = ids.map(id => defOf(mockGame, 'kingdom', id));
      assert(defs.every(Boolean), 'defs kingdom trouvés dans le catalogue');
      const units = defs.map((d, i) => ({
        id: i + 1, type: 'unit',
        x: Math.cos(i * 1.7) * 6, z: Math.sin(i * 1.7) * 6,
        factionId: 'kingdom', defId: d.id, def: d,
      }));
      // Vitesses réelles : levy 2,8 / pikeman 2,5 / light_cavalry 5,8 / heavy_knight 5,2 -> min 2,5.
      const sp = cohesionSpeed(units, (u) => defOf(mockGame, u.factionId, u.defId));
      assertEq(sp, 2.5, 'cohesionSpeed = vitesse du plus lent (pikeman 2,5 m/s)');
      // Rayons réels (0,45 / 0,5 / 0,6 / 0,65) : aucune superposition en ligne (gap 0,5).
      const slots = computeSlots(units, 'line', 0, 0, 0);
      assertEq(slots.length, 4, '4 slots');
      pairCheck(slots, new Map(units.map(u => [u.id, u])), FORMATIONS.line.gapEdge, 'ligne defs réelles');
      // Coin de cavalerie avec les 2 cavaliers réels (r 0,6 et 0,65) : rangs [1,1].
      const cav = units.filter(u => u.defId === 'light_cavalry' || u.defId === 'heavy_knight');
      const wslots = computeSlots(cav, 'wedge', 0, 0, 0);
      const wc = rankCountsOf(wslots);
      assertEq(wc.get(1), 1, 'coin de 2 : rang 1 = 1 place');
      assertEq(wc.get(2), 1, 'coin de 2 : rang 2 = 1 (tronqué sur 3 places)');
      pairCheck(wslots, new Map(cav.map(u => [u.id, u])), FORMATIONS.wedge.gapEdge, 'coin defs réelles');
      // opts.radiusOf : résolveur personnalisé (cas du câblage avec unitDef(game, u)).
      const viaResolver = computeSlots(units, 'line', 0, 0, 0, { radiusOf: (u) => defOf(mockGame, u.factionId, u.defId).radius });
      pairCheck(viaResolver, new Map(units.map(u => [u.id, u])), FORMATIONS.line.gapEdge, 'ligne via opts.radiusOf');
    },
  },
];
