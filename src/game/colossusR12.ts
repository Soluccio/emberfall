import {STAGES} from './data';
export const RING={wind:1.4,radius:12,speed:11,damage:.8,jump:.85,cooldown:9,color:0xff962a} as const;
export const PLATE={wind:1,radius:3,damage:1.1,expose:8,crit:2.2,cooldown:12,color:0xf5ae61,flight:.5} as const;
export type ColossusMove='quake'|'plate';
export const colossusUnlocked=(stage:number,move:ColossusMove)=>stage>=STAGES.indexOf(move==='quake'?'storm1':'jade2');
/** Test swept passage to prevent waves tunneling through a player at low frame rate. */
export function ringPassed(oldRadius:number,newRadius:number,distance:number,height:number){
  return height<=RING.jump&&height>=-.65&&distance<=newRadius&&distance>=oldRadius;
}
export function plateY(fromY:number,toY:number,progress:number){return fromY+(toY-fromY)*progress+7.8*progress*(1-progress);}
