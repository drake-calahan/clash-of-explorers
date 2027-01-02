import * as T from '../vendor/three.module.js';
import {createCodexUnit} from '../src/render/codex/adapter.js';
import {setup} from './front.mjs';
import assert from 'node:assert/strict';
const game=setup();
let count=0,error=0,poses=0;
for(const f of Object.values(game.factions))for(const def of f.units){
 const spawn=id=>{
   const e={id,factionId:f.id,x:2,z:3,facing:0,defId:def.id,owner:1};
   const {group,rig,parts}=createCodexUnit(game,e,def,new T.Color(f.color));
   return {e,group,rig,parts};
 };
 const {e,group,rig,parts}=spawn(302);
 const other=spawn(302);
 assert.notEqual(other.parts.body,parts.body);
 const originalHead=other.parts.head?.scale.clone();
 const rec={group,def};
 const iterations=def.id==='huskarl'?540:150;
 for(let j=0;j<iterations;j++){
   const target=[...game.entities.values()][0];
   target.x=2;target.z=4;
   if(j>4 && j<18)group.position.z+=.08;
   if(j>=18){e.targetId=target.id;e.attackCd=(39-j%39)/32}
   e.hp=def.hp-(j>=80?1:0);
   const before=JSON.stringify(e);
   rig.animate(rec,e,1/32,j/32);
   assert.equal(JSON.stringify(e),before);
   poses++;
   group.updateMatrixWorld(true);
   group.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),def.id));
   if(parts.feet && !parts.mount && !def.tags.includes('flying')){
     for(const a of parts.feet){
       const h=a.foot.getWorldPosition(new T.Vector3()).y-.099*parts.torso.scale.y;
       assert(h>=-1e-5 && (j<40 || h<.002),def.id+' ankle height '+h);
     }
   }
   if(def.id==='huskarl'||rec._outremerPose.f.pole)for(const a of parts.arms){
     const pos=parts.weapon.worldToLocal(a.hand.getWorldPosition(new T.Vector3()));
     error=Math.max(error,Math.hypot(pos.x,pos.z));
   }
 }
 if(originalHead)assert(other.parts.head.scale.equals(originalHead),def.id+' shared head');
 if(def.id==='huskarl')assert(rec._outremerPose.count>=3);
 count++;
}
console.log(count,'rigs checked,',poses,'poses, max hand-axis distance',error);
assert(count===53 && error<.002);
assert.equal(Object.values(game.factions).reduce((n,f)=>n+f.buildings.length,0),54);

// Sample each contact with staggered render clocks, including a disappearing target.
const faction=game.factions.vikings,def=faction.units.find(u=>u.id==='huskarl');
for(const hz of [20,30,60,120])for(const speed of [.5,1,1.5,2,3]){
 const e={id:402,owner:1,factionId:faction.id,defId:def.id,x:0,z:0,facing:0,hp:def.hp,state:'attacking',targetId:-1};
 const {group,rig,parts:p}=createCodexUnit(game,e,def,new T.Color(faction.color));
 const rec={group,def};
 game.entities.set(-1,{x:0,z:1.55});
 const dt=speed/hz;
 let contacts=0;
 for(let frame=0;frame*dt<4.2;frame++){
   const time=frame*dt,cycle=Math.floor((time+1e-8)/1.2);
   e.attackCd=cycle?1.2*(cycle+1)-time:0;
   if(cycle===3)game.entities.delete(-1);
   rig.animate(rec,e,dt,time);
   group.updateMatrixWorld(true);
   if(!rec._outremerPose.hit)continue;
   const positions=p.arms.map(a=>p.weapon.worldToLocal(a.hand.getWorldPosition(new T.Vector3())));
   for(const v of positions){
     assert(Math.hypot(v.x,v.z)<.002 && v.y>-.454 && v.y<1.014);
   }
   assert(positions[0].y-positions[1].y>.26);
   const tip=p.weapon.localToWorld(new T.Vector3(0,.975,0));
   const edge=p.weapon.localToWorld(new T.Vector3(0,.975,.28)).sub(tip);
   assert(tip.z>1 && [edge.x<-.09,edge.y<-.17,edge.x>.09][contacts],JSON.stringify({hz,speed,contacts,edge,tip}));
   contacts++;
 }
 assert.equal(contacts,3);
}
console.log('Huskarl: 60 contacts, grip spacing, blade orientation and target loss OK');
