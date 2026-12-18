// GDD §4, ataques novos. Estados determinísticos e pontuais; este módulo
// não escolhe ataques, não altera colisão/loot e não instala callbacks globais.
import * as THREE from 'three';
import { newStatus, type Shape, type Target } from './combat';

type Pt = [number,number,number];
type Vec = THREE.Vector3;
type Bounds = {x0:number; x1:number; z0:number; z1:number};
type Actor = {id:1|2; pos:Vec; height?:number};
const xyz=(v:Vec):Pt=>[v.x,v.y,v.z];
const clamp01=(f:number)=>THREE.MathUtils.clamp(f,0,1);
export const R12_MOVES={
  hammer:{wind:1,out:.82,back:.92,damage:30,cooldown:11,radius:1.02,color:0xeaa253},
  eggs:{wind:1.4,hp:50,hatch:6,cooldown:20,count:3,color:0x8de990},
  eclipse:{wind:1.3,duration:5,cooldown:16, radius:20, shardRadius:2.3,shardDamage:18,color:0x6742a2}
} as const;

// Martelo: caminho fixado ANTES do windup, compartilhado por render e impacto.
export type HammerFrame={origin:Pt;tip:Pt;curve:Pt;start:number};
const HAMMER_END=R12_MOVES.hammer.wind+R12_MOVES.hammer.out+R12_MOVES.hammer.back;
export function hammerPoint(f:HammerFrame, fraction:number, target=new THREE.Vector3()) {
  const t=clamp01(fraction), u=1-t;
  return target.set(
    u*u*f.origin[0]+2*u*t*f.curve[0]+t*t*f.tip[0],
    u*u*f.origin[1]+2*u*t*f.curve[1]+t*t*f.tip[1],
    u*u*f.origin[2]+2*u*t*f.curve[2]+t*t*f.tip[2]
  );
}
function hammerProgress(age:number){
  const p=age-R12_MOVES.hammer.wind;
  return clamp01(p<=R12_MOVES.hammer.out ? p/R12_MOVES.hammer.out : 1-(p-R12_MOVES.hammer.out)/R12_MOVES.hammer.back);
}
function squaredDistanceToSegment(p:Vec,a:Vec,b:Vec){
  const ab=b.clone().sub(a);
  const f=clamp01(p.clone().sub(a).dot(ab)/(ab.lengthSq()||1));
  return p.distanceToSquared(a.clone().addScaledVector(ab,f));
}
export class KarganHammer {
  private readyAt=0; private lastAge=0; private hit=[new Set<Actor['id']>(),new Set<Actor['id']>()];
  frame: HammerFrame|null=null;
  ready(now:number,phase:number){return phase>=1 && now>=this.readyAt && !this.frame;}
  get hasHammer(){return !this.frame||this.lastAge<R12_MOVES.hammer.wind;}
  /** Impede a troca do chop/charge existentes enquanto o martelo está fora da mão. */
  available<T extends string>(normal:T[]):T[] {
    return this.hasHammer ? normal : normal.filter(id=>id==='wave'||id==='embers');
  }
  begin(now:number,phase:number,origin:Vec,aim:Vec,b:Bounds,floor:(x:number,z:number)=>number){
    if(!this.ready(now,phase))return null;
    const dx=aim.x-origin.x,dz=aim.z-origin.z, dist=Math.hypot(dx,dz);if(dist<2)return null;
    const reach=Math.min(23,Math.max(8,dist+3)),x=dx/dist,z=dz/dist;
    const tipX=THREE.MathUtils.clamp(origin.x+x*reach,b.x0+2,b.x1-2);
    const tipZ=THREE.MathUtils.clamp(origin.z+z*reach,b.z0+2,b.z1-2);
    const tip:Pt=[tipX,floor(tipX,tipZ)+1.04,tipZ];
    const bow=Math.min(4.1,reach*.25);
    const curveX=THREE.MathUtils.clamp((origin.x+tipX)*.5-z*bow*2,b.x0+2,b.x1-2);
    const curveZ=THREE.MathUtils.clamp((origin.z+tipZ)*.5+x*bow*2,b.z0+2,b.z1-2);
    this.frame={origin:xyz(origin),tip,curve:[curveX,Math.max(origin.y,tip[1])+1.15,curveZ],start:now};
    this.readyAt=now+R12_MOVES.hammer.cooldown;
    this.lastAge=0;this.hit[0].clear();this.hit[1].clear();
    return this.frame;
  }
  position(now:number){
    const f=this.frame;
    if(!f)return null;
    const age=now-f.start;
    return age>=R12_MOVES.hammer.wind&&age<HAMMER_END?hammerPoint(f,hammerProgress(age)):null;
  }
  step(now:number,people:readonly Actor[],damage:(id:Actor['id'],from:Vec,n:number)=>void){
    const f=this.frame;if(!f)return;
    const age=Math.max(this.lastAge,Math.min(HAMMER_END,now-f.start)), turn=R12_MOVES.hammer.wind+R12_MOVES.hammer.out;
    const leg=(from:number,to:number,pass:number)=>{
      if(to<=from)return;
      const n=Math.max(1,Math.ceil((to-from)*70));
      let prev=hammerPoint(f,hammerProgress(from));
      for(let i=1;i<=n;i++){
        const p=hammerPoint(f,hammerProgress(from+(to-from)*(i/n)));
        for(const a of people){
          if(this.hit[pass].has(a.id))continue;
          const center=a.pos.clone().add(new THREE.Vector3(0,(a.height??1.7)*.53,0));
          if(squaredDistanceToSegment(center,prev,p)>R12_MOVES.hammer.radius**2)continue;
          this.hit[pass].add(a.id);damage(a.id,p,R12_MOVES.hammer.damage);
        }
        prev=p;
      }
    };
    leg(Math.max(this.lastAge,R12_MOVES.hammer.wind),Math.min(age,turn),0);
    leg(Math.max(this.lastAge,turn),age,1);
    this.lastAge=age;
    if(age>=HAMMER_END)this.frame=null;
  }
  /** Morte/fim de mapa; a transição de fase pode deixar a ida/volta terminar. */
  cancel(){this.frame=null;}
}
export function drawHammerWarning(frame:HammerFrame,floor:(x:number,z:number)=>number){
  const pts=Array.from({length:25},(_,i)=>{const p=hammerPoint(frame,i/24);p.y=floor(p.x,p.z)+.07;return p;});
  const group=new THREE.Group();
  const solid=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),40,.051,6,false),new THREE.MeshBasicMaterial({color:R12_MOVES.hammer.color,transparent:true,opacity:.74,depthWrite:false}));
  group.add(solid);
  const dashMat=new THREE.MeshBasicMaterial({color:0xffedba,transparent:true,opacity:.83,depthWrite:false});
  const markGeo=new THREE.ConeGeometry(.14,.38,3);
  for(let i=3;i<22;i+=3){
    const mark=new THREE.Mesh(markGeo,dashMat);mark.position.copy(pts[i]);mark.position.y+=.04;mark.rotateX(Math.PI/2);mark.rotateY(Math.atan2(pts[i+1].x-pts[i].x,pts[i+1].z-pts[i].z));group.add(mark);
  }
  return group;
}

// Ovos não contam como abates/loot: o caminho normal de Target.destructible chama apenas kill().
export type JadeEggFrame = [id:number,pos:Pt,hp:number,born:number];
const EGG_ID_START=37000;
let eggID=EGG_ID_START;
export class JadeEgg implements Target {
  readonly isBoss=false; readonly destructible=true; readonly cc=1;
  readonly maxHp=R12_MOVES.eggs.hp; hp:number=R12_MOVES.eggs.hp; readonly radius=.62; readonly height=1.15;
  st=newStatus(); dead=false; invuln=false; crack=0;
  readonly root=new THREE.Group();
  private readonly skin:THREE.MeshStandardMaterial;
  constructor(readonly pos:Vec,readonly born:number,private readonly onBreak:((e:JadeEgg)=>void)|null=null,readonly id=++eggID){
    const material=this.skin=new THREE.MeshStandardMaterial({color:0x43734e,roughness:.42,metalness:.08,emissive:0x275d37,emissiveIntensity:.42,flatShading:true});
    const hull=new THREE.Mesh(new THREE.IcosahedronGeometry(.56,2),material);hull.position.y=.60;hull.scale.set(.87,1.21,.91);this.root.add(hull);
    const rootMat=new THREE.MeshStandardMaterial({color:0x9a8344,roughness:.7,metalness:.25});
    const geo=new THREE.ConeGeometry(.12,.47,4);
    for(let i=0;i<7;i++){
      const a=i*2*Math.PI/7, x=Math.cos(a),z=Math.sin(a);const thorn=new THREE.Mesh(geo,rootMat);
      thorn.position.set(x*.48,.18,z*.48);thorn.rotation.set(z*.58,0,-x*.58);this.root.add(thorn);
    }
    const lineMaterial=new THREE.MeshBasicMaterial({color:0x99efa0,transparent:true,opacity:.74});
    for(let i=0;i<3;i++){const a=i*2*Math.PI/3,x=Math.cos(a),z=Math.sin(a);
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x*.25,.92,z*.25),new THREE.Vector3(x*.42-z*.08,.73,z*.42+x*.08),
        new THREE.Vector3(x*.50+z*.05,.64,z*.50-x*.05),new THREE.Vector3(x*.47-z*.05,.54,z*.47+x*.05)
      ]),lineMaterial);this.root.add(line);
    }
    this.root.name='Ovo de Jade';this.root.position.copy(pos);
  }
  center(){return this.pos.clone().add(new THREE.Vector3(0,.60,0));}
  shapes():Shape[]{return this.dead?[]:[{t:'sphere',c:this.center(),r:this.radius,mult:1,crit:false}];}
  // API de combate; não empurra, não atordoa, nem aplica efeitos elementais.
  push(){} interrupt(){} hurt(){this.crack=.15;}
  kill(){if(!this.dead){this.dead=true;this.hp=0;this.onBreak?.(this);}}
  updateVisual(now:number,dt:number){
    this.crack=Math.max(0,this.crack-dt);const f=clamp01((now-this.born)/R12_MOVES.eggs.hatch), cracked=1-this.hp/this.maxHp;
    this.skin.emissiveIntensity=.44+f*.52+cracked*.58+(this.crack>0?.7:0);
    this.root.rotation.z=Math.sin(f*f*36)*.075*f;
  }
  frame():JadeEggFrame{return [this.id,xyz(this.pos),this.hp,this.born];}
  dispose(){disposeR12Object(this.root);}
}
export class VyraBrood {
  private readyAt=0;
  private lay:{until:number;places:Vec[]}|null=null;
  readonly eggs:JadeEgg[]=[];
  constructor(private readonly scene:THREE.Scene,private readonly poisonPool:(p:Vec)=>void,private readonly spawnBuffedRusher:(p:Vec)=>void){}
  ready(now:number){return !this.lay&&now>=this.readyAt;}
  begin(now:number,places:readonly Vec[]){
    if(!this.ready(now)||places.length!==R12_MOVES.eggs.count)return false;
    this.readyAt=now+R12_MOVES.eggs.cooldown;
    this.lay={until:now+R12_MOVES.eggs.wind,places:places.map(p=>p.clone())};
    return true;
  }
  get laying(){return !!this.lay;}
  step(now:number,dt:number){
    if(this.lay&&now>=this.lay.until){
      for(const p of this.lay.places){const egg=new JadeEgg(p,this.lay.until,e=>this.poisonPool(e.pos.clone()));this.eggs.push(egg);this.scene.add(egg.root);}
      this.lay=null;
    }
    for(let i=this.eggs.length-1;i>=0;i--){
      const e=this.eggs[i];e.updateVisual(now,dt);
      if(!e.dead&&now<e.born+R12_MOVES.eggs.hatch)continue;
      if(!e.dead)this.spawnBuffedRusher(e.pos.clone());
      e.dispose();this.eggs.splice(i,1);
    }
  }
  frames(){return this.eggs.filter(e=>!e.dead).map(e=>e.frame());}
  clear(){this.lay=null;for(const e of this.eggs)e.dispose();this.eggs.length=0;}
}

// Fase II: render, cálculo de deslocamento e agenda dos impactos do poço
// compartilham o mesmo evento/timestamp. Deslocamento não é hit/knockback.
export type EclipseFrame={center:Pt;start:number;shards:Array<{p:Pt;at:number}>};
const ECLIPSE_END=R12_MOVES.eclipse.wind+R12_MOVES.eclipse.duration;
export function eclipsePull(f:EclipseFrame,now:number,playerPos:Vec,dt:number,dashing:boolean,clear:(from:Vec,to:Vec)=>boolean){
  const dv=new THREE.Vector3();
  const age=now-f.start;if(age<R12_MOVES.eclipse.wind||age>ECLIPSE_END||dashing||dt<=0)return dv;
  const center=new THREE.Vector3().fromArray(f.center);
  const x=center.x-playerPos.x,z=center.z-playerPos.z,d=Math.hypot(x,z),r=R12_MOVES.eclipse.radius;
  if(d<.15||d>=r||!clear(center.clone().add(new THREE.Vector3(0,.70,0)),playerPos.clone().add(new THREE.Vector3(0,.80,0))))return dv;
  const force=(1-d/r)*4.5+.6;
  const move=Math.min(d-.12,force*Math.min(.05,dt));
  return dv.set(x/d*move,0,z/d*move);
}
export class AetherionEclipse {
  private readyAt=0;
  private warned=new Set<number>();
  private landed=new Set<number>();
  frame:EclipseFrame|null=null;
  ready(now:number,phase:number){return phase>=2&&now>=this.readyAt&&!this.frame;}
  begin(now:number,phase:number,center:Vec,points:readonly Vec[]){
    if(!this.ready(now,phase)||!points.length)return null;
    this.readyAt=now+R12_MOVES.eclipse.cooldown;
    this.warned.clear();this.landed.clear();
    this.frame={center:xyz(center),start:now,shards:points.slice(0,5).map((p,i)=>({p:xyz(p),at:now+R12_MOVES.eclipse.wind+.8+i*.85}))};
    return this.frame;
  }
  step(now:number, mark:(p:Vec, seconds:number)=>void, impact:(p:Vec,n:number,r:number)=>void) {
    const f=this.frame;if(!f)return;
    for(const [i,s] of f.shards.entries()){
      if(!this.warned.has(i)&&now>=s.at-.60&&now<s.at){this.warned.add(i);mark(new THREE.Vector3().fromArray(s.p),s.at-now);}
      if(!this.landed.has(i)&&now>=s.at){this.landed.add(i);impact(new THREE.Vector3().fromArray(s.p),R12_MOVES.eclipse.shardDamage,R12_MOVES.eclipse.shardRadius);}
    }
    if(now>=f.start+ECLIPSE_END)this.frame=null;
  }
  cancel(){this.frame=null;}
}
export function drawEclipseRing(frame:EclipseFrame){
  const root=new THREE.Group(), alpha=.82;
  const mat=new THREE.MeshBasicMaterial({color:0x201930,transparent:true,opacity:alpha,side:THREE.DoubleSide,depthWrite:false});
  const edge=new THREE.MeshBasicMaterial({color:0x9b78cc,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false});
  for(const [r0,r1,m] of [[5.6,6.2,mat],[6.2,6.27,edge],[19.92,20,edge]] as const){
    const ring=new THREE.Mesh(new THREE.RingGeometry(r0,r1,64),m);ring.rotation.x=-Math.PI*.5;root.add(ring);
  }
  root.position.fromArray(frame.center);root.position.y+=.13;root.name='Eclipse gravitacional';
  return root;
}
export function disposeR12Object(root:THREE.Object3D){
  root.removeFromParent();
  const geo=new Set<THREE.BufferGeometry>(),mat=new Set<THREE.Material>();
  root.traverse(o=>{const m=o as THREE.Mesh;if(m.geometry)geo.add(m.geometry);if(m.material){if(Array.isArray(m.material))for(const each of m.material)mat.add(each);else mat.add(m.material);}});
  for(const g of geo)g.dispose();for(const m of mat)m.dispose();
}
