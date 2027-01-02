import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createGame,tick} from '../src/core/game.js';
import {execute} from '../src/core/commands.js';
import {updateAI} from '../src/core/sim/ai.js';
import {COMPANIES} from '../src/core/front.js';
const json=f=>JSON.parse(readFileSync('data/'+f+'.json','utf8'));
const ids=Object.keys(COMPANIES), factions=Object.fromEntries(ids.map(id=>[id,json('factions/'+id)]));
const mapData=json('maps/trois_lunes');
export function setup(playerFactionId='vikings',enemyFactionId='empire',front=true) {
  return createGame({seed:process.argv[3]||'beta-26',playerFactionId,enemyFactionId,factions,mapOpts:{mapData},front});
}
for(const id of ids) for(const unitIds of COMPANIES[id]) {
  assert.equal(unitIds.reduce((sum,key)=>sum+factions[id].units.find(u=>u.id===key).pop,0),6);
}
const g=setup();
assert.equal(execute(g,{type:'reserve',company:0,lane:1},1).ok,false);
for(let i=0;i<251;i++)tick(g);
assert(g.convergence.awakened);
assert.equal(execute(g,{type:'reserve',company:1,lane:3},1).ok,false);
assert.equal(execute(g,{type:'reserve',company:3,lane:0},1).ok,false);
assert.equal(execute(g,{type:'reserve',company:2,lane:0},1).ok,true);
assert.equal(execute(g,{type:'reserve',company:0,lane:1},1).ok,false);
for(const id of ids){
 const match=setup(id,'vikings');
 const p=match.players[1];
 const initial=p.popUsed;
 p.reserveAt=0;
 const first=execute(match,{type:'reserve',company:1,lane:2},1);
 assert(first.ok);
 assert.equal(p.popUsed,initial+6);
 assert(first.unitIds.every(uid=>match.entities.get(uid).order?.z===match.convergence.steles[2].z));
 p.reserveAt=0;
 assert(execute(match,{type:'reserve',company:1,lane:0},1).ok);
 assert.equal(p.popUsed,initial+12);
 p.reserveAt=0;
 assert(!execute(match,{type:'reserve',company:1,lane:0},1).ok);
}
assert(!execute(setup('empire','desert',false),{type:'reserve',company:1,lane:1},1).ok);
const drill=setup('vikings','desert',false);
const base=[...drill.entities.values()].find(e=>e.owner===1 && e.type==='building');
const post=drill.convergence.steles[1];
assert(execute(drill,{type:'setRally',buildingId:base.id,x:post.x,z:post.z},1).ok);
drill.settings.autoAssignWorkers=false;
assert(execute(drill,{type:'train',buildingId:base.id,defId:'thrall'},1).ok);
base.queue[0].timeLeft=0;
tick(drill);
const recruit=drill.entities.get(drill.events.find(e=>e.type==='unit_trained' && e.owner===1).unitId);
assert(Math.hypot(recruit.x-base.x,recruit.z-base.z)<15 && recruit.order.x===post.x);
console.log('Opening, rosters, reserves, cooldown and rally OK');
if(process.argv.includes('--matrix')) for(const a of ids)for(const b of ids){
 const g=setup(a,b);
 g.players[1].isAI=true;
 let kills=0;
 for(let i=0;!g.over&&i<21005;i++){
   tick(g);
   if(i%20===0)updateAI(g,1);
   for(const e of g.events){if(e.type==='ai_error')throw Error(e.message);if(e.type==='death')kills++}
   g.events.length=0;
 }
 assert(g.over);
 console.log(a,b,Math.round(g.time),g.over.reason,g.over.winner,kills,...Object.values(g.convergence.seconds).map(Math.round),...[1,2].map(n=>[...g.entities.values()].filter(e=>e.owner===n&&e.type==='building'&&!e.dead).length));
}


import {saveMatch,readMatch,restoreMatch} from '../src/core/checkpoint.js';
const options={seed:g.seed,factions,playerFactionId:'vikings',enemyFactionId:'empire',front:true,mapOpts:{mapData}};
const active=createGame(options);
function run(sim,n){for(let i=0;i<n;i++){tick(sim);sim.events.length=0}return saveMatch(sim)}
const raw=run(active,173),reference=run(active,700);
const resumed=restoreMatch(readMatch(raw),options);
assert(run(resumed,700)===reference,'Restored simulation diverged');
console.log('Checkpoint equivalent after 700 ticks');
