import {Rescue} from './rescue';
import { StaticPrison, VIGIA_JUMP, VIGIA_PRISON, type VigiaPlan, type StormTriangle } from './stormR12';
import { SentinelBell, BELL, FAN } from './sentinel';
import { GuardianBanner, OATH } from './guardian';
import * as THREE from 'three';
import { EXPEDITION_PROTOCOL } from './expeditionWire';
import { applyPulse, dealDamage, type DmgOpts, type Target } from './combat';
import { ENEMIES, STAGES, WEAPONS, type El } from './data';
import { Enemy } from './enemies';
import { Relay, newRoom } from './relay';
import type { Game } from './game';
import type { Action, Entry, Frame, Point, WorldFrame } from './expeditionWire';
import { ui } from './store';

const xyz=(v:THREE.Vector3):Point=>[+v.x.toFixed(2),+v.y.toFixed(2),+v.z.toFixed(2)];
const validPoint=(p:unknown):p is Point=>Array.isArray(p)&&p.length===3&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<150);
const validTriangle=(v:unknown):v is [Point,Point,Point]=>Array.isArray(v)&&v.length===3&&v.every(validPoint);
const hasOwn=(o:object,k:PropertyKey)=>Object.prototype.hasOwnProperty.call(o,k);
const near=(a:THREE.Vector3,b:THREE.Vector3,r:number)=>Math.hypot(a.x-b.x,a.z-b.z)<r && Math.abs(a.y-b.y)<3.8;
const turn=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const validEl=(s:unknown):s is El=>s==='fire'||s==='elec'||s==='poison';
export class Expedition {
  ready=false;
  private rescue=new Rescue();
  private reviveAck=0;
  private localDown=false;
  private panel?:HTMLElement;
  get downed(){return this.localDown;}
  get peerDown(){return this.guest?!!this.peer?.rescue?.down[0]:this.rescue.down[1];}
  private get rescueHeld(){const g=this.g;return !g.chatOpen&&!this.localDown&&g.state==='playing'&&(g.keys?.has('KeyE')||g.touch?.interact||!!g.padState?.interact);}
  get allyBody(){
    const p=this.relay.peerPose;
    return this.peerDown&&this.peer?.stage===this.g.flow.idx&&(this.peer.cycle??0)===(this.g.flow.cycle??0)&&p?new THREE.Vector3(p[0],p[1],p[2]):null;
  }
  private canReach(a:THREE.Vector3,b:THREE.Vector3){
    return a.distanceTo(b)<=2 && this.g.col.los(a.clone().add(new THREE.Vector3(0,.65,0)),b.clone().add(new THREE.Vector3(0,.45,0)));
  }
  get canRescue(){const p=this.allyBody;return !this.localDown&&!!p&&this.canReach(this.g.player.pos,p);}
  private fall(){
    if(this.localDown)return;
    const g=this.g,p=g.player;
    this.localDown=true;this.ready=false;p.hp=0;p.burn=0;p.vy=0;p.onGround=true;p.jumpBuf=0;p.vel.set(0,0,0);
    const floor=g.col.groundAt(p.pos.x,p.pos.z,.38,p.pos.y,.55);
    if(floor>-7)p.pos.y=floor;else p.pos.copy(p.lastSafe);
    g.clearCommands?.();g.banner('Caído · Aguarde seu aliado',3);ui.set({tab:false});
  }
  requestDown(){
    if(!this.active||(!this.peer&&!this.localDown&&this.g.flow.idx===0))return false;
    this.fall();if(!this.guest)this.rescue.fall(0);return true;
  }
  private raise(){
    if(!this.localDown)return;
    const g=this.g,p=g.player;this.localDown=false;p.hp=Math.max(1,Math.ceil(g.maxHpTotal()*.35));p.iframes=2;p.burn=0;p.slow=0;p.bellSlow=0;p.noDash=0;p.vy=0;
    g.clearCommands?.();g.banner('Revive concluído · Proteção por 2s',2);
  }
  private hostRescue(dt:number,same:boolean){
    const g=this.g,p=this.peer,pose=this.relay.peerPose;
    if(g.state==='playing'&&g.player.hp<=0&&this.localDown)this.rescue.fall(0);
    if(same&&pose&&p&&p.status==='playing'&&p.hp<=0&&(p.reviveAck??0)===this.rescue.serial[1]){
      this.rescue.fall(1);this.ready=false;
    }
    if(this.rescue.down[0]&&this.rescue.down[1]){
      if(this.end===null){this.end=false;this.queue(['end',false]);g.flow.finish(false);}return;
    }
    const eligible=!!(same&&pose&&p&&p.status==='playing'&&g.state==='playing'&&
      (this.rescue.down[0]?p.reviveHeld&&p.hp>0:this.rescue.down[1]&&this.rescueHeld&&g.player.hp>0)&&
      this.canReach(g.player.pos,new THREE.Vector3(pose[0],pose[1],pose[2])));
    const target=this.rescue.tick(dt,eligible);
    if(target===0)this.raise();
  }
  private guestRescue(p:Frame|undefined,same:boolean){
    if(!same||!p?.rescue)return;
    const r=p.rescue;
    if(r.serial[1]>this.reviveAck){this.reviveAck=r.serial[1];this.raise();}
    if(r.down[1])this.fall();
  }
  private rescueHud(){
    if(typeof document==='undefined'||!document.body)return;
    const g=this.g;
    if(!this.panel){this.panel=document.createElement('aside');this.panel.className='rescue-panel';document.body.append(this.panel);}
    const show=g.state==='playing'&&(this.localDown||this.peerDown);
    this.panel.hidden=!show;if(!show){this.panel.dataset.label='';return;}
    const prog=this.guest?this.peer?.rescue?.progress??0:this.rescue.progress;
    const msg=!this.peer?'Aliado desconectado · Aguardando reconexão':this.localDown?'CAÍDO · Aguarde seu aliado':this.canRescue?'Segure E / Usar para reviver · 3s':'Aliado caído · Aproxime-se';
    if(this.panel.dataset.label!==msg){this.panel.dataset.label=msg;const label=document.createElement('div');label.textContent=msg;const bar=document.createElement('progress');bar.max=3;this.panel.replaceChildren(label,bar);
      if(g.touchMode&&this.canRescue){const revive=document.createElement('button');revive.textContent='Reviver';revive.type='button';revive.onpointerdown=e=>{e.preventDefault();revive.setPointerCapture(e.pointerId);g.touchAction('interact',true);};revive.onpointerup=revive.onpointercancel=revive.onlostpointercapture=()=>g.touchAction('interact',false);this.panel.append(revive);}}
    this.panel.querySelector('progress')!.value=prog;
  }
  private serial=0; private received=0; private outgoing:Entry[]=[]; private peerEpoch='';
  private readonly epoch=newRoom();
  private objects=new WeakMap<object,number>(); private oid=100;
  private replicas=new Map<number,Enemy>(); private remoteBoss=0;
  private visuals=new Map<number,{mesh:THREE.Mesh; target:THREE.Vector3}>();
  private last?:Frame; private selected=-1; private visiting=false; private waiting=false; private simulatedHost?:THREE.Vector3;
  private guestMotion=new THREE.Vector3();
  private guestSample?:{at:THREE.Vector3;t:number;seq:number};
  get unsimulatedHostPosition(){return this.simulatedHost;}
  get enemyActorId(){return this.simulatedHost?2:1;}
  get sentinelTargetMotion(){return this.simulatedHost?this.guestMotion:this.g.playerVel;}
  private worldSeq=0;private seq=0;private run=0;private hostRun=0;
  private history:Array<{seq:number;stage:number;t:number;centers:Map<number,Point>}>=[];
  private latestWorldSeq=0;
  private lastShots=0; private shotTime=-1; private end: null|boolean=null;
  private portalDeadline=0; private guestDamageBudget=0;
  private mineWorld?:WorldFrame;
  get guest(){return this.relay.slot===2;}
  get peer(){return (this.relay.fresh??this.relay.connected) ? this.relay.peerFrame : undefined;}
  get active(){return this.relay.slot>0;}
  get remote(){const p=this.relay.peerPose;return this.peer?.stage===this.g.flow.idx && (this.peer.cycle??0)===(this.g.flow.cycle??0) && this.peer.hp>0 && !this.peerDown && p ? new THREE.Vector3(p[0],p[1],p[2]) : null;}
  constructor(private readonly g:Game,readonly relay:Relay){}
  get blocked(){
    if(!this.active || this.relay.readyState===3)return true;
    if(this.g.flow.idx===0&&!this.guest)return false;
    if(this.guest&&this.last?.world===undefined)return true;
    return !this.peer || !this.relay.peerPose || this.peer.stage!==this.g.flow.idx || (this.peer.cycle??0)!==(this.g.flow.cycle??0) || this.peer.status==='paused';
  }
  atPortal(p:THREE.Vector3,r=3.55){
    const m=this.g.map?.portal;
    return !!m?.group.visible && m.active && near(p,m.group.position,r);
  }
  vote(){ if(!this.localDown&&!this.peerDown&&this.atPortal(this.g.player.pos)){this.ready=true;this.portalDeadline=performance.now()+45000;} }
  private queue(a:Action){
    if(this.outgoing.length>=96 && a[0]!=='end')return;
    this.outgoing.push([++this.serial,this.g.flow.idx,a]);
  }
  private id(o:object){let id=this.objects.get(o);if(!id){id=++this.oid;this.objects.set(o,id);}return id;}
  private resetStage(){
    this.ready=false; this.rescue.reset(); this.localDown=false; this.mineWorld=undefined; this.last=undefined; this.selected=-1;this.latestWorldSeq=0;this.history=[];
    this.guestSample=undefined;this.guestMotion.set(0,0,0);this.replicas.clear(); this.remoteBoss=0; this.clearVisuals();
  }
  private clearVisuals(){
    for(const {mesh} of this.visuals.values()){mesh.removeFromParent();mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose();}
    this.visuals.clear();
  }
  private vigiaWind(e:Enemy):import('./expeditionWire').VigiaWind|null{
    const plan=e.vigiaPlan;
    if(e.state!=='windup'||!plan)return null;
    const remaining=+Math.max(0,e.windDur-e.stateT).toFixed(3);
    if(plan.move==='lightningJump')return [plan.move,xyz(plan.dest),remaining];
    const [a,b,c]=plan.vertices;
    return [plan.move,[[...a],[...b],[...c]],remaining];
  }
  private state():WorldFrame{
    const g=this.g, f=g.flow, b=g.boss, p=g.map.portal;
    const seq=++this.worldSeq;
    const targets=typeof g.targets==='function'?g.targets():[];
    this.history.push({seq,stage:f.idx,t:performance.now(),centers:new Map(targets.map(o=>[o.id,xyz(o.center())]))});
    if(this.history.length>10)this.history.shift();
    return {seq,
      bossR12:g.bossR12?.frame(),
      secretForge:g.map.secretForge?f.secretForge:undefined,
      secretVigia:g.map.secretForge?g.forjaVigia?.secretFrame()??null:undefined,
      jade:g.jade?.snapshot(),
      stormPrisons:(g.stormPrisons??[]).filter(p=>!p.closed).slice(0,8).map(p=>{
        const [a,b,c]=p.vertices;const [i,j,k]=p.pylons;
        return [p.id,p.owner,[[...a],[...b],[...c]],[i.hp,j.hp,k.hp],+p.remaining.toFixed(3)];
      }),
      sentinelBells:(g.sentinelBells??[]).filter(b=>!b.dead).slice(0,16).map(b=>[b.id,b.owner,xyz(b.pos),b.hp]),
      guardianBanner:g.guardianBanner&&!g.guardianBanner.dead?[g.guardianBanner.id,xyz(g.guardianBanner.pos),g.guardianBanner.hp,g.guardianBanner.yaw]:null,
      portal:[p.active,p.group.visible,xyz(p.group.position)], cleared:f.enc.state==='cleared',
      enemies:g.enemies.slice(0,100).map(e=>[e.id,e.def.id,xyz(e.pos),+e.yaw.toFixed(3),e.hp,e.maxHp,e.dead,e.invuln,e.cur,e.state,e.lookSeed,+(e.actions[e.cur]?.timeScale??1).toFixed(2),(e.st.burnT>0?1:0)|(e.st.shockT>0?2:0)|(e.st.poison>0?4:0)|(e.st.breakT>0?8:0),e.state==="windup" && e.def.kind==="rusher"?+e.dashT.toFixed(3):0,e.guardianMove,e.guardianMove&&e.state==="windup"?+Math.max(0,e.windDur-e.stateT).toFixed(3):0,
        e.guardianMove==='oath'&&e.guardianPoint?xyz(e.guardianPoint):null,
        e.sentinelMove&&e.sentinelPoint&&e.state==='windup'?[e.sentinelMove,xyz(e.sentinelPoint),+Math.max(0,e.windDur-e.stateT).toFixed(3)]:null,e.ricochetPause, e.def.kind==='colossus'?[e.colossusMove,e.colossusPoint?xyz(e.colossusPoint):null,e.colossusMove&&e.state==='windup'?Math.max(0,e.windDur-e.stateT):0,e.colossusExpose]:undefined,this.vigiaWind(e)]),
      boss:b?[b.id,xyz(b.pos),b.yaw,b.hp,b.maxHp,b.dead,b.invuln,b.phase,b.t,b.atk?{...b.atk}:null,b.intro,b.transT]:null,
      drops:f.picks.slice(0,128).map(p=>[this.id(p),xyz(p.pos),p.kind,p.val]),
      items:f.ints.filter(i=>i.kind==='weapon'&&!i.used&&i.inst).slice(0,30).map(i=>[this.id(i),i.pos.x,i.pos.z,{...i.inst!},i.price||0]),
      chests:f.ints.filter(i=>i.kind==='chest').map((p,i)=>p.used?i:-1).filter(i=>i>=0),
      projs:g.eprojs.slice(0,84).map(p=>[this.id(p),xyz(p.pos),p.r,p.color,p.kind]),
      zones:g.zones.filter(z=>z.owner!=='player').slice(0,42).map(z=>[this.id(z),[z.x,z.y,z.z],z.r,z.color,z.fired,z.kind==='dot'])
    };
  }
  private apply(w:WorldFrame,stage:number){
    const g=this.g, f=g.flow;
    if(stage!==f.idx){
      if(stage<f.idx || !STAGES[stage])return;
      this.resetStage(); f.go(stage,true);
    }
    const p=g.map.portal;
    if(p.active!==w.portal[0])p.setActive(w.portal[0]);p.group.visible=w.portal[1];p.group.position.fromArray(w.portal[2]);
    const at=f.ints.find(i=>i.kind==='portal'); if(at)at.pos.copy(p.group.position);
    if(w.cleared){
      f.enc.state='cleared';
      if(!this.localDown && !this.peerDown && !this.visiting && this.selected!==stage && (f.mapDef.kind==='arena'||(f.mapDef.kind==='boss'&&stage<STAGES.length-1)) && g.state==='playing'){
        this.selected=stage; this.visiting=true; f.showReward(f.mapDef.kind==='boss'?'Espólio do guardião':'Melhoria de Combate',f.mapDef.kind==='boss'); this.visiting=false;
      }
    } else if(f.mapDef.kind==='arena'||f.mapDef.kind==='boss') f.enc.state='active';
    const ids=new Set(w.enemies.map(e=>e[0]));
    for(const e of [...g.enemies])if(!this.replicas.has(e.id)||!ids.has(e.id)){e.dispose();g.enemies.splice(g.enemies.indexOf(e),1);this.replicas.delete(e.id);}
    for(const [id,type,pos,yaw,hp,maxHp,dead,invuln,clip,state,look,speed,status=0,charge=0,guardian=null,warning=0,oathPoint=null,sentinel=null,ricochet=0,colossus,vigia] of w.enemies){
      if(!hasOwn(ENEMIES,type))continue;
      let e=this.replicas.get(id);
      if(!e){e=new Enemy(g,type,pos[0],pos[2],1,1,stage===0,look);e.id=id;e.pos.fromArray(pos);e.root.position.copy(e.pos);e.root.rotation.y=yaw;this.replicas.set(id,e);g.enemies.push(e);}
      const sent=type==='sentinela'&&Array.isArray(sentinel)&&(sentinel[0]==='fan'||sentinel[0]==='bell')
        &&validPoint(sentinel[1])&&Number.isFinite(sentinel[2])?sentinel:null;
      const cm=type==='colosso'&&Array.isArray(colossus)&&colossus.length===4?colossus:undefined;
      const cp=cm&&validPoint(cm[1])?new THREE.Vector3().fromArray(cm[1]):null;
      if(cm){
        if((cm[0]==='plate'||cm[0]==='quake')&&cp&&state==='windup'&&e.state!=='windup'&&!dead)e.colossusWarning(cm[0],Math.max(0,Math.min(cm[2],1.4)||0),cp);
        if(e.state==='windup'&&state==='attack'&&e.colossusMove&&cp){
          const m=e.colossusMove,q=cp;
          if(m==='quake')g.fx.ring(q.x,q.y+.1,q.z,0xff962a,.05,12,12/11,.92,true);
          else g.fx.tracer(e.center(),q.clone().add(new THREE.Vector3(0,.38,0)),0xf5ae61,.07,.5);
          g.sfx(m==='quake'?'slam':'swing',e.pos,.83);
        }
        e.colossusMove=cm[0]==='plate'||cm[0]==='quake'?cm[0]:null;
        e.setPlateExposure(Math.max(0,Math.min(cm[3],8)||0));
      }
      let storm:VigiaPlan|null=null;
      if(type==='vigia'&&state==='windup'&&Array.isArray(vigia)&&Number.isFinite(vigia[2])){
        if(vigia[0]==='lightningJump'&&validPoint(vigia[1]))storm={move:'lightningJump',dest:new THREE.Vector3().fromArray(vigia[1]),wind:VIGIA_JUMP.wind,cooldown:VIGIA_JUMP.cooldown};
        if(vigia[0]==='staticPrison'&&validTriangle(vigia[1]))storm={move:'staticPrison',vertices:vigia[1],wind:VIGIA_PRISON.wind,cooldown:VIGIA_PRISON.cooldown};
      }
      const previous=e.vigiaPlan;
      if(previous?.move==='lightningJump'&&state!=='windup'&&validPoint(pos)&&previous.dest.distanceToSquared(new THREE.Vector3().fromArray(pos))<1){
        e.pos.fromArray(pos);e.root.position.copy(e.pos);
      }
      e.vigiaPlan=storm;
      if(!dead && state==='windup' && e.state!=='windup'){
        if(type==='guardiao'&&(guardian==='shield'||guardian==='oath')){
          const point=guardian==='oath'&&validPoint(oathPoint)?oathPoint:pos;
          e.guardianWarning(guardian,Math.max(0,Math.min(warning,.9)),new THREE.Vector3().fromArray(point),yaw);
        }else if(sent)e.sentinelWarning(sent[0],Math.max(0,Math.min(sent[2],FAN.wind)),new THREE.Vector3().fromArray(sent[1]));
        else if(storm&&vigia)e.vigiaWarning(storm,Math.max(0,Math.min(vigia[2],storm.wind)));
        else if(!cm?.[0])g.sfx('warn_'+ENEMIES[type].kind,e.pos,.82);
      }
      e.guardianMove=type==='guardiao'&&(guardian==='shield'||guardian==='oath')?guardian:null;
      e.sentinelMove=sent?.[0]??null;
      if(sent){e.sentinelPoint=new THREE.Vector3().fromArray(sent[1]);e.windDur=sent[0]==='fan'?FAN.wind:BELL.wind;e.stateT=e.windDur-Math.max(0,Math.min(sent[2],e.windDur));}
      else e.sentinelPoint=null;
      if(e.state==='windup' && state!=='windup')e.clearTele();
      if(e.def.kind==='rusher'){
        const r=Math.max(0,Math.min(.25,Number(ricochet)||0));
        if(r>0&&e.ricochetPause<=0&&!dead)e.ricochetWarning(new THREE.Vector3().fromArray(pos),yaw,r);
        if(r<=0&&e.ricochetPause>0)e.clearTele();
        e.ricochetPause=r;
      }
      if(state==='windup' && e.state!=='windup' && e.def.kind==='rusher' && charge>0){
        const lane=g.fx.tele(pos[0],pos[1],pos[2],1.15,e.def.windup,0xff6a2a,
          {rect:true,len:Math.min(.85,charge)*15,yaw:yaw+Math.PI});
        e.teles.push(lane);
      }
      if(hp<e.hp&&!e.dead)e.flash=.14;
      if(dead&&!e.dead)e.kill();
      e.hp=hp;e.maxHp=maxHp;e.invuln=invuln;e.st.burnT=status&1;e.st.shockT=status&2;e.st.poison=status&4?1:0;e.st.breakT=status&8;e.state=state as Enemy['state'];e.yaw=yaw;
      if(clip&&clip!==e.cur)e.play(clip,{loop:clip==='Charge'||['idle','detect','chase','reposition'].includes(state),fade:.1,ts:speed});
      else if(e.actions[e.cur])e.actions[e.cur].timeScale=speed;
      e.root.userData.netPos=pos;
    }
    g.jade?.apply(w.jade??[]);
    const banner=w.guardianBanner;
    if(Array.isArray(banner) && Number.isSafeInteger(banner[0]) && banner[0]>=2000000000 &&
       Array.isArray(banner[1])&&banner[1].length===3&&banner[1].every(v=>Number.isFinite(v)&&Math.abs(v)<150) &&
       Number.isFinite(banner[2])&&banner[2]>0&&banner[2]<=OATH.hp && Number.isFinite(banner[3])){
      if(!g.guardianBanner||g.guardianBanner.id!==banner[0]){
        g.guardianBanner?.dispose();
        g.guardianBanner=new GuardianBanner(g,banner[0],new THREE.Vector3().fromArray(banner[1]),banner[3]);
      }
      g.guardianBanner.hp=banner[2];g.guardianBanner.update();
    }else if(g.guardianBanner){g.guardianBanner.kill();g.guardianBanner=null;}
    const bells=new Map((g.sentinelBells??[]).map(b=>[b.id,b]));
    g.sentinelBells=[];
    if(Array.isArray(w.sentinelBells))for(const b of w.sentinelBells.slice(0,16)){
      if(!Array.isArray(b)||!Number.isSafeInteger(b[0])||b[0]<1900000000||!Number.isSafeInteger(b[1])||!validPoint(b[2])||
        !Number.isFinite(b[3])||b[3]<=0||b[3]>BELL.hp)continue;
      const obj=bells.get(b[0])??new SentinelBell(g,b[0],b[1],new THREE.Vector3().fromArray(b[2]));
      obj.hp=b[3];bells.delete(b[0]);g.sentinelBells.push(obj);
    }
    for(const b of bells.values())b.dispose();
    const prisons=new Map((g.stormPrisons??[]).map(p=>[p.id,p]));
    g.stormPrisons=[];
    if(Array.isArray(w.stormPrisons))for(const f of w.stormPrisons.slice(0,8)){
      if(!Array.isArray(f)||!Number.isSafeInteger(f[0])||f[0]<500000000||f[0]>=600000000||!Number.isSafeInteger(f[1])||!validTriangle(f[2])
        ||!Array.isArray(f[3])||f[3].length!==3||f[3].some(n=>!Number.isFinite(n)||n<=0||n>VIGIA_PRISON.hp)
        ||!Number.isFinite(f[4])||f[4]<=0||f[4]>VIGIA_PRISON.duration)continue;
      const [id,owner,verts,health,remaining]=f;
      const prison=prisons.get(id)??new StaticPrison(g,id,owner,verts as StormTriangle);
      prison.remaining=remaining;
      prison.pylons.forEach((p,i)=>{p.hp=health[i];});
      g.stormPrisons.push(prison);prisons.delete(id);
    }
    for(const prison of prisons.values())prison.close();
    if(w.boss){
      const [id,pos,yaw,hp,max,dead,inv,phase,t,atk,intro,trans]=w.boss;
      if(this.remoteBoss!==id||!g.boss){g.boss?.dispose(); f.spawnBoss();this.remoteBoss=id;}
      const b=g.boss!;
      b.id=id;b.pos.fromArray(pos);b.yaw=yaw;b.hp=hp;b.maxHp=max;b.invuln=inv;b.phase=phase;b.t=t;b.atk=atk;b.intro=intro;b.transT=trans;
      if(dead&&!b.dead)b.kill();
    }else if(g.boss){g.boss.dispose();g.boss=null;this.remoteBoss=0;}
    g.bossR12?.sync(w.bossR12);
    if(g.map.secretForge)f.syncSecretForge(w.secretForge,w.secretVigia);
    // Marcadores de baú e relíquias vêm da mesma sala, não de sorteios locais.
    for(const [i,c] of f.ints.filter(p=>p.kind==='chest').entries()){
      this.objects.set(c,i);
      if(w.chests.includes(i)&&!c.used){c.used=true;if(c.group?.children[1])c.group.children[1].visible=false;if(c.group)c.group.rotation.x=-.06; g.sfx('chest',c.pos,.5);}
    }
    const items=new Set(w.items.map(i=>i[0]));
    for(let i=f.ints.length-1;i>=0;i--){
      const p=f.ints[i];if(p.kind!=='weapon'||(items.has(this.objects.get(p)??-1)))continue;
      if(p.group)g.pickupMeshes.remove(p.group);f.ints.splice(i,1);
      const b=g.col.boxes.findIndex(b=>b.x===p.pos.x&&b.z===p.pos.z&&b.w===1.3&&b.d===1.3);if(b>=0)g.col.boxes.splice(b,1);
    }
    const current=new Set(f.ints.map(i=>this.objects.get(i)));
    for(const [id,x,z,inst,price] of w.items)if(!current.has(id)&&hasOwn(WEAPONS,inst.id)){
      f.makeWeaponItem(x,z,{...inst},price,!price);this.objects.set(f.ints[f.ints.length-1],id);
    }
    const ds=new Set(w.drops.map(p=>p[0]));
    for(let i=f.picks.length-1;i>=0;i--){const p=f.picks[i];if(!ds.has(this.objects.get(p)??-1)){g.pickupMeshes.remove(p.mesh);f.picks.splice(i,1);}}
    const drops=new Map(f.picks.map(p=>[this.objects.get(p),p]));
    for(const [id,pos,kind,val] of w.drops){
      let p=drops.get(id);
      if(!p){f.dropPick(new THREE.Vector3().fromArray(pos),kind,val);p=f.picks[f.picks.length-1];this.objects.set(p,id);}
      p.pos.fromArray(pos);
    }
    const live=new Set<number>();
    const visual=(id:number,point:Point,color:number,rad:number,zone=false,hot=false)=>{
      live.add(id);let obj=this.visuals.get(id);
      if(!obj){
        const geom=zone?new THREE.RingGeometry(rad*(hot?.7:.93),rad,36).rotateX(-Math.PI/2):new THREE.IcosahedronGeometry(Math.max(.12,rad),1);
        const mat=new THREE.MeshBasicMaterial({color,transparent:zone,opacity:zone?.55:1,side:THREE.DoubleSide,depthWrite:!zone});
        const mesh=new THREE.Mesh(geom,mat);g.scene.add(mesh);mesh.position.fromArray(point);obj={mesh,target:mesh.position.clone()};this.visuals.set(id,obj);
      }
      obj.target.fromArray(point); if(zone)obj.target.y+=.085;
    };
    for(const [id,pos,r,col] of w.projs)visual(id,pos,col,r);
    for(const [id,pos,r,col,fired,dot] of w.zones)if(!fired||dot)visual(-id,pos,col,r,true,dot&&fired);
    for(const [id,{mesh}] of this.visuals)if(!live.has(id)){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();this.visuals.delete(id);}
  }
  intercept(t:Target,base:number,o:DmgOpts){
    if(!this.guest)return false;
    if(!this.blocked&&!t.dead&&!t.invuln&&Number.isFinite(base)){
      this.queue(['hit',t.id,Math.min(700,base*(o.mult??1)*(['ability','weapon','chain'].includes(o.src??'')?this.g.mods.dmgMul*this.g.metaDmg:1)),!!o.crit,o.el??null,this.latestWorldSeq,xyz(this.g.player.pos),!!o.pulse]);
    }
    return true;
  }
  applyPickup(kind:'gold'|'hp'|'ammo',n:number){
    const g=this.g;
    if(kind==='gold'){g.gold+=n;g.stats.gold+=n;g.sfx('gold',undefined,.5);}
    else if(kind==='hp'){g.healPlayer(n);g.sfx('pickup',undefined,.6);}
    else {for(const w of g.wp)if(w)w.reserve=Math.min(g.reserveMax(w),w.reserve+Math.max(2,Math.round(g.magSize(w)*1.25))*n);g.sfx('pickup',undefined,.6);}
  }
  shareGold(n:number){if(!this.guest&&this.peer)this.queue(['loot','gold',n]);}
  openForgeRune(){if(this.guest)this.queue(['forgeRune']);}
  chest(i:object){const n=this.objects.get(i);if(!this.guest)return false;if(n!==undefined)this.queue(['chest',n]);return true;}
  weapon(i:object){const n=this.objects.get(i);if(!this.guest)return false;if(n!==undefined)this.queue(['weapon',n]);return true;}
  private applyGuestActions(list:Entry[], dt:number){
    const g=this.g,f=g.flow,p=this.remote;
    this.guestDamageBudget=Math.min(1600,this.guestDamageBudget+Math.max(.02,dt)*1200);
    for(const [n,stage,a] of list){
      if(n<=this.received)continue;
      this.received=n;
      if(stage!==f.idx||!Array.isArray(a))continue;
      if(a[0]==='end')continue;
      if(!p)continue;
      if(a[0]==='forgeRune'){f.openSecretForge(p);continue;}
      if(a[0]==='hit'){
        const t=g.targets().find(o=>o.id===a[1]),d=Number(a[2]);
        if(!t||!Number.isFinite(d)||d<1||d>700||d>this.guestDamageBudget||p.distanceTo(t.pos)>110)continue;
        const past=this.history.find(o=>o.seq===a[5]&&o.stage===stage&&performance.now()-o.t<650)?.centers.get(t.id);
        const from=a[6]?.length===3&&a[6].every(Number.isFinite)?new THREE.Vector3().fromArray(a[6]):p;
        const eye=(from.distanceTo(p)<8?from:p).clone().add(new THREE.Vector3(0,this.peer?.crouched ? 1.04 : 1.55,0));
        if(!g.col.los(eye,t.center())&&(!past||!g.col.los(eye,new THREE.Vector3().fromArray(past)))&&p.distanceTo(t.pos)>4)continue;
        if(a[7]===true){
          const origin=from.distanceTo(p)<2?from:p;
          if(!g.col.los(origin.clone().add(new THREE.Vector3(0,.9,0)),t.center()))continue;
          applyPulse(t,origin);
        }
        this.guestDamageBudget-=d;
        const crit=a[3]===true, at=t.center(), actual=dealDamage(g,t,d,{crit,el:validEl(a[4])?a[4]:null,from:eye,src:'remote'});
        if(actual>0)this.queue(['impact',actual,t.dead,crit,xyz(at),!!(t.destructible||t.rewardless),!!t.decoy]);
      }else if(a[0]==='chest'){
        const c=f.ints.filter(i=>i.kind==='chest')[a[1]];
        if(c&&!c.used&&near(p,c.pos,4))f.openChest(c);
      }else if(a[0]==='weapon'){
        const w=f.ints.find(i=>i.kind==='weapon'&&!i.used&&this.id(i)===a[1]);
        if(w?.inst&&near(p,w.pos,4.5)&&(w.price||0)<=(this.peer?.gold??-1)){
          const box=g.col.boxes.findIndex(b=>b.x===w.pos.x&&b.z===w.pos.z&&b.w===1.3&&b.d===1.3);
          if(box>=0)g.col.boxes.splice(box,1);w.used=true;if(w.group)g.pickupMeshes.remove(w.group);
          this.queue(['equip',{...w.inst,mag:0,reserve:w.price||0}]);
        }
      }
    }
  }
  private applyHostActions(list:Entry[]){
    const g=this.g;
    for(const [n,stage,a] of list){
      if(n<=this.received)continue;
      this.received=n;
      if(stage!==g.flow.idx||!Array.isArray(a))continue;
      switch(a[0]){
        case 'hurt':{if(g.state==='playing')g.hitPlayer(a[1],new THREE.Vector3().fromArray(a[2]),{el:a[3],knock:a[4],silent:a[5]});break;}
        case 'bossPull':{if(validPoint(a[1])&&validPoint(a[2]))g.bossR12?.applyChainPull(new THREE.Vector3().fromArray(a[1]));break;}
        case 'impact':{
          if(!a[6])g.stats.damage+=a[1];if(a[2]&&!a[5]){
            g.stats.kills++;
            if (g.flow.idx > 0) g.flow.killStreak?.();
          }
          g.hitMarker?.(a[3],a[2]);g.sfx(a[3]?'crit':'hit',undefined,a[2]?.88:.52);
          if(g.settings.dmgNumbers)g.dmg.spawn(new THREE.Vector3().fromArray(a[4]).add(new THREE.Vector3(0,.3,0)),String(a[1]),a[3]?'#F2E08A':'#E6D9B8',a[3]);
          break;
        }
        case 'bell':{
          if(validPoint(a[1])){
            const pos=new THREE.Vector3().fromArray(a[1]);
            g.sfx('bell_trigger',pos,.82);
            this.g.fx.ring(pos.x,pos.y+.09,pos.z,BELL.color,.45,BELL.radius,.5);
            if(a[2]===true)g.slowFromBell(pos);
          }
          break;
        }
        case 'loot':this.applyPickup(a[1],a[2]);break;
        case 'equip':{
          const src={...a[1]}; if(!hasOwn(WEAPONS,src.id))break;
          const price=src.reserve;if(g.gold<price)break;g.gold-=price;
          const slot=g.wp[0]?(g.wp[1]?g.cur:1):0;
          src.mag=g.magSize(src);src.reserve=Math.round(g.reserveMax(src)*(price?1:.7));
          g.wp[slot]=src;g.cur=slot;g.reloadT=0;g.vm.reloadPhase=0;g.equipView();g.sfx('pickup');g.banner(WEAPONS[src.id].name+' equipada',1.75);break;
        }
        case 'stormCue': if((a[1]==='nova'||a[1]==='vertex')&&validPoint(a[2]))g.stormVisual(a[1],new THREE.Vector3().fromArray(a[2]));break;
        case 'jadeCue': if(validPoint(a[1])&&a[2]>0&&a[2]<=7&&a[3]>0&&a[3]<=1.2)g.jade?.cue(new THREE.Vector3(...a[1]),a[2],a[3],a[4]);break;
        case 'end':if(this.end===null){this.end=a[1];g.flow.finish(a[1]);}break;
      }
    }
  }
  // O anfitrião resolve IA e acertos. O convidado recebe dano só quando seu alvo foi atingido.
  routeHurt(n:number,from:THREE.Vector3,o:{el?:El|null;knock?:number;silent?:boolean}){
    if(!this.visiting||this.guest)return false;
    this.hurtGuest(n,from,o);return true;
  }
  hurtGuest(n:number,from:THREE.Vector3,o:{el?:El|null;knock?:number;silent?:boolean}={}){
    if(this.remote)this.queue(['hurt',n,xyz(from),o.el??null,o.knock??0,!!o.silent]);
  }
  bossPull(delta:THREE.Vector3,from:THREE.Vector3){if(this.remote)this.queue(['bossPull',xyz(delta),xyz(from)]);}
  jadeCue(pos:THREE.Vector3,r:number,seconds:number,blink:boolean){if(!this.guest&&this.remote)this.queue(['jadeCue',xyz(pos),r,seconds,blink]);}
  bellEvent(pos:THREE.Vector3, affectsGuest:boolean){
    if(!this.guest&&this.remote)this.queue(['bell',xyz(pos),affectsGuest]);
  }
  stormCue(kind:'nova'|'vertex',point:THREE.Vector3){
    if(!this.guest&&this.remote)this.queue(['stormCue',kind,xyz(point)]);
  }
  guardianImpact(hits:(p:THREE.Vector3,id:number)=>boolean,damage:number,source:THREE.Vector3,knock:number,el:El|null=null){
    if(this.guest)return;
    const g=this.g, guest=this.remote, local=this.simulatedHost??g.player.pos;
    if(g.player.hp>0&&hits(local,1)){
      const restored=g.player.pos, visiting=this.visiting;
      try{g.player.pos=local;this.visiting=false;g.hitPlayer(damage,source,{knock,el});}
      finally{g.player.pos=restored;this.visiting=visiting;}
    }
    if(guest&&hits(guest,2))this.hurtGuest(damage,source,{knock,el});
  }
  simulate<T>(at:THREE.Vector3,run:()=>T){
    const p=this.remote,g=this.g;
    if(!p||this.guest||(g.player.hp>0&&p.distanceToSquared(at)>=g.player.pos.distanceToSquared(at)))return run();
    const saved=g.player.pos,vel=g.playerVel;
    try{this.visiting=true;this.simulatedHost=saved;g.player.pos=p;g.playerVel=new THREE.Vector3();return run();}
    finally{g.player.pos=saved;g.playerVel=vel;this.visiting=false;this.simulatedHost=undefined;}
  }
  collectGuest(){
    const p=this.remote,g=this.g,f=g.flow,needs=this.peer?.needs??0;
    if(!p||this.guest)return;
    for(let i=f.picks.length-1;i>=0;i--){
      const d=f.picks[i];
      if(d.t<.25||!near(p,d.pos,1.55)||d.kind==='hp'&&!(needs&1)||d.kind==='ammo'&&!(needs&2))continue;
      if(d.kind==='gold')this.applyPickup('gold',d.val);
      this.queue(['loot',d.kind,d.val]);g.pickupMeshes.remove(d.mesh);f.picks.splice(i,1);
    }
  }
  restart(){
    this.end=null;this.resetStage();this.outgoing=[];if(!this.guest)this.run++;
  }
  finished(win:boolean){if(this.end===null){this.end=win;this.queue(['end',win]);}}
  tick(dt:number){
    const g=this.g,f=g.flow,r=this.relay,p=this.peer;
    if(!g.map||['menu','loading'].includes(g.state)){if(this.panel)this.panel.hidden=true;r.send('null');r.frame={...r.frame,ready:false,world:undefined,hp:0,epoch:this.epoch};return;}
    if(p?.epoch && p.epoch!==this.peerEpoch){
      if(this.peerEpoch){this.outgoing=[];this.ready=false;
        if(this.guest&&f.idx>0&&p.stage<f.idx){
          r.interrupt?.('O anfitrião saiu da expedição · Reabram a sala para recomeçar');
          return;
        }
      }
      this.peerEpoch=p.epoch;this.received=0;this.last=undefined;
    }
    const same=!!p&&p.stage===f.idx&&(p.cycle??0)===(f.cycle??0);
    if(!this.guest){
      const pos=same?this.remote:null, stamp=p?.seq??0;
      if(pos && this.guestSample?.seq!==stamp){
        const now=performance.now(), previous=this.guestSample;
        const age=previous?(now-previous.t)/1000:0;
        if(previous&&age>=.025&&age<.7&&previous.at.distanceToSquared(pos)<25)
          this.guestMotion.copy(pos).sub(previous.at).multiplyScalar(1/age).clampLength(0,16);
        else this.guestMotion.set(0,0,0);
        this.guestSample={at:pos,t:now,seq:stamp};
      }else if(!pos||(this.guestSample&&performance.now()-this.guestSample.t>600))this.guestMotion.set(0,0,0);
    }
    if(p&&p.ackFor===this.epoch)this.outgoing=this.outgoing.filter(a=>a[0]>p.ack);
    if(this.guest){
      if(p?.run&&p.run!==this.hostRun){
        if(!this.hostRun && f.idx===0 && (p.cycle??0)>0) f.adoptHostCycle(p.cycle!);
        if(this.hostRun&&p.stage===0){
          if ((p.cycle??0)>f.cycle) {
            if (!f.nextCycle(p.cycle!,true)) return;
          } else if (!(p.cycle??0)) f.startRun(false);
        }
        this.hostRun=p.run;
        if(p.rescue)this.reviveAck=p.rescue.serial[1];
      }
      if(p?.world&&p!==this.last&&p.stage>=f.idx&&(!p.world.seq||p.world.seq!==this.latestWorldSeq)){
        this.apply(p.world,p.stage);this.last=p;this.latestWorldSeq=p.world.seq??0;
      }

      if(p&&['playing','paused','ui'].includes(g.state))this.applyHostActions(p.actions);
      this.guestRescue(p,same);
      if(this.last){
        for(const e of this.replicas.values()){
          const pos=e.root.userData.netPos as Point|undefined;if(pos)e.pos.lerp(new THREE.Vector3().fromArray(pos),1-Math.exp(-18*dt));
          e.root.position.copy(e.pos);e.root.rotation.y+=turn(e.root.rotation.y,e.yaw)*Math.min(1,18*dt);e.mixer.update(dt);e.updateBones();if(e.sentinelMove==='fan'&&e.state==='windup'){e.stateT+=dt;e.sentinelPreview();}e.flash=Math.max(0,e.flash-dt);e.visual();
        }
        g.forjaVigia?.replicaVisual(dt);
        const b=g.boss;if(b){b.t+=dt;b.anim(dt);}
        for(const {mesh,target} of this.visuals.values())mesh.position.lerp(target,1-Math.exp(-20*dt));
        for(const d of f.picks){d.mesh.position.lerp(d.pos,1-Math.exp(-20*dt));d.mesh.rotation.y+=2*dt;}
      }
    }else if(r.slot===1&&g.state==='playing'){
      this.hostRescue(dt,same);
      if(p&&same&&g.state==='playing')this.applyGuestActions(p.actions,dt);
      if(this.ready&&!this.localDown&&!this.peerDown&&p?.ready&&this.remote&&this.atPortal(this.remote,4.05)&&this.atPortal(g.player.pos)&&g.state==='playing'){
        g.sfx('portal');f.tut('portal');this.resetStage(); f.go(f.idx+1,true);
      }
    }
    if(this.ready&&(this.localDown||this.peerDown||!this.atPortal(g.player.pos)||g.state!=='playing'||performance.now()>this.portalDeadline))this.ready=false;
    const waitMessage = 'Aguardando seu aliado';
    if (this.blocked && f.idx > 0 && !this.waiting && g.state === 'playing') {
      g.banner(waitMessage, 2.3);
      this.waiting = true;
    }
    if (this.waiting && !this.blocked && ui.get().hud.banner === waitMessage) g.banner('', 0);
    if(!this.blocked)this.waiting=false;
    if(g.stats.shots!==this.lastShots){this.lastShots=g.stats.shots;this.shotTime=performance.now();}
    const motion=performance.now()-this.shotTime<200?'fire':!g.player.onGround?'jump':Math.hypot(g.player.vel.x,g.player.vel.z)<.35?'idle':g.player.sprinting?'run':'walk';
    const pos=g.player.pos;
    r.send(JSON.stringify([...xyz(pos),g.player.yaw%(Math.PI*2)]));
    if(!this.guest&&r.slot===1&&(!this.mineWorld||performance.now()>this.nextWorld)){
      this.mineWorld=this.state();this.nextWorld=performance.now()+100;
    }
    // Nunca reenviar um evento de outra fase para um personagem recém-carregado.
    this.rescueHud();
    r.frame={epoch:this.epoch,rescue:this.guest?undefined:this.rescue.snapshot(),reviveAck:this.reviveAck,reviveHeld:!!this.rescueHeld,protocol:EXPEDITION_PROTOCOL,crouched:g.crouched,run:this.run,cycle:f.cycle,seq:++this.seq,ackFor:this.peerEpoch,shots:g.stats.shots,pitch:g.player.pitch||0,status:g.state, stage:f.idx,ready:this.ready,ack:this.received,actions:[...this.outgoing],world:this.guest?undefined:this.mineWorld,motion,hp:g.player.hp,gold:g.gold,needs:(g.player.hp<g.maxHpTotal()?1:0)|(g.wp.some(w=>w&&w.reserve<g.reserveMax(w))?2:0)};
    if(this.atPortal(g.player.pos)&&g.state==='playing')ui.get().hud.objective=this.ready?'Portal confirmado · Aguardando a dupla':'Entre no portal com seu aliado';
  }
  private nextWorld=0;
}
