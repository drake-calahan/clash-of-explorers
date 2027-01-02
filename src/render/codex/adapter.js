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
import * as T from '../../../vendor/three.module.js';
import { soldier } from './atelier.js';
import { pose } from './rig.js';
import { prepare, refine } from './stance.js';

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

// Cache unposed skeletons. New recruits own bones, materials and draw ranges.
const libraries=new WeakMap();
function recruit(game,u,def,team){
  if(!libraries.has(game))libraries.set(game,new Map());
  const library=libraries.get(game);
  const key=[def.id,u.owner,team.getHex(),def.tags.includes('cavalry')||def.id==='iron_guard'?u.id%4:0].join('/');
  let model=library.get(key);
  if(!model){
    model=soldier(game,u,def,team);
    library.set(key,model);
  }
  const copies=new Map();
  let original,skin;
  function branch(o){
    const c=o.isSkinnedMesh?new T.SkinnedMesh(o.geometry.clone(),o.material):new T.Group();
    if(o.isSkinnedMesh){original=o;skin=c;copies.set(o.geometry,c.geometry)}
    c.position.copy(o.position);c.quaternion.copy(o.quaternion);c.scale.copy(o.scale);
    c.name=o.name;c.visible=o.visible;c.castShadow=o.castShadow;c.receiveShadow=o.receiveShadow;
    copies.set(o,c);
    for(const child of o.children)c.add(branch(child));
    return c;
  }
  const root=branch(model);
  function remap(o){
    if(copies.has(o))return copies.get(o);
    if(!o||typeof o!=='object')return o;
    if(Array.isArray(o))return o.map(remap);
    if(o.clone)return o.clone();
    const c={};copies.set(o,c);
    for(const [k,v] of Object.entries(o))c[k]=remap(v);
    return c;
  }
  model.traverse(o=>{if(o.pad) copies.get(o).pad=copies.get(o.pad)});
  root.userData.parts=remap(model.userData.parts);
  root.updateMatrixWorld(true);
  skin.bind(new T.Skeleton(original.skeleton.bones.map(b=>copies.get(b))),new T.Matrix4());
  skin.boundingSphere=original.boundingSphere.clone();
  skin.userData.entityId=u.id;
  return root;
}

export function createCodexUnit(game, u, def, teamCol) {
  const group = recruit(game, {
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
      // Attack cooldown resets also cover missed swings and successive volleys.
      if (dt<=0 && rec.initialized) return;
      rec.initialized=true;
      if ((e.attackCd||0) > (rec.lastCd||0)+.001) rec.swingTimer = 0.55;
      if(e.attackCd!==rec.lastCd) rec.cdElapsed=0;
      else rec.cdElapsed=(rec.cdElapsed||0)+dt;
      rec.lastCd=e.attackCd||0;
      rec.cooldown=Math.max(0,rec.lastCd-Math.min(.099,rec.cdElapsed||0));
      // Distance réelle parcourue depuis la dernière frame : la foulée IK
      // (et le galop) sont indexés sur la distance, pas sur le temps.
      const {x,z}=group.position;
      const dx=x-(rec._codexPx??x), dz=z-(rec._codexPz??z);
      const actual=Math.min(Math.hypot(dx,dz),Math.max(.05,(def.speed||4)*dt*2));
      rec._codexPx=x; rec._codexPz=z;
      rec.travel=dx*Math.sin(group.rotation.y)+dz*Math.cos(group.rotation.y);
      rec.turn=Math.sin(e.facing-group.rotation.y);
      if(e.hp<rec.hpLast) rec.flinch=.33;
      rec.hpLast=e.hp;
      const proxy = rec._codexProxy || (rec._codexProxy = {
        get id() { return e.id; },
        get x() { return e.x; },
        get z() { return e.z; },
        get state() { return e.state; },
        get attackCd() { return rec.cooldown; },
        get targetId() { return e.targetId; },
        get order() { return e.order; },
        get downUntil() {
          return (game.time || 0) + (e.fallen || 0) + (e.gettingUp || 0);
        },
      });
      prepare(rec, e, dt, time, actual);
      pose(rec, proxy, game, time, dt, actual);
      refine(rec, proxy, dt, time, actual, game);
    },
  };
  group.userData.rig = rig;
  return { group, parts: group.userData.parts, rig };
}
