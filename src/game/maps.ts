import { buildSecretShop, extendSecretShop } from './secretForge';
import { R11PROC } from './proceduralR11';
import { earlyArt } from './earlyArt';
// Mapas desenhados à mão + construtor (visual, colisão e navegação independentes).
import * as THREE from 'three';
import { Collision, NavGrid, type Rect, type Ramp } from './world';
import { landmark, buildBlocks, propGeoms, mergeProps, floorTex, wallTex, glowTex, type BlockDef } from './assets';
import * as D from './decor';
import { THEMES, type El, type Theme } from './data';
import { FORJA_BOXES, FORJA_RAMPS, FORJA_GALLERY_Y, FORJA_VIGIA } from './forjaLayout';
import { buildForja, type ForjaArena } from './forja';

export type ObjT = 'brazier' | 'crystal' | 'anvil' | 'tree' | 'statue' | 'tesla' | 'engine' | 'altar' | 'banner' | 'pedestal';
export interface PropDef { m: string; x: number; z: number; y?: number; ry?: number; s?: number; col?: [number, number, number] }
export interface ObjDef { t: ObjT; x: number; z: number; y?: number; ry?: number; s?: number; c?: number; n?: number; col?: [number, number, number]; light?: boolean }
export interface HazardDef { x: number; z: number; r: number; period: number; warn: number; on: number; dmg: number; el: El | null; offset: number; kind: 'vent' | 'strike' | 'pool' }
export type Variant = Array<[string, number]>;
export interface MapDef {
  protectedWalkways?: Rect[];
  r11?: {seed:number;pattern:string;placed:number;landmark:string};
  id: string; theme: 'sanct' | 'ash' | 'jade' | 'storm'; kind: 'sanct' | 'arena' | 'shop' | 'boss' | 'teste' | 'rec';
  b: { x0: number; x1: number; z0: number; z1: number }; start: [number, number, number];
  blocks: BlockDef[]; ramps: Ramp[]; pits: Rect[]; pitKind?: 'lava' | 'water' | 'void'; props: PropDef[]; objs: ObjDef[];
  lights: Array<{ x: number; y: number; z: number; c: number; i: number; d: number; flick?: boolean }>;
  spawns: Array<[number, number]>; waves: Variant[][]; portal: [number, number]; chests: Array<[number, number]>; loot: Array<[number, number]>;
  hazards: HazardDef[]; water?: Array<[number, number, number]>; merchant?: [number, number, number]; offers?: Array<[number, number]>; altar?: [number, number];
  dummies?: Array<[number, number]>; rack?: [number, number]; boss?: 'kargan' | 'vyra' | 'aetherion'; bossAt?: [number, number]; objective: string;
}
export interface Emitter { x: number; y: number; z: number; kind: 'flame' | 'ember' | 'mist' | 'spark' | 'spore'; color: number; rate: number; r: number }
export interface MapInst {
  def: MapDef; group: THREE.Group; col: Collision; nav: NavGrid; lights: Array<{ l: THREE.PointLight; base: number; flick: boolean; ph: number }>;
  portal: D.PortalObj; forja?: ForjaArena; secretForge?: ReturnType<typeof buildSecretShop>; anim: Array<(t: number, dt: number) => void>; emitters: Emitter[]; theme: Theme; groundY: (x: number, z: number) => number; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
}

// ------------------ helpers de layout ------------------
const P = Math.PI;
const pil = (x: number, z: number, s = 1.7): PropDef => ({ m: 'pillar_decorated', x, z, s, col: [2.3 * s / 1.7, 2.3 * s / 1.7, 4 * s] });
const pln = (x: number, z: number, s = 2): PropDef => ({ m: 'pillar', x, z, s, col: [1.5 * s, 1.5 * s, 4 * s] });
const bar = (x: number, z: number, ry = 0, s = 1.5): PropDef => ({ m: 'barrier_column', x, z, ry, s, col: ry ? [0.7 * s, 3.2 * s, 1.4 * s] : [3.2 * s, 0.7 * s, 1.4 * s] });
const crates = (x: number, z: number, ry = 0): PropDef => ({ m: 'crates_stacked', x, z, ry, s: 1.5, col: [2.2, 2.2, 2.6] });
const barrels = (x: number, z: number, ry = 0): PropDef => ({ m: 'barrel_large', x, z, ry, s: 1.3, col: [1.5, 1.5, 2.2] });
const kegs = (x: number, z: number, ry = 0): PropDef => ({ m: 'keg_decorated', x, z, ry, s: 1.4, col: [1.8, 1.7, 2.4] });
const box = (x: number, z: number, ry = 0): PropDef => ({ m: 'box_large', x, z, ry, s: 1.5, col: [1.7, 1.7, 1.9] });
const ruin = (x: number, z: number, ry = 0): PropDef => ({ m: 'wall_broken', x, z, ry, s: 1.5, col: ry ? [1.2, 5, 5] : [5, 1.2, 5] });
const rubble = (x: number, z: number, ry = 0): PropDef => ({ m: 'rubble_large', x, z, ry, s: 1, col: [4.6, 1.8, 1.8] });
const ban = (x: number, z: number, ry: number, m = 'banner_red', y = 2.2): PropDef => ({ m, x, z, y, ry, s: 2.0 });
const torchP = (x: number, z: number, ry: number): PropDef => ({ m: 'torch_mounted', x, z, y: 3.4, ry, s: 2 });
const br = (x: number, z: number, c: number, light = true): ObjDef => ({ t: 'brazier', x, z, c, light, s: 1.2, col: [1.4, 1.4, 1.6] });
const st = (x: number, z: number, w: number, d: number, y1: number, style: BlockDef['style'] = 'plat', y0 = 0): BlockDef => ({ x, z, w, d, y0, y1, style });
const rp = (x: number, z: number, w: number, d: number, dir: 0 | 1 | 2 | 3, y0: number, y1: number): Ramp => ({ x, z, w, d, dir, y0, y1 });
const lt = (x: number, y: number, z: number, c: number, i: number, d: number, flick = false) => ({ x, y, z, c, i, d, flick });
const rail = (x0: number, z0: number, x1: number, z1: number, n: number, y: number): PropDef[] => { const o: PropDef[] = []; const ry = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0 : P / 2; for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); o.push({ m: 'barrier', x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, y, ry, s: 1 }); } return o; };
const hz = (x: number, z: number, r: number, kind: HazardDef['kind'], el: El | null, offset = 0, dmg = 20, period = 7): HazardDef => ({ x, z, r, kind, el, offset, dmg, period, warn: 1.4, on: 1.0 });

void pln; void rubble; void rail;

// ------------------ SANTUÁRIO ------------------
const sanct: MapDef = {
  id: 'sanct', theme: 'sanct', kind: 'sanct', b: { x0: -22, x1: 22, z0: -24, z1: 22 }, start: [0, 17, 0],
  blocks: [st(0, -19, 22, 8, 1.5), st(8.8, -4, 1.2, 7, 1.4, 'wall')], ramps: [rp(0, -13, 6, 4, 3, 0, 1.5)], pits: [],
  props: [pil(-12, -8), pil(12, -8), pil(-12, 0), pil(-12, 8), pil(12, 8), ruin(-5, 5), ruin(5, 7), ruin(-6, -3, 0), barrels(-18, 14), crates(18, 16),
    ban(-14, 21.2, P), ban(-5, 21.2, P, 'banner_green'), ban(5, 21.2, P), ban(14, 21.2, P, 'banner_green'), ban(-16, -23.2, 0, 'banner_blue', 3), ban(16, -23.2, 0, 'banner_blue', 3),
    torchP(-3, 21.4, P), torchP(3, 21.4, P)],
  objs: [br(-9.5, -14.6, 0xf07837), br(9.5, -14.6, 0xf07837), br(-5, 13, 0xf07837), br(5, 13, 0xf07837), { t: 'altar', x: -15, z: -13, s: 1, light: true, c: 0xf07837, col: [3.4, 3.4, 2] }, { t: 'crystal', x: 16, z: -14, c: 0xf07837, n: 5, s: 1.2 }, { t: 'anvil', x: 15, z: 5, s: 1.6, light: true, c: 0xffa040, col: [2.2, 2.2, 2] }, br(12.5, 2.5, 0xffa040), br(17.5, 7.5, 0xffa040), { t: 'crystal', x: -17, z: 10, c: 0x68c6db, n: 4, s: 1 }],
  lights: [lt(0, 7, -18, 0xffb36b, 24, 22), lt(0, 6, 8, 0xffe0b0, 40, 36)], spawns: [], waves: [], portal: [0, -21], chests: [], loot: [], hazards: [],
  dummies: [[14, -2], [16, 3], [13, 8]], rack: [-15, 5], altar: [-15, -13], objective: 'Altar à esquerda · Roleta da Forja à direita (aposte sua arma) · Portal ao fundo',
};

// ------------------ REGIÃO I ------------------
const ash1: MapDef = {
  // NOVO (2026-12-18): cratera em espiral — desce girando em torno do
  // poço de lava central, duas pontes, portal na ilha do fundo.
  id: 'ash1', theme: 'ash', kind: 'arena', b: { x0: -38, x1: 38, z0: -44, z1: 34 }, start: [-30, 26, 0.6],
  blocks: [st(-30,26,14,12,5),st(-30,6,12,14,4),st(-16,-10,14,12,3),st(2,-22,16,12,2.2),
    st(22,-14,14,14,3),st(28,6,12,16,4),st(14,20,16,12,2.6),st(-6,14,12,10,1.6),
    st(0,-38,22,10,1.8),st(-22,-30,10,10,3.6,'wall'),st(24,26,12,10,4.4,'wall')],
  ramps: [rp(-30,15,7,8,2,4,5),rp(-23,-3,8,7,1,3,4),rp(-7,-16,8,7,1,2.2,3),rp(12,-18,8,7,1,2.2,3),
    rp(25,-3,7,8,2,3,4),rp(20,14,8,7,2,2.6,4),rp(4,17,8,7,1,1.6,2.6),rp(0,-31,8,6,3,0,1.8)],
  pits: [{x:0,z:-2,w:20,d:22}], pitKind: 'lava',
  props: [pil(-30,20,2.6),pil(28,0,2.6),pil(2,-24,2.4),crates(-16,-6),barrels(22,-18),bar(14,16),bar(-6,10,P/2),ruin(-24,-24),ban(-30,31.5,P,'banner_red',6),ban(0,-42.5,0,'banner_triple_red',4)],
  objs: [br(-26,26,0xffa34f),br(24,6,0xffa34f),br(0,-34,0xff8d33),{t:'crystal',x:0,z:-2,y:2,c:0xff8532,s:2.4,n:7,col:[3,3,5]}],
  lights: [lt(0,10,-2,0xff8d33,160,44,true),lt(-28,10,22,0xffbc77,80,30),lt(0,8,-36,0xffb36b,90,34)],
  spawns: [[-16,-10],[22,-14],[28,6],[14,20],[-6,14],[2,-22],[-30,6],[0,-34]],
  waves: [[[['guardiao', 2], ['braseiro', 1]], [['guardiao', 2], ['corredor', 1]]], [[['guardiao', 2], ['corredor', 2]], [['corredor', 3], ['sentinela', 1]]], [[['guardiao', 2], ['sentinela', 2], ['braseiro', 1]], [['guardiao', 3], ['braseiro', 2]]]],
  portal: [0, -38], chests: [[28, 12], [-34, -16]], loot: [[14, 20]], hazards: [hz(-16,-10,2.6,'vent','fire',0),hz(22,-14,2.6,'vent','fire',3.5)],
  objective: 'Desça a cratera em espiral até a ilha do portal',
};
const ash2: MapDef = {
  // NOVO: fundicao em anel — circuito circular em volta da fornalha,
  // dois niveis, pontes radiais sobre o canal de lava.
  id: 'ash2', theme: 'ash', kind: 'arena', b: { x0: -38, x1: 38, z0: -38, z1: 38 }, start: [0, 32, 0],
  blocks: [st(0,32,20,10,2),st(-26,20,16,14,3),st(26,20,16,14,3),st(-30,-4,14,18,4),st(30,-4,14,18,4),
    st(-18,-26,18,14,3),st(18,-26,18,14,3),st(0,-32,20,10,2.4),st(0,0,14,14,1.6),
    st(0,16,5,12,0.6,'plat',-0.4),st(0,-16,5,12,0.6,'plat',-0.4),st(-16,0,12,5,0.6,'plat',-0.4),st(16,0,12,5,0.6,'plat',-0.4)],
  ramps: [rp(-14,26,8,7,1,2,3),rp(14,26,8,7,0,2,3),rp(-28,8,7,8,2,3,4),rp(28,8,7,8,2,3,4),
    rp(-24,-16,8,7,2,3,4),rp(24,-16,8,7,2,3,4),rp(0,-25,8,6,3,2.4,3)],
  pits: [{x:-13,z:13,w:12,d:12},{x:13,z:13,w:12,d:12},{x:-13,z:-13,w:12,d:12},{x:13,z:-13,w:12,d:12}], pitKind: 'lava',
  props: [pil(-26,16,2.6),pil(26,16,2.6),pil(-30,-10,2.6),pil(30,-10,2.6),crates(-20,28),barrels(20,28),bar(0,24),ruin(-34,-30),ruin(34,-30),ban(0,36.5,P,'banner_red',4)],
  objs: [{t:'engine',x:0,z:0,y:1.6,c:0xff5518,s:1.2,light:true,col:[9,9,9]},br(-8,32,0xff6b21),br(8,32,0xff6b21),{t:'crystal',x:0,z:-32,c:0xff8532,n:6,s:1.6,light:true}],
  lights: [lt(0,10,0,0xff6327,220,46,true),lt(0,9,30,0xffbc77,90,34)],
  spawns: [[-26,20],[26,20],[-30,-4],[30,-4],[-18,-26],[18,-26],[0,-28],[0,12]],
  waves: [[[['guardiao', 2], ['corredor', 2]], [['guardiao', 3], ['corredor', 1]]], [[['guardiao', 2], ['sentinela', 3]], [['corredor', 3], ['sentinela', 2]]], [[['colosso', 1], ['corredor', 2]], [['colosso', 1], ['sentinela', 2], ['guardiao', 1]]]],
  portal: [0, -32], chests: [[-34, -34], [34, -34]], loot: [[0, 20]],
  hazards: [hz(-26,20,2.6,'vent','fire',0),hz(26,20,2.6,'vent','fire',3.5),hz(-18,-26,2.6,'vent','fire',1.5),hz(18,-26,2.6,'vent','fire',5)],
  objective: 'Circule a fornalha pelos dois niveis',
};
// ------------------ Lojas (mesmo esquema, tema diferente) ------------------
function shop(id: string, theme: 'ash' | 'jade' | 'storm', accent: number): MapDef {
  const c = accent;
  return {
    id, theme, kind: 'shop', b: { x0: -15, x1: 15, z0: -17, z1: 14 }, start: [0, 10, 0],
    blocks: [st(0, -14.2, 10, 4, 0.7), st(6, -9, 7, 1.6, 1.1, 'wall')], ramps: [rp(0,-11.2,4,2,3,0,.7)], pits: [],
    props: [pil(-12, -10), pil(12, -10), pil(-12, 2), pil(12, 2), kegs(-12.5, 9), barrels(13, 11), crates(-12.5, 12), box(13.5, 8.5), { m: 'table_long', x: -3, z: -11.5, ry: P / 2, s: 1.3, col: [1.4, 5.2, 1.4] },
      { m: 'shelf_large', x: 6, z: -16.3, y: 1.6, s: 1.6 }, { m: 'sword_shield', x: -5, z: -16.2, y: 2.2, s: 1.6 }, ban(-9, -16.2, 0, 'banner_red', 2.8), ban(9, -16.2, 0, 'banner_green', 2.8), { m: 'bottle_A_green', x: 4.5, z: -9, y: 1.1, s: 1.4 }],
    objs: [br(0, 1, c), br(-7, 7, c, true), { t: 'anvil', x: 3.2, z: -9, y: 1.1, s: 1.1 }, { t: 'crystal', x: 11, z: -13, c, n: 4 }],
    lights: [lt(0, 5, -4, c, 80, 34), lt(0, 6, 8, 0xffe0b0, 40, 30)], spawns: [], waves: [], portal: [0, -14.2], chests: [[11, 5]], loot: [], hazards: [],
    merchant: [7, -10.6, 0], offers: [[-9, -3], [-9, 3.5], [-3, -6.5]], objective: 'Negocie com o Ferreiro Errante', water: theme === 'jade' ? [[0, 0, 9]] : undefined,
  };
}
function recovery(id: string, theme: 'ash' | 'jade' | 'storm', accent: number): MapDef {
  const base = shop(id, theme, accent);
  return { ...base, kind: 'rec', merchant: undefined, offers: [], chests: [],
    objs: [...base.objs, { t: 'anvil', x: -8, z: 5, s: 1.6, light: true, c: 0xffa040, col: [2.2, 2.2, 2] }, br(8, 5, accent), { t: 'crystal', x: 0, z: -6, c: accent, n: 5, s: 1.3, light: true }],
    objective: 'Recupere vida e munição · Roleta da Forja à esquerda · Boss pelo portal' };
}
const ashboss: MapDef = {
  id: 'ashboss', theme: 'ash', kind: 'boss', b: { x0: -28, x1: 28, z0: -28, z1: 28 }, start: [0, 22, 0],
  blocks: [st(-24, -24, 8, 8, 6, 'wall'), st(24, -24, 8, 8, 6, 'wall'), st(-24, 24, 8, 8, 6, 'wall'), st(24, 24, 8, 8, 6, 'wall'), st(0, -25, 14, 5, 1.0), st(-18,0,10,14,2.4), st(18,0,10,14,2.4), st(0,20,16,8,1.6)], ramps: [rp(-11,0,5,7,1,0,2.4),rp(11,0,5,7,0,0,2.4),rp(0,14,7,5,2,0,1.6)], pits: [{x:-14,z:-16,w:10,d:8},{x:14,z:-16,w:10,d:8}], pitKind: 'lava',
  props: [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => pil(Math.cos(i * P / 4) * 15.5, Math.sin(i * P / 4) * 15.5, 1.8)), bar(-8, 8), bar(8, 8), bar(-8, -8, P / 2), bar(8, -8, P / 2), ban(-10, 27.2, P, 'banner_red', 3), ban(10, 27.2, P, 'banner_red', 3), ban(-27.2, 0, P / 2, 'banner_red', 3), ban(27.2, 0, -P / 2, 'banner_red', 3)],
  objs: [br(-18, 0, 0xf07837), br(18, 0, 0xf07837), br(0, 18, 0xf07837), br(0, -18, 0xf07837), { t: 'anvil', x: 0, z: -26, y: 1.0, s: 2 }],
  lights: [lt(0, 10, 0, 0xff8040, 150, 60), lt(0, 3, -24, 0xff5a1f, 90, 30, true)], spawns: [], waves: [], portal: [0, 0], chests: [], loot: [], hazards: [], boss: 'kargan', bossAt: [0, -12], objective: 'Derrote Kargan, o Forjador',
};

// ------------------ REGIÃO II ------------------
const jade1: MapDef = {
  // NOVO: pântano em terraços de água — ilhas ligadas por troncos/pontes,
  // rota alta seca x rota baixa envenenada.
  id: 'jade1', theme: 'jade', kind: 'arena', b: { x0: -40, x1: 40, z0: -40, z1: 36 }, start: [0, 30, 0],
  blocks: [st(0,30,18,10,2),st(-24,16,16,14,2.8),st(24,16,16,14,2.8),st(0,4,14,12,1.4),
    st(-26,-12,18,16,3.4),st(26,-12,18,16,3.4),st(0,-16,16,12,2),st(0,-34,24,10,2.4),
    st(-12,22,4,10,0.5,'plat',-0.4),st(12,22,4,10,0.5,'plat',-0.4),st(-13,-4,4,12,0.5,'plat',-0.4),st(13,-4,4,12,0.5,'plat',-0.4)],
  ramps: [rp(-14,20,7,7,1,2,2.8),rp(14,20,7,7,0,2,2.8),rp(0,12,7,6,2,1.4,2),rp(-17,-2,7,7,2,2.8,3.4),
    rp(17,-2,7,7,2,2.8,3.4),rp(0,-8,7,6,2,2,2.4),rp(0,-27,8,6,3,0,2.4)],
  pits: [{x:-24,z:2,w:14,d:10},{x:24,z:2,w:14,d:10},{x:0,z:-24,w:16,d:6}], pitKind: 'water',
  props: [pil(-24,12,2.4),pil(24,12,2.4),pil(-26,-16,2.6),pil(26,-16,2.6),crates(-20,20),barrels(20,20),bar(0,0),ruin(-32,-26),ruin(32,-26),ban(0,34.5,P,'banner_green',4)],
  objs: [br(-6,30,0x87af52),br(6,30,0x87af52),{t:'crystal',x:0,z:-34,c:0x68e0b0,n:6,s:1.6,light:true},{t:'statue',x:-34,z:28,col:[2.2,2.2,5]},{t:'statue',x:34,z:28,col:[2.2,2.2,5]}],
  lights: [lt(0,9,10,0xb6e0c8,90,44),lt(0,8,-30,0x68e0b0,90,36)],
  spawns: [[-24,16],[24,16],[0,4],[-26,-12],[26,-12],[0,-16],[-34,0],[34,0]],
  waves: [[[['sentinela', 2], ['guardiao', 2]], [['sentinela', 2], ['pantaneiro', 2], ['guardiao', 1]]], [[['xama', 1], ['sentinela', 2], ['pantaneiro', 2]], [['xama', 1], ['guardiao', 3], ['sentinela', 1]]], [[['xama', 2], ['guardiao', 3], ['sentinela', 1]], [['xama', 2], ['sentinela', 3], ['pantaneiro', 2]]]],
  portal: [0, -34], chests: [[-34, -18], [34, -18]], loot: [[0, 4]],
  hazards: [hz(-24,2,4.5,'pool','poison',0,6),hz(24,2,4.5,'pool','poison',0,6)],
  objective: 'Cruze os terraços do pântano — a rota baixa envenena',
};
const jade2: MapDef = {
  // NOVO: templo afundado — cruz de pontes sobre lago, torres nos
  // quadrantes, centro elevado com altar.
  id: 'jade2', theme: 'jade', kind: 'arena', b: { x0: -38, x1: 38, z0: -38, z1: 38 }, start: [0, 32, 0],
  blocks: [st(0,32,18,10,2),st(0,0,16,16,3),st(-26,22,16,14,4),st(26,22,16,14,4),
    st(-26,-22,16,14,4),st(26,-22,16,14,4),st(0,-32,20,10,2.6),
    st(0,16,6,14,0.8,'plat',-0.4),st(0,-16,6,14,0.8,'plat',-0.4),st(-14,0,12,6,0.8,'plat',-0.4),st(14,0,12,6,0.8,'plat',-0.4)],
  ramps: [rp(-14,26,8,7,1,2,4),rp(14,26,8,7,0,2,4),rp(0,10,7,6,2,0.8,3),rp(-18,-14,8,7,2,4,4),
    rp(18,-14,8,7,2,4,4),rp(0,-26,8,6,3,2.6,3)],
  pits: [{x:-16,z:12,w:14,d:12},{x:16,z:12,w:14,d:12},{x:-16,z:-12,w:14,d:12},{x:16,z:-12,w:14,d:12}], pitKind: 'water',
  props: [pil(-26,18,2.6),pil(26,18,2.6),pil(-26,-26,2.6),pil(26,-26,2.6),crates(-30,30),barrels(30,30),bar(0,6),ruin(-34,0),ruin(34,0),ban(0,36.5,P,'banner_green',4)],
  objs: [{t:'altar',x:0,z:0,y:3,c:0x87af52,s:1.2,col:[3.4,3.4,2]},{t:'statue',x:-34,z:-34,col:[2.2,2.2,5]},{t:'statue',x:34,z:-34,col:[2.2,2.2,5]},{t:'crystal',x:0,z:-32,c:0x68e0b0,n:6,s:1.6,light:true}],
  lights: [lt(0,10,0,0xb0ff90,110,46),lt(0,9,30,0xb6e0c8,80,34)],
  spawns: [[-26,22],[26,22],[-26,-22],[26,-22],[0,0],[-34,0],[34,0],[0,-28]],
  waves: [[[['xama', 2], ['guardiao', 2]], [['xama', 1], ['guardiao', 2], ['pantaneiro', 2]]], [[['sentinela', 2], ['pantaneiro', 3], ['xama', 1]], [['sentinela', 3], ['guardiao', 2], ['xama', 1]]], [[['colosso', 1], ['xama', 2], ['sentinela', 1]], [['colosso', 1], ['xama', 1], ['pantaneiro', 3]]]],
  portal: [0, -32], chests: [[-34, 30], [34, 30]], loot: [[0, 16]],
  hazards: [hz(-16,12,4,'pool','poison',0,6),hz(16,-12,4,'pool','poison',0,6)],
  objective: 'Tome as torres e o altar central',
};
const jadeboss: MapDef = {
  id: 'jadeboss', theme: 'jade', kind: 'boss', b: { x0: -30, x1: 30, z0: -30, z1: 30 }, start: [0, 24, 0],
  blocks: [st(22, 22, 10, 10, 2.2), st(-22, 22, 10, 10, 2.2), st(22, -22, 10, 10, 2.2), st(-22, -22, 10, 10, 2.2), st(0,0,14,14,1.4), st(0,24,14,8,1.8), st(0,-24,14,8,1.8)],
  ramps: [rp(14.5, 22, 5, 6, 0, 0, 2.2), rp(-14.5, 22, 5, 6, 1, 0, 2.2), rp(14.5, -22, 5, 6, 0, 0, 2.2), rp(-14.5, -22, 5, 6, 1, 0, 2.2)], pits: [], water: [[0, 0, 12]],
  props: [ban(-10, 29.2, P, 'banner_green', 3), ban(10, 29.2, P, 'banner_green', 3), ruin(-8, 10), ruin(8, -10)],
  objs: [...[0, 1, 2, 3, 4, 5].map((i): ObjDef => ({ t: 'statue', x: Math.cos(i * P / 3 + 0.5) * 17, z: Math.sin(i * P / 3 + 0.5) * 17, col: [2.2, 2.2, 5] })), { t: 'crystal', x: -26, z: 0, c: 0x87af52, n: 7, s: 1.8, light: true }, { t: 'crystal', x: 26, z: 0, c: 0x87af52, n: 7, s: 1.8, light: true }, { t: 'crystal', x: 0, z: -27, c: 0x68e0b0, n: 7, s: 1.8, light: true }],
  lights: [lt(0, 12, 0, 0xc0ffb0, 70, 60)], spawns: [], waves: [], portal: [0, 0], chests: [], loot: [], hazards: [], boss: 'vyra', bossAt: [0, -14], objective: 'Derrote Vyra, a Serpente de Jade',
};

// ------------------ REGIÃO III ------------------
const storm1: MapDef = {
  // NOVO: torre espiral — sobe girando por plataformas externas até o
  // topo; queda é vazio, atalhos pelo centro exposto aos raios.
  id: 'storm1', theme: 'storm', kind: 'arena', b: { x0: -34, x1: 34, z0: -40, z1: 36 }, start: [0, 30, 0],
  blocks: [st(0,30,20,10,1),st(-24,18,14,14,2.4),st(-26,-4,14,16,4),st(-16,-24,16,14,5.6),
    st(6,-28,18,14,7),st(24,-12,14,16,5.6),st(24,12,14,14,4),st(0,-2,12,12,3),
    st(0,-38,20,8,7.6),st(-8,10,10,8,1.8)],
  ramps: [rp(-14,22,8,7,1,1,2.4),rp(-25,6,7,8,2,2.4,4),rp(-21,-15,8,7,2,4,5.6),rp(-5,-26,8,7,1,5.6,7),
    rp(16,-20,8,7,2,5.6,7),rp(24,0,7,8,2,4,5.6),rp(14,16,8,7,0,1,4),rp(0,6,7,7,2,1.8,3),rp(0,-33,8,5,3,7,7.6)],
  pits: [{x:-30,z:30,w:8,d:12},{x:30,z:30,w:8,d:12},{x:0,z:18,w:14,d:8}], pitKind: 'void',
  props: [pil(-24,14,2.4),pil(24,8,2.4),pil(6,-30,2.6),crates(-20,22),bar(0,-6),bar(-16,-20,P/2),ruin(28,24),ban(0,34.5,P,'banner_blue',3.5)],
  objs: [{t:'tesla',x:-26,z:-4,c:0x68c6db,light:true,col:[2,2,6]},{t:'tesla',x:24,z:-12,c:0x68c6db,light:true,col:[2,2,6]},{t:'crystal',x:0,z:-38,y:7.6,c:0x68c6db,n:6,s:1.6,light:true},br(-6,30,0x68c6db),br(6,30,0x68c6db)],
  lights: [lt(0,14,-10,0x9fe4ff,140,52),lt(0,10,28,0x68c6db,80,36)],
  spawns: [[-24,18],[-26,-4],[-16,-24],[6,-28],[24,-12],[24,12],[0,-2],[0,-34]],
  waves: [[[['vigia', 2], ['pararraios', 2]], [['vigia', 1], ['pararraios', 2], ['guardiao', 2]]], [[['guardiao', 3], ['vigia', 1], ['corredor', 2]], [['sentinela', 2], ['vigia', 2], ['corredor', 2]]], [[['colosso', 1], ['corredor', 2], ['sentinela', 2]], [['colosso', 1], ['vigia', 2], ['pararraios', 2]]]],
  portal: [0, -38], chests: [[-30, -30], [30, 20]], loot: [[0, -2]],
  hazards: [hz(0,-2,2.6,'strike','elec',0,24,6),hz(6,-28,2.6,'strike','elec',2,24,6)],
  objective: 'Suba a torre espiral até o portal no topo',
};
const storm2: MapDef = {
  // NOVO: reator em camadas — anel externo alto, fosso de energia,
  // nucleo central baixo; descer e subir vira decisao.
  id: 'storm2', theme: 'storm', kind: 'arena', b: { x0: -38, x1: 38, z0: -38, z1: 38 }, start: [0, 33, 0],
  blocks: [st(0,33,20,9,3),st(-27,22,16,14,4),st(27,22,16,14,4),st(-30,-2,14,20,5),st(30,-2,14,20,5),
    st(-20,-27,18,14,4),st(20,-27,18,14,4),st(0,-33,20,9,3.4),st(0,0,16,16,1.2),
    st(0,17,6,12,0.6,'plat',-0.4),st(0,-17,6,12,0.6,'plat',-0.4),st(-17,0,12,6,0.6,'plat',-0.4),st(17,0,12,6,0.6,'plat',-0.4)],
  ramps: [rp(-15,28,8,7,1,3,4),rp(15,28,8,7,0,3,4),rp(-29,10,7,8,2,4,5),rp(29,10,7,8,2,4,5),
    rp(-25,-16,8,7,2,4,5),rp(25,-16,8,7,2,4,5),rp(0,-27,8,6,3,3.4,4)],
  pits: [{x:-14,z:14,w:12,d:12},{x:14,z:14,w:12,d:12},{x:-14,z:-14,w:12,d:12},{x:14,z:-14,w:12,d:12}], pitKind: 'void',
  props: [pil(-27,18,2.6),pil(27,18,2.6),pil(-30,-10,2.6),pil(30,-10,2.6),crates(-22,30),box(22,30),bar(0,8),ruin(-34,-32),ruin(34,-32),ban(0,37,P,'banner_blue',5)],
  objs: [{t:'engine',x:0,z:0,y:1.2,c:0x68c6db,s:1.2,light:true,col:[9,9,9]},{t:'tesla',x:-30,z:-2,c:0x68c6db,light:true,col:[2,2,6]},{t:'tesla',x:30,z:-2,c:0x68c6db,light:true,col:[2,2,6]},{t:'crystal',x:0,z:-33,c:0x68c6db,n:6,s:1.6,light:true}],
  lights: [lt(0,12,0,0x68c6db,170,50,true),lt(0,10,32,0x9fe4ff,80,34)],
  spawns: [[-27,22],[27,22],[-30,-2],[30,-2],[-20,-27],[20,-27],[0,0],[0,-30]],
  waves: [[[['vigia', 2], ['guardiao', 3]], [['vigia', 2], ['corredor', 3], ['pararraios', 1]]], [[['vigia', 1], ['pararraios', 2], ['guardiao', 2]], [['colosso', 1], ['vigia', 1], ['corredor', 2]]], [[['colosso', 1], ['vigia', 2], ['pararraios', 2]], [['colosso', 2], ['vigia', 1], ['guardiao', 2]]]],
  portal: [0, -33], chests: [[-34, 32], [34, 32]], loot: [[0, 17]],
  hazards: [hz(0,0,2.6,'strike','elec',0,24,6),hz(-27,22,2.6,'strike','elec',2,24,6),hz(27,22,2.6,'strike','elec',4,24,6)],
  objective: 'Controle o anel e o nucleo do reator',
};
const stormboss: MapDef = {
  id: 'stormboss', theme: 'storm', kind: 'boss', b: { x0: -30, x1: 30, z0: -30, z1: 30 }, start: [0, 17, 0],
  blocks: [st(16, 16, 8, 8, 2.4), st(-16, 16, 8, 8, 2.4), st(16, -16, 8, 8, 2.4), st(-16, -16, 8, 8, 2.4), st(0,18,14,7,1.4), st(0,-18,14,7,1.4), st(-19,0,7,14,1.8), st(19,0,7,14,1.8)],
  ramps: [rp(11, 16, 4, 6, 0, 0, 1.6), rp(-11, 16, 4, 6, 1, 0, 1.6), rp(11, -16, 4, 6, 0, 0, 1.6), rp(-11, -16, 4, 6, 1, 0, 1.6)],
  pits: [{ x: 0, z: -25.5, w: 60, d: 9 }, { x: 0, z: 25.5, w: 60, d: 9 }, { x: -25.5, z: 0, w: 9, d: 42 }, { x: 25.5, z: 0, w: 9, d: 42 }], pitKind: 'void', props: [],
  objs: [{ t: 'tesla', x: -10, z: -10, c: 0x68c6db, light: true, col: [2, 2, 6] }, { t: 'tesla', x: 10, z: -10, c: 0x68c6db, col: [2, 2, 6] }, { t: 'tesla', x: -10, z: 10, c: 0x68c6db, col: [2, 2, 6] }, { t: 'tesla', x: 10, z: 10, c: 0x68c6db, light: true, col: [2, 2, 6] }],
  lights: [lt(0, 10, 0, 0x9fe4ff, 120, 60)], spawns: [], waves: [], portal: [0, 0], chests: [], loot: [], hazards: [], boss: 'aetherion', bossAt: [0, -4], objective: 'Destrua Aetherion, o Núcleo Partido',
};


// ------------------ FORJA DAS COMPORTAS (arena de teste, planta fixa) ------------------
// Fora da sequência da campanha (STAGES): não altera saves nem o co-op.
// Blocos plataforma/parede/caixa vêm da planta; fornalha, comportas, pilares
// e o portão da saída são construídos em forja.ts (buildForja).
const forja: MapDef = {
  id: 'forja', theme: 'ash', kind: 'teste',
  b: { x0: -19, x1: 19, z0: -24, z1: 24 }, start: [0, 20, 0],
  blocks: FORJA_BOXES
    .filter(bx => bx.kind === 'plataforma' || bx.kind === 'parede' || bx.kind === 'caixa')
    .map(bx => st(bx.x, bx.z, bx.w, bx.d, bx.y1, bx.kind === 'parede' ? 'wall' : 'plat', bx.y0)),
  ramps: FORJA_RAMPS.map(r => rp(r.x, r.z, r.w, r.d, r.dir, r.y0, r.y1)),
  pits: [],
  props: [crates(-16.5, 19), barrels(16.5, 18), kegs(-8, 21.5), box(11, 20),
    ban(-6, 23.2, P), ban(6, 23.2, P), ban(-12, -23.2, 0, 'banner_triple_red', 4), ban(12, -23.2, 0, 'banner_triple_red', 4),
    { ...crates(-15, -11), y: FORJA_GALLERY_Y }, { ...barrels(10.5, -16.8), y: FORJA_GALLERY_Y }],
  objs: [br(-5.5, 14, 0xffa34f), br(5.5, 14, 0xffa34f), br(-14.5, 2, 0xff8d33),
    { ...br(-11, -16.75, 0xffa34f, false), y: FORJA_GALLERY_Y },
    { t: 'anvil', x: -8.5, z: 7.5, s: 1.2 }, { t: 'crystal', x: 16.5, z: -12, c: 0xff8532, s: 1.4, n: 5, col: [2.4, 2.4, 3.4] }],
  lights: [lt(0, 4.5, 7, 0xff9a4a, 120, 30, true), lt(0, 7, -13, 0xffb36b, 110, 36),
    lt(-13, 6.5, -6, 0xffc98a, 70, 28), lt(13, 5, 2, 0xff9a4a, 70, 26), lt(0, 5, -20.5, 0xffd9a0, 60, 22)],
  spawns: [[FORJA_VIGIA.x, FORJA_VIGIA.z]], waves: [], portal: [0, -21.5], chests: [], loot: [], hazards: [],
  objective: 'Derrote o Vigia da Comporta — rota alta à esquerda, rota baixa à direita',
};
export const MAPS: Record<string, MapDef> = { forja, sanct, ash1, ash2, ashshop: shop('ashshop', 'ash', 0xf07837), ashrec: recovery('ashrec', 'ash', 0xf07837), ashboss, jade1, jade2, jadeshop: shop('jadeshop', 'jade', 0x87af52), jaderec: recovery('jaderec', 'jade', 0x87af52), jadeboss, storm1, storm2, stormshop: shop('stormshop', 'storm', 0x68c6db), stormrec: recovery('stormrec', 'storm', 0x68c6db), stormboss };

// ------------------ Construtor ------------------
const rampBlocks = (r: Ramp): BlockDef[] => {
  const n = Math.max(3, Math.round((r.y1 - r.y0) / 0.35)); const out: BlockDef[] = [];
  const along = r.dir < 2 ? r.w : r.d;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, y1 = r.y0 + (r.y1 - r.y0) * (i + 1) / n; const len = along / n; const off = (t0 + 0.5 / n) * along - along / 2; const sg = r.dir === 0 || r.dir === 2 ? 1 : -1;
    const x = r.dir < 2 ? r.x + off * sg : r.x, z = r.dir < 2 ? r.z : r.z + off * sg;
    out.push({ x, z, w: r.dir < 2 ? len : r.w, d: r.dir < 2 ? r.d : len, y0: Math.min(r.y0, y1 - 0.4), y1, trim: false, style: 'plat' });
  }
  return out;
};

export const springs=(id:string)=>id==='ash1'?[{x:-9.4,z:-6},{x:10.4,z:-3}]:id==='ash2'?[{x:-16.6,z:0},{x:16.6,z:0}]:[];
export function buildMap(def: MapDef): MapInst {
  // Rotas opcionais sem mudar os IDs persistidos.
  def={...def,blocks:[...def.blocks],ramps:[...def.ramps],props:[...def.props],lights:[...def.lights]};
  if(def.id==='ashshop') extendSecretShop(def);
  if(def.id==='jade1'){
    def.ramps.push(rp(0,8.5,5,5,3,0,2));
    def.props.push({...bar(-7,-10),y:2},{...bar(7,-10),y:2});
  }
  if(def.id==='jade2'){
    for(const side of [-1,1]) def.blocks.push(st(side*15,side*14,4,13,0,'plat',-.55));
  }
  if(def.id==='storm1'){
    def.ramps.push(rp(-5.5,4,5,6,2,0,3.2),rp(5.5,-36,5,6,2,0,3.2));
  }
  if(def.id==='storm2'){
    def.ramps.push(rp(-12.5,-21,5,5,1,0,2.8),rp(12.5,21,5,5,0,0,2.8));
  }
  const th = THEMES[def.theme]; const group = new THREE.Group(); const col = new Collision(); const nav = new NavGrid(); const anim: Array<(t: number, dt: number) => void> = [];
  const emitters: Emitter[] = []; const lightList: MapInst['lights'] = []; const b = def.b;
  // sol + hemisfério
  const sun = new THREE.DirectionalLight(th.sun, th.sunI); sun.position.set(-40, 70, -30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.00018; sun.shadow.normalBias = 0.035;
  const sc = sun.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 220; group.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiI); group.add(hemi);
  group.add(D.skyDome(th));
  const north=b.z0,edge=b.x1;
  const jade=def.theme==='jade', storm=def.theme==='storm';
  const skyline=jade?'building_church_green':storm?'building_tower_A_blue':'building_castle_red';
  group.add(landmark(skyline,5,north-24,storm?47:35,-4,-.38));
  for(const sign of [-1,1]){
    group.add(landmark(jade?'mountain_B_grass_trees':'building_tower_A_blue',sign*(edge+10),north-7,sign<0?29:23,-3,sign*.34));
    if(!storm) group.add(landmark('trees_A_large',sign*(edge+23),-5,11,-2));
  }
  if(def.id==='sanct'||jade) for(const sign of [-1,1]){
    const x=sign*(edge-2),z=def.id==='sanct'?-7:1;
    group.add(landmark('tree_single_A',x,z,5,0,sign));
    col.add({x,z,w:1.4,d:1.4,y0:0,y1:6});
  }

  // blocos
  const visBlocks: BlockDef[] = [];
  for (const bl of def.blocks) { col.add({ x: bl.x, z: bl.z, w: bl.w, d: bl.d, y0: bl.y0, y1: bl.y1, walk: bl.style !== 'wall' }); visBlocks.push(bl); }
  for (const r of def.ramps) { col.addRamp(r); visBlocks.push(...rampBlocks(r)); }
  group.add(buildBlocks(visBlocks, th));
  col.pits = def.pits;
  // perímetro (colisão)
  const W = b.x1 - b.x0, Hh = b.z1 - b.z0, T = 4;
  col.add({ x: (b.x0 + b.x1) / 2, z: b.z0 - T / 2, w: W + T * 2, d: T, y0: -50, y1: 60 }); col.add({ x: (b.x0 + b.x1) / 2, z: b.z1 + T / 2, w: W + T * 2, d: T, y0: -50, y1: 60 });
  col.add({ x: b.x0 - T / 2, z: (b.z0 + b.z1) / 2, w: T, d: Hh, y0: -50, y1: 60 }); col.add({ x: b.x1 + T / 2, z: (b.z0 + b.z1) / 2, w: T, d: Hh, y0: -50, y1: 60 });
  // perímetro (visual modular, escala monumental)
  const S = 2.4, tile = 4 * S, geoms: THREE.BufferGeometry[] = []; const names = ['wall', 'wall_arched', 'wall_pillar', 'wall_broken', 'wall_archedwindow_gated', 'wall_window_open', 'wall_cracked', 'wall_gated'];
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc3 = new THREE.Vector3();
  const place = (m: string, x: number, y: number, z: number, ry: number, s: number) => { q.setFromEuler(e.set(0, ry, 0)); M.compose(v.set(x, y, z), q, sc3.set(s, s, s)); geoms.push(...propGeoms(m, M.clone())); };
  const side = (len: number, fn: (t: number) => [number, number], ry: number, seed: number) => {
    const n = Math.ceil(len / tile); const step = len / n;
    for (let i = 0; i < n; i++) { const [x, z] = fn((i + 0.5) * step); const k = (i * 7 + seed) % names.length; place(i % 3 === 2 ? 'wall_pillar' : names[k], x, 0, z, ry, step / 4); }
  };
  const th0 = 0.6 * S;
  side(W + 2, t => [b.x0 - 1 + t, b.z0 - th0 * 0.5 + 0.1], 0, 0); side(W + 2, t => [b.x0 - 1 + t, b.z1 + th0 * 0.5 - 0.1], P, 3);
  side(Hh + 2, t => [b.x0 - th0 * 0.5 + 0.1, b.z0 - 1 + t], P / 2, 5); side(Hh + 2, t => [b.x1 + th0 * 0.5 - 0.1, b.z0 - 1 + t], -P / 2, 2);
  for (const [cx, cz] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) place('pillar_decorated', cx, 0, cz, 0, 2.8);
  // props
  for (const p of def.props) {
    const s = p.s ?? 1; q.setFromEuler(e.set(0, p.ry ?? 0, 0)); M.compose(v.set(p.x, p.y ?? 0, p.z), q, sc3.set(s, s, s));
    if (!((def.id === 'sanct' || def.id === 'ash1') && p.m === 'pillar_decorated')) geoms.push(...propGeoms(p.m, M.clone()));
    if (p.col) col.add({ x: p.x, z: p.z, w: p.col[0], d: p.col[1], y0: 0, y1: (p.y ?? 0) + p.col[2] });
  }
  const pm = mergeProps(geoms, th.tintProp); if (pm) group.add(pm);
  // objetos autorais
  for (const o of def.objs) {
    let g: THREE.Object3D | null = null; const col0 = o.c ?? th.accent;
    switch (o.t) {
      case 'brazier': g = D.brazier(col0); emitters.push({ x: o.x, y: 1.9 * (o.s ?? 1), z: o.z, kind: 'flame', color: col0, rate: 14, r: 0.35 }); break;
      case 'crystal': g = D.crystalCluster(col0, o.n ?? 5, o.s ?? 1, Math.floor(o.x * 3 + o.z)); emitters.push({ x: o.x, y: 1.5, z: o.z, kind: 'spore', color: col0, rate: 2, r: 1.2 }); break;
      case 'anvil': g = D.anvil(o.s ?? 1); break;
      case 'tree': g = D.tree(Math.floor(o.x + o.z * 3), def.theme === 'jade'); break;
      case 'statue': g = D.statue(Math.floor(o.x * 7 + o.z)); break;
      case 'tesla': g = D.teslaPylon(col0); emitters.push({ x: o.x, y: 5.7, z: o.z, kind: 'spark', color: col0, rate: 6, r: 0.6 }); break;
      case 'engine': g = D.engine(col0); emitters.push({ x: o.x, y: 8.6, z: o.z, kind: 'spark', color: col0, rate: 14, r: 1.6 }); break;
      case 'altar': { g = D.altar(); g.traverse(c => { const m = c as THREE.Mesh; if (m.name === 'core') { (m.material as THREE.MeshToonMaterial).emissive.setHex(col0); (m.material as THREE.MeshToonMaterial).color.setHex(col0); anim.push((t) => { m.rotation.y = t * 1.2; m.position.y = 1.9 + Math.sin(t * 2) * 0.08; }); } }); break; }
      case 'banner': g = D.banner(col0); break;
      case 'pedestal': g = D.pedestal(col0); break;
    }
    if (!g) continue; g.position.set(o.x, o.y ?? 0, o.z); g.rotation.y = o.ry ?? 0; if (o.t !== 'anvil' && o.s && o.t !== 'crystal' && o.t !== 'brazier') g.scale.setScalar(o.s);
    if (o.t === 'brazier' && o.s) g.scale.setScalar(o.s);
    group.add(g); if (o.col) col.add({ x: o.x, z: o.z, w: o.col[0], d: o.col[1], y0: 0, y1: (o.y ?? 0) + o.col[2] });
    if (o.t === 'tesla' || o.t === 'engine') g.traverse(c => { if (c.name === 'orb' || c.name === 'core') anim.push((t) => { c.rotation.y = t; c.rotation.x = t * 0.7; }); });
    if (o.light) def.lights.push({ x: o.x, y: (o.y ?? 0) + (o.t === 'brazier' ? 2.6 : 5), z: o.z, c: col0, i: o.t === 'engine' ? 120 : 60, d: 26, flick: o.t === 'brazier' });
  }
  // luzes (até 9 reais)
  def.lights.slice(0, 9).forEach((l, i) => { const pl = new THREE.PointLight(l.c, l.i * .75, l.d, 1.85); pl.position.set(l.x, l.y, l.z); group.add(pl); lightList.push({ l: pl, base: l.i * .75, flick: !!l.flick, ph: i * 1.7 }); });
  // piso (com buracos para poços) + poços
  const shape = new THREE.Shape(); const m = 10; shape.moveTo(b.x0 - m, b.z0 - m); shape.lineTo(b.x1 + m, b.z0 - m); shape.lineTo(b.x1 + m, b.z1 + m); shape.lineTo(b.x0 - m, b.z1 + m); shape.closePath();
  for (const p of def.pits) { const h = new THREE.Path(); h.moveTo(p.x - p.w / 2, p.z - p.d / 2); h.lineTo(p.x - p.w / 2, p.z + p.d / 2); h.lineTo(p.x + p.w / 2, p.z + p.d / 2); h.lineTo(p.x + p.w / 2, p.z - p.d / 2); h.closePath(); shape.holes.push(h); }
  const fg = new THREE.ShapeGeometry(shape); const pos = fg.attributes.position as THREE.BufferAttribute; const uv = fg.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getY(i); pos.setXYZ(i, x, 0, z); uv.setXY(i, x / 4, z / 4); }
  fg.computeVertexNormals(); fg.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  // inversão de winding: ShapeGeometry em XY → após troca y↔z a face aponta para baixo; corrigimos o índice
  const idx = fg.index!; for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
  const floor = new THREE.Mesh(fg, new THREE.MeshToonMaterial({ map: floorTex(th), gradientMap: D.toon(0).gradientMap })); floor.receiveShadow = true; group.add(floor);
  if (def.pits.length) {
    const kind = def.pitKind || 'lava';
    const tex = kind === 'lava' ? D.lavaTex('#a8300f', '#ffb347') : kind === 'water' ? D.lavaTex('#0f4a45', '#58d8b0') : D.lavaTex('#06090d', '#1b2c3a');
    for (const p of def.pits) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(p.w, 3.2, p.d), new THREE.MeshToonMaterial({ map: wallTex(th), side: THREE.BackSide, gradientMap: D.toon(0).gradientMap, color: 0x888888 }));
      const wu = wall.geometry.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < wu.count; i++) wu.setXY(i, wu.getX(i) * Math.max(p.w, p.d) / 4, wu.getY(i) * 0.8);
      wall.position.set(p.x, -1.6, p.z); group.add(wall);
      const t2 = tex.clone(); t2.needsUpdate = true; t2.repeat.set(p.w / 6, p.d / 6);
      const surf = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t2, color: kind === 'void' ? 0x445566 : 0xffffff })); surf.position.set(p.x, kind === 'void' ? -3 : -2.5, p.z); group.add(surf);
      anim.push((t) => { t2.offset.set(t * 0.02, t * 0.03); });
      if (kind === 'lava') emitters.push({ x: p.x, y: -2.2, z: p.z, kind: 'ember', color: 0xff7a30, rate: Math.min(18, p.w * p.d / 14), r: Math.min(p.w, p.d) / 2 });
      if (kind === 'void') emitters.push({ x: p.x, y: -2, z: p.z, kind: 'mist', color: 0x7ea0b8, rate: 4, r: Math.min(p.w, p.d) / 2 });
    }
  }
  // água rasa decorativa
  for (const [wx, wz, wr] of def.water || []) {
    const wm = new THREE.Mesh(new THREE.CircleGeometry(wr, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: D.lavaTex('#1d6a66', '#7ae8c8'), transparent: true, opacity: 0.62, depthWrite: false }));
    wm.position.set(wx, 0.05, wz); const mp = (wm.material as THREE.MeshBasicMaterial).map!; mp.repeat.set(wr / 3, wr / 3); group.add(wm); anim.push((t) => { mp.offset.set(t * 0.015, t * 0.01); });
    emitters.push({ x: wx, y: 0.3, z: wz, kind: 'mist', color: 0xbfe8d8, rate: 3, r: wr * 0.8 });
  }
  // sigilo no chão (marco visual) + marcações dos hazards
  const sig = (x: number, z: number, r: number, color: string, v = 0, y = 0.03) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sigilTexLazy(color, v), transparent: true, depthWrite: false, opacity: 0.85, blending: THREE.AdditiveBlending })); s.position.set(x, y, z); group.add(s); return s; };
  if(def.id==='ash1'||def.id==='ash2'){
    const first=def.id==='ash1',z=first?-5:0,y=first?8:10;
    const halo=sig(0,z,first?5.5:6,'#ffae46',1,y);
    halo.rotation.x=Math.PI/2; (halo.material as THREE.MeshBasicMaterial).opacity=.76;
    anim.push(t=>{halo.rotation.y=t*.18});
    if(first){
      const shard=D.crystalCluster(0xff7837,5,1.6,8);group.add(shard);
      anim.push(t=>{shard.position.set(0,6.2+.32*Math.sin(t*2),z);shard.rotation.y=t*.6});
    }
    for(const pad of springs(def.id)){
      sig(pad.x,pad.z,2,'#43efff',1,.06);
      emitters.push({x:pad.x,y:.15,z:pad.z,kind:'spark',color:0x5cefff,rate:16,r:1.5});
    }
  }
  const accent = '#' + new THREE.Color(th.accent).getHexString();
  if (def.kind === 'boss') sig(def.id === 'stormboss' ? 0 : 0, 0, def.id === 'stormboss' ? 17 : 14, accent, 1); else if (def.kind === 'arena' && def.id !== 'ash1' && def.id !== 'ash2' && def.id !== 'jade2') sig((b.x0 + b.x1) / 2, -4, 9, accent, 0);
  if (def.kind === 'shop') sig(0, 0, 7, accent, 0);
  for (const h of def.hazards) { const s = sig(h.x, h.z, h.r * 1.25, '#' + new THREE.Color(h.el ? ({ fire: 0xf07837, elec: 0x68c6db, poison: 0x87af52 } as Record<string, number>)[h.el] : 0xffffff).getHexString(), 0, 0.06 + col.groundAt(h.x, h.z, 0.3, 20, 0)); (s.material as THREE.MeshBasicMaterial).opacity = h.kind === 'pool' ? 0.45 : 0.55; }
  // portal
  const portal = D.portal(th.accent); const pg = col.groundAt(def.portal[0], def.portal[1], 0.5, 30, 0.5); portal.group.position.set(def.portal[0], pg, def.portal[1]);
  portal.group.rotation.y = def.id === 'sanct' || def.kind === 'shop' || def.id === 'ash1' || def.id.startsWith('storm1') ? 0 : (def.id === 'ash2' || def.id === 'jade1' || def.id === 'jade2' || def.id === 'storm2') ? 0 : 0;
  group.add(portal.group); if (def.kind === 'boss') portal.group.visible = false;
  anim.push((t) => portal.update(t));
  // Forja das Comportas: fornalha, comportas, pilares e portão (colisão própria)
  const forjaArena = def.id === 'forja' ? buildForja(group, col, anim, emitters) : undefined;
  const secretForge = def.id === 'ashshop' ? buildSecretShop(group, col, anim) : undefined;
  if(def.id==='ash1'){
    const bridge=new THREE.Group(); bridge.name='Passadiço dos rebites';
    const iron=new THREE.MeshStandardMaterial({color:0x46342e,roughness:.66,metalness:.35});
    const bronze=new THREE.MeshStandardMaterial({color:0xc38c55,roughness:.49,metalness:.42});
    const glow=new THREE.MeshBasicMaterial({color:0xffba69});
    for(const side of [-1,1]){
      const z=11+side*1.60;
      const rim=new THREE.Mesh(new THREE.BoxGeometry(6.2,.16,.13),iron);
      rim.position.set(8,.55,z);bridge.add(rim);
      const strip=new THREE.Mesh(new THREE.BoxGeometry(5.75,.037,.039),glow);
      strip.position.set(8,.662,z);bridge.add(strip);
      const bolts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.10,.10,.04,8),bronze,10);
      for(let i=0;i<10;i++)bolts.setMatrixAt(i,new THREE.Matrix4().makeTranslation(5.17+i*.62,.651,z));
      bridge.add(bolts);
    }
    group.add(bridge);
  }
  // paisagem distante
  backdrop(group, def, th, anim, emitters);
  nav.build(col, b);
  const sunTarget = sun.target; void sunTarget;
  const groundY = (x: number, z: number) => col.groundAt(x, z, 0.3, 30, 0.6);
  if (def.id === 'sanct' || def.id === 'ash1') {
    const art = earlyArt(def.id === 'ash1', groundY, def.props.filter(p => p.m === 'pillar_decorated'));
    group.add(art.group); hemi.intensity *= art.hemi * .97; sun.intensity *= art.exposure * 1.015;
    art.group.traverse(object => {
      const mesh = object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (!mesh.isMesh) return;
      if (object.name === 'early-art-bronze' || object.name === 'early-art-gold') {
        mesh.material.roughness = .63; mesh.material.metalness = .32;
      }
      if (object.name === 'early-art-warm' || object.name === 'early-art-cool') mesh.material.emissiveIntensity *= .83;
    });
    for (const light of lightList) if (light.flick) { light.base *= .91; light.l.intensity = light.base; }
  }
  return { def, group, col, nav, lights: lightList, portal, forja: forjaArena, secretForge, anim, emitters, theme: th, groundY, sun, hemi };
}
import { sigilTex } from './assets';
const sigilTexLazy = (c: string, v: number) => sigilTex(c, v);

function backdrop(group: THREE.Group, def: MapDef, th: Theme, anim: Array<(t: number, dt: number) => void>, emitters: Emitter[]) {
  const fogc = new THREE.Color(th.fog);
  const mt = (k: number) => '#' + fogc.clone().lerp(new THREE.Color(0x000000), k).getHexString();
  group.add(D.mountains(parseInt(mt(0.15).slice(1), 16), 230, 9, 38, 68, 4)); group.add(D.mountains(parseInt(mt(0.4).slice(1), 16), 170, 12, 22, 47, 9));
  const cx = (def.b.x0 + def.b.x1) / 2, cz = (def.b.z0 + def.b.z1) / 2;
  if (def.theme === 'ash' || def.theme === 'sanct') {
    const vol = new THREE.Mesh(new THREE.ConeGeometry(70, 110, 14, 1, true), new THREE.MeshToonMaterial({ color: 0x2a1f1d, gradientMap: D.toon(0).gradientMap, side: THREE.DoubleSide })); vol.position.set(cx - 120, 30, cz - 170); group.add(vol);
    const glow = D.glowSprite(0xff6a2a, 120, 0.7); glow.position.set(cx - 120, 84, cz - 170); group.add(glow); emitters.push({ x: cx - 120, y: 90, z: cz - 170, kind: 'mist', color: 0x3a2a26, rate: 2, r: 8 });
  } else if (def.theme === 'jade') {
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2 + 0.2, r = 70 + (i % 3) * 14; const t = D.tree(i + 3, true); t.position.set(cx + Math.cos(a) * r, -2, cz + Math.sin(a) * r * 0.9); t.scale.setScalar(2.2 + (i % 4) * 0.5); group.add(t); }
  } else {
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = 120 + (i % 3) * 30; const isl = new THREE.Mesh(new THREE.DodecahedronGeometry(10 + (i % 4) * 6, 0), new THREE.MeshToonMaterial({ color: 0x2c363d, gradientMap: D.toon(0).gradientMap })); isl.scale.y = 0.6; isl.position.set(cx + Math.cos(a) * r, 15 + (i % 5) * 12, cz + Math.sin(a) * r); group.add(isl); const s0 = isl.position.y; anim.push((t) => { isl.position.y = s0 + Math.sin(t * 0.3 + i) * 1.5; }); }
    const gl = D.glowSprite(0x68c6db, 300, 0.12); gl.position.set(cx, 80, cz - 200); group.add(gl);
  }
  void glowTex;
}

/** Prepare a fresh definition before visual, collision and navigation construction. */
export function layoutStage(id:string,seed:number|null): MapDef {
  const def = JSON.parse(JSON.stringify(MAPS[id])) as MapDef;
  if (id === 'forja') return def; // planta fixa: nunca procedural
  return seed === null ? def : R11PROC(def,seed,{pil,bar,ruin,crates,barrels,kegs,box,st,br,ban,torchP});
}
