import * as THREE from 'three';
import { newStatus, type Target } from './combat';
import { STAGES } from './data';
import type { Game } from './game';

export const SHIELD = { wind:.55, travel:.35, distance:5, recover:1, cooldown:6, width:1.65, color:0xff793d } as const;
export const OATH = { wind:.90, radius:6, hp:40, cooldown:14, color:0xefc862 } as const;
export type GuardianMove = 'shield'|'oath';
export const guardianUnlocked=(idx:number, move:GuardianMove)=>idx>=STAGES.indexOf(move==='shield'?'ash2':'jade1');
export const inOath=(banner:GuardianBanner|null|undefined, pos:THREE.Vector3)=>
  !!banner && !banner.dead && Math.hypot(banner.pos.x-pos.x,banner.pos.z-pos.z)<=OATH.radius && Math.abs(banner.pos.y-pos.y)<3;

/** A shot target without any enemy kill rewards, kill effects or elemental stacks. */
export class GuardianBanner implements Target {
  readonly destructible=true;
  readonly isBoss=false; readonly st=newStatus(); readonly maxHp=OATH.hp; hp:number=OATH.hp;
  readonly radius=.42;readonly height=1.92;readonly cc=1;
  readonly invuln=false; dead=false;
  readonly root=new THREE.Group();
  private readonly life=new THREE.Group();
  private readonly fill:THREE.Mesh;
  private readonly centerPoint:THREE.Vector3;
  constructor(private g:Game,readonly id:number,readonly pos:THREE.Vector3,readonly yaw:number) {
    this.centerPoint=pos.clone().add(new THREE.Vector3(0,1.02,0));
    const add=(geometry:THREE.BufferGeometry,color:number,x:number,y:number,z:number,opacity=1)=>{
      const material=new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide});
      const m=new THREE.Mesh(geometry,material); m.position.set(x,y,z);this.root.add(m);return m;
    };
    this.root.name='guardian-oath-'+id;
    this.root.position.copy(pos);this.root.rotation.y=yaw;
    add(new THREE.RingGeometry(OATH.radius-.11,OATH.radius,72).rotateX(-Math.PI/2), OATH.color,0,.08,0,.69);
    add(new THREE.CylinderGeometry(.06,.085,1.92,8),0x8c522d,0,.96,0);
    add(new THREE.BoxGeometry(.75,.11,.11),0xe7ab58,0,1.82,0);
    add(new THREE.BoxGeometry(.65,.83,.07),0x9b3923,0,1.38,0);
    const crest=add(new THREE.OctahedronGeometry(.19),0xffd675,0,1.43,.07);crest.scale.set(1,1.4,.35);
    const bar=(col:number,w:number,y:number)=>{
      const m=new THREE.Mesh(new THREE.PlaneGeometry(w,.071),new THREE.MeshBasicMaterial({color:col,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));
      m.position.set(0,y,.004*y);this.life.add(m);m.renderOrder=8;return m;
    };
    bar(0x29180e,.68,0);
    this.fill=bar(OATH.color,.65,.003);this.fill.position.z=.02;this.fill.renderOrder=9;
    this.life.position.set(0,2.07,0);this.root.add(this.life);
    g.scene.add(this.root);
  }
  center(){return this.centerPoint;}
  shapes(){return this.dead?[]:[{t:'cyl' as const,x:this.pos.x,z:this.pos.z,y0:this.pos.y,y1:this.pos.y+this.height,r:this.radius,mult:1,crit:false}];}
  update(){this.fill.scale.x=Math.max(0,this.hp/this.maxHp);this.life.rotation.y=this.g.player.yaw-this.yaw;}
  hurt(){this.update();}
  push(){}
  interrupt(){}
  kill(){
    if(this.dead)return;
    this.dead=true;this.hp=0;
    const p=this.center();
    this.g.fx.burst(p.x,p.y,p.z,18,5,.55,.27,OATH.color,6,.46);
    this.g.sfx('shatter',this.pos,.65);
    this.dispose();
  }
  dispose(){
    this.root.removeFromParent();
    this.root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
  }
}

/** Stable throw/plant site on a supported floor, with horizontal clearance. */
export function safePlacement(g:Game, origin:THREE.Vector3, x:number,z:number, height:number, radius:number) {
  const y=g.col.groundAt(x,z,.18,origin.y,.65);
  if(y < -8 || Math.abs(y-origin.y)>.8) return null;
  if(g.col.boxes?.some(b=>b.y1>y+.07&&b.y0<y+height&&Math.abs(b.x-x)<b.w/2+radius&&Math.abs(b.z-z)<b.d/2+radius))return null;
  const p=new THREE.Vector3(x,y,z);
  if(!g.col.los(origin.clone().add(new THREE.Vector3(0,.65,0)),p.clone().add(new THREE.Vector3(0,.55,0))))return null;
  return p;
}
