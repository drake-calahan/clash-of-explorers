import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createGame,tick} from '../src/core/game.js';
import {execute} from '../src/core/commands.js';
import {readMatch,saveMatch,restoreMatch} from '../src/core/checkpoint.js';

const json=f=>JSON.parse(readFileSync('data/'+f+'.json','utf8'));
const factions=Object.fromEntries(['vikings','empire','desert','kingdom'].map(f=>[f,json('factions/'+f)]));
const mapData=json('maps/trois_lunes'), source=JSON.stringify(mapData.spawns);
for(const east of [false,true]){
  const options={seed:'beta-26',playerFactionId:'vikings',enemyFactionId:'empire',factions,front:true,mapOpts:{mapData,east}};
  const g=createGame(options),c=g.convergence,flank=east?0:2,other=2-flank;
  const company=(owner,i)=>[...g.entities.values()].filter(e=>e.owner===owner&&e.type==='unit'&&!e.dead&&e.company===i);
  for(const owner of [1,2]){
    const wing=company(owner,2);
    assert(wing.length>0);
    assert(wing.every(u=>u.order.z===c.steles[owner===1?flank:other].z));
  }
  const order=(i,type,target)=>{
    const unitIds=company(1,i).map(u=>u.id);
    assert(unitIds.length>0);
    assert(execute(g,{unitIds,type,x:target.x,z:target.z},1).ok);
  };
  const trace=[],counts=[0,0,0];
  for(let n=0;n<1800;n++){
    if(n===260){
      const r=execute(g,{type:'reserve',company:0,lane:other},1);
      assert(r.ok && r.unitIds.every(id=>g.entities.get(id).order.z===c.steles[other].z));
    }
    if(n===350)order(2,'move',g.map.spawns[0]);
    if(n===470)order(2,'attackMove',c.steles[other]);
    if(n===830)assert(execute(g,{type:'reserve',company:1,lane:flank},1).ok);
    const before={...c.seconds};
    tick(g);
    for(const id of [1,2]){
      const scoring=c.steles.filter(s=>s.owner===id&&!s.contested&&!s.neutralizing).length>=2;
      assert.equal(c.seconds[id]>before[id],scoring);
    }
    for(const e of g.events)if(['stele_lost','stele_captured'].includes(e.type))
      trace.push([Math.round(g.time),e.type,e.oldOwner||e.owner,e.steleIndex]);
    c.steles.forEach((s,i)=>{if(s.contested)counts[i]++});
    g.events.length=0;
  }
  const saw=(type,owner,lane)=>trace.some(([,event,id,index])=>event===type&&id===owner&&index===lane);
  assert(saw('stele_captured',1,flank)&&saw('stele_lost',1,flank));
  assert(counts[other]>0 && saw('stele_captured',1,other));
  assert(c.seconds[2]>0 && g.players[2].reserveAt>25);
  console.log(east?'east':'west',trace,counts,c.seconds);
  const raw=saveMatch(g,{east},{},null);
  const restored=restoreMatch(readMatch(raw),options);
  assert.deepEqual(restored.map.spawns,g.map.spawns);
  assert.equal(JSON.stringify(mapData.spawns),source);
}
