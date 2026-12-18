import type { MapDef } from './maps';
import type { Rect } from './world';
type PropMaker = (x:number,z:number,v?:number,s?:number)=>MapDef['props'][number];
interface PlacementHelpers {
  pil:PropMaker; bar:PropMaker; ruin:PropMaker; crates:PropMaker; barrels:PropMaker; kegs:PropMaker; box:PropMaker;
  st:(x:number,z:number,w:number,d:number,y:number,style:MapDef['blocks'][number]['style'])=>MapDef['blocks'][number];
  br:(x:number,z:number,c:number)=>MapDef['objs'][number];
  ban:(x:number,z:number,ry:number,m:string,y:number)=>MapDef['props'][number];
  torchP:(x:number,z:number,ry:number)=>MapDef['props'][number];
}
// Emberfall r11 — level design procedural com seed (Gunfire Reborn: arena
// legivel, cobertura variada, landmark, replay). Roda sobre a definicao da
// fase (clone) antes de fL construir o mapa. Mesma seed = mesmo layout.
export function R11HASH(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
export function R11PROC(w:MapDef,seed:number,helpers:PlacementHelpers): MapDef{
  if(!w||(w.kind!=="arena"&&w.kind!=="boss"))return w;
  let s=((seed>>>0)^R11HASH(w.id))>>>0||1;
  const R=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
  const RI=(a:number,b:number)=>a+Math.floor(R()*(b-a+1)), RF=(a:number,b:number)=>a+R()*(b-a), pick=<T>(a:readonly T[]):T=>a[Math.floor(R()*a.length)];
  const sh=<T>(src:readonly T[]):T[]=>{const a=[...src];for(let i=a.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const b=w.b,cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2,W=b.x1-b.x0,D=b.z1-b.z0;
  const boss=w.kind==="boss";
  const pal={ash:{ban:["banner_red","banner_triple_red","banner_patternB_yellow","banner_shield_red"],acc:15759415,alt:16742455},
             jade:{ban:["banner_green","banner_triple_green","banner_patternC_green","banner_shield_green"],acc:8892242,alt:6873264},
             storm:{ban:["banner_blue","banner_triple_blue","banner_patternA_blue","banner_shield_blue"],acc:6866651,alt:10138824},
             sanct:{ban:["banner_red","banner_green"],acc:15759415,alt:16742455}}[w.theme]||{ban:["banner_red"],acc:15759415,alt:16742455};
  const dist=(x:number,z:number,p:readonly number[])=>Math.hypot(x-p[0],z-p[1]);
  const inB=(x:number,z:number,m:number)=>x>b.x0+m&&x<b.x1-m&&z>b.z0+m&&z<b.z1-m;
  const inBox=(x:number,z:number,bb:Rect,pad:number)=>Math.abs(x-bb.x)<bb.w/2+pad&&Math.abs(z-bb.z)<bb.d/2+pad;
  const groundY=(x:number,z:number)=>{let y=0,covered=false;
    for(const bb of w.blocks||[])if(bb.style!=="wall"&&inBox(x,z,bb,-0.3)){covered=true;y=Math.max(y,bb.y1)}
    if(!covered)for(const p of w.pits||[])if(inBox(x,z,p,0.9))return -99;
    return y};
  const groundBad=(x:number,z:number,pad:number)=>{ // buraco sem plataforma, parede ou prop/objeto com colisor
    if(groundY(x,z)<-50 || w.protectedWalkways?.some(r=>inBox(x,z,r,pad)))return true;
    for(const bb of w.blocks||[])if(bb.style==="wall"&&inBox(x,z,bb,pad))return true;
    for(const rm of w.ramps||[])if(inBox(x,z,rm,pad*.5))return true;
    for(const p of[...(w.props||[]),...(w.objs||[])])if(p.col&&Math.abs(x-p.x)<p.col[0]/2+pad&&Math.abs(z-p.z)<p.col[1]/2+pad)return true;
    return false;
  };
  const segDist=(x:number,z:number,a:readonly number[],c:readonly number[])=>{const vx=c[0]-a[0],vz=c[1]-a[1],L=vx*vx+vz*vz||1;let t=((x-a[0])*vx+(z-a[1])*vz)/L;t=Math.max(0,Math.min(1,t));return Math.hypot(x-(a[0]+vx*t),z-(a[1]+vz*t))};
  const start=w.start, portal0=[...w.portal];
  // --- spawns variam (jitter validado) ---
  const spawns:MapDef['spawns']=[];
  for(const sp of w.spawns||[]){
    let done: [number,number]|null=null;
    for(let k=0;k<60&&!done;k++){
      const a=R()*Math.PI*2,r=k===0?0:RF(1.5,k<20?4.5:9),x=sp[0]+Math.cos(a)*r,z=sp[1]+Math.sin(a)*r;
      if(inB(x,z,4)&&!groundBad(x,z,1.6)&&dist(x,z,start)>=12&&dist(x,z,portal0)>=6&&spawns.every(q=>dist(x,z,q)>=4))done=[+x.toFixed(2),+z.toFixed(2)];
    }
    for(let k=0;k<80&&!done;k++){const x=RF(b.x0+5,b.x1-5),z=RF(b.z0+5,b.z1-5);
      if(!groundBad(x,z,1.6)&&dist(x,z,start)>=12&&dist(x,z,portal0)>=6&&spawns.every(q=>dist(x,z,q)>=4))done=[+x.toFixed(2),+z.toFixed(2)]}
    spawns.push(done||sp);
  }
  if(w.spawns)w.spawns=spawns;
  // --- bau/loot variam pouco ---
  const jitterPts=(pts:MapDef['chests']):MapDef['chests']=>(pts||[]).map(p=>{for(let k=0;k<10;k++){const x=p[0]+RF(-2.5,2.5),z=p[1]+RF(-2.5,2.5);
    if(inB(x,z,3.5)&&!groundBad(x,z,1.4)&&dist(x,z,start)>=8&&dist(x,z,portal0)>=5)return[+x.toFixed(2),+z.toFixed(2)]}return p});
  if(w.chests)w.chests=jitterPts(w.chests);
  if(w.loot)w.loot=jitterPts(w.loot);
  // --- portal da arena desliza no eixo x (mesma parede/fundo) ---
  if(!boss&&w.portal){
    for(const off of sh([-9,-6,-3,0,3,6,9])){
      const x=portal0[0]+off,z=portal0[1];
      const inPit=(w.pits||[]).some(p=>inBox(x,z,p,1));
      if(inB(x,z,3)&&!inPit&&dist(x,z,start)>=14){w.portal=[x,z];break}
    }
  }
  const portal=w.portal||portal0;
  const keep:Array<[readonly number[],number]>=[[start,10],[portal,boss?6:8]];
  if(w.bossAt)keep.push([w.bossAt,9.5]);
  for(const q of spawns)keep.push([q,4.2]);
  for(const q of[...(w.chests||[]),...(w.loot||[])])keep.push([q,4]);
  const laneTo=boss?(w.bossAt||portal):portal;
  // --- LAYOUT estrutural: a planta muda por seed, nao so objetos ---
  // Arquetipos validados: nao cobrem start/portal/spawns e sempre
  // deixam duas passagens. Mesma seed = mesma planta nos dois clientes.
  const archetypes = boss ? ["divisoria","plataformas","patio-central"] : ["divisoria","plataformas","fosso-ponte","anel-fechado","patio-central","canyon-zigzag","arquibancada","salas-gemeas","ponte-dupla"];
  const archetype = pick(archetypes);
  const structClear=(x:number,z:number,hw:number,hd:number)=>{
    if(!inB(x,z,3))return false;
    for(const[p,r]of [[start,9],[portal,7],...(w.bossAt?[[w.bossAt,9]]:[])] as Array<[readonly number[],number]>)
      if(Math.abs(x-p[0])<hw+r&&Math.abs(z-p[1])<hd+r)return false;
    for(const sp of spawns)if(Math.abs(x-sp[0])<hw+3&&Math.abs(z-sp[1])<hd+3)return false;
    for(const p of w.pits||[])if(Math.abs(x-p.x)<hw+p.w/2&&Math.abs(z-p.z)<hd+p.d/2)return false;
    return true;
  };
  if(archetype==="divisoria"){
    // parede transversal com passagem central e lateral (lado varia)
    const gapSide=pick([-1,1]), wz=cz+RF(-4,4), segW=W/2-7;
    for(const sg of[-1,1]){
      const x=cx+sg*(7+segW/2)+(sg===gapSide?sg*4:0), ww=sg===gapSide?segW-8:segW;
      if(ww>4&&structClear(x,wz,ww/2,0.8))w.blocks.push(helpers.st(+x.toFixed(2),+wz.toFixed(2),+ww.toFixed(2),1.4,3.2,"wall"));
    }
  }else if(archetype==="plataformas"){
    // duas plataformas altas opostas com degraus: rota alta x baixa
    for(const sg of[-1,1]){
      const x=cx+sg*RF(10,14), z=cz+pick([-1,1])*RF(4,9);
      if(!structClear(x,z,5,4))continue;
      w.blocks.push(helpers.st(+x.toFixed(2),+z.toFixed(2),9,7,1.7,"plat"));
      w.blocks.push(helpers.st(+(x-sg*6).toFixed(2),+z.toFixed(2),3,5,0.85,"plat"));
      w.objs.push(helpers.br(+(x+sg*3).toFixed(2),+(z+2.5).toFixed(2),pal.acc));
    }
  }else if(archetype==="fosso-ponte"){
    // fosso transversal com ponte estreita deslocada do centro
    const fz=cz+RF(-5,5), bx=cx+pick([-1,1])*RF(6,11);
    if(true){
      w.pits.push({x:cx,z:+fz.toFixed(2),w:W-8,d:4.4});
      w.blocks.push(helpers.st(+bx.toFixed(2),+fz.toFixed(2),3.2,6.4,0.35,"plat"));
      (w.protectedWalkways??=[]).push({x:+bx.toFixed(2),z:+fz.toFixed(2),w:3.2,d:6.4});
    }
  }else if(archetype==="patio-central"){
    // Gunfire: patio com marco central e varandas nos cantos
    if(structClear(cx,cz,5,5))w.blocks.push(helpers.st(cx,cz,9,9,1.2,"plat"));
    for(const sx of[-1,1])for(const sz of[-1,1]){
      const x=cx+sx*(W/2-9),z=cz+sz*(D/2-10);
      if(structClear(x,z,5,4)){w.blocks.push(helpers.st(+x.toFixed(2),+z.toFixed(2),9,7,2.2,"plat"));
        w.blocks.push(helpers.st(+(x-sx*6.5).toFixed(2),+z.toFixed(2),3,5,1.1,"plat"));}
    }
  }else if(archetype==="canyon-zigzag"){
    // Roboquest: canyon em S, paredes alternadas forcando curva
    for(let i=0;i<3;i++){
      const wz=cz-D/4+i*(D/4), sg=i%2?1:-1, ww=W/2-4;
      const x=cx+sg*(W/4-1);
      if(structClear(x,wz,ww/2,0.8))w.blocks.push(helpers.st(+x.toFixed(2),+wz.toFixed(2),+ww.toFixed(2),1.6,3.4,"wall"));
    }
  }else if(archetype==="arquibancada"){
    // degraus laterais em niveis: altura vira decisao
    for(const sg of[-1,1])for(let lvl=0;lvl<3;lvl++){
      const x=cx+sg*(W/2-5-lvl*4.5);
      if(structClear(x,cz,2.2,D/3))w.blocks.push(helpers.st(+x.toFixed(2),cz,4.4,+(D*0.62).toFixed(2),0.8+lvl*0.8,"plat"));
    }
  }else if(archetype==="salas-gemeas"){
    // duas salas ligadas por duas portas: limpar uma de cada vez ou dividir a dupla
    const wz=cz+RF(-3,3);
    for(const sg of[-1,1]){
      const x=cx+sg*(W/4+2), ww=W/2-10;
      if(ww>4&&structClear(x,wz,ww/2,0.8))w.blocks.push(helpers.st(+x.toFixed(2),+wz.toFixed(2),+ww.toFixed(2),1.5,3.2,"wall"));
    }
    if(structClear(cx,wz+D/5,4,0.8))w.blocks.push(helpers.st(cx,+(wz+D/5).toFixed(2),8,1.5,3.2,"wall"));
  }else if(archetype==="ponte-dupla"){
    const fz=cz+RF(-4,4);
    w.pits.push({x:cx,z:+fz.toFixed(2),w:W-8,d:5});
    for(const sg of[-1,1]){
      const bx=cx+sg*RF(7,12);
      w.blocks.push(helpers.st(+bx.toFixed(2),+fz.toFixed(2),3.4,7,0.35,"plat"));
      (w.protectedWalkways??=[]).push({x:+bx.toFixed(2),z:+fz.toFixed(2),w:3.4,d:7});
    }
  }else{
    // anel de muros baixos com duas aberturas opostas
    const r=RF(11,14), openA=R()*Math.PI;
    for(let i=0;i<10;i++){
      const a=i/10*Math.PI*2;
      const dAng=Math.min(Math.abs(a-openA),Math.abs(a-openA-Math.PI),Math.abs(a-openA+Math.PI));
      if(dAng<0.55)continue;
      const x=cx+Math.cos(a)*r, z=cz+Math.sin(a)*r*0.92;
      if(structClear(x,z,2.6,0.8))w.blocks.push(helpers.st(+x.toFixed(2),+z.toFixed(2),5,1.3,1.5,"wall"));
    }
  }
  // --- padroes de cobertura ---
  const patterns=["anel","cruz","diagonais","clusters","muros-gemeos","pilares"];
  const pattern=pick(patterns), cand:Array<[number,number]>=[];
  const ring=(r:number,n:number,ph:number)=>{for(let i=0;i<n;i++){const a=ph+i/n*Math.PI*2;cand.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r*.92])}};
  if(pattern==="anel"){ring(RF(11,15),8,R()*3);ring(RF(18,22),6,R()*3)}
  else if(pattern==="cruz"){for(const d of[-16,-8,8,16]){cand.push([cx+d,cz+RF(-2,2)]);cand.push([cx+RF(-2,2),cz+d])}}
  else if(pattern==="diagonais"){const sg=pick([-1,1]);for(let i=-2;i<=2;i++){cand.push([cx+i*8,cz+sg*i*6]);cand.push([cx+i*8,cz-sg*i*6+RF(-3,3)])}}
  else if(pattern==="clusters"){for(let c=0;c<4;c++){const qx=cx+pick([-1,1])*RF(8,W/2-9),qz=cz+pick([-1,1])*RF(6,D/2-10);
    for(let i=0;i<3;i++)cand.push([qx+RF(-4,4),qz+RF(-4,4)])}}
  else if(pattern==="muros-gemeos"){const sg=pick([-1,1]);for(let i=-1;i<=1;i++){cand.push([cx+sg*11,cz+i*11]);cand.push([cx-sg*11,cz+i*11+5])}ring(19,4,R()*3)}
  else{ring(RF(13,17),10,R()*3);cand.push([cx+RF(-6,6),cz+RF(-6,6)])}
  for(let i=0;i<220;i++)cand.push([RF(b.x0+6,b.x1-6),RF(b.z0+6,b.z1-6)]); // preenchimento
  const budget=boss?RI(6,8):W<40?RI(5,7):RI(9,13);
  const themeKinds:Record<string,string[]>={ash:["pillar","barrier","wallbroken","crates","barrel","lowwall"],jade:["pillar","barrier","wallbroken","crates","lowwall"],storm:["pillar","barrier","box","crates","lowwall"],sanct:["pillar","crates","barrel"]};
  const kinds=sh(themeKinds[w.theme]||themeKinds.ash);
  const placed:Array<[number,number]>=[];let ki=0;
  const clear=(x:number,z:number,rad:number)=>{
    if(!inB(x,z,4.5)||groundBad(x,z,rad))return false;
    for(const[p,r]of keep)if(dist(x,z,p)<r+rad)return false;
    if(segDist(x,z,start,laneTo)<(W<40?4.6:3.0))return false; // rota de fuga sempre aberta
    for(const q of placed)if(Math.hypot(x-q[0],z-q[1])<5.2)return false;
    for(const hz of w.hazards||[])if(Math.hypot(x-hz.x,z-hz.z)<(hz.r||3)+2)return false;
    return true;
  };
  for(const[x0,z0]of sh(cand)){
    if(placed.length>=budget)break;
    let x:number|null=null,z:number|null=null;const kind=kinds[ki%kinds.length];
    const krad=(kind==="wallbroken"||kind==="barrier"||kind==="lowwall")?3.2:1.8;
    for(let tr=0;tr<4;tr++){const tx=+(x0+RF(-2.4,2.4)).toFixed(2),tz=+(z0+RF(-2.4,2.4)).toFixed(2);
      if(clear(tx,tz,krad)){x=tx;z=tz;break}}
    if(x===null||z===null)continue;
    const gy=groundY(x,z);
    // anti-flutuacao: os 4 cantos do prop precisam do mesmo chao do centro
    const corners=[[krad,0],[-krad,0],[0,krad],[0,-krad]].map(([dx,dz])=>groundY(x+dx,z+dz));
    if(corners.some(cy=>cy<-50||Math.abs(cy-gy)>0.35))continue;
    if(kind==="lowwall"&&gy>0.1)continue;
    ki++;placed.push([x,z]);
    const put=(p:MapDef['props'][number])=>{if(gy>0.1)p.y=+gy.toFixed(2);w.props.push(p)};
    if(kind==="pillar")put(helpers.pil(x,z,RF(1.5,2.1)));
    else if(kind==="barrier")put(helpers.bar(x,z,pick([0,Math.PI/2]),RF(1.3,1.7)));
    else if(kind==="wallbroken")put(helpers.ruin(x,z,pick([0,Math.PI/2])));
    else if(kind==="crates")put(helpers.crates(x,z,pick([0,Math.PI/2])));
    else if(kind==="barrel")put(helpers.barrels(x,z,pick([0,Math.PI/2])));
    else if(kind==="keg")put(helpers.kegs(x,z,pick([0,Math.PI/2])));
    else if(kind==="box")put(helpers.box(x,z,pick([0,Math.PI/2])));
    else{const horiz=R()<.5,len=RF(5,8);w.blocks.push(helpers.st(x,z,horiz?len:1.2,horiz?1.2:len,1.35,"wall"))}
  }
  // --- landmark + braseros (identidade Gunfire: marco legivel) ---
  const lmKind=pick(["statue","crystal","brazier"]);
  for(let k=0;k<24;k++){
    const x=cx+pick([-1,1])*RF(9,Math.max(10,W/2-8)),z=cz+pick([-1,1])*RF(7,Math.max(8,D/2-9));
    if(!clear(x,z,2.2))continue;
    const gy2=groundY(x,z);if(lmKind==="statue")w.objs.push({t:"statue",x:+x.toFixed(2),z:+z.toFixed(2),y:gy2>0.1?gy2:0,col:[2.2,2.2,5]});
    else if(lmKind==="crystal")w.objs.push({t:"crystal",x:+x.toFixed(2),z:+z.toFixed(2),y:gy2>0.1?gy2:0,c:pal.acc,n:RI(5,8),s:RF(1.4,2),light:true,col:[2.6,2.6,3.6]});
    else w.objs.push({t:"brazier",x:+x.toFixed(2),z:+z.toFixed(2),y:gy2>0.1?gy2:0,c:pal.alt,light:true,s:1.7,col:[1.8,1.8,2.2]});
    placed.push([x,z]);break;
  }
  for(const sg of[-1,1]){ // par de braseros guardando a rota
    const t=RF(.35,.65),x=start[0]+(laneTo[0]-start[0])*t+sg*RF(5,7),z=start[1]+(laneTo[1]-start[1])*t+RF(-2,2);
    if(clear(x,z,1.2)){const by=groundY(x,z);const bo=helpers.br(+x.toFixed(2),+z.toFixed(2),pal.acc);if(by>0.1)bo.y=+by.toFixed(2);w.objs.push(bo);placed.push([x,z])}
  }
  // --- estandartes/tochas nas paredes, cor do tema variando ---
  const nb=RI(4,7);
  for(let i=0;i<nb;i++){
    const side=RI(0,3),u=RF(.15,.85),ban=pick(pal.ban);
    if(side===0)w.props.push(helpers.ban(b.x0+W*u,b.z0+.8,0,ban,3));
    else if(side===1)w.props.push(helpers.ban(b.x0+W*u,b.z1-.8,Math.PI,ban,3));
    else if(side===2)w.props.push(helpers.ban(b.x0+.8,b.z0+D*u,Math.PI/2,ban,3));
    else w.props.push(helpers.ban(b.x1-.8,b.z0+D*u,-Math.PI/2,ban,3));
  }
  for(let i=0;i<RI(2,4);i++){const u=RF(.2,.8);w.props.push(helpers.torchP(b.x0+W*u,b.z0+.7,0))}
  // --- hazards giram em torno do centro (validado) ---
  if(w.hazards&&w.hazards.length){
    const ang=pick([-0.5,-0.3,0.3,0.5,Math.PI/2,-Math.PI/2]),ca=Math.cos(ang),sa=Math.sin(ang);
    const moved=w.hazards.map(hz=>{const dx=hz.x-cx,dz=hz.z-cz;return{...hz,x:+(cx+dx*ca-dz*sa).toFixed(2),z:+(cz+dx*sa+dz*ca).toFixed(2)}});
    if(moved.every(hz=>inB(hz.x,hz.z,4)&&dist(hz.x,hz.z,start)>=(hz.r||3)+6&&dist(hz.x,hz.z,portal)>=(hz.r||3)+4&&
        !(w.pits||[]).some(p=>inBox(hz.x,hz.z,p,0))))w.hazards=moved;
  }
  // --- ordem dos grupos das waves varia (mesma composicao) ---
  if(w.waves)w.waves=w.waves.map(wv=>sh(wv));
  // --- luz: cor da paleta varia ---
  if(w.lights&&w.lights.length>1){const li=RI(0,w.lights.length-1);w.lights[li]={...w.lights[li],c:pick([pal.acc,pal.alt,w.lights[li].c])}}
  w.r11={seed:seed>>>0,pattern:archetype+"/"+pattern,placed:placed.length,landmark:lmKind};
  return w;
}
