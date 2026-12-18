import type {Game} from './game';
export type ChatPacket={id:string; messages:[number,string][]};
export type ChatMessage={author:string;text:string};
export class RoomChat extends EventTarget {
  readonly history:ChatMessage[]=[];
  private seq=0; private out:[number,string][]=[]; private seen=new Map<string,number>();
  private last=-Infinity;
  constructor(private readonly id:string){super();}
  private add(author:string,text:string){
    this.history.push({author,text});if(this.history.length>32)this.history.shift();
    this.dispatchEvent(new Event('change'));
  }
  send(raw:string,now=performance.now()){
    const value=raw.trim().slice(0,180);
    if(!value||now-this.last<900)return false;
    this.last=now;this.out.push([++this.seq,value]);if(this.out.length>24)this.out.shift();
    this.add('Você',value);return true;
  }
  packet():ChatPacket{return {id:this.id,messages:[...this.out]};}
  receive(value:unknown){
    const p=value as ChatPacket;
    if(!p||typeof p.id!=='string'||!/^[a-f0-9]{32}$/.test(p.id)||p.id===this.id||!Array.isArray(p.messages))return;
    let last=this.seen.get(p.id)??0;
    for(const m of p.messages.slice(-24)){
      if(!Array.isArray(m)||!Number.isSafeInteger(m[0])||m[0]<=last||typeof m[1]!=='string'||!m[1].trim()||m[1].length>180)continue;
      last=m[0];this.add('Aliado',m[1]);
    }
    this.seen.set(p.id,last);
  }
}
export class ChatPanel {
  readonly root=document.createElement('aside');
  readonly history=document.createElement('div');
  readonly form=document.createElement('form');
  readonly input=document.createElement('input');
  readonly button=document.createElement('button');
  readonly status=document.createElement('small');
  open=false;
  constructor(private game:Game,private chat:RoomChat){
    this.root.className='room-chat';this.history.className='room-chat-history';
    this.history.setAttribute('role','log');this.history.setAttribute('aria-live','polite');
    this.input.type='text';this.input.maxLength=180;this.input.placeholder='Mensagem para seu aliado';this.input.autocomplete='off';
    this.input.setAttribute('aria-label','Mensagem para seu aliado');
    this.button.type='submit';this.button.textContent='Enviar';
    this.form.append(this.input,this.button,this.status);this.form.hidden=true;
    this.root.append(this.history,this.form);this.root.hidden=true;document.body.append(this.root);
    this.form.addEventListener('submit',e=>{e.preventDefault();this.submit();});
    this.input.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Enter'&&e.repeat){e.preventDefault();return;}
      if(e.key==='Escape'){e.preventDefault();this.close();}
    });
    this.input.addEventListener('keyup',e=>e.stopPropagation());
    chat.addEventListener('change',()=>this.draw());
  }
  private draw(){
    this.history.replaceChildren(...this.chat.history.map(m=>{
      const row=document.createElement('div'),name=document.createElement('b');
      name.textContent=m.author+' · ';row.append(name,document.createTextNode(m.text));return row;
    }));
    this.history.scrollTop=this.history.scrollHeight;
  }
  show(){
    if(this.game.state!=='playing'||this.open)return;
    this.open=true;this.game.clearCommands();this.form.hidden=false;this.root.hidden=false;
    document.body.classList.add('chat-open');document.exitPointerLock?.();this.input.focus();
  }
  private submit(){
    if(this.input.value.trim()&&!this.chat.send(this.input.value)){
      this.status.textContent='Aguarde um instante para enviar outra mensagem.';return;
    }
    this.close();
  }
  close(){
    if(!this.open)return;
    this.open=false;this.input.value='';this.status.textContent='';this.form.hidden=true;
    document.body.classList.remove('chat-open');this.game.clearCommands();
    this.game.canvas.focus({preventScroll:true});
    if(this.game.state==='playing')this.game.lockPointer();
  }
  tick(){this.root.hidden=this.game.state!=='playing';if(this.root.hidden&&this.open)this.close();}
}
