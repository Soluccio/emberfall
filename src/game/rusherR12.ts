import { STAGES } from './data';
const radians=(n:number)=>Math.PI*n/180;
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
export const RICOCHET={pause:.25,minAngle:radians(60),maxAngle:radians(120)} as const;
export const EMBERS={count:5,r:1.6,dps:4,duration:3,cooldown:8,color:0xff7c35} as const;
export const canRicochet=(idx:number)=>STAGES[idx]==='jade2'||STAGES[idx]==='storm2';
export const canEmbers=(idx:number)=>idx>=STAGES.indexOf('ash2');
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
/** Yaws remain inside the authored angle band, favoring the player's side. */
export function ricochetDirections(heading:number,targetYaw:number){
  const angle=wrap(targetYaw-heading), sign=Math.sign(angle)||1;
  const tight=clamp(Math.abs(angle),RICOCHET.minAngle,RICOCHET.maxAngle);
  const angles=[tight,RICOCHET.maxAngle,RICOCHET.minAngle,Math.PI/2];
  return [...new Set([...angles.map(a=>heading+sign*a),...angles.map(a=>heading-sign*a)].map(wrap))];
}
export function emberDestinations(x:number,z:number,heading:number){
  return [-68,-34,0,34,68].map(a=>{
    const angle=heading+Math.PI+radians(a);
    return [x+Math.sin(angle)*2.1,z+Math.cos(angle)*2.1] as const;
  });
}
