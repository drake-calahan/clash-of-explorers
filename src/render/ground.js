// Same diagonal and cell-centred vertices as terrain.js. Rendering only.
export function groundHeight(map,x,z){
  const {w,h,tileSize,altitude:a}=map;
  const u=Math.max(0,Math.min(w-1,x/tileSize-.5));
  const v=Math.max(0,Math.min(h-1,z/tileSize-.5));
  const i=Math.min(w-2,Math.floor(u)), j=Math.min(h-2,Math.floor(v));
  const s=u-i,t=v-j,k=i+j*w;
  return s+t<=1 ? (1-s-t)*a[k]+s*a[k+1]+t*a[k+w]
    : (s+t-1)*a[k+w+1]+(1-t)*a[k+1]+(1-s)*a[k+w];
}
