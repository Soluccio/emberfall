import * as THREE from 'three';
import {newStatus,type Target} from './combat';
import {safePlacement} from './guardian';
import {JadeRitual,jadeView,JADE_RULES,type JadeContext,type JadePoint,type JadeEvent,type JadeSnapshot} from './shamanR12';
import type {Enemy} from './enemies';
import type {Game} from './game';

const color=0x80dba2;
const coords=(p:THREE.Vector3):JadePoint=>[p.x,p.y,p.z];
const vector=(p:JadePoint)=>new THREE.Vector3(...p);
const stages=['jade2','storm1','storm2'];
export type JadeReplica=[number,JadeSnapshot];
class JadeTotem implements Target {
 readonly destructible=true;readonly isBoss=false;readonly invuln=false;readonly cc=1;
 readonly radius=.45;readonly height=1.48;readonly maxHp=60;hp:number=60;dead=false;readonly st=newStatus();
 private root=new THREE.Group();
 constructor(private g:Game, readonly id:number, readonly pos:THREE.Vector3,private remove:()=>void){
   this.root.name='totem-de-jade';this.root.position.copy(pos);g.scene.add(this.root);
   const add=(geo:THREE.BufferGeometry,col:number,y:number,shine=false)=>{
      const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:col,roughness:.68,emissive:shine?col:0,emissiveIntensity:shine?.6:0}));m.position.y=y;this.root.add(m);
   };
   add(new THREE.CylinderGeometry(.37,.44,.19,6),0x324039,.095);
   add(new THREE.CylinderGeometry(.19,.25,1.04,6),0x41675b,.66);
   add(new THREE.CylinderGeometry(.42,.40,.16,6),0xbe8d5b,1.01);
   add(new THREE.OctahedronGeometry(.28),color,1.28,true);
 }
 center(){return this.pos.clone().add(new THREE.Vector3(0,.78,0));}
 shapes(){return this.dead?[]:[{t:'cyl' as const,x:this.pos.x,z:this.pos.z,y0:this.pos.y,y1:this.pos.y+this.height,r:this.radius,mult:1,crit:false}];}
 hurt(){}
 push(){}
 interrupt(){}
 kill(){if(this.dead)return;this.dead=true;this.hp=0;this.dispose();this.g.sfx('shatter',this.pos,.7);this.remove();}
 dispose(){this.root.removeFromParent();this.root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});}
}

export class JadeActors {
 private rituals=new Map<number,JadeRitual>();
 private views=new Map<number,JadeSnapshot>();
 private totems=new Map<number,JadeTotem>();
 private haze=new Map<number,THREE.Mesh>();
 private oldFog:{fog:THREE.Fog;near:number;far:number}|null=null;
 private nextCast=new Map<number,'totem'|'fog'>();
 constructor(private g:Game){}
 targets():Target[]{return [...this.totems.values()].filter(t=>!t.dead);}
 private context(enemy:Enemy,advance:boolean):JadeContext {
   const g=this.g, pos=advance?g.player.pos:this.g.expedition?.unsimulatedHostPosition??g.player.pos,guest=g.expedition?.remote;
   return {stage:g.map.def.id,now:g.time,caster:{id:enemy.id,alive:!enemy.dead,at:coords(enemy.pos)},
     players:[{id:1,at:coords(pos),alive:g.player.hp>0},...(guest?[{id:2,at:coords(guest),alive:true}]:[])],
     allies:g.enemies.map(e=>({id:e.id,at:coords(e.pos),alive:!e.dead})),
     canPlace:(p,k)=>{
       const spot=safePlacement(g,enemy.pos,p[0],p[2],k==='totem'?1.55:enemy.height,k==='totem'?.45:enemy.radius);
       return !!spot && Math.abs(spot.y-p[1])<.5 && (k!=='teleport'|| (![pos,guest].some(a=>a&&a.distanceToSquared(spot)<2.1)&&
         !g.enemies.some(e=>e!==enemy&&!e.dead&&e.pos.distanceToSquared(spot)<1.8)));
     }};
 }
 tryCast(e:Enemy,target:THREE.Vector3) {
   const g=this.g;
   if(g.expedition?.guest||!stages.includes(g.map.def.id))return false;
   let ritual=this.rituals.get(e.id);if(!ritual){ritual=new JadeRitual(e.id);this.rituals.set(e.id,ritual);}
   const state=ritual.snapshot(), wanted=this.nextCast.get(e.id)??'totem';
   if(state.spell||e.jadeCasting)return false;
   const busy=[...this.rituals.values()].some(o=>{const s=o.snapshot();return !!s.totem||s.spell?.kind==='totem';});
   for(const k of [wanted,wanted==='fog'?'totem':'fog'] as const){
     if(k==='totem'&&busy)continue;
     const t=k==='totem'?.48:.70;
     const v=e.pos.clone().lerp(target,t);
     const p=safePlacement(g,e.pos,v.x,v.z,k==='totem'?1.55:e.height,k==='totem'?.45:e.radius);
     if(!p)continue;
     const events=ritual.cast(k,coords(p),this.context(e,false));
     if(!events.length)continue;
     this.nextCast.set(e.id,k==='fog'?'totem':'fog');this.handle(e,events);
     return true;
   }
   return false;
 }
 private handle(e:Enemy,events:JadeEvent[]){
   const g=this.g;
   for(const v of events){
     if(v.type==='cue'||v.type==='pulse'){
       const p=vector(v.origin);
       this.cue(p,v.radius,v.type==='cue'?v.seconds:.4,v.kind==='teleport');
       g.expedition?.jadeCue(p,v.radius,v.type==='cue'?v.seconds:.4,v.kind==='teleport');
     }else if(v.type==='heal'){
       const a=g.enemies.find(o=>o.id===v.actor&&!o.dead);
       if(a)a.hp=Math.min(a.maxHp,a.hp+v.amount);
     }else if(v.type==='poison'){
       const p=vector(v.origin);
       if(v.actor===2)g.expedition?.hurtGuest(v.amount,p,{el:'poison',silent:true});
       else g.hitPlayer(v.amount,p,{el:'poison',silent:true});
     }else if(v.type==='teleport'){
       e.pos.copy(vector(v.origin));e.root.position.copy(e.pos);e.vel.set(0,0,0);
       g.fx.burst(e.pos.x,e.pos.y+.5,e.pos.z,20,5,.66,.24,color,5,.7);
     }
   }
 }
 cue(p:THREE.Vector3,r:number,time:number,blink:boolean){
   const g=this.g;
   g.fx.tele(p.x,p.y+.07,p.z,r,time,color);
   g.fx.flash(p.x,p.y+(blink?1:.25),p.z,color,.65,blink?2:1.2,time,.49);
   g.sfx(blink?'bell_trigger':'poison',p,blink?.74:.52);
 }
 tick(){
   for(const [id,ritual] of this.rituals){
     const e=this.g.enemies.find(x=>x.id===id);
     if(!e){this.rituals.delete(id);this.nextCast.delete(id);continue;}
     if(!e.jadeCasting&&ritual.snapshot().spell)ritual.interrupt();
     this.handle(e,ritual.tick(this.context(e,true)));
   }
   this.apply(this.snapshot());
 }
 snapshot():JadeReplica[]{
   return [...this.rituals].map(([id,o]):JadeReplica=>{const s=o.snapshot(),t=this.totems.get(id);if(s.totem&&t)s.totem.hp=t.hp;return [id,s]}).filter(([,s])=>!!(s.fog||s.totem||s.spell));
 }
 apply(frames:readonly JadeReplica[]){
   if(!Array.isArray(frames))return;
   const prior=new Map(this.views);this.views.clear();
   const present=new Set<number>(),fogPresent=new Set<number>();
   for(const [id,s] of frames.slice(0,24)){
     if(!Number.isSafeInteger(id)||!s)continue;
     this.views.set(id,s);
     if(this.g.expedition?.guest&&s.fog?.teleported&&!prior.get(id)?.fog?.teleported) {
       const e=this.g.enemies.find(o=>o.id===id);
       const net=e?.root.userData.netPos;
       if(e&&Array.isArray(net)&&net.length===3&&net.every(Number.isFinite)){
         e.pos.fromArray(net);e.root.position.copy(e.pos);
         this.g.fx.burst(e.pos.x,e.pos.y+.5,e.pos.z,20,5,.66,.24,color,5,.7);
       }
     }
     if(s.totem?.hp>0&&Array.isArray(s.totem.origin)&&s.totem.origin.length===3&&s.totem.origin.every(Number.isFinite)){
       present.add(id);
       let t=this.totems.get(id);
       if(!t||t.dead){t=new JadeTotem(this.g,1800000000+id,vector(s.totem.origin),()=>this.rituals.get(id)?.hitTotem(60));this.totems.set(id,t);}
       // HP mutations live on the host Target; snapshots reflect them without reinitializing.
       if(this.g.expedition?.guest)t.hp=s.totem.hp;
     }
     if(s.fog&&Array.isArray(s.fog.origin)&&s.fog.origin.length===3&&s.fog.origin.every(Number.isFinite)){
       fogPresent.add(id);
       if(!this.haze.has(id)){
         const m=new THREE.Mesh(new THREE.CircleGeometry(JADE_RULES.fogRadius,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.30,depthWrite:false}));
         m.position.copy(vector(s.fog.origin));m.position.y+=.09;this.g.scene.add(m);this.haze.set(id,m);
       }
     }
   }
   for(const [id,t] of this.totems)if(!present.has(id)){if(!t.dead)t.dispose();this.totems.delete(id);}
   for(const [id,m] of this.haze)if(!fogPresent.has(id)){m.removeFromParent();m.geometry.dispose();(m.material as THREE.Material).dispose();this.haze.delete(id);}
 }
 advanceVisual(){
   const fog=this.g.scene.fog;
   if(!(fog instanceof THREE.Fog))return;
   const fogged=[...this.views.values()].some(v=>jadeView(coords(this.g.player.pos),v));
   if(fogged){
     if(this.oldFog?.fog!==fog)this.oldFog={fog,near:fog.near,far:fog.far};
     const {near,far}=this.oldFog!;
     fog.near=Math.min(near,2);fog.far=Math.min(far,14);
   }else this.restoreFog();
 }
 private restoreFog(){const v=this.oldFog;if(v){v.fog.near=v.near;v.fog.far=v.far;this.oldFog=null;}}
 reset(){this.rituals.clear();this.nextCast.clear();this.apply([]);this.restoreFog();}
}
