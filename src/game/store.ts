// Estado de interface compartilhado entre o jogo (imperativo) e os componentes React.
import type { El, Settings, Save } from './data';
import { defaultSettings, defaultSave } from './data';

export type Screen = 'loading' | 'menu' | 'playing' | 'pause' | 'reward' | 'shop' | 'altar' | 'dead' | 'victory';
export type Sub = null | 'arsenal' | 'settings' | 'controls' | 'credits' | 'altar';
export interface WStat { name: string; type: string; rarity: number; rarityName: string; el: El | null; lvl: number; dmg: number; pellets: number; rate: number; mag: number; reload: number; dps: number; perk: string; perkOn: boolean; perkDesc: string; id: string }
export interface Choice { synergy?: string; id: string; name: string; desc: string; rarity: number; cat: string; glyph: string; el?: El; behavior: boolean; owned: number; price?: number; sold?: boolean }
export interface Hud {
  hp: number; maxHp: number; shield: number; maxShield: number; ammo: number; mag: number; reserve: number; reloading: number; weapons: Array<WStat | null>; cur: number; qCd: number; qMax: number; fCd: number; fMax: number;
  gold: number; objective: string; stage: string; region: string; dash: number; dashMax: number; stance?:string; cpu?:number; dashFX?:string; spread?:number; boss: null | { name: string; title: string; hp: number; max: number; phase: number; vuln: boolean };
  prompt: null | { text: string; key: string; hold: number; price?: number }; compare: null | { a: WStat | null; b: WStat; price: number; free: boolean }; banner: string; reaction: { name: string; kind: string; t: number } | null;
  hint: string; hintStep: string; left: number; status: string[]; debug: string; ups: Array<{ id: string; name: string; n: number; rarity: number; cat: string; glyph: string; desc: string; el?: El }>; stats: { kills: number; damage: number; time: number; reactions: number; gold: number }; ads: boolean; essence: number; lowAmmo: boolean;
}
export interface Summary { win: boolean; time: number; kills: number; damage: number; reactions: number; stage: string; essence: number; weapons: WStat[]; ups: Array<{ name: string; n: number; rarity: number }>; records: { bestTime: number; bestKills: number; runs: number; wins: number }; newRecord: boolean; gold: number; cycle:number; canLoop:boolean; guest:boolean }
export interface ShopState { gold: number; items: Choice[]; services: Array<{ id: string; name: string; desc: string; price: number; enabled: boolean; note?: string }> }
export interface UIState { screen: Screen; sub: Sub; progress: number; hud: Hud; reward: { title: string; choices: Choice[] } | null; shop: ShopState | null; summary: Summary | null; save: Save; settings: Settings; hasRun: boolean; tab: boolean; message: string; fade: number; noLock: boolean }
const emptyHud = (): Hud => ({ hp: 100, maxHp: 100, shield: 0, maxShield: 0, ammo: 0, mag: 0, reserve: 0, reloading: 0, weapons: [null, null], cur: 0, qCd: 0, qMax: 9, fCd: 0, fMax: 14, gold: 0, objective: '', stage: '', region: '', dash: 1, dashMax: 1, boss: null, prompt: null, compare: null, banner: '', reaction: null, hint: '', hintStep: '', left: 0, status: [], debug: '', ups: [], stats: { kills: 0, damage: 0, time: 0, reactions: 0, gold: 0 }, ads: false, essence: 0, lowAmmo: false });
type Fn = () => void;
class Store {
  state: UIState = { screen: 'loading', sub: null, progress: 0, hud: emptyHud(), reward: null, shop: null, summary: null, save: defaultSave(), settings: defaultSettings(), hasRun: false, tab: false, message: '', fade: 0, noLock: false };
  private subs = new Set<Fn>();
  act: Record<string, (...a: any[]) => void> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  set(p: Partial<UIState>) { this.state = { ...this.state, ...p }; this.subs.forEach(f => f()); }
  subscribe = (f: Fn) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  get = () => this.state;
}
export const ui = new Store();
