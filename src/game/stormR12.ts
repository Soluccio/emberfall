import * as THREE from 'three';
import { newStatus, type Target } from './combat';
import { STAGES } from './data';
import { safePlacement } from './guardian';
import type { Game } from './game';

export const VIGIA_JUMP = { wind: .60, reach: 10, radius: 3.5, dmg: .80, cooldown: 8, color: 0x9cdfff } as const;
export const VIGIA_PRISON = { wind: 1, duration: 7, tick: 2, hp: 30, slowFactor: .65, cooldown: 14, color: 0xc8f4ff } as const;
export type StormVertex = readonly [number,number,number];
export type StormTriangle = readonly [StormVertex,StormVertex,StormVertex];
export type VigiaMove = 'lightningJump'|'staticPrison';
export type VigiaPlan =
  { move:'lightningJump'; dest:THREE.Vector3; wind:number; cooldown:number } |
  { move:'staticPrison'; vertices:StormTriangle; wind:number; cooldown:number };
const Y = new THREE.Vector3(0,1,0);
export const vigiaUnlocked=(stage:number,id:string)=>
  id==='vigia' && stage>=STAGES.indexOf('storm2') && stage<STAGES.length;
const v3=(point:StormVertex)=>new THREE.Vector3(...point);
const asV=(point:THREE.Vector3):StormVertex=>[point.x,point.y,point.z];

function bodyClear(g:Game, pos:THREE.Vector3, radius:number,height:number) {
  return !g.col.boxes?.some(b=>b.y1>pos.y+.07&&b.y0<pos.y+height&&Math.abs(b.x-pos.x)<b.w/2+radius&&Math.abs(b.z-pos.z)<b.d/2+radius);
}
/** Same-floor volume and direct wall clearance. The supplied actor position is floating, not a ground origin. */
export function planVigiaJump(
  g:Game, airborne:THREE.Vector3, target:THREE.Vector3, radius:number,height:number, floatHeight:number,seed:number,
) {
  const ground=airborne.clone().addScaledVector(Y,-floatHeight);
  const forward=target.clone().sub(airborne).setY(0);
  const current=forward.length();
  if(current<.25)return null;
  forward.normalize();
  const sign=(seed&1)?1:-1, flee=current<10;
  const angles=flee?[180,145*sign,145*-sign,110*sign,110*-sign,90*sign,90*-sign]:
    [90*sign,90*-sign,130*sign,130*-sign,65*sign,65*-sign,180];
  let best:THREE.Vector3|null=null,score=-Infinity;
  for(const parameter of angles) for(const distance of [10,8,6,4.5]) {
    const direction=forward.clone().applyAxisAngle(Y,THREE.MathUtils.degToRad(parameter));
    const p=ground.clone().addScaledVector(direction,distance);
    const floor=safePlacement(g,ground,p.x,p.z,height+floatHeight,radius+.10);
    if(!floor)continue;
    const dest=floor.clone().addScaledVector(Y,floatHeight);
    if(!bodyClear(g,dest,radius,height))continue;
    if(g.nav?.idx&&g.nav.idx(dest.x,dest.z)<0)continue;
    const traveled=dest.distanceTo(airborne),dist=Math.hypot(dest.x-target.x,dest.z-target.z);
    if(traveled>VIGIA_JUMP.reach+1e-7||dist<2.8||(flee&&dist<current+2.8))continue;
    if(!g.col.los(airborne.clone().addScaledVector(Y,.35),dest.clone().addScaledVector(Y,.35)))continue;
    // Follow the design intent: get away from pressure, otherwise shift sideways.
    const flank=Math.abs(direction.dot(forward));
    const candidate=(flee?dist:-Math.abs(dist-14)*1.45+5*(1-flank))+traveled*.22;
    if(candidate>score){score=candidate;best=dest;}
  }
  return best;
}

/** Shrink/rotate the triangle deterministically to avoid walls, pits and overlaps. */
export function planStaticPrison(g:Game,target:THREE.Vector3,seed:number):StormTriangle|null{
  const phase=(seed%360)*Math.PI/180, origin=target.clone();
  origin.y=g.col.groundAt(origin.x,origin.z,.2,target.y,.7);
  if(origin.y<-8||Math.abs(origin.y-target.y)>1)return null;
  for(const size of [4.6,4.1,3.55,2.9])for(let spin=0;spin<6;spin++){
    const points:StormVertex[]=[];
    for(let i=0;i<3;i++){
      const angle=phase+spin*Math.PI/9+i*Math.PI*2/3;
      const p=safePlacement(g,origin,origin.x+Math.cos(angle)*size,origin.z+Math.sin(angle)*size,1.26,.36);
      if(!p||Math.abs(p.y-origin.y)>.42||
        (g.nav?.idx&&g.nav.idx(p.x,p.z)<0)||
        g.enemies?.some(e=>!e.dead&&e.pos.distanceTo(p)<Math.max(.66,e.radius+.29)))break;
      points.push(asV(p));
    }
    if(points.length!==3)continue;
    const vertices=points as unknown as StormTriangle;
    // Chords must also be open (no drawing a misleading boundary through walls).
    if(vertices.every((p,i)=>{
      const next=vertices[(i+1)%3], a=v3(p).addScaledVector(Y,.26), b=v3(next).addScaledVector(Y,.26);
      if(!g.col.los(a,b))return false;
      for(let j=1;j<7;j++){
        const q=v3(p).lerp(v3(next),j/7), y=g.col.groundAt(q.x,q.z,.17,q.y,.6);
        if(y<-8||Math.abs(y-q.y)>.5)return false;
      }
      return true;
    }))return vertices;
  }
  return null;
}

/** Signed barycentrics in the XZ plane plus the local ground plane. */
export function inStaticPrison(vertices:StormTriangle,pos:THREE.Vector3){
  const [a,b,c]=vertices;
  const det=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
  if(Math.abs(det)<1e-4)return false;
  const u=((b[2]-c[2])*(pos.x-c[0])+(c[0]-b[0])*(pos.z-c[2]))/det;
  const v=((c[2]-a[2])*(pos.x-c[0])+(a[0]-c[0])*(pos.z-c[2]))/det;
  const w=1-u-v;
  if(u<-.001||v<-.001||w<-.001)return false;
  const floor=u*a[1]+v*b[1]+w*c[1];
  return pos.y>=floor-.4&&pos.y<floor+2.5;
}

export const vigiaNovaContains=(ground:THREE.Vector3,p:THREE.Vector3)=>
  Math.hypot(p.x-ground.x,p.z-ground.z)<=VIGIA_JUMP.radius && p.y>=ground.y-.35&&p.y-ground.y<2.5;

/** Builds the precise warned perimeter. Reuse the same verts for replication/hit logic. */
export function drawPrisonEdge(vertices:StormTriangle,warning:boolean){
  const group=new THREE.Group();group.name=warning?'vigia-prison-warning':'vigia-prison-active';
  const color=warning?0xd6c2ff:VIGIA_PRISON.color, half=warning?.045:.07;
  for(let i=0;i<3;i++){
    const a=v3(vertices[i]),b=v3(vertices[(i+1)%3]);
    const across=b.clone().sub(a).cross(Y).normalize().multiplyScalar(half);
    const q=[a.clone().sub(across),a.clone().add(across),b.clone().sub(across),b.clone().add(across)];
    q.forEach(v=>v.y+=.075);
    const data=[q[0],q[1],q[2],q[2],q[1],q[3]].flatMap(v=>v.toArray());
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(data,3));
    group.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,transparent:true,
      opacity:warning?.66:.92,depthWrite:false})));
  }
  return group;
}
export function disposePrisonVisual(root:THREE.Object3D){
  root.removeFromParent();
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
}

export class StormPylon implements Target {
  readonly isBoss=false; readonly st=newStatus(); readonly destructible=true;
  readonly invuln=false; readonly radius=.36; readonly height=1.25; readonly cc=1;
  readonly maxHp=VIGIA_PRISON.hp;hp:number=VIGIA_PRISON.hp; dead=false;
  readonly root=new THREE.Group(); readonly point:THREE.Vector3;
  constructor(private readonly g:Game, readonly id:number, readonly pos:THREE.Vector3, private readonly breakPrison:()=>void){
    this.point=pos.clone().addScaledVector(Y,.65);
    this.root.name='vigia-static-pylon-'+id;this.root.position.copy(pos);
    const add=(geometry:THREE.BufferGeometry,color:number,y:number)=>{
      const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));m.position.y=y;this.root.add(m);
    };
    add(new THREE.CylinderGeometry(.28,.33,.12,6),0x353b65,.06);
    add(new THREE.CylinderGeometry(.11,.16,.85,6),0x798ead,.51);
    add(new THREE.TorusGeometry(.22,.035,5,12).rotateX(Math.PI/2),0xb3a5d9,.87);
    add(new THREE.OctahedronGeometry(.26),0xc2f3ff,1.01);
    g.scene.add(this.root);
  }
  center(){return this.point;}
  shapes(){return this.dead?[]:[{t:'cyl' as const,x:this.pos.x,z:this.pos.z,y0:this.pos.y,y1:this.pos.y+this.height,r:this.radius,mult:1,crit:false}];}
  hurt(){}
  push(){}
  interrupt(){}
  kill(){
    if(this.dead)return;
    this.dead=true;this.hp=0;
    const p=this.point;
    this.g.fx.burst(p.x,p.y,p.z,13,6,.48,.26,VIGIA_PRISON.color,5,.55);
    this.g.sfx('shatter',this.pos,.74);
    this.breakPrison();
  }
  dispose(){this.dead=true;disposePrisonVisual(this.root);}
}
export interface PrisonActor { id:1|2; pos:THREE.Vector3 }
/**
 * Host ticks only: 2,4,6s strikes. Guest replicas can reuse this constructor
 * for visuals/targets but must never invoke advanceAuthoritative().
 */
export class StaticPrison {
  readonly pylons:StormPylon[];
  readonly boundary:THREE.Group;
  remaining:number=VIGIA_PRISON.duration; private next:number=VIGIA_PRISON.tick;
  closed=false;
  constructor(g:Game,readonly id:number,readonly owner:number,readonly vertices:StormTriangle,readonly damage=20){
    this.boundary=drawPrisonEdge(vertices,false);g.scene.add(this.boundary);
    this.pylons=vertices.map((v,i)=>new StormPylon(g,id*3+i,v3(v),()=>this.close()));
  }
  advanceAuthoritative(dt:number,actors:readonly PrisonActor[],slow:(actor:PrisonActor,factor:number)=>void,
    strike:(point:THREE.Vector3)=>void,random:()=>number=Math.random){
    if(this.closed||!Number.isFinite(dt)||dt<=0)return;
    const time=Math.min(VIGIA_PRISON.duration,VIGIA_PRISON.duration-this.remaining+dt);
    this.remaining=Math.max(0,VIGIA_PRISON.duration-time);
    while(!this.closed&&this.next<=time+1e-8&&this.next<VIGIA_PRISON.duration){
      this.next+=VIGIA_PRISON.tick;
      const r=random(),i=THREE.MathUtils.clamp(Math.floor((Number.isFinite(r)?r:0)*3),0,2);
      strike(v3(this.vertices[i]));
    }
    if(this.remaining<=0){this.close();return;}
    for(const a of actors)if(inStaticPrison(this.vertices,a.pos))slow(a,VIGIA_PRISON.slowFactor);
  }
  close(){
    if(this.closed)return;
    this.closed=true;disposePrisonVisual(this.boundary);
    for(const p of this.pylons)p.dispose();
  }
}
/** Per-Vigia cooldown state. Calls are made from the host AI, then the move's windup is replicated. */
export class VigiaMoves {
  private jumpAt=0;private prisonAt=0;
  useJump(g:Game,stage:number,airborne:THREE.Vector3,target:THREE.Vector3,radius:number,height:number,float:number,seed:number):VigiaPlan|null{
    if(!vigiaUnlocked(stage,'vigia')||g.time<this.jumpAt)return null;
    const dest=planVigiaJump(g,airborne,target,radius,height,float,seed);
    if(!dest)return null;
    this.jumpAt=g.time+VIGIA_JUMP.cooldown;
    return {move:'lightningJump',dest,wind:VIGIA_JUMP.wind,cooldown:VIGIA_JUMP.cooldown};
  }
  usePrison(g:Game,stage:number,target:THREE.Vector3,seed:number,alreadyActive:boolean):VigiaPlan|null{
    if(!vigiaUnlocked(stage,'vigia')||alreadyActive||g.time<this.prisonAt)return null;
    const vertices=planStaticPrison(g,target,seed);
    if(!vertices)return null;
    this.prisonAt=g.time+VIGIA_PRISON.cooldown;
    return {move:'staticPrison',vertices,wind:VIGIA_PRISON.wind,cooldown:VIGIA_PRISON.cooldown};
  }
}
