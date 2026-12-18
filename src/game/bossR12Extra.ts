// GDD §4, segundo lote. Sem integração com encontros até a aprovação do replay.
import * as THREE from 'three';
import { newStatus, type Shape, type Target } from './combat';

type Pt=[number,number,number];
type Vec=THREE.Vector3;
type Actor={id:1|2; pos:Vec; height?:number};
const TAU=2*Math.PI;
const UNIT_UP = new THREE.Vector3(0,1,0);
const xyz=(v:Vec):Pt=>[v.x,v.y,v.z];
const vec=(v:Pt)=>new THREE.Vector3().fromArray(v);
const wrap=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
const sat=(n:number)=>THREE.MathUtils.clamp(n,0,1);

// Só windup/CD, duração/raio e contagem de acertos explicitados no GDD são
// fixos. Larguras, alcance, dano de contato e cadência abaixo são propostas.
export const R12_EXTRA={
  chain:{wind:.8,range:24,halfWidth:.72,pull:8,cd:13,phase:2,color:0xff9e5c},
  spiral:{wind:1.2,duration:4,from:14,to:6,halfGap:Math.PI*.15,bodyRadius:.82,contact:16,contactCd:.65,cd:18,phase:2,color:0x85e3ab},
  mirror:{wind:1.15, cd:22, weakVolleyPeriod:2.5, weakVolleyDamage:7, hits:3, phase:2, exposure:3}
} as const;

/** Retângulo travado no começo do telegraph, sem giro ou tracking durante a esquiva. */
export type ChainFrame={from:Pt; angle:number;start:number};
export function chainCatch(f:ChainFrame,a:Actor,clear:(from:Vec,to:Vec)=>boolean) {
  const q=R12_EXTRA.chain, from=vec(f.from), mid=a.pos.clone().addScaledVector(UNIT_UP,(a.height??1.7)*.62);
  const dx=mid.x-from.x,dz=mid.z-from.z, sx=Math.sin(f.angle), sz=Math.cos(f.angle);
  const along=dx*sx+dz*sz, across=Math.abs(dx*sz-dz*sx);
  if(along<=0||along>q.range||across>q.halfWidth+.34||Math.abs(mid.y-from.y)>1.2||!clear(from,mid))return null;
  // Exact 8m no espaço livre; o consumidor usa Collision.move/ground para
  // encurtar em parede e evitar atravessar o próprio chefe.
  const d=Math.min(q.pull,Math.max(0,Math.hypot(dx,dz)-1.8));
  return new THREE.Vector3(-dx,0,-dz).normalize().multiplyScalar(d);
}
export class KarganSlagChain {
  private readyAt=0;
  frame:ChainFrame|null=null;
  ready(now:number,phase:number){return !this.frame && phase>=R12_EXTRA.chain.phase && now>=this.readyAt;}
  begin(now:number,phase:number,from:Vec,aim:Vec){
    if(!this.ready(now,phase))return null;
    const dx=aim.x-from.x,dz=aim.z-from.z;if(Math.hypot(dx,dz)<2)return null;
    this.readyAt=now+R12_EXTRA.chain.cd;
    return this.frame={from:xyz(from),angle:Math.atan2(dx,dz),start:now};
  }
  step(now:number,actors:readonly Actor[],clear:(from:Vec,to:Vec)=>boolean,pull:(id:Actor['id'],delta:Vec,from:Vec)=>void,originalChop:(target:Actor)=>void) {
    const f=this.frame;if(!f||now<f.start+R12_EXTRA.chain.wind)return;
    this.frame=null;
    let focus:Actor|undefined,dist=Infinity;
    const origin=vec(f.from);
    for(const a of actors){
      const delta=chainCatch(f,a,clear);
      if(!delta)continue;
      pull(a.id,delta,origin.clone());
      const d=origin.distanceToSquared(a.pos);
      if(d<dist){dist=d;focus=a;}
    }
    // O callback deve chamar a MESMA rotina de chop conforme aprovada, sem
    // reduzir windup, multiplicar dano ou reiniciar a animação por conta própria.
    if(focus)originalChop(focus);
  }
  clear(){this.frame=null;}
}

export type SpiralFrame={center:Pt;gap:number;start:number;};
export function constrictionRadius(f:SpiralFrame,now:number){
  const q=R12_EXTRA.spiral,p=sat((now-f.start-q.wind)/q.duration);
  return q.from+(q.to-q.from)*p;
}
export function constrictionPart(f:SpiralFrame,now:number,normIndex:number){
  const q=R12_EXTRA.spiral,r=constrictionRadius(f,now),a=f.gap+q.halfGap+sat(normIndex)*(TAU-q.halfGap*2);
  return new THREE.Vector3(f.center[0]+Math.sin(a)*r,f.center[1],f.center[2]+Math.cos(a)*r);
}
export function constrictionTouches(f:SpiralFrame,now:number,actor:Actor,ground:number){
  const q=R12_EXTRA.spiral,age=now-f.start;
  if(age<q.wind||age>q.wind+q.duration||actor.pos.y-ground>1.38)return false;
  const x=actor.pos.x-f.center[0],z=actor.pos.z-f.center[2];
  const off=Math.abs(wrap(Math.atan2(x,z)-f.gap));
  const radial=Math.abs(Math.hypot(x,z)-constrictionRadius(f,now));
  return off>=q.halfGap&&radial<=q.bodyRadius+.34;
}
export class VyraConstriction {
  private readyAt=0;
  private contactReady=new Map<Actor['id'],number>();
  frame:SpiralFrame|null=null;
  ready(now:number,phase:number){return !this.frame&&phase>=R12_EXTRA.spiral.phase&&now>=this.readyAt;}
  begin(now:number,phase:number,center:Vec,gapToward:Vec){
    if(!this.ready(now,phase))return null;
    this.readyAt=now+R12_EXTRA.spiral.cd;this.contactReady.clear();
    return this.frame={center:xyz(center),gap:Math.atan2(gapToward.x-center.x,gapToward.z-center.z),start:now};
  }
  step(now:number,people:readonly Actor[],floor:(x:number,z:number)=>number,contact:(id:Actor['id'],from:Vec,damage:number)=>void){
    const f=this.frame;if(!f)return;
    const q=R12_EXTRA.spiral;
    if(now>f.start+q.wind+q.duration){this.frame=null;return;}
    for(const a of people){
      if(now<(this.contactReady.get(a.id)??0)||!constrictionTouches(f,now,a,floor(a.pos.x,a.pos.z)))continue;
      this.contactReady.set(a.id,now+q.contactCd);
      contact(a.id,vec(f.center),q.contact);
    }
  }
  clear(){this.frame=null;}
}
/** Indicador explicitamente interrompido no vão da cauda: a abertura não depende de cor. */
export function drawConstrictionWarning(f:SpiralFrame, floor:(x:number,z:number)=>number) {
  const pts=Array.from({length:80},(_,i)=>{
    const p=constrictionPart(f,f.start,i/79);p.y=floor(p.x,p.z)+.08;return p;
  });
  const g=new THREE.Group();g.name='Vão de fuga da constrição';
  const arc=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),96,.07,5,false),new THREE.MeshBasicMaterial({color:R12_EXTRA.spiral.color,transparent:true,opacity:.76,depthWrite:false}));
  g.add(arc);
  const markMat=new THREE.MeshBasicMaterial({color:0xf4d17a,depthWrite:false});
  const geo=new THREE.ConeGeometry(.18,.48,4);
  for(const i of [0,pts.length-1]){
    const m=new THREE.Mesh(geo,markMat);
    m.position.copy(pts[i]);m.position.y+=.15;g.add(m);
  }
  return g;
}

export type MirrorFrame={
  start:number; slots:[Pt,Pt,Pt]; real:0|1|2;
  hits:number; shownHp:number;
};
let mirrorId=47000;
export class AetherionMirage implements Target {
  readonly isBoss=false; readonly destructible=true; readonly decoy=true; readonly cc=1;
  readonly st=newStatus();readonly radius=1.55; readonly height=2.5;
  dead=false; invuln=false; hp:number;
  readonly root=new THREE.Group();
  private readonly cm:THREE.MeshStandardMaterial;
  private readonly core:THREE.Object3D;
  private readonly shards:THREE.Object3D[]=[];
  constructor(readonly pos:Vec,readonly maxHp:number,readonly id=++mirrorId){
    this.hp=maxHp;this.root.position.copy(pos);this.root.name='Ilusão de Aetherion (sem coroa)';
    const cm=this.cm=new THREE.MeshStandardMaterial({flatShading:true,color:0x9cc8ee,emissive:0x669cec,emissiveIntensity:.72,roughness:.57,metalness:.21});
    const m=this.core=new THREE.Mesh(new THREE.OctahedronGeometry(1.27,0),cm);this.root.add(m);
    const trim=new THREE.MeshBasicMaterial({color:0xadddfa,transparent:true,opacity:.45,depthWrite:false});
    for(let i=0;i<3;i++){
      const ob=new THREE.Mesh(new THREE.TorusGeometry(1.75+i*.24,.038,5,36),trim);
      ob.rotation.set(.75+i*.42,.24+i*1.5,0);this.root.add(ob);
    }
    for(let i=0;i<7;i++){const s=new THREE.Mesh(new THREE.OctahedronGeometry(.20+i%3*.08,0),cm);this.shards.push(s);this.root.add(s);}
  }
  shapes():Shape[]{return this.dead?[]:[{t:'sphere',c:this.center(),r:this.radius,mult:1,crit:false}];}
  center(){return this.pos.clone();}
  push(){} interrupt(){}
  hurt(){this.hp=this.maxHp;this.cm.emissiveIntensity=1.2;} // Não gasta HP real.
  kill(){this.dead=true;}
  visual(now:number,dt:number){
    this.cm.emissiveIntensity=Math.max(.72,this.cm.emissiveIntensity-dt*2.8);
    this.root.position.y=this.pos.y+Math.sin(now*2)*.14;this.core.rotation.set(now*.6,now,0);
    for(const [i,s] of this.shards.entries()){const a=now*.85+i*TAU/this.shards.length;s.position.set(Math.cos(a)*2.1,Math.sin(now*1.3+i)*.54,Math.sin(a)*2.1);s.rotation.y=a;}
  }
}
export class AetherionBrokenMirror {
  private readyAt=0;
  private volleyAt=0;
  private accepted=new Set<number|string>();
  frame:MirrorFrame|null=null;
  ready(now:number,phase:number){return !this.frame&&phase>=R12_EXTRA.mirror.phase&&now>=this.readyAt;}
  begin(now:number,phase:number,slots:[Vec,Vec,Vec],real:0|1|2,hp:number){
    if(!this.ready(now,phase)||real<0||real>2||!Number.isFinite(hp)||hp<=0)return null;
    if(slots.some((p,i)=>slots.some((q,j)=>i!==j&&p.distanceToSquared(q)<9)))return null;
    const q=R12_EXTRA.mirror;
    this.readyAt=now+q.cd;this.volleyAt=now+q.wind+1.1;this.accepted.clear();
    return this.frame={start:now,slots:slots.map(xyz) as [Pt,Pt,Pt],real,hits:0,shownHp:hp};
  }
  /** Bons acertos no original, sem repetir ACK de convidado ou pellet já contado. */
  hitReal(now:number,uniqueHit:number|string,appliedDamage:number,dispel:(exposure:number)=>void) {
    const f=this.frame;
    if(!f||now<f.start+R12_EXTRA.mirror.wind||!Number.isFinite(appliedDamage)||appliedDamage<=0||this.accepted.has(uniqueHit))return false;
    this.accepted.add(uniqueHit);
    if(++f.hits===R12_EXTRA.mirror.hits){this.frame=null;dispel(R12_EXTRA.mirror.exposure);}
    return true;
  }
  /** Os falsos não executam a IA do núcleo. Só emitem esta rajada fraca. */
  step(now:number,volleyFrom:(p:Vec,damage:number)=>void) {
    const f=this.frame;if(!f||now<this.volleyAt)return;
    this.volleyAt=now+R12_EXTRA.mirror.weakVolleyPeriod;
    f.slots.forEach((p,i)=>{if(i!==f.real)volleyFrom(vec(p),R12_EXTRA.mirror.weakVolleyDamage);});
  }
  clear(){this.frame=null;this.accepted.clear();}
}
