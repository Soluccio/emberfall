import {models} from './assets';
// Modelos 3D autorais das armas (primeira pessoa) e o sistema do cristal-núcleo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, glowSprite, BRONZE, DARKMET, IVORY } from './decor';
import { EL_COLOR } from './data';

export interface CoreState { f: number; e: number; p: number; rarity: number; base: 'fire' | 'elec' | 'poison' | null; charge: number }
export interface WeaponView {
  id: string; root: THREE.Group; muzzle: THREE.Object3D; ejector: THREE.Object3D; core: THREE.Mesh; shards: THREE.Mesh[]; light: THREE.PointLight; halo: THREE.Sprite;
  moving: Partial<Record<'slide' | 'pump' | 'drum' | 'mag' | 'coil' | 'ring', THREE.Object3D>>; flash: THREE.Group; hands: { r: THREE.Object3D; l: THREE.Object3D | null }; base: THREE.Vector3; ads: THREE.Vector3; length: number;
}
const wood = () => toon(0x6b4a2f), iron = () => toon(DARKMET), bronze = () => toon(BRONZE), ivory = () => toon(IVORY), leather = () => toon(0x3a2c22);

function add<T extends THREE.Object3D>(p: THREE.Object3D, o: T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): T { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; }
const M = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = false; return o; };
/** Cano/tubo ao longo de -Z (lathe com perfil [raio, z]) */
function tube(profile: Array<[number, number]>, mat: THREE.Material, seg = 14) {
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg); g.rotateX(Math.PI / 2); return M(g, mat);
}
/** Perfil lateral extrudado: pontos (frente, altura), largura em X. */
function side(pts: Array<[number, number]>, width: number, mat: THREE.Material, bevel = 0.004) {
  const s = new THREE.Shape(); pts.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }); g.translate(0, 0, -width / 2); g.rotateY(-Math.PI / 2); return M(g, mat);
}
function crystal(h: number, w: number): THREE.Mesh {
  const g = new THREE.CylinderGeometry(w * 0.7, w * 0.7, h, 6, 1); // corpo prismático
  const top = new THREE.ConeGeometry(w * 0.7, h * 0.35, 6); top.translate(0, h / 2 + h * 0.17, 0); const bot = new THREE.ConeGeometry(w * 0.7, h * 0.3, 6); bot.rotateX(Math.PI); bot.translate(0, -h / 2 - h * 0.15, 0);
  const merged = new THREE.BufferGeometry(); const parts = [g, top, bot].map(x => x.toNonIndexed()); let n = 0; for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0; for (const p of parts) { pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); o += p.attributes.position.count; }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3)); merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const m = new THREE.MeshToonMaterial({ color: 0xffd0a0, emissive: 0xf07837, emissiveIntensity: 1, transparent: true, opacity: 0.95 }); return new THREE.Mesh(merged, m);
}
function cage(p: THREE.Object3D, y: number, z: number, r: number, h: number, n = 4) {
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.PI / 4; add(p, M(new THREE.CylinderGeometry(0.004, 0.004, h, 4), bronze()), Math.cos(a) * r, y, z + Math.sin(a) * r); }
  for (const dy of [-h / 2, h / 2]) { const t = M(new THREE.TorusGeometry(r, 0.005, 4, 14), bronze()); add(p, t, 0, y + dy, z, Math.PI / 2); }
}
function hand(root: THREE.Group, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const g = new THREE.Group(); add(g, M(new THREE.SphereGeometry(0.038, 10, 8), leather()), 0, 0, 0).scale.set(1, 0.85, 1.35);
  for (let i = 0; i < 4; i++) add(g, M(new THREE.CapsuleGeometry(0.0075, 0.03, 2, 5), leather()), -0.021 + i * 0.014, 0.0, -0.045, Math.PI / 2, 0, 0);
  add(g, M(new THREE.CylinderGeometry(0.036, 0.042, 0.34, 8), toon(0x4a3a2c)), 0, -0.01, 0.2, Math.PI / 2, 0, 0);
  add(g, M(new THREE.CylinderGeometry(0.047, 0.047, 0.06, 8), bronze()), 0, -0.01, 0.08, Math.PI / 2, 0, 0);
  g.position.set(x, y, z); g.rotation.set(rx, ry, rz); root.add(g); return g;
}


// Oficina do Santuário. Os detalhes são malhas, não texturas emprestadas.
type V3 = [number,number,number];
// O modelo já nasce agrupado por material, mantendo livres só os encaixes animados.
function cast(p:THREE.Object3D, g:THREE.Group) {
  g.updateMatrixWorld(true);
  const batches=new Map<THREE.Material,THREE.BufferGeometry[]>();
  g.traverse(o=>{
    const m=o as THREE.Mesh;
    if(!m.isMesh || Array.isArray(m.material))return;
    const b=m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    b.deleteAttribute('uv');
    b.applyMatrix4(m.matrixWorld);
    const out=batches.get(m.material)??[];
    out.push(b);batches.set(m.material,out);
    m.geometry.dispose();
  });
  for(const [material,parts] of batches) {
    const geometry=mergeGeometries(parts);
    parts.forEach(b=>b.dispose());
    if(geometry)p.add(M(geometry,material));
  }
}
function sweep(p:THREE.Object3D, points:V3[], radius:number, m:THREE.Material, seg=16) {
  const path=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
  return add(p,M(new THREE.TubeGeometry(path,seg,radius,6,false),m));
}
function jewel(p:THREE.Object3D, x:number,y:number,z:number, sx:number,sy:number,sz:number,m:THREE.Material, angle=0) {
  const part=add(p,M(new THREE.OctahedronGeometry(1,0),m),x,y,z,0,0,angle);
  part.scale.set(sx,sy,sz);return part;
}
function collar(p:THREE.Object3D,x:number,y:number,z:number,r:number,w:number,m:THREE.Material,seg=8){
  return add(p,M(new THREE.CylinderGeometry(r,r*.91,w,seg),m),x,y,z,Math.PI/2,0,Math.PI/8);
}
function hardware(p:THREE.Object3D,x:number,y:number,z:number,r:number,m:THREE.Material){
  return add(p,M(new THREE.CylinderGeometry(r,r*.86,.005,6),m),x,y,z,0,0,Math.PI/2);
}
function groove(p:THREE.Object3D,x:number,y:number,z:number,l:number,m:THREE.Material, slant=.15) {
  add(p,M(new THREE.BoxGeometry(.003,.007,l),m),x,y,z,slant);
}
function trimGrip(p:THREE.Object3D,z:number, scale=1){
  const dark=toon(0x3e2929), hide=toon(0x765149), seam=toon(0xc39365);
  add(p,side([[z-.034, -.046],[z+.019,-.049],[z+.045,-.126],[z+.029,-.147],[z-.018,-.143]],.045*scale,dark,.007));
  for(const x of [-.025,.025]){
    add(p,side([[z-.024,-.054],[z+.012,-.056],[z+.032,-.127],[z+.025,-.135],[z-.014,-.127]],.004,hide,.003),x*scale);
    for(let i=0;i<5;i++){
      groove(p,x*scale*1.13,-.064-i*.014,z+.002+i*.004,.026,seam,.37);
    }
  }
}
function forgePistol(body:THREE.Group, slide:THREE.Group){
  const obsidian=toon(0x29273a), mahogany=toon(0x48282e), enamel=toon(0xa73928), copper=toon(0xd38943);
  const parchment=toon(0xffd59d), edge=toon(0xf07637,0xb53c25,.27);
  const dark=toon(0x160d18), light=toon(0xebc07e);
  // Casco grosso, frente chanfrada e duas asas talhadas na culatra.
  const hull = [[-.371,.032],[-.362,.067],[-.322,.087],[-.238,.094],[-.199,.079],[-.11,.089],[.014,.082],[.045,.059],[.024,.009],[-.255,.008],[-.343,.014]] as [number,number][];
  add(slide,side(hull,.079,mahogany,.008));
  add(slide,side([[-.329,.073],[-.259,.084],[-.196,.071],[-.123,.082],[.019,.075],[.031,.058],[-.021,.048],[-.175,.056],[-.218,.045],[-.302,.058]],.084,enamel,.005));
  for(const sign of [-1,1]){
    const x=.05*sign;
    const wing=[[-.32,.033],[-.27,.062],[-.21,.064],[-.145,.036],[-.172,.022],[-.216,.044],[-.265,.049],[-.283,.03]] as [number,number][];
    add(slide,side(wing,.004,copper,.003),x);
    for(let i=0;i<3;i++){
      const z=-.264+i*.03;
      add(slide,side([[z-.019,.035],[z+.007,.043],[z+.022,.032],[z+.007,.024]],.003,i===0?parchment:edge,.001),x*1.045);
    }
    for(const z of [-.342,-.16,.013])hardware(slide,x,.047,z,.006,light);
  }
  add(body,side([[.022,.022],[.045,-.031],[.063,-.105],[.058,-.144],[.006,-.153],[-.008,-.08],[-.076,-.046],[-.178,-.031],[-.237,-.005]],.065,obsidian,.007));
  // Moldura vazada do punho, medalhões e boca de forja.
  sweep(body,[[0,-.025,-.152],[0,-.068,-.122],[0,-.1,-.086],[0,-.096,-.038],[0,-.061,-.012]],.008,copper);
  trimGrip(body,.032);
  add(body,tube([[.026,0],[.047,.008],[.053,.023],[.046,.066],[.038,.073],[.026,.07],[.026,0]],copper,8),0,.05,-.426);
  add(body,tube([[.024,0],[.024,.019],[.021,.021],[.017,.012],[.017,0],[.024,0]],dark,12),0,.05,-.425);
  for(let i=0;i<5;i++){
    const a=Math.PI*(i-2)/4;
    jewel(body,Math.sin(a)*.046,.05+Math.cos(a)*.046,-.414,.005,.006,.013,edge,a);
  }
  for(const sign of [-1,1]){
    sweep(body,[[sign*.044,.077,-.139],[sign*.04,.119,-.118],[sign*.035,.14,-.074],[sign*.028,.114,-.04]],.006,copper,12);
    jewel(body,sign*.039,.132,-.068,.012,.02,.023,parchment,sign*.3);
  }
}
function shardBreach(body:THREE.Group,pump:THREE.Object3D){
  const slate=toon(0x2a3647), blue=toon(0x355166), rib=toon(0xab8153), bone=toon(0xffdca1);
  const hide=toon(0x623d39), lilac=toon(0x937ae6,0x6547b2,.23);
  // Escultura larga de costelas. Bocas são duas silhuetas separadas.
  add(body,side([[-.492,.008],[-.459,.035],[-.36,.061],[-.246,.067],[-.2,.039],[-.221,-.027],[-.434,-.034]],.098,slate,.01));
  add(body,side([[-.263,.069],[-.233,.096],[-.166,.104],[-.07,.068],[.097,.066],[.128,.038],[.103,-.033],[-.17,-.039],[-.246,-.015]],.111,blue,.01));
  for (const sign of [-1,1]) {
    const x=sign*.06;
    add(body,side([[-.242,.031],[-.222,.064],[-.153,.086],[-.085,.06],[.082,.047],[.105,.022],[.057,-.013],[-.143,-.019],[-.223,.001]],.004,rib,.006),x);
    add(body,side([[-.21,.028],[-.197,.052],[-.155,.063],[-.097,.042],[.078,.033],[.073,.015],[-.158,-.002]],.006,slate,.003),x*1.14);
    for (let i=0;i<4;i++) {
      const z=-.21+i*.066;
      hardware(body,x*1.08,.019,z,.008,bone);
      jewel(body,x*1.2,.046,z+.012,.003,.006,.018,i>=2?bone:lilac);
    }
    collar(body,sign*.027,.045,-.496,.029,.051,rib);
    add(body,tube([[.018,0],[.024,0],[.025,.015],[.023,.022],[.017,.023],[.017,0],[.018,0]],bone,10),sign*.027,.045,-.596);
    add(body,side([[.124,.041],[.247,.039],[.358,.016],[.405,.017],[.42,-.064],[.366,-.089],[.309,-.091],[.221,-.066],[.147,-.038]],.004,hide,.009),sign*.035);
    sweep(body,[[sign*.037,.021,.211],[sign*.041,-.004,.101],[sign*.042,-.013,.003]],.006,rib,9);
  }
  add(body,side([[.371,.029],[.412,.021],[.426,-.059],[.395,-.093],[.365,-.085]],.067,slate,.008));
  for(let i=0;i<6;i++)add(pump,M(new THREE.TorusGeometry(.039,.004,4,10),i===0||i===5?bone:hide),0,(i-2.5)*.027,0,Math.PI/2);
}
function oracleBase(body:THREE.Group, tint:THREE.Material, trim:THREE.Material, gripZ=.075){
  add(body,side([[-.27,.036],[-.202,.055],[-.08,.037],[.032,.056],[.085,.043],[.11,-.013],[.079,-.045],[-.102,-.022],[-.246,-.008]],.077,tint,.009));
  for(const sign of [-1,1]){
    add(body,side([[-.18,.021],[-.047,.027],[.035,.04],[.064,.015],[.04,-.009],[-.112,-.005]],.006,trim,.004),sign*.042);
    for(let i=0;i<3;i++)hardware(body,sign*.049,.015,-.14+i*.061,.005,trim);
  }
  trimGrip(body,gripZ,.89);
}
function stormHarp(body:THREE.Group){
  const midnight=toon(0x26324f), blue=toon(0x435c93), gold=toon(0xc79455);
  const pearl=toon(0xffddb2), glass=toon(0x94eaff,0x499af3,.48), wire=toon(0x64c5ff,0x5d90fa,.28);
  oracleBase(body,midnight, gold);
  for(const s of [-1,1]){
    const arm:V3[]=[[s*.012,.018,-.29],[s*.062,.02,-.324],[s*.128,.05,-.288],[s*.152,.101,-.204],[s*.117,.149,-.104],[s*.068,.162,-.028]];
    sweep(body,arm,.018,midnight,22);
    sweep(body,arm.map(([x,y,z])=>[x,y+.009,z] as V3),.01,gold,24);
    sweep(body,[[s*.036,.044,-.267],[s*.081,.092,-.217],[s*.123,.122,-.155],[s*.116,.144,-.11]],.009,blue,15);
    jewel(body,s*.127,.113,-.172,.018,.023,.035,pearl,s*.2);
    jewel(body,s*.073,.173,-.04,.013,.018,.025,glass,s*.55);
  }
  sweep(body,[[-.065,.163,-.025],[0,.145,-.033],[.065,.163,-.025]],.014,blue,12);
  for(let i=-2;i<=2;i++){
    const off=i*.025, len=Math.abs(i)*.012;
    sweep(body,[[off*.65,.15-len*.5,-.038],[off,.10,-.133],[off*.7,.064,-.24+len]],.0019,wire,9);
    jewel(body,off*.64,.155-len*.5,-.031,.006,.005,.008,gold);
  }
  for(const side of [-1,1]) {
    jewel(body,side*.045,.106,-.108,.013,.026,.012,glass,side*.38);
    jewel(body,side*.035,.073,-.224,.008,.011,.029,glass,side*.1);
  }
  jewel(body,0,.088,-.341,.019,.021,.025,glass);
  collar(body,0,.076,-.3,.029,.02,gold);
}
function dahliaBloom(body:THREE.Group){
  const bark=toon(0x342b30), jade=toon(0x537337), pale=toon(0xd5ac6e), leaf=toon(0x89be58), gold=toon(0xae8050);
  const pollen=toon(0xe5ff91,0x9fd34e,.35);
  oracleBase(body,bark,gold);
  for(const side of [-1,1]){
    sweep(body,[[side*.026,.038,.024],[side*.059,.06,-.086],[side*.07,.04,-.151],[side*.072,.052,-.238],[side*.048,.069,-.287]],.013,jade);
    sweep(body,[[side*.028,.047,.009],[side*.073,.074,-.103],[side*.074,.073,-.192],[side*.053,.076,-.255]],.003,leaf);
    jewel(body,side*.063,.083,-.14,.02,.026,.048,pale,side*.29);
    jewel(body,side*.047,.086,-.076,.017,.022,.03,leaf,side*.24);
  }
  // Corola com pétalas arredondadas no ombro, aletas atrás e aresta marfim.
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3, tier=i%2, cluster=add(body,new THREE.Group(),0,.078,-.307,0,0,a);
    const plate=add(cluster,side([[-.05,.038],[-.04,.063],[-.016,.092],[.038,.102],[.074,.086],[.09,.053],[.056,.035],[.015,.027],[-.022,.025]],.029,tier?jade:leaf,.009));
    plate.rotation.z=.1;
    sweep(cluster,[[0,.047,-.043],[0,.078,-.009],[0,.094,.033],[0,.073,.075]],.004,pale,14);
    jewel(cluster,0,.069,-.028,.008,.012,.012,pollen);
  }
  add(body,tube([[.013,0],[.025,0],[.039,.025],[.032,.047],[.015,.046],[.013,0]],gold,8),0,.078,-.364);
  jewel(body,0,.08,-.362,.012,.014,.01,pollen);
  for(const side of [-1,1]){
    jewel(body,side*.041,.108,-.121,.011,.017,.027,pollen,side*.4);
    jewel(body,side*.024,.12,-.067,.012,.016,.032,jade,side*.25);
  }
}
export function buildWeapon(id: string, withHands = true): WeaponView {
  const root = new THREE.Group(); const moving: WeaponView['moving'] = {};
  let core = crystal(0.05, 0.016), muzzleZ = -0.4, muzzleY = 0.04, rh: [number, number, number, number, number, number] = [0, -0.07, 0.08, -0.2, 0, 0], lh: typeof rh | null = null; let length = 0.5;
  const body = new THREE.Group(); root.add(body);
  let coreAt: [number, number, number] = [0, 0.1, -0.1];
  switch (id) {
    case 'lira': case 'dalia': {
      const art=new THREE.Group();
      (id==='lira'?stormHarp:dahliaBloom)(art);cast(body,art);
      coreAt=[0,.11,-.108]; core=crystal(id==='lira'?.063:.048,id==='lira'?.018:.022); muzzleZ=-.36; muzzleY=.08; break;
    }
    case 'brasa': {
      const slide = new THREE.Group(); body.add(slide);
      const solid=new THREE.Group(), mechanical=new THREE.Group();
      forgePistol(solid,mechanical);cast(body,solid);cast(slide,mechanical);
      coreAt = [0, 0.109, -0.07]; core = crystal(0.044, 0.021); muzzleZ = -0.42; muzzleY = 0.05; moving.slide = slide;
      rh = [0.0, -0.085, 0.1, -0.2, 0, 0]; lh = null; length = 0.45; break;
    }
    case 'estilhaco': {
      for (const sx of [-0.017, 0.017]) { add(body, tube([[0.014, 0], [0.016, 0.45], [0.02, 0.5], [0.032, 0.54], [0.0, 0.54]], iron(), 10), sx, 0.045, -0.54); add(body, M(new THREE.TorusGeometry(0.02, 0.004, 4, 10), bronze()), sx, 0.045, -0.15); add(body, M(new THREE.TorusGeometry(0.02, 0.004, 4, 10), bronze()), sx, 0.045, -0.32); }
      add(body, side([[0, 0], [-0.22, 0], [-0.22, 0.07], [0, 0.08]], 0.07, bronze()), 0, -0.005, 0.1);
      add(body, M(new THREE.TorusGeometry(0.04, 0.007, 5, 14), ivory()), 0.036, 0.04, -0.02, 0, Math.PI / 2);
      add(body, side([[0, 0.05], [0.28, 0.02], [0.3, -0.07], [0.24, -0.1], [0.02, -0.02]], 0.05, wood(), 0.008), 0, 0.0, 0.12);
      const pump = add(body, M(new THREE.CylinderGeometry(0.03, 0.03, 0.19, 10), wood()), 0, -0.008, -0.31, Math.PI / 2); add(pump, M(new THREE.TorusGeometry(0.031, 0.004, 4, 12), bronze()), 0, 0.07, 0, Math.PI / 2); moving.pump = pump;
      const solid=new THREE.Group(), mechanical=new THREE.Group();
      shardBreach(solid,mechanical);cast(body,solid);cast(pump,mechanical);
      add(body, side([[0, 0], [-0.03, -0.1], [0.01, -0.12], [0.04, -0.02]], 0.026, wood()), 0, -0.04, 0.11);
      for (let i = 0; i < 3; i++) { const c = crystal(0.055 - i * 0.007, 0.014); c.name = i === 0 ? 'core' : ''; add(body, c, (i - 1) * 0.026, 0.1 + (i === 1 ? 0.012 : 0), -0.14, 0, 0, (i - 1) * 0.35); if (i === 0) core = c; else c.material = core.material; }
      add(body, M(new THREE.BoxGeometry(0.11, 0.012, 0.07), bronze()), 0, 0.083, -0.14);
      coreAt = [0, 0.12, -0.14]; muzzleZ = -0.6; muzzleY = 0.045; rh = [0.0, -0.07, 0.17, -0.3, 0, 0]; lh = [0, -0.04, -0.3, -0.05, 0, 0]; length = 0.7; break;
    }
    case 'vespa': {
      add(body, side([[0.06, 0], [-0.22, 0], [-0.26, 0.03], [-0.26, 0.085], [0.0, 0.1], [0.08, 0.06]], 0.05, bronze()), 0, 0.0, 0.05);
      add(body, tube([[0.012, 0], [0.012, 0.18], [0.03, 0.2], [0.042, 0.27], [0.0, 0.27]], iron(), 10), 0, 0.05, -0.26);
      add(body, M(new THREE.ConeGeometry(0.012, 0.07, 6), ivory()), 0, 0.065, -0.4, -Math.PI / 2);
      const drum = new THREE.Group(); add(body, drum, 0, -0.09, -0.02);
      add(drum, M(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 14), iron()), 0, 0, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) add(drum, M(new THREE.CylinderGeometry(0.072, 0.072, 0.012, 14), i % 2 ? ivory() : bronze()), (i - 2) * 0.014, 0, 0, 0, 0, Math.PI / 2);
      moving.drum = drum; add(body, side([[0, 0], [0.04, -0.13], [0.0, -0.14], [-0.03, -0.01]], 0.034, wood()), 0, 0.0, 0.1);
      add(body, side([[0.1, 0.03], [0.34, 0.0], [0.34, -0.06], [0.28, -0.07], [0.1, -0.02]], 0.03, wood()), 0, 0.01, 0.1);
      core = crystal(0.05, 0.013); coreAt = [0, 0.112, -0.05]; cage(body, 0.112, -0.05, 0.02, 0.06, 3); moving.mag = drum;
      muzzleZ = -0.53; muzzleY = 0.05; rh = [0.0, -0.09, 0.14, -0.15, 0, 0]; lh = [0, -0.03, -0.22, -0.05, 0, 0]; length = 0.56; break;
    }
    case 'condutor': {
      add(body, tube([[0.009, 0], [0.011, 0.7], [0.016, 0.72], [0.016, 0.76], [0.0, 0.76]], iron(), 10), 0, 0.048, -0.8);
      const coil = new THREE.Group(); add(body, coil, 0, 0.048, -0.5); moving.coil = coil;
      for (let i = 0; i < 4; i++) add(coil, M(new THREE.TorusGeometry(0.03, 0.007, 5, 14), toon(0xc87a4a, EL_COLOR.elec, 0.5)), 0, 0, -i * 0.06 - 0.05);
      for (const sx of [-1, 1]) add(body, M(new THREE.BoxGeometry(0.008, 0.008, 0.2), bronze()), sx * 0.028, 0.048, -0.72, 0, sx * 0.06);
      add(body, side([[0.1, 0], [-0.25, 0], [-0.28, 0.02], [-0.28, 0.075], [0.1, 0.085]], 0.044, bronze()), 0, 0.0, 0.12);
      add(body, side([[0, 0.07], [0.32, 0.04], [0.34, -0.1], [0.28, -0.12], [0.02, -0.01]], 0.04, wood(), 0.006), 0, 0.0, 0.14);
      add(body, side([[0, 0], [0.03, -0.11], [-0.01, -0.12], [-0.04, -0.01]], 0.03, wood()), 0, 0.0, 0.1);
      const scope = add(body, M(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 10), iron()), 0, 0.12, -0.05, Math.PI / 2); add(scope, M(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10), bronze()), 0, 0.08, 0); add(scope, M(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 10), toon(0x68c6db, 0x68c6db, 1.2)), 0, -0.1, 0);
      add(body, M(new THREE.BoxGeometry(0.01, 0.04, 0.012), bronze()), 0, 0.1, -0.1); add(body, M(new THREE.BoxGeometry(0.01, 0.04, 0.012), bronze()), 0, 0.1, 0.02);
      core = crystal(0.07, 0.012); coreAt = [0, 0.048, -0.3]; cage(body, 0.048, -0.3, 0.02, 0.08);
      muzzleZ = -1.07; muzzleY = 0.048; rh = [0.0, -0.08, 0.17, -0.2, 0, 0]; lh = [0, -0.03, -0.38, -0.05, 0, 0]; length = 1.2; break;
    }
    case 'solpartido': {
      add(body, tube([[0.045, 0], [0.05, 0.4], [0.065, 0.48], [0.095, 0.54], [0.0, 0.54]], iron(), 14), 0, 0.02, -0.5);
      add(body, tube([[0.1, 0], [0.1, 0.02], [0.096, 0.02], [0.096, 0]], bronze(), 14), 0, 0.02, -0.5);
      for (let i = 0; i < 3; i++) add(body, M(new THREE.TorusGeometry(0.052 + i * 0.003, 0.007, 5, 16), bronze()), 0, 0.02, -0.2 - i * 0.12);
      add(body, side([[0.16, -0.04], [-0.1, -0.05], [-0.1, 0.09], [0.16, 0.1]], 0.1, bronze()), 0, 0.01, 0.1);
      const ring = new THREE.Group(); add(body, ring, 0, 0.15, -0.1); moving.ring = ring;
      for (const s of [0, 1]) add(ring, M(new THREE.TorusGeometry(0.06, 0.009, 5, 16, Math.PI * 0.85), toon(BRONZE, 0xf07837, 0.5)), 0, 0, 0, 0, 0, s ? Math.PI * 1.075 : Math.PI * 0.075);
      core = crystal(0.05, 0.022); coreAt = [0, 0.15, -0.1]; add(body, M(new THREE.BoxGeometry(0.02, 0.03, 0.02), bronze()), 0, 0.09, -0.1);
      add(body, side([[0, 0], [0.04, -0.14], [0.0, -0.15], [-0.03, -0.01]], 0.04, wood()), 0, 0.0, 0.14); add(body, M(new THREE.CylinderGeometry(0.02, 0.022, 0.15, 8), wood()), 0, -0.07, -0.34);
      add(body, side([[0.1, 0.07], [0.34, 0.05], [0.36, -0.08], [0.1, -0.05]], 0.07, wood(), 0.008), 0, 0.0, 0.18);
      muzzleZ = -1.05; muzzleY = 0.02; rh = [0.0, -0.09, 0.2, -0.15, 0, 0]; lh = [0, -0.08, -0.34, -0.05, 0, 0]; length = 1.1; break;
    }
    case 'presa': {
      const fang = new THREE.Shape(); fang.moveTo(0, 0); fang.quadraticCurveTo(-0.2, 0.06, -0.44, 0.0); fang.quadraticCurveTo(-0.22, -0.01, -0.02, -0.04); fang.closePath();
      const fg = new THREE.ExtrudeGeometry(fang, { depth: 0.036, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }); fg.translate(0, 0, -0.018); fg.rotateY(-Math.PI / 2);
      add(body, M(fg, toon(0xd9e4b8, 0x4a6a2a, 0.25)), 0, 0.05, 0.06);
      const bg = new THREE.Shape(); bg.moveTo(0, 0); bg.lineTo(-0.2, 0.01); bg.lineTo(-0.22, 0.05); bg.lineTo(-0.02, 0.08); bg.closePath();
      const bgg = new THREE.ExtrudeGeometry(bg, { depth: 0.05, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1 }); bgg.translate(0, 0, -0.025); bgg.rotateY(-Math.PI / 2); add(body, M(bgg, bronze()), 0, -0.02, 0.1);
      add(body, tube([[0.008, 0], [0.012, 0.12], [0.0, 0.12]], toon(0x2f4a24, 0x87af52, 0.4), 8), 0, 0.068, -0.44);
      add(body, side([[0, 0], [0.05, -0.13], [0.01, -0.14], [-0.03, -0.01]], 0.034, wood()), 0, 0.0, 0.11);
      for (let i = 0; i < 4; i++) { const sp = M(new THREE.ConeGeometry(0.01, 0.04 - i * 0.005, 5), toon(0xd9e4b8)); add(body, sp, 0, 0.12 - i * 0.003, -0.06 - i * 0.07, 0, 0, 0); }
      const vial = M(new THREE.CapsuleGeometry(0.022, 0.05, 3, 8), toon(0x87af52, 0x87af52, 0.4)); vial.material.transparent = true; (vial.material as THREE.MeshToonMaterial).opacity = 0.5; add(body, vial, 0, 0.038, -0.1, Math.PI / 2);
      core = crystal(0.05, 0.015); coreAt = [0, 0.038, -0.1]; cage(body, 0.038, -0.1, 0.03, 0.12, 4);
      muzzleZ = -0.58; muzzleY = 0.07; rh = [0.0, -0.09, 0.11, -0.15, 0, 0]; lh = null; length = 0.6; break;
    }
  }
  const skin=models.Arsenal.scene.getObjectByName(id)!.clone(true);
  body.add(skin);
  if (!core.parent) { body.add(core); core.position.set(...coreAt); } core.name = 'core';
  const shards: THREE.Mesh[] = []; for (let i = 0; i < 6; i++) { const s = M(new THREE.OctahedronGeometry(0.008, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })); s.visible = false; body.add(s); shards.push(s); }
  const light = new THREE.PointLight(0xf07837, 0.2, 2.2, 1.6); light.position.set(...coreAt); body.add(light);
  const halo = glowSprite(0xf07837, 0.2, 0.55); halo.position.set(...coreAt); body.add(halo);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, muzzleY, muzzleZ); body.add(muzzle);
  const ejector = new THREE.Object3D(); ejector.position.set(0.03, 0.07, -0.04); body.add(ejector);
  const flash = new THREE.Group(); flash.position.copy(muzzle.position); flash.visible = false; body.add(flash);
  const fs = glowSprite(0xffd9a0, 0.34, 1); flash.add(fs);
  for (let i = 0; i < 3; i++) { const star = M(new THREE.ConeGeometry(0.03, 0.22, 4), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); star.rotation.set(-Math.PI / 2, 0, i * 1.05); star.position.z = -0.1; flash.add(star); }
  const hr = withHands ? hand(root, rh[0], rh[1], rh[2], rh[3], rh[4], rh[5]) : new THREE.Object3D(); const hl = withHands && lh ? hand(root, lh[0], lh[1], lh[2], lh[3], lh[4], lh[5]) : null;
  if (withHands) { hr.rotation.x = -0.15; if (hl) hl.rotation.x = -0.12; }
  root.traverse(o => { (o as THREE.Mesh).frustumCulled = false; });
  return { id, root, muzzle, ejector, core, shards, light, halo, moving, flash, hands: { r: hr, l: hl }, base: new THREE.Vector3(id==='dalia'||id==='lira'?.214:.24, id==='solpartido'?-.267:-.23, id==='dalia'||id==='lira'?-.56:-.5), ads: new THREE.Vector3(0.0, ({brasa:-.199,solpartido:-.255,estilhaco:-.207,vespa:-.186,lira:-.246,dalia:-.246} as Record<string,number>)[id]??-.184, -0.42 - length * 0.05), length };
}

/** Cristal-núcleo: cor, pulso, escala e estilhaços orbitais refletem os elementos acumulados. */
const cF = new THREE.Color(EL_COLOR.fire), cE = new THREE.Color(EL_COLOR.elec), cP = new THREE.Color(EL_COLOR.poison), tmp = new THREE.Color(), inert = new THREE.Color(0xb7b9a8);
export function updateCore(v: WeaponView, s: CoreState, t: number, reduceFlash: boolean) {
  const bF = s.f + (s.base === 'fire' ? 1.2 : 0), bE = s.e + (s.base === 'elec' ? 1.2 : 0), bP = s.p + (s.base === 'poison' ? 1.2 : 0); const tot = bF + bE + bP;
  const mat = v.core.material as THREE.MeshToonMaterial;
  if (tot <= 0) tmp.copy(inert); else { tmp.setRGB(0, 0, 0); tmp.r = (cF.r * bF + cE.r * bE + cP.r * bP) / tot; tmp.g = (cF.g * bF + cE.g * bE + cP.g * bP) / tot; tmp.b = (cF.b * bF + cE.b * bE + cP.b * bP) / tot; }
  const level = Math.min(1, tot / 6), rar = s.rarity;
  let pulse = 0.75 + Math.sin(t * (2 + level * 4)) * 0.2;
  const fireW = bF / (tot || 1), elecW = bE / (tot || 1), poiW = bP / (tot || 1);
  pulse += fireW * (Math.sin(t * 17) * 0.1 + Math.sin(t * 31) * 0.08); if (elecW > 0.2 && Math.sin(t * 40) > 0.85 - elecW * 0.2) pulse += 0.5 * (reduceFlash ? 0.3 : 1); pulse += poiW * Math.sin(t * 1.6) * 0.2;
  pulse += s.charge * 1.4;
  mat.emissive.copy(tmp); mat.color.copy(tmp).lerp(new THREE.Color(0xffffff), 0.45); mat.emissiveIntensity = (0.45 + level * 0.9 + rar * 0.12) * pulse * 1.2;
  const sc = 1 + level * 0.45 + rar * 0.08 + s.charge * 0.35; v.core.scale.setScalar(sc * (1 + (elecW > 0.4 ? Math.sin(t * 50) * 0.03 : 0))); v.core.rotation.y = t * (0.6 + level * 1.4); v.core.rotation.z = Math.sin(t * 1.3) * 0.05;
  v.light.color.copy(tmp); v.light.intensity = (["brasa","dalia","lira"].includes(v.id)?.055:1) * (0.12 + level * 0.5 + rar * 0.1) * pulse * (1 + s.charge); (v.halo.material as THREE.SpriteMaterial).color.copy(tmp); (v.halo.material as THREE.SpriteMaterial).opacity = Math.min(0.9, 0.25 + level * 0.5 + s.charge * 0.3) * (0.7 + pulse * 0.3); v.halo.scale.setScalar(0.12 + level * 0.12 + s.charge * 0.08);
  const n = Math.min(6, Math.floor(tot / 1.3) + rar); const cols = [bF, bE, bP]; const palette = [cF, cE, cP];
  v.shards.forEach((sh, i) => {
    sh.visible = i < n; if (!sh.visible) return; const a = t * (1.2 + i * 0.25 + level) + i * (Math.PI * 2 / Math.max(1, n)), r = 0.035 + (i % 2) * 0.012 + level * 0.01;
    sh.position.set(v.core.position.x + Math.cos(a) * r, v.core.position.y + Math.sin(a * 0.7 + i) * 0.015, v.core.position.z + Math.sin(a) * r);
    let k = i % 3; if (cols[k] <= 0) k = cols.findIndex(c => c > 0); (sh.material as THREE.MeshBasicMaterial).color.copy(k >= 0 ? palette[k] : inert); sh.rotation.set(a * 2, a, 0);
  });
}
