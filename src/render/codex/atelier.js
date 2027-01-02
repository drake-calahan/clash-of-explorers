import {bindSoldier} from './rig.js'
import * as T from '../../../vendor/three.module.js'
const PI=Math.PI,TAU=2*PI,V=T.Vector3
export function pivot(p,x=0,y=0,z=0){
 const g=new T.Group();g.position.set(x,y,z);p.add(g);return g
}
// Chaque articulation est compilée en un maillage à couleurs de sommet.
function surface(p,geo,c,x=0,y=0,z=0,rx=0,ry=0,rz=0){
 const b=p.batch??={pos:[],norm:[],rgb:[],idx:[],finish:[]}
 const f=c?.isColor?4:finishMap.get(c)||0
 const n=geo.attributes.position.count
 let detail=false
 if(n>14){
   geo.computeBoundingBox()
   const span=geo.boundingBox.getSize(new V())
   const longest=Math.max(span.x,span.y,span.z)
   detail=longest<.135||(longest<.387&&Math.min(span.x,span.y,span.z)<.033&&n>48)
 }
 b.finish.push([n,f,detail,geo.index?.count||n])
 geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.translate(x,y,z)
 const i=b.pos.length/3,attr=geo.attributes,colour=new T.Color(c)
 b.pos.push(...attr.position.array);b.norm.push(...attr.normal.array)
 for(let j=0;j<attr.position.count;j++)b.rgb.push(colour.r,colour.g,colour.b)
 if(geo.index)for(let k of geo.index.array)b.idx.push(i+k)
 else for(let j=0;j<attr.position.count;j++)b.idx.push(i+j)
 geo.dispose()
}
export function finish(g,id){
 g.traverse(o=>{
 o.userData.entityId=id
 if(!o.batch)return
 const b=o.batch,geo=new T.BufferGeometry()
 for(let [k,d] of [['position',b.pos],['color',b.rgb],['normal',b.norm]])geo.setAttribute(k,new T.Float32BufferAttribute(d,3))
 geo.setIndex(b.idx)
 const m=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.58,metalness:.09}))
 m.material.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 localPos;varying vec3 localNorm;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPos=position;localNorm=normal;')
   shader.fragmentShader='varying vec3 localPos;varying vec3 localNorm;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 n=abs(localNorm);
    vec2 uv=n.y>.66?localPos.xz:vec2(n.x>n.z?localPos.z:localPos.x,localPos.y);
    vec2 cell=uv*vec2(1.47,3.54);
    cell.x+=.5*mod(floor(cell.y),2.);
    vec2 edge=min(fract(cell),1.-fract(cell));
    vec3 f=fract(floor(cell).xyx*vec3(.1031,.1030,.0973));
    f+=dot(f,f.yzx+33.33);
    float h=fract((f.x+f.y)*f.z);
    float wall=smoothstep(.04,.11,diffuseColor.g)*(1.-smoothstep(.07,.22,diffuseColor.r-diffuseColor.g));
    float joints=mix(.63,1.,smoothstep(.0,.056,min(edge.x*2.,edge.y)));
    float fade=1.-smoothstep(.04,.27,length(fwidth(uv)));
    diffuseColor.rgb*=mix(1.,(.76+.33*h)*joints,wall*fade)*(.75+.25*smoothstep(.0,1.3,localPos.y));
   `)
 }
 m.castShadow=m.receiveShadow=true;m.userData.entityId=id;o.add(m);delete o.batch
 })
 return g
}
export function block(g,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){surface(g,new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz)}
export function oval(g,c,x,y,z,w,h,d,rx=0,rz=0){surface(g,new T.SphereGeometry(1,10,7).scale(w,h,d),c,x,y,z,rx,0,rz)}
export function rod(g,c,a,b,r,t=r,n=8){
 const v=new V(...a),d=new V(...b).sub(v),l=d.length(),m=v.addScaledVector(d,.5)
 const geo=new T.CylinderGeometry(t,r,l,n)
 geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize()))
 surface(g,geo,c,m.x,m.y,m.z)
}
export function hoop(g,c,x,y,z,r,b,rx=0,ry=0){surface(g,new T.TorusGeometry(r,b,5,24),c,x,y,z,rx,ry)}
export function skin(g,c,verts,idx){
 let geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.Float32BufferAttribute(verts,3));geom.setIndex(idx);geom.computeVertexNormals();surface(g,geom,c)
}
export function loft(g,c,x,y,z,rings,n=12){
 let v=[],ix=[]
 for(let [j,[height,width,depth,forward=0,side=0]] of rings.entries())for(let i=0;i<n;i++){
 let a=i*TAU/n,k=j*n+i,l=j*n+(i+1)%n
 v.push(x+side+width*Math.sin(a),y+height,z+forward+depth*Math.cos(a))
 if(j)ix.push(k-n,l-n,k,k,l-n,l)
 }
 for(let i=1;i<n-1;i++){let k=(rings.length-1)*n;ix.push(0,i+1,i,k,k+i,k+i+1)}
 skin(g,c,v,ix)
}
const gold=0xefbc5c,iron=0x9eaab6,mail=0x394252,coal=0x211c1c,boot=0x482b1b,brown=0x71442b,cream=0xfff1cf
export function banner(g,c,x,y,z,h=2.9,w=.7){
 rod(g,boot,[x,y,z],[x,y+h,z],.035);rod(g,gold,[x,y+h,z],[x,y+h+.22,z],.075,0)
 const cloth=pivot(g,x,y+h-.08,z)
 for(let i=0;i<9;i++){
 let x=i*w/9,a=.095*Math.sin(i*.68)
 block(cloth,i===0||i===8?gold:c,x,-.4*w,a,w/8,w*(.95-i*.02),.026,0,-.55*Math.cos(i*.68))
 }
 block(cloth,cream,w*.43,-w*.38,.091,.2*w,.39*w,.055)
 cloth.name='silk'
}
// Rings and ribbons in local joint space. The colour also indexes the material palette.
const deep=0x202637, steel=0x8997a4, light=0xc6d4da, gilt=0xc99446, cord=0x996039, ink=0x130f16, linen=0xeed7ab
const sin=Math.sin,cos=Math.cos
const finishMap=new Map([[steel,1],[light,1],[iron,1],[0x617184,1],[0x596573,1],[gold,2],[gilt,2],[mail,3],[linen,4],[cream,4],[0x762393,4],[boot,5],[brown,8],[cord,5],[0x692222,5],[0x742628,5],[0xa35e3c,6],[0xc48756,6],[0xd09065,6],[0xc78258,6],[0xb47855,6],[0xc18865,6],[0x9a5942,6],[0x513121,7],[0x7b5136,7],[0x3e3029,7],[0x8c8173,7],[0x6a5846,7],[0x473b30,7],[0x9d7e5d,7],[0x352821,7],[0x453123,5],[0x754733,5],[0x3f4950,1],[0x636b71,1],[0x405272,4],[0x6b3931,4],[0x344c3a,4],[0x233145,4]])
function pipe(g,c,line,r=.009,end=r,n=6){
 const path=new T.CatmullRomCurve3(line.map(v=>new V(...v)))
 const geo=new T.TubeGeometry(path,line.length*2,r,n,false)
 if(end!==r){
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
   let t=Math.floor(i/(n+1))/(line.length*2),o=path.getPointAt(t)
   const q=new V().fromBufferAttribute(pos,i).sub(o).multiplyScalar(1+t*(end/r-1)).add(o)
   pos.setXYZ(i,q.x,q.y,q.z)
  }
 }
 surface(g,geo,c)
}
function patch(g,c,m,n,at){
 let v=[],ix=[]
 for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
   let k=v.length/3
   v.push(...at(i/m,j/n))
   if(i*j)ix.push(k-m-2,k-m-1,k,k-m-2,k,k-1)
 }
 skin(g,c,v,ix)
}
function gem(g,c,x,y,z,r){
 surface(g,new T.IcosahedronGeometry(r,0).scale(1,1,.6),c,x,y,z)
}
function band(g,c,y,w,h,d,z=0,n=16){
 loft(g,c,0,y,z,[[0,w*.97,d*.97],[h*.27,w,d],[h*.85,w,d],[h,w*.97,d*.97]],n)
}

// Cross sections from chin to crown with cheekbones, brow ridge and eye sockets.
function portrait(head,o,face,hair){
 const wild=o.id==='berserkr',guard=o.id==='huskarl'
 const rings=[[.002,.058,.068,.076],[.017,.087,.09,.062],[.039,.109,.115,.033],[.075,.121,.137,.012],[.107,.137,.152,.003],[.131,.134,.149,0],[.153,.144,.157,0],[.18,.144,.161,-.003],[.237,.144,.157,-.012],[.283,.122,.128,-.021],[.312,.078,.099,-.021],[.326,.024,.044,-.026]]
 const sculpt=(u,t)=>{
   const a=(u-.5)*TAU,k=Math.min(rings.length-2,Math.floor(t)),f=t-k
   const [y,w,d,z]=rings[k].map((v,i)=>T.MathUtils.lerp(v,rings[k+1][i],f))
   const x=w*sin(a),eye=Math.exp(-((Math.abs(x)-.059)**2/.0014))*Math.max(0,cos(a))
   const cut=eye*(.019*Math.exp(-((y-.128)**2/.00026))-.012*Math.exp(-((y-.099)**2/.00018)))
   const jaw=.009*bell(y-.051,.027)*bell(Math.abs(x)-.096,.037)
   const temple=.006*bell(y-.177,.034)
   const glabella=.009*bell(y-.154,.031)*bell(x,.041)
   const cheek=.011*bell(y-.097,.023)*bell(Math.abs(x)-.084,.034)
   return [x+(jaw-temple)*sin(a),y,z+d*cos(a)-cut+(cheek+glabella)*Math.max(0,cos(a))]
 }
 patch(head,face,44,22,(u,v)=>sculpt(u,v*(rings.length-1)))
 loft(head,face,0,0,0,[[.073,.017,.024,.15],[.086,.034,.023,.163],[.095,.026,.034,.169],[.114,.022,.027,.161],[.163,.015,.013,.149]],12)
 for(const s of [-1,1]){
   oval(head,0x542d27,.019*s,.081,.178,.009,.005,.009)
   oval(head,face,.132*s,.108,-.009,.028,.052,.025,0,-s*.117)
   oval(head,0x9a5942,.151*s,.109,.006,.013,.035,.01)
   oval(head,0x542d27,.057*s,.127,.123,.039,.014,.01,0,s*.13)
   oval(head,0xb7aa93,.054*s,.126,.132,.029,.008,.009,0,s*.106)
   oval(head,0x1d2126,.054*s,.126,.142,.009,.008,.004)
   gem(head,linen,.051*s,.129,.146,.0026)
   pipe(head,hair,[[.016*s,.144,.164],[.052*s,.156,.154],[.085*s,.158,.132],[.113*s,.148,.104]],.009,.003)
   pipe(head,0x9a5942,[[.027*s,.116,.14],[.067*s,.109,.141],[.096*s,.116,.115]],.003,.0015)
   if(wild){
     for(let j=0;j<2;j++)pipe(head,0x233145,[[s*(.074+j*.019),.112,.135-.012*j],[s*(.077+j*.018),.094,.139-.018*j],[s*(.054+j*.027),.056,.144-.028*j]],.006,.002)
   }
 }
 oval(head,0x70382d,0,.053,.148,.045,.009,.008)
 oval(head,0x251c1c,0,.054,.157,.034,.003,.004)
 if(!wild)oval(head,hair,0,.222,-.063,.15,.115,.131)
 if(wild){
  // Swept ridge and short tied locks.
  for(let i=0;i<32;i++){
   let x=.061*sin(i*3.24),j=i/31
   pipe(head,i%3===0?0x7b5136:hair,[[x,.192,.133-j*.087],[x*.86,.31,.102-j*.161],[x*.57,.383-.045*j,-.086-j*.08],[x*.59,.342-.019*j,-.214],[x*.45,.195,-.317+.053*sin(i)]],.018,.0018,4)
  }
  for(const s of [-1,1])pipe(head,0x233145,[[.031*s,.179,.157],[.035*s,.229,.146],[.04*s,.248,.135]],.009,.006)
  hoop(head,gilt,-.151,.053,.018,.026,.004)
 }
 if((o.J||o.hero||o.id==='warrior_monk')&&!(o.P||o.hood)){
   for(let k=0;k<51;k++){
     const x=sin(k*2.39),u=Math.abs(x),q=sin(k*16.27)*.017,beard=(guard?.223:wild?.127:.109)*(1-.57*u)
     pipe(head,k%5===1?0x7b5136:hair,[[x*.119,.022+.087*u*u,.153-.069*u*u],[x*.113,.008,.173-.084*u*u],[x*.098+q,-beard*.58,.189-.065*u],[x*.081+q,-beard+q,.178+.04*sin(k)]],.0145,.0008,4)
   }
   for(const s of [-1,1]){
    for(let i=0;i<7;i++)pipe(head,i%4?hair:0x7b5136,[[.003*s,.074,.174],[.046*s,.068+i*.001,.173],[s*(.082+.003*i),.003+i*.002,.161]],.008,.001,4)
    if(guard){
     for(let j=0;j<2;j++)pipe(head,0x513121,Array.from({length:10},(_,i)=>[.048*s+.012*sin(i*2.5+j*PI),.003-.025*i,.199+.013*cos(i*2.5+j*PI)]),.014,.009,5)
     rod(head,gilt,[.048*s,-.177,.199],[.048*s,-.201,.199],.026)
    }
   }
 }
}
// Tapered strips follow the shoulder line. Each lock has a ridge to catch light.
function pelt(g,side,rich){
 const colours=rich?[0x8c8173,0x473b30,0x6a5846,0x352821]:[0x513121,0x352821,0x473b30,0x7b5136]
 const size=rich?.902:.815
 oval(g,0x473b30,side*.239,.484,-.038,.171,.122,.221)
 for(let j=0;j<221;j++){
  const theta=j*2.39996,u=(j+.5)/221,alpha=Math.acos(1-u*1.39)
  const dx=sin(alpha)*cos(theta),dz=sin(alpha)*sin(theta),dy=cos(alpha)
  const x=side*(.237+.168*dx),z=.212*dz-.032,y=.479+.119*dy
  const w=.018+.009*cos(j*19),length=.062+.135*sin(j*3.38)**2
  patch(g,colours[j%4],2,4,(a,b)=>{
    const l=(a-.5)*w*2*(1-b*.99)+.017*sin(j+5*b)*b,ridge=.008*sin(a*PI)*(1-b)
    return [x+side*(l*dz+(.082*sin(b*2.31)+ridge)*dx*size+.054*b),y+size*(.061*(1-b)+.02*sin(b*PI)-length*b)+ridge,z-l*dx+(.077*sin(b*2.7)+ridge)*dz*size]
  })
 }
}
function bust(b,p,o){
 const {K,J,P,E,worker,heavy,hero,elite,hood,id,c,accent,mounted}=o
 const dark=E?0x321f26:P?0x50253f:J?0x2a2330:deep
 const plate=E?0x742628:P?gilt:J?0x617184:steel
 const helm=K&&heavy,veil=P||/ninja/.test(id)
 const hooded=hood&&!E&&!P
 const head=p.head=pivot(b,0,.595,.032)
 head.scale.set(.854,.799,.88)
 const throat=contour([[-.667,.079,.081,.021],[-.587,.087,.095,.011],[-.545,.108,.103],[-.486,.182,.135,-.012]],.95,(a,d,x,z)=>[.004*sin(3*a),0,.005*cos(a*5-d*8)])
 section(b,id==='berserkr'?0xc18865:mail,throat,[-.667,-.629,-.589,-.55,-.532,-.505,-.486])
 // Naturalistic brow, nose, jaw, lips, eye sockets and strands of hair.
 const face=P?0xa35e3c:E?0xc48756:J?0xc18865:0xc78258
 const hair=J?id==='berserkr'?0x513121:0x3e3029:E?ink:P?0x271720:0x502c1e
 if(!helm){
  portrait(head,o,face,hair)
  if(veil||hooded){
   loft(head,veil&&P?accent:dark,0,0,0,[[-.032,.137,.143],[.054,.151,.194],[.098,.144,.186],[.11,.132,.179]],18)
   for(let j=0;j<3;j++)pipe(head,c,[[-.137,.085-j*.032,.053],[-.06,.078-j*.034,.175],[.04,.054-j*.032,.192],[.14,.043-j*.027,.059]],.009,.005)
  }
 }
 if(id==='berserkr')return
 if(P){
  for(let i=0;i<5;i++){
   let r=.162+.017*sin(i*.88)
   const path=Array.from({length:15},(_,j)=>{let a=j*TAU/14;return [sin(a)*r,.207+i*.029+.037*sin(a+i*.9),(r+.01)*cos(a)]})
   pipe(head,i===3?gilt:i%2?accent:c,path,i===3?.013:.041)
  }
  oval(head,accent,0,.294,0,.149,.081,.163)
  gem(head,gold,0,.244,.208,.052);gem(head,0x0d7670,0,.247,.23,.033)
 }else if(hooded||id==='ninja'){
   const hood=contour([[-.367,.018,.054,-.124],[-.331,.111,.134,-.084],[-.283,.164,.174,-.045],[-.213,.179,.198,-.013],[-.101,.181,.166,-.044],[.021,.202,.16,-.069],[.086,.204,.156,-.072]],.87,(a,d,x,z)=>{
      const fold=.013*sin(9*a+8*d)*bell(d+.045,.13)+.006*cos(4*a-4*d)
      return [fold,.014*sin(3*a),fold]
   })
   section(head,c,hood,[-.367,-.346,-.326,-.297,-.28,-.254,-.224,-.193,-.16,-.13,-.101,-.075,-.04,0,.043,.086],28)
   pipe(head,accent,[[-.151,.022,.088],[-.146,.23,.111],[0,.269,.183],[.146,.23,.111],[.151,.022,.088]],.013)
 }else if(worker||id==='warrior_monk'){
   if(id!=='warrior_monk'){
    loft(head,worker?brown:c,0,0,0,[[.18,.225,.224],[.2,.226,.221],[.24,.151,.148],[.33,.115,.118],[.342,.078,.073]],16)
    band(head,c,.233,.161,.046,.16)
   }
 }else{
   const cap=E?0x251d25:plate
   const crown=contour([[-.377,.016,.018,-.015],[-.348,.065,.067,-.007],[-.285,.138,.141],[-.209,.181,.186],[-.163,.194,.201],[-.132,.191,.2]],.94,(a,d,x,z)=>{
     const ridge=.006*(.5+.5*cos(a*8))**5
     return [ridge,.028*z*bell(d+.133,.062),ridge]
   })
   section(head,cap,crown,[-.377,-.354,-.323,-.292,-.252,-.213,-.174,-.151,-.132],32)
   const rim=(u,v)=>crown(u*TAU,-.164-.019*v,.008)
   patch(head,gilt,40,2,rim)
   for(let k=0;k<8;k++)lineAt(head,k%2?steel:gilt,v=>crown(PI*k/4,-.17-v*.194,.004),.007,8,.003)
   if(helm){
    loft(head,steel,0,0,0,[[-.028,.138,.16,.029],[.03,.168,.193,.026],[.115,.183,.212,.026],[.161,.181,.181,.021]],20)
    for(const s of [-1,1]){
     const arc=(a,y,z)=>[s*.184*sin(a),y,.033+z*cos(a)]
     patch(head,ink,10,1,(u,v)=>arc(.052+1.15*u,.112+v*.035+.016*u,.219))
     patch(head,light,10,1,(u,v)=>arc(.032+1.24*u,.148+v*.014+.016*u,.213))
     for(let j=0;j<5;j++){
      const a=.23+.165*j
      rod(head,deep,arc(a,.023,.202),arc(a,.085,.217),.008)
     }
     gem(head,gold,.188*s,.127,.039,.032)
     pipe(head,gilt,[[s*.019,.36,0],[s*.112,.298,.092],[s*.184,.19,.059]],.01)
    }
    pipe(head,gold,[[0,.36,0],[0,.297,.135],[0,.171,.213],[0,.111,.255],[0,.015,.229]],.016,.008)
    band(head,gilt,-.018,.15,.014,.168,.026)
   }else{
    for(const s of [-1,1]){
     for(let i=0;i<(E?4:1);i++)patch(head,i%2?cap:plate,8,2,(u,v)=>{
      const a=s*(.77+u*2.39),r=.184+i*.012-.019*v
      return [r*sin(a),.163-i*.055-(E?.081:.168)*v,r*cos(a)]
     })
     if(E&&(elite||hero))pipe(head,gilt,[[0,.183,.219],[s*.172,.256,.197],[s*.244,.432,.16],[s*.23,.49,.147]],.038,.002)
    }
    if(E)band(head,coal,.15,.25,.016,.248)
    else rod(head,gilt,[0,.191,.197],[0,.065,.199],.026,.018)
   }
   if(id==='huskarl'){
     for(const s of [-1,1]){
       pipe(head,steel,[[s*.155,.164,.112],[s*.088,.094,.155],[s*.035,.105,.177],[0,.16,.201]],.015,.008)
       pipe(head,gilt,[[0,.356,0],[s*.096,.289,.125],[s*.114,.18,.165]],.009)
       for(let j=0;j<5;j++)gem(head,gold,s*.199*sin(j*.316),.175,.211*cos(j*.316),.007)
     }
     patch(head,mail,24,7,(u,v)=>{const a=.827+u*4.63;return [(.176+.055*v)*sin(a),.145-.267*v,.196*cos(a)-.039*v]})
   }else if(hero||elite||helm||id==='valkyrie'){
    band(head,gold,.325,.061,.095,.064)
    const plume=p.panache=pivot(head,0,.402,0)
    for(let i=-5;i<=5;i++)patch(plume,i%3?c:accent,3,12,(u,v)=>{
     const l=(hero?.72:.51)+.022*i,w=(u-.5)*.094*sin(.1+v*3)
     return [w+i*.016*v,(.218+.018*i)*sin(v*3.47)+w*.67-.128*v*v,-l*v]
    })
   }
 }
}


function layers(t,b,o){
 const skirt=o.mounted?.224:o.heavy?.307:o.worker?.329:.39
 patch(t,o.heavy?mail:0x453123,40,9,(u,v)=>{
   const a=TAU*u,q=.011*sin(19*a+.773*v)
   return [sin(a)*(.193+.105*v+q),.058-skirt*v+.023*sin(a*7),cos(a)*(.144+.094*v+q)]
 })
 if(o.mounted)return
 for(let j=0;j<2;j++){
  const front=j?-1:1
  const drape=(u,v)=>{
    const x=(u-.5)*.331,vary=.012*sin(18*u+v*1.65)
    return [x+.039*v*v,.037-(skirt+.128)*v+.044*sin(u*8.6)*v*v,front*(.206+.107*v-.58*x*x+vary)]
  }
  for(const [a,d,col] of [[0,.031,0x754733],[.031,.055,linen],[.055,.946,o.c],[.946,.969,linen],[.969,1,boot]])patch(t,col,16,7,(u,v)=>drape(a+u*(d-a),v))
 }
 if(o.worker)return
 for(let i=0;i<11;i++){
   const a=i*.529
   const x=.217*sin(a),z=.168*cos(a)
   const tab=pivot(b,x,.031,z)
   tab.rotation.y=a
   block(tab,0x453123,0,-.013,.018,.062,.105,.023,.04)
   gem(tab,gilt,0,.009,.035,.01)
 }
}
function rangerGear(b,o){
 // A quilted brigandine sewn over the tunic.
 const shape=(u,v)=>{
   const a=(u-.5)*3.49
   const r=.21+.066*sin(v*1.84)+.006*sin(v*34)
   return [r*sin(a),.09+.413*v-.053*(1-u)*v,(r*.75+.016)*cos(a)]
 }
 patch(b,0x453123,32,14,shape)
 for(let j=1;j<=6;j++){
   const v=j/7
   patch(b,j===1||j===6?cord:boot,26,2,(u,w)=>{
    const q=shape(u,v+.035*w);q[2]+=.009;return q
   })
   for(let k=1;k<11;k++){
     const [x,y,z]=shape(k/11,v-.041)
     gem(b,steel,x,y,z+.004,.007)
   }
 }
 pipe(b,0x754733,[[-.209,.474,.128],[-.135,.391,.207],[.011,.284,.235],[.166,.149,.154],[.213,.072,.077]],.031,.03)
 block(b,gilt,-.097,.364,.24,.093,.069,.021,0,-.269,-.71)
 block(b,boot,-.097,.364,.253,.063,.043,.019,0,-.269,-.71)
 for(let i=0;i<4;i++){
   const tint=i===1?0x344c3a:o.c
   patch(b,tint,32,6,(u,v)=>{
     const a=u*TAU
     const r=.177+.026*i+.024*v+.017*sin(a*4+v)
     return [r*sin(a),.624-.041*i-v*.073-.074*cos(a)+.019*sin(2*a),r*.854*cos(a)]
   })
 }
}
function bodyV6(b,flesh){
 // Tension along the pectorals, obliques and ribs is continuous across the sternum.
 patch(b,flesh,60,37,(u,v)=>{
   const a=(u-.5)*TAU,y=.058+v*.488,x0=sin(a)
   const bell=(a,w)=>Math.exp(-a*a/(w*w))
   const r=.182+.096*bell(v-.779,.325)+.009*bell(v-.043,.123)-.082*bell(v-1,.073)
   const x=r*x0,abs=Math.abs(x)
   let z=(.142+.029*sin(v*2.52))*cos(a)
   if(cos(a)>0){
    z+=(.046*bell(v-.697,.137)*bell(abs-.115,.117)-.012*bell(x,.014)+.014*bell(abs-.072,.053)*bell(v-.34,.275)*(.61+.39*cos((v-.179)*39))-.009*bell(v-.53,.029)*bell(x,.18))*cos(a)
   }
   return [x,y,z]
 })
 for(const s of [-1,1]){
   oval(b,0x9a5942,s*.146,.37,.17,.011,.008,.005)
   pipe(b,flesh,[[.008*s,.49,.158],[.139*s,.5,.122],[.232*s,.479,.091]],.008,.016)
   for(let j=0;j<3;j++)pipe(b,0x233145,[[.189*s,.453-j*.009,.143],[s*(.147+j*.011),.404,.184-j*.008],[s*(.083+j*.022),.355,.191-j*.007]],.005,.002)
 }
}
function northernCoat(b,p,o){
 const wild=o.id==='berserkr',flesh=0xc18865
 if(wild){
   bodyV6(b,flesh)
   pelt(b,-1,true)
   pipe(b,0x453123,[[-.27,.495,.116],[-.192,.432,.207],[.029,.296,.206],[.184,.174,.149],[.223,.116,.034]],.045,.032)
   for(let j=0;j<6;j++)gem(b,gilt,-.163+j*.052,.413-j*.033,.247-j*.007,.013)
   for(let j=0;j<9;j++){
     let x=(j-4)*.03,y=.504-.079*sin(PI*j/8)
     rod(b,linen,[x,y,.216],[x*.87,y-.055-.047*sin(PI*j/8),.227],.015,.002)
   }
 }else{
   loft(b,mail,0,0,0,[[-.015,.217,.151],[.122,.222,.161],[.341,.267,.2],[.481,.293,.165],[.551,.145,.117]],24)
   for(const s of [-1,1]){
     pelt(b,s,false)
     pipe(b,0x453123,[[.225*s,.481,.131],[.118*s,.375,.201],[0,.32,.217],[-.146*s,.218,.153],[-.213*s,.145,.083]],.037,.028)
     for(let j=0;j<4;j++)gem(b,gilt,(.169-.045*j)*s,.42-.028*j,.215+.009*j,.01)
   }
   hoop(b,gilt,0,.317,.243,.054,.009)
   gem(b,steel,0,.317,.243,.045)
   cowl(b,0x233145,0x405272)
 }
}
function dane(g,large){
 const h=large?1.014:.499,low=large?-.454:-.192
 rod(g,brown,[0,low,0],[0,h+.062,0],.023,.031,10)
 for(let i=0;i<8;i++)band(g,i%2?boot:cord,low+i*.04,.028,.041,.028)
 band(g,steel,low,.034,.039,.034)
 if(large)for(const y of [.24,.46,.679,.744,.794])band(g,gilt,y,.032,.018,.032)
 const blade=pivot(g,0,h-.039,0)
 if(!large)blade.scale.setScalar(.78)
 loft(blade,0x3f4950,0,0,0,[[-.099,.044,.069],[-.069,.061,.079],[.066,.061,.073],[.091,.033,.063]],10)
 for(const s of [-1,1]){
   for(const [a,b,col] of [[0,.76,0x3f4950],[.76,.873,steel],[.873,1,light]]){
    patch(blade,col,7,9,(u,v)=>{
     const q=a+u*(b-a)
     return [s*(.053-.043*q+.007*sin(v*PI)),.057-.139*v+q*(.096-.257*v)-q*q*.056*v,.026+q*(.273+.054*sin(v*PI)-.095*v*v)]
    })
   }
   pipe(blade,gilt,[[s*.052,.014,0],[s*.036,.027,.123],[s*.027,.059,.197]],.006,.002)
   gem(blade,gilt,s*.062,0,0,.012)
 }
}
function raggedSkirt(g,c,wild){
 for(let j=0;j<18;j++){
   const k=(j-8.5)*TAU/18
   patch(g,wild?j%3===0?0x405272:0x453123:j%3===0?0x233145:c,5,6,(a,v)=>{
    const angle=k+.397*(a-.5)+v*.057
    const radius=.24+.075*v+.012*sin(PI*a)+.007*cos(j)
    return [sin(angle)*radius,.086-v*(.361+.074*sin(4*j)+.033*sin(a*PI)),.784*cos(angle)*radius]
   })
 }
}
function cowl(b,dye,trim){
 const collar=(u,v)=>{
   const a=TAU*u,h=cos(a-.21),crease=sin(14*v+sin(2*a)*1.32)
   const w=.207-.055*v+.016*sin(PI*v)+.015*crease+.008*sin(3*a+v*2)
   return [w*sin(a),.487+.115*v-.068*Math.max(0,h)**3*(1-.63*v)+.019*sin(2*a+v*1.04),w*.916*cos(a)+.022]
 }
 patch(b,dye,32,14,collar)
 lineAt(b,trim,u=>collar(u,.982),.005,26)
}
// Individual lames overlap at the side seams and slope down towards the sternum.
function lamellae(b,o,plate){
 const base=contour([[-.537,.187,.153],[-.469,.266,.191],[-.377,.288,.217],[-.271,.259,.211],[-.181,.226,.183],[-.11,.212,.172],[-.041,.225,.173]],.88)
 const royal=o.K,rows=royal?3:5
 for(let j=0;j<rows;j++){
   const count=royal?4:14
   for(let i=0;i<count;i++){
     const shape=(u,v)=>{
       const a=TAU*((i+(u-.5)*1.04)/count),chest=Math.max(0,cos(a))
       const y=(royal?.092+.058*j:.088+.084*j)+v*(royal?.074:.102)
          -.039*chest**6+.017*sin(PI*u)*v-.013*cos(TAU*u)*(1-v)
       return base(a,-y,.009+.011*(1-v)+.006*sin(PI*u))
     }
     patch(b,royal?steel:o.E&&((i+j)%3===1)?0x742628:plate,royal?10:4,4,shape)
     if(!royal)patch(b,0x453123,4,1,(u,v)=>shape(u,.01+.083*v))
     else lineAt(b,gilt,u=>shape(u,.037),.004,10)
     if(!royal&&cos(TAU*i/count)>-.21)for(const x of [.28,.72])gem(b,gilt,...shape(x,.29),.0075)
   }
 }
}
function harness(t,p,o){
 const {heavy,elite,hero,mounted,worker,E,K,P,J,c,accent,id}=o
 const plate=E?0x692222:P?gilt:J?0x596573:steel
 const warrior=heavy||elite
 const b=p.chest=pivot(t,0,.057,0)
 const north=id==='huskarl'||id==='berserkr'
 if(north){
   raggedSkirt(t,c,id==='berserkr')
   northernCoat(b,p,o)
 }else{
 layers(t,b,o)
 patch(t,c,48,9,(u,v)=>{
   const a=TAU*u,pleat=v*(.015*sin(a*14)+.008*sin(a*23))
   return [sin(a)*(.208+.095*v+pleat),.146-v*(.391+.031*cos(a*7)),cos(a)*(.169+.075*v+pleat)]
 })
 loft(b,warrior?mail:c,0,0,0,[[-.015,.204,.147],[.114,.186,.149],[.342,.254,.19],[.481,.277,.163],[.522,.236,.153],[.551,.143,.117]],16)
 if(/archer|longbow|ranger|crossbow|chu_ko_nu/.test(id)){
  rangerGear(b,o)
 }else if(K&&warrior){
  lamellae(b,o,plate)
  loft(b,plate,0,0,0,[[.217,.214,.192],[.278,.242,.226],[.374,.271,.236],[.448,.283,.193],[.508,.229,.173],[.546,.151,.117]],20)
  for(const s of [-1,1])for(let i=0;i<3;i++){
   const x=.049*i+.036
   pipe(b,i===0?gilt:light,[[s*x*.31,.239,.21],[s*x,.369,.247-x*x*1.72],[s*x*1.34,.494,.181-x*x*2.83]],.009,.003)
  }
 }else if(E||warrior){
  lamellae(b,o,plate)
 }else{
   for(let i=-1;i<2;i++)pipe(b,i?boot:cord,[[-.224,.216+.12*i,.023],[-.083,.326+.12*i,.179],[.095,.399+.09*i,.17],[.215,.495,.102]],.021,.015)
 }
 }
 band(b,boot,.013,.244,.09,.182)
 band(b,cord,.086,.238,.012,.182)
 block(b,gilt,0,.059,.186,.129,.082,.026)
 block(b,boot,0,.059,.199,.092,.057,.024)
 block(b,gold,.021,.058,.215,.067,.012,.008)
 for(const s of [-1,1]){
  for(let i=0;i<3;i++)gem(b,gold,s*(.092+.048*i),.061,.177-i*.029,.013)
  const pouch=pivot(t,.236*s,-.022,-.021)
  loft(pouch,boot,0,0,0,[[-.088,.057,.079],[-.071,.068,.096],[.045,.06,.098],[.062,.037,.086]],8)
  band(pouch,cord,-.012,.07,.059,.105)
  gem(pouch,gilt,s*.068,-.017,.02,.018)
  if(J&&!worker&&!north)for(let i=0;i<18;i++){
   const u=i*.76
   pipe(b,i%3===0?0x89766a:0x544238,[[s*(.07+.19*(i/18)),.528,-.015],[s*(.114+.16*(i/18)),.553,.139*sin(u)],[s*(.141+.21*(i/18)),.389+.044*cos(i),.247*sin(u)]],.048,.002,5)
  }
  if(!worker&&!north){gem(b,gilt,.198*s,.469,.145,.05);gem(b,c,.2*s,.47,.176,.025)}
 }
 if(!north)cowl(b,c,accent)
 if(!worker&&id!=='berserkr'){
   // Continuous folds, pinned to shoulders and weighted down to the moving hem.
   const cape=p.cape=pivot(b,0,.417,-.18)
   const tip=p.hem=pivot(cape,0,-.469,-.188)
   const cloth=E&&!hero?.84:hero?1.32:mounted?1.13:1.04
   const point=(u,v)=>{
    const x=2*u-1,q=.037*sin(u*31+.55*v)+.017*sin(u*52+v)
    return [x*(.233+.132*sin(v*1.88)+.029*v),.092-v*cloth+(.021*cos(u*18)+.067*x*x)*v*v,-.061-.126*sin(v*1.96)-v*v*(mounted?.69:.157)+q+.094*x*x]
   }
   for(const [a,d,col] of [[0,.021,gilt],[.021,.055,c],[.055,.066,accent],[.066,.934,c],[.934,.945,accent],[.945,.979,c],[.979,1,gilt]])
    for(const [u,v,tone] of [[0,.9,col],[.9,.916,accent],[.916,.965,col],[.965,1,gilt]])
     patch(cape,tone,d-a>.1?32:2,v-u>.6?10:1,(i,j)=>point(a+i*(d-a),u+j*(v-u)))
   // Curved crest embroidered directly on the cloth.
   const emblem=(x,y,w,h,tint=accent)=>patch(cape,tint,10,3,(u,v)=>{
     const q=point(.5+x+(u-.5)*w,y+v*h);q[2]-=.009;return q
   })
   if(K){emblem(0,.277,.065,.37);emblem(0,.363,.36,.056);emblem(0,.62,.139,.032);emblem(0,.263,.14,.037)}
   if(J||P||E)for(let j=0;j<(P?8:E?6:3);j++)patch(cape,accent,2,9,(u,v)=>{
     const a=TAU*j/(P?8:E?6:3),q=point(.5+(.04+.159*v)*sin(a)+.045*(u-.5)*cos(a),.413+(.03+.135*v)*cos(a)-.036*(u-.5)*sin(a));q[2]-=.012;return q
   })
   cape.flex=tip
 }
 bust(b,p,o)
}
// A section is [distance down the local axis, half width, half depth, forward, lateral].
// Interpolate along the limb, welding the rings. Use the same evaluator to fit armour.
function contour(rows,power=1,sculpt){
 const signed=x=>Math.sign(x)*Math.abs(x)**power
 return (a,d,extra=0)=>{
  let i=0
  while(i<rows.length-2&&rows[i+1][0]<d)i++
  const b=rows[i],c=rows[i+1],l=rows[i-1]||b,r=rows[i+2]||c
  const gap=c[0]-b[0],t=T.MathUtils.clamp((d-b[0])/gap,0,1),k=1-t
  const sample=j=>{
    const B=b[j]||0,C=c[j]||0
    return B*k*k*(1+2*t)+C*t*t*(1+2*k)+gap*k*t*(k*(C-(l[j]||0))/(c[0]-l[0])-t*((r[j]||0)-B)/(r[0]-b[0]))
  }
  const u=sin(a),v=cos(a),off=sculpt?.(a,d,u,v)||[0,0,0]
  return [sample(4)+signed(u)*(sample(1)+extra+off[0]),-d+off[1],sample(3)+signed(v)*(sample(2)+extra+off[2])]
 }
}
function section(g,col,at,levels,n=16){
 const verts=[],ix=[]
 for(const [j,d] of levels.entries())for(let i=0;i<n;i++){
   const k=j*n+i,l=j*n+(i+1)%n
   verts.push(...at(i*TAU/n,d))
   if(j)ix.push(k-n,k,l-n,l-n,k,l)
 }
 const k=(levels.length-1)*n
 for(let i=1;i<n-1;i++)ix.push(0,i,i+1,k,k+i+1,k+i)
 skin(g,col,verts,ix)
}
function span(parent,end,cut,zone){
 parent.deforms=end.deforms=true
 const g=pivot(parent)
 const middle=pivot(parent,0,-cut,0)
 middle.deforms=true
 g.span={end,middle,cut,zone}
 return g
}
function lineAt(g,c,at,r=.005,n=9,to=r){
 pipe(g,c,Array.from({length:n},(_,i)=>at(i/(n-1))),r,to,5)
}
const bell=(d,width)=>Math.exp(-((d/width)**2))
function glove(hand,s,armoured){
 const leather=0x453123
 const palm=contour([[-.077,.034,.031,-.018,.006*s],[-.045,.056,.055,0,.006*s],[.019,.051,.056,0,.01*s],[.052,.044,.047,-.004],[.069,.029,.035,-.011]],.73)
 section(hand,leather,palm,[-.077,-.054,-.032,0,.035,.052,.069],10)
 for(let j=0;j<4;j++){
   const h=.042-j*.027,q=1-.09*Math.max(j-1,0)
   const arc=[[s*.035,h,.031],[s*.011,h+.003,.055*q],[-s*.026,h,.056*q],[-s*.05,h-.003,.031],[-s*.044,h-.009,.005]]
   pipe(hand,armoured?0x636b71:0x754733,arc,.016*q,.012*q)
   if(armoured)pipe(hand,steel,arc.slice(1,3),.015,.014,5)
 }
 pipe(hand,boot,[[s*.003,.036,-.039],[-s*.043,.059,-.023],[-s*.059,.042,.016],[-s*.053,.014,.026]],.029,.016)
 if(armoured)patch(hand,steel,8,6,(u,v)=>palm(s*(.55+2*u),-.065+v*(.112+.015*sin(PI*u)),.005))
}
function armSkin(arm,elbow,s,o){
 const {id,heavy,c,E,elite}=o,nude=id==='berserkr',guard=id==='huskarl'
 const g=span(arm,elbow,.319,.104)
 const at=contour([
  [-.092,.029,.041,-.007,-.045*s],[-.065,.077,.081,-.009,-.026*s],[-.018,.102,.107,-.003,-.012*s],
  [.041,.102,.11,.001,-.004*s],[.105,.084,.093,.003,-.001*s],[.166,.089,.099,.011,-.006*s],
  [.213,.081,.092,.012,-.009*s],[.269,.071,.076,.003,-.004*s],[.305,.067,.071,-.009],
  [.33,.067,.067,-.008,.003*s],[.389,.074,.081,.004,.008*s],[.425,.072,.077,.008,.006*s],
  [.487,.065,.069,.004],[.561,.049,.054,0,-.002*s],[.604,.045,.048],[.649,.042,.041]],.94,(a,d,x,z)=>{
    const flex=sin(3*a+9*d*s)
    if(nude){
      const ridge=bell(d-.145-.05*s*x,.104)*.006*flex
      const hollow=bell(d-.122-.047*s*x,.016)*.009
      return [ridge-hollow,0,ridge-hollow+.006*bell(d-.184,.06)*Math.max(0,z)]
    }
    const fold=sin(85*d+2.6*x*s+z)*.006+sin(138*d+3.1*z)*.004+sin(5*a+11*d)*.004
    const bulk=(.013+fold*bell(d-.213,.151))*(1-T.MathUtils.smoothstep(d,.32,.41))
    return [bulk,-.008*x*bell(d,.079)*s,bulk]
  })
 const samples=[-.092,-.069,-.041,-.018,.018,.052,.078,.099,.116,.133,.151,.17,.188,.207,.226,.245,.263,.281,.298,.317,.336,.356,.381,.408,.442,.492,.552,.602,.642]
 section(g,nude?0xc18865:heavy||guard?mail:c,at,samples)
 // A cut leather panel flares over the outside of the elbow and tapers at the wrist.
 const plate=heavy&&!nude,metal=E?0x692222:0x636b71
 const panel=(u,v,lift=0)=>{
   const a=TAU*(u-.25),lobe=.5+.5*cos(a-1.19*s)
   const top=.421-.081*lobe**2+.009*sin(2*a)
   const d=top*(1-v)+v*(.582+.037*lobe)
   return at(a,d,.008+lift+.009*lobe+.008*Math.max(0,cos(5*a))**8*(plate?1:.1))
 }
 patch(g,plate?metal:boot,24,9,panel)
 for(const edge of [0,1])lineAt(g,plate?gilt:cord,u=>panel(u,edge,.001),.004,17)
 for(const dir of [-1,1]){
   const u=.25+s*.25+dir*.134
   lineAt(g,plate?steel:0x754733,v=>panel(u+.038*s*(v-.5),v,.002),.007,7,.003)
 }
 if(!plate)for(const dir of [-1,1]){
   const seam=(u,v)=>panel(.25+.25*s+dir*.058*(1-2*u),.094+v*.78,.006)
   for(let j=0;j<3;j++)lineAt(g,cord,u=>seam(u,(j+u)/3),.0035,4)
 }
 if(nude){
   // A diagonal woad mark follows the deltoid.
   for(const shift of [0,.032])patch(g,0x233145,18,3,(u,v)=>{
     const a=s*(u*3.89-.45)
     return at(a,.065+.067*sin(u*PI)+shift+.019*v*sin(PI*u),.0025)
   })
 }
 const pad=arm.pad=pivot(arm.parent,.268*s,.448,0)
 if((heavy||E||elite)&&!guard&&!nude){
   for(let j=0;j<2;j++){
    const shell=(u,v)=>{
     const a=(u-.5)*(4.12-.56*v),f=cos(a),w=.148-.019*j
     const flare=.34+.69*Math.sin((.08+.92*v)*PI*.58)
     return [s*(.015+.05*j+w*flare*f),.106-.079*j-.151*v-.058*v*f**4-.017*(1-f),.174*flare*sin(a)]
    }
    patch(pad,j?metal:E?0x742628:steel,20,7,shell)
    lineAt(pad,gilt,u=>shell(u,1),.008,13)
    for(const k of [.1,.28,.5,.72,.9])gem(pad,gilt,...shell(k,.834),.011)
   }
 }else if(!nude&&!guard){
   if(/archer|longbow|ranger|crossbow|chu_ko_nu/.test(id)){
     const shoulder=(u,v)=>{
       const a=s*(u*3.87-.32)
       return at(a,-.049+v*(.134+.081*sin(PI*u)),.007+.005*sin(4*PI*u)**2)
     }
     patch(g,0x453123,20,10,shoulder)
     lineAt(g,cord,u=>shoulder(u,.962),.005,13)
     for(const u of [.119,.353,.612,.855]){
       lineAt(g,0x754733,v=>shoulder(u,v),.006,9)
       gem(g,gilt,...shoulder(u,.81),.009)
     }
   }
   const seam=u=>at(3.55*u*s-.12,.105+.06*sin(PI*u),.003)
   lineAt(g,boot,seam,.006,13)
 }
}
function legSkin(leg,shin,foot,s,o){
 const {heavy,E,J,mounted,id}=o
 const g=span(leg,shin,.432,.096),metal=E?0x742628:0x636b71
 const at=contour([[-.055,.084,.085],[.059,.114,.139,.009],[.158,.106,.133,.008],[.271,.09,.116,.005,.005*s],
 [.348,.084,.096,.008],[.389,.074,.084,.014],[.428,.077,.086,.02],[.473,.071,.077,.009],
 [.51,.073,.081,-.008],[.581,.082,.096,-.022,-.003*s],[.638,.076,.087,-.023,-.005*s],
 [.706,.056,.069,-.019],[.774,.048,.061,-.017],[.819,.054,.062,-.01],[.873,.056,.061]],.91,(a,d,x,z)=>{
   const crease=(.006*sin(83*d+3*s*x)+.003*sin(133*d+4*z))*bell(d-.292,.084)
   const cap=.013*bell(d-.423,.048)*Math.max(0,z)**6
   const tendon=.007*cos(3*a)*bell(d-.687,.123)
   return [crease+tendon,0,crease+cap+tendon]
 })
 section(g,heavy?mail:0x453123,at,[-.055,.04,.143,.212,.244,.268,.287,.308,.326,.344,.362,.38,.4,.426,.448,.467,.49,.517,.552,.594,.634,.683,.736,.784,.833,.873])
 const bootAt=(u,v,h=0)=>{
   const a=TAU*u,d=(.56-.036*cos(a+s*.7))*(1-v)+v*.878
   return at(a,d,.008+h+.006*sin(98*d+3*cos(a))*bell(d-.789,.052))
 }
 patch(g,boot,16,16,bootAt)
 if(heavy){
   const greave=(u,v)=>{
     const a=(u-.5)*(3.76-.67*v)
     const d=(.508-.058*cos(a))*(1-v)+v*(.8+.031*cos(a))
     return at(a,d,.014+.021*Math.max(0,cos(a))**12)
   }
   patch(g,metal,16,9,greave)
   for(const u of [0,1])lineAt(g,gilt,v=>greave(u,v),.006,7,.003)
   const cap=(u,v)=>{
     const a=(u-.5)*(2.12+.92*sin(v*PI)),h=cos(a)
     return at(a,.406-.054*h+v*(.048+.102*h),.021+.025*sin(v*PI)*Math.max(0,h)+.009*Math.max(0,h)**10)
   }
   patch(g,steel,16,8,cap)
   for(const v of [0,1])lineAt(g,gilt,u=>cap(u,v),.005,11)
   for(const u of [.097,.903])gem(g,gilt,...cap(u,.52),.013)
 }else{
   // One helical puttee, wound over the shaped calf.
   const wrap=(u,v)=>{
     const a=TAU*(u*3.35+.12)*s
     const d=.506+.223*u+.065*v+.014*cos(a+.43)
     return at(a,d,.014+.006*v+.003*sin(a*3+v))
   }
   patch(g,J?0x6b3931:0x453123,54,4,wrap)
   lineAt(g,J?0x754733:cord,u=>wrap(u,1),.004,38)
   lineAt(g,boot,u=>at(s*(u*4.77-.54),.552+u*.181,.025),.012,13,.009)
 }
 const shoe=contour([[-.095,.055,.067,-.007],[-.033,.061,.084,.006],[.004,.068,.107,.026],[.033,.075,.142,.058,-.005*s],
 [.053,.078,.152,.066,-.009*s],[.079,.077,.153,.065,-.009*s],[.082,.08,.157,.066,-.009*s],[.098,.08,.157,.066,-.009*s]],.77,(a,d,x,z)=>{
  return [.007*z,.014*bell(z+.23,.36)*bell(d-.093,.031)+.014*Math.max(0,z)**6,0]
 })
 section(foot,0x453123,shoe,[-.095,-.054,-.032,-.01,.012,.026,.039,.053,.069,.081])
 section(foot,coal,shoe,[.079,.082,.098])
 if(heavy&&!J){
   patch(foot,metal,14,6,(u,v)=>shoe((u-.5)*2.5,.018+.058*v,.004))
 }else lineAt(foot,boot,u=>shoe((u-.5)*PI,-.027+.041*sin(u*PI),.003),.008)
 if(mounted)hoop(foot,gilt,0,-.025,.054,.112,.013,0,PI/2)
}
function limbs(t,p,o){
 p.feet=[];p.arms=[]
 for(const s of [-1,1]){
   const leg=pivot(t,s*(o.mounted?.317:.122),0,0),shin=pivot(leg,0,-.432,0),foot=pivot(shin,0,-.432,0)
   p.feet.push({s,leg,shin,foot})
   legSkin(leg,shin,foot,s,o)
   const arm=pivot(p.chest,.279*s,.424,0),elbow=pivot(arm,0,-.319,0),hand=pivot(elbow,0,-.326,0)
   p.arms.push({s,arm,elbow,hand})
   armSkin(arm,elbow,s,o)
   glove(hand,s,o.heavy&&o.id!=='berserkr')
 }
}

function animalLeg(leg,knee,paw,f,s,fur,kind){
 const dog=kind==='hound',ele=kind==='elephant'
 const g=span(leg,knee,.561,.124)
 const body=ele?
 [[-.21,.189,.211],[.038,.213,.241],[.238,.197,.224],[.39,.171,.194,-.026*f],[.53,.152,.172,.003],[.576,.16,.172],[.68,.145,.154],[.82,.129,.143,-.011],[.941,.147,.152],[1.056,.157,.17]]:
 [[-.212,.084,.093,.017],[-.103,.139,.174,.017],[.02,.16,.199],[.13,.157,.193,-.039*f],[.25,.126,.159,-.071*f],[.354,.092,.127,-.069*f],
 [.421,.066,.094,-.046*f],[.483,.059,.077,-.012*f],[.54,.069,.077,.006*f],[.571,.066,.075],[.621,.054,.064,-.007],[.693,.043,.058,-.017],
 [.826,.04,.05,-.023],[.905,.052,.059,-.023],[.949,.057,.062,-.017],[1.018,.046,.054,.007],[1.061,.05,.058,.018]]
 const at=contour(body,.9,(a,d,x,z)=>{
   const haunch=bell(d-.22,.19)*(.012*sin(3*a+5*d*s)+.007*cos(a*4-7*d))
   const ridge=bell(d-.772,.155)*.005*sin(a*3)
   const pad=ele?.007*sin(52*d+3*x)*bell(d-.524,.23):0
   return [haunch+pad+ridge,0,haunch+pad-.004*bell(d-.741,.11)*sin(a*4)]
 })
 const levels=body.map(b=>b[0])
 if(ele)levels.push(.31,.44,.49,.59,.63,.74)
 section(g,fur,at,levels.sort((a,b)=>a-b),14)
 if(!ele&&!dog&&f*s>0){
   patch(g,0xd7c9ae,16,8,(u,v)=>at(u*TAU,.833+.025*sin(8*u)+.015*cos(19*u)+v*.208,.002))
 }
 const w=ele?.171:dog?.096:.082
 const hoof=contour([[-.064,.54*w,.65*w,-.006],[-.031,.76*w,.86*w,.005],[.009,.879*w,1.076*w,.022],
 [.045,.978*w,1.21*w,.041],[.074,w,1.29*w,.046],[.083,.98*w,1.26*w,.046]],.78,(a,d,x,z)=>[.009*z,Math.max(0,z)**5*.01,dog?.012*cos(7*a):0])
 section(paw,ele?fur:coal,hoof,[-.064,-.032,-.01,.016,.045,.066,.074,.083],12)
 if(ele||dog)for(const j of [-1,0,1])patch(paw,ele?0xa29887:0x211c1c,5,4,(u,v)=>hoof(.64*(j+u-.5),.016+.031*(2*u-1)**2+.036*v,.006))
}
function charger(body,p,o,coat){
 const {id,c,heavy,hero,accent}=o
 const hide=coat, mane=0x21181a,camel=id==='camel_rider'||id==='pack_camel',ele=id==='war_elephant'
 const m=p.mount=pivot(body)
 p.beast=ele?'elephant':camel?'camel':'horse'
 if(ele)m.scale.set(1.63,1.56,1.57)
 const fur=ele?0x77716d:camel?0xad7844:hide
 const back=pivot(m,0,1.087,0);back.rotation.x=PI/2
 const barrel=contour([[-.969,.117,.127,-.052],[-.854,.281,.279,-.046],[-.622,.333,.401,-.041],[-.389,.385,.417,.016],[0,.37,.398,.026],[.409,.34,.363,-.034],[.686,.369,.406,-.067],[.927,.266,.271,-.11],[1.025,.091,.119,-.143]],.97,(a,d,x,z)=>[.009*sin(3*a+5*d),0,.017*cos(3*a)])
 section(back,fur,barrel,[-.969,-.921,-.854,-.728,-.622,-.518,-.389,-.223,0,.222,.409,.55,.686,.846,.927,.986,1.025],20)
 const neck=p.neck=pivot(m,0,1.161,.584)
 const nape=contour([[-.919,.108,.122,.501],[-.769,.152,.19,.407],[-.51,.21,.312,.227],[-.23,.283,.38,.081],[.163,.28,.318]],.96,(a,d,x,z)=>{
   const bulk=.022*cos(4*a+2.6*d)*bell(d+.45,.29)
   return [bulk,-.017*cos(a*3),bulk]
 })
 section(neck,fur,nape,[-.919,-.85,-.769,-.692,-.616,-.51,-.412,-.321,-.23,-.14,-.042,.056,.163],22)
 const h=p.muzzle=pivot(neck,0,.814,.511)
 const skull=contour([[-.158,.085,.097,.012],[-.104,.16,.149,.061],[-.018,.185,.207,.11],[.094,.18,.229,.145],[.149,.171,.218,.193],[.222,.143,.202,.253],[.3,.12,.166,.345],[.37,.118,.141,.409],[.436,.132,.126,.461],[.472,.124,.091,.483],[.513,.093,.076,.49],[.534,.058,.043,.494]],.87,(a,d,x,z)=>{
   const cheek=.015*cos(3*a)*bell(d-.142,.09)
   return [cheek,.012*z,cheek+.011*bell(d-.424,.08)*sin(3*a)**2]
 })
 section(h,fur,skull,[-.158,-.124,-.082,-.034,.018,.062,.105,.148,.188,.225,.261,.29,.327,.353,.389,.419],20)
 section(h,ele?fur:0x493736,skull,[.417,.431,.451,.474,.496,.516,.534],20)
 if(!ele)for(const s of [-1,1]){
   lineAt(h,ink,u=>skull(s*u*2.35,.49-.068*u**2,.003),.005,9,.008)
   lineAt(h,fur,u=>skull(s*(1.17+.54*u),.05+.225*u,.002),.016,6,.005)
 }
 if(!ele)for(let i=0;i<11;i++){
   let y=i*.078,z=.567*y-.242
   pipe(neck,mane,[[0,y+.151,z+.076],[0,y+.144,z-.047],[.068,y+.026,z-.168],[.122,y-.135,z-.127]],.067,.006,5)
 }
 if(heavy&&!camel&&!ele){
  patch(neck,mail,24,12,(u,v)=>nape(TAU*u,-.141-.654*v,.014))
  for(const s of [-1,1])for(let i=0;i<5;i++){
    const scale=(u,v)=>{
      const a=s*(.084+u*2.343+.054*sin(v*PI))
      const d=-.143-.112*i-.151*v-.148*u+.111*sin(PI*u)**3*(1-.536*v)
      return nape(a,d,.024+.017*(1-v)+.007*sin(u*PI))
    }
    patch(neck,i%2?0x636b71:steel,18,6,scale)
    lineAt(neck,gilt,u=>scale(u,0),.007,14)
    for(const u of [.173,.469,.791])gem(neck,gilt,...scale(u,.197),.011)
  }
  for(const s of [-1,1])lineAt(neck,boot,u=>nape(.071*s,-.133-.621*u,.036),.017,12)
  patch(h,steel,16,8,(u,v)=>{
   const a=(u-.5)*(2.13-.68*v)
   return [(.225-.044*v)*sin(a),.101-.427*v,.112+.286*v+(.179-.053*v)*cos(a)]
  })
  pipe(h,gilt,[[0,.121,.263],[0,.022,.337],[0,-.101,.397],[0,-.308,.526]],.025,.012)
  gem(h,gold,0,.031,.346,.043)
 }
 for(const s of [-1,1]){
  oval(h,ink,s*.168,.001,.169,.038,.033,.049)
  gem(h,cream,s*.197,.011,.183,.009)
  const nostril=(u,v)=>{
    const a=TAU*u,t=s*(.863+.241*v*sin(a)+.082*cos(a)),d=.421+.037*v*cos(a)
    return skull(t,d,.003+.008*v**3)
  }
  patch(h,ink,14,4,nostril)
  lineAt(h,0x493736,u=>nostril(u,1),.008,13,.004)
  if(ele){
   patch(h,fur,15,12,(u,v)=>{
     const x=.063+u*(.39-.199*v)*(.64+.36*sin(PI*v))
     return [s*x,.126-.643*v+.082*sin(u*6+v),.04-.251*u+.052*sin(5*u+3*v)-.047*v]
   })
   pipe(h,cream,[[s*.116,-.298,.317],[s*.233,-.553,.718],[s*.287,-.488,1.122],[s*.314,-.291,1.36]],.077,.002,9)
  }else{
   const ear=pivot(h,s*.097,.112,.022)
   loft(ear,fur,0,0,0,[[0,.036,.048],[.096,.059,.046,-.024,s*.022],[.224,.004,.006,-.065,s*.069]],8)
   oval(ear,boot,s*.026,.092,.008,.027,.077,.022,-.28,-s*.246)
   ;(p.ears??=[]).push([ear,s])
   pipe(h,boot,[[s*.127,.156,-.023],[s*.19,.003,.075],[s*.169,-.264,.367],[s*.151,-.39,.419]],.022)
   pipe(h,boot,[[s*.126,-.427,.326],[s*.16,-.311,.439],[s*.107,-.259,.529],[0,-.25,.53]],.024)
   hoop(h,gilt,s*.161,-.372,.398,.066,.013,0,PI/2)
   for(let j=0;j<4;j++)gem(h,gilt,s*.192,-.068*j,.065+.069*j,.019)
   pipe(m,boot,[[s*.164,1.607,1.49],[s*.265,1.538,1.056],[s*.338,1.648,.646],[s*.299,1.834,.326]],.013)
  }
  for(const f of [-1,1]){
    const leg=pivot(m,s*.206,1.114,f*.633),knee=pivot(leg,0,-.561,0),paw=pivot(knee,0,-.478,0)
    p.legs.push([leg,f,s,knee,paw])
    animalLeg(leg,knee,paw,f,s,fur,p.beast)
  }
  if(!ele&&!camel){
   const cloth=pivot(m,s*.339,1.424,0)
   ;(p.flanks??=[]).push([cloth,s])
   const shape=(u,v)=>{
    const z=(u-.5)*2.035,q=Math.abs(z)
    const end=.642+.23*q**4+.059*sin(13*u)**2
    const x=(.409+.072*v+.019*sin(39*u+v))*(1-.69*q**6)
    return [s*(x-.339),.04*cos(z*4)-v*(1.424-end),z]
   }
   for(const [a,b,tint] of [[0,.058,gilt],[.058,.84,c],[.84,.858,cream],[.858,.947,c],[.947,1,gilt]])patch(cloth,tint,42,b-a>.3?8:1,(u,v)=>shape(u,a+(b-a)*v))
   for(const z of [.208,.792]){
    for(const [w,h,y] of (o.K?[[.023,.419,.27],[.096,.059,.353],[.051,.032,.265],[.047,.031,.672]]:[]))patch(cloth,accent,7,4,(u,v)=>{
      const q=shape(z+w*(u-.5),y+h*v);q[0]+=.009*s;return q
    })
    for(let i=0;i<12;i++){
      const a=i/12*TAU
      patch(cloth,o.K?gilt:accent,2,4,(u,v)=>{
       const q=shape(z+(.05+.031*v)*sin(a)+(u-.5)*.022*cos(a)*sin(PI*v),.472+(.184+.095*v)*cos(a)-(u-.5)*.071*sin(a)*sin(PI*v))
       q[0]+=.009*s;return q
      })
    }
    for(let i=0;i<5;i++){
      const q=shape(z+.048*(i-2),.129);gem(cloth,gilt,...q,.024)
    }
   }
  }else{
   block(m,c,s*.411,1.182,-.132,.224,.437,.791)
   for(let j=0;j<3;j++)block(m,gilt,s*.412,1.041+j*.146,-.132,.239,.028,.805)
  }
 }
 if(ele){
   p.trunk=pivot(h,0,-.344,.423)
   pipe(p.trunk,fur,[[0,0,0],[0,-.366,.169],[0,-.774,.125],[0,-1.02,.339],[0,-.972,.567]],.148,.06,10)
 }
 const tail=p.tail=pivot(m,0,1.376,-.879)
 for(let i=-3;i<=3;i++)pipe(tail,mane,[[0,0,0],[.016*i,-.232,-.164],[.031*i,-.631,-.231],[.022*i,-1.113+.059*i,-.317+.053*sin(i)]],.048,.002,5)
 oval(m,boot,0,1.431,-.047,.445,.11,.448)
 return ele?2.36:1.482
}

function arms(p,o){
 const {id,K,J,P,E,worker,hero,heavy,elite,mounted,c,accent}=o
 const bow=/archer|longbow|ranger/.test(id),cross=/crossbow|chu_ko_nu/.test(id)
 const spear=/spear|pikeman|bondir|conscript|lancer|camel_rider|heavy_knight|iron_guard|levy$|marshal|satrap|mandarin|warrior_monk/.test(id)
 const staff=/priest|volva|djinn|chaplain/.test(id)
 const axe=worker||J&&!/seaxman|valkyrie/.test(id)
 const w=p.weapon=pivot(id==='huskarl'?p.torso:p.arms[1].hand)
 if(id==='huskarl'||id==='berserkr'){
   p.style=id==='huskarl'?'dane':'twin'
   dane(w,id==='huskarl')
   if(id==='berserkr')dane(p.offhand=pivot(p.arms[0].hand),false)
   return
 }
 p.style=bow?'bow':cross?'cross':staff?'staff':spear?'spear':id==='slinger'?'sling':axe?'axe':'blade'
 if(spear||staff){
  const l=id==='pikeman'?2.98:mounted?2.54:staff?1.16:1.55
  rod(w,brown,[0,-.741,0],[0,l,0],.028,.021)
  rod(w,boot,[0,-.739,0],[0,-.52,0],.037,.028)
  rod(w,gilt,[0,-.87,0],[0,-.731,0],.002,.04)
  if(mounted)rod(w,c,[0,.15,0],[0,l*.76,0],.074,.028,12)
  for(const y of [-.54,-.14,.134,l-.154,l-.066])band(w,gold,y,.038,.03,.038)
  if(staff){
   hoop(w,gilt,0,l+.134,0,.137,.018)
   for(let j=0;j<8;j++)rod(w,gold,[.12*sin(j*PI/4),l+.134+.12*cos(j*PI/4),0],[.197*sin(j*PI/4),l+.134+.197*cos(j*PI/4),0],.031,0)
   gem(w,id==='fire_priest'?0xf56221:0x58d2cc,0,l+.134,0,.082)
  }else if(id==='fire_lancer'){
   rod(w,0x985e29,[0,.36,.065],[0,l,.065],.074,.096,14)
   for(let i=0;i<5;i++)band(w,gilt,.46+i*.259,.099,.042,.098,.065)
   band(w,ink,l,.077,.016,.076,.065)
  }else{
   loft(w,light,0,l,0,[[-.055,.031,.03],[.058,.039,.037],[.115,.08,.026],[.425,.002,.003]],4)
   rod(w,steel,[0,l,0],[0,l+.414,0],.039,.002,5)
   if(elite||hero||mounted){
    const pennant=p.pennant=pivot(w,0,l-.094,0)
    patch(pennant,c,11,5,(u,v)=>[.048*sin(8*u),-u*.48-(v*.24)*(1-.46*u+u*u*.35),-u*.38*(1-.36*sin(v*PI))])
   }
  }
 }else if(bow||cross){
   const h=p.span=cross?.47:id==='longbowman'?.841:.636
   for(const s of [-1,1]){
    const limb=pivot(w)
    pipe(limb,brown,[[0,0,0],[0,.44*s*h,-.011],[0,.86*s*h,-.164],[0,h*s,-.203]],.033,.013)
    pipe(limb,gilt,[[0,.761*s*h,-.124],[0,.91*s*h,-.193],[0,h*s,-.203]],.02,.009)
    const thread=pivot(w,0,h*s,-.203)
    rod(thread,linen,[0,0,0],[0,1,0],.004)
    ;(p.strings??=[]).push([thread,s,limb])
   }
   if(cross){block(w,brown,0,0,-.189,.079,.102,1.016);if(E)block(w,boot,.114,0,.12,.17,.17,.34)}
   const arrow=p.arrow=pivot(w,.03,0,-.203)
   rod(arrow,cord,[0,0,0],[0,0,.86],.009)
   rod(arrow,steel,[0,0,.841],[0,0,.948],.026,.001,4)
   for(let j=0;j<3;j++)block(arrow,linen,0,0,.077,.061,.006,.118,0,0,j*PI/3)
   const quiver=pivot(p.chest,-.161,.142,-.281);quiver.rotation.z=.408
   const caseAt=contour([[-.521,.096,.089],[-.438,.087,.082],[-.153,.067,.058],[-.019,.063,.06],[.014,.042,.044]],.71,(a,d)=>[.003*sin(4*a),.048*cos(a)*bell(d+.49,.18),0])
   section(quiver,boot,caseAt,[-.521,-.479,-.438,-.342,-.21,-.153,-.019,.014])
   for(const a of [-.78,.78,2.36,3.92])lineAt(quiver,cord,v=>caseAt(a,-v*.508,.002),.004,7)
   patch(quiver,gilt,18,3,(u,v)=>caseAt(u*TAU,-.51+.023*v,.004))
   for(let j=0;j<7;j++){
    const x=.053*sin(j*.91),z=.055*cos(j*.91),h=.67+.059*cos(j*3.48)
    rod(quiver,cord,[x,.45,z],[x*1.6,h,z*1.6],.009)
    for(let i=0;i<3;i++)patch(quiver,j%3?linen:c,2,4,(u,v)=>{
      const w=u*(.008+.017*v),a=i*TAU/3+.7*j+.26*v
      return [x*1.6+w*cos(a),h-.072+.125*v+.031*u,z*1.6+w*sin(a)]
    })
   }
 }else if(axe){
  const h=elite?.861:.69
  rod(w,brown,[0,-.264,0],[0,h,0],.031,.025)
  for(let j=0;j<5;j++)band(w,cord,-.22+j*.077,.035,.025,.035)
  block(w,mail,0,h-.052,0,.105,.148,.161)
  for(const s of [-1,1])for(const [a,b,col] of [[0,.81,steel],[.81,1,light]])
    patch(w,col,5,8,(u,v)=>{
     const q=a+u*(b-a)
     return [s*(.047-.046*q),h-.141+.166*v+q*q*(v*.226-.16),.062+q*(.232-.056*(v-.5)**2)]
    })
  gem(w,gilt,.052,h-.061,0,.039)
 }else if(id==='slinger'){
   pipe(w,cord,[[0,0,0],[0,.32,.045],[0,.584,0],[0,.32,-.045],[0,0,0]],.01)
   oval(w,boot,0,.593,0,.055,.094,.069)
 }else{
  const l=/ninja|assassin|seaxman/.test(id)?.528:1.055
  rod(w,boot,[0,-.208,0],[0,.14,0],.033)
  gem(w,gold,0,-.232,0,.055)
  pipe(w,gilt,[[-.176,.176,0],[-.091,.139,0],[0,.147,0],[.091,.139,0],[.176,.176,0]],.023)
  loft(w,light,0,0,0,[[.146,.053,.019],[l*.75,.043,.015,E?.05:0],[l*.91,.038,.011,E?.085:0],[l,.001,.001,E?.119:0]],4)
  rod(w,steel,[0,.144,0],[0,l*.78,E?.048:0],.021,.009)
 }
 if(!bow&&!cross&&!worker&&!E&&!staff&&!/slinger|seaxman|assassin|berserkr|axe_thrower/.test(id)){
   const sh=p.shield=pivot(p.arms[0].hand,-.083,0,.013)
  if(K){

   sh.scale.setScalar(mounted?.804:.862)
   const contour=[[-.367,.323],[-.184,.366],[0,.395],[.184,.366],[.367,.323],[.348,.023],[.257,-.235],[.142,-.415],[0,-.55],[-.142,-.415],[-.257,-.235],[-.348,.023]]
   const edge=([x,y],s,z=0)=>[x*s,y*s,.14-.56*x*x*s*s+z]
   for(let i=0;i<contour.length;i++){
    const a=contour[i],b=contour[(i+1)%contour.length]
    for(const [lo,hi,col,z1,z2] of [[0,.77,c,0,0],[.77,.794,gilt,0,0],[.794,.954,c,0,0],[.954,.985,gilt,0,.013],[.985,1.055,deep,.013,.01],[1.055,1.081,gilt,.01,0],[1.081,1.081,boot,0,-.043],[1.081,0,brown,-.043,-.043]]){
      skin(sh,col,[...edge(a,lo,z1),...edge(b,lo,z1),...edge(a,hi,z2),...edge(b,hi,z2)],[0,2,3,0,3,1])
    }
    for(let k=0;k<2;k++){
     let q=edge([T.MathUtils.lerp(a[0],b[0],k*.5),T.MathUtils.lerp(a[1],b[1],k*.5)],.874)
     gem(sh,gold,...q,.013)
    }
   }
   for(let j=-1;j<2;j++){
    const x=j*.112,y=j===0?.104:.054
    block(sh,gilt,x,y,.164-.53*x*x,.119,.205,.018,0,x)
    block(sh,linen,x,y,.174-.53*x*x,.106,.192,.019,0,x)
    block(sh,ink,x,y+.035,.185-.53*x*x,.021,.057,.015,0,x)
    for(const k of [-1,0,1])block(sh,linen,x+k*.041,y+.123,.17-.53*x*x,.025,.048,.022,0,x)
   }
   oval(sh,boot,0,.015,.194,.04,.055,.011)
   for(const s of [-1,1]){
    pipe(sh,gilt,[[s*.212,.164,.125],[s*.227,.021,.13],[s*.158,-.157,.143],[0,-.362,.148]],.012,.004)
    for(let j=0;j<5;j++)oval(sh,linen,s*(.201-.031*j),-.107-j*.045,.155,.018,.042,.008,0,-s*.925)
   }
   gem(sh,gold,0,-.133,.176,.04)
   gem(sh,0x217577,0,-.133,.197,.025)
 }else{
   rod(sh,boot,[0,0,-.049],[0,0,.057],.413,.413,18)
   rod(sh,c,[0,0,.058],[0,0,.072],.372,.372,18)
   sh.scale.setScalar(mounted?.832:1)
   hoop(sh,gilt,0,0,.085,.319,.009)
   hoop(sh,gilt,0,0,.085,.133,.011)
   for(let j=0;j<24;j++)gem(sh,gold,.351*cos(j*PI/12),.351*sin(j*PI/12),.077,.014)
   for(let j=0;j<8;j++){
    const a=j*PI/4
    for(const s of [-1,1])pipe(sh,s===1?gilt:linen,Array.from({length:6},(_,k)=>{
     let r=.125+k*.038,theta=a+.29*s*sin(k*.628)
     return [r*cos(theta),r*sin(theta),.087]
    }),.011,.006,4)
    if(!P)continue
    block(sh,j%2?gold:cream,.223*Math.cos(a),.223*Math.sin(a),.081,.241,.033,.014,0,0,a)
   }
   hoop(sh,iron,0,0,.077,.393,.021)
   oval(sh,iron,0,0,.091,.114,.117,.086)
 }
 }
 }
function engine(body,parts,id,c){
 const r=id==='pierrier'?.64:1
 body.scale.setScalar(r);parts.radius=.503*r
 for(let x of [-.68,.68]){
 block(body,brown,x,.52,0,.2,.24,2.65)
 for(let z of [-.88,.88]){
 let wheel=pivot(body,x*1.23,.503,z);parts.wheels.push(wheel)
 hoop(wheel,boot,0,0,0,.427,.071,0,PI/2);hoop(wheel,iron,0,0,0,.48,.023,0,PI/2)
 for(let j=0;j<12;j++){
  const a=j*PI/6
  gem(wheel,gilt,Math.sign(x)*.062,.422*cos(a),.422*sin(a),.034)
 }
 rod(wheel,steel,[-.134,0,0],[.134,0,0],.109,.109,12)
 for(let i=0;i<5;i++)block(wheel,brown,0,0,0,.071,.843,.059,i*PI/5)
 for(let i=0;i<16;i++){
   const a=i*PI/8
   block(wheel,i%2?brown:0x754733,0,.424*cos(a),.424*sin(a),.139,.11,.163,a)
 }
 for(const s of [-1,1]){
  hoop(wheel,0x3f4950,s*.067,0,0,.473,.029,0,PI/2)
  rod(wheel,cord,[s*.093,0,0],[s*.145,0,0],.09,.072)
  rod(wheel,ink,[s*.142,0,0],[s*.159,0,0],.044,.041)
 }
 if(x<0)rod(body,mail,[-.97,.503,z],[.97,.503,z],.095)
 }
 }

 for(const z of [-1.17,-.41,.4,1.17]){
  block(body,brown,0,.553,z,1.416,.132,.155)
  for(const s of [-1,1]){
    block(body,0x3f4950,s*.667,.57,z,.261,.181,.177)
    rod(body,iron,[s*.662,.55,z],[s*.662,.69,z],.032)
  }
 }
 for(let j=0;j<5;j++)block(body,0x754733,(j-2)*.24,.627,-.647,.225,.086,1.34)
 for(const x of [-.68,.68]){
   for(const s of [-1,1]){
    const strut=pivot(body,x,1.373,.455*s)
    strut.rotation.x=-.5*s
    block(strut,brown,0,0,0,.19,1.829,.19)
    for(const y of [-.719,.48,.691]){
     block(strut,0x3f4950,0,y,0,.222,.092,.218)
     rod(strut,gilt,[-.13,y,0],[.13,y,0],.025)
    }
   }
   for(let j=0;j<5;j++)hoop(body,cord,x,2.185,0,.154+j*.013,.019,0,PI/2)
   for(let j=0;j<3;j++)block(body,0x3f4950,x,.522,(j-1)*1.212,.233,.264,.098)
   block(body,brown,x,1.22,0,.18,.122,1.184)
   const tab=pivot(body,x*1.168,1.262,0)
   patch(tab,c,14,9,(u,v)=>[.029*sin(u*13),-.498*v-.17*v*sin(PI*u),(u-.5)*.49])
   for(const s of [-1,1])rod(tab,gilt,[.016,.005,0],[.016,-.301,.182*s],.021)
 }
 rod(body,brown,[-.776,1.01,-.932],[.776,1.01,-.932],.092,.092,14)
 for(let j=0;j<13;j++)hoop(body,cord,.043*(j-6),1.01,-.932,.096,.021,0,PI/2)
 rod(body,coal,[-.86,2.2,0],[.86,2.2,0],.13)
 const arm=pivot(body,0,2.2,0);parts.armPivot=arm
 const beam=pivot(arm,0,.027,0);beam.rotation.x=Math.atan2(-3.13,1.63)
 const wood=contour([[-2.385,.072,.089],[-2.208,.091,.099],[-.377,.119,.132],[.14,.136,.136],[1.157,.13,.117]],.28)
 section(beam,brown,wood,[-2.385,-2.208,-1.47,-.72,-.377,.14,1.157],16)
 for(const x of [-1,1])for(const y of [-.25,.17]){
    block(beam,0x3f4950,x*.129,y,0,.027,.093,.282)
    gem(beam,iron,x*.153,y,0,.034)
 }
 const rope=(a,d)=>wood(a,d,.018)
 lineAt(beam,cord,u=>rope(14*PI*u,-.51-u*.351),.024,97)
 for(const s of [-1,1])pipe(beam,boot,[[s*.116,-.52,.092],[s*.154,-.657,0],[s*.118,-.839,-.096]],.02)
 if(id==='trebuchet')for(let i=-3;i<=3;i++)rod(arm,0xc3a876,[0,-.45,1],[i*.17,-1.38,1.64],.025)
 else{
   for(let j=0;j<5;j++)block(arm,brown,0,-.87+.135*j,.963,.735,.128,.531)
   for(const s of [-1,1])block(arm,0x3f4950,.248*s,-.602,.96,.082,.688,.557)
 }
 const cup=pivot(arm,0,1.1,-2)
 const basket=contour([[-.109,.322,.357],[-.082,.334,.368],[.021,.285,.299],[.096,.195,.211],[.142,.092,.103]],.77,(a,d,x,z)=>[.009*cos(12*a),.033*z,.01*cos(12*a)])
 section(cup,0x453123,basket,[-.109,-.082,-.04,.021,.063,.096,.142],24)
 lineAt(cup,0x636b71,u=>basket(u*TAU,-.089),.022,23)
 for(let j=0;j<12;j++){
   const a=j*PI/6
   lineAt(cup,j%3===0?0x3f4950:0x754733,u=>basket(a,.12-u*.215,.006),.012,6,.021)
   gem(cup,iron,...basket(a,-.087,.022),.017)
 }
 parts.stone=pivot(arm,0,1.284,-2)
 const rock=new T.DodecahedronGeometry(.273,1),v=rock.attributes.position
 for(let j=0;j<v.count;j++){
   const x=v.getX(j),y=v.getY(j),z=v.getZ(j),q=1+.101*sin(31*x+17*z)*cos(y*19)+.06*cos(x*28-z*24)
   v.setXYZ(j,x*q,Math.min(.219,y*q*.914),z*q*1.04)
 }
 rock.computeVertexNormals();surface(parts.stone,rock,0x706861)
 if(id!=='pierrier')banner(body,c,.65,.66,-1.14,1.67,.53)
}
export function soldier(game,u,d,team){
 const id=d.id,F=u.factionId,E=F==='empire',K=F==='kingdom',J=F==='vikings',P=F==='desert'
 const hero=d.tags.includes('hero'),worker=d.tags.includes('worker'),elite=d.tags.includes('elite'),mounted=d.tags.includes('cavalry')||['pack_camel','war_elephant'].includes(id)
 const c=team.clone().multiplyScalar(.788),accent=P?0x762393:K?cream:gold
 const g=new T.Group(),body=pivot(g),parts={body,legs:[],wheels:[]}
 g.userData.parts=parts
 if(['pierrier','trebuchet','mangonel'].includes(id)){engine(body,parts,id,c);return bindSoldier(g,u.id)}
 if(id==='war_hounds'){

 parts.dogs=[]
 for(let s of [-1,1]){
  const dog=pivot(body,s*.344,0,s*.164),fur=s>0?0x70412a:0x393032
  const head=pivot(dog,0,.626,.309),tail=pivot(dog,0,.596,-.329)
  parts.dogs.push({head,tail,s,dog})
  const spine=pivot(dog,0,.491,0);spine.rotation.x=PI/2
  const back=contour([[-.428,.039,.08,-.099],[-.371,.132,.16,-.074],[-.232,.177,.219,-.027],[-.095,.157,.186],[.081,.115,.132,-.016],[.249,.14,.159,-.008],[.364,.101,.121],[.412,.041,.068]],.9)
  section(spine,fur,back,[-.428,-.389,-.354,-.288,-.232,-.155,-.095,-.011,.081,.167,.249,.319,.364,.412],16)
  const ruff=contour([[-.305,.114,.103,.188],[-.217,.137,.161,.136],[-.119,.158,.176,.059],[0,.156,.162]],.92,(a,d,x,z)=>[.008*cos(6*a),0,.011*cos(5*a+3*d)])
  const throat=pivot(dog,0,.468,.206)
  section(throat,fur,ruff,[-.305,-.26,-.218,-.173,-.119,-.065,0])
  patch(throat,c,20,5,(u,v)=>ruff(TAU*u,-.136+.065*cos(TAU*u)-v*.057,.011))
  const snout=pivot(head,0,.082,.067);snout.rotation.x=PI/2
  const face=contour([[-.327,.032,.029,.026],[-.275,.065,.062,.042],[-.191,.082,.094,.035],[-.139,.116,.127,.013],[-.074,.136,.154,-.008],[.016,.138,.136],[.127,.074,.077,.027]],.84)
  section(snout,fur,face,[-.327,-.276,-.227,-.191,-.166,-.139,-.097,-.074,-.037,.016,.076,.127],16)
  section(snout,ink,face,[-.327,-.308,-.286],12)
  for(const s of [-1,1])lineAt(snout,coal,u=>face(s*1.29,-.318+.163*u,.003),.006)
  pipe(tail,fur,[[0,0,0],[0,.105,-.188],[0,.216,-.35],[0,.176,-.439]],.056,.012)
  for(const k of [-1,1]){
   loft(head,fur,k*.079,.145,.05,[[0,.061,.079],[.055,.066,.049,-.003,k*.018],[.121,.044,.036,-.02,k*.028],[.195,.003,.006,-.086,k*.046]],8)
   gem(head,gold,k*.084,.116,.242,.021)
   for(let f of [-1,1]){
    let leg=pivot(dog,k*.096,.489,f*.267)
    leg.scale.setScalar(.435)
    const knee=pivot(leg,0,-.561,0),paw=pivot(knee,0,-.478,0)
    parts.legs.push([leg,f,k,knee,paw,s])
    animalLeg(leg,knee,paw,f,k,fur,'hound')
   }
  }
 }
 return bindSoldier(g,u.id)}

 const heavy=d.armorClass==='heavy',hood=/ninja|assassin|ranger|longbow|chaplain|volva|priest/.test(id)
 const o={id,F,E,K,J,P,hero,worker,elite,mounted,c,accent,heavy,hood}
 const saddle=mounted?charger(body,parts,o,[0x614033,0x39271f,0x998173,0x3c2b21][u.id%4]):0
 if(id==='pack_camel')return bindSoldier(g,u.id)
 const torso=parts.torso=pivot(body,0,mounted?saddle:.913,0)
 harness(torso,parts,o)
 limbs(torso,parts,o)
 arms(parts,o)
 const chest=parts.chest
 if(id==='war_elephant')torso.scale.setScalar(1.11)
 if(hero||id==='iron_guard'&&u.id%4===0){
   const pole=pivot(torso,-.243,0,-.353)
   rod(pole,brown,[0,-.27,0],[0,1.998,0],.022)
   rod(pole,gilt,[0,1.96,0],[0,2.145,0],.052,.001)
   const flag=pivot(pole,0,1.941,0);flag.name='silk'
   const pennon=(u,v)=>[u*.732,-v*(.591-.117*u*sin(v*PI))-.094*u+.042*sin(u*6),.089*sin(9*u+.773*v)]
   for(const [a,b,tint] of [[0,.045,gilt],[.045,.93,c],[.93,1,gilt]])patch(flag,tint,19,6,(u,v)=>pennon(u,a+(b-a)*v))
   for(let i=0;i<8;i++)patch(flag,accent,2,6,(u,v)=>{
    const a=i*PI/4,q=pennon(.453+cos(a)*v*.197+sin(a)*(u-.5)*.045,.48+sin(a)*v*.25-cos(a)*(u-.5)*.06);q[2]+=.009;return q
   })
  }
 if(id==='valkyrie')for(let s of [-1,1]){let wing=pivot(chest,s*.22,.46,-.2);parts[s<0?'wingL':'wingR']=wing;for(let i=0;i<16;i++){
   const k=i/15
   patch(wing,i%2?linen:cream,4,10,(u,v)=>[s*(v*(1.206-.608*k)+.088*(u-.5)*sin(v*PI)),(.962-1.433*k)*v+.188*sin(v*PI)+.147*(u-.5)*sin(PI*v),-.377*v-.057*(u-.5)**2+.083*sin(v*2.7)])
   rod(wing,gilt,[0,0,0],[s*(1.028-.608*k),.942-1.329*k,-.319],.012,.002)
 }}
 if(id==='djinn')for(let i=0;i<12;i++){
   patch(torso,i%2?0xff6818:0xffab29,6,15,(u,v)=>{
     const a=i*2.4+v*3.1+(u-.5)*1.36*sin(PI*v),r=.037+.312*sin(PI*v*.82)+.046*sin(v*8+i)
     return [r*sin(a),-.81+(1.19+.44*sin(i))*v-.147*(u-.5)**2,-.196+r*cos(a)]
   })
 }
 if(hero)torso.scale.setScalar(1.064)
 torso.scale.x*=mounted?.944:id==='berserkr'?.944:.845
 torso.scale.z*=.926
 if(id==='huskarl')torso.scale.setScalar(.946)
 return bindSoldier(g,u.id)
}
