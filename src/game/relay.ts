// A sala vai no link, não no save. O identificador do jogador dura só nesta aba.
import {RoomChat} from './roomChat';
import {EXPEDITION_PROTOCOL, type Frame, type Pose} from './expeditionWire';
export const onlineRoom = /^[a-f0-9]{32}$/;
// Mantém o atalho antigo apontando para uma única sala compartilhada.
const classicRoom = 'ee10a34ea45a4bdb86ca98356ca00010';
export function resolveRoomCode(value: string | null): string | null {
  if(!value) return null;
  const code=value.toLowerCase();
  if(code==='online') return classicRoom;
  if(onlineRoom.test(code)) return code;
  if(code==='local' || !/^[a-z0-9-]{1,15}$/.test(code)) return null;
  // Prefixo de namespace e até 15 bytes ASCII. Nomes distintos não colidem.
  return 'ff'+Array.from(code,c=>c.charCodeAt(0).toString(16)).join('').padEnd(30,'0');
}
export function newRoom() { return crypto.randomUUID().replace(/-/g, ''); }

export class Relay extends EventTarget {
  readyState = 1;
  slot=0;
  peerFrame?: Frame; peerPose:Pose=null; connected=false;
  frame:Frame={epoch:'',protocol:EXPEDITION_PROTOCOL,stage:0,ready:false,actions:[],ack:0,motion:'idle',hp:0,gold:0,needs:0};
  private readonly id = newRoom();
  readonly chat = new RoomChat(this.id);
  private pose: Pose = null;
  private peer: string | null = null;
  private lastRequest = 0;
  private failures=0;
  private admission=false;
  get canEnter(){return this.admission;}
  private setAdmission(allow:boolean){if(this.admission!==allow){this.admission=allow;this.dispatchEvent(new Event('admission'));}}
  get fresh(){return this.connected&&performance.now()-this.lastRequest<4200;}
  interrupt(message:string){this.readyState=3;this.setAdmission(false);this.clearPeer();this.status.textContent=message;this.running=false;clearTimeout(this.timer);}
  private running = true;
  private status = document.createElement('span');
  private overlay = document.createElement('aside');
  private button = document.createElement('button');
  private timer = 0;
  private copyTimer = 0;
  private setStatus(s:string){if(this.status.textContent!==s)this.status.textContent=s;}
  private readonly endpoint = 'https://emberfall-dupla-relay.humanemeadow128.chatgpt.site/expedition';

  constructor(private readonly room: string) {
    super();
    this.overlay.className = 'dupla-status';
    this.overlay.setAttribute('aria-label', 'Sala da dupla');
    this.status.textContent = 'Conectando à sala…';
    this.status.setAttribute('role', 'status');
    this.button.textContent = 'Copiar link da sala';
    this.button.type = 'button';
    this.button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        this.button.textContent = 'Link copiado';
      } catch { this.button.textContent = 'Copie o endereço do navegador'; }
      clearTimeout(this.copyTimer);
      this.copyTimer = window.setTimeout(() => { this.button.textContent = 'Copiar link da sala'; }, 2300);
    };
    this.overlay.append(this.status, this.button);
    document.body.append(this.overlay);
    this.loop();
    window.addEventListener('pagehide', () => {
      this.running = false;
      clearTimeout(this.timer);
      fetch(this.endpoint, { method:'POST', headers:{'Content-Type':'text/plain'}, body:JSON.stringify({room:this.room,id:this.id,pose:null,frame:{...this.frame,world:undefined,actions:[],ready:false},leave:true}), keepalive:true }).catch(()=>{});
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted && !this.running) { this.running = true; this.loop(); }
    });
  }

  send(data: string) { this.pose = JSON.parse(data) as Pose; }

  private packet(leave = false) { return JSON.stringify({room:this.room,id:this.id,pose:this.pose,frame:{...this.frame,chat:this.chat.packet()},leave}); }

  private emit(id: string, pose: Pose) {
    this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({id,pose})}));
  }

  private clearPeer() {
    if (this.peer) this.emit(this.peer, null);
    this.peer = null;
    this.peerFrame=undefined; this.peerPose=null; this.connected=false;
  }

  private async loop() {
    if (!this.running) return;
    const started = performance.now();
    let wait = this.pose && !document.hidden ? 138 : 620;
    if(this.slot===0)wait=300;
    try {
      const result=await fetch(this.endpoint,{method:'POST',headers:{'Content-Type':'text/plain'},body:this.packet(),signal:AbortSignal.timeout(8500)});
      if (!this.running) return;
      if (result.status===409) {
        this.setAdmission(false);
        this.clearPeer();
        this.status.textContent='Sala cheia · Máximo de 2 jogadores';
        wait = 2000;
      } else {
        if (!result.ok) throw Error('relay');
        const r=await result.json() as {slot:number; peer:number|null; packet:{pose:Pose;frame:Frame}|null};
        this.lastRequest=performance.now();this.failures=0;
        const id=r.peer===null?null:String(r.peer);
        if(this.slot&&this.slot!==r.slot){this.interrupt('A vaga da sessão expirou · Reabram o link juntos');return;}
        this.slot=r.slot; this.connected=!!id;
        if(this.peer&&id!==this.peer)this.emit(this.peer,null);
        this.peer=id;
        const packet=r.packet;
        if(packet&&packet.frame.protocol!==EXPEDITION_PROTOCOL){
          this.peerFrame=undefined;this.peerPose=null;this.connected=false;
          if(id)this.emit(id,null);
          this.setAdmission(false);
          this.setStatus('Versões diferentes · Reabram o jogo nos dois PCs');
          this.timer=window.setTimeout(()=>this.loop(),650);return;
        }

        this.setAdmission(this.slot===1||this.slot===2);
        if(id&&packet)this.chat.receive(packet.frame.chat);
        const isNew=!!packet&&(packet.frame.epoch!==this.peerFrame?.epoch||!packet.frame.seq||packet.frame.seq!==this.peerFrame.seq||(!packet.pose!==!this.peerPose));
        if(!id || !packet){this.peerFrame=undefined;this.peerPose=null;}
        else if(isNew){this.peerFrame=packet!.frame;this.peerPose=packet!.pose;this.emit(id,this.peerPose);}

        const f=this.frame,p=this.peerFrame;
        this.setStatus(!id?'Sala aberta · Aguardando seu amigo':!this.pose||!this.peerPose?'Dupla conectada · Entrem os dois na expedição':
          f.ready && p?.stage===f.stage?(p.ready?'Portal · Dupla pronta':'Portal · Aguardando o aliado entrar'):
          p?.ready && p.stage===f.stage?'Portal · Seu amigo está esperando você':'Expedição cooperativa · '+(this.slot===1?'Anfitrião':'Aliado')+(p&&p.hp>0?' · Aliado '+Math.ceil(p.hp)+' PV':''));

      }
    } catch {
      this.failures++;
      this.status.textContent=this.failures>2?'Sem conexão · Verifique a rede':'Reconectando à sala…';
      if(performance.now()-this.lastRequest>6500)this.clearPeer();
      wait=Math.min(1250,240*this.failures);

    }
    if(this.running)this.timer=window.setTimeout(()=>this.loop(),Math.max(80,wait-(performance.now()-started)));
  }
}

let active: Relay | undefined;
export const currentOnlineRelay = () => active;
export function prepareOnlineRoom(): Relay | undefined {
  const url = new URL(location.href);
  if(!/^https?:$/.test(url.protocol)) return;
  const value=url.searchParams.get('coop'), room=resolveRoomCode(value);
  if(!room) return;
  if(value!==room){url.searchParams.set('coop',room);history.replaceState(null,'',url);}
  active ??= new Relay(room);
  return active;
}
