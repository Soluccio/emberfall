import {Crowns} from './invocation';
import * as THREE from 'three';
import { glowTex, ringTex } from './assets';

const VERT = `attribute float size; attribute float alpha; attribute vec3 col; varying float vA; varying vec3 vC; uniform float uScale;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, size * uScale / -mv.z); vA = alpha; vC = col; }`;
const FRAG = `varying float vA; varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if(r>0.5) discard; float a = smoothstep(0.5,0.05,r) * vA; gl_FragColor = vec4(vC, a); }`;

export class Particles {
  pts: THREE.Points; n = 0; private i = 0;
  pos: Float32Array; col: Float32Array; size: Float32Array; alpha: Float32Array;
  vel: Float32Array; life: Float32Array; max: Float32Array; s0: Float32Array; s1: Float32Array; grav: Float32Array; drag: Float32Array;
  mat: THREE.ShaderMaterial;
  constructor(public cap: number, additive: boolean) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3); this.size = new Float32Array(cap); this.alpha = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.s0 = new Float32Array(cap); this.s1 = new Float32Array(cap);
    this.grav = new Float32Array(cap); this.drag = new Float32Array(cap);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 800 } } });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, color: number, grav = 0, drag = 0) {
    const i = this.i; this.i = (this.i + 1) % this.cap;
    const c = new THREE.Color(color);
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b; this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt: number) {
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; this.size[i] = 0; continue; }
      this.life[i] -= dt; const t = 1 - Math.max(0, this.life[i]) / this.max[i];
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt; this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t; this.alpha[i] = Math.min(1, (1 - t) * 1.6) * (t < 0.08 ? t / 0.08 : 1);
    }
    const g = this.pts.geometry; for (const k of ['position', 'col', 'size', 'alpha']) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  }
}

interface Timed { mesh: THREE.Object3D; t: number; dur: number; r0: number; r1: number; kind: number; mat: THREE.Material; on: boolean }
export interface Tele { kill(): void; set(p: number): void; group: THREE.Group }

export class FX {
  group = new THREE.Group(); add: Particles; smoke: Particles; amount = 1; reduceFlash = false;
  private timed: Timed[] = []; private bolts: Array<{ line: THREE.Line; t: number; dur: number }> = []; private tracers: Array<{ m: THREE.Mesh; t: number; dur: number }> = [];
  private teles: Array<{ g: THREE.Group; fill: THREE.Mesh; mats: THREE.MeshBasicMaterial[]; t: number; dur: number; rect: boolean; fixed: boolean; dead: boolean; kind: number }> = [];
  private ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private cyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2);
  private circle = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  private arrow = new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([
    -.66,0,.32, 0,0,-.22, 0,0,-.46, -.66,0,.32, 0,0,-.46, -.66,0,.08,
     .66,0,.32, 0,0,-.22, 0,0,-.46,  .66,0,.32, 0,0,-.46,  .66,0,.08
  ],3));
  private rectGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  constructor() {
    this.add = new Particles(2600, true); this.smoke = new Particles(900, false);
    this.group.add(this.smoke.pts, this.add.pts);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(this.ringGeo, mat); m.visible = false; this.group.add(m); this.timed.push({ mesh: m, t: 0, dur: 1, r0: 1, r1: 1, kind: 0, mat, on: false });
    }
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.SpriteMaterial({ map: glowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const s = new THREE.Sprite(mat); s.visible = false; this.group.add(s); this.timed.push({ mesh: s, t: 0, dur: 1, r0: 1, r1: 1, kind: 1, mat, on: false });
    }
    for (let i = 0; i < 18; i++) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); l.visible = false; l.frustumCulled = false; this.group.add(l);
      this.bolts.push({ line: l, t: 0, dur: 0 });
    }
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(this.cyl, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.frustumCulled = false; this.group.add(m); this.tracers.push({ m, t: 0, dur: 0 });
    }
  }
  setScale(h: number, fov: number) { const s = h / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2)); this.add.mat.uniforms.uScale.value = s; this.smoke.mat.uniforms.uScale.value = s; }
  crowns=new Crowns();
  clear() { this.crowns.update(1,false); this.add.life.fill(0); this.smoke.life.fill(0); for (const t of this.teles) { this.group.remove(t.g); t.mats.forEach(m=>m.dispose()); } this.teles = []; for (const t of this.timed) { t.on = false; t.mesh.visible = false; } for (const b of this.bolts) { b.t = 0; b.line.visible = false; } }
  burst(x: number, y: number, z: number, n: number, speed: number, life: number, size: number, color: number, grav = 6, up = 0.5, drag = 1) {
    n = Math.ceil(n * this.amount); for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = (Math.random() - 0.3) * 2, s = speed * (0.3 + Math.random() * 0.7);
      this.add.emit(x, y, z, Math.cos(a) * s * (1 - Math.abs(e) * 0.3), (Math.abs(e) * 0.6 + up) * s, Math.sin(a) * s * (1 - Math.abs(e) * 0.3), life * (0.6 + Math.random() * 0.6), size, size * 0.2, color, grav, drag);
    }
  }
  puff(x: number, y: number, z: number, n: number, size: number, color: number, spread = 1.2, life = 0.9) {
    n = Math.ceil(n * this.amount); for (let i = 0; i < n; i++) this.smoke.emit(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * spread, Math.random() * spread * 0.7, (Math.random() - 0.5) * spread, life * (0.7 + Math.random() * 0.6), size * 0.6, size * 1.6, color, -0.5, 1.2);
  }
  ring(x: number, y: number, z: number, color: number, r0: number, r1: number, dur: number, opacity = 0.9, linear = false) {
    const t = this.timed.find(t => t.kind === 0 && !t.on) || this.timed[0]; t.on = true; t.t = 0; t.dur = dur; t.r0 = r0; t.r1 = r1; t.mesh.position.set(x, y, z); t.mesh.visible = true;
    (t.mat as THREE.MeshBasicMaterial).color.setHex(color); t.mat.opacity = opacity; t.mesh.userData.op = opacity; t.mesh.userData.linear = linear; t.mesh.scale.setScalar(r0);
  }
  flash(x: number, y: number, z: number, color: number, r0: number, r1: number, dur: number, opacity = 1) {
    if (this.reduceFlash) opacity *= 0.35;
    const t = this.timed.find(t => t.kind === 1 && !t.on) || this.timed.find(t => t.kind === 1)!; t.on = true; t.t = 0; t.dur = dur; t.r0 = r0; t.r1 = r1; t.mesh.position.set(x, y, z); t.mesh.visible = true;
    (t.mat as THREE.SpriteMaterial).color.setHex(color); t.mesh.userData.op = opacity; t.mesh.scale.setScalar(r0);
  }
  bolt(a: THREE.Vector3, b: THREE.Vector3, color: number, dur = 0.16, jag = 0.35) {
    const bl = this.bolts.find(x => x.t <= 0) || this.bolts[0]; bl.t = bl.dur = dur;
    const pa = bl.line.geometry.attributes.position as THREE.BufferAttribute; const n = pa.count;
    const d = new THREE.Vector3().subVectors(b, a); const len = d.length();
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), j = i === 0 || i === n - 1 ? 0 : jag * Math.min(1, len / 6);
      pa.setXYZ(i, a.x + d.x * k + (Math.random() - 0.5) * j * 2, a.y + d.y * k + (Math.random() - 0.5) * j * 2, a.z + d.z * k + (Math.random() - 0.5) * j * 2);
    }
    pa.needsUpdate = true; (bl.line.material as THREE.LineBasicMaterial).color.setHex(color); bl.line.visible = true;
  }
  tracer(a: THREE.Vector3, b: THREE.Vector3, color: number, width = 0.018, dur = 0.07) {
    const tr = this.tracers.find(x => x.t <= 0) || this.tracers[0]; tr.t = tr.dur = dur;
    const d = new THREE.Vector3().subVectors(b, a); const len = d.length(); if (len < 0.1) return;
    tr.m.position.copy(a).addScaledVector(d, 0.5); tr.m.scale.set(width, width, len); tr.m.lookAt(b); tr.m.visible = true; (tr.m.material as THREE.MeshBasicMaterial).color.setHex(color);
  }
  /** Telégrafo no chão: contorno fixo + preenchimento que cresce até o momento do golpe. kind 0 = círculo, 1 = faixa. */
  tele(x: number, y: number, z: number, r: number, dur: number, color = 0xff4a2a, opts: { rect?: boolean; yaw?: number; len?: number; fixed?: boolean } = {}): Tele {
    const g = new THREE.Group(); g.position.set(x, y + 0.06, z); const mats: THREE.MeshBasicMaterial[] = [];
    const mk = (geo: THREE.BufferGeometry, o: number, tex?: THREE.Texture) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, map: tex || null, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }); mats.push(m); return new THREE.Mesh(geo, m); };
    let fill: THREE.Mesh;
    if (opts.rect) {
      const len = opts.len || 10; g.rotation.y = opts.yaw || 0;
      const o = mk(this.rectGeo, 0.16); o.scale.set(r * 2, 1, len); g.add(o);
      fill = mk(this.rectGeo, 0.42); fill.scale.set(r * 2, 1, 0.01); g.add(fill);
      const arrows=mk(this.arrow,.76);
      arrows.position.y=.024; arrows.scale.setScalar(r);
      for(let z=1.1;z<len-.5;z+=2.25){
        const mark=arrows.clone();mark.position.z=-z;g.add(mark);
      }
      const e = mk(this.rectGeo, 0.7); e.scale.set(r * 2, 1, 0.12); e.position.z = -len; g.add(e);
    } else {
      const o = mk(this.circle, 0.14); o.scale.setScalar(r); g.add(o);
      const rg = mk(this.ringGeo, 0.9, ringTex()); rg.scale.setScalar(r); g.add(rg);
      fill = mk(this.circle, 0.4); fill.scale.setScalar(0.01); g.add(fill);
    }
    this.group.add(g);
    const rec = { g, fill, mats, t: 0, dur, rect: !!opts.rect, fixed: !!opts.fixed, dead: false, kind: opts.rect ? 1 : 0 };
    (rec as unknown as { r: number; len: number }).r = r; (rec as unknown as { len: number }).len = opts.len || 10;
    this.teles.push(rec);
    return { group: g, kill: () => { rec.dead = true; }, set: (p: number) => { rec.t = p * rec.dur; } };
  }
  update(dt: number, cam: THREE.Camera) {
    this.crowns.update(dt,this.reduceFlash);this.add.update(dt); this.smoke.update(dt);
    for (const t of this.timed) {
      if (!t.on) continue; t.t += dt; const k = t.t / t.dur; if (k >= 1) { t.on = false; t.mesh.visible = false; continue; }
      const e = t.kind===0 && t.mesh.userData.linear ? k : 1 - (1 - k) * (1 - k); const s = t.r0 + (t.r1 - t.r0) * e; t.mesh.scale.setScalar(s);
      t.mat.opacity = (t.mesh.userData.op ?? 1) * (1 - k) * (1 - k * 0.3); if (t.kind === 1) t.mesh.scale.setScalar(s);
    }
    for (const b of this.bolts) { if (b.t > 0) { b.t -= dt; (b.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, b.t / b.dur) * (this.reduceFlash ? 0.6 : 1); if (b.t <= 0) b.line.visible = false; } }
    for (const b of this.tracers) { if (b.t > 0) { b.t -= dt; (b.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.t / b.dur) * 0.9; if (b.t <= 0) b.m.visible = false; } }
    for (let i = this.teles.length - 1; i >= 0; i--) {
      const t = this.teles[i]; t.t += dt; const p = Math.min(1, t.t / t.dur);
      const pulse = 0.75 + Math.sin(t.t * 18) * 0.25 * (this.reduceFlash ? 0.3 : 1);
      if (t.rect) t.fill.scale.z = Math.max(0.01, p * ((t as unknown as { len: number }).len)); else t.fill.scale.setScalar(Math.max(0.01, p * (t as unknown as { r: number }).r));
      (t.fill.material as THREE.MeshBasicMaterial).opacity = (0.3 + p * 0.4) * pulse;
      if (t.dead || (!t.fixed && t.t > t.dur + 0.15)) { this.group.remove(t.g); t.mats.forEach(m => m.dispose()); this.teles.splice(i, 1); }
    }
    void cam;
  }
}

/** Números de dano (DOM, projetados na tela). */
export class DmgNumbers {
  private items: Array<{ el: HTMLDivElement; p: THREE.Vector3; t: number; vy: number; vx: number; on: boolean }> = [];
  enabled = true;
  constructor(layer: HTMLElement) {
    for (let i = 0; i < 28; i++) { const el = document.createElement('div'); el.className = 'dmgnum'; el.style.display = 'none'; layer.appendChild(el); this.items.push({ el, p: new THREE.Vector3(), t: 0, vy: 0, vx: 0, on: false }); }
  }
  spawn(p: THREE.Vector3, text: string, color: string, big = false) {
    if (!this.enabled) return; const it = this.items.find(i => !i.on) || this.items[0];
    it.on = true; it.t = 0; it.p.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)); it.vy = 1.6; it.vx = (Math.random() - 0.5) * 30;
    it.el.textContent = text; it.el.style.color = color; it.el.style.fontSize = big ? '26px' : '17px'; it.el.style.display = 'block'; it.el.dataset.crit = big ? '1' : '0';
  }
  update(dt: number, cam: THREE.Camera, w: number, h: number) {
    const v = new THREE.Vector3();
    for (const it of this.items) {
      if (!it.on) continue; it.t += dt; if (it.t > 0.8) { it.on = false; it.el.style.display = 'none'; continue; }
      it.p.y += it.vy * dt; it.vy *= 0.96; v.copy(it.p).project(cam);
      if (v.z > 1) { it.el.style.display = 'none'; continue; } it.el.style.display = 'block';
      it.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w + it.vx * it.t}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%)`; it.el.style.opacity = String(1 - Math.max(0, it.t - 0.4) / 0.4);
    }
  }
  clear() { for (const it of this.items) { it.on = false; it.el.style.display = 'none'; } }
}
