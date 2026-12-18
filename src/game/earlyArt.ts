// Original cartoony 3D scenery. Render-only: no hitboxes, nav or interactions.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
type Tone = 'coal' | 'stone' | 'edge' | 'iron' | 'bronze' | 'gold' | 'cloth' | 'cool' | 'warm';
type Palette = Record<Tone, number>;
const shrine: Palette = { coal:0x171f29, stone:0x394d59, edge:0x69838a, iron:0x343438, bronze:0x95593e, gold:0xe7b171, cloth:0x1e6c73, cool:0x71e8df, warm:0xffc985 };
const wall: Palette = { coal:0x201a23, stone:0x4e3a42, edge:0x87716d, iron:0x322929, bronze:0xa75538, gold:0xf8bc75, cloth:0x913d3f, cool:0x7addd5, warm:0xff953f };
const P = Math.PI;
type Pillar = { x:number; y?:number; z:number; s?:number };
export function earlyArt(ash: boolean, ground: (x:number,z:number)=>number, pillars:readonly Pillar[]) {
  const group = new THREE.Group(); group.name=ash?'Art · Caldeira da Muralha':'Art · Relicário do Santuário';
  const palette=ash?wall:shrine, bins=new Map<Tone,THREE.BufferGeometry[]>();
  const brush = (tone:Tone, source:THREE.BufferGeometry, x:number,y:number,z:number,rx=0,ry=0,rz=0) => {
    if(rx)source.rotateX(rx); if(ry)source.rotateY(ry); if(rz)source.rotateZ(rz); source.translate(x,y,z);
    const geo=source.index?source.toNonIndexed():source;if(geo!==source)source.dispose();
    let items=bins.get(tone);if(!items)bins.set(tone,items=[]);items.push(geo);
  };
  const box=(t:Tone,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rz=0)=>brush(t,new THREE.BoxGeometry(w,h,d),x,y,z,0,ry,rz);
  const disk=(t:Tone,x:number,y:number,z:number,r:number,h:number,n=8,face=false,top=r)=>brush(t,new THREE.CylinderGeometry(top,r,h,n),x,y,z,face?P/2:0,P/n);
  const ring=(t:Tone,x:number,y:number,z:number,r:number,h:number,n=32,face=true)=>brush(t,new THREE.TorusGeometry(r,h,5,n),x,y,z,face?0:P/2);
  const gem=(t:Tone,x:number,y:number,z:number,w:number,h:number,d:number)=>brush(t,new THREE.OctahedronGeometry(1).scale(w,h,d),x,y,z,0,P/4);
  const stud=(x:number,y:number,z:number,r=.10)=>disk('gold',x,y,z,r,.09,6,true);
  const arch=(x:number,base:number,z:number,r:number,layers=2)=>{
    const cy=base+2.35;
    for (const s of [-1,1]){
      const xx=x+s*r;
      box('coal',xx,base+.34,z,1.6,.72,1.48);box('edge',xx,base+.76,z,1.28,.16,1.31);
      box('stone',xx,cy-1,z,1.11,2.12,1.0);box('bronze',xx,cy-.96,z+.51,.21,1.7,.075);
      gem('gold',xx,cy-.95,z+.62,.22,.31,.13);
      for(const h of [.95,2.15])box('edge',xx,base+h,z,1.29,.18,1.18);
    }
    // Aduelas de pedra cortadas radialmente, com juntas separadas.
    for(let i=0;i<13;i++){
      const step=P/13,a=(i+.5)*step,nx=Math.cos(a),ny=Math.sin(a);
      const wedge=(tone:Tone,ri:number,ro:number,d:number,front:number)=>{
        const shape=new THREE.Shape();
        const start=a-step*.482,end=a+step*.482;
        shape.absarc(0,0,ro,start,end,false);
        shape.absarc(0,0,ri,end,start,true);
        shape.closePath();
        brush(tone,new THREE.ExtrudeGeometry(shape,{depth:d,curveSegments:2,bevelSegments:1,bevelThickness:.022,bevelSize:.018}),x,cy,z+front-d);
      };
      wedge(i%3===0?'edge':'stone',r-.45,r+.4+(i===6?.22:0),.98,.49);
      if(layers>1)wedge('coal',r+.448,r+.74+(i===6?.22:0),.92,.425);
      wedge('bronze',r-.37,r-.245,.08,.55);
      if(i%2===0)stud(x+r*nx,cy+r*ny,z+.54,.097);
    }
    gem('gold',x,cy+r+.24,z+.25,.49,.55,.24);
    gem('warm',x,cy+r+.24,z+.46,.26,.35,.15);
  };
  const inlay=(x:number,z:number,y:number,mode:'entry'|'gate'|'ring',r:number)=>{
    const t=mode==='entry'?'cool':mode==='gate'?'warm':'bronze';
    if(mode==='ring'){
      ring('bronze',x,y,z,r,.042,48,false);ring('edge',x,y-.004,z,r-.32,.023,48,false);
      for(let i=0;i<12;i++){
        const a=i*P/6;
        box(i%3===0?'gold':'bronze',x+Math.sin(a)*(r-.65),y,z+Math.cos(a)*(r-.65),.09,.032,i%3===0?.60:.24,a);
      }
    }else for(const a of [-1,1]){
      box('iron',x+.31*a,y,z,.14,.027,.98,a*P/4);
      box(t,x+.22*a,y+.017,z-.07,.045,.015,.66,a*P/4);
    }
  };
  const pennant=(x:number,y:number,z:number,w:number,h:number)=>{
    box('iron',x,y,z,w*1.35,.17,.22);
    for(const s of [-1,1])gem('bronze',x+s*w*.72,y,z,.20,.24,.16);
    const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,-h*.80);s.lineTo(0,-h);s.lineTo(-w/2,-h*.80);s.closePath();
    brush('cloth',new THREE.ExtrudeGeometry(s,{depth:.11,bevelEnabled:false}),x,y-.02,z-.08);
    for(const side of [-1,1]){
      box('gold',x+side*w*.39,y-h*.387,z+.07,.043,h*.76,.032);
      for(const d of [.19,.31])stud(x+side*w*d,y-.22,z+.085,.072);
    }
    gem('bronze',x,y-h*.45,z+.12,w*.23,h*.22,.11);
    gem('gold',x,y-h*.45,z+.22,w*.12,h*.14,.045);
  };
  // Replace the stock pillar mesh while its original collision volume stays unchanged.
  for(const {x,z,y=0,s=1} of pillars){
    // Pilar com caneluras e lanternim aberto. Cada perfil usa a mesma unidade da colisão.
    const profile=(tone:Tone, points:[number,number][],n=12)=>{
      const mesh=new THREE.LatheGeometry(points.map(([r,h])=>new THREE.Vector2(r*s,h*s)),n);
      brush(tone,mesh,x,y,z,0,P/n);
    };
    profile('coal',[[0,0],[.66,0],[.67,.045],[.67,.19],[.62,.24],[.55,.26],[.54,.52],[.48,.58],[0,.58]],8);
    profile('edge',[[.53,.22],[.615,.25],[.615,.308],[.57,.346],[.526,.346]],8);
    profile('bronze',[[.53,.4],[.56,.42],[.56,.493],[.52,.525]],8);
    profile('stone',[[.45,.50],[.467,.63],[.39,.78],[.343,2.59],[.41,2.72],[.42,2.82],[0,2.82]],12);
    profile('iron',[[.40,2.68],[.47,2.76],[.52,2.81],[.52,2.98],[.4,3.075],[0,3.075]],8);
    profile('gold',[[.46,2.767],[.54,2.80],[.54,2.836],[.50,2.86]],8);
    profile('bronze',[[.46,2.94],[.53,2.965],[.53,2.994],[.452,3.034]],8);
    profile('coal',[[0,3.55],[.46,3.55],[.604,3.627],[.604,3.69],[.4,3.744],[.27,3.89],[.16,3.98],[0,4]],8);
    profile('bronze',[[.44,3.55],[.568,3.57],[.609,3.641],[.582,3.66]],8);
    profile(ash?'warm':'cool',[[0,3],[.186,3.12],[.225,3.32],[.164,3.54],[0,3.61]],8);
    const relief=(t:Tone,angle:number,r:number,h:number,outline:[number,number][],depth:number)=>{
      const shape=new THREE.Shape(outline.map(([a,b])=>new THREE.Vector2(a*s,b*s)));
      shape.closePath();
      const mesh=new THREE.ExtrudeGeometry(shape,{depth:s*depth,bevelEnabled:true,bevelSegments:1,bevelThickness:.009*s,bevelSize:.009*s});
      brush(t,mesh,x+Math.sin(angle)*s*r,y+s*h,z+Math.cos(angle)*s*r,0,angle);
    };
    for(let i=0;i<8;i++){
      const a=i*P/4;
      relief('bronze',a,.319,3.02,[[-.074,0],[-.028,.189],[-.032,.429],[-.108,.57],[.108,.57],[.032,.429],[.028,.189],[.074,0]],.058);
      if(i%2===0){
        relief('coal',a,.319,.55,[[-.146,.01],[-.081,.34],[-.062,1.76],[-.156,2.155],[.156,2.155],[.062,1.76],[.081,.34],[.146,.01]],.108);
        relief('bronze',a,.414,.58,[[0,.015],[-.031,.28],[-.02,1.385],[0,1.5],[.02,1.385],[.031,.28]],.022);
        relief('gold',a,.428,2.25,[[0,-.289],[-.139,.04],[0,.321],[.139,.04]],.036);
        relief('iron',a,.472,2.25,[[0,-.196],[-.094,.04],[0,.228],[.094,.04]],.01);
        relief(ash?'warm':'cool',a,.49,2.28,[[0,-.127],[-.042,0],[0,.113],[.042,0]],.014);
      }
    }
  }
  if(!ash){
    // Ceremonial gateway stays behind the playable gate, above its dais.
    arch(0,1.28,-24.75,4.48);
    for(const s of [-1,1]){
      const x=s*8.7;
      box('coal',x,2.25,-24.45,2.46,4.8,1.1);
      box('edge',x,4.7,-24.32,2.78,.35,1.25);
      pennant(x,4.34,-23.62,1.52,3.10);
      box('bronze',s*5.14,.07,-13.6,.25,.12,5.5);
      for(const z of [-14.7,-12.5,-10.5])inlay(s*3.45,z,ground(s*3.45,z)+.07,'entry',.5);
    }
    inlay(0,2,.051,'ring',8.75);
    for(const z of [15,12,9.1,5.8,-5,-8,-11])inlay(0,z,ground(0,z)+.055,'gate',.5);
  }else{
    // Landmark behind the exit; landmarks in front of it are above the arena.
    arch(0,2.38,-43.18,5.10);
    const diskZ=-43.78, diskY=16;
    for(const [t,r,depth] of [['coal',4.7,.73],['stone',4.15,.88],['iron',3.34,.96],['bronze',2.65,1.02]] as const)disk(t,0,diskY,diskZ,r,depth,12,true);
    ring('gold',0,diskY,diskZ+.68,3.86,.085,36);ring('bronze',0,diskY,diskZ+.68,3.08,.14,24);
    for(let i=0;i<12;i++){
      const a=i*P/6, xx=Math.cos(a), yy=Math.sin(a);
      box('bronze',5.02*xx,diskY+5.02*yy,diskZ,1.13,.76,1.04,0,a-P/2);
      stud(3.49*xx,diskY+3.49*yy,diskZ+.57);
    }
    gem('gold',0,diskY,diskZ+.74,1.49,1.79,.27);
    gem('warm',0,diskY,diskZ+1.03,.81,1.22,.23);
    for(const s of [-1,1]){
      const x=s*10.15;
      box('stone',x,6.4,-43.9,2.88,11.5,2.4);
      box('edge',x,11.2,-43.9,3.35,.35,2.75);
      box('coal',x,12.0,-43.9,2.8,1.35,2.45);
      pennant(x,10.6,-42.55,1.62,4.25);
      // Silhouette marks attached to existing pillars.
      pennant(s*11,6.72,-21.22,1.18,2.80);
    }
    for(const z of [25,22,13.4,5,-9,-19,-24,-32.5])inlay(0,z,Math.max(0,ground(0,z))+.057,'gate',.5);
    for(const x of [-2.36,2.36])for(const z of [27,24.6,22.2])inlay(x,z,4.055,'entry',.5);
    // Lava-channel rims are visual markers; nothing blocks either path.
    for(const p of [{x:-7.6,z:8,w:4.8,d:17},{x:8,z:7,w:5.4,d:18}]){
      for(const s of [-1,1]){
        const xx=p.x+s*(p.w*.5-.16);
        box('coal',xx,-.13,p.z,.32,.23,p.d-.3);
        box('bronze',xx,-.026,p.z,.13,.021,p.d-.44);
        for(let i=0;i<7;i++){
          const zz=p.z+(i-3)*(p.d/7.1);
          box('warm',xx,-.012,zz,.1,.022,.57);
        }
      }
    }
  }
  for(const [tone,pieces] of bins){
    const meshGeo=mergeGeometries(pieces);
    for(const geo of pieces)geo.dispose();
    if(!meshGeo)continue;
    const color=palette[tone], luminous=tone==='cool'||tone==='warm';
    const material=new THREE.MeshStandardMaterial({
      color,emissive:luminous?color:0x000000,emissiveIntensity:luminous?.47:0,
      roughness:tone==='gold'||tone==='bronze'?.53:.87,metalness:tone==='gold'||tone==='bronze'?.36:.07,
    });
    const mesh=new THREE.Mesh(meshGeo,material);mesh.name='early-art-'+tone;mesh.receiveShadow=true;mesh.castShadow=!luminous;
    group.add(mesh);
  }
  if(ash) return {group,hemi:1.24,exposure:1.08};
  return {group,hemi:1.19,exposure:1.04};
}
