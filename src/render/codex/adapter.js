// Pont entre NOTRE moteur de rendu et le stack unités de l'édition Codex V7
// (livraison Codex du 2026-12-30, fork du socle 5366d28) :
//   atelier.js — géométrie procédurale détaillée (profils de section, ~11,7k
//                triangles/unité en moyenne, cape, caparaçons, engins à roues)
//   rig.js     — skinning (1 SkinnedMesh/unité, poids partagés coude/genou),
//                matériaux « forge » (maille/cuir/métal/lin projetés par shader,
//                assets/forge.png) + AO cuite dans les couleurs de sommets
//   motion.js  — animation IK : pieds plantés (pas de glissement), mains sur
//                cibles à 2 segments, cycle d'archer complet, prises à deux
//                mains par style d'arme, roues indexées sur la distance réelle.
//
// Contrat côté Codex : soldier(game, u, def, teamColor) → group avec
// userData.parts ; pose(rec, e, game, time, dt, distanceParcourue).
// Contrat côté nous : group.userData.rig.animate(rec, e, dt, time, moving,
// attacking) — voir entities.js. La sim n'est JAMAIS modifiée : le proxy
// d'entité ci-dessous est en lecture seule (getters).
//
// Les defId et les tags des 53 unités sont identiques à 100 % entre les
// données Codex et les nôtres (vérifié par diff le 2026-12-30) : la table
// CODEX_UNIT_IDS est extensible à tout le roster sans adaptation de données.
import { soldier } from './atelier.js';
import { pose } from './rig.js';

// Généralisation 53/53 (2026-12-30) : tout le roster routé vers le stack Codex.
// defId et tags identiques à 100 % avec les données Codex (diff vérifié) ;
// le hover des volantes reste appliqué génériquement par entities.js (tags def).
// Pour revenir aux rigs historiques : vider ce Set.
export const CODEX_UNIT_IDS = new Set([
  // Jarls (vikings)
  'thrall', 'bondir', 'axe_thrower', 'archer', 'seaxman', 'ranger', 'war_hounds',
  'hirdman', 'pierrier', 'volva', 'huskarl', 'berserkr', 'valkyrie', 'jarl',
  // Marches (kingdom)
  'serf', 'levy', 'man_at_arms', 'longbowman', 'crossbowman', 'pikeman',
  'light_cavalry', 'chaplain', 'military_engineer', 'heavy_knight', 'mercenary',
  'mangonel', 'marshal',
  // Empire Céleste
  'peasant', 'conscript', 'levy_archer', 'horse_scout', 'engineer', 'fire_lancer',
  'iron_guard', 'mandarin', 'chu_ko_nu', 'samurai', 'ninja', 'trebuchet',
  'warrior_monk',
  // Perles (desert)
  'nomad', 'desert_spear', 'foot_archer', 'slinger', 'horse_archer', 'camel_rider',
  'pack_camel', 'sand_assassin', 'fire_priest', 'satrap', 'immortal', 'djinn',
  'war_elephant',
]);

export function createCodexUnit(game, u, def, teamCol) {
  const group = soldier(game, {
    id: u.id, factionId: u.factionId, owner: u.owner, attackCd: 0,
  }, def, teamCol);
  const rig = {
    // pose() possède son cycle d'attaque (0,55 s, détection hit===.55) :
    // entities.js ne doit PAS décrémenter rec.swingTimer pour ces unités.
    ownsSwingTimer: true,
    // LOD drawRange : bindSoldier range les petites pièces en fin d'index ;
    // entities.js réduit la plage de dessin au-delà de 29 m (rétablit < 26 m).
    codexLOD: true,
    // pose() anime la chute via downUntil : la pose de chute KI-22
    // (entities.js) est désactivée pour ces unités pour éviter un double
    // basculement.
    handlesFall: true,
    animate(rec, e, dt, time, moving, attacking) {
      if (!rec.def) rec.def = def;
      // Front montant d'attaque : notre événement pose rec.swingTimer = 0,25 ;
      // on le cale sur le cycle Codex (0,55) pour que hit===.55 se déclenche.
      if (attacking && !rec._codexSwing) { rec._codexSwing = true; rec.swingTimer = 0.55; }
      else if (!attacking) rec._codexSwing = false;
      // Distance réelle parcourue depuis la dernière frame : la foulée IK
      // (et le galop) sont indexés sur la distance, pas sur le temps.
      const px = rec._codexPx ?? e.x, pz = rec._codexPz ?? e.z;
      const actual = Math.hypot(e.x - px, e.z - pz);
      rec._codexPx = e.x; rec._codexPz = e.z;
      // Proxy d'entité en LECTURE SEULE (getters vivants) : downUntil mappé
      // sur nos compteurs de chute + relevé (secondes restantes).
      const proxy = rec._codexProxy || (rec._codexProxy = {
        get id() { return e.id; },
        get x() { return e.x; },
        get z() { return e.z; },
        get state() { return e.state; },
        get attackCd() { return e.attackCd || 0; },
        get targetId() { return e.targetId; },
        get order() { return e.order; },
        get downUntil() {
          return (game.time || 0) + (e.fallen || 0) + (e.gettingUp || 0);
        },
      });
      pose(rec, proxy, game, time, dt, actual);
    },
  };
  group.userData.rig = rig;
  return { group, parts: group.userData.parts, rig };
}
