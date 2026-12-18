// Construtores autorais de objetos de cenário (geometria procedural: lathe, extrude, tubos).
import * as THREE from 'three';
import { toonGradient, glowTex, skyTex, ringTex } from './assets';
import type { Theme } from './data';

export const toon = (color: number, emissive = 0, ei = 1) => { const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient }); if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = ei; } return m; };
export const BRONZE = 0xb58b4f, DARKMET = 0x2a2f31, IVORY = 0xe6d9b8;
function rnd(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const shadowed = <T extends THREE.Object3D>(o: T): T => { o.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
export const glowSprite = (color: number, size: number, opacity = 0.9) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity })); s.scale.setScalar(size); return s; };

export function brazier(color: number): THREE.Group {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.5, 0], [0.62, 0.08], [0.55, 0.3], [0.9, 0.62], [0.95, 0.72], [0.82, 0.72], [0.55, 0.45], [0, 0.45]].map(p => new THREE.Vector2(p[0] * 0.6, p[1]));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), toon(BRONZE)); bowl.position.y = 0.95; g.add(bowl);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 1.1, 5), toon(DARKMET)); leg.position.set(Math.cos(a) * 0.22, 0.5, Math.sin(a) * 0.22); leg.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); g.add(leg); }
  const coal = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.3, 0.1, 10), toon(0x3a1c10, color, 2)); coal.position.y = 1.35; g.add(coal);
  const fl = glowSprite(color, 2.2, 0.7); fl.position.y = 1.7; g.add(fl);
  return shadowed(g);
}
export function crystalCluster(color: number, count = 5, scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group(), R = rnd(seed * 97 + 13);
  const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 * scale, 0), toon(0x4a4a42)); base.scale.y = 0.4; base.position.y = 0.05; g.add(base);
  for (let i = 0; i < count; i++) {
    const h = (1.2 + R() * 1.8) * scale, w = (0.18 + R() * 0.16) * scale;
    const c = new THREE.Mesh(new THREE.ConeGeometry(w, h, 6), toon(color, color, 0.9)); const a = R() * 6.28, d = R() * 0.5 * scale;
    c.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d); c.rotation.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7); g.add(c);
  }
  const gl = glowSprite(color, 3.4 * scale, 0.35); gl.position.y = 0.9 * scale; g.add(gl);
  return shadowed(g);
}
export function anvil(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape(); s.moveTo(-1.5, 0.55); s.lineTo(1.1, 0.55); s.lineTo(2.1, 0.8); s.lineTo(1.1, 0.95); s.lineTo(0.7, 1.05); s.lineTo(-1.2, 1.05); s.lineTo(-1.5, 0.95); s.lineTo(-1.5, 0.55);
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }), toon(0x3b4144)); top.position.z = -0.45; g.add(top);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.62, 0.55, 8), toon(0x32393b)); waist.position.set(-0.2, 0.3, 0); g.add(waist);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.0), toon(BRONZE)); base.position.set(-0.2, 0.06, 0); g.add(base);
  const hot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.5), toon(0xf07837, 0xf07837, 1.5)); hot.position.set(0.1, 1.1, 0); g.add(hot);
  g.scale.setScalar(scale); return shadowed(g);
}
export function pedestal(color: number): THREE.Group {
  const g = new THREE.Group();
  const pts = [[0, 0], [0.9, 0], [0.9, 0.12], [0.7, 0.2], [0.55, 0.3], [0.55, 0.8], [0.7, 0.9], [0.8, 1.0], [0.8, 1.08], [0, 1.08]].map(p => new THREE.Vector2(p[0] * 0.8, p[1]));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 12), toon(0x7a7568)));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 6, 24), toon(BRONZE, color, 0.6)); ring.rotation.x = Math.PI / 2; ring.position.y = 1.09; g.add(ring);
  return shadowed(g);
}
export function altar(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.5, 8), toon(0x6a695c)); base.position.y = 0.25; g.add(base);
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.3, 0.7, 8), toon(0x7a7568)); mid.position.y = 0.85; g.add(mid);
  const bowl = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 6, 20), toon(BRONZE)); bowl.rotation.x = Math.PI / 2; bowl.position.y = 1.25; g.add(bowl);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), toon(0xf07837, 0xf07837, 1.4)); core.position.y = 1.9; core.name = 'core'; g.add(core);
  const gl = glowSprite(0xf07837, 3.2, 0.5); gl.position.y = 1.9; g.add(gl); return shadowed(g);
}
export function teslaPylon(color: number): THREE.Group {
  const g = new THREE.Group();
  const prof = [[0, 0], [1.1, 0], [1.1, 0.4], [0.7, 0.6], [0.55, 1.5], [0.5, 4], [0.65, 4.3], [0.4, 5.2], [0, 5.2]].map(p => new THREE.Vector2(p[0], p[1]));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 10), toon(0x434c52)));
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.62 - i * 0.02, 0.07, 6, 18), toon(BRONZE)); r.rotation.x = Math.PI / 2; r.position.y = 1.7 + i * 0.7; g.add(r); }
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), toon(color, color, 1.5)); orb.position.y = 5.7; orb.name = 'orb'; g.add(orb);
  const gl = glowSprite(color, 5, 0.6); gl.position.y = 5.7; g.add(gl);
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28; const prong = new THREE.Mesh(new THREE.ConeGeometry(0.08, 1.3, 4), toon(BRONZE)); prong.position.set(Math.cos(a) * 0.55, 5.4, Math.sin(a) * 0.55); prong.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(prong); }
  return shadowed(g);
}
export function engine(color: number): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6, 1.4, 12), toon(0x3a4349)); base.position.y = 0.7; g.add(base);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 4, 12), toon(0x2f373c)); body.position.y = 3.4; g.add(body);
  for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(3.4 + (i === 0 ? 0.8 : 0) - i * 0.12, 0.2, 6, 24), toon(BRONZE)); r.rotation.x = Math.PI / 2; r.position.y = 1.8 + i * 0.9; g.add(r); }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), toon(color, color, 1.6)); core.position.y = 7.4; core.name = 'core'; g.add(core);
  const gl = glowSprite(color, 11, 0.55); gl.position.y = 7.4; g.add(gl);
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.78; const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.6, 0.4), toon(BRONZE)); arm.position.set(Math.cos(a) * 2.5, 5.2, Math.sin(a) * 2.5); arm.rotation.set(Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28); g.add(arm); }
  return shadowed(g);
}
export function tree(seed: number, jade = true): THREE.Group {
  const R = rnd(seed * 31 + 7), g = new THREE.Group();
  const h = 7 + R() * 5; const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3((R() - 0.5) * 1.2, h * 0.4, (R() - 0.5) * 1.2), new THREE.Vector3((R() - 0.5) * 2, h, (R() - 0.5) * 2)]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.7, 7), toon(0x4a3a2a)); g.add(trunk);
  const top = curve.getPoint(1);
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6 + R() * 1.6, 0), toon(jade ? [0x4d7a46, 0x5f8f4e, 0x3f6a45][i % 3] : 0x6a5a3a)); c.position.set(top.x + (R() - 0.5) * 4, top.y + R() * 2.2 - 0.6, top.z + (R() - 0.5) * 4); c.scale.y = 0.7; g.add(c); }
  return shadowed(g);
}
export function statue(seed: number): THREE.Group {
  const R = rnd(seed * 17 + 3), g = new THREE.Group();
  const prof = [[0, 0], [1.1, 0], [1.1, 0.5], [0.8, 0.6], [0.8, 1.2], [0.5, 1.5], [0.7, 2.6], [0.55, 3.6], [0.3, 3.9], [0.35, 4.4], [0.18, 4.7], [0, 4.8]].map(p => new THREE.Vector2(p[0], p[1]));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 9), toon(0x7d8a72)));
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.4, 3, 6), toon(0x7d8a72)); arm.position.set(0.8, 2.9, 0); arm.rotation.z = -0.7; g.add(arm);
  for (let i = 0; i < 4; i++) {
    const pts: THREE.Vector3[] = []; let a = R() * 6.28; for (let k = 0; k < 7; k++) { a += 0.5; pts.push(new THREE.Vector3(Math.cos(a) * 0.75, k * 0.65, Math.sin(a) * 0.75)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.07, 5), toon(0x3d6a3a)));
  }
  return shadowed(g);
}
export interface PortalObj {
  group: THREE.Group; update(t:number):void; setActive(v:boolean):void;
  readonly active:boolean; begin():void; dispose():void;
}

// Astrolábio de passagem. A superfície é opaca no centro para esconder a parede de fundo.
export function portal(color:number):PortalObj {
  const group=new THREE.Group(), frame=new THREE.Group(), dial=new THREE.Group();
  group.add(frame,dial); dial.position.set(0,3.05,.28);
  const brass=toon(BRONZE), iron=toon(0x303c40), edge=toon(0xe2b768,0xf58938,.18);
  const gem=toon(0xe6cf97,color,.7);
  function part(parent:THREE.Group,geometry:THREE.BufferGeometry,material:THREE.Material,x:number,y:number,z:number) {
    const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;
  }
  function ring(parent:THREE.Group,r:number,w:number,z:number,mat:THREE.Material) {
    return part(parent,new THREE.TorusGeometry(r,w,8,80),mat,0,parent===frame?3.05:0,z);
  }
  ring(frame,3.07,.36,0,iron); ring(frame,3.36,.09,.21,brass);
  ring(frame,2.78,.09,.27,edge); ring(dial,2.46,.035,.12,gem);
  const shape=new THREE.Shape();
  shape.moveTo(-.55,0);shape.lineTo(-.52,1.1);shape.lineTo(-.29,3.8);shape.lineTo(.06,5.2);
  shape.lineTo(.42,3.65);shape.lineTo(.64,0);shape.closePath();
  for(const side of [-1,1]) {
    const pier=part(frame,new THREE.ExtrudeGeometry(shape,{depth:.9,bevelSize:.06,bevelThickness:.07,bevelSegments:1}),iron,3.35*side,0,-.42);
    pier.scale.x=side;
    for(const y of [.24,.85,3.4]) part(frame,new THREE.CylinderGeometry(y>2?.52:.8,y>2?.6:.9,.24,8),brass,3.35*side,y,0);
    part(frame,new THREE.OctahedronGeometry(.24),gem,3.35*side,2.12,.52).scale.y=3.6;
  }
  // Gravuras instanciadas, com quatro ponteiros cardeais.
  const ticks=new THREE.InstancedMesh(new THREE.BoxGeometry(.036,1,.055),edge,96);
  const mark=new THREE.Object3D();
  for(let i=0;i<96;i++){
    const a=i*Math.PI/48;mark.position.set(-Math.sin(a)*2.97,Math.cos(a)*2.97,3/8);
    mark.rotation.z=a;mark.scale.set(i%4?1:2,i%4?.12:.34,1);mark.updateMatrix();ticks.setMatrixAt(i,mark.matrix);
  }
  dial.add(ticks);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,large=i%3===0;
    const arrow=part(dial,new THREE.OctahedronGeometry(1),large?gem:brass,-Math.sin(a)*2.59,Math.cos(a)*2.59,.28);
    arrow.rotation.z=a;arrow.scale.set(large?.22:.105,large?.49:.23,.13);
  }
  for(const side of [-1,1]){
    const wing=part(frame,new THREE.TorusGeometry(3.62,.08,6,32,1.04),brass,0,3.05,0);
    wing.rotation.z=side===1?.48:Math.PI-.48-1.04;
  }
  part(frame,new THREE.OctahedronGeometry(.45),brass,0,6.37,.32).scale.y=1.8;
  part(frame,new THREE.OctahedronGeometry(.25),gem,0,6.4,.67).scale.y=1.8;
  shadowed(frame);
  const veil=new THREE.ShaderMaterial({
    side:THREE.DoubleSide, uniforms:{clock:{value:0},heat:{value:0},tint:{value:new THREE.Color(color)}},
    vertexShader:`varying vec2 v;void main(){v=position.xy/2.82;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float clock,heat; uniform vec3 tint;
    void main(){
      float r=length(v),a=atan(v.y,v.x),t=clock;
      float wave=sin(5.*a+10.*r-1.6*t)+.6*sin(8.*a-9.*r+t);
      float spiral=.5+.5*cos(28.*r+wave*2.-t*2.);
      vec3 deep=vec3(.006,.024,.035);
      vec3 flow=mix(vec3(.018,.21,.24),tint,.56+.44*sin(3.*a+6.*r-t));
      vec3 open=deep+flow*(.16+.8*pow(spiral,3.))*smoothstep(.04,.97,r)
        +vec3(.98,.73,.33)*pow(r,14.)+vec3(.12,.64,.74)*exp(-8.*r);
      float seal=abs(abs(v.x)+abs(v.y)-.42);
      vec3 closed=deep+vec3(.45,.085,.016)*(1.-smoothstep(.009,.019,min(seal,abs(r-.52))));
      gl_FragColor=vec4(mix(closed,open,min(1.,heat))+max(0.,heat-1.)*tint,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  part(group,new THREE.CircleGeometry(2.82,80),veil,0,3.05,.12);
  const light=new THREE.PointLight(color,0,8,2);light.position.set(0,2,1.4);group.add(light);
  let state:'sealed'|'open'|'crossing'='sealed';
  return {group,get active(){return state==='open'},setActive(v){state=v?'open':'sealed'},
    begin(){if(state==='open'){state='crossing';veil.uniforms.heat.value=1.7;dial.rotation.z+=.16}},
    update(t){
      const on=state!=='sealed';veil.uniforms.clock.value=t;veil.uniforms.heat.value=state==='crossing'?1.7:on?1:0;
      dial.rotation.z=on?t*.13:0;light.intensity=on?5+.6*Math.sin(3*t):.35;
      gem.emissiveIntensity=on?.82+.14*Math.sin(t*3):.06;
    },dispose(){ticks.dispose();veil.dispose()}
  };
}
export function mountains(color: number, radius: number, n: number, hMin: number, hMax: number, seed: number): THREE.Mesh {
  const R = rnd(seed), pos: number[] = [], idx: number[] = []; const seg = n * 4;
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, peak = i % 4 === 2, h = peak ? hMin + R() * (hMax - hMin) : hMin * (0.3 + R() * 0.4);
    pos.push(Math.cos(a) * radius, -10, Math.sin(a) * radius, Math.cos(a) * radius * 0.96, h, Math.sin(a) * radius * 0.96);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true })); return m;
}
export function skyDome(th: Theme): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex(th), side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -10; return m;
}
export function lavaTex(color1: string, color2: string) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = color1; g.fillRect(0, 0, 256, 256);
  const R = rnd(9); g.strokeStyle = color2; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < 14; i++) { g.beginPath(); let x = R() * 256, y = R() * 256; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (R() - 0.5) * 90; y += (R() - 0.5) * 90; g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.ellipse(R() * 256, R() * 256, 20 + R() * 30, 10 + R() * 18, R() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function ringDisc(color: number, r: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTex(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); return m;
}
export function banner(color: number): THREE.Group {
  const g = new THREE.Group(); const s = new THREE.Shape(); s.moveTo(-0.7, 0); s.lineTo(0.7, 0); s.lineTo(0.7, -3); s.lineTo(0, -2.4); s.lineTo(-0.7, -3); s.lineTo(-0.7, 0);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshToonMaterial({ color, side: THREE.DoubleSide, gradientMap: toonGradient })); g.add(m);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 6), toon(BRONZE)); rod.rotation.z = Math.PI / 2; rod.position.y = 0.05; g.add(rod); return g;
}

// Openwork brass sun behind the two oracle relics.
export function reliquary(color:number){
  const group=new THREE.Group(), brass=toon(0xe2a451,0xf48023,.19);
  const jewel=new THREE.MeshBasicMaterial({color});
  for(const r of [.86,.97]){
    const rim=new THREE.Mesh(new THREE.TorusGeometry(r,r>.9?.026:.012,6,64),r>.9?brass:jewel);
    rim.position.set(0,2,-.46);group.add(rim);
  }
  const points:number[]=[];
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,tip=i%5===0?1.42:i%2===0?1.17:1.08;
    for(const [theta,r] of [[a-.066,.98],[a+.066,.98],[a,tip],[a-.05,.98],[a,.89],[a+.05,.98]]){
      points.push(Math.sin(theta)*r,2+Math.cos(theta)*r,-.45);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.computeVertexNormals();
  brass.side=THREE.DoubleSide;group.add(new THREE.Mesh(g,brass));
  const seal=new THREE.Mesh(new THREE.PlaneGeometry(3.4,3.4),new THREE.MeshBasicMaterial({map:ringTex(),color,transparent:true,opacity:.76,depthWrite:false,blending:THREE.AdditiveBlending}));
  seal.rotation.x=-Math.PI/2;seal.position.y=.023;group.add(seal);
  const halo=glowSprite(color,2.75,.38);halo.position.set(0,2,-.39);group.add(halo);
  return group;
}
