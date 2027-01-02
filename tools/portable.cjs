// Exporte le jeu autonome. Exécution depuis la racine.
const fs=require('fs'),p=require('path').posix,read=f=>fs.readFileSync(f,'utf8')
const modules={},images={},data={}
function load(f){
 if(modules[f])return
 modules[f]=' '
 modules[f]=read(f).replace(/(from\s*['"])(\.[^'"]+)(['"])/g,(_,a,s,b)=>{
  const path=p.join(p.dirname(f),s);load(path);return a+'outremer/'+path+b
 })
}
load('src/main.js')
for(const f of fs.readdirSync('assets'))if(f.endsWith('.png')&&f!=='M1.png')images[f.slice(0,-4)]='data:image/png;base64,'+fs.readFileSync('assets/'+f).toString('base64')
for(const f of ['data/maps/trois_lunes.json',...fs.readdirSync('data/factions').map(n=>'data/factions/'+n)])data[f]=JSON.parse(read(f))
let html=read('index.html').replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,f)=>'<style>'+read(f).replace(/\.\.\/assets\/([AC]).png/g,(_,k)=>images[k])+'</style>')
delete images.A;delete images.C
const embed=o=>JSON.stringify(o).replaceAll('<','\\u003c')
const script='<script>globalThis.images='+embed(images)+';for(const k in images){const raw=atob(images[k].split(",")[1]);const bytes=new Uint8Array(raw.length);for(let n=0;n<raw.length;n++)bytes[n]=raw.charCodeAt(n);images[k]=URL.createObjectURL(new Blob([bytes],{type:"image/png"}))}globalThis.localData='+embed(data)+';const modules='+embed(modules)+';'+
"const imports={};for(const [f,s] of Object.entries(modules)) imports['outremer/'+f]=URL.createObjectURL(new Blob([s],{type:'text/javascript'}));const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports});document.head.append(map)</script><script type='module'>import 'outremer/src/main.js'</script>"
fs.writeFileSync('../Outremer-Astra-01.html',html.replace('<script type="module" src="src/main.js"></script>',()=>script))
console.log(Object.keys(modules).length,'modules')
