import { makeUnit, defOf, findAnchor } from './entity.js';
import { nearestFreeSpot, computePop, queuedPopulation } from './sim/economy.js';

// Three detachments per faction. Each costs exactly six population slots.
export const COMPANIES = {
  vikings: [['huskarl','hirdman','bondir'], ['bondir','bondir','archer','archer','axe_thrower','axe_thrower'], ['hirdman','ranger','war_hounds','archer','seaxman']],
  empire: [['iron_guard','samurai'], ['mandarin','chu_ko_nu'], ['samurai','chu_ko_nu','levy_archer']],
  kingdom: [['mercenary','mercenary'], ['levy','levy','longbowman','crossbowman'], ['heavy_knight','light_cavalry']],
  desert: [['immortal','desert_spear','slinger','slinger'], ['desert_spear','desert_spear','foot_archer','foot_archer','slinger','slinger'], ['horse_archer','camel_rider','horse_archer']],
};

export function companyRoster(game,p,index,opening=false) {
  let codes=COMPANIES[p.factionId][index];
  if (!opening && p.factionId==='empire' && index===1 && [...game.entities.values()].some(e=>e.owner===p.id && e.defId==='mandarin'&&!e.dead))
    codes=['chu_ko_nu','chu_ko_nu','levy_archer','levy_archer'];
  return codes;
}

export function deploy(game,p,index,opening=false) {
  const codes=companyRoster(game,p,index,opening);
  const anchor=findAnchor(game,p.id);
  const mid=game.convergence.steles[1];
  const side=Math.sign(mid.x-anchor.x);
  const x=opening ? mid.x-side*[9,13,11][index] : anchor.x+side*(anchor.wM/2+4);
  const z=opening ? mid.z+[0,0,7*side][index] : anchor.z;
  const ids=codes.map((code,i)=>{
    const def=defOf(game,p.factionId,code);
    const spot=nearestFreeSpot(game,x,z+2*(i-(codes.length-1)/2));
    const u=makeUnit(game,p.id,p.factionId,def,spot.x,spot.z);
    u.facing=side*Math.PI/2;
    u.company=index;
    return u.id;
  });
  computePop(game,p);
  return ids;
}

export function reserve(game,p,cmd) {
  const target=game.convergence?.steles?.[cmd.lane];
  if (!game.match?.front || !Number.isInteger(cmd.company) || cmd.company<0 || cmd.company>2 ||
      !Number.isInteger(cmd.lane) || cmd.lane<0 || cmd.lane>2 || !target || !findAnchor(game,p.id)) return {ok:false,error:'Détachement indisponible'};
  if (game.time+1e-6<p.reserveAt) return {ok:false,error:'Renforts en route'};
  computePop(game,p);
  if(p.popUsed+queuedPopulation(game,p)+6>p.popCap) return {ok:false,error:'Il faut 6 places. Construisez des logements.'};
  const unitIds=deploy(game,p,cmd.company);
  p.reserveAt=game.time+55;
  return {ok:true,unitIds,target};
}
