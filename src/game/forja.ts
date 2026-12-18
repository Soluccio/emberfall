import { SECRET_BOUNDS, SECRET_GUARD, insideSecret } from './secretForge';
import type { SecretVigiaFrame, Point } from './expeditionWire';
// Forja das Comportas — arena de teste da candidata 0.11.1-forja.3.
// Visual autoral da sala (fornalha, comportas de cobertura, portão da saída)
// + Vigia da Comporta (modelo GLB articulado, golpe de faixa/onda legível).
// A planta fixa vive em forjaLayout.ts; a matemática do golpe, em forjaLogic.ts.
import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { FORJA_BOXES, FORJA_GALLERY_Y, FORJA_VIGIA, type ForjaBox } from './forjaLayout';
import { GOLPE, IMPACT_PHASE, direcaoPara, girarPara, ondaAcerta, type Faixa } from './forjaLogic';
import { models, toToon, toonGradient } from './assets';
import { newStatus, tickStatus, type Shape, type Status, type Target } from './combat';
import type { Collision } from './world';
import type { Emitter } from './maps';
import type { Game } from './game';

// ---------- texturas procedurais (pedra escura, bronze gasto, cerâmica) ----------
function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const stoneTex = () => canvasTex(256, (c, s) => {
  c.fillStyle = '#3d3630'; c.fillRect(0, 0, s, s);
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const y = r * s / rows, off = (r % 2) * s / 6;
    for (let i = -1; i < 3; i++) {
      const x = i * s / 3 + off, v = 0.82 + rnd() * 0.36;
      c.fillStyle = `rgb(${74 * v | 0},${64 * v | 0},${54 * v | 0})`;
      c.fillRect(x + 3, y + 3, s / 3 - 6, s / rows - 6);
      c.fillStyle = 'rgba(255,220,180,0.10)'; c.fillRect(x + 3, y + 3, s / 3 - 6, 4);
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + 3, y + s / rows - 7, s / 3 - 6, 4);
    }
  }
  for (let i = 0; i < 900; i++) {
    c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,230,200,0.08)';
    c.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
});
const bronzeTex = () => canvasTex(256, (c, s) => {
  c.fillStyle = '#7d5a30'; c.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) {
    const v = rnd();
    c.fillStyle = v < 0.45 ? 'rgba(46,30,14,0.35)' : v < 0.8 ? 'rgba(214,164,96,0.28)' : 'rgba(94,140,120,0.20)';
    c.beginPath(); c.ellipse(rnd() * s, rnd() * s, 4 + rnd() * 26, 2 + rnd() * 9, rnd() * 3, 0, 7); c.fill();
  }
  c.strokeStyle = 'rgba(30,20,10,0.5)'; c.lineWidth = 2;
  for (let i = 0; i < 26; i++) { c.beginPath(); const x = rnd() * s, y = rnd() * s; c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 20); c.stroke(); }
});
const ceramicTex = () => canvasTex(256, (c, s) => {
  c.fillStyle = '#c9b18c'; c.fillRect(0, 0, s, s);
  for (let i = 0; i < 200; i++) {
    c.fillStyle = rnd() < 0.5 ? 'rgba(120,92,60,0.18)' : 'rgba(255,240,214,0.16)';
    c.beginPath(); c.ellipse(rnd() * s, rnd() * s, 6 + rnd() * 30, 4 + rnd() * 16, rnd() * 3, 0, 7); c.fill();
  }
  c.strokeStyle = 'rgba(52,40,28,0.85)';
  for (let i = 0; i < 7; i++) {
    c.lineWidth = 1.6; let x = rnd() * s, y = rnd() * s * 0.4;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 60; y += 18 + rnd() * 30; c.lineTo(x, y); }
    c.stroke();
  }
});

interface Mats { stone: THREE.Material; stoneDark: THREE.Material; bronze: THREE.Material; bronzeDark: THREE.Material; iron: THREE.Material; ceramic: THREE.Material; glow: THREE.Material; cavity: THREE.Material }
function makeMats(): Mats {
  const st = stoneTex(); st.repeat.set(2, 2);
  const br = bronzeTex();
  const ce = ceramicTex();
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.08, ...o });
  return {
    stone: std({ map: st, color: 0xbfae9c }),
    stoneDark: std({ map: st, color: 0x6e6257 }),
    bronze: std({ map: br, color: 0xd8b083, roughness: 0.46, metalness: 0.78 }),
    bronzeDark: std({ map: br, color: 0x8a6a42, roughness: 0.55, metalness: 0.72 }),
    iron: std({ color: 0x2e3234, roughness: 0.52, metalness: 0.8 }),
    ceramic: std({ map: ce, color: 0xe8dcc4, roughness: 0.6, metalness: 0.04 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xff7a26 }),
    cavity: new THREE.MeshBasicMaterial({ color: 0x180c06 }),
  };
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material,
  x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number,
  x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  mesh(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
const cyl = (p: THREE.Object3D, mat: THREE.Material, r0: number, r1: number, h: number,
  x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 12) =>
  mesh(p, new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z, rx, ry, rz);
function pipe(p: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = b.clone().sub(a), L = d.length();
  const m = mesh(p, new THREE.CylinderGeometry(r, r, L, 10), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
function chain(p: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, sag = 0.4) {
  const n = Math.max(4, Math.round(a.distanceTo(b) / 0.22));
  for (let i = 0; i <= n; i++) {
    const t = i / n, pos = a.clone().lerp(b, t); pos.y -= Math.sin(t * Math.PI) * sag;
    mesh(p, new THREE.TorusGeometry(0.075, 0.022, 5, 8), mat, pos.x, pos.y, pos.z, 0.4, (i % 2) * Math.PI / 2, 0);
  }
}
// Two masonry furnaces on the original footprint. Keep cover and routes unchanged.
function buildFurnace(g: THREE.Group, M: Mats, anim: Array<(t: number, dt: number) => void>, emitters: Emitter[]) {
  const f = new THREE.Group(); f.position.z = -1; g.add(f);
  box(f, M.stoneDark, 13, 0.53, 9, 0, 0.265, 0);
  box(f, M.bronzeDark, 13, 0.14, 9, 0, 0.53, 0);
  const source = models.LargeFurnace.scene;
  for (const [x, h] of [[-3.23, 3.45], [3.23, 3.05]]) {
    const furnace = source.clone(true);
    furnace.position.set(x, 0.58, 0);
    furnace.scale.set(3.76, h, 6.17);
    furnace.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true; o.receiveShadow = true;
      const src = o.material as THREE.MeshStandardMaterial;
      const mat = toToon(src);
      if (src.name === 'stone') mat.color.setHex(0x987e68);
      if (src.name === 'rust') mat.color.setHex(0xa86a36);
      if (src.name === 'metal') mat.color.setHex(0x596470);
      if (src.name === 'ember') {
        mat.color.setHex(0xffbb65); mat.emissive.setHex(0xff6915);
        o.castShadow = false; o.receiveShadow = false;
        anim.push(t => { mat.emissiveIntensity = 1.18 + 0.22 * Math.sin(t * 6.1 + x); });
      }
      o.material = mat;
    });
    f.add(furnace);
    emitters.push({ x, y: 0.68 + 2.79 * h, z: -1, kind: 'ember', color: 0xff9c47, rate: 8, r: 0.7 });
    emitters.push({ x, y: 0.72 + 2.79 * h, z: -1, kind: 'mist', color: 0x93806a, rate: 2, r: 0.75 });
  }
  // Floor runoff reuses the existing spot, outside both playable routes.
  const lava = mesh(g, new THREE.PlaneGeometry(4.6, 1.1).rotateX(-Math.PI / 2), M.glow, 8.6, 0.04, 5.6);
  lava.castShadow = false;
  for (let i = 0; i < 7; i++) box(g, M.iron, 0.12, 0.07, 1.3, 6.6 + i * 0.68, 0.07, 5.6);
  emitters.push({ x: 8.6, y: 0.25, z: 5.6, kind: 'ember', color: 0xff7a30, rate: 8, r: 1.8 });
}

// ---------- comporta de cobertura / pilar / mureta ----------
function buildComporta(g: THREE.Group, M: Mats, bx: ForjaBox) {
  const grp = new THREE.Group(); grp.position.set(bx.x, 0, bx.z);
  const along = bx.w >= bx.d, len = along ? bx.w : bx.d, h = bx.y1;
  grp.rotation.y = along ? 0 : Math.PI / 2; g.add(grp);
  box(grp, M.iron, len, h, 0.34, 0, h / 2, 0);
  const tiles = Math.max(2, Math.round(len / 1.5));
  for (let i = 0; i < tiles; i++) {
    const x = -len / 2 + (i + 0.5) * len / tiles;
    for (const sz of [-1, 1]) {
      box(grp, M.ceramic, len / tiles - 0.14, h - 0.5, 0.1, x, h / 2, sz * 0.22, 0, 0, (i % 2 ? 0.012 : -0.012));
    }
  }
  for (const sz of [-1, 1]) {
    box(grp, M.bronzeDark, len + 0.15, 0.2, 0.12, 0, h - 0.12, sz * 0.24);
    box(grp, M.bronzeDark, len + 0.15, 0.2, 0.12, 0, 0.28, sz * 0.24);
  }
  for (const sx of [-1, 1]) {
    box(grp, M.stoneDark, 0.55, h + 0.55, 0.8, sx * (len / 2 + 0.1), (h + 0.55) / 2, 0);
    box(grp, M.bronze, 0.7, 0.22, 0.95, sx * (len / 2 + 0.1), h + 0.62, 0);
    chain(grp, M.iron, new THREE.Vector3(sx * (len / 2 + 0.1), h + 0.45, 0), new THREE.Vector3(sx * len / 4, h - 0.1, 0.3), 0.3);
  }
  const wheel = mesh(grp, new THREE.TorusGeometry(0.4, 0.06, 6, 18), M.bronze, 0, h * 0.55, 0.42);
  box(grp, M.bronzeDark, 0.76, 0.07, 0.07, 0, h * 0.55, 0.42);
  box(grp, M.bronzeDark, 0.07, 0.76, 0.07, 0, h * 0.55, 0.42);
  void wheel;
}
function buildPillar(g: THREE.Group, M: Mats, bx: ForjaBox) {
  const grp = new THREE.Group(); grp.position.set(bx.x, 0, bx.z); g.add(grp);
  box(grp, M.stoneDark, 2.0, 0.55, 2.0, 0, 0.27, 0);
  cyl(grp, M.stone, 0.72, 0.88, bx.y1 - 0.9, 0, (bx.y1 - 0.9) / 2 + 0.5, 0, 0, 0, 0, 10);
  cyl(grp, M.bronzeDark, 0.92, 0.92, 0.22, 0, 1.15, 0, 0, 0, 0, 10);
  cyl(grp, M.bronzeDark, 0.8, 0.8, 0.22, 0, bx.y1 - 0.75, 0, 0, 0, 0, 10);
  box(grp, M.stoneDark, 1.9, 0.45, 1.9, 0, bx.y1 - 0.22, 0);
  const slit = box(grp, M.glow, 0.12, 1.5, 0.06, 0, 2.3, 0.82); slit.castShadow = false;
}

// ---------- portão da saída + decoração das passarelas ----------
export interface ForjaArena { openGate(): void; readonly gateOpen: boolean }
export function buildForja(group: THREE.Group, col: Collision,
  anim: Array<(t: number, dt: number) => void>, emitters: Emitter[]): ForjaArena {
  const M = makeMats();
  buildFurnace(group, M, anim, emitters);

  let gateBox: { x: number; z: number; w: number; d: number; y0: number; y1: number } | null = null;
  const gatePanels: THREE.Group[] = [];
  let gateT = -1, gateOpen = false;

  for (const bx of FORJA_BOXES) {
    if (bx.kind === 'fornalha') { col.add({ x: bx.x, z: bx.z, w: bx.w, d: bx.d, y0: 0, y1: bx.y1 }); continue; }
    if (bx.kind === 'comporta') { col.add({ x: bx.x, z: bx.z, w: bx.w, d: bx.d, y0: 0, y1: bx.y1 }); buildComporta(group, M, bx); continue; }
    if (bx.kind === 'pilar') { col.add({ x: bx.x, z: bx.z, w: bx.w, d: bx.d, y0: 0, y1: bx.y1 }); buildPillar(group, M, bx); continue; }
    if (bx.kind === 'cobertura') {
      col.add({ x: bx.x, z: bx.z, w: bx.w, d: bx.d, y0: 0, y1: bx.y1 });
      box(group, M.stone, bx.w, bx.y1, bx.d, bx.x, bx.y1 / 2, bx.z);
      box(group, M.bronzeDark, bx.w + 0.2, 0.18, bx.d + 0.2, bx.x, bx.y1 + 0.06, bx.z);
      continue;
    }
    if (bx.kind === 'portao') {
      gateBox = { x: bx.x, z: bx.z, w: bx.w, d: bx.d, y0: 0, y1: bx.y1 };
      col.add(gateBox);
      // moldura de pedra/bronze + duas folhas de comporta que deslizam
      for (const sx of [-1, 1]) {
        box(group, M.stoneDark, 1.1, 5.6, 1.5, sx * 4.35, 2.8, bx.z);
        box(group, M.bronze, 1.3, 0.35, 1.7, sx * 4.35, 5.75, bx.z);
        const slit = box(group, M.glow, 0.14, 2.6, 0.08, sx * 4.35, 3.0, bx.z + 0.78); slit.castShadow = false;
      }
      box(group, M.stoneDark, 9.8, 1.0, 1.5, 0, 5.15, bx.z);
      box(group, M.bronzeDark, 9.9, 0.22, 1.6, 0, 4.6, bx.z);
      for (const sx of [-1, 1]) {
        const leaf = new THREE.Group(); leaf.position.set(sx * 2, 0, bx.z); group.add(leaf);
        box(leaf, M.iron, 4, 4.6, 0.4, 0, 2.3, 0);
        for (let i = 0; i < 3; i++) for (const sz of [-1, 1])
          box(leaf, M.ceramic, 1.16, 3.9, 0.1, -1.32 + i * 1.32, 2.3, sz * 0.26, 0, 0, i % 2 ? 0.01 : -0.01);
        for (const y of [0.45, 2.3, 4.15]) box(leaf, M.bronzeDark, 4.1, 0.26, 0.14, 0, y, 0.28);
        for (let i = 0; i < 8; i++) box(leaf, M.iron, 0.3, 0.5, 0.3, -1.75 + i * 0.5, 0.12, 0.1);
        const wheel = mesh(leaf, new THREE.TorusGeometry(0.55, 0.07, 6, 20), M.bronze, -sx * 1.2, 2.3, 0.5);
        box(leaf, M.bronzeDark, 1.04, 0.08, 0.08, -sx * 1.2, 2.3, 0.5);
        box(leaf, M.bronzeDark, 0.08, 1.04, 0.08, -sx * 1.2, 2.3, 0.5);
        void wheel;
        chain(group, M.iron, new THREE.Vector3(sx * 4.35, 5.5, bx.z + 0.6), new THREE.Vector3(sx * 2.4, 4.5, bx.z + 0.45), 0.35);
        gatePanels.push(leaf);
      }
      continue;
    }
    // plataforma / parede / caixa: colisão e visual vêm dos blocos do MapDef
  }

  // acabamento das passarelas: filete de bronze, nichos em arco, tubos
  const gy = FORJA_GALLERY_Y;
  box(group, M.bronzeDark, 0.22, 0.16, 26, -11.95, gy + 0.02, -4);
  box(group, M.bronzeDark, 30, 0.16, 0.22, -2, gy + 0.02, -14.95);
  box(group, M.bronzeDark, 0.22, 0.16, 3.5, 12.95, gy + 0.02, -16.75);
  for (let z = -14; z <= 6; z += 5) {           // nichos na face leste do terraço oeste
    box(group, M.cavity, 0.14, 2.2, 2.0, -11.94, 1.35, z);
    mesh(group, new THREE.TorusGeometry(1.0, 0.11, 6, 16, Math.PI), M.bronzeDark, -11.9, 2.45, z, 0, Math.PI / 2, 0);
    const s = box(group, M.glow, 0.08, 0.5, 0.5, -11.9, 1.5, z); s.castShadow = false;
  }
  for (let x = -14; x <= 12; x += 6.5) {        // brasões incandescentes na viga da ponte
    const s = box(group, M.glow, 0.5, 0.34, 0.08, x, gy - 0.28, -14.94); s.castShadow = false;
  }
  pipe(group, M.bronze, new THREE.Vector3(-11.8, gy - 0.5, 8), new THREE.Vector3(-11.8, gy - 0.5, -14), 0.16);
  pipe(group, M.bronze, new THREE.Vector3(-14, gy - 0.5, -14.8), new THREE.Vector3(12, gy - 0.5, -14.8), 0.16);
  for (let x = -14; x <= 12; x += 6.5) cyl(group, M.bronzeDark, 0.24, 0.24, 0.4, x, gy - 0.5, -14.8, 0, 0, Math.PI / 2, 10);
  // placas de rota: seta alta (oeste) e baixa (leste) em bronze no chão da praça
  const arrow = (x: number, z: number, ry: number) => {
    const grp = new THREE.Group(); grp.position.set(x, 0.05, z); grp.rotation.y = ry; group.add(grp);
    box(grp, M.bronze, 0.5, 0.06, 2.2, 0, 0, 0);
    mesh(grp, new THREE.ConeGeometry(0.62, 1.1, 4).rotateX(-Math.PI / 2), M.bronze, 0, 0, -1.6).scale.y = 0.12;
  };
  arrow(-7.5, 17.5, 0.5); arrow(7.5, 17.5, -0.5);

  anim.push((_t, dt) => {
    if (gateT < 0 || gateT >= 1) return;
    gateT = Math.min(1, gateT + dt / 1.7);
    const e = gateT * gateT * (3 - 2 * gateT);
    gatePanels[0].position.x = -2 - e * 3.9;
    gatePanels[1].position.x = 2 + e * 3.9;
    if (gateT > 0.45 && gateBox) {
      const i = col.boxes.indexOf(gateBox);
      if (i >= 0) col.boxes.splice(i, 1);
      gateBox = null;
    }
  });

  return {
    openGate() { if (gateT < 0) { gateT = 0; gateOpen = true; } },
    get gateOpen() { return gateOpen; },
  };
}

// ---------- Vigia da Comporta ----------
type VigiaState = 'idle' | 'chase' | 'windup' | 'impact' | 'recovery' | 'dead';
let vigiaSeq = 9000;

// Retime the original Stan action as one pose sequence, never blending neutral
// back in between anticipation, contact, recoil and recovery. Source frames
// are the zero-based baked action (24 fps); frame 18 is the ground-contact pose.
export function retimeStanSlam(quake: THREE.AnimationClip) {
  const cue: Array<[number, number]> = [
    [0, 0], [4, .32], [10, .66], [12, .82],
    [13, GOLPE.windup], [18, GOLPE.windup + GOLPE.impact],
    [20, GOLPE.windup + .25], [22, GOLPE.windup + IMPACT_PHASE],
    [25, GOLPE.windup + IMPACT_PHASE + .69],
    [quake.duration * 24, GOLPE.windup + IMPACT_PHASE + GOLPE.recovery],
  ];
  const clip = quake.clone();
  clip.name = 'PancadaDaComporta';
  for (const track of clip.tracks) for (let i = 0; i < track.times.length; i++) {
    const frame = track.times[i] * 24;
    let j = 1;
    while (j < cue.length - 1 && frame > cue[j][0]) j++;
    const [a, t0] = cue[j - 1], [b, t1] = cue[j];
    track.times[i] = THREE.MathUtils.lerp(t0, t1, THREE.MathUtils.clamp((frame - a) / (b - a), 0, 1));
  }
  return clip.resetDuration();
}


export class VigiaComporta implements Target {
  id = vigiaSeq++;
  isBoss = false;
  pos = new THREE.Vector3(FORJA_VIGIA.x, 0, FORJA_VIGIA.z);
  hp = 560; maxHp = 560; dead = false;
  st: Status = newStatus();
  radius = 1.0; height = 3.30; invuln = false; cc = 1;
  rewardless = true;
  name = 'Vigia da Comporta';
  root = new THREE.Group();
  yaw = FORJA_VIGIA.yaw;
  state: VigiaState = 'idle';
  exposed = false;               // núcleo exposto (recuperação)
  private g: Game;
  private onDeath: () => void;
  private mixer: THREE.AnimationMixer;
  private acts = new Map<string, THREE.AnimationAction>();
  private current = '';
  private mats: THREE.MeshToonMaterial[] = [];
  private coreAnchor: THREE.Object3D | undefined;
  private headAnchor: THREE.Object3D | undefined;
  private handAnchors: THREE.Object3D[] = [];
  private coreShutters: THREE.Group[] = [];
  private shutterOpen = 0;
  private strikingHand: THREE.Object3D | undefined;
  private walkBlend = 0;
  private coreMat: THREE.MeshToonMaterial | null = null;
  private flashT = 0;
  private t = 0;                 // tempo no estado atual
  private cd = 1.6;              // recarga entre golpes
  private aggro = false;
  private strafeT = 0; private strafeDir = 1;
  private pushVel = new THREE.Vector3();
  private removeT = 0;
  // faixa + onda
  private faixa: Faixa | null = null;
  private locked = false;
  private frente = 0; private waveOn = false; private hitDone = false; private guestHitDone = false;
  private readonly secret: boolean;
  private faixaGroup = new THREE.Group();
  private faixaSegs: THREE.Mesh[] = [];
  private faixaMat = new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  private waveGroup = new THREE.Group();
  private waveMats: THREE.MeshBasicMaterial[] = [];
  private waveFxT = 0;

  constructor(g: Game, onDeath: () => void, secret = false) {
    this.g = g; this.onDeath = onDeath; this.secret = secret;
    if(secret){ this.id = 910001; this.pos.set(SECRET_GUARD.x,0,SECRET_GUARD.z); this.yaw=SECRET_GUARD.yaw; }
    const gltf = models['VigiaComporta'];
    const model = cloneRig(gltf.scene);
    const stan = !!model.getObjectByName('Body') && !!model.getObjectByName('Hand_R');
    const bySource = new Map<THREE.Material, THREE.MeshToonMaterial>();
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true; node.receiveShadow = true;
      node.frustumCulled = false;
      const src = node.material as THREE.MeshStandardMaterial;
      let mat = bySource.get(src);
      if (!mat) {
        mat = toToon(src);
        mat.vertexColors = !!node.geometry.attributes.color;
        bySource.set(src, mat); this.mats.push(mat);
      }
      node.material = mat;
    });
    if (stan) {
      model.rotation.y = -Math.PI / 2;   // Stan faces +X; Emberfall expects +Z.
      model.scale.setScalar(0.30);
      model.position.y = 0.008;
      this.headAnchor = model.getObjectByName('Head');
      this.strikingHand = model.getObjectByName('Hand_R');
      this.handAnchors = ['Hand_L', 'Hand_R'].flatMap(name => {
        const bone = model.getObjectByName(name); return bone ? [bone] : [];
      });
    }
    this.root.add(model);
    if (stan) {
      const core = new THREE.Group(); core.position.set(0, 2.36, 0.355);
      this.root.add(core);
      const socket = new THREE.MeshToonMaterial({ color: 0x4b3425, gradientMap: toonGradient });
      const rim = new THREE.MeshToonMaterial({ color: 0xc18846, gradientMap: toonGradient });
      this.coreMat = new THREE.MeshToonMaterial({ color: 0xffcb80, emissive: 0xff6b16, emissiveIntensity: 1.5, gradientMap: toonGradient });
      cyl(core, socket, 0.35, 0.40, 0.17, 0, 0, 0, Math.PI / 2, 0, 0, 8);
      mesh(core, new THREE.TorusGeometry(0.26, 0.055, 5, 8), rim, 0, 0, 0.086).castShadow = false;
      mesh(core, new THREE.IcosahedronGeometry(0.244, 0), this.coreMat, 0, 0, 0.083).castShadow = false;
      for (const sign of [-1, 1]) {
        const shutter = new THREE.Group();
        shutter.position.set(sign * .226, 0, .255);
        core.add(shutter);
        box(shutter, socket, .171, .34, .046, -sign * .085, 0, 0);
        box(shutter, rim, .021, .33, .012, -sign * .166, 0, .027);
        this.coreShutters.push(shutter);
      }
      const aim = new THREE.Object3D(); aim.position.z = 0.105; core.add(aim);
      model.getObjectByName('Body')!.attach(core);
      this.coreAnchor = aim;
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    g.scene.add(this.root);
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) this.acts.set(clip.name, this.mixer.clipAction(clip));
    const quake = gltf.animations.find(c => c.name === 'Earthquake');
    if (quake) {
      this.acts.set('PancadaDaComporta', this.mixer.clipAction(retimeStanSlam(quake)));
      for (const [name, native] of [['Repouso', 'Idle'], ['Andar', 'Walk'], ['Morte', 'Death']]) {
        const action = this.acts.get(native);
        if (action) this.acts.set(name, action);
      }
    }
    this.play('Repouso', true);

    // faixa segmentada (dobra sobre o terreno; trecho atrás de cobertura apaga)
    const segLen = GOLPE.faixaLen / 24;
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(GOLPE.faixaHalf * 2, segLen * 0.94).rotateX(-Math.PI / 2), this.faixaMat.clone());
      m.renderOrder = 5; m.visible = false;
      this.faixaGroup.add(m); this.faixaSegs.push(m);
    }
    g.scene.add(this.faixaGroup);
    // frente da onda rasteira
    for (const [w, h, op, col] of [[2.7, 1.15, 0.4, 0xff7a26], [2.2, 0.8, 0.55, 0xffb03a], [1.5, 0.45, 0.8, 0xffe0a0]] as const) {
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.y = h / 2; m.renderOrder = 6;
      this.waveGroup.add(m); this.waveMats.push(mat);
      void op;
    }
    this.waveGroup.visible = false;
    g.scene.add(this.waveGroup);
  }

  private play(name: string, loop = false, fade = 0.18) {
    if (this.current === name && loop) return;
    const next = this.acts.get(name); if (!next) return;
    const prev = this.acts.get(this.current);
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.fadeIn(fade); next.play();
    if (prev && prev !== next) prev.fadeOut(fade);
    this.current = name;
  }

  center() { return this.pos.clone().add(new THREE.Vector3(0, 1.25, 0)); }
  private dir() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  shapes(): Shape[] {
    const d = this.dir();
    const coreC = this.pos.clone().addScaledVector(d, 0.66); coreC.y = this.pos.y + 1.38;
    const headC = this.pos.clone().addScaledVector(d, 0.06); headC.y = this.pos.y + 2.02;
    this.root.updateMatrixWorld(true);
    if (this.coreAnchor) this.coreAnchor.getWorldPosition(coreC);
    if (this.headAnchor) {
      this.headAnchor.getWorldPosition(headC);
      headC.addScaledVector(d, 0.24); headC.y += 0.25;
    }
    const armHits: Shape[] = this.handAnchors.map(hand => ({
      t: 'sphere', c: hand.getWorldPosition(new THREE.Vector3()), r: 0.41, mult: 0.35, crit: false,
    }));
    return [
      this.exposed
        ? { t: 'sphere', c: coreC, r: 0.48, mult: 2.0, crit: true }
        : { t: 'sphere', c: coreC, r: 0.3, mult: 0.5, crit: false },
      { t: 'sphere', c: headC, r: 0.37, mult: 0.65, crit: false },
      ...armHits,
      { t: 'cyl', x: this.pos.x, z: this.pos.z, y0: this.pos.y, y1: this.pos.y + (this.coreAnchor ? 2.60 : 1.65), r: this.coreAnchor ? 0.64 : 0.92, mult: 0.5, crit: false },
    ];
  }

  incomingDamageScale(from: THREE.Vector3): number {
    const to = from.clone().sub(this.pos).setY(0);
    if (to.lengthSq() < 0.01) return 1;
    const dot = this.dir().dot(to.normalize());
    return dot > 0.3 ? 0.85 : dot < -0.3 ? 1.3 : 1;   // flanquear compensa
  }

  hurt(dmg: number, crit: boolean, _from: THREE.Vector3) {
    if (this.dead) return;
    this.flashT = 0.12;
    this.aggro = true;
    if (crit && this.exposed) {
      this.g.sfx('crit', this.pos, 0.9);
      const c = this.coreAnchor?.getWorldPosition(new THREE.Vector3()) ?? this.center();
      this.g.fx.burst(c.x, c.y, c.z, 16, 6, 0.5, 0.3, 0xffc060, 3, 0.8);
    } else {
      this.g.sfx('hit_armor', this.pos, 0.5);
    }
    void dmg;
  }

  push(dx: number, dz: number) { this.pushVel.x += dx * 0.06; this.pushVel.z += dz * 0.06; }
  interrupt() { /* autômato pesado: não interrompe o golpe */ }

  kill() {
    if (this.dead) return;
    this.dead = true; this.state = 'dead'; this.exposed = false;
    this.hideFaixa(); this.waveOn = false; this.waveGroup.visible = false;
    this.play('Morte', false, 0.1);
    const c = this.center();
    this.g.fx.burst(c.x, c.y, c.z, 60, 10, 1.1, 0.42, 0xff8a3a, 5, 1);
    this.g.fx.burst(c.x, c.y, c.z, 30, 6, 1.4, 0.5, 0x9a8a76, 3, 0.6);
    this.g.fx.ring(this.pos.x, this.pos.y + 0.15, this.pos.z, 0xffb03a, 0.6, 5, 0.6);
    this.g.fx.flash(c.x, c.y, c.z, 0xffc060, 1, 6, 0.4, 1);
    this.g.sfx('explosion', this.pos, 1);
    this.g.shake(0.35);
    this.removeT = 5;
    this.onDeath();
  }

  dispose() {
    this.g.scene.remove(this.root, this.faixaGroup, this.waveGroup);
    this.mixer.stopAllAction();
  }

  private hideFaixa() { for (const s of this.faixaSegs) s.visible = false; }

  private updateFaixaVisual() {
    const f = this.faixa; if (!f) return;
    const segLen = f.len / this.faixaSegs.length;
    const yaw = Math.atan2(f.dx, f.dz);
    const origem = new THREE.Vector3(f.ox, f.y + 0.7, f.oz);
    this.faixaSegs.forEach((seg, i) => {
      const along = (i + 0.5) * segLen;
      const x = f.ox + f.dx * along, z = f.oz + f.dz * along;
      const gy = this.g.col.groundAt(x, z, 0.3, f.y + 0.4, 0.8);
      seg.position.set(x, Math.max(gy, f.y - 0.02) + 0.06, z);
      seg.rotation.y = yaw;
      seg.visible = true;
      const mat = seg.material as THREE.MeshBasicMaterial;
      const behind = this.waveOn && along < this.frente;
      const covered = !this.g.col.los(origem, new THREE.Vector3(x, seg.position.y + 0.25, z));
      mat.color.setHex(behind ? 0xff6a1a : this.locked ? 0xff3b26 : 0xffb03a);
      mat.opacity = covered ? 0.05 : behind ? 0.5 : this.locked ? 0.5 : 0.34;
    });
  }

  private startGolpe() {
    const p = this.g.player.pos;
    const d = direcaoPara(this.pos.x, this.pos.z, p.x, p.z);
    this.yaw = d.yaw;
    this.faixa = { ox: this.pos.x, oz: this.pos.z, dx: d.dx, dz: d.dz, y: p.y, len: GOLPE.faixaLen, half: GOLPE.faixaHalf };
    this.locked = false; this.hitDone = false; this.guestHitDone = false; this.waveOn = false; this.frente = 0;
    this.state = 'windup'; this.t = 0;
    this.play(this.acts.has('PancadaDaComporta') ? 'PancadaDaComporta' : 'Preparacao', false, 0.09);
    this.g.sfx('warn_comporta', this.pos, 1);
    this.updateFaixaVisual();
  }

  private slam() {
    this.waveOn = true; this.frente = 0;
    this.g.sfx('slam', this.pos, 1);
    const d = this.pos.distanceTo(this.g.player.pos);
    this.g.shake(Math.max(0.06, 0.4 - d * 0.016));
    const f = this.faixa!;
    const ix = f.ox + f.dx * 1.6, iz = f.oz + f.dz * 1.6;
    this.g.fx.burst(ix, f.y + 0.3, iz, 34, 8, 0.8, 0.42, 0xff8a3a, 5, 0.9);
    this.g.fx.puff(ix, f.y + 0.4, iz, 16, 1.1, 0x8a7a68, 2.2, 1.1);
    this.g.fx.ring(ix, f.y + 0.1, iz, 0xffb03a, 0.4, 3.2, 0.45);
    // The floor contact follows the animated fist; the damaging wave keeps
    // its original origin, width, elevation, and timing.
    if (this.strikingHand) {
      const h = this.strikingHand.getWorldPosition(new THREE.Vector3());
      const y = this.g.col.groundAt(h.x, h.z, .15, this.pos.y + .3, .65) + .06;
      this.g.fx.puff(h.x, y, h.z, 18, .9, 0x806b59, 2.7, 1.0);
      this.g.fx.burst(h.x, y + .22, h.z, 24, 7, .7, .34, 0xffa642, 4, .7);
    }
  }

  secretFrame(): SecretVigiaFrame {
    const f=this.faixa, fmt=(n:number)=>+n.toFixed(3);
    return [this.id,this.pos.toArray().map(fmt) as Point,fmt(this.yaw),this.hp,this.maxHp,this.state,fmt(this.t),
      f?[f.ox,f.oz,f.dx,f.dz,f.y].map(fmt) as [number,number,number,number,number]:null,this.locked,this.waveOn,fmt(this.frente)];
  }
  applySecretFrame(frame: SecretVigiaFrame) {
    const [id,pos,yaw,hp,maxHp,state,t,faixa,locked,wave,frente]=frame;
    this.id=id; this.pos.fromArray(pos); this.yaw=yaw; this.hp=hp; this.maxHp=maxHp;
    const changed=this.state!==state;
    this.state=state; this.exposed=state==='recovery'; this.dead=state==='dead'; this.t=t;
    this.root.position.copy(this.pos); this.root.rotation.y=yaw;
    const moving=state==='chase', attack=state==='windup'||state==='impact'||state==='recovery';
    if (changed || this.current==='') {
      if(this.dead)this.play('Morte',false,.12);
      else if(attack){
        if(this.current!=='PancadaDaComporta')this.play('PancadaDaComporta',false,.07);
        if(state==='windup')this.g.sfx('warn_comporta',this.pos,.8);
        if(state==='recovery')this.g.sfx('core_open',this.pos,.7);
      } else this.play(moving && this.acts.has('Andar')?'Andar':'Repouso',true,.12);
    }
    if(attack){
      const act=this.acts.get('PancadaDaComporta');
      const seek=t+(state==='windup'?0:GOLPE.windup+(state==='recovery'?IMPACT_PHASE:0));
      if(act && Math.abs(seek-act.time)>.14)act.time=seek;
    }
    if(locked&&!this.locked&&state==='windup')this.g.sfx('warn_lock',this.pos,.7);
    if(wave&&!this.waveOn){this.g.sfx('slam',this.pos,.9);this.g.shake(.17);}
    this.locked=locked; this.waveOn=wave; this.frente=frente;
    this.faixa=faixa?{ox:faixa[0],oz:faixa[1],dx:faixa[2],dz:faixa[3],y:faixa[4],len:GOLPE.faixaLen,half:GOLPE.faixaHalf}:null;
    if(this.faixa && (wave||state==='windup'||state==='impact'))this.updateFaixaVisual();else this.hideFaixa();
    if(wave&&this.faixa){
      const f=this.faixa;
      const x=f.ox+f.dx*frente,z=f.oz+f.dz*frente;
      const y=this.g.col.groundAt(x,z,.3,f.y+.4,.8);
      this.waveGroup.position.set(x,Math.max(y,f.y-.02),z);
      this.waveGroup.rotation.y=Math.atan2(f.dx,f.dz); this.waveGroup.visible=true;
      this.waveMats.forEach((m,i)=>{m.opacity=(.4+i*.15)*THREE.MathUtils.clamp((f.len-frente)/3,0,1);});
    }else this.waveGroup.visible=false;
  }
  replicaVisual(dt:number) {
    this.mixer.update(dt);
    this.shutterOpen=THREE.MathUtils.damp(this.shutterOpen,this.exposed?1:0,21,dt);
    this.coreShutters.forEach((shutter,i)=>{shutter.rotation.y=(i===0?1:-1)*this.shutterOpen*1.78;});
    if(this.coreMat)this.coreMat.emissiveIntensity=this.exposed?2.7:this.state==='windup'?1.6:.60;
  }

  /** Retorna true quando pode ser removido da cena. */
  update(dt: number): boolean {
    const g = this.g, p = g.player.pos;
    this.mixer.update(dt);
    this.shutterOpen = THREE.MathUtils.damp(this.shutterOpen, this.exposed && !this.dead ? 1 : 0, this.exposed ? 22 : 15, dt);
    this.coreShutters.forEach((shutter, i) => { shutter.rotation.y = (i === 0 ? 1 : -1) * this.shutterOpen * 1.78; });
    if (this.flashT > 0) {
      this.flashT -= dt;
      for (const m of this.mats) if (m !== this.coreMat) { m.emissive.setHex(0xffd9a0); m.emissiveIntensity = Math.max(0, this.flashT / 0.12) * 0.55; }
    }
    if (this.coreMat) {
      this.coreMat.emissiveIntensity = this.exposed
        ? 2.6 + Math.sin(g.time * 16) * 0.7
        : this.state === 'windup' ? 0.8 + 1.2 * THREE.MathUtils.smoothstep(this.t, 0, GOLPE.windup) : .60;
    }
    if (this.dead) {
      this.removeT -= dt;
      if (this.removeT < 1) this.root.position.y = this.pos.y - (1 - this.removeT) * 1.6;
      return this.removeT <= 0;
    }
    tickStatus(g, this, dt, g.mods);
    if (this.dead) return false;

    const dist = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (!this.aggro && (dist < 21 || p.z < 6)) {
      this.aggro = true;
      g.banner('VIGIA DA COMPORTA', 2.6);
      g.sfx('roar', this.pos, 0.8);
    }
    this.t += dt;
    this.cd = Math.max(0, this.cd - dt);

    // onda viajando (continua durante a recuperação)
    if (this.waveOn && this.faixa) {
      this.frente += GOLPE.waveSpeed * dt;
      const f = this.faixa;
      const wx = f.ox + f.dx * this.frente, wz = f.oz + f.dz * this.frente;
      const gy = g.col.groundAt(wx, wz, 0.3, f.y + 0.4, 0.8);
      this.waveGroup.position.set(wx, Math.max(gy, f.y - 0.02), wz);
      this.waveGroup.rotation.y = Math.atan2(f.dx, f.dz);
      const fade = Math.min(1, Math.max(0, (f.len - this.frente) / 3));
      this.waveGroup.visible = fade > 0;
      this.waveMats[0].opacity = 0.4 * fade; this.waveMats[1].opacity = 0.55 * fade; this.waveMats[2].opacity = 0.8 * fade;
      this.waveFxT -= dt;
      if (this.waveFxT <= 0 && fade > 0) {
        this.waveFxT = 0.035;
        g.fx.puff(wx, this.waveGroup.position.y + 0.35, wz, 3, 0.85, 0x9a7a5c, 1.6, 0.8);
        g.fx.burst(wx, this.waveGroup.position.y + 0.25, wz, 4, 4.5, 0.5, 0.3, 0xff8a3a, 4, 1);
      }
      if(this.secret&&g.expedition){
        // The same travelling wave checks each real player once; simulation
        // of the closest target only controls where the attack is aimed.
        g.expedition.guardianImpact((pos,id)=>{
          if(!insideSecret(pos)||(id===1?this.hitDone:this.guestHitDone)||!ondaAcerta(f,this.frente,pos,g.col))return false;
          if(id===1)this.hitDone=true;else this.guestHitDone=true;
          return true;
        },GOLPE.waveDmg,this.pos,7,'fire');
      }else if (!this.hitDone && (!this.secret||insideSecret(p)) && ondaAcerta(f, this.frente, p, g.col)) {
        this.hitDone = true;
        g.hitPlayer(GOLPE.waveDmg, this.pos, { el: 'fire', knock: 7 });
      }
      if (this.frente > f.len + 1) { this.waveOn = false; this.waveGroup.visible = false; this.hideFaixa(); }
      else this.updateFaixaVisual();
    }

    switch (this.state) {
      case 'idle': {
        this.play('Repouso', true);
        if (this.aggro) { this.state = 'chase'; this.t = 0; }
        break;
      }
      case 'chase': {
        if(this.secret&&!insideSecret(p)){ this.play('Repouso',true); break; }
        const alvoYaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
        this.yaw = girarPara(this.yaw, alvoYaw, dt * 2.4);
        // reposiciona: na passarela, ele se alinha embaixo dela (visível e
        // vulnerável, mas alcança a passarela com a onda); no térreo, mantém
        // distância de golpe e muda de ângulo entre golpes.
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafeT = 2.2 + Math.random() * 1.6; this.strafeDir = Math.random() < 0.5 ? -1 : 1; }
        let tx: number, tz: number;
        if (p.y > 2) { tx = THREE.MathUtils.clamp(p.x, -7, 12); tz = -11.8; }
        else {
          const away = dist < 5 ? 1 : dist > 10 ? -1 : 0;
          const d = this.dir(), right = new THREE.Vector3(d.z, 0, -d.x);
          tx = this.pos.x + d.x * -away * 3 + right.x * this.strafeDir * 2.4;
          tz = this.pos.z + d.z * -away * 3 + right.z * this.strafeDir * 2.4;
        }
        tx = this.secret ? THREE.MathUtils.clamp(tx,SECRET_BOUNDS.x0,SECRET_BOUNDS.x1) : THREE.MathUtils.clamp(tx,-8,15);
        tz = this.secret ? THREE.MathUtils.clamp(tz,SECRET_BOUNDS.z0,SECRET_BOUNDS.z1) : THREE.MathUtils.clamp(tz,-16.5,-6.5);
        const mx = tx - this.pos.x, mz = tz - this.pos.z, ml = Math.hypot(mx, mz);
        const ox = this.pos.x, oz = this.pos.z;
        if (ml > 0.6) {
          const sp = Math.min(ml, 2.7 * dt);
          const nx = this.pos.x + mx / ml * sp, nz = this.pos.z + mz / ml * sp;
          const probe = { x: nx, y: 0, z: nz };
          g.col.move(probe, 0, 0, 0.95, 2.2, 0.4);
          this.pos.x = probe.x; this.pos.z = probe.z;
        }
        const walked = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, .001);
        this.walkBlend = THREE.MathUtils.damp(this.walkBlend, walked, 13, dt);
        const walking = this.walkBlend > .32 && this.acts.has('Andar');
        this.play(walking ? 'Andar' : 'Repouso', true, .15);
        if (walking) this.acts.get('Andar')!.setEffectiveTimeScale(THREE.MathUtils.clamp(this.walkBlend / 2.5, .42, 1.20));
        const los = g.col.los(this.center(), new THREE.Vector3(p.x, p.y + 1.1, p.z));
        if (this.cd <= 0 && dist > GOLPE.minRange && dist < GOLPE.range && los) this.startGolpe();
        break;
      }
      case 'windup': {
        const f = this.faixa!;
        if (!this.locked) {
          const alvoYaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
          this.yaw = girarPara(this.yaw, alvoYaw, dt * 1.7);
          const d = this.dir();
          f.ox = this.pos.x; f.oz = this.pos.z; f.dx = d.x; f.dz = d.z; f.y = p.y;
          if (this.t >= GOLPE.track) {
            this.locked = true;
            g.sfx('warn_lock', this.pos, 0.9);
          }
        }
        this.updateFaixaVisual();
        if (this.t >= GOLPE.windup) {
          this.state = 'impact'; this.t = 0;
          if (!this.acts.has('PancadaDaComporta')) this.play('Impacto', false, 0.03);
        }
        break;
      }
      case 'impact': {
        if (!this.waveOn && this.t >= GOLPE.impact) this.slam();
        if (this.t >= IMPACT_PHASE) {
          this.state = 'recovery'; this.t = 0; this.exposed = true;
          if (!this.acts.has('PancadaDaComporta')) this.play('Recuperacao', false, 0.08);
          g.sfx('core_open', this.pos, 0.8);
        }
        break;
      }
      case 'recovery': {
        if (this.t >= GOLPE.recovery) {
          this.exposed = false;
          this.state = 'chase'; this.t = 0;
          this.cd = 1.5 + Math.random() * 0.9;
          if (!this.waveOn) this.hideFaixa();
        }
        break;
      }
    }

    // empurrão residual + limites da arena norte
    if (this.pushVel.lengthSq() > 0.0001) {
      this.pos.addScaledVector(this.pushVel, dt);
      this.pushVel.multiplyScalar(Math.max(0, 1 - dt * 6));
    }
    this.pos.x = this.secret?THREE.MathUtils.clamp(this.pos.x,SECRET_BOUNDS.x0,SECRET_BOUNDS.x1):THREE.MathUtils.clamp(this.pos.x,-9,16);
    this.pos.z = this.secret?THREE.MathUtils.clamp(this.pos.z,SECRET_BOUNDS.z0,SECRET_BOUNDS.z1):THREE.MathUtils.clamp(this.pos.z,-17,-5.8);
    this.pos.y = g.col.groundAt(this.pos.x, this.pos.z, 0.5, 0.4, 0.8);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    return false;
  }
}
