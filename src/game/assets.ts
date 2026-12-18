import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Theme } from './data';
import Barbarian from '../assets/models/Barbarian.glb?url';
import Knight from '../assets/models/Knight.glb?url';
import Mage from '../assets/models/Mage.glb?url';
import RogueHooded from '../assets/models/RogueHooded.glb?url';
import SkWarrior from '../assets/models/SkWarrior.glb?url';
import SkRogue from '../assets/models/SkRogue.glb?url';
import ForgeBoar from '../assets/models/ForgeBoar.glb?url';
import SkMage from '../assets/models/SkMage.glb?url';
import dungeon from '../assets/models/dungeon.glb?url';
import gear from '../assets/models/gear.glb?url';

const URLS: Record<string, string> = {
  Orders:new URL("../assets/models/Orders.glb",import.meta.url).href,
  Arsenal:new URL("../assets/models/Arsenal.glb",import.meta.url).href,
  Lyra:new URL('../assets/models/Lyra.glb',import.meta.url).href, Dahlia:new URL('../assets/models/Dahlia.glb',import.meta.url).href,
  KarganKayKit20:new URL("../assets/models/KarganKayKit20.glb",import.meta.url).href,
  LargeFurnace:new URL("../assets/models/LargeFurnace.glb",import.meta.url).href,
  WizardQ:new URL("../assets/models/WizardQ.glb",import.meta.url).href, YetiQ:new URL("../assets/models/YetiQ.glb",import.meta.url).href, DemonQ:new URL("../assets/models/DemonQ.glb",import.meta.url).href, WolfQ:new URL("../assets/models/WolfQ.glb",import.meta.url).href, BatQ:new URL("../assets/models/BatQ.glb",import.meta.url).href, SlimeQ:new URL("../assets/models/SlimeQ.glb",import.meta.url).href, SkeletonQ:new URL("../assets/models/SkeletonQ.glb",import.meta.url).href,
  VyraDragon:new URL("../assets/models/VyraDragon.glb",import.meta.url).href,
  VigiaComporta:new URL("../assets/models/VigiaComporta.glb",import.meta.url).href,
  Phoenix:new URL("../assets/models/Phoenix.glb",import.meta.url).href, Elixir:new URL("../assets/models/Elixir.glb",import.meta.url).href, Flux:new URL("../assets/models/Flux.glb",import.meta.url).href,
  mountain_B_grass_trees:new URL('../assets/models/mountain_B_grass_trees.gltf',import.meta.url).href,
  building_tower_A_blue:new URL('../assets/models/building_tower_A_blue.gltf',import.meta.url).href,
  tree_single_A:new URL('../assets/models/tree_single_A.gltf',import.meta.url).href,
  building_castle_red:new URL('../assets/models/building_castle_red.gltf',import.meta.url).href,
  building_church_green:new URL('../assets/models/building_church_green.gltf',import.meta.url).href,
  trees_A_large:new URL('../assets/models/trees_A_large.gltf',import.meta.url).href,
 Barbarian, Knight, Mage, RogueHooded, SkWarrior, SkRogue, ForgeBoar, SkMage, dungeon, gear };
export const models: Record<string, GLTF> = {};

function dequantize(root: THREE.Object3D) {
  root.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
    const g = m.geometry as THREE.BufferGeometry;
    for (const name of Object.keys(g.attributes)) {
      const a = g.attributes[name] as THREE.BufferAttribute;
      if (a.array instanceof Float32Array) continue;
      const n = a.itemSize, arr = new Float32Array(a.count * n);
      for (let i = 0; i < a.count; i++) { arr[i * n] = a.getX(i); if (n > 1) arr[i * n + 1] = a.getY(i); if (n > 2) arr[i * n + 2] = a.getZ(i); if (n > 3) arr[i * n + 3] = a.getW(i); }
      g.setAttribute(name, new THREE.BufferAttribute(arr, n));
    }
  });
}

export async function loadAssets(onProgress: (p: number) => void) {
  const loader = new GLTFLoader(); const keys = Object.keys(URLS); let done = 0;
  await Promise.all(keys.map(async k => {
    const g = await loader.loadAsync(URLS[k]); models[k] = g;
    if (k === 'Arsenal') g.scene.traverse(o=>{if(o instanceof THREE.Mesh)o.material=toToon(o.material)});
    if (k === 'dungeon' || k === 'gear' || k === 'LargeFurnace') { g.scene.updateMatrixWorld(true); dequantize(g.scene); }
    onProgress(++done / keys.length);
  }));
}

export const toonGradient = (() => {
  const d = new Uint8Array([56, 122, 198, 255]);
  const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

export function toToon(m: THREE.Material, color?: number, emissive?: number): THREE.MeshToonMaterial {
  const s = m as THREE.MeshStandardMaterial;
  const t = new THREE.MeshToonMaterial({ map: s.map || null, color: color ?? (s.color ? s.color.getHex() : 0xffffff), gradientMap: toonGradient, transparent: s.transparent, opacity: s.opacity, side: s.side });
  if (s.emissive && s.emissive.getHex() > 0) { t.emissive.copy(s.emissive); t.emissiveIntensity = s.emissiveIntensity; }
  if (emissive !== undefined) t.emissive.setHex(emissive);
  if (t.map) t.map.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface CharInst { root: THREE.Group; clips: Map<string, THREE.AnimationClip>; bone: (n: string) => THREE.Object3D | undefined; meshes: THREE.Mesh[]; mats: THREE.MeshToonMaterial[] }
/** Clona um personagem com rig (SkeletonUtils), converte materiais para toon e normaliza a altura. */
export function cloneChar(key: string, height: number, tint = 0xffffff, hide: string[] = [], glow?: number, authoredEnemy = false): CharInst {
  const g = models[key]; const root = new THREE.Group();
  if (key === 'ForgeBoar') {
    // Preserve the authored meter scale, emissive veins and rigid GLB joints.
    // Enemy height is still used by the movement/collision controller.
    const beast = g.scene.clone(true);
    const bySource = new Map<THREE.Material, THREE.MeshToonMaterial>();
    const meshes: THREE.Mesh[] = [];
    beast.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const source = node.material as THREE.Material;
      let surface = bySource.get(source);
      if (!surface) {
        surface = toToon(source);
        if (source.name === 'Glow') {
          surface.emissive.setHex(glow ?? 0xff5a1f);
          surface.emissiveIntensity = 1.6;
        }
        bySource.set(source, surface);
      }
      node.material = surface;
      node.castShadow = true;
      meshes.push(node);
    });
    root.add(beast);
    return {
      root, meshes, mats: [...bySource.values()],
      clips: new Map(g.animations.map(clip => [clip.name, clip])),
      bone: name => beast.getObjectByName(name),
    };
  }
  const inner = SkeletonUtils.clone(g.scene) as THREE.Group; root.add(inner);
  // Keep original body scale and collision alignment. New headgear can exceed the old bbox.
  const ornaments: Array<{ node: THREE.Object3D; parent: THREE.Object3D }> = [];
  inner.traverse(node=>{
    if (/^R[89]/.test(node.name) && node.parent && !/^R[89]/.test(node.parent.name)) {
      ornaments.push({node,parent:node.parent});
    }
  });
  for (const {node,parent} of ornaments) parent.remove(node);
  const authoredBodyBounds = new THREE.Box3().setFromObject(inner);
  if (authoredEnemy) for (const {node,parent} of ornaments) parent.add(node);
  const meshes: THREE.Mesh[] = []; const mats: THREE.MeshToonMaterial[] = [];
  inner.traverse(o => {
    if (hide.includes(o.name)) { o.visible = false; return; }
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    m.frustumCulled = false; meshes.push(m);
    const orig = m.material as THREE.MeshStandardMaterial;
    const isGlow = orig.name === 'Glow' || /Eyes/.test(m.name);
    let hasAuthoredPalette = false;
    for(let node:THREE.Object3D|null=o;node&&node!==inner;node=node.parent){
      if(/^R[89]/.test(node.name)){hasAuthoredPalette=true;break;}
    }
    const nm = toToon(orig, isGlow || hasAuthoredPalette ? 0xffffff : tint);
    if(hasAuthoredPalette && nm.map) m.userData.previewPalette=true;
    if (isGlow && glow !== undefined) { nm.color.setHex(glow); nm.emissive.setHex(glow); nm.emissiveIntensity = 1.6; nm.map = null; }
    m.material = nm; mats.push(nm); m.castShadow = true;
  });
  const bb = authoredBodyBounds;
  const h = Math.max(0.1, bb.max.y - bb.min.y); const s = height / h; inner.scale.setScalar(s);
  inner.position.y = -bb.min.y * s;
  const clips = new Map<string, THREE.AnimationClip>(); for (const c of g.animations) clips.set(c.name, c);
  return { root, clips, bone: n => inner.getObjectByName(n) || inner.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n)), meshes, mats };
}
export function gearPiece(name: string, tint = 0xffffff): THREE.Object3D | null {
  const n = models.gear.scene.getObjectByName(name); if (!n) return null;
  const c = new THREE.Group(); c.add(n.clone(true));
  c.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = toToon(m.material as THREE.Material, tint); m.castShadow = true; } });
  return c;
}
const themeMats = new Map<number, THREE.MeshToonMaterial>();
let dungeonBaseMat: THREE.Material | null = null;
export function propMat(tint: number) {
  let m = themeMats.get(tint);
  if (!m) {
    if (!dungeonBaseMat) { models.dungeon.scene.traverse(o => { const me = o as THREE.Mesh; if (me.isMesh && !dungeonBaseMat) dungeonBaseMat = me.material as THREE.Material; }); }
    m = toToon(dungeonBaseMat!, tint); themeMats.set(tint, m);
  }
  return m;
}
export function propGeoms(name: string, matrix: THREE.Matrix4): THREE.BufferGeometry[] {
  const n = models.dungeon.scene.getObjectByName(name); const out: THREE.BufferGeometry[] = [];
  if (!n) { console.warn('prop ausente', name); return out; }
  n.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(n.parent!.matrixWorld).invert();
  n.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const g = m.geometry.clone(); const mm = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    // posição do nó é descartada (peças são recentradas), mantemos escala/rotação internas
    const nodeInv = new THREE.Matrix4().compose(n.position.clone(), n.quaternion.clone(), n.scale.clone()).invert();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(nodeInv, mm).premultiply(matrix));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    out.push(g.index ? g.toNonIndexed() : g);
  });
  return out;
}
export function mergeProps(geoms: THREE.BufferGeometry[], tint: number, shadow = true): THREE.Mesh | null {
  if (!geoms.length) return null;
  const g = mergeGeometries(geoms, false); if (!g) return null;
  const m = new THREE.Mesh(g, propMat(tint)); m.castShadow = shadow; m.receiveShadow = true; return m;
}

// ------------------------- Texturas procedurais (estruturadas) -------------------------
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
function canvasTex(c: HTMLCanvasElement, rep = true) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
const texCache = new Map<string, THREE.CanvasTexture>();
// Subtle stone wear over the original tiles; no new atlas, palettes, scale or tile seams.
function finishStone(g: CanvasRenderingContext2D, w: Theme, isFloor: boolean) {
 if(w.id!=="sanct"&&w.id!=="ash")return;
 const rand=rng(w.fog+(isFloor?563:1871)); const size=512;
 g.save();
 // Dry mineral grain in the existing palette, barely visible from combat distance.
 for(let i=0;i<3400;i++){
  const x=Math.floor(rand()*size),y=Math.floor(rand()*size),v=1+Math.floor(rand()*3);
  g.globalAlpha=.018+rand()*.036;
  g.fillStyle=i%2?(isFloor ? w.floor : w.wall)[2]:"#28241e";
  g.fillRect(x,y,v,1+Math.floor(rand()*2));
 }
 if(isFloor){
  // Irregular rubbed spots on the four old stone slabs, not new round stains.
  for(let t=0;t<4;t++){
   const x=(t%2)*256,y=Math.floor(t/2)*256;
   g.save();g.beginPath();g.rect(x+10,y+10,236,236);g.clip();
   for(let n=0;n<4;n++){
    const px=x+24+rand()*208,py=y+24+rand()*208,r=11+rand()*36;
    const grad=g.createRadialGradient(px,py,1,px,py,r);
    grad.addColorStop(0,n%2?"rgba(238,207,160,.09)":"rgba(36,32,26,.10)");
    grad.addColorStop(1,"rgba(45,40,30,0)");
    g.fillStyle=grad;g.globalAlpha=1;g.fillRect(px-r,py-r,2*r,2*r);
   }
   g.restore();
  }
 }else{
   // Worn mortar contact under the original rows.
   for(let y=0;y<size;y+=64){g.fillStyle="rgba(30,26,23,.12)";g.globalAlpha=1;g.fillRect(0,y+58,size,2);}
 }
 g.restore();
}

export function floorTex(th: Theme) {
  const key = 'f' + th.id; if (texCache.has(key)) return texCache.get(key)!;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; const R = rng(11 + th.fog);
  g.fillStyle = th.floor[1]; g.fillRect(0, 0, S, S);
  const n = 2, sz = S / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = 0.86 + R() * 0.28; const x = i * sz, y = j * sz;
    g.fillStyle = shade(th.floor[0], k); g.fillRect(x + 5, y + 5, sz - 10, sz - 10);
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x + 5, y + 5, sz - 10, 5); g.fillRect(x + 5, y + 5, 5, sz - 10);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 5, y + sz - 11, sz - 10, 6); g.fillRect(x + sz - 11, y + 5, 6, sz - 10);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
    if (R() > 0.35) { g.beginPath(); let px = x + R() * sz, py = y + 8; g.moveTo(px, py); for (let s = 0; s < 4; s++) { px += (R() - 0.5) * 50; py += sz / 5; g.lineTo(px, Math.min(py, y + sz - 8)); } g.stroke(); }
    g.fillStyle = th.floor[2]; g.globalAlpha = th.id === "sanct" || th.id === "ash" ? 0.075 : 0.18; g.beginPath(); g.arc(x + sz * (0.2 + R() * 0.6), y + sz * (0.2 + R() * 0.6), 8 + R() * 16, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  finishStone(g, th, true);
  const t = canvasTex(c); texCache.set(key, t); return t;
}
export function wallTex(th: Theme) {
  const key = 'w' + th.id; if (texCache.has(key)) return texCache.get(key)!;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; const R = rng(77 + th.fog);
  g.fillStyle = th.wall[1]; g.fillRect(0, 0, S, S);
  const rows = 8, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const cols = r % 2 ? 4 : 4, off = r % 2 ? rh : 0, bw = S / cols * 1; let x = -off;
    for (let i = 0; i < cols + 1; i++) {
      const k = 0.82 + R() * 0.32, w = bw - 3;
      g.fillStyle = shade(th.wall[0], k); g.fillRect(x + 2, r * rh + 2, w, rh - 4);
      g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + 2, r * rh + 2, w, 4);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 2, r * rh + rh - 7, w, 5);
      if (R() > 0.7) { g.fillStyle = th.wall[2]; g.globalAlpha = 0.16; g.fillRect(x + 8, r * rh + 8, w * 0.4, rh * 0.5); g.globalAlpha = 1; }
      x += bw;
    }
  }
  finishStone(g, th, false);
  const t = canvasTex(c); texCache.set(key, t); return t;
}
export function trimTex(th: Theme) {
  const key = 't' + th.id; if (texCache.has(key)) return texCache.get(key)!;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#d9ad6a'); gr.addColorStop(0.5, '#B58B4F'); gr.addColorStop(1, '#6e4f2a'); g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 28, 256, 3); g.fillStyle = 'rgba(255,240,200,.35)'; g.fillRect(0, 32, 256, 2);
  for (let i = 0; i < 8; i++) { g.fillStyle = '#e6c88e'; g.beginPath(); g.arc(16 + i * 32, 14, 4, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(17 + i * 32, 15, 3, 0, 7); g.fill(); g.beginPath(); g.arc(16 + i * 32, 50, 4, 0, 7); g.fill(); }
  const t = canvasTex(c); texCache.set(key, t); return t;
}
export function sigilTex(color: string, variant = 0) {
  const key = 's' + color + variant; if (texCache.has(key)) return texCache.get(key)!;
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; g.translate(S / 2, S / 2);
  g.strokeStyle = color; g.fillStyle = color; g.lineCap = 'round';
  const ring = (r: number, w: number, a = 1) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
  ring(480, 10); ring(455, 3, 0.7); ring(330, 6); ring(305, 2, 0.6); ring(170, 6);
  g.globalAlpha = 0.9; g.lineWidth = 4;
  for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, l = i % 6 === 0 ? 34 : 14; g.beginPath(); g.moveTo(Math.cos(a) * 455, Math.sin(a) * 455); g.lineTo(Math.cos(a) * (455 - l), Math.sin(a) * (455 - l)); g.stroke(); }
  const poly = (n: number, r: number, rot: number, w: number) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= n; i++) { const a = rot + i / n * Math.PI * 2; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); };
  poly(3, 330, -Math.PI / 2, 7); poly(3, 330, Math.PI / 2, 7); if (variant === 1) { poly(4, 330, Math.PI / 4, 5); poly(5, 170, -Math.PI / 2, 5); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, -392); g.globalAlpha = 0.85; g.lineWidth = 5; g.beginPath(); if (i % 3 === 0) { g.moveTo(0, -22); g.lineTo(18, 14); g.lineTo(-18, 14); g.closePath(); } else if (i % 3 === 1) { g.moveTo(-10, -20); g.lineTo(8, -4); g.lineTo(-8, 6); g.lineTo(10, 22); } else { g.arc(0, 0, 14, 0, 7); g.moveTo(0, -14); g.lineTo(0, 14); } g.stroke(); g.restore(); }
  g.globalAlpha = 0.3; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill();
  const t = canvasTex(c, false); texCache.set(key, t); return t;
}
export function skyTex(th: Theme) {
  const key = 'k' + th.id; if (texCache.has(key)) return texCache.get(key)!;
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; const R = rng(5 + th.fog);
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, th.sky[0]); gr.addColorStop(0.5, th.sky[1]); gr.addColorStop(0.56, th.sky[2]); gr.addColorStop(1, th.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const sun = g.createRadialGradient(W * 0.706, H * 0.382, 4, W * 0.706, H * 0.382, 150); sun.addColorStop(0, 'rgba(255,240,200,.95)'); sun.addColorStop(0.15, th.sky[2] + 'dd'); sun.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sun; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 38; i++) { const y = H * (0.18 + R() * 0.34), x = R() * W, w = 26 + R() * 94, h = 2 + R() * 5; g.fillStyle = th.id === 'storm' ? `rgba(10,20,28,${0.25 + R() * 0.3})` : `rgba(255,${200 + R() * 40 | 0},${150 + R() * 40 | 0},${0.06 + R() * 0.12})`; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - W, y, w, h, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); return t;
}
export function glowTex() {
  if (texCache.has('glow')) return texCache.get('glow')!;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = canvasTex(c, false); texCache.set('glow', t); return t;
}
export function ringTex() {
  if (texCache.has('ring')) return texCache.get('ring')!;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 60, 128, 128, 128); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.7, 'rgba(255,255,255,.25)'); r.addColorStop(0.9, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const t = canvasTex(c, false); texCache.set('ring', t); return t;
}

// ----------- Blocos texturizados (paredes/plataformas) mesclados por material -----------
export interface BlockDef { x: number; z: number; w: number; d: number; y0: number; y1: number; trim?: boolean; style?: 'plat' | 'wall' | 'rock' }
const TILE = 4;
function face(w: number, h: number, mat: THREE.Matrix4, uo: number, vo: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / TILE + uo, uv.getY(i) * h / TILE + vo);
  g.applyMatrix4(mat); return g;
}
export function buildBlocks(blocks: BlockDef[], th: Theme): THREE.Group {
  const sides: THREE.BufferGeometry[] = [], tops: THREE.BufferGeometry[] = [], trims: THREE.BufferGeometry[] = [];
  const M = new THREE.Matrix4(), Rm = new THREE.Matrix4();
  for (const b of blocks) {
    const h = b.y1 - b.y0, cy = (b.y0 + b.y1) / 2;
    const place = (ry: number, rx: number, p: [number, number, number]) => M.makeTranslation(...p).multiply(Rm.makeRotationY(ry)).multiply(new THREE.Matrix4().makeRotationX(rx));
    sides.push(face(b.w, h, place(0, 0, [b.x, cy, b.z + b.d / 2]), b.x / TILE, b.y0 / TILE));
    sides.push(face(b.w, h, place(Math.PI, 0, [b.x, cy, b.z - b.d / 2]), b.x / TILE, b.y0 / TILE));
    sides.push(face(b.d, h, place(Math.PI / 2, 0, [b.x + b.w / 2, cy, b.z]), b.z / TILE, b.y0 / TILE));
    sides.push(face(b.d, h, place(-Math.PI / 2, 0, [b.x - b.w / 2, cy, b.z]), b.z / TILE, b.y0 / TILE));
    tops.push(face(b.w, b.d, place(0, -Math.PI / 2, [b.x, b.y1, b.z]), b.x / TILE, b.z / TILE));
    if (b.trim !== false && b.style !== 'rock' && h > 0.6) {
      const t = 0.22, o = 0.07;
      const mk = (w: number, d: number, x: number, z: number, y: number, hh: number) => { const g = new THREE.BoxGeometry(w, hh, d); const u = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.max(w, d) / 2, u.getY(i)); g.translate(x, y, z); return g; };
      trims.push(mk(b.w + o * 2, b.d + o * 2, b.x, b.z, b.y1 - t / 2 - 0.045, t));
      if (b.y0 < 0.3) trims.push(mk(b.w + o * 2, b.d + o * 2, b.x, b.z, b.y0 + 0.2, 0.4));
    }
  }
  const grp = new THREE.Group();
  const mk = (gs: THREE.BufferGeometry[], tex: THREE.Texture, color = 0xffffff, rough = false) => {
    if (!gs.length) return; const g = mergeGeometries(gs.map(x => x.index ? x.toNonIndexed() : x), false)!;
    const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ map: tex, color, gradientMap: toonGradient })); m.castShadow = !rough; m.receiveShadow = true; grp.add(m);
  };
  mk(sides, wallTex(th)); mk(tops, floorTex(th)); mk(trims, trimTex(th), 0xffffff, true);
  return grp;
}

export function landmark(key:string,x:number,z:number,height:number,y=0,angle=0){
  const obj=models[key].scene.clone(true);
  const box=new THREE.Box3().setFromObject(obj);
  const scale=height/(box.max.y-box.min.y);
  const center=box.getCenter(new THREE.Vector3());
  obj.scale.multiplyScalar(scale);
  obj.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
  obj.traverse(node=>{
    if(node instanceof THREE.Mesh){
      node.material=toToon(node.material);
      if(key.startsWith('tree')) node.material.color.setHex(0xb48159);
      node.receiveShadow=true;
    }
  });
  const pivot=new THREE.Group();pivot.add(obj);pivot.position.set(x,y,z);pivot.rotation.y=angle;
  return pivot;
}

export function relic(id:'Lyra'|'Dahlia'|'Phoenix'|'Elixir'|'Flux'){
  return models[id].scene.clone(true);
}
