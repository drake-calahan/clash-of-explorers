import * as T from '../../vendor/three.module.js'
import { soldier } from '../render/codex/atelier.js'
import { pose } from '../render/codex/motion.js'
import * as layer from '../render/codex/stance.js'

// Isolated scene. No menu choices or saved match data are changed.
export function openStudio(roster){
 const existing=document.getElementById('om02')
 if(existing){existing.showModal(); existing.resume(); return}
 const dialog=document.createElement('dialog')
 dialog.id='om02'
 dialog.setAttribute('aria-label','Atelier des unités')
 dialog.innerHTML=`
<header><div><small>OUTREMER &nbsp; / &nbsp; ASTRA 01</small><h2>Atelier des unités</h2></div><button id="om-close">Retour au menu</button></header>
<div class="viz-controls om-row">
<label class="form-label om-field">Unité<select class="form-select" id="om-unit"></select></label>
<label class="form-label om-field">Séquence<select class="form-select" id="om-mode"><option value="fight">Combat</option><option value="guard">Garde</option><option value="march">Marche</option><option value="idle">Repos</option></select></label>
<label class="form-label om-field">Animation<select class="form-select" id="om-edition"><option value="astra">Astra 01</option><option value="next">Bêta 02</option><option value="old">Bêta 01</option></select></label>
</div>
<div class="om-frame"><div id="om-role"></div><div class="om-tip">Glisser pour tourner</div>
<canvas class="om-stage" id="om-stage" aria-label="Modèle 3D de l’unité. Faire glisser pour tourner la vue." role="img"></canvas>

<div class="om-caption" id="om-caption" aria-live="polite">Chargement de l’atelier 3D…</div>
</div>
<div class="viz-row om-row">
<button type="button" class="btn" id="om-play">Pause</button>
<button type="button" class="btn" id="om-slow" aria-pressed="false">Ralenti × ¼</button>
<button type="button" class="btn" id="om-angle">Vue suivante</button>
<button type="button" class="btn" id="om-step">Image suivante</button>
<button type="button" id="om-impact">À l’impact</button>
<label class="magnify">Zoom <input id="om-zoom" type="range" min="70" max="185" step="5" value="100"></label>
</div>
`
 document.body.append(dialog)
 dialog.showModal()
 const factions=Object.values(roster)
const root=dialog,el=id=>root.querySelector('#om-'+id)
const unit=el('unit'),mode=el('mode'),edition=el('edition'),caption=el('caption'),canvas=el('stage')
for(const f of factions){
 const group=document.createElement('optgroup');group.label=f.shortName||f.name
 for(const def of f.units)group.append(new Option(def.name,def.id))
 unit.append(group)
}
unit.value='huskarl'
const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.05,60)
const render=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
render.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
render.shadowMap.enabled=true;render.shadowMap.type=T.PCFSoftShadowMap
render.toneMapping=T.ACESFilmicToneMapping;render.toneMappingExposure=1.09
const sky=new T.HemisphereLight(0xfff6e8,0x8995aa,1.58);scene.add(sky)
const sun=new T.DirectionalLight(0xffe6c6,2.54)
sun.position.set(3.1,5,4.4);sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-3,right:3,bottom:-3,top:4,near:.1,far:16})
sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.011;sun.shadow.bias=-.00022
const rim=new T.DirectionalLight(0xc0e5ff,3.55)
rim.position.set(-4,3,-4);scene.add(sun,rim)
const stand=new T.Group();scene.add(stand)
function disk(top,bottom,h,y,col,metalness){
 const mesh=new T.Mesh(new T.CylinderGeometry(top,bottom,h,112),new T.MeshStandardMaterial({color:col,roughness:.65,metalness}))
 mesh.position.y=y;mesh.receiveShadow=true;stand.add(mesh);return mesh
}
disk(1.09,1.055,.085,-.055,0x343b40,.29)
disk(1.093,1.093,.012,-.023,0xb19862,.65)
disk(1.065,1.087,.026,-.012,0x586365,.19)
function ring(r,thickness,color){
 const mesh=new T.Mesh(new T.RingGeometry(r,r+thickness,144),new T.MeshBasicMaterial({color,side:T.DoubleSide}))
 mesh.rotation.x=-Math.PI/2;mesh.position.y=.002;stand.add(mesh)
}
ring(.973,.004,0xbb976a);ring(1.016,.002,0xb3985d)
const shadow=new T.Mesh(new T.PlaneGeometry(16,16),new T.ShadowMaterial({opacity:.14}))
shadow.receiveShadow=true;shadow.rotation.x=-Math.PI/2;shadow.position.y=-.102;scene.add(shadow)
let yaw=.29,angle=.115,dist=5,height=1,aimZ=.07,bearing=0,stopped=matchMedia('(prefers-reduced-motion: reduce)').matches,slow=false,model
function resize(){
 if(!dialog.open)return
 const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight)
 render.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();view()
}
function view(){
 if(!model||!dialog.open)return
 const d=dist*100/Number(el('zoom').value)*Math.max(1,(model.wide?1.26:1.04)/camera.aspect)*(1+.18*Math.max(0,angle-.18)+(model.pole?.35:.14)*Math.max(0,Math.abs(Math.sin(yaw))-.6))
 camera.position.set(d*Math.sin(yaw)*Math.cos(angle),height+d*Math.sin(angle),aimZ+d*Math.cos(yaw)*Math.cos(angle))
 camera.lookAt(0,height,aimZ)
 render.render(scene,camera)
}
function tick(dt){
 const {r,e,g,game,def}=model
 game.time+=dt
 const combat=mode.value==='fight', active=combat||mode.value==='guard'
 const distance=mode.value==='march'?dt*Math.min(3.8,def.speed||2.4):0
 e.state=active?(combat?'attacking':'idle'):distance?'moving':'idle'
 e.targetId=combat?1:undefined
 e.order=active?{type:'hold'}:null
 if(combat){
   model.wait-=dt
   if(model.wait<=0){model.wait+=model.period;r.swingTimer=.55}
   e.attackCd=model.wait
 }else e.attackCd=0
 r.travel=distance
 r.beta02=edition.value==='next'
 if(edition.value!=='old')layer.prepare(r,e,dt,game.time,distance)
 pose(r,e,game,game.time,dt,distance)
 if(edition.value!=='old')layer.refine(r,e,dt,game.time,distance,game)
}
function choose(event){
 const keep=event?.target===edition&&model
 const at=keep?model.game.time:22/60
 const skip=keep?Math.floor(Math.max(0,at-5)/model.period/6)*model.period*6:0
 if(model){
   scene.remove(model.g)
   model.g.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();o.skeleton?.dispose()}})
 }
 const f=factions.find(f=>f.units.some(u=>u.id===unit.value))
 const def=f.units.find(u=>u.id===unit.value)
 const e={id:4,defId:def.id,factionId:f.id,owner:1,x:0,z:0,facing:0,hp:def.hp,state:'idle',attackCd:0,downUntil:0}
 const game={time:0,entities:new Map([[1,{x:0,z:1.16}]])}
 const g=soldier(game,e,def,new T.Color(f.color)),p=g.userData.parts
 const r={group:g,def,swingTimer:0},wide=!!(p.mount||p.wheels.length||p.dogs||p.wingL||p.style==='spear')
 const banner=p.flags.length>0,period=Math.max(p.wheels.length?2:1.23,1/(def.attackRate||.7))
 model={g,e,r,game,def,wide,period,wait:1.02,pole:def.id==='pikeman'}
 scene.add(g)
 const big=p.beast==='elephant',engine=p.wheels.length>0,treb=def.id==='trebuchet',pole=def.id==='pikeman'
 const raised=['idle','march'].includes(mode.value)
 const full=big?5.1:treb||def.id==='mangonel'?5.77:engine?3.67:p.mount?(banner?4.25:raised?4.81:3.55):p.dogs?1.59:pole?(raised?5.15:3.52):banner?3.54:p.style==='spear'?(raised?3.77:2.69):p.style==='staff'?3.19:p.wingL?2.96:def.id==='longbowman'?2.88:def.id==='huskarl'?2.65:2.53
 height=full*(pole&&!raised?.328:engine?.461:p.dogs?.328:p.style==='spear'&&!raised&&!banner?.383:.442)
 aimZ=pole&&!raised?1.42:p.style==='spear'&&!raised?.66:p.dogs?0:.13
 dist=full*(p.dogs?2.47:engine?2.27:2.18)
 const size=big?1.88:engine?1.62:p.mount?1.35:p.dogs?.79:1
 stand.scale.set(size,1,size)
 game.time=skip
 // Keep the sub-frame remainder when changing versions exactly at contact.
 const frames=Math.floor((at-skip)*60)
 for(let i=0;i<frames;i++)tick(1/60)
 if(at-game.time>1e-8)tick(at-game.time)
 if(model.wait<1e-8)tick(.00001)
 el('role').textContent=def.role||''
 el('impact').disabled=mode.value!=='fight'
 caption.textContent=f.shortName+'  /  '+def.name
 canvas.setAttribute('aria-label',def.name+' · '+mode.selectedOptions[0].textContent+'. Faire glisser pour tourner la vue.')
 view()
}
unit.onchange=edition.onchange=mode.onchange=choose
const toggle=()=>{el('play').textContent=stopped?'Lecture':'Pause'}
toggle()
el('play').onclick=()=>{stopped=!stopped;toggle()}
el('step').onclick=()=>{stopped=true;toggle();tick(1/30);view()}
el('slow').onclick=()=>{slow=!slow;el('slow').setAttribute('aria-pressed',String(slow));el('slow').textContent=slow?'Revenir à × 1':'Ralenti × ¼'}
el('angle').onclick=()=>{bearing=(bearing+1)%5;[yaw,angle]=[[.63,.115],[1.57,.05],[0,.06],[-.72,.69],[3.14,.18]][bearing];view()}
let drag
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
canvas.onpointermove=e=>{if(drag){yaw-=(e.clientX-drag[0])*.012;angle=Math.max(.018,Math.min(1.23,angle+(e.clientY-drag[1])*.007));drag=[e.clientX,e.clientY];view()}}
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=()=>{drag=null}
el('zoom').oninput=view
el('close').onclick=()=>dialog.close()
el('impact').onclick=()=>{
 stopped=true;toggle()
 const remaining=model.wait
 for(let t=0;t<remaining;t+=1/60)tick(Math.min(1/60,remaining-t))
 if(model.wait<.00001)tick(.00001)
 view()
}
resize();choose()
new ResizeObserver(resize).observe(canvas)
let prev=0
function frame(t){
 const elapsed=Math.max(0,Math.min((t-prev)*.001,.065));prev=t
 if(!stopped&&!document.hidden&&elapsed){
   let dt=elapsed*(slow?.25:1)
   while(dt>1/60){tick(1/60);dt-=1/60}
   if(dt>.000001)tick(dt)
   view()
 }
 if(root.open)raf=requestAnimationFrame(frame)
}
let raf
dialog.onclose=()=>cancelAnimationFrame(raf)
dialog.resume=()=>{prev=performance.now();resize();raf=requestAnimationFrame(frame)}
dialog.resume()
}
