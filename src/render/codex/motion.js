import * as T from '../../../vendor/three.module.js'
const ramp=(t,a,b)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)}

const pi=Math.PI,tau=2*pi,sin=Math.sin,cos=Math.cos,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t
const unitY=new T.Vector3(0,1,0),down=new T.Vector3(0,-1,0)
const vA=new T.Vector3(),vB=new T.Vector3(),vC=new T.Vector3(),qa=new T.Quaternion(),qb=new T.Quaternion()
// Two-link contact solver. Each foot stays on a straight path during stance.
function plant(leg,knee,foot,cycle,move,height,stride,step,offset,bend=1,animal=false){
 const l=animal?.561:.432,m=animal?.478:.432
 const t=cycle-Math.floor(cycle),duty=animal?.35:.508
 const air=clamp((t-duty)/(1-duty),0,1)
 const z=(t<duty?.5-t/duty:-.5+air-sin(air*tau)*.198)*stride*move+offset
 const y=height-step*move*sin(pi*air)**2
 const dist=clamp(Math.hypot(y,z),.14,l+m-.0001)
 const a=bend*Math.acos(clamp((l*l+dist*dist-m*m)/(2*l*dist),-1,1))
 const b=bend*Math.acos(clamp((m*m+dist*dist-l*l)/(2*m*dist),-1,1))
 leg.rotation.x=-Math.atan2(z,y)-a;knee.rotation.x=a+b
 foot.rotation.x=-leg.rotation.x-knee.rotation.x+sin(air*pi)*(.36+.24*cos(air*pi))*move
}
// IK hand target in ribcage coordinates, wrist counter-rotates independently.
function reach(item,x,y,z,rx=0,ry=0,rz=0){
 const {s,arm,elbow,hand}=item
 const axis=vA.set(x,y,z).sub(arm.position)
 const d=clamp(axis.length(),.082,.6448),u=.319,v=.326
 axis.normalize()
 const along=(u*u+d*d-v*v)/(2*d)
 const pole=vB.set(s*.48,-.94,-.66)
 pole.addScaledVector(axis,-pole.dot(axis)).normalize()
 const first=vC.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-along*along)))
 const end=axis.multiplyScalar(d).sub(first).normalize()
 arm.quaternion.setFromUnitVectors(down,first.normalize())
 qb.setFromUnitVectors(down,end)
 elbow.quaternion.copy(arm.quaternion).invert().multiply(qb)
 hand.rotation.set(rx,ry,rz,'YXZ')
 hand.quaternion.premultiply(qa.copy(qb).invert())
 arm.pad.rotation.z=s*clamp((y+.03)*.74,0,.56)
 arm.pad.rotation.x=-.25*z
}
// Bow, nock and draw fingers share one local coordinate system.
function archery(r,p,dt,preview,hit,move,contact,e,breath){
 const cross=p.style==='cross'
 if(hit)r.shotAge=preview?-.88:0
 const t=r.shotAge??10
 r.shotAge=t+dt
 const preparing=!preview&&contact&&e.attackCd<.92
 const age=preparing&&t>.49?-(e.attackCd||0):t
 const lift=ramp(age,-.91,-.56)*(1-ramp(age,.14,.53))
 const draw=ramp(age,-.61,-.094)*(1-ramp(age,0,.056))
 const loose=ramp(age,.001,.1)*(1-ramp(age,.105,.32))
 const retrieve=ramp(age,.18,.395)*(1-ramp(age,.395,.72))
 const nocked=age<=.023||age>.69
 const yaw=cross?-.112:mix(-.58,-1.34,lift)
 p.chest.rotation.set(.036+.071*move+.012*breath-.048*lift,yaw,-.035*lift,'YXZ')
 p.head.rotation.set(-.018+.047*breath-.054*lift,-.828*yaw,-.092*lift)
 const [left,right]=p.arms
 const carry=cross?.422:.338
 const extend=age<=0?draw:1-ramp(age,.14,.48)
 let x=cross?.103:mix(.223,.44,lift)+(p.mount?.302:.278)*extend
 const y=mix(.136+(p.mount?.215:0),p.mount?.703:.656,lift)+.018*breath,z=cross?carry+.12*lift:.333-.052*lift
 const az=-yaw,tilt=cross?pi/2:mix(-1.026,-.074,lift),rise=-.042-.036*lift
 const orient=new T.Quaternion().setFromEuler(new T.Euler(rise,az,tilt,'YXZ'))
 const gap=cross?.407:.205+.45*draw
 const notch=p.arrow.position.set(.024,.014,-gap)
 const n=notch.clone().applyQuaternion(orient)
 if(!cross){
   // The drawing hand must reach the string before the bow arm extends.
   const limit=(hand,Y,Z)=>hand.arm.position.x+Math.sqrt(Math.max(0,.643**2-(Y-hand.arm.position.y)**2-Z*Z))
   x=Math.min(x,limit(right,y,z))
   if(age<=0||age>=.69)x=Math.min(x,limit(left,y+n.y,z+n.z)-n.x)
 }
 reach(right,x,y,z,rise,az,tilt)
 const grip=n.add(new T.Vector3(x,y,z))
 // Release past the cheek, then reach up and back to the shoulder quiver.
 if(!cross){
   if(age>0&&age<.69){
    const from=new T.Vector3(.112-.128*loose,.68+.039*loose,.154-.078*loose)
    grip.lerp(from,1-ramp(age,.392,.69))
   }
   grip.lerp(new T.Vector3(-.292,.819,-.186),retrieve)
 }else grip.set(-.017,.208+.258*lift,.27+.068*lift)
 reach(left,grip.x,grip.y,grip.z,0,az*.64)
 const bending=cross?.067:.146*draw
 for(const [thread,s,limb] of p.strings){
   limb.rotation.x=-s*bending
   const tip=thread.position.set(0,p.span*s,-.203).applyQuaternion(limb.quaternion)
   const dir=vA.copy(notch).sub(tip)
   thread.scale.y=dir.length()
   thread.quaternion.setFromUnitVectors(unitY,dir.normalize())
 }
 p.arrow.scale.setScalar(nocked?1:.0001)
 if(preview&&age>.023&&age<.195){
   // During preview there is no projectile entity.
   p.arrow.scale.setScalar(1-ramp(age,.126,.195)*.9999)
   p.arrow.position.z=-.42+(age-.023)*19
 }
 p.draw=draw;p.gripping=!cross&&(age<=0||age>=.72)
}
export function pose(r,e,game,time,dt,actual){
 const p=r.group.userData.parts
 if(!p?.body)return
 const riding=!!p.mount,sign=(e.id%2?1:-1),flying=r.def.tags?.includes('flying')
 const rate=1-Math.exp(-dt*13),speed=dt>0?actual/dt:0
 const move=r.pace=mix(r.pace||0,ramp(speed,.05,1.58),rate)
 const phase=r.stride=(r.stride??(e.id*.273))+(dt>0?Math.min(actual,.8):0)/(riding?3.29:p.legs.length?1.69:1.602)
 const t=phase*tau,breath=sin((2.44+.05*(e.id%7))*time+e.id)
 const knocked=e.downUntil>game.time?ramp(e.downUntil-game.time,0,.43):0
 const fall=r.fall=mix(r.fall||0,knocked,rate)
 const hostile=game.entities.get(e.targetId),contact=hostile&&Math.hypot(hostile.x-e.x,hostile.z-e.z)<r.def.range+1.4
 const work=['gathering','building','repairing'].includes(e.state)
 const hit=r.swingTimer===.55
 if(hit)r.combination=1-(r.combination||0)
 if(hit&&p.armPivot)r.launchAge=0
 r.swingTimer=Math.max(0,(r.swingTimer||0)-dt)
 r.flinch=Math.max(0,(r.flinch||0)-dt)
 const recoil=sin(pi*r.flinch/.33)
 const guard=r.ready=mix(r.ready||0,contact||work||r.swingTimer>0||e.order?.type==='hold'?1:0,rate)
 const a=work?(time*1.54+e.id*.27)%1:1-r.swingTimer/.55
 const preview=!Number.isFinite(e.x)||work
 const windup=preview?ramp(a,0,.26)*(1-ramp(a,.26,.45)):guard*(1-ramp(e.attackCd||0,.05,.39))*(r.swingTimer?0:1)
 const attack=ramp(a,preview?.27:0,preview?.48:.169)*(1-ramp(a,preview?.52:.228,1))
 const w=p.weapon,turn=r.turn||0
 const bob=riding?(.058*sin(t-.76)+.016*sin(t*2+.45))*move:(.017-.031*cos(2*t-.38))*move
 p.body.position.y=bob+fall*(riding?.39:.257)
 p.body.rotation.z=sign*fall*1.47-.108*turn*move
 for(const [leg,f,s,knee,paw,pack] of p.legs){
   const q=phase+(pack||0)*.148+(f>0?0:.484)+s*(p.beast==='elephant'?.228:.068)
   if(knee)plant(leg,knee,paw,q,move,1.027+bob,p.beast==='elephant'?.725:1.135,.271,f*.025,-f,true)
   else leg.rotation.x=sin(q*tau)*move*.69
 }
 for(const {head,tail,dog,s} of p.dogs||[]){
   head.rotation.x=-.14+.165*sin(t+s)*move+.304*attack
   dog.position.y=.075*move*Math.abs(cos(t+s))
   tail.rotation.y=.46*sin(time*6+s)
 }
 if(p.neck){
   p.neck.rotation.set(.021+.097*sin(t+.38)*move-.193*recoil+.098*attack+.029*breath,.074*turn+.038*sin(.88*time+e.id),.042*cos(t)*move)
   p.muzzle.rotation.x=-.05*sin(t-.38)*move+.027*breath
   p.tail.rotation.set(.12+.416*move+.097*cos(t)*move,.18*breath,.19*sin(time*2.15+e.id)+.172*move*cos(t))
   for(const [ear,s] of p.ears||[])ear.rotation.x=-.4*move+.38*Math.max(0,sin(time*4+s+e.id))**12
   for(const [cloth,s] of p.flanks||[])cloth.rotation.z=s*(.028+.048*move*(.6+.5*sin(t+s)))
   if(p.trunk)p.trunk.rotation.set(.201*sin(t)*move-.8*attack,.225*breath,0)
 }
 if(p.wheels.length){
   // Wheel displacement is signed in the local forward direction.
   // No movement = no wheel roll, no infantry gait on the chassis.
   const distance=dt>0?(r.travel??actual):0
   p.body.position.y=0;p.body.rotation.z=0
   for(const wheel of p.wheels)wheel.rotation.x+=distance/p.radius
   const age=r.launchAge??4
   r.launchAge=age+dt
   const launch=ramp(age,0,.228),reset=ramp(age,.47,1.51)
   p.armPivot.rotation.x=-.416+1.79*(launch-reset)+.07*sin(33*age)*Math.exp(-5*Math.max(0,age-.226))*launch
   p.stone.scale.setScalar(age<.155||age>1.43?1:.0001)
 }

 for(const flag of p.flags)flag.rotation.y=.35*sin(time*3+e.id)+.07*sin(time*9)
 const updateBends=()=>{
   for(const {middle,end} of p.bends)middle.quaternion.identity().slerp(end.quaternion,.5)
 }
 if(!p.chest){updateBends();return}
 if(riding)for(const {s,leg,shin,foot} of p.feet){
    leg.rotation.set(-.9,0,s*.381);shin.rotation.x=1.275;foot.rotation.x=-.35
 }else for(const {s,leg,shin,foot} of p.feet){
    plant(leg,shin,foot,phase+(s>0?0:.5),move,.824+bob-.037*guard-.13*fall,.814,.171,(-s*.152*guard)*(1-move))
    leg.rotation.z=s*(.054+.123*guard*(1-move))
    foot.rotation.y=.128*s
    if(flying){leg.rotation.x=-.24+s*.26+.17*breath;shin.rotation.x=.62;foot.rotation.x=.44}
 }
 p.torso.position.y=(riding?p.beast==='elephant'?2.36:1.482:.913)+
 (riding?.072*move*(1+sin(t-.993)):-.037*guard-.13*fall)+.008*breath
 const pitch=.047+.107*guard+(.127+(riding?.055:0))*move-.189*recoil+.162*attack-.091*windup
 let yaw=.099*sin(t)*move+.421*(windup-attack)
 const bow=p.style==='bow',cross=p.style==='cross',spear=p.style==='spear'
 const draw=Math.max(windup,guard*.59)*(1-attack)
 if(bow)yaw=-.29-.922*Math.max(guard,windup,attack)
 if(cross)yaw=.24*guard
 p.chest.rotation.set(pitch,yaw,sign*.134*recoil+.028*move*cos(t)-turn*.147,'YXZ')
 p.head.rotation.set(-pitch*.61+.052*breath+.23*recoil,-.86*yaw+.179*turn+.096*sin(time*1.6+e.id)*(1-guard),.048*sin(t-1)*move)
 if(p.panache)p.panache.rotation.x=-.079*breath-.214*move+.093*sin(t-.65)*move+.197*recoil
 if(p.cape){
  const wind=time*3.1+e.id
  p.cape.rotation.set(.066+.38*move+.062*sin(wind)+.12*attack-pitch*.36,.116*sin(wind-.9)+.249*turn,.073*cos(wind))
  p.hem.rotation.set(.056+move*(.245+.171*sin(t-1.11))+.112*sin(wind-1.27),.106*cos(wind-1.09),.087*sin(wind-.916))
 }
 const [l,h]=p.arms
 const swing=cos(t)*move*(1-guard)
 reach(l,-.414,.054+.23*guard-.062*recoil,.217+.237*guard-.125*swing)
 if(p.shield)p.shield.rotation.y=-1.417+.924*guard-.169*move+.27*recoil
 if(p.style==='dane'){
   // Fixed two-handed grasp along the wooden haft.
   const ax=.222+.088*windup-.287*attack,ay=.071+.359*windup+.119*attack,az=.221+.097*attack
   const dir=new T.Vector3(-.69+.38*windup+.11*attack,.839+.224*windup-.85*attack,.372-.758*windup+.709*attack).normalize()
   reach(h,ax,ay,az)
   const orientation=new T.Quaternion().setFromUnitVectors(unitY,dir)
   h.hand.quaternion.multiply(orientation)
   reach(l,ax+.365*dir.x,ay+.365*dir.y,az+.365*dir.z)
   p.chest.rotation.y=.126+.53*windup-.545*attack+.097*sin(t)*move
   p.head.rotation.y=-p.chest.rotation.y*.84
 }else if(p.style==='twin'){
   const lead=r.combination?1:-1
   p.torso.position.y-=.064+.052*attack
   p.chest.rotation.x+=.158+.143*attack
   p.chest.rotation.y=lead*(.64*windup-.64*attack)+.186*sin(t)*move
   p.head.rotation.set(-.234,-.74*p.chest.rotation.y,.067*lead)
   for(const item of p.arms){
     const s=item.s,k=s===lead?1:0
     const raise=k*windup,cut=k*attack
     reach(item,s*(.432+.102*raise-.296*cut+.109*(1-k)*attack),.079+.551*raise+.276*cut+.07*s*move*cos(t),.262+.296*cut-.177*raise+.134*s*swing,.724-1.42*raise+1.316*cut,.19*s,s*(-.693-.133*raise+.58*cut))
   }
 }else if(spear||p.style==='staff'){
    const level=spear?Math.max(guard,riding?move:0,attack):0
    const rot=mix(riding?.745:.324,riding?1.77:1.518,level)+.032*breath-.115*windup-.079*attack-pitch*.86
    if(!p.shield){
      const x=.193+.033*swing+.064*windup,y=.066+.183*level,z=.218+.09*level-.15*windup+.119*attack
      const grip=vA.set(-.62+.369*level,cos(rot),sin(rot)).normalize().clone()
      const spacing=.385-.079*attack
      reach(h,x,y,z)
      h.hand.quaternion.multiply(qb.setFromUnitVectors(unitY,grip))
      reach(l,x+grip.x*spacing,y+grip.y*spacing,z+grip.z*spacing)
    }else reach(h,riding?.459:.386,.09+.21*level+.059*attack,.202+.126*level+.269*attack-.229*windup+.064*swing,rot,.027,-.03)
    if(p.pennant)p.pennant.rotation.z=.245*sin(time*7+e.id)+.129*move
 }else if(bow||cross){
    archery(r,p,dt,preview,hit,move,contact,e,breath)
 }else{
    const side=sign<0?.96:.63
    reach(h,.371+.241*windup-.317*attack,.022+.195*guard+.448*windup+.147*attack,.258+.149*guard-.214*windup+.189*attack+.16*swing,.408+.133*guard-.998*windup+1.302*attack,.21*windup-.31*attack,-side*windup+.38*attack)
 }
 updateBends()
 if(p.wingL){p.wingL.rotation.z=.45+sin(time*7.7+e.id)*.56;p.wingR.rotation.z=-p.wingL.rotation.z}
}
