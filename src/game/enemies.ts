import { disposePrisonVisual, drawPrisonEdge, StaticPrison, vigiaNovaContains, vigiaUnlocked, VigiaMoves, VIGIA_JUMP, type VigiaPlan } from './stormR12';
import { colossusUnlocked, PLATE, RING, plateY, ringPassed, type ColossusMove } from './colossusR12';
import { canEmbers, canRicochet, EMBERS, emberDestinations, RICOCHET, ricochetDirections } from './rusherR12';
import { SentinelBell, sentinelUnlocked, FAN, BELL, type SentinelMove } from './sentinel';
import { GuardianBanner, guardianUnlocked, inOath, OATH, safePlacement, SHIELD, type GuardianMove } from './guardian';
import * as THREE from 'three';
import { ENEMIES, EL_COLOR, type EnemyDef } from './data';
import type { CharInst } from './assets';
import { creatureScale, creatureVisual } from './creatureVisual';
import { enemyLookSeed } from './enemyLooks';
import { onKill, tickStatus, newStatus, statusGlow, weak, type Shape, type Status, type Target } from './combat';
import type { Game } from './game';
import type { Tele } from './fx';

type State = 'spawn' | 'idle' | 'detect' | 'chase' | 'reposition' | 'windup' | 'attack' | 'recover' | 'hurt' | 'dead';
let NEXT = 1; const V = new THREE.Vector3(); const step = { x: 0, z: 0 };

export class Enemy implements Target {
  jadeCasting=false;
  rewardless=false;
  id = NEXT++; isBoss = false; def: EnemyDef; pos = new THREE.Vector3(); vel = new THREE.Vector3(); yaw = 0; hp: number; maxHp: number; dead = false; st: Status = newStatus();
  radius: number; height: number; invuln = true; cc: number; root: THREE.Group; ch: CharInst; mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction> = {}; cur = '';
  state: State = 'spawn'; stateT = 0; cd = 0.36 + Math.random() * .72; strafe = Math.random() < 0.5 ? 1 : -1; strafeT = 0; flowT = Math.random() * 0.3; flash = 0; deadT = 0; buff = 0; spawnT = 1.3;
  head?: THREE.Object3D; chest?: THREE.Object3D; hand?: THREE.Object3D; headP = new THREE.Vector3(); chestP = new THREE.Vector3(); gy = 0; vy = 0; dmgMul: number; glowMats: THREE.MeshToonMaterial[]; baseMats: THREE.MeshToonMaterial[];
  dash = new THREE.Vector3(); dashT = 0; tele: Tele | null = null; teles: Tele[] = []; hitDone = false; windDur = 0.6; hoverT = Math.random() * 6; aimDir = new THREE.Vector3(); noAttack = false; buffCd = 6 + Math.random() * 4; dummy = false; los = true; losT = 0; shaded = 0; lastHit = 0; stagger = 0;
  guardianMove: GuardianMove | null = null;
  guardianPoint: THREE.Vector3 | null = null;
  sentinelMove: SentinelMove | null = null;
  sentinelPoint: THREE.Vector3 | null = null;
  sentinelMark=0;
  vigiaPlan:VigiaPlan|null=null;
  private vigiaMoves?:VigiaMoves;
  private vigiaOutline:THREE.Group|null=null;
  private fanAt=0; private bellAt=0; private bellHop=0;
  private shieldAt=0; private oathAt=0; private shieldSeconds=0;
  private shieldHits=new Set<number>();
  ricochetPause=0;
  private bounced=false;
  private emberReady=false;
  private emberAt=0;
  colossusMove:ColossusMove|null=null;
  colossusPoint:THREE.Vector3|null=null;
  colossusExpose=0;
  private quakeAt=0;
  private plateAt=0;
  private colossusHit=new Set<number>();
  private colossusLaunch:THREE.Vector3|null=null;
  private colossusMesh:THREE.Mesh|null=null;
  private sp:Array<[number,number]>=[];
  readonly lookSeed: number;
  constructor(public g: Game, id: string, x: number, z: number, hpMul = 1, dmgMul = 1, dummy = false, lookSeed = enemyLookSeed(id, x, z)) {
    this.lookSeed = lookSeed >>> 0;
    this.def = ENEMIES[id]; const d = this.def; this.dummy = dummy; this.noAttack = dummy;
    const scale = creatureScale(d), visual = creatureVisual(d,this.lookSeed);
    this.ch = visual.ch; this.root = this.ch.root;
    this.hp = this.maxHp = Math.round(d.hp * hpMul) * (dummy ? 50 : 1); this.dmgMul = dmgMul; this.radius = d.radius * (d.kind==='colossus'?1.07:Math.sqrt(scale)); this.height = d.height*scale; this.cc = d.kind === 'colossus' ? 0.85 : 0;
    this.pos.set(x, 0, z); this.gy = g.col.groundAt(x, z, 0.4, 30, 0.7); this.pos.y = this.gy + (d.float || 0);
    this.mixer = new THREE.AnimationMixer(this.root);
    this.head = visual.head; this.chest = visual.chest; this.hand = visual.hand;
    this.glowMats = this.ch.mats.filter(m => m.emissiveIntensity > 1.4); this.baseMats = this.ch.mats.filter(m => !this.glowMats.includes(m));
    g.scene.add(this.root); this.root.position.copy(this.pos);
    this.play(d.anim.spawn, { loop: false, fade: 0.05 }); if (!this.actions[d.anim.spawn]) this.play(d.anim.idle);
    g.fx.burst(x, this.gy + 0.2, z, 22, 5, 0.8, 0.3, 0xb58b4f, 6, 0.7); g.fx.puff(x, this.gy + 0.2, z, 6, 1.1, 0x6a5a4a, 1.6); g.sfx('spawn', this.pos, 0.6);
    if (d.kind === 'colossus' || d.kind === 'storm') g.fx.ring(x, this.gy + 0.1, z, d.glow, 0.5, 4, 0.7);
  }
  play(name: string, o: { loop?: boolean; fade?: number; ts?: number } = {}) {
    let a = this.actions[name]; if (!a) { const c = this.ch.clips.get(name); if (!c) return null; a = this.actions[name] = this.mixer.clipAction(c); }
    const fade = o.fade ?? 0.2; if (this.cur === name && o.loop !== false) { a.timeScale = o.ts ?? 1; return a; }
    const prev = this.actions[this.cur]; a.reset(); a.setLoop(o.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.timeScale = o.ts ?? 1; a.fadeIn(fade).play();
    if (prev && prev !== a) prev.fadeOut(fade); this.cur = name; return a;
  }
  get visualHeight() { return this.def.model === 'ForgeBoar' ? 1.01 : this.height; }
  center() { return V.set(this.pos.x, this.pos.y + this.visualHeight * 0.55, this.pos.z).clone(); }
  shapes(): Shape[] {
    if (this.dead || this.invuln) return []; const d = this.def, k = this.height / 1.9; const out: Shape[] = [];
    out.push({ t: 'sphere', c: this.headP, r: 0.32 * k, mult: 1, crit: true });
    if (d.kind === 'colossus') out.push({ t: 'sphere', c: this.chestP, r: 0.42, mult: this.colossusExpose>0?PLATE.crit:1.6, crit: true });
    out.push({ t: 'cyl', x: this.pos.x, z: this.pos.z, y0: this.pos.y, y1: d.model === 'ForgeBoar' ? this.pos.y + .82 : Math.max(this.pos.y+this.height*.36,this.headP.y-.18*k), r: this.radius * 0.85, mult: d.armor ? 1 - d.armor : 1, crit: false });
    return out;
  }
  hurt(dmg: number, crit: boolean, from: THREE.Vector3) {
    this.flash = 0.1; this.lastHit = this.g.time; this.stagger += dmg; if (this.def.kind === 'colossus' || this.dead) return;
    if (this.state === 'windup' && this.def.kind !== 'rusher' && this.stagger > this.maxHp * 0.3 && Math.random() < 0.5) this.interrupt();
    else if ((this.state === 'chase' || this.state === 'idle') && crit && this.stateT > 0.5) this.toHurt(0.3, from);
  }
  toHurt(t: number, from?: THREE.Vector3) { if (this.dead || this.state === 'spawn') return; this.guardianMove=null; this.sentinelMove=null; this.vigiaPlan=null; this.ricochetPause=0;this.emberReady=false; this.state = 'hurt'; this.stateT = 0; this.windDur = t; this.stagger = 0; this.clearTele(); this.play(this.def.anim.hit, { loop: false, fade: 0.05 }); if (from) { V.subVectors(this.pos, from).setY(0).normalize(); this.vel.addScaledVector(V, 2.5); } }
  interrupt() { if (this.cc >= 1 || this.dead || this.state === 'spawn') return; if (this.cc > 0 && Math.random() < this.cc) return; this.toHurt(0.55); }
  push(dx: number, dz: number) { const k = 1 - this.cc; this.vel.x += dx * k; this.vel.z += dz * k; }
  clearTele() { for (const t of this.teles) t.kill(); this.teles = []; this.tele = null;
    if(this.vigiaOutline){disposePrisonVisual(this.vigiaOutline);this.vigiaOutline=null;}
  }
  kill() {
    this.resetColossusFx();this.colossusMove=null;this.guardianMove=null; this.sentinelMove=null; this.vigiaPlan=null; this.ricochetPause=0;this.emberReady=false; this.dead = true; this.hp = 0; this.state = 'dead'; this.deadT = 0; this.clearTele(); this.play(this.def.anim.death, { loop: false, fade: 0.08 });
    const c = this.center(); this.g.fx.burst(c.x, c.y, c.z, 26, 7, 0.7, 0.3, this.def.glow, 5, 0.6); this.g.fx.puff(c.x, this.pos.y + 0.3, c.z, 5, 1, 0x6a5a4a, 1.5); this.g.sfx('death', this.pos, 0.7);
  }
  incomingDamageScale(from: THREE.Vector3) {
    if(this.def.id!=='guardiao'||this.dummy)return 1;
    const dx=from.x-this.pos.x,dz=from.z-this.pos.z,dist=Math.hypot(dx,dz);
    const dot=dist>1e-5?(dx*Math.sin(this.yaw)+dz*Math.cos(this.yaw))/dist:0;
    const oath=inOath(this.g.guardianBanner,this.pos)?.7:1;
    const shield=this.guardianMove==='shield'?
      this.state==='windup'&&dot>.5?.3:this.state==='recover'&&dot<-.5?1.5:1:1;
    return oath*shield;
  }
  guardianWarning(move:GuardianMove, remaining:number, pos=this.pos, yaw=this.yaw) {
    const g=this.g;
    if(remaining<=0)return;
    const point=g.col.groundAt(pos.x,pos.z,.3,pos.y,.7);
    const tele=move==='shield'?
      g.fx.tele(pos.x,point,pos.z,SHIELD.width/2,remaining,SHIELD.color,{rect:true,len:SHIELD.distance,yaw:yaw+Math.PI}) :
      g.fx.tele(pos.x,point,pos.z,OATH.radius,remaining,OATH.color);
    this.teles.push(tele);
    g.sfx(move==='shield'?'warn_shield':'warn_oath',pos,.85);
  }
  private chooseOath(p:THREE.Vector3) {
    const forward=p.clone().sub(this.pos).setY(0).normalize();
    if(forward.lengthSq()<.01)forward.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
    const side=this.lookSeed%2?1:-1;
    for(const sign of [side,-side]){
      const place=safePlacement(this.g,this.pos,this.pos.x-forward.z*sign*1.52+forward.x*.32,
        this.pos.z+forward.x*sign*1.52+forward.z*.32,1.92,.42);
      if(place&&!this.g.enemies.some(e=>e!==this&&!e.dead&&e.pos.distanceTo(place)<.87))return place;
    }
    return null;
  }
  private startGuardian(move:GuardianMove,p:THREE.Vector3,place?:THREE.Vector3) {
    const tune=move==='shield'?SHIELD:OATH;
    if(move==='shield')this.shieldAt=this.g.time+tune.cooldown;
    else this.oathAt=this.g.time+tune.cooldown;
    this.guardianMove=move;this.guardianPoint=place??null;this.state='windup';this.stateT=0;this.windDur=tune.wind;this.stagger=0;
    this.yaw=Math.atan2(p.x-this.pos.x,p.z-this.pos.z);
    this.dash.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
    this.shieldHits.clear();
    this.vel.set(0,0,0);
    const clip=this.ch.clips.has('Block')&&move==='shield'?'Block':this.def.anim.attack;
    const a=this.play(clip,{loop:false,fade:.07});
    if(a)a.timeScale=a.getClip().duration/tune.wind;
    this.guardianWarning(move,tune.wind,this.guardianPoint??this.pos);
  }
  private oathLocation(){
    const g=this.g;
    const place=this.guardianPoint;
    // The warned side cell stays locked throughout the cast.
    if(place&&g.state==='playing'&&safePlacement(g,this.pos,place.x,place.z,1.92,.42)&&(!g.guardianBanner||g.guardianBanner.dead)){
      g.guardianBanner=new GuardianBanner(g, 2000000000+this.id,place.clone(),this.yaw);
      g.fx.ring(place.x,place.y+.1,place.z,OATH.color,1,OATH.radius,.65);
    }
  }
  private guardPathClear(){
    const g=this.g,from=this.pos.clone().add(new THREE.Vector3(0,.9,0));
    const to=from.clone().addScaledVector(this.dash,SHIELD.distance);
    if(!g.col.los(from,to))return false;
    for(let i=.35;i<=SHIELD.distance+.3;i+=.35)
      if(!this.supported(this.pos.x+this.dash.x*i,this.pos.z+this.dash.z*i))return false;
    return true;
  }
  private finishGuardianShield() {
    this.state='recover';this.stateT=0;this.windDur=SHIELD.recover;
    this.play(this.def.anim.idle,{fade:.08});
  }
  private shieldStep(dt:number) {
    const g=this.g, before=this.pos.clone();
    const span=Math.min(dt,Math.max(0,SHIELD.travel-this.shieldSeconds));
    const distance=span*SHIELD.distance/SHIELD.travel;
    this.shieldSeconds+=span;
    this.yaw=Math.atan2(this.dash.x,this.dash.z);
    const supported=this.supported(this.pos.x+this.dash.x*(distance+.18),this.pos.z+this.dash.z*(distance+.18));
    const travelled=distance>0&&supported?this.stepSafe(this.dash.x*distance,this.dash.z*distance):0;
    const hits=(p:THREE.Vector3,id:number)=>{
      if(this.shieldHits.has(id)||Math.abs(p.y-before.y)>1.55)return false;
      const length=before.distanceTo(this.pos);
      const along=(p.x-before.x)*this.dash.x+(p.z-before.z)*this.dash.z;
      if(along<-.15||along>length+.85)return false;
      const end=before.clone().addScaledVector(this.dash,THREE.MathUtils.clamp(along,0,length));
      if(Math.hypot(end.x-p.x,end.z-p.z)>SHIELD.width*.52+.28||
         !g.col.los(end.clone().add(new THREE.Vector3(0,.8,0)),p.clone().add(new THREE.Vector3(0,.8,0))))return false;
      this.shieldHits.add(id);return true;
    };
    if(travelled>0){
      const damage=this.def.dmg*this.dmgMul*1.2;
      const source=before.clone().addScaledVector(this.dash,-.35);
      if(g.expedition)g.expedition.guardianImpact(hits,damage,source,10);
      else if(hits(g.player.pos,1))g.hitPlayer(damage,source,{knock:10});
    }
    if(!supported||travelled<distance*.70||this.shieldSeconds>=SHIELD.travel-1e-6)this.finishGuardianShield();
  }
  ricochetWarning(pos=this.pos,yaw=this.yaw,remaining:number=RICOCHET.pause){
    if(remaining<=0)return;
    const g=this.g,y=g.col.groundAt(pos.x,pos.z,.3,pos.y,.7);
    this.teles.push(g.fx.tele(pos.x,y,pos.z,1.15,remaining,0xffa057,{rect:true,len:7.5,yaw:yaw+Math.PI}));
    g.fx.burst(pos.x,y+.48,pos.z,18,7,.35,.18,0xffcb78,6,.4);
    g.sfx('warn_ricochet',pos,.82);
  }
  private bounceToward(p:THREE.Vector3){
    const g=this.g,origin=this.pos.clone().add(new THREE.Vector3(0,.55,0));
    const target=Math.atan2(p.x-this.pos.x,p.z-this.pos.z);
    for(const yaw of ricochetDirections(Math.atan2(this.dash.x,this.dash.z),target)){
      const x=Math.sin(yaw),z=Math.cos(yaw),lead=this.radius+.48;
      const end=origin.clone().add(new THREE.Vector3(x*lead,0,z*lead));
      if(!this.supported(end.x,end.z)||!g.col.los(origin,end))continue;
      this.bounced=true;this.ricochetPause=RICOCHET.pause;this.dash.set(x,0,z);this.yaw=yaw;
      this.dashT=Math.max(.35,Math.min(.55,this.dashT));this.clearTele();this.ricochetWarning();
      this.play(this.def.anim.cast||this.def.anim.idle,{loop:false,fade:.06});
      return true;
    }
    return false;
  }
  private spillDashEmbers(){
    if(!this.emberReady)return;
    this.emberReady=false;this.emberAt=this.g.time+EMBERS.cooldown;
    const g=this.g, origin=this.pos.clone().add(new THREE.Vector3(0,.45,0));
    for(const [x,z] of emberDestinations(this.pos.x,this.pos.z,this.yaw)){
      if(!this.supported(x,z))continue;
      const gy=g.col.groundAt(x,z,.18,this.gy+.7,1.0);
      if(gy< -8||Math.abs(this.gy-gy)>.8)continue;
      const land=new THREE.Vector3(x,gy+.38,z);
      if(!g.col.los(origin,land))continue;
      g.fx.tracer(origin,land,EMBERS.color,.052,.21);
      g.addZone({x,z,y:gy,r:EMBERS.r,warn:.10,active:EMBERS.duration,dps:EMBERS.dps,
        el:null,color:EMBERS.color,kind:'dot',owner:'enemy-r12'});
    }
    g.sfx('burn',this.pos,.72);
  }
  colossusWarning(mode:ColossusMove,remaining:number,center:THREE.Vector3){
    if(remaining<=0)return;
    const g=this.g,r=mode==='quake'?RING.radius:PLATE.radius,c=mode==='quake'?RING.color:PLATE.color;
    this.teles.push(g.fx.tele(center.x,center.y,center.z,r,remaining,c));g.sfx(mode==='quake'?'warn_quake':'warn_plate',this.pos,.88);
  }
  private startColossus(mode:ColossusMove,target:THREE.Vector3){
    const g=this.g,tune=mode==='quake'?RING:PLATE;
    const land=mode==='quake'?this.pos.clone():target.clone();
    const height=g.col.groundAt(land.x,land.z,.34,land.y+.7,.85);
    if(height < -8||Math.abs(height-land.y)>2)return false;
    this.colossusMove=mode;this.colossusPoint=land.setY(height);
    this.colossusHit.clear(); this.colossusLaunch=null;
    this.state='windup';this.stateT=0;this.windDur=tune.wind;this.vel.set(0,0,0);
    if(mode==='quake')this.quakeAt=g.time+RING.cooldown;else this.plateAt=g.time+PLATE.cooldown;
    this.yaw=Math.atan2(target.x-this.pos.x,target.z-this.pos.z);
    const a=this.play(this.def.anim.attack,{loop:false,fade:.08});if(a)a.timeScale=a.getClip().duration/this.windDur;
    this.colossusWarning(mode,this.windDur,this.colossusPoint);return true;
  }
  setPlateExposure(t:number){
    this.colossusExpose=t;
    const piece=this.root.getObjectByName('R9ColossoSleever');
    if(piece)piece.visible=t<=0;
  }
  private resetColossusFx(){
    if(this.colossusMesh){this.colossusMesh.removeFromParent();this.colossusMesh.geometry.dispose();(this.colossusMesh.material as THREE.Material).dispose();}
    this.colossusMesh=null;
  }
  private launchColossus(){
    this.clearTele();this.state='attack';this.stateT=0;
    if(this.colossusMove==='plate'){
      const g=this.g;
      const panel=this.root.getObjectByName('R9ColossoSleever');
      this.colossusLaunch=panel?panel.getWorldPosition(new THREE.Vector3()):this.center();
      this.setPlateExposure(PLATE.expose);
      this.colossusMesh=new THREE.Mesh(new THREE.BoxGeometry(.66,.52,.19),new THREE.MeshBasicMaterial({color:0xdb6f28}));
      this.colossusMesh.position.copy(this.colossusLaunch);
      g.scene.add(this.colossusMesh);
      g.fx.tracer(this.colossusLaunch,this.colossusPoint!.clone().add(new THREE.Vector3(0,1.4,0)),PLATE.color,.06,.46);
      this.teles.push(g.fx.tele(this.colossusPoint!.x,this.colossusPoint!.y,this.colossusPoint!.z,PLATE.radius,PLATE.flight,PLATE.color));
      g.sfx('swing',this.pos,.83);
    }else{
      const q=this.colossusPoint!;
      this.g.fx.ring(q.x,q.y+.1,q.z,RING.color,.05,RING.radius,RING.radius/RING.speed,.92,true);
      this.g.sfx('slam',this.pos,1);
    }
  }
  private stepColossus(dt:number){
    const g=this.g,point=this.colossusPoint!,mode=this.colossusMove!;
    const deal=(pred:(p:THREE.Vector3,id:number)=>boolean,scale:number)=>{
      const damage=this.def.dmg*this.dmgMul*scale;
      if(g.expedition)g.expedition.guardianImpact(pred,damage,point,0);
      else if(pred(g.player.pos,1))g.hitPlayer(damage,point,{});
    };
    if(mode==='quake'){
      const a=Math.max(0,this.stateT-dt)*RING.speed,b=Math.min(RING.radius,this.stateT*RING.speed);
      deal((p,id)=>{
        if(this.colossusHit.has(id)||!ringPassed(a,b,Math.hypot(p.x-point.x,p.z-point.z),p.y-point.y))return false;
        this.colossusHit.add(id);return true;
      },RING.damage);
      if(this.stateT<RING.radius/RING.speed)return;
    }else{
      const source=this.colossusLaunch!;
      const t=Math.min(1,this.stateT/PLATE.flight);
      if(this.colossusMesh){this.colossusMesh.position.copy(source).lerp(point,t);this.colossusMesh.position.y=plateY(source.y,point.y+.12,t);this.colossusMesh.rotation.set(.5+t*9,t*7,t*4);}
      if(t<1)return;
      g.fx.ring(point.x,point.y+.12,point.z,PLATE.color,.44,PLATE.radius,.35);
      g.fx.burst(point.x,point.y+.15,point.z,26,8,.52,.22,PLATE.color,6,.54);g.sfx('slam',point,.85);
      deal(p=>Math.hypot(p.x-point.x,p.z-point.z)<PLATE.radius&&Math.abs(p.y-point.y)<1.8,PLATE.damage);
    }
    this.resetColossusFx();this.clearTele();this.colossusMove=null;this.colossusPoint=null;this.state='recover';this.stateT=0;this.windDur=this.def.recover;
  }
  private face(dx: number, dz: number, rate: number, dt: number) { const t = Math.atan2(dx, dz); let d = t - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, rate * dt); }
  // Somente passos voluntários usam esta proteção. Impulsos continuam físicos.
  private supported(x:number,z:number){
    const col=this.g.col;
    return !!this.def.float || !col.inPit(x,z) ||
      col.groundAt(x,z,this.radius*.36,this.pos.y,.7)>-8;
  }
  private stepSafe(dx:number,dz:number){
    const {x,z}=this.pos;
    this.g.col.move(this.pos,dx,dz,this.radius*.9,this.height,.6);
    if(this.supported(this.pos.x,this.pos.z))return Math.hypot(this.pos.x-x,this.pos.z-z);
    this.pos.x=x; this.pos.z=z;
    return 0;
  }
  private moveDir(dx:number,dz:number,speed:number,dt:number){
    const l=Math.hypot(dx,dz);
    if(l<.001)return;
    const x=dx/l,z=dz/l, n=speed*dt;
    const ahead=Math.max(n,this.radius+.42);
    for(const side of [0,this.strafe,-this.strafe]){
      const u=side?-side*z:x,v=side?side*x:z;
      if(!this.supported(this.pos.x+u*ahead,this.pos.z+v*ahead))continue;
      if(this.stepSafe(u*n,v*n)>.1*n)return;
    }
  }
  vigiaWarning(plan:VigiaPlan,remaining:number) {
    if(remaining<=0)return;
    const g=this.g;
    if(plan.move==='lightningJump'){
      const p=plan.dest.clone().add(new THREE.Vector3(0,-(this.def.float??1),0));
      g.fx.bolt(p.clone().add(new THREE.Vector3(0,9,0)),p,0xd5eeff,remaining,.18);
      this.teles.push(g.fx.tele(p.x,p.y,p.z,VIGIA_JUMP.radius,remaining,VIGIA_JUMP.color));
      g.sfx('warn_storm_jump',p,.9);
    }else {
      this.vigiaOutline=drawPrisonEdge(plan.vertices,true);g.scene.add(this.vigiaOutline);
      g.sfx('warn_storm_prison',this.pos,.9);
    }
  }
  private startVigia(p:THREE.Vector3,dist:number) {
    const g=this.g,stage=g.flow.idx;
    if(!vigiaUnlocked(stage,this.def.id)||this.dummy||g.state!=='playing')return false;
    const moves=this.vigiaMoves??=new VigiaMoves();
    const active=(g.stormPrisons??[]).some(x=>!x.closed&&x.owner===this.id);
    const jump=()=>moves.useJump(g,stage,this.pos,p,this.radius,this.height,this.def.float??1,this.lookSeed);
    const prison=()=>dist<22?moves.usePrison(g,stage,p,this.lookSeed,active):null;
    const plan=dist<10?(jump()??prison()):(prison()??jump());
    if(!plan)return false;
    this.vigiaPlan=plan;this.state='windup';this.stateT=0;this.windDur=plan.wind;this.stagger=0;this.vel.set(0,0,0);
    const a=this.play(this.def.anim.attack,{loop:false,fade:.075});
    if(a)a.timeScale=a.getClip().duration*this.def.hitFrac/plan.wind;
    this.vigiaWarning(plan,plan.wind);
    return true;
  }
  private resolveVigia() {
    const g=this.g,plan=this.vigiaPlan;
    this.vigiaPlan=null;this.clearTele();
    this.state='recover';this.stateT=0;this.windDur=this.def.recover;
    if(!plan||g.state!=='playing')return;
    if(plan.move==='lightningJump'){
      const p=plan.dest.clone().add(new THREE.Vector3(0,-(this.def.float??1),0));
      // Re-check line and support after windup; unexpected loss of placement cancels safely.
      const from=this.pos.clone();from.y-=(this.def.float??1);
      if(!safePlacement(g,from,p.x,p.z,this.height+(this.def.float??1),this.radius)||this.pos.distanceTo(plan.dest)>10.18)return;
      this.pos.copy(plan.dest);this.gy=p.y;this.vel.set(0,0,0);this.vy=0;
      g.stormVisual('nova',p);g.expedition?.stormCue('nova',p);
      const pred=(target:THREE.Vector3)=>vigiaNovaContains(p,target)&&g.col.los(p.clone().add(new THREE.Vector3(0,.5,0)),target.clone().add(new THREE.Vector3(0,.5,0)));
      const damage=this.def.dmg*this.dmgMul*VIGIA_JUMP.dmg;
      if(g.expedition)g.expedition.guardianImpact(pred,damage,p,0,'elec');
      else if(pred(g.player.pos))g.hitPlayer(damage,p,{el:'elec'});
    }else{
      const id=++g.stormPrisonSeq;
      g.stormPrisons.push(new StaticPrison(g,id,this.id,plan.vertices,this.def.dmg*this.dmgMul));
    }
  }
  private markedTarget(){
    return this.def.id==='sentinela'&&this.sentinelMark===(this.g.expedition?.enemyActorId??1);
  }
  private chooseBell(p:THREE.Vector3) {
    return safePlacement(this.g,this.pos,(p.x+this.pos.x)*.5,(p.z+this.pos.z)*.5,.76,.40);
  }
  sentinelWarning(move:SentinelMove,remaining:number,point:THREE.Vector3) {
    if(remaining<=0)return;
    this.g.sfx(move==='fan'?'warn_fan':'warn_bell',this.pos,.82);
    if(move==='bell')this.teles.push(this.g.fx.tele(point.x,point.y,point.z,BELL.radius,remaining,BELL.color));
  }
  sentinelPreview(){
    const point=this.sentinelPoint;
    if(this.sentinelMove!=='fan'||this.state!=='windup'||!point)return;
    const start=this.hand?.getWorldPosition(new THREE.Vector3())??this.center();
    const dir=point.clone().sub(start).normalize();
    const late=this.stateT>=this.windDur*.76;
    for(const angle of [-FAN.angle,0,FAN.angle]){
      const ray=dir.clone().applyAxisAngle(new THREE.Vector3(0,1,0),angle);
      const wall=this.g.col.ray(start.x,start.y,start.z,ray.x,ray.y,ray.z,FAN.range);
      const end=start.clone().addScaledVector(ray,Math.min(FAN.range,wall));
      this.g.fx.tracer(start,end,late?0xffde85:FAN.color,late?.031:.015,.052);
    }
  }
  private startSentinel(move:SentinelMove,p:THREE.Vector3,point?:THREE.Vector3) {
    const tune=move==='fan'?FAN:BELL;
    if(move==='fan')this.fanAt=this.g.time+tune.cooldown;
    else this.bellAt=this.g.time+tune.cooldown;
    this.sentinelMove=move;this.state='windup';this.stateT=0;this.windDur=tune.wind;this.stagger=0;
    this.yaw=Math.atan2(p.x-this.pos.x,p.z-this.pos.z);
    this.dash.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
    if(!point)this.aimBolt();
    this.sentinelPoint=point??this.aimDir.clone();
    const a=this.play(this.def.anim.attack,{loop:false,fade:.065});
    if(a)a.timeScale=a.getClip().duration*this.def.hitFrac/tune.wind;
    this.sentinelWarning(move,tune.wind,this.sentinelPoint);
  }
  private shootFan() {
    const g=this.g, target=this.sentinelPoint;
    if(!target)return;
    const source=this.hand?.getWorldPosition(new THREE.Vector3())??this.center();
    const dir=target.clone().sub(source).normalize();
    g.sfx('eshoot',this.pos,.88);
    for(const angle of [-FAN.angle,0,FAN.angle]){
      const vel=dir.clone().applyAxisAngle(new THREE.Vector3(0,1,0),angle).multiplyScalar(30);
      g.spawnEProj({pos:source.clone(),vel,r:.18,dmg:this.def.dmg*this.dmgMul*FAN.dmg*(this.buff>0?1.3:1),el:null,kind:'bolt',life:4,grav:0,color:0xf07837,owner:this.id});
    }
  }
  private placeBell() {
    const g=this.g,p=this.sentinelPoint;
    if(!p||!safePlacement(g,this.pos,p.x,p.z,.76,.40))return false;
    g.sentinelBells.push(new SentinelBell(g,1900000000+this.id,this.id,p.clone()));
    g.fx.ring(p.x,p.y+.09,p.z,BELL.color,.52,BELL.radius,.48);
    return true;
  }
  private stepBellHop(dt:number) {
    const span=Math.min(dt,Math.max(0,BELL.hopTime-this.bellHop)),move=span*BELL.hop/BELL.hopTime;
    this.bellHop+=span;
    this.pos.y=this.gy; // floor-aware collision, then apply the visual/evasive jump arc
    const x=-this.dash.x*move,z=-this.dash.z*move;
    const floor=this.supported(this.pos.x+x,this.pos.z+z);
    const moved=floor&&move>0?this.stepSafe(x,z):0;
    if(!floor||moved<move*.65||this.bellHop>=BELL.hopTime-1e-6){
      this.sentinelMove=null;this.state='recover';this.stateT=0;this.windDur=this.def.recover;
    }else this.pos.y=this.gy+Math.sin(this.bellHop/BELL.hopTime*Math.PI)*.85;
  }
  private aimBolt(){
    const {player,playerVel}=this.g;
    const t=this.markedTarget()?0:Math.min(.48,this.pos.distanceTo(player.pos)/30*.82,2.8/Math.max(.01,playerVel.length()));
    this.aimDir.copy(player.pos).addScaledVector(playerVel,t);
    this.aimDir.y+=1.2;
  }
  private path(dt: number, speed: number, toward = true) {
    const g = this.g, p = g.player.pos; this.flowT -= dt; let tx = p.x, tz = p.z;
    const distance=Math.hypot(tx-this.pos.x,tz-this.pos.z);
    let direct=this.los && distance<30 && Math.abs(p.y-this.gy)<1.2;
    if(direct && g.col.pits.length){
      for(let i=.45;i<distance;i+=.45){
        if(!this.supported(this.pos.x+(tx-this.pos.x)*i/distance,this.pos.z+(tz-this.pos.z)*i/distance)){
          direct=false;
          break;
        }
      }
    }
    if (!direct) { if (g.nav.step(this.pos.x, this.pos.z, step)) { tx = step.x; tz = step.z; } }
    let dx = tx - this.pos.x, dz = tz - this.pos.z; if (!toward) { dx = -dx; dz = -dz; }
    // Um atacante fecha o centro. Os seguintes abrem ângulos alternados.
    if(direct && this.def.kind==='melee' && Math.hypot(dx,dz)>4){
      let rank=0;
      for(const other of g.enemies)if(!other.dead && other.def.kind==='melee' &&
        other.id<this.id && other.pos.distanceToSquared(this.pos)<64)rank++;
      if(rank){
        const side=rank%2 ? .56 : -.56;
        [dx,dz]=[dx-dz*side,dz+dx*side];
      }
    }
    this.moveDir(dx, dz, speed, dt); this.face(dx, dz, 8, dt); return Math.hypot(dx, dz);
  }
  private shoot(speed: number, kind: 'bolt' | 'orb' | 'toxic', dmg: number, from?: THREE.Vector3, spread = 0) {
    const g = this.g, o = from || (this.hand ? this.hand.getWorldPosition(new THREE.Vector3()) : this.center());
    const tgt = kind==='bolt'?this.aimDir.clone():g.player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)); const dir = tgt.sub(o).normalize(); if (spread) { dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread; dir.normalize(); }
    g.spawnEProj({ pos: o.clone(), vel: dir.multiplyScalar(speed), r: kind === 'bolt' ? 0.18 : 0.35, dmg: dmg * this.dmgMul * (this.buff > 0 ? 1.3 : 1), el: kind === 'toxic' ? 'poison' : kind === 'orb' ? this.def.el || null : null, kind, life: 4, grav: kind === 'toxic' ? 4 : 0, color: kind === 'toxic' ? EL_COLOR.poison : kind === 'orb' ? EL_COLOR.elec : 0xf07837, owner: this.id });
  }
  update(dt: number) {
    const g = this.g, d = this.def, p = g.player.pos; this.stateT += dt; this.hoverT += dt;
    if (this.flash > 0) this.flash -= dt;
    if(this.colossusExpose>0){const t=Math.max(0,this.colossusExpose-dt);if(!t)this.setPlateExposure(0);else this.colossusExpose=t;}
    if (this.dead) { this.deadT += dt; this.mixer.update(dt); if (this.deadT > 1.6) { this.root.position.y -= dt * 0.6; this.root.scale.multiplyScalar(1 - dt * 0.5); } return this.deadT > 2.8; }
    if(this.state!=='windup')this.jadeCasting=false;
    tickStatus(g, this, dt, g.mods); if (this.dead) return false;
    if (this.buff > 0) this.buff -= dt;
    if (d.id === 'corredor' && this.state === 'chase' && this.buffCd <= 0) { this.buffCd = 12; let n = 0; for (const o of g.enemies) if (!o.dead && o !== this && o.pos.distanceTo(this.pos) < 12) { o.buff = Math.max(o.buff, 4); n++; } if (n) { g.fx.ring(this.pos.x, this.gy + 0.1, this.pos.z, 0xffa040, 0.5, 6, 0.5); g.sfx('telegraph', this.pos, 0.5); } }
    // gravidade/solo
    this.gy = g.col.groundAt(this.pos.x, this.pos.z, this.radius * 0.5, this.pos.y - (d.float || 0), 0.7);
    const want = this.gy + (d.float ? d.float + Math.sin(this.hoverT * 1.8) * 0.12 : 0);
    // Uma vez abaixo da borda, a perseguição não pode recolocar o inimigo na ponte.
    if(this.gy < -8 && !d.float){
      this.vy=Math.min(0,this.vy)-24*dt;
      this.pos.y+=this.vy*dt;
      this.root.position.copy(this.pos);
      this.clearTele();
      const lava=g.map.def.pitKind==='lava';
      if(this.pos.y<=(lava?-2.5:-7)){
        if(lava){
          const {x,z}=this.pos;
          g.sfx('quench',this.pos,.94);
          g.fx.ring(x,-2.18,z,0xffb034,.25,2.1,.46);
          g.fx.burst(x,-2.12,z,34,10,.76,.27,0xff781e,12,.58);
          g.fx.puff(x,-1.9,z,7,1.35,0xc59d80,1.55);
        }
        onKill(g,this); this.root.visible=false; return true;
      }
      return false;
    }
    if (this.pos.y > want + 0.05 && !d.float) { this.vy -= 24 * dt; this.pos.y = Math.max(want, this.pos.y + this.vy * dt); if (this.pos.y <= want) this.vy = 0; } else { this.pos.y += (want - this.pos.y) * Math.min(1, dt * 14); this.vy = 0; }
    if(this.pos.y < -8){onKill(g,this);this.root.visible=false;return true;}
    // knockback
    if (this.vel.lengthSq() > 0.01) { g.col.move(this.pos, this.vel.x * dt, this.vel.z * dt, this.radius * 0.9, this.height, 0.4); this.vel.multiplyScalar(Math.max(0, 1 - 6 * dt)); }
    if(!this.supported(this.pos.x,this.pos.z)){this.clearTele();return false;}
    // separação
    for (const o of g.enemies) { if (o === this || o.dead) continue; const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, r = (this.radius + o.radius) * 0.95, d2 = dx * dx + dz * dz; if (d2 < r * r && d2 > 1e-4) { const dd = Math.sqrt(d2), k = (r - dd) * 0.5; this.stepSafe(dx/dd*k*Math.min(1,dt*10),dz/dd*k*Math.min(1,dt*10)); } }
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dist = Math.hypot(dx, dz);
    this.losT -= dt; if (this.losT <= 0) { this.losT = 0.2 + Math.random() * 0.1; const e = new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.8, this.pos.z); this.los = g.col.los(e, new THREE.Vector3(p.x, p.y + 1.3, p.z)); }
    const wk = 1 - weak(this) * 0.8; const stun = this.st.stun > 0; const spd = d.speed * wk * (this.buff > 0 ? 1.1 : 1) * (this.g.guardianBanner?.id!==2000000000+this.id && inOath(this.g.guardianBanner,this.pos) ? 1.2 : 1);
    let moveSpeed = 0;
    switch (this.state) {
      case 'spawn': this.invuln = true; this.face(dx, dz, 3, dt); if (this.stateT > this.spawnT) { this.state = 'detect'; this.stateT = 0; this.invuln = false; this.play(d.anim.idle); } break;
      case 'idle': case 'detect': this.invuln = false; this.face(dx, dz, 6, dt); this.play(d.anim.idle); if (this.stateT > (this.dummy ? 99 : 0.26)) { this.state = 'chase'; this.stateT = 0; } break;
      case 'hurt': this.face(dx, dz, 4, dt); if (this.stateT > this.windDur) { this.state = 'chase'; this.stateT = 0; } break;
      case 'chase': case 'reposition': {
        if (stun || this.noAttack) { this.play(d.anim.idle); break; }
        this.cd -= dt; const k = d.kind;
        if(d.id==='guardiao' && !this.dummy && g.state==='playing' && this.los && this.cd<=0){
          const stage=g.flow.idx;
          const oathAllowed=guardianUnlocked(stage,'oath')&&g.time>=this.oathAt&&dist<=11&&
            (!g.guardianBanner||g.guardianBanner.dead)&&!g.enemies.some(e=>e!==this&&e.guardianMove==='oath'&&e.state==='windup');
          if(oathAllowed){const place=this.chooseOath(p);if(place){this.startGuardian('oath',p,place);break;}}
          if(dist>=4&&dist<=7&&guardianUnlocked(stage,'shield')&&g.time>=this.shieldAt){
            this.dash.set(dx/dist,0,dz/dist);
            if(this.guardPathClear()){this.startGuardian('shield',p);break;}
          }
        }
        if(k==='colossus'&&!this.dummy&&this.cd<=0&&this.los){
          const stage=g.flow.idx;
          if(dist>=7&&dist<=12&&colossusUnlocked(stage,'quake')&&g.time>=this.quakeAt&&this.startColossus('quake',p))break;
          if(dist>=4.4&&dist<=19&&!this.colossusExpose&&colossusUnlocked(stage,'plate')&&g.time>=this.plateAt&&this.startColossus('plate',p))break;
        }
        if (k === 'melee' || k === 'colossus') {
          const near = dist < d.range * 0.85;
          if (!near) { this.path(dt, spd, true); moveSpeed = spd; this.state = 'chase'; }
          else { this.face(dx, dz, 8, dt); this.strafeT -= dt; if (this.strafeT < 0) { this.strafe = -this.strafe; this.strafeT = 1 + Math.random(); } if (k === 'melee') { this.moveDir(-dz * this.strafe, dx * this.strafe, spd * 0.5, dt); moveSpeed = spd * 0.5; } this.state = 'reposition'; }
          if (dist < d.range && this.cd <= 0 && this.los) this.beginWindup(d.windup, 'melee');
        } else if (k === 'ranged' || k === 'shaman' || k === 'storm') {
          if(k==='storm'&&this.cd<=0&&this.los&&dist<24&&this.startVigia(p,dist))break;
          if(d.id==='sentinela'&&!this.dummy&&g.state==='playing'&&this.cd<=0&&this.los&&!this.markedTarget()){
            const stage=g.flow.idx;
            const place=sentinelUnlocked(stage,'bell')&&g.time>=this.bellAt&&dist>=5&&dist<=20&&
              !g.sentinelBells.some(b=>!b.dead&&b.owner===this.id)?this.chooseBell(p):null;
            if(place){this.startSentinel('bell',p,place);break;}
            const velocity=g.expedition?.sentinelTargetMotion??g.playerVel;
            const strafe=dist>.1&&Math.abs(velocity.x*dz-velocity.z*dx)/dist>=3.1;
            if(sentinelUnlocked(stage,'fan')&&g.time>=this.fanAt&&dist<d.range&&(dist>14||strafe)){
              this.startSentinel('fan',p);break;
            }
          }
          const lo = k === 'ranged' ? 9 : 10, hi = k === 'ranged' ? 19 : 17;
          if (dist < lo && this.los) { this.moveDir(-dx, -dz, spd * 1.1, dt); this.face(dx, dz, 8, dt); moveSpeed = spd; this.state = 'reposition'; }
          else if (dist > hi || !this.los) { this.path(dt, spd, true); moveSpeed = spd; this.state = 'chase'; }
          else { this.face(dx, dz, 8, dt); this.strafeT -= dt; if (this.strafeT < 0) { this.strafe = -this.strafe; this.strafeT = 1.2 + Math.random() * 1.2; } this.moveDir(-dz * this.strafe, dx * this.strafe, spd * 0.7, dt); moveSpeed = spd * 0.7; this.state = 'reposition'; }
          this.buffCd -= dt;
          if (k === 'shaman' && this.buffCd <= 0 && g.enemies.filter(o => !o.dead && o !== this && o.pos.distanceTo(this.pos) < 14).length > 0 && this.cd < 1.5) { this.buffCd = 9; this.beginWindup(1.1, 'buff'); }
          else if (this.cd <= 0 && this.los && dist < d.range) {
            if(k==='shaman'&&g.jade?.tryCast(this,p)){
              this.jadeCasting=true; this.state='windup';this.stateT=0;this.windDur=1.2;
              this.play(d.anim.cast||d.anim.attack,{loop:false,fade:.08});
            }else this.beginWindup(d.windup, 'shoot');
          }
        } else if (k === 'rusher') {
          let clear=this.los && dist<13 && dist>3.5;
          for(let i=.35;clear && i<dist;i+=.35)clear=this.supported(this.pos.x+dx*i/dist,this.pos.z+dz*i/dist);
          if (dist >= 13 || !this.los || (dist>3.5 && !clear)) { this.path(dt, spd * 0.75, true); moveSpeed = spd * 0.75; this.state = 'chase'; }
          else if (dist < 5) { this.moveDir(-dx, -dz, spd * 0.5, dt); this.face(dx, dz, 8, dt); moveSpeed = spd * 0.5; }
          else { this.face(dx, dz, 8, dt); this.strafeT -= dt; if (this.strafeT < 0) { this.strafe = -this.strafe; this.strafeT = 0.8; } this.moveDir(-dz * this.strafe, dx * this.strafe, spd * 0.6, dt); moveSpeed = spd * 0.6; this.state = 'reposition'; }
          if (this.cd <= 0 && clear) this.beginWindup(d.windup, 'dash');
        }
        if (this.stateT===0) break; // mantém a animação de preparação
        if (moveSpeed > 0.2) { const sp = moveSpeed; const run = sp > 5.2; this.play(run ? d.anim.run : d.anim.walk, { ts: THREE.MathUtils.clamp(sp / (run ? 6 : 2.4), 0.6, 1.6) }); } else this.play(d.anim.idle);
        break;
      }
      case 'windup': {
        if(this.vigiaPlan){if(stun)this.interrupt();else if(this.stateT>=this.windDur)this.resolveVigia();break;}
        if(this.colossusMove){if(this.stateT>=this.windDur)this.launchColossus();break;}

        if(this.jadeCasting){
          if(stun){this.jadeCasting=false;this.interrupt();break;}
          if(this.stateT>this.windDur+.1){this.state='recover';this.stateT=0;this.windDur=d.recover;this.cd=1.2;}
          break;
        }
        if(this.sentinelMove){
          if(stun){this.interrupt();break;}
          if(this.sentinelMove==='fan'){
            if(this.stateT<this.windDur*.76){this.aimBolt();this.sentinelPoint?.copy(this.aimDir);this.face(dx,dz,5,dt);}
            this.sentinelPreview();
          }
          if(this.stateT>=this.windDur){
            this.clearTele();
            if(this.sentinelMove==='bell'&&this.placeBell()){
              this.state='attack';this.stateT=0;this.bellHop=0;this.vel.set(0,0,0);this.play(d.anim.run,{ts:1.45});
            }else {
              if(this.sentinelMove==='fan')this.shootFan();
              this.sentinelMove=null;this.state='recover';this.stateT=0;this.windDur=d.recover;
            }
          }
          break;
        }
        if(this.guardianMove){
          if(stun){this.interrupt();break;}
          if(this.stateT>=this.windDur){
            this.clearTele();
            if(this.guardianMove==='shield'){
              this.state='attack';this.stateT=0;this.shieldSeconds=0;
              this.play(d.anim.run,{ts:1.65,fade:.045});g.sfx('swing',this.pos,.75);
            }else{
              this.oathLocation();this.guardianMove=null;this.state='recover';this.stateT=0;this.windDur=d.recover;
            }
          }
          break;
        }
        if(d.kind!=='rusher' && d.kind!=='colossus')this.face(dx,dz,5,dt); if (stun) { this.interrupt(); break; }
        const k = d.kind; const prog = this.stateT / this.windDur;
        for (const m of this.glowMats) m.emissiveIntensity = 1.6 + prog * 3;
        if (k === 'ranged') { if(prog<.8)this.aimBolt(); const o = this.hand ? this.hand.getWorldPosition(new THREE.Vector3()) : this.center(); g.fx.tracer(o,this.aimDir,prog<.8?0xff5722:0xffde76,prog<.8 ? .013 : .032,.05); }
        if (k === 'rusher' && this.tele) { this.tele.group.rotation.y = this.yaw + Math.PI; this.tele.group.position.set(this.pos.x, this.gy + 0.06, this.pos.z); }
        if (k === 'storm' && prog < 0.45) { /* marcação segue o jogador no início */ this.teles.forEach((t, i) => { if (i === 0) {this.sp[0]=[p.x,p.z];t.group.position.set(p.x,g.col.groundAt(p.x,p.z,.3,p.y,.7)+.06,p.z);} }); }
        if (this.stateT >= this.windDur) this.strike(dist);
        break;
      }
      case 'attack': {
        if(this.colossusMove){this.stepColossus(dt);break;}

        if(this.sentinelMove==='bell'){this.stepBellHop(dt);break;}
        if(this.guardianMove==='shield'){this.shieldStep(dt);break;}
        const k = d.kind;
        if (k === 'rusher') {
          if(this.ricochetPause>0){
            this.ricochetPause=Math.max(0,this.ricochetPause-dt);
            if(!this.ricochetPause){this.clearTele();this.play(d.model==='ForgeBoar'?'Charge':d.anim.run,{ts:1.6,fade:.06});}
            break;
          }
          this.dashT -= dt; const sp = 15; const n=sp*dt;
          const supported=this.supported(this.pos.x+this.dash.x*(n+.32),this.pos.z+this.dash.z*(n+.32));
          if(!supported)this.dashT=0;
          else {
            const x=this.pos.x,z=this.pos.z;
            const walked=this.stepSafe(this.dash.x*n,this.dash.z*n);
            const forward=(this.pos.x-x)*this.dash.x+(this.pos.z-z)*this.dash.z;
            const wall=walked<n*.35||(canRicochet(g.flow?.idx??0)&&forward<n*.4);
            if(wall){
              if(!this.bounced&&canRicochet(g.flow?.idx??0)&&this.bounceToward(p))break;
              this.dashT=0;
            }
          }
          if(this.emberReady){for(const m of this.glowMats)m.emissiveIntensity=3.5+Math.sin(g.time*18)*.4;}
          if (!this.hitDone && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.15 && Math.abs(p.y - this.pos.y) < 1.8) { this.hitDone = true; g.hitPlayer(d.dmg * this.dmgMul * wk, this.pos, { el: null }); }
          if (Math.random() < 0.7) g.fx.puff(this.pos.x, this.pos.y + 0.2, this.pos.z, 1, 0.5, 0x8a7a68, 0.5, 0.5);
          if (this.dashT <= 0) { this.spillDashEmbers(); for(const m of this.glowMats)m.emissiveIntensity=1.6; this.state = 'recover'; this.stateT = 0; this.windDur = d.recover; this.play(d.anim.idle); this.st.stun = 0.9; }
        } else if (this.stateT > Math.max(0.25, d.recover * 0.4)) { this.state = 'recover'; this.stateT = 0; this.windDur = d.recover; }
        break;
      }
      case 'recover': this.play(d.anim.idle); if(this.guardianMove!=='shield')this.face(dx, dz, 3, dt); if (this.guardianMove==='shield'?this.stateT>=this.windDur:this.stateT>this.windDur) { this.guardianMove=null; this.state = 'chase'; this.stateT = 0; this.cd = (d.kind === 'ranged' ? .44 : .25) + Math.random() * .52; for (const m of this.glowMats) m.emissiveIntensity = 1.6; } break;
    }
    // atualiza rotação/visual
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.mixer.update(dt);
    this.updateBones(); this.visual();
    return false;
  }
  beginWindup(time: number, kind: 'melee' | 'shoot' | 'dash' | 'buff') {
    const d = this.def, g = this.g; this.state = 'windup'; this.stateT = 0; this.windDur = time * (1 + weak(this) * 0.4); this.hitDone = false; this.stagger = 0; (this as unknown as { wk: string }).wk = kind;
    const clipName = kind === 'buff' ? d.anim.cast || d.anim.attack : kind === 'dash' ? d.anim.cast || d.anim.idle : d.anim.attack;
    const a = this.play(clipName, { loop: false, fade: 0.1 });
    if (a && kind === 'dash' && d.model === 'ForgeBoar') a.timeScale = a.getClip().duration / this.windDur;
    if (a && kind !== 'dash') { const dur = a.getClip().duration; a.timeScale = Math.max(0.15, dur * d.hitFrac / this.windDur); }
    g.sfx('warn_'+d.kind, this.pos, .82);
    if(d.kind==='ranged')this.aimBolt();
    if(d.kind==='rusher'||d.kind==='colossus'){
      const p=g.player.pos;
      this.yaw=Math.atan2(p.x-this.pos.x,p.z-this.pos.z);
      this.dash.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
      this.dashT=Math.min(.85,(Math.hypot(p.x-this.pos.x,p.z-this.pos.z)+3)/15);
    }
    if (d.kind === 'rusher') { this.bounced=false;this.ricochetPause=0;this.emberReady=canEmbers(g.flow?.idx??0)&&g.time>=this.emberAt; const tl = g.fx.tele(this.pos.x, this.gy, this.pos.z, 1.15, this.windDur, 0xff6a2a, { rect: true, len: this.dashT*15, yaw: this.yaw + Math.PI }); this.tele = tl; this.teles.push(tl); }
    if (d.kind === 'colossus') { const fx = this.pos.x + Math.sin(this.yaw) * 2.6, fz = this.pos.z + Math.cos(this.yaw) * 2.6; this.teles.push(g.fx.tele(fx, this.gy, fz, 4.4, this.windDur, 0xff4a2a)); }
    if (d.kind === 'storm') {
      const p = g.player.pos, v = g.playerVel; const pts: Array<[number, number]> = [[p.x, p.z], [p.x + v.x * 0.9, p.z + v.z * 0.9], [p.x + (Math.random() - 0.5) * 9, p.z + (Math.random() - 0.5) * 9]];
      pts.forEach(([x, z], i) => { const gy = g.col.groundAt(x, z, 0.3, p.y + 1, 0.7); this.teles.push(g.fx.tele(x, gy, z, 2.5, this.windDur, EL_COLOR.elec)); this.sp = pts; void i; });
    }
    if (d.kind === 'shaman' && kind === 'buff') this.teles.push(g.fx.tele(this.pos.x, this.gy, this.pos.z, 9, this.windDur, EL_COLOR.poison));
    if (d.kind === 'melee') for (const m of this.glowMats) m.emissiveIntensity = 3.5;
  }
  strike(dist: number) {
    const d = this.def, g = this.g, k = d.kind, wk = (this as unknown as { wk: string }).wk, p = g.player.pos, wkm = 1 - weak(this) * 0.8;
    this.state = 'attack'; this.stateT = 0; const a = this.actions[this.cur]; if (a) a.timeScale = 1; this.clearTele();
    if (k === 'melee') { g.sfx('swing', this.pos, 0.6);
      let tip=this.center();
      for(let i=0;i<=8;i++){
        const a=this.yaw-1.1+i*.275;
        const next=new THREE.Vector3(this.pos.x+Math.sin(a)*d.range,this.pos.y+1.54-i*.11,this.pos.z+Math.cos(a)*d.range);
        if(i)g.fx.tracer(tip,next,i<4?0xff8532:0xffdc88,.035,.09+i*.012);
        tip=next;
      }
      const ang = Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw; if (dist < d.range + 0.7 && Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) < 1.1 && Math.abs(p.y - this.pos.y) < 2) g.hitPlayer(d.dmg * this.dmgMul * wkm * (this.buff > 0 ? 1.3 : 1), this.pos, {}); g.fx.burst(this.pos.x + Math.sin(this.yaw) * 1.5, this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw) * 1.5, 8, 4, 0.3, 0.2, 0xf0c080, 0, 0.3); }
    else if (k === 'colossus') {
      g.sfx('slam', this.pos, 1); g.shake(0.4); const fx = this.pos.x + Math.sin(this.yaw) * 2.6, fz = this.pos.z + Math.cos(this.yaw) * 2.6; g.fx.ring(fx, this.gy + 0.1, fz, 0xf07837, 0.5, 4.6, 0.5); g.fx.burst(fx, this.gy + 0.3, fz, 30, 8, 0.7, 0.3, 0xb58b4f, 8, 0.9); g.fx.puff(fx, this.gy + 0.2, fz, 8, 1.6, 0x6a5a4a, 2.5);
      if (Math.hypot(p.x - fx, p.z - fz) < 4.4 && p.y - this.gy < 1.3) g.hitPlayer(d.dmg * this.dmgMul * wkm, this.pos, {});
    }
    else if (k === 'ranged') {
      const marked=this.markedTarget();
      if(marked)this.aimBolt();
      g.sfx('eshoot', this.pos, 0.6);
      this.shoot(30, 'bolt', d.dmg*(marked?BELL.markDmg:1));
      if(marked)this.sentinelMark=0;
    }
    else if (k === 'shaman') { if (wk === 'buff') { g.sfx('poison', this.pos, 0.8); g.fx.ring(this.pos.x, this.gy + 0.1, this.pos.z, EL_COLOR.poison, 0.5, 9, 0.6); for (const o of g.enemies) if (!o.dead && o !== this && o.pos.distanceTo(this.pos) < 9) { o.buff = 6; g.fx.bolt(this.center(), o.center(), EL_COLOR.poison, 0.25, 0.3); g.fx.ring(o.pos.x, o.gy + 0.1, o.pos.z, EL_COLOR.poison, 0.4, 1.8, 0.5); } this.state = 'recover'; this.windDur = 0.8; } else { g.sfx('poison', this.pos, 0.7); this.shoot(13, 'toxic', d.dmg, undefined, 0.02); } }
    else if (k === 'storm') {
      const sp = this.sp || [];
      g.sfx('thunder', this.pos, 0.6);
      for (const [x, z] of sp) { const gy = g.col.groundAt(x, z, 0.3, p.y + 1, 0.7); g.lightningStrike(x, gy, z, 2.5, d.dmg * this.dmgMul * wkm); }
    }
    else if (k === 'rusher') { g.sfx('swing', this.pos, 0.7); this.play(d.model === 'ForgeBoar' ? 'Charge' : d.anim.run, { ts: 1.6, fade: .06 }); }
    if (k !== 'rusher') { this.windDur = d.recover; } for (const m of this.glowMats) m.emissiveIntensity = 1.6;
    this.cd = k === 'storm' ? 3.5 : k === 'shaman' ? 3.2 : k === 'ranged' ? 1.6 + Math.random() : 1.2;
  }
  updateBones() {
    if (this.head) { this.head.getWorldPosition(this.headP); // KayKit posiciona a articulação no pescoço. Centro medido na malha animada.
      const lift={melee:.178,rusher:.19,ranged:.185,shaman:.17,colossus:.21,storm:.14};
      if (this.def.model !== 'ForgeBoar') this.headP.y += this.height*lift[this.def.kind]; } else this.headP.set(this.pos.x, this.pos.y + this.height * 0.9, this.pos.z);
    if (this.chest) this.chest.getWorldPosition(this.chestP); else this.chestP.set(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z);
    if (this.def.kind === 'colossus') { const c = this.chest?.getObjectByName('wcore') as THREE.Mesh | undefined; if (c) { c.getWorldPosition(this.chestP); const m = c.material as THREE.MeshBasicMaterial; const open = this.state === 'recover' || this.state === 'windup'; m.color.setHex(open ? 0xffe0a0 : 0xf07837); c.rotation.y += 0.05; c.scale.setScalar(1 + (open ? 0.3 : 0) + Math.sin(this.g.time * 6) * 0.1); } }
  }
  visual() {
    const gl = statusGlow(this, this.g.time); const f = this.flash > 0 ? 1 : 0;
    for (const m of this.baseMats) { if (f) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.7; } else if (gl.i > 0) { m.emissive.setHex(gl.c); m.emissiveIntensity = gl.i; } else if (this.buff > 0) { m.emissive.setHex(0x87af52); m.emissiveIntensity = 0.35; } else m.emissiveIntensity = 0; }
  }
  dispose() {
    this.resetColossusFx(); this.g.scene.remove(this.root); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root); this.clearTele();
    for (const mat of this.ch.mats) mat.dispose();
    const core = this.chest?.getObjectByName('wcore') as THREE.Mesh<THREE.BufferGeometry, THREE.Material> | undefined;
    if (core) { core.geometry.dispose(); core.material.dispose(); }
  }
}
export const ENEMY_NAMES = Object.keys(ENEMIES);
