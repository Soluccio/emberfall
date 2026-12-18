import * as THREE from 'three';
import {newStatus,type Target} from './combat';
import {STAGES} from './data';
import type {Game} from './game';

export const FAN={wind:1.1,angle:THREE.MathUtils.degToRad(14),dmg:.7,range:22,cooldown:7,color:0xff8651} as const;
export const BELL={wind:.65,radius:2.2,slow:1.2,slowFactor:.60,markDmg:1.3,hop:6,hopTime:.42,cooldown:10,hp:20,color:0xe1bb69} as const;
export type SentinelMove='fan'|'bell';
export const sentinelUnlocked=(idx:number,move:SentinelMove)=>idx>=STAGES.indexOf(move==='fan'?'ash2':'jade1');

/** Shootable trap, owned by the host; touching the radius consumes it once. */
export class SentinelBell implements Target {
  readonly destructible=true; readonly isBoss=false; readonly invuln=false; readonly cc=1;
  readonly radius=.40; readonly height=.76;
  hp:number=BELL.hp;readonly maxHp=BELL.hp;dead=false;used=false;readonly st=newStatus();
  readonly root=new THREE.Group();
  private point:THREE.Vector3;
  constructor(private g:Game,readonly id:number,readonly owner:number,readonly pos:THREE.Vector3){
    this.point=pos.clone().add(new THREE.Vector3(0,.37,0));
    this.root.name='sentinel-bell-'+id;this.root.position.copy(pos);
    const add=(geom:THREE.BufferGeometry,col:number,y:number,opacity=1)=>{
      const m=new THREE.Mesh(geom,new THREE.MeshBasicMaterial({color:col,opacity,transparent:opacity<1,depthWrite:opacity===1,side:THREE.DoubleSide}));
      m.position.y=y;this.root.add(m);
    };
    add(new THREE.RingGeometry(BELL.radius-.052,BELL.radius,48).rotateX(-Math.PI/2),BELL.color,.071,.65);
    add(new THREE.CylinderGeometry(.14,.31,.40,10),0xd8a44a,.32);
    add(new THREE.CylinderGeometry(.345,.34,.07,10),0xffd68f,.117);
    add(new THREE.SphereGeometry(.096,8,6),0xe7bb69,.56);
    add(new THREE.CylinderGeometry(.31,.28,.08,10),0x513b33,.045);
    g.scene.add(this.root);
  }
  center(){return this.point;}
  shapes(){return this.dead?[]:[{t:'cyl' as const,x:this.pos.x,z:this.pos.z,y0:this.pos.y,y1:this.pos.y+this.height,r:this.radius,mult:1,crit:false}];}
  hurt(){}
  push(){}
  interrupt(){}
  kill(){this.retire(false);}
  trigger(){this.retire(true);}
  private retire(triggered:boolean){
    if(this.dead)return;this.dead=true;this.used=triggered;this.hp=0;
    const p=this.point;
    this.g.fx.burst(p.x,p.y,p.z,triggered?19:12,4,.44,.28,BELL.color,4,.40);
    this.g.sfx(triggered?'bell_trigger':'shatter',this.pos,.82);
    if(triggered)this.g.fx.ring(p.x,this.pos.y+.09,p.z,BELL.color,.45,BELL.radius,.5);
    this.dispose();
  }
  dispose(){
    this.root.removeFromParent();
    this.root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
  }
}
