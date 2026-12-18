// Experimental peer transport. Only pose data is exchanged.
export class Duo extends EventTarget {
  readyState: number = 0;
  private id = crypto.randomUUID();
  private sendPose: (data:string)=>void = () => {};
  private status = document.createElement('div');

  constructor(mode:string) {
    super();
    this.status.style.cssText='position:fixed;right:15px;top:12%;font:18px sans-serif;color:#fff0ce;background:#222b;padding:8px;z-index:10;pointer-events:none';
    document.body.append(this.status);
    if(mode==='local'){
      const channel=new BroadcastChannel('emberfall-duo-test');
      this.readyState=1;
      this.status.textContent='Dupla · Abra este link em outra aba';
      this.sendPose=data=>channel.postMessage({id:this.id,pose:JSON.parse(data)});
      channel.onmessage=e=>this.receive(e.data);
      window.addEventListener('pagehide',()=>this.send('null'));
      // Background tabs may suspend rendering while the other player moves.
      setInterval(()=>{if(document.hidden)this.sendPose(this.latest)},500);
    }else this.connect();
  }

  private latest='null';
  send(data:string){this.latest=data;this.sendPose(data)}
  private receive(packet:{id:string,pose:number[]|null}){
    const p=packet.pose;
    if(p!==null && (!Array.isArray(p)||p.length!==4||!p.every(n=>Number.isFinite(n)&&Math.abs(n)<1000)))return;
    this.status.textContent=p?'Dupla · Aliado no santuário':'Dupla · Aguardando aliado';
    this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(packet)}));
  }
  private connect(){
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
    const box=document.createElement('dialog');
    box.style.cssText='background:#20292c;color:#fff0ce;border:1px solid #b58b4f;width:min(490px,90vw);margin:auto;padding:24px;font-size:20px';
    box.innerHTML='<h2>Dupla · Santuário</h2><p>Um jogador cria o convite e envia o texto ao amigo. O amigo cola o convite, gera a resposta e a devolve ao anfitrião.</p><textarea placeholder="Cole o texto recebido aqui" style="width:100%;height:85px;background:#141c20;color:white;margin:12px 0"></textarea><button class="btn">Criar convite</button> <button class="btn">Usar texto recebido</button> <button class="btn">Copiar</button><p aria-live="polite"></p>';
    document.body.append(box);
    box.showModal();
    const input=box.querySelector('textarea')!;
    const [create,use,copy]=box.querySelectorAll('button');
    const hint=box.querySelectorAll('p')[1];
    const attach=(ch:RTCDataChannel)=>{
      ch.onopen=()=>{
        this.readyState=1;
        box.close();
        this.status.textContent='Dupla conectada · Inicie a expedição';
        this.sendPose=data=>{if(ch.readyState==='open'&&ch.bufferedAmount<4096)ch.send(data)};
      };
      ch.onmessage=e=>{try{this.receive({id:'friend',pose:JSON.parse(e.data)})}catch{}};
      ch.onclose=()=>{this.readyState=3;this.receive({id:'friend',pose:null});this.status.textContent='Dupla desconectada · Recarregue para voltar'};
    };
    pc.ondatachannel=e=>attach(e.channel);
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')hint.textContent='Conexão direta falhou. Recarregue para tentar novamente.'};
    const generate=async()=>{
      hint.textContent='Gerando texto…';
      await pc.setLocalDescription();
      if(pc.iceGatheringState!=='complete')await new Promise<void>(resolve=>{
        pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve()};
        setTimeout(resolve,5000);
      });
      input.value=btoa(JSON.stringify(pc.localDescription));
      input.select();
      hint.textContent=pc.localDescription?.type==='offer'?'Envie o convite. Depois substitua o texto pela resposta e clique em Usar texto recebido.':'Envie a resposta ao anfitrião e aguarde a conexão.';
    };
    const error=()=>hint.textContent='Confira o texto ou recarregue para tentar novamente.';
    create.onclick=()=>{create.disabled=true;attach(pc.createDataChannel('duo'));generate().catch(error)};
    use.onclick=async()=>{
      try{
        const desc=JSON.parse(atob(input.value.trim()));
        if(desc.type!==(pc.localDescription?'answer':'offer'))return void error();
        await pc.setRemoteDescription(desc);
        create.disabled=true;
        if(desc.type==='offer')await generate();
        else hint.textContent='Conectando…';
      }catch{error()}
    };
    copy.onclick=()=>{input.select();navigator.clipboard?.writeText(input.value).catch(()=>{hint.textContent='Pressione Ctrl+C para copiar.'})};
  }
}
