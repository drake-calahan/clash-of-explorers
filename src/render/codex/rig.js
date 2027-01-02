import {alpineMap} from './weather.js'
import * as T from '../../../vendor/three.module.js'

// The material index is constant across each triangle.
let atlas
export function releaseForgeTexture(){atlas?.dispose()}
function forgeMap(){
 if(!atlas){
   atlas=new T.TextureLoader().load(globalThis.images?.forge||'assets/forge.png')
   atlas.anisotropy=4
 }
 return atlas
}
function foundry(s){
 s.uniforms.forgeAtlas={value:forgeMap()}
 s.uniforms.summits={value:alpineMap()}
 s.vertexShader='attribute float fabric; varying float vFinish; varying vec3 vRest;varying vec3 vRestNormal;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vRest=position;vRestNormal=normal;vFinish=fabric;')
 s.fragmentShader=`
 uniform sampler2D summits;
 uniform sampler2D forgeAtlas;
 varying vec3 vRest;
 varying vec3 vRestNormal;
 varying float vFinish;
 float speck(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float patina(vec3 p){
   vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
   vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
   return mix(mix(mix(speck(i),speck(i+x),f.x),mix(speck(i+y),speck(i+x+y),f.x),f.y),
              mix(mix(speck(i+z),speck(i+x+z),f.x),mix(speck(i+y+z),speck(i+x+y+z),f.x),f.y),f.z);
 }
 `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float plate=1.-step(.4,abs(vFinish-1.));
 float gilding=1.-step(.4,abs(vFinish-2.));
 float mail=1.-step(.4,abs(vFinish-3.));
 float cloth=1.-step(.4,abs(vFinish-4.));
 float hide=1.-step(.4,abs(vFinish-5.));
 float metal=plate+gilding+mail;
 vec3 axis=abs(normalize(vRestNormal));
 vec2 weave=axis.y>.71?vRest.xz:(axis.x>axis.z?vRest.zy:vRest.xy);
 float texel=length(fwidth(weave));
 float nearDetail=1.-smoothstep(.004,.023,texel);
 float grain=speck(floor(vRest*234.));
 float soot=patina(vRest*15.3);
 float skinTone=1.-step(.4,abs(vFinish-6.));
 float hair=1.-step(.4,abs(vFinish-7.));
 float wood=1.-step(.4,abs(vFinish-8.));
 float fabric=cloth+hide+mail+plate+gilding+wood;
 // Mirrored coordinates retain continuity at the edges of each atlas cell.
 vec2 scale=mix(vec2(1.43),vec2(4.65),mail);
 scale+=vec2(.65)*hide+vec2(.38)*cloth;
 vec2 raw=weave*scale+vec2(.63,.37);
 vec2 tile=1.-abs(2.*fract(.5*raw)-1.);
 vec2 offset=vec2(.5*(cloth+mail),.5*(mail+hide));
 vec2 uv6=offset+.023+tile*.454;
 vec3 photo=texture2D(forgeAtlas,uv6).rgb;
 float luma=dot(photo,vec3(.31,.53,.16));
 float h=mix(.47,luma,fabric);
 float relief=clamp((luma-.424)*1.76,-.55,.55);
 float dirt=patina(vRest*5.48+soot*.27);
 float mud=1.-smoothstep(.045,.31+dirt*.38,vRest.y);
 float fade=1.-smoothstep(.011,.068,texel);
 float warp=sin(weave.x*423.+15.*soot)*sin(weave.y*332.+8.*dirt);
 float nick=smoothstep(.72,.87,luma)*fade;
 float ao=(.83+.17*smoothstep(-.51,.7,vRestNormal.y))*(.8+.2*smoothstep(.026,.72,vRest.y));
 float dark=ao*(1.-mud*.47);
 vec3 dye=diffuseColor.rgb;
 float value=dot(dye,vec3(.299,.587,.114));
 dye=mix(dye,vec3(value),cloth*.19+gilding*.22);
 dye*=mix(1.,.51+1.24*luma,cloth);
 dye*=mix(1.,.40+2.86*luma,hide);
 dye*=mix(1.,.39+1.39*luma,plate+gilding);
 dye=mix(dye,vec3(.014,.019,.023)+1.08*photo*photo,mail);
 dye*=mix(1.,.65+.54*soot+.26*sin(weave.x*420.+7.*soot),hair);
 float grainLine=sin(weave.x*196.+soot*13.+vRest.y*4.);
 dye*=mix(1.,.57+.56*soot+.152*grainLine,wood);
 dye*=mix(1.,.885+.24*soot,skinTone);
 dye*=mix(vec3(1.),vec3(.69,.472,.327),mud*.64);
 diffuseColor.rgb=dye*dark*(.744+.315*dirt+.17*soot+nearDetail*(.181*(grain-.5)+cloth*.078*warp));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.499,.413,.258),nick*.34*(plate+cloth+hide));
 float brushed=plate+gilding;
 `)
 .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 tangentX=dFdx(-vViewPosition),tangentY=dFdy(-vViewPosition);
   vec3 binX=cross(tangentY,normal),binY=cross(normal,tangentX);
   float det6=dot(tangentX,binX);
   float bump6=(.00046+.0016*mail+.00045*hide)*fade;
   vec3 perturb=sign(det6)*(dFdx(h)*binX+dFdy(h)*binY)/max(abs(det6),.00000005);
   normal=normalize(normal-perturb*bump6+nearDetail*(grain-.5)*vec3(.043,.027,.039));
 `)
 .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=clamp(mix(.89-.29*hide-.21*skinTone,.405+.164*soot-.22*relief+.103*mail,metal),.24,.96);
 `)
 .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
  metalnessFactor=.035+metal*.78-mail*.19;
 `)
 .replace('#include <opaque_fragment>',`
  vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  vec2 env=vec2(atan(reflected.x,-reflected.z)/3.141593+.43,clamp(.24+.87*reflected.y,.02,.97));
  vec3 glint=texture2D(summits,env,1.65).rgb;
  float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  vec3 sky=mix(vec3(.065,.041,.035),vec3(.268,.354,.531),smoothstep(-.05,.14,reflected.y));
  float strip=pow(max(0.,dot(reflected,normalize(vec3(-.72,.44,.55)))),19.);
  float rim=pow(max(0.,dot(reflected,normalize(vec3(.48,.62,-.3)))),10.);
  vec3 spec=sky+.78*glint+vec3(2.,2.05,2.1)*strip+vec3(1.2,.821,.48)*rim;
  vec3 tint=mix(vec3(.85,.92,1.),vec3(1.,.559,.174),gilding);
  outgoingLight+=metal*spec*tint*(.17+.405*fres)*(.52+.43*soot+.54*relief)*dark*(1.-mail*.68);
  outgoingLight+=vec3(.058,.052,.044)*fres*(.64+cloth*.42+hair*1.35);
  outgoingLight+=skinTone*diffuseColor.rgb*vec3(.23,.092,.057)*(1.-max(0.,dot(normal,normalize(vViewPosition))));
  #include <opaque_fragment>`)
}


// Small rest-space occlusion field. Sample only the outward hemisphere to avoid
// self-shadowing flat faces. The result is baked into the model, not the terrain.
const field=new Uint32Array(128*128*128)
let batch=0
function bakeAO(position,normal,color,idx){
 const n=++batch,unit=33,stride=128,slab=16384
 const cell=(x,y,z)=>Math.floor(x*unit+64)+stride*Math.floor(y*unit+16)+slab*Math.floor(z*unit+64)
 for(let j=0;j<position.length;j+=3)field[cell(position[j],position[j+1],position[j+2])]=n
 for(let j=0;j<idx.length;j+=3){
   const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3
   field[cell((position[a]+position[b]+position[c])/3,(position[a+1]+position[b+1]+position[c+1])/3,(position[a+2]+position[b+2]+position[c+2])/3)]=n
 }
 for(let j=0;j<position.length;j+=3){
   const x=position[j],y=position[j+1],z=position[j+2]
   const nx=normal[j],ny=normal[j+1],nz=normal[j+2]
   let shade=0
   for(const radius of [.042,.093]){
    const center=cell(x+nx*radius,y+ny*radius,z+nz*radius)
    const gap=radius<.05?1:2
    if(field[center]===n)shade+=2
    for(const dir of [1,stride,slab]){
      if(field[center+gap*dir]===n)shade++
      if(field[center-gap*dir]===n)shade++
    }
   }
   const k=Math.max(.31,1.04-shade*.069)
   color[j]*=k;color[j+1]*=k;color[j+2]*=k
 }
}
export function bindSoldier(root,id){
 const parts=root.userData.parts,bones=[],indices=[],weights=[],position=[],fabric=[],normal=[],color=[],triangles=[],details=[]
 const p=new T.Vector3(),n=new T.Matrix3()
 root.updateMatrixWorld(true)
 parts.flags=[];parts.bends=[]
 // Resolve explicit joint links before baking. Attachments can occur between two bones.
 root.traverse(j=>{if((j.batch&&!j.span)||j.deforms||j===parts.hem)bones.push(j)})
 const ids=new Map(bones.map((bone,index)=>[bone,index]))
 root.traverse(joint=>{
   if(joint.name==='silk')parts.flags.push(joint)
   const b=joint.batch
   if(!b)return
   const span=joint.span,index=ids.get(span?joint.parent:joint),target=ids.get(span?.end??joint.flex),base=position.length/3
   if(span)parts.bends.push(span)
   for(const [count,f] of b.finish)for(let k=0;k<count;k++)fabric.push(f)
   n.getNormalMatrix(joint.matrixWorld)
   for(let i=0;i<b.pos.length;i+=3){
     p.fromArray(b.pos,i).applyMatrix4(joint.matrixWorld)
     position.push(p.x,p.y,p.z)
     p.fromArray(b.norm,i).applyNormalMatrix(n)
     normal.push(p.x,p.y,p.z)
     color.push(b.rgb[i],b.rgb[i+1],b.rgb[i+2])
     // Split the bend into two half rotations to avoid a collapsed elbow at full draw.
     if(span){
       const d=-b.pos[i+1]-span.cut,mid=ids.get(span.middle)
       const t=T.MathUtils.smoothstep(Math.abs(d),0,span.zone)
       indices.push(mid,d>0?target:index,0,0);weights.push(1-t,t,0,0)
     }else{
       const t=joint.flex?T.MathUtils.smoothstep(-b.pos[i+1],.154,.95):0
       indices.push(index,t?target:0,0,0);weights.push(1-t,t,0,0)
     }
   }
   let at=0
   for(const [,,detail,count] of b.finish){
     const out=detail?details:triangles
     for(let k=0;k<count;k++)out.push(base+b.idx[at++])
   }
   delete joint.batch
 })
 bakeAO(position,normal,color,triangles)
 const geo=new T.BufferGeometry()
 for(const [key,data] of Object.entries({position,normal,color}))geo.setAttribute(key,new T.Float32BufferAttribute(data,3))
 geo.setAttribute('fabric',new T.Uint8BufferAttribute(fabric,1))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 parts.coarse=triangles.length
 geo.setIndex(triangles.concat(details));parts.geometry=geo
 const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72,metalness:.08})
 const mesh=new T.SkinnedMesh(geo,material)
 mesh.userData.entityId=id
 mesh.castShadow=mesh.receiveShadow=true
 parts.body.add(mesh)
 // Vertices were already baked in root space, including the scale of light engines.
 mesh.bind(new T.Skeleton(bones),new T.Matrix4())
 mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1.3,0),5)
 material.onBeforeCompile=foundry
 return root
}

export {pose} from './motion.js'
