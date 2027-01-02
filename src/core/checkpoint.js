import {createGame} from './game.js';
import {resetIds,peekId} from './entity.js';
import {Rng} from './rng.js';

const version=1;
function encode(_,v) {
  if(v instanceof Map) return {kindMap:[...v]};
  if(v instanceof Set) return {kindSet:[...v]};
  if(v instanceof Uint8Array) return {kindBytes:Array.from(v)};
  if(typeof v==='number'&&!Number.isFinite(v)) return {kindNumber:String(v)};
  return v;
}
function decode(_,v){
  if(v?.kindMap)return new Map(v.kindMap);
  if(v?.kindSet)return new Set(v.kindSet);
  if(v?.kindBytes)return Uint8Array.from(v.kindBytes);
  if(v?.kindNumber)return Number(v.kindNumber);
  return v;
}
export function saveMatch(game,config,stats,camera) {
  const {map,factions,spatial,mapOpts,events,rng,...data}=game;
  return JSON.stringify({version,config,stats,camera,data,sequence:peekId(),rng:{seed:rng.seed,calls:rng.calls}},encode);
}
export function readMatch(raw) {
  const snapshot=JSON.parse(raw,decode);
  if(snapshot?.version!==version||!(snapshot.data?.entities instanceof Map)) throw Error('Sauvegarde incompatible');
  return snapshot;
}
export function restoreMatch(snapshot,options) {
  const g=createGame(options);
  const {data,sequence,rng}=snapshot;
  if(g.occupied.length!==data.occupied.length||g.seed!==data.seed)throw Error('Carte incompatible');
  Object.assign(g,data);
  // Mulberry32 advances by a constant per draw, so no loop over previous calls is needed.
  g.rng=new Rng((rng.seed+Math.imul(rng.calls,0x6D2B79F5))>>>0);
  g.rng.seed=rng.seed;g.rng.calls=rng.calls;
  resetIds(sequence);
  g.events=[];
  g.spatial.clear();
  for(const e of g.entities.values())if(!e.dead&&e.type!=='projectile')g.spatial.insert(e);
  return g;
}
