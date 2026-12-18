// R12 §4: jogos solo/anfitrião resolvem ataques. Convidado só projeta os
// estados recebidos e move seu próprio jogador pela colisão existente.
import * as T from 'three';
import { BossR12Director, type BossR12Frame } from './bossR12Director';
import {
  R12_MOVES, JadeEgg, eclipsePull, hammerPoint, drawHammerWarning, drawEclipseRing, disposeR12Object
} from './bossR12';
import type { Boss } from './bosses';
import { AetherionMirage, R12_EXTRA, constrictionPart, drawConstrictionWarning } from './bossR12Extra';
import type { Game } from './game';

type Vec=T.Vector3;
type Pt=[number,number,number];
const p3=(p:Pt)=>new T.Vector3().fromArray(p);
const vv=(p:unknown):p is Pt=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=500);
const stamp=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0;

export class BossR12Live {
  private owner:Boss|null=null;
  private director:BossR12Director|null=null;
  private latest:BossR12Frame|null=null;
  private received=0;
  private readonly remoteEggs=new Map<number,JadeEgg>();
  private hammerWarn:T.Group|null=null;
  private hammerBody:T.Group|null=null;
  private eclipseRing:T.Group|null=null;
  private eclipseStart=-1;
  private readonly marked=new Set<number>();
  private readonly shardDraw=new Map<number,T.Mesh>();
  private hammerStamp=-1;
  private eggSeen=new Set<number>();
  private readonly remoteMirages=new Map<number,AetherionMirage>();
  private chainMark:ReturnType<Game['fx']['tele']>|null=null;
  private chainStamp=-1;
  private spiralMark:T.Group|null=null;
  private spiralStamp=-1;
  private splitStamp=-1;
  private mirrorTeleported=-1;
  private hitSerial=0;
  constructor(private readonly g:Game){}

  start(b:Boss){
    this.clear();
    this.owner=b;
    const g=this.g;
    if(g.expedition?.guest)return;
    this.director=new BossR12Director({
      scene:g.scene,
      actors:()=>this.people(),
      floor:(x,z)=>this.floor(x,z),
      clearLine:(from,to)=>g.col.los(from,to),
      damage:(id,from,n,move)=>this.hit(id,n,from,move==='hammer'?'fire':'poison'),
      pullChain:(id,d,from)=>{
        if(id===1)this.applyChainPull(d);
        else g.expedition?.bossPull(d,from);
      },
      startOriginalChop:a=>{
        // O anfitrião já deslocou sua posição; o convidado ainda vai receber
        // o evento confiável. Use o mesmo destino colidido para o chop.
        const target=a.pos.clone();
        if(a.id===2){
          const f=b.pos.clone().sub(target).setY(0);
          const d=Math.min(8,Math.max(0,f.length()-1.8));f.normalize().multiplyScalar(d);
          g.col.move(target,f.x,f.z,.43,a.height??1.7,.55);
        }
        b.followChainChop(target);
      },
      spawnBuffedRusher:p=>{
        const e=g.spawnEnemy('corredor',p.x,p.z);
        e.rewardless=true; e.hp=e.maxHp=Math.round(e.maxHp*1.25); e.dmgMul*=1.2;
        e.buff=6;g.sfx('roar',p,.67);
      },
      poisonPool:p=>{
        g.addZone({x:p.x,y:p.y,z:p.z,r:2.35,warn:.12,active:6,dps:7,el:'poison',color:0x87af52,kind:'dot'});
        g.sfx('poison',p,.83);g.fx.burst(p.x,p.y+.35,p.z,24,5,.5,.25,0xc8ed8a,4,.6);
      },
      markShard:(p,seconds)=>{g.fx.tele(p.x,p.y,p.z,R12_MOVES.eclipse.shardRadius,seconds,0xb188e7);},
      impactShard:(p,n,r)=>{
        g.sfx('slam',p,.72);g.fx.ring(p.x,p.y+.09,p.z,0xb188e7,.30,r+.25,.45);
        g.fx.burst(p.x,p.y+.45,p.z,26,7,.7,.33,0xc5aae9,5,.6);
        const center=p.clone().add(new T.Vector3(0,1.35,0));
        for(const actor of this.people())if(Math.hypot(p.x-actor.pos.x,p.z-actor.pos.z)<r&&actor.pos.y-p.y<2.65&&g.col.los(center,actor.pos.clone().add(new T.Vector3(0,.9,0))))this.hit(actor.id,n,p,'elec');
      },
      mirrorVolley:(from,n)=>{
        const ps=this.people();const aim=[...ps].sort((a,b)=>a.pos.distanceToSquared(from)-b.pos.distanceToSquared(from))[0]?.pos;
        if(!aim)return;
        const a=Math.atan2(aim.x-from.x,aim.z-from.z);
        for(const dx of [-.16,.16]){
          const v=new T.Vector3(Math.sin(a+dx)*14,Math.max(-4,Math.min(2,(aim.y+1-from.y)*.4)),Math.cos(a+dx)*14);
          g.spawnEProj({pos:from.clone(),vel:v,r:.26,dmg:n,el:'elec',kind:'orb',life:4,grav:0,color:0x91a8d5,owner:b.id});
        }
        g.sfx('eshoot',from,.43);
      },
      exposeTrueCore:seconds=>{b.vuln=Math.max(b.vuln,seconds);g.bossBanner('Espelho partido · Núcleo exposto');g.sfx('pulse',b.pos,.85);}
    });
  }
  private people():Array<{id:1|2;pos:Vec;height:number}>{
    const g=this.g, q=g.expedition, actors:Array<{id:1|2;pos:Vec;height:number}>=[];
    if(g.player.hp>0)actors.push({id:1,pos:q?.unsimulatedHostPosition??g.player.pos,height:g.crouched?1.13:1.68});
    const pos=q?.remote;if(pos)actors.push({id:2,pos,height:q?.peer?.crouched?1.13:1.68});
    return actors;
  }
  private hit(id:1|2,n:number,from:Vec,el:'fire'|'poison'|'elec'){
    if(id===2)this.g.expedition?.hurtGuest(n,from,{el});
    else this.g.hitPlayer(n,from,{el});
  }
  private floor(x:number,z:number){return Math.max(0,this.g.col.groundAt(x,z,.25,3,.5));}
  private points(around:Vec,n:number,min:number,max:number){
    const g=this.g,b=g.map.def.b,pts:Vec[]=[];
    const offset=Math.atan2(around.z,around.x);
    for(let j=0;j<48&&pts.length<n;j++){
      const a=offset+j*2.3999632297,r=min+(max-min)*((j%7)/6);
      const x=T.MathUtils.clamp(around.x+Math.cos(a)*r,b.x0+2,b.x1-2);
      const z=T.MathUtils.clamp(around.z+Math.sin(a)*r,b.z0+2,b.z1-2);
      const grid=g.nav.idx(x,z);
      if(grid<0||!g.nav.ok[grid]||g.col.inPit(x,z)||pts.some(p=>Math.hypot(p.x-x,p.z-z)<2.55))continue;
      pts.push(new T.Vector3(x,this.floor(x,z),z));
    }
    return pts;
  }
  beginHammer(b:Boss,aim:Vec,hand?:Vec){
    const g=this.g,d=this.director;if(b!==this.owner||!d||b.last==='r12hammer')return false;
    const start=b.pos.clone().add(new T.Vector3(Math.sin(b.yaw)*1.3,1.26,Math.cos(b.yaw)*1.3));
    // A mão serve de referência horizontal; limitar a altura mantém o arco
    // legível e dentro da altura de combate, independentemente do rig no frame.
    if(hand&&hand.distanceTo(start)<2.2){start.x=hand.x;start.z=hand.z;}
    if(!d.hammer.begin(g.time,b.phase,start,aim,g.map.def.b,(x,z)=>this.floor(x,z)))return false;
    g.bossBanner('Martelo Bumerangue · Esquive para o lado');g.sfx('telegraph',start,.9);return true;
  }
  hammerHeld(){
    return this.director?.hammer.hasHammer ?? (!this.latest?.hammer || this.viewTime()<this.latest.hammer.start+R12_MOVES.hammer.wind);
  }
  hammerOptions(list:string[]){return this.director?.hammer.available(list)??list;}
  beginEggs(b:Boss){
    const d=this.director,g=this.g;if(b!==this.owner||!d||!d.eggs.ready(g.time)||b.last==='r12eggs')return false;
    const points=this.points(b.pos,3,3.2,7.8);if(!d.eggs.begin(g.time,points))return false;
    g.bossBanner('Ovos de Jade · Destrua antes que choquem');g.sfx('telegraph',b.pos,.82);return true;
  }
  beginEclipse(b:Boss,aim:Vec){
    const d=this.director,g=this.g;if(b!==this.owner||!d||!d.eclipse.ready(g.time,b.phase)||d.mirror.frame||b.last==='r12eclipse')return false;
    const bounds=g.map.def.b, x=(bounds.x0+bounds.x1)/2,z=(bounds.z0+bounds.z1)/2;
    const p=new T.Vector3(x,this.floor(x,z),z);
    const points=this.points(aim,5,1.6,8.4);
    if(!d.eclipse.begin(g.time,b.phase,p,points))return false;
    g.bossBanner('Eclipse Gravitacional · Esquive ou use os pilares');g.sfx('boss_eclipse',p,.95);return true;
  }
  beginChain(b:Boss,aim:Vec){
    const g=this.g,d=this.director;
    if(b!==this.owner||!d||!d.hammer.hasHammer||b.last==='r12chain')return false;
    const origin=b.pos.clone().add(new T.Vector3(0,1.16,0));
    if(!d.chain.begin(g.time,b.phase,origin,aim))return false;
    g.bossBanner('Corrente de Escória · Saia da linha ou use cobertura');g.sfx('boss_chain',origin,.9);
    return true;
  }
  applyChainPull(delta:Vec){
    if(delta.length()>8.01||!delta.toArray().every(Number.isFinite))return;
    const g=this.g,p=g.player;
    if(p.hp>0&&g.state==='playing')g.col.move(p.pos,delta.x,delta.z,.43,g.crouched?1.12:1.72,.55);
  }
  beginSpiral(b:Boss,aim:Vec){
    const g=this.g,d=this.director;
    if(b!==this.owner||!d||b.last==='r12spiral')return false;
    const area=g.map.def.b, x=T.MathUtils.clamp(aim.x,area.x0+15,area.x1-15), z=T.MathUtils.clamp(aim.z,area.z0+15,area.z1-15);
    const center=new T.Vector3(x,this.floor(x,z),z);
    const toward=aim.distanceToSquared(center)>.2?aim:b.pos;
    if(!d.spiral.begin(g.time,b.phase,center,toward))return false;
    g.bossBanner('Espiral de Constrição · Saia pela abertura');g.sfx('telegraph',center,.89);
    return true;
  }
  spiralPose(n:number, lift:number){
    const f=(this.frame()??this.latest)?.spiral,now=this.viewTime();
    if(!f||now<f.start+R12_EXTRA.spiral.wind)return null;
    const p=constrictionPart(f,now,n);p.y=this.floor(p.x,p.z)+lift;return p;
  }
  beginMirror(b:Boss,aim:Vec){
    const g=this.g,d=this.director;
    if(b!==this.owner||!d||!d.mirror.ready(g.time,b.phase)||d.eclipse.frame||b.last==='r12mirror')return false;
    const p=this.points(aim,3,6,11);
    if(p.length!==3)return false;
    const lift=b.center().y-b.pos.y;
    p.forEach(x=>{x.y+=lift;});
    const real=Math.floor(Math.random()*3) as 0|1|2;
    if(!d.mirror.begin(g.time,b.phase,p as [Vec,Vec,Vec],real,b.hp))return false;
    g.bossBanner('Espelho Partido · Procure a coroa-pagode');g.sfx('boss_eclipse',b.pos,.73);
    return true;
  }
  mirrorActive(){return !!(this.frame()??this.latest)?.mirror;}
  hitTrueCore(t:{isBoss:boolean},n:number){if(t===this.owner&&n>0)this.director?.hitTrueCore(this.g.time,++this.hitSerial,n);}
  targets(){return this.director?.targets()??[...this.remoteEggs.values(),...this.remoteMirages.values()].filter(e=>!e.dead);}
  frame(){return this.director?.frame(this.g.time)??undefined;}
  tick(dt:number){
    const g=this.g;
    if(this.owner?.dead)return;
    this.director?.tickHost(g.time,dt);
    const f=this.frame()??this.latest;if(!f)return;
    if(this.director&&this.owner&&f.mirror&&g.time>=f.mirror.start+R12_EXTRA.mirror.wind&&this.mirrorTeleported!==f.mirror.start){
      const p=p3(f.mirror.slots[f.mirror.real]);
      this.mirrorTeleported=f.mirror.start;
      this.owner.pos.set(p.x,this.floor(p.x,p.z),p.z);
    }
    const now=this.viewTime();
    const e=f.eclipse;
    if(e){
      const delta=eclipsePull(e,now,g.player.pos,dt,g.player.dashT>0,(a,b)=>g.col.los(a,b));
      if(delta.lengthSq()>0)g.col.move(g.player.pos,delta.x,delta.z,.43,g.crouched?1.12:1.72,.55);
    }
    this.visual(f,now,dt);
  }
  private viewTime(){return this.director?this.g.time:(this.latest?.t??0)+Math.min(.21,Math.max(0,(performance.now()-this.received)/1000));}
  sync(raw:BossR12Frame|undefined){
    if(this.director)return;
    const f=raw&&stamp(raw.t)?raw:null;
    if(!f){this.latest=null;this.clearVisual();return;}
    // O turno e as coordenadas recebidas nunca comandam dano, spawn nem colisão nova.
    const h=f.hammer;
    const e=f.eclipse;
    const c=f.chain,sp=f.spiral,m=f.mirror;
    this.latest={t:f.t,hammer:h&&stamp(h.start)&&vv(h.origin)&&vv(h.curve)&&vv(h.tip)?h:null,
      chain:c&&stamp(c.start)&&vv(c.from)&&Number.isFinite(c.angle)?c:null, eggs:[],
      spiral:sp&&stamp(sp.start)&&vv(sp.center)&&Number.isFinite(sp.gap)?sp:null,
      eclipse:e&&stamp(e.start)&&vv(e.center)&&Array.isArray(e.shards)?{center:e.center,start:e.start,shards:e.shards.slice(0,5).filter(s=>s&&vv(s.p)&&stamp(s.at))}:null,
      mirror:m&&stamp(m.start)&&Array.isArray(m.slots)&&m.slots.length===3&&m.slots.every(vv)&&Number.isInteger(m.real)&&m.real>=0&&m.real<3?m:null,mirages:[]};
    this.received=performance.now();
    const seen=new Set<number>(), eggs=Array.isArray(f.eggs)?f.eggs.slice(0,3):[];
    for(const a of eggs){
      if(!Array.isArray(a)||!Number.isSafeInteger(a[0])||a[0]<=37000||a[0]>=47000||!vv(a[1])||!stamp(a[2])||a[2]<=0||a[2]>50||!stamp(a[3]))continue;
      let egg=this.remoteEggs.get(a[0]);
      if(!egg){egg=new JadeEgg(p3(a[1]),a[3],null,a[0]);this.remoteEggs.set(a[0],egg);this.g.scene.add(egg.root);}
      if(a[2]<egg.hp)egg.hurt();egg.hp=a[2];seen.add(egg.id);
    }
    for(const [id,e] of this.remoteEggs)if(!seen.has(id)){e.dispose();this.remoteEggs.delete(id);}
    const mirrors=new Set<number>();
    if(this.latest.mirror&&Array.isArray(f.mirages))for(const raw of f.mirages.slice(0,2)){
      if(!Array.isArray(raw)||raw.length!==3)continue;
      const [id,p,hp]=raw;
      if(!Number.isSafeInteger(id)||id<=47000||id>=60000||!vv(p)||!Number.isFinite(hp)||hp<=0||hp>1000000)continue;
      mirrors.add(id);
      if(!this.remoteMirages.has(id)){const ob=new AetherionMirage(p3(p),hp,id);this.remoteMirages.set(id,ob);this.g.scene.add(ob.root);}
    }
    for(const [id,m] of this.remoteMirages)if(!mirrors.has(id)){disposeR12Object(m.root);this.remoteMirages.delete(id);}
  }
  private makeThrownHammer(){
    const group=new T.Group();group.name='Martelo Bumerangue';
    const wood=new T.MeshStandardMaterial({color:0x57372b,roughness:.8});
    const steel=new T.MeshStandardMaterial({color:0x3d414b,roughness:.5,metalness:.65});
    const gold=new T.MeshStandardMaterial({color:0xc99457,roughness:.37,metalness:.58});
    const ash=new T.MeshStandardMaterial({color:0xebabb0,emissive:0xca5015,emissiveIntensity:.65});
    const shaft=new T.Mesh(new T.CylinderGeometry(.067,.09,1.95,8),wood);shaft.position.y=-.77;group.add(shaft);
    group.add(new T.Mesh(new T.BoxGeometry(.97,.57,.57),steel));
    for(const s of [-1,1]){
      const cap=new T.Mesh(new T.CylinderGeometry(.31,.35,.14,8).rotateZ(Math.PI/2),gold);cap.position.x=s*.52;group.add(cap);
      const gem=new T.Mesh(new T.BoxGeometry(.02,.35,.35),ash);gem.position.x=s*.59;group.add(gem);
    }
    this.g.scene.add(group);return group;
  }
  private visual(f:BossR12Frame,now:number,dt:number){
    const g=this.g;
    const h=f.hammer;
    if(h&&this.hammerStamp!==h.start){
      this.hammerStamp=h.start; if(this.hammerWarn)disposeR12Object(this.hammerWarn);
      this.hammerWarn=drawHammerWarning(h,(x,z)=>this.floor(x,z));g.scene.add(this.hammerWarn);
      if(!this.director)g.sfx('telegraph',p3(h.origin),.80);
    }
    const hammerAge=h?now-h.start:Infinity, wind=R12_MOVES.hammer.wind,out=R12_MOVES.hammer.out, back=R12_MOVES.hammer.back;
    if(this.hammerWarn)this.hammerWarn.visible=hammerAge<wind;
    if(h&&hammerAge>=wind&&hammerAge<wind+out+back){
      if(!this.hammerBody){this.hammerBody=this.makeThrownHammer();g.sfx('swing',p3(h.origin),.9);}
      const q=hammerAge-wind,t=q<=out?q/out:1-(q-out)/back;
      this.hammerBody.position.copy(hammerPoint(h,t));this.hammerBody.rotation.set(.37,q*5,q*12);
    }else if(this.hammerBody){disposeR12Object(this.hammerBody);this.hammerBody=null;}
    if(!h&&this.hammerWarn){disposeR12Object(this.hammerWarn);this.hammerWarn=null;}
    const e=f.eclipse;
    if(e&&e.start!==this.eclipseStart){
      this.clearEclipse(); this.eclipseStart=e.start;this.eclipseRing=drawEclipseRing(e);g.scene.add(this.eclipseRing);
      if(!this.director)g.sfx('boss_eclipse',p3(e.center),.92);
    }
    if(e){
      const ready=now>=e.start+R12_MOVES.eclipse.wind;
      if(this.eclipseRing)this.eclipseRing.rotation.y+=dt*(ready?.52:.17);
      for(const [i,s] of e.shards.entries()){
        if(!this.director&&!this.marked.has(i)&&now>=s.at-.60&&now<s.at){
          this.marked.add(i);g.fx.tele(s.p[0],s.p[1],s.p[2],R12_MOVES.eclipse.shardRadius,s.at-now,0xb188e7);
        }
        if(now>=s.at-.36&&now<s.at){
          let m=this.shardDraw.get(i);
          if(!m){m=new T.Mesh(new T.OctahedronGeometry(.55,0),new T.MeshStandardMaterial({color:0xab87ee,emissive:0x3e285d,emissiveIntensity:.64}));this.shardDraw.set(i,m);g.scene.add(m);}
          m.position.fromArray(s.p).add(new T.Vector3(0,.55+Math.max(0,s.at-now)*21,0));m.rotation.x+=dt*8;
        }else if(now>=s.at){
          const m=this.shardDraw.get(i);
          if(m){disposeR12Object(m);this.shardDraw.delete(i);if(!this.director){g.sfx('slam',p3(s.p),.64);g.fx.ring(s.p[0],s.p[1]+.08,s.p[2],0xb188e7,.28,2.55,.45);}}
        }
      }
    }else if(this.eclipseRing)this.clearEclipse();
    const c=f.chain;
    if(c&&this.chainStamp!==c.start){
      this.chainStamp=c.start;
      this.chainMark?.kill();
      const from=p3(c.from),r=R12_EXTRA.chain;
      const tele=g.fx.tele(from.x,this.floor(from.x,from.z),from.z,r.halfWidth,Math.max(.02,c.start+r.wind-now),r.color,{rect:true,len:r.range,yaw:c.angle+Math.PI});
      this.chainMark=tele??null;
      if(!this.director)g.sfx('boss_chain',from,.85);
    }
    // FX owns the marker and the duration; only cancel it on explicit cleanup.
    const sp=f.spiral;
    if(sp&&this.spiralStamp!==sp.start){
      this.spiralStamp=sp.start;
      if(this.spiralMark)disposeR12Object(this.spiralMark);
      this.spiralMark=drawConstrictionWarning(sp,(x,z)=>this.floor(x,z));g.scene.add(this.spiralMark);
      if(!this.director)g.sfx('telegraph',p3(sp.center),.88);
    }
    if(this.spiralMark)this.spiralMark.visible=!!sp&&now<sp.start+R12_EXTRA.spiral.wind;
    if(!sp&&this.spiralMark){disposeR12Object(this.spiralMark);this.spiralMark=null;}
    if(f.mirror&&this.splitStamp!==f.mirror.start&&now>=f.mirror.start+R12_EXTRA.mirror.wind){
      this.splitStamp=f.mirror.start;
      for(const p of f.mirror.slots){g.fx.ring(p[0],p[1]-1.3,p[2],0xb8deed,.18,1.5,.46);g.fx.flash(p[0],p[1],p[2],0xe6f3ff,.7,3,.20,.58);}
      g.sfx('pulse',p3(f.mirror.slots[f.mirror.real]),.62);
    }
    for(const m of this.remoteMirages.values())m.visual(now,dt);
    for(const egg of this.remoteEggs.values()){
      egg.updateVisual(now,dt);
      if(!this.eggSeen.has(egg.id)){this.eggSeen.add(egg.id);g.sfx('spawn',egg.pos,.47);}
    }
  }
  private clearEclipse(){
    if(this.eclipseRing)disposeR12Object(this.eclipseRing);this.eclipseRing=null;this.eclipseStart=-1;this.marked.clear();
    for(const s of this.shardDraw.values())disposeR12Object(s);this.shardDraw.clear();
  }
  private clearVisual(){
    if(this.hammerWarn)disposeR12Object(this.hammerWarn);this.hammerWarn=null;this.hammerStamp=-1;
    if(this.hammerBody)disposeR12Object(this.hammerBody);this.hammerBody=null;
    this.clearEclipse();
    for(const egg of this.remoteEggs.values())egg.dispose();this.remoteEggs.clear();this.eggSeen.clear();
    for(const m of this.remoteMirages.values())disposeR12Object(m.root);this.remoteMirages.clear();
    this.chainMark?.kill();this.chainMark=null;this.chainStamp=-1;
    if(this.spiralMark)disposeR12Object(this.spiralMark);this.spiralMark=null;this.spiralStamp=-1;
    this.splitStamp=-1;this.mirrorTeleported=-1;
  }
  clear(b?:Boss){
    if(b&&b!==this.owner)return;
    this.director?.dispose();this.director=null;this.owner=null;this.latest=null;this.clearVisual();
  }
}
