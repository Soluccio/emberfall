// Esboço isolado da integração. Não é instanciado pelo Game nem pelo Boss.
// Um director novo por chefe/arena; somente a autoridade chama tickHost.
import type { Scene, Vector3 } from 'three';
import {
  AetherionEclipse, KarganHammer, VyraBrood, type EclipseFrame, type HammerFrame, type JadeEggFrame
} from './bossR12';
import {
  AetherionBrokenMirror, AetherionMirage, KarganSlagChain, R12_EXTRA, VyraConstriction,
  type ChainFrame, type MirrorFrame, type SpiralFrame
} from './bossR12Extra';
import { Vector3 as V3 } from 'three';
import { disposeR12Object } from './bossR12';

type Actor={id:1|2;pos:Vector3;height?:number};
type Move='hammer'|'spiral';
export type BossR12Frame={
  /** Relógio de simulação do anfitrião, não relógio real nem o time do convidado. */
  t:number;
  hammer:HammerFrame|null; chain:ChainFrame|null;
  eggs:JadeEggFrame[]; spiral:SpiralFrame|null;
  eclipse:EclipseFrame|null; mirror:MirrorFrame|null;
  mirages:Array<[number,[number,number,number],number]>;
};
export type BossR12Ports={
  scene:Scene;
  /** Positions dos dois jogadores normais: não ler aqui dentro do swap do simulate. */
  actors:()=>readonly Actor[];
  floor:(x:number,z:number)=>number;
  clearLine:(from:Vector3,to:Vector3)=>boolean;
  damage:(id:Actor['id'],from:Vector3,n:number,move:Move)=>void;
  pullChain:(id:Actor['id'],delta:Vector3,from:Vector3)=>void;
  startOriginalChop:(target:Actor)=>void;
  spawnBuffedRusher:(pos:Vector3)=>void;
  poisonPool:(pos:Vector3)=>void;
  markShard:(pos:Vector3,seconds:number)=>void;
  impactShard:(pos:Vector3,n:number,r:number)=>void;
  mirrorVolley:(from:Vector3,n:number)=>void;
  exposeTrueCore:(seconds:number)=>void;
};
export class BossR12Director {
  readonly hammer=new KarganHammer();
  readonly chain=new KarganSlagChain();
  readonly eggs:VyraBrood;
  readonly spiral=new VyraConstriction();
  readonly eclipse=new AetherionEclipse();
  readonly mirror=new AetherionBrokenMirror();
  private mirages:AetherionMirage[]=[];
  private mirrorStart=-1;
  constructor(private readonly p:BossR12Ports){this.eggs=new VyraBrood(p.scene,p.poisonPool,p.spawnBuffedRusher);}
  /** Chamar uma vez por frame, depois de restaurar o jogador local em Expedition.simulate. */
  tickHost(now:number,dt:number){
    const p=this.p, actors=p.actors();
    this.hammer.step(now,actors,(id,from,n)=>p.damage(id,from,n,'hammer'));
    this.chain.step(now,actors,p.clearLine,p.pullChain,p.startOriginalChop);
    this.eggs.step(now,dt);
    this.spiral.step(now,actors,p.floor,(id,from,n)=>p.damage(id,from,n,'spiral'));
    this.eclipse.step(now,p.markShard,p.impactShard);
    this.mirror.step(now,p.mirrorVolley);
    const f=this.mirror.frame;
    if(f&&now>=f.start+R12_EXTRA.mirror.wind&&this.mirrorStart!==f.start){
      this.clearMirages();
      this.mirrorStart=f.start;
      this.mirages=f.slots.flatMap((pos,i)=>i===f.real?[]:[new AetherionMirage(new V3().fromArray(pos),f.shownHp)]);
      this.mirages.forEach(m=>p.scene.add(m.root));
    }else if(!f)this.clearMirages();
    this.mirages.forEach(m=>m.visual(now,dt));
  }
  /** Usar apenas no acerto confirmado contra o original, não contra um objeto falso. */
  hitTrueCore(now:number,attackKey:number|string,damage:number){
    return this.mirror.hitReal(now,attackKey,damage,this.p.exposeTrueCore);
  }
  targets(){return [...this.eggs.eggs,...this.mirages].filter(t=>!t.dead);}
  frame(now:number):BossR12Frame {
    const f=this.mirror.frame;
    return {t:now,hammer:this.hammer.frame,chain:this.chain.frame,eggs:this.eggs.frames(),
      spiral:this.spiral.frame,eclipse:this.eclipse.frame,mirror:f?{...f}:null,
      mirages:this.mirages.map(m=>[m.id,[m.pos.x,m.pos.y,m.pos.z],m.maxHp])};
  }
  /**
   * O receptor usa quadro.t + no máximo ~120 ms de extrapolação VISUAL.
   * apply de quadro não inflige dano, nunca conduz um spawn; Game.targets da
   * réplica ganha somente cascas/falsos, com IDs espelhados da autoridade.
   * Eclipse aplica movimento local via eclipsePull + Collision.move, inclusive
   * no convidado; co-op não pode disparar um knockback/dano para duplicá-lo.
   * IDs em mirages e eggs preservam a identidade de Target entre os jogadores.
   */
  dispose(){
    this.hammer.cancel();this.chain.clear();this.eggs.clear();this.spiral.clear();
    this.eclipse.cancel();this.mirror.clear();this.clearMirages();
  }
  private clearMirages(){for(const m of this.mirages)disposeR12Object(m.root);this.mirages=[];this.mirrorStart=-1;}
}
