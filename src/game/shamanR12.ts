// Isolated authoritative ritual state. Client replicas consume snapshots/events;
// no own ticking, damage, cooldowns, healing or teleport decisions.
export type JadePoint=readonly [number,number,number];
export type JadeMove='totem'|'fog';
type Spell={kind:JadeMove;origin:JadePoint;at:number};
type Totem={origin:JadePoint;hp:number;nextPulse:number};
type Fog={origin:JadePoint;ends:number;nextPulse:number;teleportAt:number;teleported:boolean;pulses:number};
export type JadeSnapshot={ spell:Spell|null;totem:Totem|null;fog:Fog|null };
export interface JadeActor { id:number; at:JadePoint; alive:boolean }
export interface JadeContext {
  stage:string; now:number; caster:JadeActor;
  players:readonly JadeActor[]; allies:readonly JadeActor[];
  /** Validate bounds/ground/nav/pit, locked spots and occupancy. */
  canPlace:(p:JadePoint,kind:JadeMove|'teleport')=>boolean;
}
export type JadeEvent=
 | {type:'cue';kind:JadeMove|'teleport';origin:JadePoint;radius:number;seconds:number}
 | {type:'placed';kind:JadeMove;origin:JadePoint}
 | {type:'removed';kind:JadeMove}
 | {type:'heal';actor:number;amount:number}
 | {type:'poison';actor:number;amount:number;origin:JadePoint}
 | {type:'pulse';kind:JadeMove;origin:JadePoint;radius:number}
 | {type:'teleport';actor:number;origin:JadePoint};
export const JADE_RULES=Object.freeze({totemHp:60,totemPulse:2.5,totemRadius:7,totemHeal:4,totemPoison:2,
  totemWindup:1.2,totemCooldown:16,fogRadius:5,fogDuration:6,fogDps:5,fogPulse:.5,fogCooldown:12,teleportWarning:.5});
const distance=(a:JadePoint,b:JadePoint)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const inside=(p:JadePoint,q:JadePoint,r:number)=>distance(p,q)<r&&Math.abs(p[1]-q[1])<2.5;
const copy=(p:JadePoint):JadePoint=>[...p];
const enabled=(id:string)=>['jade2','storm1','storm2'].includes(id);

export class JadeRitual {
 private spell:Spell|null=null;
 private totem:Totem|null=null;
 private fog:Fog|null=null;
 private next:Record<JadeMove,number>={totem:0,fog:0};
 readonly owner:number;
 constructor(owner:number){this.owner=owner;}
 snapshot():JadeSnapshot {
   const {spell,totem,fog}=this;
   return {spell:spell&&{...spell,origin:copy(spell.origin)},totem:totem&&{...totem,origin:copy(totem.origin)},fog:fog&&{...fog,origin:copy(fog.origin)}};
 }
 cast(kind:JadeMove,origin:JadePoint,c:JadeContext):JadeEvent[] {
   if(!enabled(c.stage)||c.caster.id!==this.owner||!c.caster.alive||this.spell||c.now<this.next[kind]||this[kind]||
      !origin.every(Number.isFinite)||!c.canPlace(origin,kind)||distance(origin,c.caster.at)>20)return [];
   const delay=kind==='totem'?JADE_RULES.totemWindup:.85;
   this.spell={kind,origin:copy(origin),at:c.now+delay};
   this.next[kind]=c.now+delay+(kind==='totem'?JADE_RULES.totemCooldown:JADE_RULES.fogCooldown);
   return [{type:'cue',kind,origin:copy(origin),radius:kind==='totem'?JADE_RULES.totemRadius:JADE_RULES.fogRadius,seconds:delay}];
 }
 interrupt(){this.spell=null;}
 hitTotem(damage:number):JadeEvent[]{
   if(!this.totem||!Number.isFinite(damage)||damage<=0)return [];
   this.totem.hp=Math.max(0,this.totem.hp-damage);
   if(this.totem.hp>0)return [];
   this.totem=null;
   return [{type:'removed',kind:'totem'}];
 }
 tick(c:JadeContext):JadeEvent[] {
   const out:JadeEvent[]=[];
   if(c.caster.id!==this.owner)return out;
   if(!c.caster.alive||!enabled(c.stage)){
     if(this.totem)out.push({type:'removed',kind:'totem'});
     if(this.fog)out.push({type:'removed',kind:'fog'});
     this.spell=this.totem=this.fog=null;
     return out;
   }
   if(this.spell&&c.now>=this.spell.at){
     const {kind,origin}=this.spell;this.spell=null;
     if(c.canPlace(origin,kind)){
       if(kind==='totem')this.totem={origin,hp:JADE_RULES.totemHp,nextPulse:c.now+JADE_RULES.totemPulse};
       else this.fog={origin,ends:c.now+JADE_RULES.fogDuration,nextPulse:c.now+JADE_RULES.fogPulse,teleportAt:c.now+JADE_RULES.teleportWarning,teleported:false,pulses:0};
       out.push({type:'placed',kind,origin:copy(origin)});
       if(kind==='fog')out.push({type:'cue',kind:'teleport',origin:copy(origin),radius:1,seconds:JADE_RULES.teleportWarning});
     }
   }
   const t=this.totem;
   if(t&&c.now>=t.nextPulse){
     t.nextPulse=c.now+JADE_RULES.totemPulse;
     out.push({type:'pulse',kind:'totem',origin:copy(t.origin),radius:JADE_RULES.totemRadius});
     for(const a of c.allies)if(a.alive&&a.id!==this.owner&&inside(a.at,t.origin,JADE_RULES.totemRadius))
       out.push({type:'heal',actor:a.id,amount:JADE_RULES.totemHeal});
     for(const p of c.players)if(p.alive&&inside(p.at,t.origin,JADE_RULES.totemRadius))
       out.push({type:'poison',actor:p.id,amount:JADE_RULES.totemPoison,origin:copy(t.origin)});
   }
   const f=this.fog;
   if(f&&c.now>f.ends){this.fog=null;out.push({type:'removed',kind:'fog'});}
   else if(f){
     if(!f.teleported&&c.now>=f.teleportAt){
       f.teleported=true;
       if(c.canPlace(f.origin,'teleport'))out.push({type:'teleport',actor:this.owner,origin:copy(f.origin)});
     }
     if(c.now>=f.nextPulse){
       f.nextPulse=c.now+JADE_RULES.fogPulse;
       const amount=Math.floor(++f.pulses*JADE_RULES.fogDps*JADE_RULES.fogPulse)-Math.floor((f.pulses-1)*JADE_RULES.fogDps*JADE_RULES.fogPulse);
       for(const p of c.players)if(p.alive&&inside(p.at,f.origin,JADE_RULES.fogRadius))
         out.push({type:'poison',actor:p.id,amount,origin:copy(f.origin)});
     }
   }
   return out;
 }
}
export function jadeView(at:JadePoint,s:Pick<JadeSnapshot,'fog'>):boolean {
  return !!s.fog&&inside(at,s.fog.origin,JADE_RULES.fogRadius);
}
