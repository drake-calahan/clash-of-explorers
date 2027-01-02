// Outremer 02. Character-space contact layer, independent from combat mechanics.
import * as T from '../../../vendor/three.module.js'
import {groundHeight} from '../ground.js'
const V=T.Vector3,Q=T.Quaternion, PI=Math.PI, TAU=2*PI
const down=new V(0,-1,0),up=new V(0,1,0)
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const mix=(a,b,t)=>a+(b-a)*t
const ease=t=>(t=clamp(t),t*t*(3-2*t))
const ramp=(x,a,b)=>ease((x-a)/(b-a))
const bell=(x,w)=>Math.exp(-((x/w)**2))
const rot=(x,y,z)=>new Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const frac=x=>x-Math.floor(x)
const sin=Math.sin,cos=Math.cos
function profile(def,p){
 const id=def.id,style=p.style
 const heavy=def.armorClass==='heavy', north=id==='huskarl', twin=style==='twin'
 const low=/ninja|assassin|seaxman|ranger/.test(id)
 const missile=style==='bow'||style==='cross'
 const staff=style==='staff', worker=def.tags.includes('worker')
 const thrust=style==='spear', pole=(thrust||staff)&&!p.shield
 const hero=def.tags.includes('hero')
 const wide=north||twin||heavy
 return {id,north,twin,heavy,worker,low,missile,staff,thrust,pole,hero,
   lead:north||missile?1:-1, width:north?.204:wide?.186:low?.173:.153,
   depth:north?.243:thrust?.259:missile?.116:low?.231:.184,
   flex:low?.135:twin?.113:north?.095:heavy?.079:staff?.025:.055,
   height:hero?1.044:north?1.028:worker?.962:low?.978:1,
   span:wide?1.68:low?1.56:worker?1.48:1.6,
   wind:north?.56:heavy?.43:low?.24:staff?.62:.35}
}
// Calculate both links around a common pole. The terminal transform stays independent.
function link(a,b,end,goal,pole,lenA,lenB,wrist){
 const n=goal.clone().sub(a.position)
 const d=clamp(n.length(),Math.abs(lenA-lenB)+.001,lenA+lenB-.00001)
 if(n.lengthSq()<1e-10)n.copy(down)
 n.normalize()
 const along=(lenA*lenA-lenB*lenB+d*d)/(2*d)
 pole.addScaledVector(n,-n.dot(pole))
 if(pole.lengthSq()<1e-9)pole.crossVectors(n,Math.abs(n.y)<.9?up:new V(1,0,0))
 const dir=n.clone().multiplyScalar(along).addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,lenA*lenA-along*along)))
 const dist=n.multiplyScalar(d).sub(dir)
 a.quaternion.setFromUnitVectors(down,dir.normalize())
 const distal=new Q().setFromUnitVectors(down,dist.normalize())
 b.quaternion.copy(a.quaternion).invert().multiply(distal)
 end.quaternion.copy(distal).invert().multiply(wrist)
}
function grip(a,v,q,open=.45){
 const {s,arm,elbow,hand}=a
 if(a.filterWeight!==undefined){
   if(!a.target){a.target=v.clone();a.wrist=q.clone()}
   v=a.target.lerp(v,a.filterWeight)
   q=a.wrist.slerp(q,a.filterWeight)
 }
 link(arm,elbow,hand,v,new V(s*open,-.86,-.62),-elbow.position.y,-hand.position.y,q)
 if(arm.pad)arm.pad.rotation.set(-.33*v.z,0,s*clamp((v.y+.02)*.71,0,.61))
}
function dual(p,center,q,spread,slide,bend=.003){
 // Solve a feasible weapon centre before solving either arm, including long reaches.
 const axis=up.clone().applyQuaternion(q)
 const offsets=[spread,-spread]
 for(let pass=0;pass<6;pass++){
  let ok=true
  for(let i=0;i<2;i++){
   const a=p.arms[i],v=center.clone().addScaledVector(axis,offsets[i]).sub(a.arm.position)
   const d=v.length(),limit=-a.elbow.position.y-a.hand.position.y-bend
   if(d>limit){center.addScaledVector(v,(limit-d)/d);ok=false}
  }
  if(ok)break
 }
 for(let i=0;i<2;i++){
  const a=p.arms[i],v=center.clone().addScaledVector(axis,offsets[i])
  grip(a,v,q.clone().multiply(rot(0,i===0?-.64:.35,0)),.52)
 }
 const w=p.weapon
 // Both the original wrist parent and the later detached haft are supported.
 const origin=center.clone().addScaledVector(axis,-slide)
 if(w.parent===p.arms[1].hand){
   w.position.set(0,spread-slide,0)
   w.quaternion.copy(rot(0,-.35,0))
 }else if(w.parent===p.chest){
   w.position.copy(origin);w.quaternion.copy(q)
 }else{
   w.position.copy(origin).applyQuaternion(p.chest.quaternion).add(p.chest.position)
   w.quaternion.copy(p.chest.quaternion).multiply(q)
   if(w.parent===p.body){w.position.multiply(p.torso.scale).applyQuaternion(p.torso.quaternion).add(p.torso.position);w.quaternion.premultiply(p.torso.quaternion)}
 }
}
// Short diagonal, high blow and returning cut. Time zero is the simulation strike.
// t, grip centre (chest space), haft xyz, edge roll, half-span, slide, chest, lean, load
const ready=[0,.015,.29,.382,-.76,.46,.39,-.08,.226,.255,-.27,.13,0]
const lowGuard=[0,.046,.255,.394,-.64,.629,.441,-.28,.238,.28,-.38,.165,0]
const high=[-.22,.13,.667,.265,-.31,.91,-.31,.05,.223,.238,-.74,.026,-.88]
const finish=[.18,-.147,.165,.445,-.48,-.44,.821,-.14,.135,.172,.51,.31,.89]
const cuts=[
 [[-.57,...ready.slice(1)],[-.3,.16,.41,.29,-.46,.78,.28,.16,.24,.25,-.68,.084,-.8],
 [-.12,.15,.47,.42,-.19,.67,.73,.73,.201,.234,-.41,.147,-.32],
 [0,-.04,.345,.599,-.21,.074,.966,1.05,.15,.194,.12,.233,.82],
 [.132,-.195,.25,.382,-.85,-.13,.53,.73,.144,.186,.61,.252,.97],
 [.345,-.15,.22,.295,-.83,.21,.51,.22,.179,.216,.28,.161,.27],[.51,...ready.slice(1)]],
 [[-.57,...ready.slice(1)],[-.36,.133,.546,.282,-.65,.751,.12,-.18,.25,.25,-.65,.06,-.66],high,
 [-.094,.079,.625,.486,-.26,.59,.78,.08,.191,.21,-.35,.105,.17],
 [0,-.015,.405,.596,-.182,.025,.982,.05,.124,.158,.14,.245,.89],finish,
 [.355,-.081,.225,.349,-.58,-.16,.81,0,.155,.191,.11,.235,.47],[.54,...ready.slice(1)]],
 [[-.57,...ready.slice(1)],[-.315,-.237,.345,.32,-.87,.18,.46,-.72,.23,.265,.47,.15,-.45],
 [-.137,-.21,.286,.404,-.73,.14,.66,-1.03,.202,.24,.47,.18,-.23],
 [0,-.02,.428,.592,-.18,.17,.97,-1.21,.162,.192,-.09,.212,.72],
 [.15,.17,.527,.29,-.24,.827,.509,-.68,.155,.186,-.69,.13,.63],
 [.34,.095,.46,.29,-.65,.72,.26,-.32,.19,.248,-.49,.079,.09],[.52,...ready.slice(1)]]
]
// The blade projects along weapon +Z. Roll toward the follow-through.
const candidateCuts=cuts.map((clip,i)=>clip.map(frame=>{
 if(frame[0]===-.57||frame===clip.at(-1))return [frame[0],...lowGuard.slice(1)]
 const key=frame.slice()
 key[7]*=-1
 if(frame[0]===0){
   key[7]=[-.92,0,1.08][i]
   key[8]=[.163,.145,.17][i]
   key[9]=key[8]+.048
   key[11]+=.045
 }
 return key
}))
function sample(list,t){
 let i=0
 while(i<list.length-2&&list[i+1][0]<t)i++
 const a=list[i],b=list[i+1],x=clamp((t-a[0])/(b[0]-a[0]))
 // Time-aware Hermite tangents keep the edge moving through the contact frame.
 return a.map((v,k)=>{
   const l=list[Math.max(0,i-1)],r=list[Math.min(list.length-1,i+2)]
   const ma=(b[k]-l[k])/(b[0]-l[0]),mb=(r[k]-a[k])/(r[0]-a[0])
   return mix(v,b[k],ease(x))+(b[0]-a[0])*x*(1-x)*(ma*(1-x)-mb*x)
 })
}
function basis(dir,roll){
 const x=new V().crossVectors(dir,new V(0,-1,.012)).normalize()
 const z=new V().crossVectors(x,dir).normalize()
 return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,dir,z)).multiply(rot(0,roll,0))
}
export function prepare(r,e,dt,time,actual){
 const p=r.group.userData.parts
 if(!r._outremerPose){
   const f=profile(r.def,p)
   r._outremerPose={f,age:10,count:0,walk:frac(e.id*.37),hp:e.hp,shock:0,turn:0,
     stance:0,pace:0,load:0,weight:1}
 }
 const m=r._outremerPose
 m.candidate=m.f.north && !r.beta02
 m.hit=r.swingTimer===.55
 if(m.hit){m.surprise=!m.expect;m.age=0;m.index=m.count++%3;r.swingTimer=.55}
 else m.age+=dt
 if(e.hp<m.hp)m.shock=1
 m.hp=e.hp
 m.shock=Math.max(0,m.shock-dt*3.1)
 m.weight=m.first?1-Math.exp(-dt*(m.surprise&&m.age<.09?14:m.hit?72:31)):1
 if(m.candidate && m.hit)m.weight=1
 m.first=true
 m.pace=mix(m.pace,ramp(actual/Math.max(.00001,dt),.025,1.31),1-Math.exp(-dt*17))
 m.walk=frac(m.walk+(r.travel<-.001?-actual:actual)/m.f.span)
 m.turn=mix(m.turn,clamp(r.turn||0,-1,1),1-Math.exp(-dt*9))
}

// World-height constraints, evaluated in the scaled pelvis frame.
function feet(p,m,t,w,force,r){
 const f=m.f, pace=m.pace,cycle=m.walk
 const lead=f.lead, yaw=(f.missile?-.38:lead*.23)*w+.125*force
 const a=p.torso.scale
 const sway=.034*pace*sin(cycle*TAU)+lead*force*.046
 const push=.096*force+.021*pace
 const target=new V(sway,.923-f.flex*w-.034*Math.abs(force)+.0035*sin(t*2.7),push)
 if(m.candidate){
   target.y-=.03*w
   target.x+=.029*force
   target.z+=.033*force
 }
 const goals=[]
 for(const {s,leg,shin,foot} of p.feet){
  const phase=frac(cycle+(s<0?.5:0)),duty=mix(.545,.407,ramp(pace,.54,.93))
  const flight=clamp((phase-duty)/(1-duty)),lift=sin(PI*flight)**2
  const stride=phase<duty?(.5-phase/duty):ease(flight)-.5
  const inFront=s===lead
  const pitch=pace*(.49*sin(PI*flight)**2*cos(PI*flight)+.155*bell(phase-duty,.076)-.094*bell(phase-.02,.055))
  const step=m.candidate?0:.046*w*(inFront?Math.max(0,force):Math.max(0,-force))
  const toe=mix(s*(.087+w*(inFront?.04:.41)),s*.045,pace)
  const x=s*mix(.143+(f.width-.143)*w,.096,pace)
  const y=.099+(pitch>0?.19:.075)*Math.abs(sin(pitch))+.167*lift*pace
  const z=mix((inFront?1:-1)*(.037+(f.depth-.037)*w+step),stride*duty*f.span/a.z,pace)
  const ankle=new V(x,y,z),hip=new V(s*.118,0,0).applyAxisAngle(up,yaw)
  if(r.ground){
    const root=r.group.position,angle=r.group.rotation.y
    const wx=root.x+x*a.x*cos(angle)+z*a.z*sin(angle)
    const wz=root.z+z*a.z*cos(angle)-x*a.x*sin(angle)
    ankle.y+=clamp((groundHeight(r.ground,wx,wz)-root.y)/a.y,-.21,.21)
  }
  const reach=.863
  const cap=ankle.y+Math.sqrt(Math.max(.12,reach*reach-(x-hip.x-target.x)**2-(z-hip.z-target.z)**2))
  target.y=Math.min(target.y,cap)
  goals.push({leg,shin,foot,s,ankle,hip,q:rot(pitch,toe,0)})
 }
 p.torso.position.copy(target).multiply(a)
 p.body.position.y=0;p.body.rotation.z=0
 for(const {leg,shin,foot,s,ankle,hip,q} of goals){
   leg.position.copy(hip);shin.position.y=foot.position.y=-.432
   link(leg,shin,foot,ankle.sub(target),new V(s*(.15+.153*w),0,1),.432,.432,q)
 }
}
function axes(p,m,t,w,key){
 const [,x,y,z,dx,dy,dz,edge,half,slide]=key
 const idle=1-w, swing=m.pace*cos(m.walk*TAU)
 const center=new V(x+.092*idle+.031*swing,y-.159*idle+.019*swing,z-.094*idle)
 const axis=new V(dx-.057*idle,dy+.214*idle,dz-.137*idle).normalize()
 const q=basis(axis,edge)
 if(!m.center){m.center=center;m.q=q}
 else{m.center.lerp(center,m.weight);m.q.slerp(q,m.weight)}
 dual(p,m.center.clone(),m.q,half,slide,m.candidate?.022:.003)
}
function equipment(p,m,t,w,wind,strike,follow,recoil,cycle){
 const [left,right]=p.arms,f=m.f
 const drift=.11*m.pace*cos(cycle)*(1-.69*w)
 const shield=w*(1-.18*strike)
 const parry=.088*recoil+.078*wind
 if(p.shield){
   const guardX=-.398+.12*shield+.043*parry
   grip(left,new V(guardX,.068+.29*shield+parry,.256+.241*shield+.5*parry-drift),rot(.06+.13*recoil,0,-.077*shield))
   p.shield.rotation.set(-.087*shield,-1.23+.98*shield-.21*strike+.26*recoil,-.15*wind,'YXZ')
 }else{
   grip(left,new V(-.364+.12*w,.012+.256*w,.184+.169*w-drift),rot(-.35,0,.4))
 }
 if(f.thrust||f.staff){
   const lift=f.staff?.35*w+.35*wind:.86*w
   const aim=new V(-.26+.24*strike,.94-lift+.054*wind+.093*strike,.23+.821*lift+.156*strike).normalize()
   if(f.pole){
     const x=.074+.073*wind-.061*strike
     const y=.18+.173*w+.073*wind-.06*follow
     const z=.287+.062*w-.132*wind+.156*strike+.041*drift
     const span=.205+.047*wind-.069*strike
     dual(p,new V(x,y,z),new Q().setFromUnitVectors(up,aim),span,span)
   }else{
     grip(right,new V(p.mount?.437:.328,.069+.214*w+.18*wind,.211+.064*w+.321*strike-.193*wind+drift),rot(.225+1.436*lift-.144*wind-.075*strike,.022-.087*w,-.043))
   }
   if(p.pennant)p.pennant.rotation.z=.116*sin(7*t)+.21*strike
 }else if(p.style==='sling'){
   const spin=m.age<.37?m.age*6.4:sin(t*3)*.153
   grip(right,new V(.43-.29*strike,.221+.427*w,.207+.321*strike),rot(.34+wind*TAU+spin,.27*w,.8*(1-w)))
 }else if(p.style==='twin'){
   for(const a of p.arms){
     const lead=(m.hitSide===a.s),action=lead?strike:0,back=lead?wind:0
     grip(a,new V(a.s*(.417+.088*back-.249*action),.091+.232*w+.381*back-.126*follow*(lead?1:0),.19+.129*w+.244*action-.172*back+a.s*drift),
       rot(.53-1.42*back+1.197*action+.53*follow*(lead?1:0),a.s*.23,-a.s*(.43+.263*action)))
   }
 }else if(f.id==='axe_thrower'){
   grip(right,new V(.37+.081*wind-.26*strike,.079+.347*w+.347*wind+.105*strike-.205*follow,.22+.051*w-.42*wind+.324*strike+.085*follow),rot(.27-1.6*wind+1.21*strike+1.51*follow,.12,-.17))
   if(p.weapon)p.weapon.scale.setScalar(1-.999*ramp(m.age,.02,.08)*(1-ramp(m.age,.32,.49)))
 }else if(f.low){
   const slash=m.next%2===0?1:-1
   grip(right,new V(.374+.152*wind-.21*strike-.15*follow,.068+.137*w+.107*wind+.139*strike+.117*slash*follow,.204+.14*w-.11*wind+.264*strike+drift),rot(.87+.36*w-.63*wind+.137*strike,-.17+.54*wind*slash-.46*follow*slash,-.49+.44*strike))
 }else{
   const high=f.worker||m.next%2===0
   const side=high?1:-1
   const x=.34+.067*wind-.226*strike-.216*follow
   const y=.049+.177*w+(high?.427:.19)*wind+.16*strike-.059*follow
   const z=.181+.162*w-.162*wind+.266*strike+.051*follow+drift
   grip(right,new V(x,y,z),rot(.46-(high?.94:.43)*wind+1.02*strike+.86*follow,.13*wind-.256*strike*side,-.32+(.74+.17*side)*strike+.35*follow))
 }
}
export function refine(r,e,dt,time,actual,game){
 const p=r.group.userData.parts,m=r._outremerPose,f=m.f
 const t=time+e.id*.619, c=TAU*m.walk
 const recoil=sin(PI*m.shock)
 if(p.wheels.length){
   // The throw is driven by the original arm. Only its counter-reaction moves the frame.
   const kick=bell(m.age-.13,.09)
   p.body.rotation.x=-.024*kick+.011*bell(m.age-.27,.096)
   p.body.position.z=-.056*kick
   return
 }
 if(p.dogs){
   for(const {head,tail,dog,s} of p.dogs){
     const bite=bell(m.age-.09-.036*s,.095)
     dog.position.z=.164*s+.17*bite
     head.rotation.x+=.32*bite-.13*recoil
     head.rotation.y=.115*sin(t*2+s)*(.99-m.pace)
     tail.rotation.z=.21*sin(c+s)
   }
   return
 }
 if(p.mount){
   const big=p.beast==='elephant',camel=p.beast==='camel'
   const stride=(r.stride||0)*TAU
   const ride=m.pace*(big?.025:camel?.077:.052)
   p.mount.rotation.z=ride*(camel?.87:.42)*sin(stride)-m.turn*.067*m.pace
   p.mount.rotation.x=ride*.43*cos(2*stride)
   if(p.neck)p.neck.rotation.x+=ride*cos(stride+.3)
   if(p.trunk)p.trunk.rotation.z=.184*sin(t*1.65)+.39*bell(m.age-.16,.23)
   if(!p.chest)return
   p.torso.position.x=-sin(stride)*ride*.72
   p.torso.position.z=-.053*ride*cos(stride)
 }
 if(!p.chest)return
 const target=game.entities.get(e.targetId)
 const contact=target&&!target.dead&&Math.hypot(target.x-e.x,target.z-e.z)<r.def.range+1.4
 const task=['gathering','building','repairing'].includes(e.state)
 const aim=contact||e.order?.type==='hold'||m.age<.52||task
 m.stance=mix(m.stance,aim?1:0,1-Math.exp(-dt*12))
 const w=m.stance
 if((r.fall||0)>.04)return
 const cd=e.attackCd||0
 const span=Math.min(f.wind,.49/Math.max(.25,r.def.attackRate||1))
 const pre=contact&&cd<span&&m.age>.35&&cd>0
 m.expect=!!pre
 const u=task?frac(time*1.31+e.id*.17):0
 const anticipation=pre?ramp(cd,span,span*.36):0
 const release=pre?ramp(cd,Math.min(.165,span*.48),0):0
 const wind=task?bell(u-.31,.142):anticipation*(1-release)
 const strike=task?bell(u-.57,.088):Math.max(release,bell(m.age,.113))
 const follow=task?bell(u-.72,.11):bell(m.age-.193,.114)
 m.next=(m.age<.37?m.index:m.count)??0
 m.hitSide=m.next%2===0?1:-1
 const clips=m.candidate?candidateCuts:cuts
 const key=f.north?(m.age>.55&&!pre?(m.candidate?lowGuard:ready):sample(clips[(pre?m.count:m.index??0)%3],pre?-.57*cd/span:m.age)):null
 const force=f.north?key[12]:-.65*wind+.93*strike+.41*follow
 m.load=mix(m.load,force,m.weight)
 if(!p.mount){
   const h=f.height
   p.torso.scale.set((f.north?.869:f.twin?.91:f.heavy?.873:.825)*h,h,(f.heavy?.937:.904)*h)
   p.chest.position.y=.045
   if(f.north){
     for(const a of p.arms){
       a.arm.position.set(.273*a.s,.424,0)
       a.elbow.position.y=-.319;a.hand.position.y=-.326
     }
     p.weapon.scale.set(1,1,1)
   }
   if(!r.def.tags.includes('flying'))feet(p,m,t,w,m.load,r)
 }
 p.head.scale.set(f.north?.757:.774,.751,.799)
 p.head.position.set(0,.603,.023+.029*w)
 if(!f.missile){
   const intent=(f.twin?m.hitSide:f.thrust?.27:1)
   const guard=f.staff?-.09:f.thrust?.085:p.shield?.24:-.117
   const yaw=f.north?key[10]*w:guard*w+intent*(.51*wind-.49*strike-.42*follow)
   const lean=f.north?key[11]:f.thrust?.055+.035*w+.079*m.load:.073+.064*w+.13*m.load+(f.low?.106:0)
   const twist=yaw+.111*m.pace*cos(c)+.143*m.turn
   const slope=lean+.127*m.pace-.137*recoil+.009*sin(t*2.35)
   if(!m.chest)m.chest=new Q()
   m.chest.slerp(rot(slope,twist,-.067*m.load+.049*sin(c)*m.pace-.125*m.turn),m.weight)
   p.chest.quaternion.copy(m.chest)
   p.head.quaternion.copy(p.chest.quaternion).invert().multiply(rot(.069*w+.031*sin(t*1.53)-.173*recoil,.074*sin(t*1.8)*(1-w)+.082*m.turn,-.026*m.load))
   if(m.candidate){
     p.head.rotation.y+=.18*m.turn-.09*wind*m.hitSide
     p.head.rotation.x+=.055*w-.074*wind
     if(p.cape){
       m.drag=mix(m.drag||0,m.load,1-Math.exp(-dt*7))
       p.cape.rotation.x+=.18*(m.load-m.drag)
       p.hem.rotation.y-=.19*m.drag
     }
   }
   if(f.north)axes(p,m,t,w,key)
   else {
     for(const a of p.arms)a.filterWeight=f.pole?undefined:m.weight
     equipment(p,m,t,w,wind,strike,follow,recoil,c)
   }
 }else{
   // Preserve the nock, string and both wrists as one rotating unit.
   if(!m.archest)m.archest=p.chest.quaternion.clone()
   p.chest.quaternion.copy(m.archest.slerp(p.chest.quaternion,1-Math.exp(-dt*21)))
   p.head.rotation.x+=.032*w-.08*recoil
 }
 if(p.cape){
   p.cape.rotation.y+=.14*m.load+.098*m.turn
   p.hem.rotation.z+=.154*follow+.122*sin(c-.71)*m.pace
 }
 for(const {middle,end} of p.bends)middle.quaternion.identity().slerp(end.quaternion,.5)
}
