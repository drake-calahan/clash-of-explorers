import {execute} from '../core/commands.js';
import {companyRoster} from '../core/front.js';
import {queuedPopulation} from '../core/sim/economy.js';
import {getConvergenceStatus, STELE_AWAKEN_TIME, STELE_POP_MIN, STELE_GAUGE_MAX} from '../core/sim/convergence.js';
export const crossings=['Nord','Gué','Sud'];
import {altAt} from '../core/mapgen.js';

import {FORMATIONS} from '../core/sim/formations.js';
export function commandPost(state){
 const {game,camera,input,hud}=state, c=game.convergence, player=game.players[1],f=game.factions[player.factionId];
 const el=id=>document.getElementById(id);
 const panel=el('front-panel'), call=el('call'), follow=el('follow');
 let lane=1,track=null,previous=null;
 panel.hidden=!c.steles.length;
 call.hidden=!game.match.front;
 panel.innerHTML='<b></b>'+c.steles.map((s,i)=>'<button><span>'+crossings[i]+'</span><em></em><i></i></button>').join('')+'<b></b><small></small>';
 const roles=['Garde','Soutien','Percée'];
 const companies=el('companies');
 companies.hidden=!game.match.front;
 companies.innerHTML='<strong>Détachements</strong>'+roles.map(name=>'<button>'+name+'<b></b><i></i></button>').join('')+'<small>Choisissez un groupe, puis clic droit sur Nord, Gué ou Sud.</small>';
 const squads=[...companies.querySelectorAll('button')];
 const members=i=>[...game.entities.values()].filter(e=>e.type==='unit'&&e.owner===1&&!e.dead&&e.company===i);
 squads.forEach((b,i)=>{
   b.title='Sélectionner les survivants et leurs renforts. Double clic pour les localiser.';
   b.onclick=()=>{
     stop();
     input.selection=new Set(members(i).map(u=>u.id));
     input._selectionChanged();
   };
   b.ondblclick=()=>{
     const units=members(i);
     if(!units.length)return;
     // Choose a member near the centre, never a point between split forces.
     const centre=axis=>units.reduce((s,u)=>s+u[axis],0)/units.length;
     const x=centre('x'),z=centre('z'),d=u=>Math.hypot(u.x-x,u.z-z);
     const u=units.sort((a,b)=>d(a)-d(b))[0];
     camera.centerOn(u.x,u.z);
   };
 });
 const ranks=el('ranks');
 ranks.innerHTML=Object.values(FORMATIONS).map(f=>'<button title="'+f.rule+'" data-rank="'+f.id+'">'+f.label+'</button>').join('')+'<button data-rank="">Libre</button>';
 ranks.onclick=e=>{
   if(!e.target.matches('button'))return;
   const mode=e.target.dataset.rank;
   input.formation=mode;
   const unitIds=[...input.selection].filter(id=>game.entities.get(id)?.type==='unit');
   for(const groupId of new Set(unitIds.map(id=>game.entities.get(id)?.formationGroup).filter(Boolean)))
     execute(game,{type:'formationBreak',groupId},1);
   if(mode)execute(game,{type:'formation',unitIds,formationId:mode,facing:game.entities.get(unitIds[0])?.facing||0},1);
   for(const b of ranks.children)b.classList.toggle('active',b.dataset.rank===mode);
 };
 const buttons=[...panel.querySelectorAll('button')];
 function stop(){
   track=null;
   state.entities.focus=null;
   if(previous){Object.assign(camera,previous);previous=null;camera.desiredTarget.y=0;}
   follow.textContent='C · Combat';
   document.body.classList.remove('in-action');
 }
 stop();
 for(const [i,b] of buttons.entries()){
   const s=c.steles[i];
   b.title='Clic pour viser cette stèle et y envoyer les prochains renforts. Clic droit pour y mener la sélection au combat.';
   b.onclick=()=>{stop();lane=i;camera.centerOn(s.x,s.z)};
   b.oncontextmenu=e=>{
     e.preventDefault();lane=i;
     const r=input.march([...input.selection].filter(id=>game.entities.get(id)?.owner===1&&game.entities.get(id)?.type==='unit'),'attackMove',s.x,s.z,false);
     hud.message(r.ok?'Marche offensive · '+crossings[i]:'Sélectionnez des troupes.',r.ok?'good':'warn',2);
   }
 }
 call.innerHTML='<strong></strong>'+roles.map((name,i)=>'<button>'+name+'</button>').join('')+'<small></small>';
 for(const [i,b] of [...call.querySelectorAll('button')].entries()){
   b.dataset.company=i;
   b.onclick=()=>{
     const r=execute(game,{type:'reserve',company:i,lane},1);
     if(r.ok){input.selection=new Set(r.unitIds);input._selectionChanged()}
     hud.message(r.ok?'Renforts en marche depuis la base.':r.error,r.ok?'good':'warn',3);
   };
 }
 follow.onclick=()=>{
   if(track){stop();return}
   const rank=e=>(input.selection.has(e.id)?100:0)+(e.defId==='huskarl'?10:0)+(e.targetId?6:0)-Math.hypot(e.x-camera.target.x,e.z-camera.target.z)*.25;
   track=[...game.entities.values()].filter(e=>e.type==='unit'&&e.owner===1&&!e.dead).sort((a,b)=>rank(b)-rank(a))[0];
   if(!track)return;
   previous={desiredPitch:camera.desiredPitch,desiredDistance:camera.desiredDistance,desiredYaw:camera.desiredYaw,edgePan:camera.edgePan};
   camera.desiredPitch=.24;camera.desiredDistance=6.4;camera.desiredYaw=track.facing+2.10;camera.edgePan=false;
   follow.textContent='C · Vue tactique';
   document.body.classList.add('in-action');
 };
 let lastRefresh=-1,lastLane=-1,lastSelection='';
 return {destroy(){
   follow.onclick=null;
   ranks.onclick=null;
   for(const node of [panel,call,companies,ranks])node.replaceChildren();
 },tacticalCamera(){
   if(!previous)return null;
   return {x:camera.target.x,z:camera.target.z,yaw:previous.desiredYaw,
     pitch:previous.desiredPitch,distance:previous.desiredDistance};
 },update(){
   if(track && (track.dead||game.over||!game.entities.has(track.id))) stop();
   if(track){
     state.entities.focus=track.id;
     camera.desiredTarget.set(track.x,altAt(game.map,track.x,track.z)+1.08,track.z);
   }
   const selected=[...input.selection].join(',');
   if(lastRefresh===game.time && lastLane===lane && lastSelection===selected)return;
   lastRefresh=game.time;lastLane=lane;lastSelection=selected;
   ranks.hidden=[...input.selection].filter(id=>{const e=game.entities.get(id);return e?.owner===1&&e.type==='unit'&&!e.dead}).length<2;
   if(!buttons.length)return;
   if(game.over){panel.hidden=true;return;}
   if(!companies.hidden) squads.forEach((button,i)=>{
     const units=members(i);
     button.disabled=!units.length;
     button.classList.toggle('picked',!!units.length && units.every(u=>input.selection.has(u.id)));
     button.querySelector('b').textContent=units.length;
     const ratio=units.reduce((n,u)=>n+u.hp,0)/(units.reduce((n,u)=>n+u.maxHp,0)||1);
     button.querySelector('i').style.width=100*ratio+'%';
   });
   buttons.forEach((b,i)=>{
     const s=c.steles[i];
     b.className=(lane===i?'focus ':'')+(s.contested||s.neutralizing?'contest':s.owner===1?'mine':s.owner===2?'theirs':'');
     const side=s.gauge>0?'Vous':'Ennemi';
     const label=!c.awakened?'En veille':s.contested?'Disputée':s.neutralizing?(s.owner===1?'En perte':'Reconquête'):
       s.owner===1?'Vous':s.owner===2?'Ennemi':s.gauge?side+' '+Math.round(Math.abs(s.gauge)/STELE_GAUGE_MAX*100)+' %':'Libre';
     const tag=b.querySelector('em');
     if(tag.textContent!==label)tag.textContent=label;
     b.setAttribute('aria-pressed',String(i===lane));
     b.lastChild.style.width=Math.abs(s.gauge)/STELE_GAUGE_MAX*100+'%';
     b.lastChild.style.background=s.gauge>0?'#84e4e6':'#ff9672';
   });
   const status=getConvergenceStatus(game);
   const elapsed=id=>Math.floor(c.seconds[id]+1e-6);
   const leader=[1,2].find(id=>status.players[id].activePoints>=2);
   panel.firstChild.textContent='Vous  '+elapsed(1)+' s';
   panel.children[4].textContent='Ennemi  '+elapsed(2)+' s';
   const blocked=c.steles.findIndex(s=>s.contested||s.neutralizing);
   if(!companies.hidden){
     const count=status.players[2].activePoints;
     const advice=leader===2 ? (count===3?'Contestez deux stèles pour arrêter le compteur ennemi.':'Contestez une stèle ennemie pour arrêter son compteur.') :
       leader===1?'Gardez deux stèles actives. Une stèle disputée ne compte plus.' :
       c.awakened&&blocked>=0 ? 'Renforcez le secteur en lutte ou prenez une autre stèle.' :
       'Choisissez un groupe, puis clic droit sur Nord, Gué ou Sud.';
     if(companies.lastChild.textContent!==advice)companies.lastChild.textContent=advice;
   }
   const capture=STELE_POP_MIN+' pop. de combat · '+STELE_GAUGE_MAX+' s sans opposition';
   panel.lastChild.textContent=!c.awakened ?
     'Éveil dans '+Math.max(0,Math.ceil((game.match.front?15:STELE_AWAKEN_TIME)-game.time-1e-6))+' s  ·  Tenir 2 stèles pendant '+status.goal+' s cumulées' :
     leader ? (leader===1?'Vous':'Ennemi')+' · '+status.players[leader].activePoints+' stèles actives · '+(leader===1?'victoire':'défaite')+' dans '+(status.goal-elapsed(leader))+' s si maintenues' :
     blocked>=0 ? 'Convergence arrêtée · '+crossings[blocked]+' en lutte · 2 stèles actives requises' :
     status.players[1].activePoints===1?'Une stèle active · Prenez-en une deuxième pour lancer le décompte':'Capture · '+capture;
   panel.lastChild.style.color=leader===1?'#8aeeee':leader===2?'#ffae8f':'';
   if(!call.hidden){
     const wait=Math.max(0,Math.ceil(player.reserveAt-game.time-1e-6));
     const free=player.popCap-player.popUsed-queuedPopulation(game,player);
     call.firstChild.textContent='Renforts · '+crossings[lane];
     call.lastChild.textContent=wait?'Dans '+wait+' s':free<6?'Logements requis · '+Math.max(0,free)+'/6':'Prêts · 6 places';
     for(const b of call.querySelectorAll('button')){
       b.disabled=!!wait||free<6;
       const names=companyRoster(game,player,Number(b.dataset.company)).map(id=>f.units.find(u=>u.id===id).name);
       b.title=names.join(' · ')+' — 6 places. Départ depuis votre Ancrage.';
     }
   }
 }};
}
