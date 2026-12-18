import { Duo } from './duo';
import { Relay, onlineRoom, prepareOnlineRoom } from './relay';
import * as THREE from 'three';
import { cloneChar } from './assets';
import type { Game } from './game';
import { Expedition } from './expedition';
import { PoseBlend, type NetPose } from './poseBlend';
import { dressExpeditionKnight } from './enemyLooks';

export class CoopPreview {
  private readonly socket: WebSocket | Duo | Relay;
  private relay?: Relay;
  readonly expedition?:Expedition;
  private readonly peers = new Map<string, {
    avatar: ReturnType<typeof cloneChar>;
    target: THREE.Vector3;
    yaw: number; stage:number; shot?:number; tone:number; delay:PoseBlend; mixer:THREE.AnimationMixer; action?:THREE.AnimationAction; clip?:string;
  }>();

  private nextSend = 0;
  private sampled:NetPose=[0,0,0,0];
  private announced = false;

  constructor(private readonly game: Game, room: string) {
    const url = new URL('/coop/' + room, location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.relay = onlineRoom.test(room) ? prepareOnlineRoom() : undefined;
    this.socket = this.relay ?? (['local','online'].includes(room) ? new Duo(room) : new WebSocket(url));
    if(this.relay)this.expedition=new Expedition(game,this.relay);
    this.socket.addEventListener('message', event => {
      const data = (event as MessageEvent).data;
      const { id, pose } = JSON.parse(data) as { id: string; pose: [number, number, number, number] | null };
      if (!pose) {
        this.remove(id);
        return;
      }
      const [x, y, z, yaw] = pose;
      let peer = this.peers.get(id);
      if (!peer) {
        const avatar = cloneChar('Knight', 1.95, 0x8edaff, ['1H_Sword_Offhand','Badge_Shield','Rectangle_Shield','Round_Shield','Spike_Shield','Knight_Cape','Knight_Helmet','Knight_Head','2H_Sword','1H_Sword'], 0x175478);
        dressExpeditionKnight(avatar,this.relay?.slot===1?'azure':'ember');
        avatar.root.name = 'coop-peer';
        avatar.root.position.set(x, y, z);
        this.game.scene.add(avatar.root);
        peer = { avatar, target: new THREE.Vector3(x, y, z), yaw,stage:-1,delay:new PoseBlend(),tone:0,mixer:new THREE.AnimationMixer(avatar.root) };
        this.peers.set(id, peer);
      }
      peer.target.set(x,y,z);peer.yaw=yaw;
      const stage=this.relay?.peerFrame?.stage??0;
      peer.delay.push([x,y,z,yaw],performance.now(),stage!==peer.stage);peer.stage=stage;

    });
    this.socket.addEventListener('close', () => {
      for (const id of this.peers.keys()) this.remove(id);
    });
  }

  private remove(id: string) {
    const peer = this.peers.get(id);
    if (!peer) return;
    peer.mixer.stopAllAction(); peer.mixer.uncacheRoot(peer.avatar.root);
    peer.avatar.root.removeFromParent();
    for (const material of peer.avatar.mats) material.dispose();
    this.peers.delete(id);
  }

  tick(dt: number) {
    const g = this.game;
    this.expedition?.tick(dt);
    const inSanctuary = g.flow.idx === 0 && ['playing', 'paused', 'ui'].includes(g.state);
    if (!this.relay && this.socket.readyState === WebSocket.OPEN && performance.now() >= this.nextSend) {
      this.nextSend = performance.now() + 50;
      if (inSanctuary) {
        const { x, y, z } = g.player.pos;
        this.socket.send(JSON.stringify([x, y, z, g.player.yaw % (2 * Math.PI)]));
      } else if (this.announced) {
        this.socket.send('null');
      }
      this.announced = inSanctuary;
    }
    const alpha = 1 - Math.exp(-16 * dt);
    for (const peer of this.peers.values()) {
      const root = peer.avatar.root;
      const f=this.relay?.peerFrame;
      root.visible = this.relay ? (this.relay.fresh&&!!this.relay.peerPose&&f?.stage===g.flow.idx&&(f.hp>0||!!this.expedition?.peerDown)&&['playing','ui','paused'].includes(g.state)) : inSanctuary;
      const before=root.position.distanceToSquared(peer.target);
      const now=performance.now();
      if(peer.delay.sample(now,this.sampled)){
        const [x,y,z,yaw]=this.sampled;
        if(before>100)root.position.set(x,y,z);
        else {root.position.x+=(x-root.position.x)*alpha;root.position.y+=(y-root.position.y)*alpha;root.position.z+=(z-root.position.z)*alpha;}
        peer.yaw=yaw;
      }
      // A câmera pode ficar dentro da armadura ao nascer ou cruzar o aliado.
      if (root.visible && root.position.distanceToSquared(g.player.pos) < .81) root.visible = false;
      root.scale.y+=((f?.crouched ? .68 : 1)*root.scale.x-root.scale.y)*Math.min(1,dt*18);
      const shot=f?.shots;
      if(root.visible&&shot!==undefined){
        if(peer.shot!==undefined&&shot>peer.shot&&g.state==='playing'){
          const aim=new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(THREE.MathUtils.clamp(f?.pitch??0,-1.45,1.45),peer.yaw,0,'YXZ'));
          const origin=root.position.clone().add(new THREE.Vector3(0,f?.crouched ? .96 : 1.39,0)).addScaledVector(aim,.65);
          const max=22;
          const wall=g.col.ray(origin.x,origin.y,origin.z,aim.x,aim.y,aim.z,max);
          const end=origin.clone().addScaledVector(aim,Number.isFinite(wall)?Math.min(max,wall):max);
          g.fx.tracer(origin,end,0xc4f5ff,.021,.09);g.fx.flash(origin.x,origin.y,origin.z,0x8deaff,.21,1.8,.095,.6);
          peer.tone=.13;
        }
        peer.shot=shot;
      }
      const m=f?.motion??(before>.025?'walk':'idle');
      const down=!!this.expedition?.peerDown;
      const clip=down?'Death_A':m==='walk'||m==='run'||m==='jump'?'Walking_B':'2H_Melee_Idle';
      if(clip!==peer.clip){
        const c=peer.avatar.clips.get(clip);
        if(c){const prev=peer.action;peer.action=peer.mixer.clipAction(c);peer.action.reset().fadeIn(.13).play();if(down){peer.action.setLoop(THREE.LoopOnce,1);peer.action.clampWhenFinished=true;}else{peer.action.setLoop(THREE.LoopRepeat,Infinity);peer.action.clampWhenFinished=false;}if(prev!==peer.action)prev?.fadeOut(.13);peer.clip=clip;}
      }
      if(peer.action)peer.action.timeScale=m==='run'?1.65:m==='jump'?.48:1;
      peer.mixer.update(dt);peer.tone=Math.max(0,peer.tone-dt);root.rotation.x=down?0:-Math.sin(peer.tone/.13*Math.PI)*.072;

      const difference = peer.yaw + Math.PI - root.rotation.y;
      root.rotation.y += Math.atan2(Math.sin(difference), Math.cos(difference)) * alpha;
    }
  }
}
