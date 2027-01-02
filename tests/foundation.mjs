import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createGame,tick} from '../src/core/game.js';
import {findAnchor} from '../src/core/entity.js';
import {execute} from '../src/core/commands.js';

const json=f=>JSON.parse(readFileSync('data/'+f+'.json','utf8'));
const factions=Object.fromEntries(['vikings','empire','desert','kingdom'].map(f=>[f,json('factions/'+f)]));
const mapData=json('maps/trois_lunes');
for (const mapOpts of [{mapData},{mapData,east:true},{w:96,h:96}]){
  const g=createGame({factions,seed:'beta-26',playerFactionId:'vikings',enemyFactionId:'empire',mapOpts});
  const base=findAnchor(g,1),p=g.players[1],cap=p.popCap;
  assert(!g.match.front);
  assert.equal(g.convergence.steles.length,mapOpts.mapData?3:0);
  const workers=[...g.entities.values()].filter(e=>e.owner===1&&e.defId==='thrall');
  const events=[];
  function until(test,seconds){
    for(let i=0;i<seconds*10&&!test();i++){
      tick(g);
      events.push(...g.events.filter(e=>e.owner===1));
      g.events.length=0;
    }
    assert(test(),'Timeout at '+g.time+' for '+test);
  }
  function place(defId){
    for(let radius=10;radius<=16;radius+=2)for(let i=0;i<8;i++){
      const x=base.x+radius*Math.cos(i*Math.PI/4),z=base.z+radius*Math.sin(i*Math.PI/4);
      const r=execute(g,{type:'build',unitIds:[workers[0].id],defId,x,z},1);
      if(r.ok)return r.buildingId;
    }
    assert.fail('No spot for '+defId+' on '+JSON.stringify(g.map.spawns[0]));
  }
  assert(execute(g,{type:'train',buildingId:base.id,defId:'thrall'},1).ok);
  for(const [i,w] of workers.slice(1).entries()){
    const dist=n=>Math.hypot(n.x-w.x,n.z-w.z);
    const node=g.resources.filter(n=>n.resType===(i===0?'food':'wood')).sort((a,b)=>dist(a)-dist(b))[0];
    assert(execute(g,{type:'gather',unitIds:[w.id],nodeId:node.id},1).ok);
  }
  const hall=place('warrior_hall');
  until(()=>g.entities.get(hall)?.built===1,90);
  assert(execute(g,{type:'train',buildingId:hall,defId:'bondir'},1).ok);
  const deposits=res=>events.filter(e=>e.type==='deposit'&&e.res===res).reduce((a,e)=>a+e.amount,0);
  until(()=>deposits('wood')>=60 && deposits('food')>0,100);
  const home=place('longhouse');
  until(()=>g.entities.get(home)?.built===1&&p.popCap>cap,80);
  for(const id of ['thrall','bondir'])assert(events.some(e=>e.type==='unit_trained'&&e.defId===id));
  assert(!g.convergence.awakened);
  console.log(mapOpts.mapData?(mapOpts.east?'east':'west'):'generated','food',deposits('food'),'wood',deposits('wood'),'cap',p.popCap,'at',g.time.toFixed(1));
}
