// Tests des données de factions (schéma + identité asymétrique).
import { assert, assertEq, loadFactionsFs } from './helpers.mjs';

export const tests = [
  {
    name: 'data: 4 factions chargées et valides',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      assertEq(Object.keys(factions).length, 4, 'nb factions');
      for (const id of ['vikings', 'empire', 'kingdom', 'desert']) {
        assert(factions[id], 'faction ' + id);
      }
    },
  },
  {
    name: 'data: >= 12 unités et >= 10 bâtiments par faction',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      for (const f of Object.values(factions)) {
        assert(f.units.length >= 12, `${f.id}: ${f.units.length} unités`);
        assert(f.buildings.length >= 10, `${f.id}: ${f.buildings.length} bâtiments`);
      }
    },
  },
  {
    name: 'data: vikings sans cavalerie ni siège lourd',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      const v = factions.vikings;
      const cav = v.units.filter(u => (u.tags || []).includes('cavalry'));
      assertEq(cav.length, 0, 'les vikings ne doivent avoir aucune cavalerie');
      const heavySiege = v.units.filter(u => (u.tags || []).includes('siege') && u.damage >= 60);
      assertEq(heavySiege.length, 0, 'pas de siège lourd chez les vikings');
      assert(v.buildings.find(b => b.id === v.anchor).mobile, 'ancre viking mobile');
    },
  },
  {
    name: 'data: royaume a de l upkeep et le château le plus résistant',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      const k = factions.kingdom;
      const withUpkeep = k.units.filter(u => u.upkeep && (u.upkeep.gold || 0) > 0);
      assert(withUpkeep.length >= 5, 'plusieurs unités du royaume ont un upkeep or');
      const castle = k.buildings.find(b => b.id === k.anchor);
      assertEq(castle.isAnchor, true);
      assert(!castle.mobile, 'château statique');
      const maxHpOther = Math.max(...['vikings', 'empire', 'desert'].map(fid => {
        const f = factions[fid];
        return f.buildings.find(b => b.id === f.anchor).hp;
      }));
      assert(castle.hp > maxHpOther, 'le château est l ancre la plus résistante');
    },
  },
  {
    name: 'data: empire a la mécanique supply et des unités moraleImmune',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      const e = factions.empire;
      const supplyBuildings = e.buildings.filter(b => b.aura && b.aura.type === 'supply');
      assert(supplyBuildings.length >= 2, 'postes de ravitaillement');
      const immune = e.units.filter(u => u.moraleImmune);
      assert(immune.length >= 2, 'infanterie lourde au moral infaillible');
      const conscript = e.units.find(u => u.id === 'conscript');
      assert(conscript.moraleMax <= 45, 'concrits au moral bas');
      assert(!e.buildings.find(b => b.id === e.anchor).mobile, 'citadelle statique');
    },
  },
  {
    name: 'data: perles ont immortels (respawn), djinn volant, ancre mobile',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      const d = factions.desert;
      const immortal = d.units.find(u => u.id === 'immortal');
      assert(immortal && immortal.respawn && immortal.respawn.delay > 0, 'immortel avec respawn');
      const djinn = d.units.find(u => u.id === 'djinn');
      assert(djinn && (djinn.tags || []).includes('flying'), 'djinn volant');
      assert(d.buildings.find(b => b.id === d.anchor).mobile, 'caravane mobile');
      const packCamel = d.units.find(u => u.mobileDropoff);
      assert(packCamel, 'chameau de bât = dépôt mobile');
    },
  },
  {
    name: 'data: chaque faction a sa propre nourriture',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      const foodBuildings = {};
      for (const f of Object.values(factions)) {
        foodBuildings[f.id] = f.buildings.filter(b => b.produces && b.produces.resource === 'food').map(b => b.id);
      }
      assert(foodBuildings.vikings.includes('fishing_hut'), 'pêche viking');
      assert(foodBuildings.empire.includes('rice_paddy'), 'riziculture empire');
      assert(foodBuildings.kingdom.includes('farm'), 'ferme royaume');
      assert(foodBuildings.desert.includes('oasis_garden'), 'oasis perles');
    },
  },
  {
    name: 'data: chaîne de raffinage présente dans chaque faction',
    fn: async () => {
      const { factions } = await loadFactionsFs();
      for (const f of Object.values(factions)) {
        const iron = f.buildings.find(b => b.refines && b.refines.input === 'ironOre' && b.refines.output === 'iron');
        const gold = f.buildings.find(b => b.refines && b.refines.input === 'goldOre' && b.refines.output === 'gold');
        assert(iron, f.id + ': raffinage du fer');
        assert(gold, f.id + ': raffinage de l or');
      }
    },
  },
];
