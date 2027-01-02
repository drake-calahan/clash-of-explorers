import * as T from '../../../vendor/three.module.js'
const {sin,cos,abs,PI}=Math,tau=2*PI,V=T.Vector3,X=new V(1,0,0),Y=new V(0,1,0),Z=new V(0,0,1)
const mix=(a,b,t)=>a+(b-a)*t,clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),bell=(d,w)=>Math.exp(-((d/w)**2))
const down=new V(0,-1,0),deg=PI/180
// Time, midpoint of the hands relative to hips (cm), bearing, elevation,
// edge angle, chest yaw, forward lean, compression, gaze in world space,
// grip slide, half spacing (cm on unscaled haft), weight transfer, release.
const idle=[0,-3,21,34,-66,36,13,-13,6,2,4,1,24,-.34,0]
const ready=[0,-9,30,45,-43,32,28,-27,15,12,1,-7,23,-.14,0]
const key=(t,row)=>[t,...row.slice(1)]
const rest=t=>key(t,idle),guard=t=>key(t,ready)
const block=[0,-2,59,48,-73,19,19,-9,9,15,0,-6,32,.24,0]
const back=[0,-1,50,37,-68,12,14,-19,5,20,1,-6,30,-.46,0]
const light=[guard(0),
 [.185,-18,36,34,-81,23,56,-48,11,15,1,-5,24,-.6,0],
 [.29,-15,38,43,-70,18,65,-40,15,16,2,-8,22,-.15,0],
 [.409,-4,38,57,-31,10,71,-7,17,14,3,-14,18,.38,0],
 [.488,7,37,61,1,3,69,21,19,12,2,-19,15,.7,0],
 [.61,23,29,44,55,-6,64,43,22,15,5,-21,14,.77,0],
 [.75,24,24,41,68,-7,54,41,20,15,6,-20,15,.67,0],
 [.97,6,24,48,8,7,20,1,18,13,1,-12,20,.19,0],guard(1.19)]
const heavy=[guard(0),
 [.32,-18,37,36,-71,47,19,-39,12,17,-2,-5,25,-.53,0],
 [.642,-23,54,29,-67,81,18,-50,7,11,0,-6,24,-.72,0],
 [.884,-21,72,29,-34,117,6,-46,-3,6,0,-11,21,-.57,0],
 [1.01,-16,79,34,-17,129,4,-35,-5,5,1,-14,19,-.25,0],
 [1.133,-8,79,48,-9,102,2,-14,4,7,1,-18,16,.21,0],
 [1.225,-4,64,67,-5,55,4,3,15,11,0,-23,13,.55,0],
 [1.31,1,39,68,1,1,4,18,27,17,1,-26,11,.83,0],
 [1.402,5,23,60,6,-22,5,24,33,23,3,-27,11,.92,0],
 [1.59,7,24,57,9,-19,8,23,31,22,1,-26,12,.84,0],
 [1.89,6,24,55,4,-9,12,12,24,17,0,-19,16,.54,0],
 [2.16,-5,28,45,-22,12,17,-14,17,14,-1,-11,21,.08,0],guard(2.42)]
const parry=[guard(0),[.21,-8,43,47,-61,31,23,-21,13,14,0,-6,28,.04,0],key(.41,block),key(.56,block),key(.67,back),
 [.83,-3,54,42,-72,16,18,-14,10,18,1,-6,31,-.27,0],
 [1.14,-8,39,44,-59,30,20,-21,15,14,0,-6,25,.05,0],guard(1.51)]
const riposte=[guard(0),key(.315,block),key(.38,block),key(.486,back),
 [.712,-21,54,32,-66,56,38,-55,9,13,0,-6,22,-.58,0],
 [.842,-17,56,41,-57,58,43,-41,10,10,0,-10,20,-.26,0],
 [.95,-9,50,57,-27,33,46,-8,19,13,1,-17,16,.35,0],
 [1.021,3,39,64,0,9,45,19,24,15,0,-21,14,.69,0],
 [1.152,23,19,48,52,-19,49,44,27,20,1,-24,13,.84,0],
 [1.34,24,18,41,63,-21,47,40,25,19,5,-22,15,.76,0],
 [1.63,13,21,47,26,-12,32,18,18,16,2,-15,18,.39,0],
 [1.97,-7,24,46,-27,13,21,-13,16,14,0,-11,21,-.02,0],guard(2.27)]
const clips=[]
function clip(id,name,kind,duration,keys,caption,events=[],shout=[],pace=0){clips.push({id,name,kind,duration,keys,caption,events,shout,pace})}
clip('idle','Veille','Repos',3.6,[rest(0),[1.23,-4,20,35,-67,33,17,-15,7,3,-21,1,24,-.38,0],[2.43,-2,22,35,-62,36,10,-10,6,2,12,1,24,-.22,0],rest(3.6)],'Appui arrière et surveillance des flancs.')
clip('haft','La prise','Repos',3.9,[rest(0),[.67,-7,27,34,-58,34,8,-17,9,5,-15,5,25,-.39,0],[1.27,-12,33,41,-42,38,61,-13,10,6,-24,11,21,-.15,0],[1.93,-10,32,39,-53,43,-23,-10,8,4,-21,-8,13,.12,0],[2.51,2,32,38,-65,25,7,3,6,3,-6,-5,22,.21,0],[2.95,1,24,36,-70,18,16,-3,8,5,0,1,26,.1,0],rest(3.9)],'Inspection du fil, rotation du manche et reprise.')
clip('walk','Marche','Déplacement',3.6,[rest(0),rest(3.6)],'Trois cycles de marche avec transfert du poids.',[],[],1)
clip('run','Course','Déplacement',3.2,[rest(0),rest(3.2)],'Cinq foulées complètes avec suspension et poussée.',[],[],2)
clip('stance','Garde','Combat',2.4,[rest(0),guard(.69),[1.32,-11,28,49,-38,24,25,-32,19,15,-3,-9,22,.29,0],guard(1.71),rest(2.4)],'Pied avancé et manche orienté vers la menace.')
clip('light','Coup léger','Combat',1.19,light,'Taille horizontale et retour immédiat en garde.',[[.488,'cut']])
clip('heavy','Coup lourd','Combat',2.42,heavy,'Armé au-dessus de l’épaule, frappe verticale et dégagement.',[[1.31,'heavy']],[1.19])
clip('parry','Parade','Combat',1.51,parry,'Réception sur la hampe et amorti dans les appuis.',[[.56,'parry']])
clip('riposte','Contre-attaque','Combat',2.27,riposte,'Déviation haute suivie d’une taille diagonale.',[[.38,'parry'],[1.021,'cut']],[.98])
clip('intimidate','Intimidation','Défi',3.3,[rest(0),[.47,-5,21,36,-79,19,18,-16,19,16,0,0,27,-.28,0],[.98,2,61,33,-84,16,6,-4,-4,7,0,1,32,-.59,0],[1.32,1,59,34,-85,14,8,-2,0,7,0,1,32,-.36,0],[1.61,-4,32,49,-82,6,13,-10,25,19,2,1,33,.88,0],[2.27,-3,31,45,-76,11,17,-12,20,16,2,1,31,.63,0],rest(3.3)],'Rassemblement, puis défi lancé sur un pas franc.',[[1.6,'stomp']],[1.14,1.91])
clip('taunt','Provocation','Défi',3.8,[rest(0),[.64,-23,26,28,-51,53,24,-22,9,7,0,-4,19,-.12,0],[1.18,-33,20,21,-42,69,25,-28,11,9,2,4,19,.25,1],[1.69,-31,19,22,-45,72,31,-27,13,11,1,4,19,.41,1],[2.34,-34,20,22,-43,69,25,-28,10,8,1,4,19,.18,1],[2.99,-22,26,31,-55,51,24,-19,8,5,1,-3,21,-.02,0],rest(3.8)],'La main gauche se libère pour provoquer l’adversaire.',[],[1.48])
clip('oath','Inébranlable','Passif',3.6,[guard(0),[.63,-3,34,43,-65,28,23,-21,17,15,1,-6,28,.11,0],[.82,-2,39,32,-67,19,15,-20,4,18,0,-5,28,-.48,0],[1.31,-4,37,44,-61,23,16,-23,18,19,2,-4,28,.28,0],[2.22,-7,42,37,-56,31,24,-19,9,9,0,-4,25,.12,0],guard(3.6)],'Immunité au moral. Il absorbe le choc et conserve ses appuis.',[[.7,'resolve']])
function chain(...parts){
 let start=0,keys=[],events=[],shout=[]
 for(const c of parts){
  keys.push(...c.keys.slice(start?1:0).map(k=>key(k[0]+start,k)))
  events.push(...c.events.map(([t,e])=>[t+start,e]));shout.push(...c.shout.map(t=>t+start))
  start+=c.duration
 }
 clip('combat','Corps à corps','Enchaînement',start,keys,'Taille, parade, contre-attaque et coup de grâce.',events,shout)
}
chain(clips[5],clips[7],clips[8],clips[6])
export {clips}
function sample(keys,t){
 let i=0
 while(i<keys.length-2&&t>keys[i+1][0])i++
 const a=keys[i],b=keys[i+1],l=keys[i-1]||a,r=keys[i+2]||b
 const gap=b[0]-a[0],u=clamp((t-a[0])/gap),k=1-u
 return a.map((v,j)=>v*k*k*(1+2*u)+b[j]*u*u*(1+2*k)+gap*k*u*(k*(b[j]-l[j])/(b[0]-l[0])-u*(r[j]-v)/(r[0]-a[0])))
}
function solve(top,bottom,target,pole,L,M){
 const d=target.clone().sub(top.position),len=clamp(d.length(),.082,L+M-.00001)
 d.normalize();if(L<.4){pole.z=0;pole.applyQuaternion(new T.Quaternion().setFromUnitVectors(Z,d))}pole.addScaledVector(d,-d.dot(pole)).normalize()
 const run=(len**2+L**2-M**2)/(2*len)
 const first=d.clone().multiplyScalar(run).addScaledVector(pole,sqrtSafe(L*L-run*run))
 const second=d.multiplyScalar(len).sub(first)
 first.normalize();second.normalize()
 if(L<.4){
   const hinge=new V().crossVectors(first,second).normalize().negate()
   const aim=dir=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(hinge,dir.clone().negate(),new V().crossVectors(dir,hinge)))
   top.quaternion.copy(aim(first))
   bottom.quaternion.copy(aim(second)).premultiply(top.quaternion.clone().invert())
 }else{
   top.quaternion.setFromUnitVectors(down,first)
   bottom.quaternion.setFromUnitVectors(down,second).premultiply(top.quaternion.clone().invert())
 }
}
const sqrtSafe=n=>Math.sqrt(Math.max(0,n))
function smooth(a,b,t){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
function segment(c,t){
 if(c.id!=='combat')return [c,t]
 for(const i of [5,7,8,6]){
   const sub=clips[i]
   if(t<=sub.duration)return [sub,t]
   t-=sub.duration
 }
 return [clips[6],clips[6].duration]
}
function stride(s,phase,run){
 const q=(phase+(s>0?0:.5))%1,duty=run?.365:.607
 const k=clamp((q-duty)/(1-duty)),lift=sin(k*PI)**2
 const span=run?.70:.66,carry=run?.212:.067
 const roll=run?.66:.43
 const push=smooth(duty-.119,duty,q)
 const sweep=k*k*(3-2*k)-carry*sin(tau*k)*sin(PI*k)
 const forward=q<duty?span*(.5-q/duty):span*(sweep-.5)
 const toe=roll*push*(1-smooth(.13,.74,k))
 const heel=(run?.074:.169)*(1-smooth(0,.085,q)+smooth(.84,1,k))
 return {x:s*((run?.082:.095)+.028*lift),z:forward,y:(run?.231:.079)*lift,
   pitch:toe-heel+(run?.58:.19)*lift*cos(k*PI),yaw:s*(run?.048:.105),plant:q<duty}
}
// Footsteps are specified separately from the axe keys: the lead sole
// rests in place throughout contact, while the rear heel can roll forwards.
function footing(id,t,s){
 const forward=s>0
 let stance=1,advance=0,h=0,heel=0
 const move=(a,b,c,d,dist,height)=>{
   const up=smooth(a,b,t),back=smooth(c,d,t)
   advance=dist*(up-back);h=height*(sin(PI*up)+sin(PI*back))
 }
 if(['idle','haft','taunt'].includes(id))stance=0
 if(id==='stance'){
   const k=smooth(.15,.55,t),l=smooth(1.81,2.27,t);stance=k-l
   if(forward)h=.077*(sin(PI*k)+sin(PI*l))
 }
 if(id==='intimidate'){
   const k=smooth(1.24,1.589,t),l=smooth(2.57,3.16,t)
   stance=k-l;if(forward)h=.163*sin(PI*k)+.062*sin(PI*l)
 }
 if(forward){
   if(id==='light')move(.176,.397,.805,1.155,.109,.04)
   if(id==='heavy')move(.781,1.136,1.83,2.318,.159,.079)
   if(id==='riposte')move(.58,.894,1.47,2.032,.134,.067)
 }else{
   if(id==='heavy')heel=.39*smooth(1.07,1.33,t)*(1-smooth(1.62,2.03,t))
   if(id==='riposte')heel=.31*smooth(.84,1.076,t)*(1-smooth(1.32,1.65,t))
   if(id==='light')heel=.216*smooth(.31,.53,t)*(1-smooth(.682,.92,t))
 }
 return {x:forward?.193+.041*stance:-.208,z:forward?.014+.32*stance+advance:-.199,y:h,pitch:heel,yaw:forward?.127:-.623,plant:!h}
}
function boots(r,feet,hip,pelvic){
 const anchors=feet.map(({x,z,y,pitch,yaw})=>{
   const pivot=new V(0,-.093,pitch>0?.193:-.073),rot=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'))
   const pos=new V(x,.093+y,z).add(pivot.clone().applyAxisAngle(Y,yaw)).sub(pivot.applyQuaternion(rot))
   return {pos,rot}
 })
 const hips=r.legs.map(({s})=>new V(.104*s,0,0).applyQuaternion(pelvic))
 for(let i=0;i<2;i++){
   const p=anchors[i].pos,offset=hips[i]
   const maxHeight=p.y+sqrtSafe(.929**2-(hip.x+offset.x-p.x)**2-(hip.z+offset.z-p.z)**2)-offset.y
   hip.y=Math.min(hip.y,maxHeight)
 }
 r.contacts=[]
 r.legs.forEach(({thigh,shin,foot,s},i)=>{
   const {pos,rot}=anchors[i]
   thigh.position.copy(hips[i]).add(hip)
   solve(thigh,shin,pos,new V(s*(feet[i].yaw<-.4?.73:.375),0,1),.466,.466)
   foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(rot)
   r.contacts.push({pos,plant:feet[i].plant})
 })
}
function arms(r,gripCentre,direction,edge,slide,grip,release,t,drive){
 const axe=r.axe,side=new V().crossVectors(direction,edge).normalize()
 axe.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side,direction,edge))
 const inverse=r.chest.quaternion.clone().invert()
 const centre=gripCentre.clone().sub(r.chest.position).applyQuaternion(inverse)
 const axis=direction.clone().applyQuaternion(inverse),length=axe.scale.y*.01
 const offsets=r.arms.map(({upper,s})=>{
    const d=axis.clone().multiplyScalar(-s*length*grip)
    const pull=centre.clone().add(d).sub(upper.position.set(s*.221,.432,0))
    upper.position.y+=.043*smooth(.084,.381,pull.y)-.016*smooth(.152,.364,-pull.y)
    upper.position.z=.04*smooth(.29,.635,pull.z)+.012*drive
    return d
 })
 for(let k=0;k<8;k++)r.arms.forEach(({upper,s},i)=>{
   if(s>0&&release>.96)return
   const d=centre.clone().add(offsets[i]).sub(upper.position)
   if(d.length()>.645)centre.addScaledVector(d,.645/d.length()-1)
 })
 axe.position.copy(centre).applyQuaternion(r.chest.quaternion).add(r.chest.position).addScaledVector(direction,-slide*length)
 r.arms.forEach(({upper,lower,hand,s},i)=>{
   const target=centre.clone().add(offsets[i])
   if(s>0&&release>0){
     const pump=cos(10*(t-1.17))
     target.lerp(new V(.31,.413+.067*pump,.4+.139*pump),clamp(release))
   }
   const pole=new V(s*(.68+.21*drive),-.98,0)
   solve(upper,lower,target,pole,.318,.35)
   hand.position.copy(target).applyQuaternion(r.chest.quaternion).add(r.chest.position)
   // Orient knuckles away from the elbow. Rolling the edge must not twist both wrists with it.
   const elbow=lower.position.clone().applyQuaternion(upper.quaternion).add(upper.position)
   const fwd=target.clone().sub(elbow).applyQuaternion(r.chest.quaternion)
   // A bounded twist keeps a defined wrist frame even with a fully extended elbow.
   const twist=.91*Math.tanh(fwd.dot(side)*3.2)
   hand.quaternion.copy(axe.quaternion).multiply(new T.Quaternion().setFromAxisAngle(Y,twist))
   if(s>0&&release>0)hand.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(.1,-.28,-.87)),clamp(release))
 })
}
function sampleRig(r,clip,time){
 const [c,t]=segment(clip,time)
 const {id,pace}=c,run=pace===2,walk=pace===1
 const phase=t/(run?.64:1.2),u=t/c.duration,cycle=tau*phase
 const wave=pace?sin(cycle):0,breath=sin(time*tau/clip.duration*(clip.id==='combat'?2:1))
 const pat=pace?cos(cycle*2):0
 let [,x,y,z,az,el,bank,yaw,lean,drop,look,slide,grip,load,release]=sample(c.keys,t)
 const upcoming=sample(c.keys,t+.085),previous=sample(c.keys,t-.076)
 const impact=c.events.reduce((sum,[tm])=>sum+bell(t-tm,.063),0)
 const shout=c.shout.reduce((sum,tm)=>sum+bell(t-tm,.24),0)
 const drive=clamp((abs(yaw-previous[7])+abs(az-previous[4])+abs(el-previous[5]))/60)
 let hips=mix(-13,upcoming[7],.52),roll=-load*4+clamp((yaw-previous[7])*.153,-4,4)
 let sx=.109*load,sz=.026+load*.189
 if(id==='idle'||id==='haft'||id==='taunt')sz=-.067+load*.075
 if(id==='stance'||id==='intimidate')sz-=.087*(1-smooth(.09,.57,t)*smooth(c.duration,c.duration-.57,t))
 if(pace){
    const sc=cos(cycle+.26)
    x=(run?-6:-5)+sc*(run?4.7:3.1)
    y=(run?29:22)+(run?2.36:1.36)*cos(2*cycle+.74)
    z=(run?45:37)+1.4*wave
    az=(run?-65:-71)+wave*(run?5:3);el=(run?24:32)+sc*(run?5:4)
    bank=run?18:12;grip=run?27:24
    yaw=-11-(run?11:7)*sc;hips=(run?10:7)*sc
    lean=(run?22:8)+(run?2:1)*pat;look=1.6*wave
    drop=run?9.8-5.3*cos(cycle*2+.92):3.1+2.35*cos(cycle*2-.42)
    roll=(run?4.1:2.5)*wave
    sx=-(run?.026:.045)*sin(cycle+.11);sz=run?-.082:0
 }
 const feet=r.legs.map(({s})=>pace?stride(s,phase,run):footing(id,t,s))
 const hp=new V(sx,.981-drop*.01+.003*breath,sz)
 // Blend the root and ankle goals before IK so planted heels survive a clip change.
 if(!r.targets)r.targets={hp:hp.clone(),feet:feet.map(f=>({...f}))}
 const weight=r.weight
 hp.copy(r.targets.hp.lerp(hp,weight))
 feet.forEach((f,i)=>{
   const prev=r.targets.feet[i]
   for(const k of ['x','y','z','pitch','yaw']) f[k]=prev[k]=mix(prev[k],f[k],weight)
 })
 r.pelvis.rotation.set(deg*lean*.29,hips*deg,(pace?wave*3:-load*2)*deg,'YXZ')
 boots(r,feet,hp,r.pelvis.quaternion)
 r.chest.position.copy(hp).y+=.012
 r.pelvis.position.copy(r.chest.position)
 const rotation=new T.Quaternion().setFromEuler(new T.Euler(lean*deg-.004*breath,yaw*deg,roll*deg,'YXZ'))
 r.chest.quaternion.slerp(rotation,weight)
 const headPitch=6+.235*lean-10*shout+(id==='haft'?25*bell(t-1.534,.8):0)
 r.head.quaternion.copy(r.chest.quaternion).invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(headPitch*deg,look*deg,.011*breath+roll*.004,'YXZ')))
 const a=az*deg,e=el*deg,bankAngle=bank*deg
 const axis=new V(sin(a)*cos(e),sin(e),cos(a)*cos(e))
 const edge=new V(sin(a)*sin(e),-cos(e),cos(a)*sin(e)).multiplyScalar(cos(bankAngle)).addScaledVector(new V(cos(a),0,-sin(a)),sin(bankAngle))
 const center=hp.clone().add(new V(x*.01,y*.01+.005*breath,z*.01))
 // Blend targets before solving the double grip so that both palms stay on the shaft.
 const b=r.blend, q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new V().crossVectors(axis,edge),axis,edge))
 if(b){
   const f=r.weight
   b.center.lerp(center,f);b.q.slerp(q,f);b.slide=mix(b.slide,slide,f);b.grip=mix(b.grip,grip,f)
 }else r.blend={center,q,slide,grip}
 const h=r.blend
 arms(r,h.center,Y.clone().applyQuaternion(h.q),Z.clone().applyQuaternion(h.q),h.slide,h.grip,release,t,drive)
 return {impact,slide,shout,travel:pace?phase*(run?.70/.365:.66/.607):0}
}

function skeleton(){
 const joint=(y=0)=>({position:new V(0,y,0),quaternion:new T.Quaternion(),rotation:new T.Euler()})
 const r={chest:new T.Object3D(),head:joint(),pelvis:new T.Object3D(),axe:{...joint(),scale:new V(.96,.945,.868)},
    legs:[],arms:[],cycle:0,count:0,age:10}
 for(const s of [-1,1]){
   r.legs.push({s,thigh:joint(),shin:joint(),foot:joint()})
   r.arms.push({s,upper:joint(),lower:joint(-.318),hand:joint()})
 }
 return r
}

// All transforms are relative to the character, including the weapon.
// One source clock drives the edge, both wrists and both foot contacts.
export function animateGuard(rec,p,e,dt,time,travel,contact,hit,move,recoil) {
 const m=rec.master??=skeleton()
 m.age+=dt
 if(hit){m.age=0;m.strike=[5,6,8][(m.count++ + e.id)%3]}
 const next=[5,6,8][(m.count+e.id)%3]
 let index=0, t=time+.47*e.id
 if(m.age<.52){
   index=m.strike
   const c=clips[index],at=c.events.at(-1)[0]
   t=at+(c.duration-at)*m.age/.52
 }else if(contact && e.attackCd<.67){
   index=next
   t=clips[index].events.at(-1)[0]*clamp(1-e.attackCd/.67)
 }else if(move>.22){
   const run=rec.pace>(m.last===3?.65:.82)
   m.cycle+=travel/(run?1.82:1.034)
   index=run?3:2;t=(m.cycle%1)*(run?.64:1.2)
 }else if(recoil>.1){ index=7;t=.56+.33-rec.flinch }
 else if(contact||e.order?.type==='hold'){index=4;t=1.18+.41*sin(t*2.7)}
 else if(t%14<3.9){index=1;t%=14}
 else t%=3.6
 m.weight=m.last==null?1:1-Math.exp(-dt*(hit?63:36))
 if(index!==m.last){m.last=index;m.elapsed=0}
 m.elapsed+=dt
 const f=m.blend?1-Math.exp(-dt*(m.elapsed<.1&&!hit?21:53)):1
 sampleRig(m,clips[index],t)
 // The game mesh is bound at 94.6% scale. Preserve that scale at the ankle.
 const base=m.chest.position.clone();base.y-=.012
 p.body.position.y=rec.fall*.257
 p.torso.position.copy(base).multiplyScalar(.946)
 p.chest.position.y=.012
 p.chest.quaternion.copy(m.chest.quaternion)
 p.head.quaternion.copy(m.head.quaternion)
 p.weapon.scale.copy(m.axe.scale)
 p.weapon.quaternion.copy(m.axe.quaternion)
 p.weapon.position.copy(m.axe.position).sub(base).addScaledVector(Y.clone().applyQuaternion(m.axe.quaternion),-.266)
 for(let i=0;i<2;i++){
   const {thigh,shin,foot}=m.legs[i], {upper,lower,hand}=m.arms[i]
   const a=p.arms[i],l=p.feet[i]
   l.leg.position.copy(thigh.position).sub(base)
   // Cache last rendered rotations because the generic locomotion pass also touches the leg.
   const pose=m.legs[i].previous??=[thigh.quaternion.clone(),shin.quaternion.clone(),foot.quaternion.clone()]
   l.leg.quaternion.copy(pose[0].slerp(thigh.quaternion,f))
   l.shin.position.y=l.foot.position.y=-.466
   l.shin.quaternion.copy(pose[1].slerp(shin.quaternion,f))
   l.foot.quaternion.copy(pose[2].slerp(foot.quaternion,f))
   a.arm.position.copy(upper.position)
   a.arm.quaternion.copy(upper.quaternion)
   a.elbow.position.y=-.318
   a.elbow.quaternion.copy(lower.quaternion)
   a.hand.position.y=-.35
   a.hand.quaternion.copy(p.chest.quaternion).multiply(a.arm.quaternion).multiply(a.elbow.quaternion).invert().multiply(hand.quaternion)
 }
}
