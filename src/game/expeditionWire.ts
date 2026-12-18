import type {BossR12Frame} from './bossR12Director';
import type {JadeReplica} from './jadeActors';
import type { El } from './data';
import type { WeaponInst } from './game';

export const EXPEDITION_PROTOCOL = 8;

export type Point = [number,number,number];
export type Pose = [number,number,number,number] | null;
export type Action =
  | ['hit',number,number,boolean,El|null,number?,Point?,boolean?]
  | ['chest'|'weapon',number]
  | ['forgeRune']
  | ['hurt',number,Point,El|null,number,boolean]
  | ['bossPull',Point,Point]
  | ['loot','gold'|'hp'|'ammo',number]
  | ['bell',Point,boolean]
  | ['stormCue','nova'|'vertex',Point]
  | ['jadeCue',Point,number,number,boolean]
  | ['equip',WeaponInst]
  | ['impact',number,boolean,boolean,Point,boolean?,boolean?]
  | ['end',boolean];
export type Entry = [number,number,Action]; // sequência, fase, ação
export type ColossusFrame=[move:'quake'|'plate'|null,point:Point|null,remaining:number,exposure:number];
export type EnemyFrame = [number,string,Point,number,number,number,boolean,boolean,string,string,number,number,number?,number?,('shield'|'oath'|null)?,number?,(Point|null)?,(SentinelTele|null)?,number?,ColossusFrame?,(VigiaWind|null)?];
export type VigiaWind = ['lightningJump',Point,number]|['staticPrison',[Point,Point,Point],number];
export type PrisonFrame = [number,number,[Point,Point,Point],[number,number,number],number];
export type SentinelTele = ['fan'|'bell',Point,number];
export type BellFrame = [number,number,Point,number];
export type BannerFrame = [number,Point,number,number];
export type BossFrame = [number,Point,number,number,number,boolean,boolean,number,number,{id:string;t:number;wind:number;total:number;fired:boolean}|null,number,number];
export type DropFrame = [number,Point,'gold'|'hp'|'ammo',number];
export type ItemFrame = [number,number,number,WeaponInst,number];
export type ProjectileFrame = [number,Point,number,number,'bolt'|'orb'|'toxic'|'ember'];
export type ZoneFrame = [number,Point,number,number,boolean,boolean];
export type SecretVigiaFrame = [
  number, Point, number, number, number, 'idle'|'chase'|'windup'|'impact'|'recovery'|'dead', number,
  [number, number, number, number, number] | null, boolean, boolean, number
];
export interface WorldFrame {
  secretForge?: 0|1|2|3;
  secretVigia?: SecretVigiaFrame | null;
  seq?:number; bossR12?:BossR12Frame; jade?:JadeReplica[]; guardianBanner?: BannerFrame|null; sentinelBells?:BellFrame[]; stormPrisons?:PrisonFrame[]; portal:[boolean,boolean,Point]; cleared:boolean; enemies:EnemyFrame[]; boss:BossFrame|null;
  drops:DropFrame[]; items:ItemFrame[]; chests:number[]; projs:ProjectileFrame[]; zones:ZoneFrame[];
}
export interface Frame {
  rescue?:import("./rescue").RescueSnapshot; reviveHeld?:boolean; reviveAck?:number;
  chat?:import('./roomChat').ChatPacket;
  epoch:string; protocol?:number; run?:number; cycle?:number; ackFor?:string; seq?:number; shots?:number; pitch?:number; status?:string; stage:number; ready:boolean; actions:Entry[]; ack:number; world?:WorldFrame;
  crouched?:boolean; motion: 'idle'|'walk'|'run'|'jump'|'fire'; hp:number; gold:number; needs:number;
}
