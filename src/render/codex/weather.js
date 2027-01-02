import * as T from '../../../vendor/three.module.js'
import {mulberry32} from '../../core/rng.js'
let atlas
export function releaseAlpineTexture(){atlas?.dispose()}
export function alpineMap(){
 if(atlas)return atlas
 const texture=new T.TextureLoader().load(globalThis.images?.alpes||'assets/alpes.png')
 texture.colorSpace=T.SRGBColorSpace
 texture.wrapS=T.MirroredRepeatWrapping
 atlas=texture
 return texture
}
export function alpineSky(){
 const texture=alpineMap()
 const material=new T.ShaderMaterial({
  uniforms:{alps:{value:texture},storm:{value:0},mist:{value:new T.Color()},flash:{value:0}},
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 dir;uniform sampler2D alps;uniform vec3 mist;uniform float flash,storm;
  vec3 moon(vec3 sky,vec3 d,vec3 axis,float size,vec3 tint){
   vec3 q=(d-normalize(axis))/size;
   float r=length(q);
   float light=.54+.21*q.x+.22*q.y+.07*sin(8.*q.y+sin(q.x*7.));
   return mix(sky,tint*light+sky*.36,1.-smoothstep(.96,1.,r));
  }
  void main(){
   vec3 d=normalize(dir);
   vec2 uv=vec2(atan(d.x,-d.z)/3.141593+.43,.265+1.91*d.y);
   vec3 c=texture2D(alps,uv).rgb;
   c=mix(c,vec3(.105,.205,.41),smoothstep(.88,1.4,uv.y));
   float sun=pow(max(0.,dot(d,normalize(vec3(.864,.133,-.505)))),210.);
   c+=vec3(2.,1.24,.54)*sun;
   c=moon(c,d,vec3(-.72,.126,-.67),.046,vec3(1.38,1.14,.91));
   c=moon(c,d,vec3(-.62,.17,-.76),.022,vec3(.9,1.18,1.4));
   c=moon(c,d,vec3(-.48,.196,-.86),.013,vec3(1.5,1.01,.71));
   float seam=abs(d.y-.21-.116*d.x-.003*sin(d.x*36.)-.001*sin(d.x*89.));
   c+=vec3(.39,.63,.92)*exp(-seam*530.)*smoothstep(.1,.8,-d.z)*smoothstep(-.4,.15,d.x);
   c=mix(c,vec3(.23,.36,.52)*(.16+dot(c,vec3(.20,.50,.30))),storm);
   c+=flash*vec3(.34,.61,.89);
   gl_FragColor=vec4(mix(mist,c,smoothstep(-.061,.08,d.y)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 })
 const sky=new T.Mesh(new T.SphereGeometry(860,48,20),material)
 sky.frustumCulled=false;return sky
}
function drift(scene,rain){
 const random=mulberry32(rain?394:794),p=[],colors=[],offsets=[]
 const n=rain?4100:520
 for(let i=0;i<n;i++){
  const x=random()*66,y=random()*29,z=random()*66,u=random()
  const tone=rain?new T.Color(0x9dbed7):new T.Color(u<.5?0xd17625:0xffc674)
  for(const [a,b,c] of rain?[[0,0,0],[.17+u*.17,-.55-u*.56,.07]]:[[-.063,0,0],[.043,.022,-.033],[.09,.03,.072]]){
   p.push(x,y,z);offsets.push(a,b,c);colors.push(tone.r,tone.g,tone.b)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('delta',new T.Float32BufferAttribute(offsets,3))
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const mat=new T.ShaderMaterial({
   uniforms:{clock:{value:0},amount:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,
   vertexShader:`attribute vec3 delta;attribute vec3 color;varying vec4 col;uniform float clock,amount;
    void main(){
     vec3 p=position;
     p+=vec3(${rain?'6.5,-21.,2.':'1.59,-.84,.49'})*clock;
     p=mod(p-cameraPosition+vec3(33.,14.5,33.),vec3(66.,29.,66.))-vec3(33.,14.5,33.);
     ${rain?'':'p.z+=1.3*sin(p.x*1.1+clock);p.y+=.36*cos(p.z+clock*2.);'}
     float dist=length(p);
     col=vec4(color,amount*smoothstep(2.,6.,dist)*(1.-smoothstep(11.,29.,dist)));
     gl_Position=projectionMatrix*viewMatrix*vec4(p+delta+cameraPosition,1.);
    }`,
   fragmentShader:`varying vec4 col;void main(){gl_FragColor=col;
   #include <colorspace_fragment>
   }`
 })
 const mesh=rain?new T.LineSegments(geo,mat):new T.Mesh(geo,mat)
 mesh.frustumCulled=false;mesh.renderOrder=7;scene.add(mesh)
 return (time,a)=>{mesh.visible=a>.001;mat.uniforms.amount.value=a;mat.uniforms.clock.value=time}
}
export function climate(kit,config){
 const {scene,sky,sun,hemi,camera,renderer}=kit
 const rain=drift(scene,true),leaves=drift(scene,false)
 const amber=new T.Color(0xffda9b),blue=new T.Color(0xc3deff),clear=new T.Color(0xd0b7a5),grey=new T.Color(0x62798c)
 const uni=sky.material.uniforms
 let time=0,storm=config.storm?1:0
 const api={storm,update(dt,cine,r){
   time+=dt
   storm+=((config.storm?1:0)-storm)*(1-Math.exp(-dt*1.6));api.storm=storm
   const pulse=storm*Math.exp(-Math.pow((time%15-5.3)/.32,2))
   sky.position.copy(camera.position)
   uni.storm.value=storm;uni.flash.value=pulse
   const fog=scene.fog
   fog.near=cine?15:Math.max(39,r+7)
   fog.far=fog.near+(cine?104:155)*(1-.5*storm)
   fog.color.copy(clear).lerp(grey,storm)
   uni.mist.value.copy(fog.color)
   hemi.intensity=1.56-.55*storm+.47*pulse
   sun.color.copy(amber).lerp(blue,storm)
   sun.intensity=4.36-storm*3.06+pulse*2.3
   renderer.toneMappingExposure=1.16+.14*storm
   rain(time,storm*.21);leaves(time,.83-storm*.46)
 },dispose(){sky.geometry.dispose();sky.material.dispose()}}
 return api
}
