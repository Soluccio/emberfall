import { FORGE_RUNE, SECRET_REWARD, insideSecret, atForgeRune, secretNext, type SecretState } from './secretForge';
import type { SecretVigiaFrame } from './expeditionWire';
import { arenaModifier, replayWave, type ArenaModifier } from './replayR12';
import { R11HASH } from './proceduralR11';
import { purchaseRarity, rarityTerms } from './rarityShop';
import {Arsenal} from './arsenal';
import {relic} from './assets';
// Fluxo da campanha: menu 3D, fases, encontros, recompensas, loja, interações, tutorial, progressão e fim de partida.
import * as THREE from 'three';
import { STAGES, STAGE_LABEL, REGION_OF, WEAPONS, WEAPON_IDS, UPGRADES, META, RARITY, THEMES, EL_COLOR, ENEMIES, newMods, writeSave, type El, type RunSave } from './data';
import { springs, layoutStage, buildMap, type MapDef } from './maps';
import { Enemy } from './enemies';
import { VigiaComporta } from './forja';
import { dressExpeditionKnight } from './enemyLooks';
import { Kargan, Vyra, Aetherion, type Boss } from './bosses';
import { cloneChar, propGeoms, mergeProps, sigilTex } from './assets';
import { buildWeapon, updateCore } from './weaponModels';
import * as D from './decor';
import { FX } from './fx';
import { audio } from './audio';
import { ui, type Choice, type Summary, type WStat } from './store';
import type { Game, WeaponInst } from './game';
import type { Target } from './combat';

interface Int { kind: 'portal' | 'chest' | 'weapon' | 'merchant' | 'altar' | 'forgeRune' | 'gamble' | 'recover'; pos: THREE.Vector3; r: number; group?: THREE.Object3D; used?: boolean; inst?: WeaponInst; price?: number; free?: boolean; hold?: number; item?: { view: ReturnType<typeof buildWeapon>; beam: THREE.Mesh; base: number } }
interface Pickup { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; kind: 'gold' | 'hp' | 'ammo'; val: number; t: number }
const TUT = [
  ['move', 'Mova-se com W A S D'], ['look', 'Olhe ao redor com o mouse'], ['jump', 'Pule com ESPAÇO'], ['sprint', 'Segure SHIFT avançando para correr'], ['dash', 'Toque SHIFT para esquivar e segure para correr'],
  ['shoot', 'Atire nos Guardiões de treino (botão esquerdo). Mire na cabeça: crítico'], ['reload', 'Recarregue com R'], ['rack', 'Segure E no suporte para pegar o Estilhaço'], ['swap', 'Troque de arma com 1 / 2'],
  ['core', 'Núcleo Instável: tecla Q'], ['pulse', 'Pulso de Forja: tecla F'], ['portal', 'Atravesse o portal do altar'],
];

const TOUCH_TUT = [
  'Mova-se com o direcional esquerdo', 'Arraste o lado direito para olhar',
  'Toque em Pular', 'Empurre o direcional todo para a frente para correr',
  'Toque em Esquiva', 'Atire nos Guardiões de treino. Mire na cabeça: crítico',
  'Toque em Recarregar', 'Segure Usar perto do suporte para pegar o Estilhaço',
  'Toque em Trocar', 'Toque em Núcleo', 'Toque em Pulso', 'Atravesse o portal do altar',
];

export class Flow {
  idx = 0; forjaTest = false; karganTest = false; sentinelaTest = false; secretForge: SecretState=0; mapDef!: MapDef; ints: Int[] = []; picks: Pickup[] = []; npcs: Array<{ mixer: THREE.AnimationMixer; root: THREE.Group; head?: THREE.Object3D; acts: Record<string, THREE.AnimationAction> }> = [];
  enc = { state: 'idle' as 'idle' | 'wait' | 'active' | 'cleared', wave: -1, pend: [] as Array<{ t: number; id: string; x: number; z: number }>, next: 0, size: 0, t: 0, total: 0 };
  haz: Array<{ h: MapDef['hazards'][0]; t: number }> = []; tutI = 0; tutC: Record<string, number> = {}; tutPos = new THREE.Vector3(); tutYaw = 0; holdE = 0; ePrev = false; lightningT = 8; flashT = 0; bossSpawned = false; bossDeadT = 0; endT = 0; won = false; arenasDone = 0;
  g: Game; dummyRespawn: Array<{ t: number; x: number; z: number }> = []; offerItems: Choice[] = []; shopUps: Choice[] = []; shopState = { healed: 0, ammoBought: 0, upgradedW: 0 };
  constructor(g: Game) { this.g = g; this.bindActions();
    window.addEventListener('pagehide',()=>this.saveSafeRoom());
    window.addEventListener('emberfall-storage-error',()=>ui.set({message:'Armazenamento indisponível. A expedição não foi salva.'})); }
  // ============ Dificuldade ============
  region() { return REGION_OF(STAGES[this.idx]); }
  rIdx() { const r = this.region(); return r === 'ash' || r === 'sanct' ? 0 : r === 'jade' ? 1 : 2; }
  cycle = 0;
  private replayModifier:ArenaModifier|null=null;
  private hazardHue(base:number) {
    const glow=this.replayModifier?.hazardGlow??1;
    return glow===1?base:new THREE.Color(base).lerp(new THREE.Color(0xffffff),glow-1).getHex();
  }
  private layoutSeed:number|null = null;
  private stageSeed():number|null {
    const room=new URLSearchParams(location.search).get('coop');
    return room ? R11HASH(room) : this.layoutSeed;
  }
  private resultRecorded = false;
  private finalVictory() { return this.idx === STAGES.length - 1 && this.g.state === 'victory' && this.won; }
  hpMul() { return (1 + this.cycle * .32) * [1, 1.35, 1.8][this.rIdx()] * (1 + (STAGES[this.idx].endsWith('2') ? 0.12 : 0)); }
  dmgMul() { return (1 + this.cycle * .16) * [1, 1.2, 1.45][this.rIdx()]; }
  // ============ Menu 3D ============
  menu!: THREE.Scene; menuFx!: FX; menuMix: THREE.AnimationMixer[] = []; menuWeapon!: ReturnType<typeof buildWeapon>; menuT = 0;
  buildMenuScene() {
    const g = this.g, th = THEMES.ash; const s = this.menu = new THREE.Scene(); s.background = new THREE.Color(0x1a1412); s.fog = new THREE.Fog(th.fog, 14, 70); s.add(D.skyDome(th));
    s.add(new THREE.HemisphereLight(0xe0b890, 0x2a1a14, 0.6)); const key = new THREE.DirectionalLight(0xffb36b, 1.9); key.position.set(-6, 9, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const sc = key.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; s.add(key);
    const rim = new THREE.PointLight(0x68c6db, 48, 30, 1.6); rim.position.set(7, 4, -3); s.add(rim); const warm = new THREE.PointLight(0xf07837, 13, 22, 1.6); warm.position.set(0, 1.5, 3.5); s.add(warm);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x4a403a, gradientMap: D.toon(0).gradientMap })); floor.receiveShadow = true; s.add(floor);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sigilTex('#F07837', 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 })); sg.position.y = 0.02; s.add(sg);
    const geoms: THREE.BufferGeometry[] = []; const M = new THREE.Matrix4(); const put = (m: string, x: number, z: number, sc2: number, ry = 0) => geoms.push(...propGeoms(m, M.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sc2, sc2, sc2)).clone()));
    put('pillar_decorated', -7, -5, 2.4); put('pillar_decorated', 8, -9, 2.8); put('pillar_decorated', -11, -12, 3); put('wall_arched', 0, -18, 3.2); put('wall_broken', -9, -16, 2.6, 0.3); put('wall_cracked', 12, -16, 2.6, -0.2); put('rubble_large', 5, -7, 1.2, 0.4); put('barrel_large', -5.5, 2, 1.3); put('crates_stacked', 6.5, 1.5, 1.6, 0.5); put('banner_red', -3, -17.2, 2.4); put('banner_red', 3, -17.2, 2.4);
    const pm = mergeProps(geoms, th.tintProp); if (pm) s.add(pm);
    for (const [x, z] of [[-3.2, 3], [3.4, 2.6]]) { const b = D.brazier(0xf07837); b.position.set(x, 0, z); s.add(b); const pl = new THREE.PointLight(0xf07837, 12, 12, 1.6); pl.position.set(x, 2.4, z); s.add(pl); }
    const ped = D.pedestal(0xf07837); ped.position.set(0.5, 0, 1.2); ped.scale.setScalar(1.06); s.add(ped);
    this.menuWeapon = buildWeapon('brasa', false); this.menuWeapon.root.scale.setScalar(3.35); this.menuWeapon.root.position.set(.98, 2.5, 1.2); s.add(this.menuWeapon.root);
    const add = (key: string, h: number, x: number, z: number, ry: number, anim: string, tint = 0xd9b48a, hide: string[] = [], gear?: string[]) => {
      const c = cloneChar(key, h, tint, hide, 0xf07837); c.root.position.set(x, 0, z); c.root.rotation.y = ry; s.add(c.root); const mx = new THREE.AnimationMixer(c.root); const clip = c.clips.get(anim); if (clip) mx.clipAction(clip).play(); this.menuMix.push(mx);
      void gear; return c;
    };
    add('SkWarrior', 2.65, -2.25, -.55, 0.5, 'Idle_Combat'); dressExpeditionKnight(add('Knight', 3.9, 3.45, -3, -0.5, '2H_Melee_Idle', 0x8a7f6c, ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', 'Knight_Cape']), 'ember'); add('SkMage', 1.85, -7, -7, 0.7, 'Idle', 0x9fd68a);
    this.menuFx = new FX(); s.add(this.menuFx.group); void g;
  }
  arsenal=new Arsenal();
  renderMenu(dt: number) {
    if(ui.get().sub==='arsenal'){
      this.menuT+=dt; this.arsenal.draw(this.g.renderer,this.menuT);return;
    }
    const g = this.g; this.menuT += dt; for (const m of this.menuMix) m.update(dt); const t = this.menuT; const w = this.menuWeapon;
    w.root.rotation.set(0.15, 1.26 + Math.sin(t*.46)*.34, 0.1 + Math.sin(t) * 0.04); w.root.position.y = 2.5 + Math.sin(t * 1.3) * 0.08; updateCore(w, { f: 2.5, e: 2, p: 1.4, rarity: 3, base: 'fire', charge: 0 }, t, g.settings.reduceFlash);
    if (Math.random() < dt * 40) this.menuFx.add.emit((Math.random() - 0.5) * 18, 0.2, (Math.random() - 0.3) * 14, 0, 1 + Math.random() * 2, 0, 5, 0.18, 0.02, Math.random() < 0.8 ? 0xf07837 : 0xffd090, -0.2, 0.2);
    this.menuFx.update(dt, g.menuCam); this.menuFx.setScale(window.innerHeight, 40);
    g.menuCam.position.set(Math.sin(t * 0.12) * 1.2, 2.1 + Math.sin(t * 0.2) * 0.1, 9.6); g.menuCam.lookAt(0.85, 1.95, 0);
    g.renderer.clear(); g.renderer.render(this.menu, g.menuCam);
  }
  // ============ Ações da UI ============
  bindActions() {
    const g = this.g;
    ui.act.inspect=(id:string)=>{this.arsenal.show(id);ui.set({sub:'arsenal'})};
    ui.act.inspectClip=(mode:'idle'|'move'|'attack')=>this.arsenal.playCreature(mode);
    ui.act.inspectPause=(pause:boolean)=>this.arsenal.pauseCreature(pause);
    ui.act.inspectFrame=(left:number,top:number,width:number,height:number)=>this.arsenal.setFrame(left,top,width,height);
    ui.act.inspectReset=()=>this.arsenal.resetView();
    ui.act.rotate=(dx:number,dy:number)=>{this.arsenal.yaw+=dx;this.arsenal.pitch=THREE.MathUtils.clamp(this.arsenal.pitch+dy,-1.4,1.4)};
    ui.act.zoom=(n:number)=>{this.arsenal.zoom=THREE.MathUtils.clamp(this.arsenal.zoom+n,.72,1.45)};
    ui.act.start = () => { audio.init(); this.startRun(false); };
    ui.act.forja = () => { audio.init(); this.startForja(); };
    ui.act.sentinela = () => { audio.init(); this.startForja(false,true); };
    ui.act.kargan = () => { audio.init(); this.startForja(true); };
    ui.act.continue = () => { audio.init(); this.startRun(true); };
    ui.act.resume = () => g.resume();
    ui.act.toMenu = () => this.toMenu();
    ui.act.pick = (i: number) => this.pickReward(i);
    ui.act.buy = (id: string) => this.buy(id);
    ui.act.closeShop = () => { g.backToPlay(); };
    ui.act.closeAltar = () => { if (g.state === 'menu') ui.set({ sub: null }); else if (g.state === 'ui') g.backToPlay(); else ui.set({ sub: null }); };
    ui.act.openAltar = () => { if (g.state === 'menu') ui.set({ sub: 'altar' }); };
    ui.act.buyMeta = (id: string) => this.buyMeta(id);
    ui.act.unlock = (id: string) => this.unlockW(id);
    ui.act.settings = (p: Record<string, unknown>) => g.applySettings(p);
    ui.act.sfx = (n: string) => { audio.init(); audio.play(n); };
    ui.act.relock = () => g.resume();
    ui.act.again = () => this.startRun(false);
    ui.act.nextCycle = () => { if (!g.expedition?.guest && this.finalVictory()) this.nextCycle(this.cycle + 1); };
    ui.act.finishCycle = () => {
      if (!this.finalVictory()) return;
      g.save.run = null; writeSave(g.save); this.toMenu();
    };
    ui.act.sub = (s: string | null) => ui.set({ sub: s as never });
  }
  toMenu() { const g = this.g; this.forjaTest = false; this.karganTest = false; this.sentinelaTest = false; g.state = 'menu'; document.exitPointerLock?.(); this.clearStage();  ui.set({ screen: 'menu', tab: false, sub: null, hasRun: !!g.save.run, save: g.save, summary: null, shop: null, reward: null, fade: 0 }); audio.setTheme(''); audio.suspend(false); audio.init(); }
  // ============ Início / fim de partida ============
  startRun(cont: boolean) {
    const secretDrill = new URLSearchParams(location.search).get('treino')==='vigia';
    if(secretDrill)cont=false;
    this.forjaTest = false; this.karganTest = false; this.sentinelaTest = false;
    const g = this.g; if(g.expedition?.active===false)return; if(g.expedition)cont=false; g.expedition?.restart(); const sv = g.save; g.mods = newMods(); g.ups.clear(); g.stats = { kills: 0, damage: 0, reactions: 0, gold: 0, shots: 0, hits: 0 }; g.runTime = 0; g.time = 0; this.arenasDone = 0; this.won = false; this.resultRecorded = false; this.cycle = cont ? sv.run?.cycle || 0 : 0;
    const priorSeed=cont?sv.run?.r11seed:undefined;
    // Existing solo saves keep the handcrafted layout and coordinate-keyed contents.
    this.layoutSeed=cont&&sv.run ? priorSeed??null : Math.floor(Math.random()*4294967296);
    g.metaDmg = 1 + (sv.meta.tempera || 0) * 0.04; let stage = secretDrill?STAGES.indexOf('ashshop'):0;
    if (cont && sv.run) {
      const r = sv.run; for (const id of r.ups) { const u = UPGRADES.find(x => x.id === id.split(':')[0]); const n = Number(id.split(':')[1] || 1); if (u) for (let i = 0; i < n; i++) { u.apply(g.mods); g.ups.set(u.id, (g.ups.get(u.id) || 0) + 1); } }
      g.wp = r.weapons.map(w => w ? { id: w.id, rarity: w.rarity, el: w.el, lvl: w.lvl, mag: w.mag, reserve: w.reserve } : null); g.cur = r.cur; g.gold = r.gold; g.runTime = r.time; g.stats.kills = r.kills; g.stats.damage = r.damage; stage = r.stage;
      g.player.hp = Math.min(g.maxHpTotal(), r.hp); g.player.shield = r.shield;
    } else {
      g.wp = [g.newWeapon('brasa', 0), null]; g.cur = 0; g.gold = (sv.meta.fortuna || 0) * 30; g.player.hp = g.maxHpTotal(); g.player.shield = 0; if(!secretDrill){sv.run = null; sv.records.runs++; writeSave(sv);}
    }
    g.player.lastHurt=-99; g.player.dashCharges = g.mods.dashCharges; g.qCd = g.fCd = 0; this.shopState = { healed: 0, ammoBought: 0, upgradedW: 0 }; this.tutI = 0; this.tutC = {}; g.equipView();
    const room = cont ? sv.run?.room : undefined;
    if (room) { this.arenasDone = room.arenas; Object.assign(g.stats,room.stats); }
    if (cont && sv.run?.victory) {
      const essence = sv.run.essenceRun;
      this.loadStage(stage,room); this.won = true; this.finish(true,essence);
      return;
    }
    // Aproveite o clique do menu antes de construir o mapa.
    if (!room?.reward) { g.state = 'playing'; g.lockPointer(); }
    this.go(stage, true, room, !room?.reward);
  }
  /** Arena de teste isolada: não toca save, registros, essência nem co-op. */
  startForja(kargan = false, sentinela = false) {
    const g = this.g; if (g.expedition) return;
    this.forjaTest = !kargan && !sentinela; this.karganTest = kargan; this.sentinelaTest = sentinela; this.layoutSeed = null; this.cycle = 0;
    g.mods = newMods(); g.ups.clear();
    g.stats = { kills: 0, damage: 0, reactions: 0, gold: 0, shots: 0, hits: 0 };
    g.runTime = 0; g.time = 0; this.arenasDone = 0; this.won = false; this.resultRecorded = false;
    g.metaDmg = 1; g.wp = [g.newWeapon('brasa', 0), null]; g.cur = 0; g.gold = 0;
    g.player.hp = g.maxHpTotal(); g.player.shield = 0; g.player.lastHurt = -99;
    g.player.dashCharges = g.mods.dashCharges; g.qCd = g.fCd = 0;
    this.tutI = TUT.length; this.tutC = {}; g.equipView();
    g.state = 'playing'; g.lockPointer();
    this.go(kargan ? STAGES.indexOf('ashboss') : 1, true, undefined, true);
    if (sentinela) {
      const p=g.player;
      p.pos.set(0,g.col.groundAt(0,8,.4,30,.6),8); p.lastSafe.copy(p.pos); p.pitch=0;
      const e=g.spawnEnemy('sentinela',0,-2); e.yaw=Math.PI;
      this.enc.state='active'; this.enc.total=1;
      const hud=ui.get().hud;
      hud.stage='Arena de teste · Sentinela'; hud.objective='Observe a mira e desvie do virote · não salva';
      g.banner('Sentinela · teste de modelo e animação',2);
    }
  }
  onForjaVigiaDead() {
    const g = this.g; this.enc.state = 'cleared'; g.stats.kills++;
    g.map.forja?.openGate(); g.map.portal.setActive(true);
    ui.get().hud.objective = 'A comporta da saída abriu — atravesse o portal';
    g.banner('Vigia derrotado — a saída abriu', 3);
    g.sfx('portal');
    if (g.forjaVigia) { const p = g.forjaVigia.pos.clone(); p.y += 1.2; this.dropPick(p, 'hp', 25); this.dropPick(p, 'ammo', 1); }
  }
  adoptHostCycle(target:number) {
    if (!this.g.expedition?.guest || this.idx!==0 || !Number.isSafeInteger(target) || target<=this.cycle) return;
    this.cycle=target;
    this.checkpoint();
  }
  weaponCycleMul() { return 1 + this.cycle * .09; }
  nextCycle(target:number, fromHost=false) {
    const g=this.g;
    if (!Number.isSafeInteger(target) || target <= this.cycle || target > Number.MAX_SAFE_INTEGER-1) return false;
    if (fromHost ? !g.expedition?.guest || this.idx !== STAGES.length-1 : !this.finalVictory() || g.expedition?.guest || target !== this.cycle+1) return false;
    if (fromHost && !this.resultRecorded) this.finish(true);
    this.cycle=target; this.won=false; this.resultRecorded=false; this.arenasDone=0;
    this.shopState={healed:0,ammoBought:0,upgradedW:0};
    g.stats={kills:0,damage:0,reactions:0,gold:0,shots:0,hits:0};
    g.runTime=0; g.qCd=g.fCd=0; g.player.hp=g.maxHpTotal();
    g.player.lastHurt=-99; g.player.dashCharges=g.mods.dashCharges;
    for(const w of g.wp)if(w){w.mag=g.magSize(w);w.reserve=g.reserveMax(w);}
    g.expedition?.restart();
    this.go(0,true);
    g.banner('Ciclo '+(this.cycle+1)+' · A forja despertou mais forte',3.4);
    this.checkpoint();
    return true;
  }
  checkpoint(essence?:number) {
    if (this.forjaTest || this.karganTest || this.sentinelaTest) return; // arena de teste nunca escreve no save
    const g = this.g; if (!this.mapDef || g.player.hp <= 0 || (this.won && essence===undefined)) return;
    const run: RunSave = { stage: this.idx, hp: g.player.hp, shield: g.player.shield, gold: g.gold, time: g.runTime, kills: g.stats.kills, damage: g.stats.damage, ups: [...g.ups.entries()].map(([k, n]) => `${k}:${n}`), weapons: g.wp.map(w => w ? { ...w } : null), cur: g.cur, cycle:this.cycle, r11seed:this.layoutSeed, victory:essence!==undefined, essenceRun:essence??0 };
    run.room = { oracles:true,secretForge:this.secretForge,
      cleared: this.enc.state === 'cleared', portal: g.map.portal.group.position.toArray(),
      opened: this.ints.filter(i=>i.kind==='chest' && i.used).map(i=>i.pos.x+','+i.pos.z),
      stands: this.ints.filter(i=>i.kind==='weapon' && !i.used).map(i=>({x:i.pos.x,z:i.pos.z,weapon:{...i.inst!},price:i.price||0})),
      drops: this.picks.map(p=>({pos:p.pos.toArray(),kind:p.kind,val:p.val})),
      shop: this.shopUps.map(i=>({...i})), healed: this.shopState.healed, arenas:this.arenasDone,
      stats: {...g.stats}, reward: ui.get().reward
    };
    g.save.run = run; writeSave(g.save);
  }
  saveSafeRoom() {
    if (this.g.state==='playing' || this.g.state==='paused' || this.g.state==='ui') {
      if (this.enc.state==='idle' || (this.enc.state==='cleared' && this.g.map.portal.active)) this.checkpoint();
    }
  }
  go(idx: number, instant = false, room?:RunSave['room'], captureRequested = false) {
    const g = this.g; const doit = () => { this.loadStage(idx, room); g.state = 'playing'; ui.set({ screen: 'playing', fade: 0, summary: null, reward: null, shop: null, sub: null }); if (room?.reward) { ui.set({reward:room.reward}); g.setUIState('reward'); }
      else if (!captureRequested) g.lockPointer();
      g.clock.getDelta(); audio.init(); };
    if (instant) { doit(); return; } g.state = 'ui'; ui.set({ fade: 1, tab:false }); setTimeout(doit, 520);
  }
  essenceFor(win: boolean) { const g = this.g; return Math.max(5, Math.round(g.stats.kills * 0.35 + this.idx * 9 + g.stats.damage / 900 + (win ? 90 : 0) + this.arenasDone * 6)); }
  finish(win: boolean, restoredEssence?:number) {
    if (this.forjaTest || this.karganTest || this.sentinelaTest) return;
    if(this.resultRecorded)return;
    this.resultRecorded=true;
    const g=this.g,sv=g.save;
    if(!g.expedition?.guest)g.expedition?.finished(win);
    const ess=restoredEssence??this.essenceFor(win),r=sv.records;let nr=false;
    if(restoredEssence===undefined){
      sv.essence+=ess; r.totalKills+=g.stats.kills; r.deepest=Math.max(r.deepest,this.idx);
      if(win){r.wins++; if(!r.bestTime||g.runTime<r.bestTime){r.bestTime=g.runTime;nr=true;}}
      if(g.stats.kills>r.bestKills){r.bestKills=g.stats.kills;nr=true;}
      if(win&&this.idx===STAGES.length-1){this.won=true;this.checkpoint(ess);}
      else{sv.run=null;writeSave(sv);}
    }
    const sum: Summary = { win, time: g.runTime, kills: g.stats.kills, damage: Math.round(g.stats.damage), reactions: g.stats.reactions, stage: STAGE_LABEL[STAGES[this.idx]], essence: ess, weapons: g.wp.map(w => g.wstat(w)).filter(Boolean) as WStat[], ups: [...g.ups.entries()].map(([id, n]) => { const u = UPGRADES.find(x => x.id === id)!; return { name: u.name, n, rarity: u.rarity }; }), records: { bestTime: r.bestTime, bestKills: r.bestKills, runs: r.runs, wins: r.wins }, newRecord: nr, gold: g.gold, cycle:this.cycle, canLoop:win&&this.idx===STAGES.length-1, guest:!!g.expedition?.guest };
    document.exitPointerLock?.(); ui.set({ summary: sum, screen: win ? 'victory' : 'dead', tab: false, save: sv, hasRun: false }); g.state = win ? 'victory' : 'dead'; this.endT = 0; audio.play(win ? 'victory' : 'death');
  }
  die() { const g = this.g; if (g.state !== 'playing') return;
    if (this.forjaTest || this.karganTest || this.sentinelaTest) { g.player.hp = 0; g.state = 'dead'; g.shake(0.6); ui.set({ tab: false }); g.banner('Arena de teste: nada foi salvo', 3); setTimeout(() => this.toMenu(), 1900); return; } g.player.hp = 0; if(g.expedition?.requestDown())return;g.expedition?.finished(false); g.save.run=null; writeSave(g.save); g.state = 'dead'; g.shake(0.6); ui.set({ tab: false }); setTimeout(() => this.finish(false), 1400); }
  endUpdate(dt: number) { this.tickGambleDrop(dt); this.endT += dt; const g = this.g; g.fx.update(dt, g.camera); g.map.anim.forEach(f => f(g.time, dt)); if (g.state === 'dead') { g.camera.position.y = Math.max(g.player.pos.y + 0.4, g.camera.position.y - dt * 1.5); g.camera.rotation.z += dt * 0.25; } if(!g.expedition?.guest)for (const e of g.enemies) e.update(dt); if(!g.expedition?.guest)g.forjaVigia?.update(dt); g.dmg.update(dt, g.camera, window.innerWidth, window.innerHeight); }
  // ============ Fases ============
  clearStage() {
    const g = this.g; g.jade?.reset(); for(const prison of g.stormPrisons??[])prison.close(); g.stormPrisons=[]; g.guardianBanner?.dispose(); g.guardianBanner=null; for(const bell of g.sentinelBells??[])bell.dispose(); g.sentinelBells=[]; for (const e of g.enemies) e.dispose(); g.enemies = []; g.forjaVigia?.dispose(); g.forjaVigia = null; g.boss?.dispose(); g.boss = null; for (const p of g.projs) g.scene.remove(p.mesh); g.projs = []; for (const e of g.eprojs) g.scene.remove(e.mesh!); g.eprojs = [];
    for (const z of g.zones) { z.tele?.kill(); if (z.mesh) g.scene.remove(z.mesh); } g.zones = []; for (const p of this.picks) g.pickupMeshes.remove(p.mesh); this.picks = []; for (const i of this.ints) if (i.group) g.pickupMeshes.remove(i.group); this.ints = [];
    for (const n of this.npcs) g.scene.remove(n.root); this.npcs = []; g.fx.clear(); g.dmg.clear();
    if (g.map) { g.map.portal.dispose(); g.map.sun.shadow.dispose(); g.scene.remove(g.map.group); g.map.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry?.dispose(); const mt = m.material as THREE.Material | THREE.Material[]; (Array.isArray(mt) ? mt : [mt]).forEach(x => { if (x && !(x as THREE.MeshToonMaterial).map) x.dispose?.(); }); } }); }
  }
  loadStage(idx: number, room?:RunSave['room']) {
    this.routeCell=-1; this.routeTime=0; this.dryKills=0; this.lastKill=-10; this.chainCount=0; this.holdE=0; this.shopUps=[]; this.shopState.healed=0;
    this.g.recoilPitch=0; this.g.bloom=0; this.g.muzzleLight.intensity=0; this.g.shiftHeld=0;this.g.latch.dash=false;this.g.reloadT=0; this.g.vm.reloadPhase=0; this.g.fireCd=0; this.g.swapT=0;
    const g = this.g; this.clearStage(); this.idx = idx; const id = this.forjaTest ? 'forja' : STAGES[idx], seed = (this.forjaTest || this.karganTest || this.sentinelaTest) ? null : this.stageSeed(); const layout = layoutStage(id,seed);
    const def = this.mapDef = id==='ashshop'&&new URLSearchParams(location.search).get('treino')==='vigia'
      ? {...layout,start:[8.4,11.9,Math.PI]} : layout;
    this.replayModifier=arenaModifier(def,seed);
    const m = g.map = buildMap(def);
    this.secretForge=0;
    if(m.secretForge){
      this.secretForge=room?.secretForge===3?3:((room?.secretForge===1||room?.secretForge===2)?1:0);
      if(this.secretForge)m.secretForge.open();
    } m.sun.castShadow=g.renderer.shadowMap.enabled;
    const size=g.settings.quality==='high'?4096:2048;
    m.sun.shadow.mapSize.set(size,size);
    g.scene.add(m.group); const th = THEMES[def.theme]; g.scene.fog = new THREE.Fog(th.fog, th.fogNear*(this.replayModifier?.fogDistance??1), th.fogFar*(this.replayModifier?.fogDistance??1));
    if(this.replayModifier)m.hemi.color.lerp(new THREE.Color(this.replayModifier.ambientTint),.22); g.scene.background = new THREE.Color(th.fog); g.scene.traverse(o => { const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm) mm.needsUpdate = true; });
    const p = g.player; p.pos.set(def.start[0] + (g.expedition?.guest ? 1.4 : 0), 0, def.start[1]); p.pos.y = m.col.groundAt(p.pos.x, p.pos.z, 0.4, 30, 0.6); p.lastSafe.copy(p.pos); p.yaw = def.start[2]; p.pitch = idx===1?-.23:idx===2?-.08:0; p.vel.set(0, 0, 0); p.vy = 0; p.onGround = true; p.dashT = 0;
    g.crouched=false; g.crouchBlend=g.slideT=g.slideCd=g.slideBlend=g.recoilPitch=g.hitDirT=g.fovKick=0; g.slideQueued=false;
    p.noDash=0; p.iframes = 1.2; p.burn = p.slow = p.bellSlow = 0;
    g.primedShot = false;
    g.equipView(); this.enc = { state: 'idle', wave: -1, pend: [], next: 0, size: 0, t: 0, total: 0 }; this.bossSpawned = false; this.bossDeadT = 0; this.haz = def.hazards.filter(h => h.kind !== 'pool').map(h => ({ h, t: 2 + h.offset })); this.picks = []; this.dummyRespawn = [];
    for (const h of def.hazards) if (!g.expedition?.guest && h.kind === 'pool') g.addZone({ x: h.x, z: h.z, y: m.col.groundAt(h.x, h.z, 0.3, 5, 0.7), r: h.r, warn: 0, active: 1e9, dps: h.dmg, el: h.el, color: this.hazardHue(h.el ? EL_COLOR[h.el] : 0xffffff), kind: 'dot' });
    // portal
    const portalOn = def.kind === 'sanct' || def.kind === 'shop' || def.kind === 'rec'; m.portal.setActive(portalOn); this.ints.push({ kind: 'portal', pos: new THREE.Vector3(def.portal[0], def.kind === 'boss' ? -100 : m.col.groundAt(def.portal[0], def.portal[1], 0.5, 30, 0.5), def.portal[1]), r: 3.4 });
    // baús
    for (const [cx, cz] of def.chests) this.makeChest(cx, cz);
    if (def.kind === 'sanct') { // dummies, suporte e altar
      for (const [x, z] of def.dummies || []) { const e = new Enemy(g, 'guardiao', x, z, 1, 1, true); e.yaw = Math.PI * 0.8; g.enemies.push(e); }
      if (!room && def.rack) this.makeWeaponItem(def.rack[0], def.rack[1], g.newWeapon('estilhaco', 0), 0, true);
      if(!room?.oracles){this.makeWeaponItem(-2.7,11,g.newWeapon('lira',0),0,true);this.makeWeaponItem(2.7,11,g.newWeapon('dalia',0),0,true)}
      if (def.altar) this.ints.push({ kind: 'altar', pos: new THREE.Vector3(def.altar[0], 0, def.altar[1]), r: 3.2 });
      this.ints.push({ kind: 'gamble', pos: new THREE.Vector3(15, 0, 5), r: 3.2 }); // Roleta da Forja
      g.map.group.traverse(() => { });
    }
    if (def.kind === 'shop') { this.setupShop(def, !!room); this.ints.push({ kind: 'gamble', pos: new THREE.Vector3(-8, 0, 5), r: 3.2 }); }
    if (def.kind === 'rec') { this.ints.push({ kind: 'gamble', pos: new THREE.Vector3(-8, 0, 5), r: 3.2 }); this.ints.push({ kind: 'recover', pos: new THREE.Vector3(8, 0, 5), r: 3.2 }); }
    if(m.secretForge)this.ints.push({kind:'forgeRune',pos:new THREE.Vector3(FORGE_RUNE.x,0,FORGE_RUNE.z),r:2.6,used:this.secretForge!==0});
    // ambiência e música
    audio.setTheme(def.theme === 'sanct' ? 'sanct' : def.theme); audio.intensity = 0; audio.init();
    const label = STAGE_LABEL[id]; const hud = ui.get().hud; hud.stage = label; hud.region = th.name; hud.objective = g.expedition&&def.kind==='sanct'?'Entrem juntos no portal ao fundo':def.objective; hud.banner = ''; hud.reaction = null; hud.prompt = null; hud.compare = null; hud.hint = '';
    g.banner(def.kind === 'boss' ? th.name : this.replayModifier ? label+' · '+this.replayModifier.label : label, 3);
    if (def.kind === 'arena') { this.enc.state = 'wait'; this.enc.t = 1.8; this.enc.total = def.waves.length; }
    if (this.forjaTest) { g.forjaVigia = new VigiaComporta(g, () => this.onForjaVigiaDead()); this.enc.state = 'active'; this.enc.total = 1; }
    if (def.kind === 'boss') { this.enc.state = 'wait'; this.enc.t = 1.5; }
    if (room) {
      for (const i of this.ints) if (i.kind==='chest' && room.opened.includes(i.pos.x+','+i.pos.z)) {
        i.used=true; if(i.group?.children[1]) i.group.children[1].visible=false;
      }
      for(const a of room.stands) this.makeWeaponItem(a.x,a.z,{...a.weapon},a.price,!a.price);
      for(const d of room.drops) this.dropPick(new THREE.Vector3().fromArray(d.pos),d.kind,d.val);
      this.shopUps=room.shop.map(i=>({...i})); this.shopState.healed=room.healed;
      if(room.cleared) {
        this.enc.state='cleared'; m.portal.group.position.fromArray(room.portal); m.portal.group.visible=true;
        this.ints.find(i=>i.kind==='portal')!.pos.copy(m.portal.group.position);
        m.portal.setActive(!room.reward); hud.objective=room.reward?'Escolha uma melhoria':'Atravesse o portal';
      }
    } else this.checkpoint();
    ui.get().hud.stage = label; g.pushHud(true);
  }
  makeChest(x: number, z: number) {
    const g = this.g; const geoms = propGeoms('chest', new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)); const mesh = mergeProps(geoms, THREE.Color.NAMES.white); if (!mesh) return; const grp = new THREE.Group(); grp.add(mesh);
    const gy = g.col.groundAt(x, z, 0.3, 30, 0.6); grp.position.set(x, gy, z); grp.rotation.y = Math.atan2(g.player.pos.x - x, g.player.pos.z - z) * 0.3; const gl = D.glowSprite(0xf2b84b, 2.6, 0.45); gl.position.y = 1; grp.add(gl); g.pickupMeshes.add(grp);
    this.ints.push({ kind: 'chest', pos: new THREE.Vector3(x, gy, z), r: 2.6, group: grp }); g.col.add({ x, z, w: 2.2, d: 1.8, y0: gy, y1: gy + 1.7 });
  }
  makeWeaponItem(x: number, z: number, inst: WeaponInst, price: number, free = false) {
    const g = this.g; const gy = g.col.groundAt(x, z, 0.3, 30, 0.6); const grp = new THREE.Group(); grp.position.set(x, gy, z); const col = inst.id==='lira'?'#4deaff':inst.id==='dalia'?'#b1f64e':RARITY[inst.rarity].css; const c = new THREE.Color(col);
    const ped = D.pedestal(c.getHex()); grp.add(ped); const view = buildWeapon(inst.id, false); view.root.scale.setScalar(['lira','dalia'].includes(inst.id)?3.4:1.6); view.root.position.set(0, 1.9, 0); grp.add(view.root);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 7, 12, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.12 + inst.rarity * 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 3.5; grp.add(beam);
    if(inst.id==='lira'||inst.id==='dalia'){beam.visible=false;grp.add(D.reliquary(c.getHex()));}
    for (let i = 0; i <= inst.rarity; i++) { const pip = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: c })); pip.position.set((i - inst.rarity / 2) * 0.32, 1.35, 0.7); grp.add(pip); }
    g.pickupMeshes.add(grp); this.ints.push({ kind: 'weapon', pos: new THREE.Vector3(x, gy, z), r: 3, group: grp, inst, price, free, item: { view, beam, base: gy } }); g.col.add({ x, z, w: 1.3, d: 1.3, y0: gy, y1: gy + 1.0 });
  }
  setupShop(def: MapDef, restoring=false) {
    const g = this.g; if (def.merchant) {
      const c = cloneChar('RogueHooded', 1.95, 0xe8d8c0, ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'], undefined); c.root.position.set(def.merchant[0], g.col.groundAt(def.merchant[0], def.merchant[1], 0.3, 30, 0.6), def.merchant[1]); g.scene.add(c.root);
      const mx = new THREE.AnimationMixer(c.root); const acts: Record<string, THREE.AnimationAction> = {}; for (const n of ['Idle', 'Interact', 'Cheer', 'Use_Item']) { const cl = c.clips.get(n); if (cl) acts[n] = mx.clipAction(cl); } acts.Idle?.play();
      this.npcs.push({ mixer: mx, root: c.root, head: c.bone('head'), acts }); this.ints.push({ kind: 'merchant', pos: new THREE.Vector3(def.merchant[0], 0, def.merchant[1]), r: 3.4 });
    }
    if (restoring) return;
    (def.offers || []).forEach(([x, z], i) => { const bias = 1 + this.rIdx(); const inst = this.rollWeapon(bias + (i === 0 ? 0 : 0)); const price = Math.round(WEAPONS[inst.id].price * [1, 1.5, 2.2, 3.4][inst.rarity] * (1 + this.rIdx() * 0.15)); this.makeWeaponItem(x, z, inst, price); });
    this.shopState = { healed: 0, ammoBought: 0, upgradedW: 0 }; this.shopUps = this.rollUpgrades(2, 'shop').map(c => ({ ...c, price: [55, 95, 150, 240][c.rarity] + this.rIdx() * 15 }));
  }
  rollWeapon(tier: number): WeaponInst {
    const g = this.g; const pool = WEAPON_IDS.filter(id => WEAPONS[id].unlock === 0 || g.save.unlocked.includes(id)); const have = g.wp.filter(Boolean).map(w => w!.id); const cand = pool.filter(id => !have.includes(id)); const list = cand.length ? cand : pool; const id = list[Math.floor(Math.random() * list.length)];
    const wts = this.cycle>0 ? this.cycle===1 ? [20,29,33,18] : [8,19,38,35] : tier<=1 ? [58,28,11,3] : tier===2 ? [40,33,20,7] : [28,33,27,12]; let r = Math.random() * 100, rar = 0; for (let i = 0; i < 4; i++) { r -= wts[i]; if (r <= 0) { rar = i; break; } }
    const w=g.newWeapon(id,rar); w.lvl=Math.min(3,this.cycle); return w;
  }
  // ============ Recompensas ============
  rollUpgrades(n: number, mode: 'normal' | 'boss' | 'shop' = 'normal'): Choice[] {
    const g = this.g; const t = this.idx; const wts = mode === 'boss' ? [0, 40, 45, 15] : t < 3 ? [62, 28, 9, 1] : t < 8 ? [44, 33, 18, 5] : [32, 35, 24, 9];
    const available = UPGRADES.filter(u => (g.ups.get(u.id) || 0) < (u.max || 1));
    const out: Choice[] = [];
    const equipped = g.wp.filter(w => w?.el);
    const groups = ['elementos', 'arsenal', 'sobrevivencia'];
    while (out.length < n && available.length) {
      const category = mode === 'normal' ? groups[out.length] : undefined;
      const matching = available.filter(u => u.cat === category);
      let pool = matching.length ? matching : available;
      const linked = pool.filter(u => u.el && equipped.some(w => w?.el === u.el));
      if (category === 'elementos' && linked.length) pool = linked;

      const weights = pool.map(u => wts[u.rarity] + (mode === 'boss' ? 0 : .01));
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      let roll = Math.random() * total;
      const u = pool.find((_, i) => (roll -= weights[i]) < 0) ?? pool[0];
      available.splice(available.indexOf(u), 1);
      const partner = u.el && equipped.find(w => w?.el === u.el);
      out.push({
        id: u.id, name: u.name, desc: u.desc, rarity: u.rarity, cat: u.cat, glyph: u.glyph,
        el: u.el, behavior: u.behavior, owned: g.ups.get(u.id) || 0,
        synergy: partner && u.cat === 'elementos' ? WEAPONS[partner.id].name : undefined
      });
    }
    return out;
  }
  applyUpgrade(id: string) {
    const g = this.g; const u = UPGRADES.find(x => x.id === id); if (!u) return; const hpBefore = g.maxHpTotal(); u.apply(g.mods); g.ups.set(id, (g.ups.get(id) || 0) + 1);
    const diff = g.maxHpTotal() - hpBefore; if (diff > 0) g.player.hp += diff; if (id === 'coracao') g.player.hp = Math.min(g.maxHpTotal(), g.player.hp + 25); if (u.id === 'egide' || u.id === 'vinganca') g.player.shield = g.mods.maxShield;
    for (const w of g.wp) if (w) { w.reserve = Math.min(w.reserve, g.reserveMax(w)); if (id === 'bolsa') w.mag = g.magSize(w); }
    g.player.dashCharges = Math.max(g.player.dashCharges, Math.min(g.mods.dashCharges, g.player.dashCharges + (id === 'passo' ? 1 : 0)));
  }
  showReward(title: string, boss = false) { const g = this.g; const choices = this.rollUpgrades(3, boss ? 'boss' : 'normal'); ui.set({ reward: { title, choices } }); g.setUIState('reward'); this.checkpoint(); audio.play('reward'); }
  pickReward(i: number) { const g = this.g; const r = ui.get().reward; if (!r) return; const c = r.choices[i]; if (!c) return; this.applyUpgrade(c.id); audio.play('buy'); g.backToPlay(); g.banner(`${c.name} adquirido`, 2.2); g.pushHud(true); this.afterReward(); }
  afterReward() { const def = this.mapDef; if (def.kind === 'arena' || def.kind === 'boss') { if(!this.g.expedition?.guest)this.g.map.portal.setActive(true); ui.get().hud.objective=this.g.expedition?'Atravessem juntos o portal':'Atravesse o portal'; const pi = this.ints.find(i => i.kind === 'portal'); if (pi) pi.used = false; this.g.banner('O portal está aberto', 2.4); audio.play('portal'); } this.checkpoint(); }
  // ============ Encontros ============
  spawnWave(i: number) {
    const g = this.g, def = this.mapDef; const vars = def.waves[i]; const v = replayWave(def,i,this.stageSeed()) ?? vars[Math.floor(Math.random() * vars.length)]; const list: string[] = []; for (const [id, n] of v) for (let k = 0; k < n; k++) list.push(id);
    const sp = def.spawns.filter(([x, z]) => Math.hypot(x - g.player.pos.x, z - g.player.pos.z) > 13); const spots = sp.length >= 3 ? sp : def.spawns; const order = [...spots].sort(() => Math.random() - 0.5);
    if(!def.r11 && i===0 && (def.id==='ash1'||def.id==='ash2')){
      const intro:[number,number][]=def.id==='ash1'?[[-14,10],[2,8],[-2,6]]:[[-7,18],[7,18],[0,10],[23,7]];
      order.unshift(...intro.filter(([x,z])=>Math.hypot(x-g.player.pos.x,z-g.player.pos.z)>8));
    }
    list.sort((a, b) => ENEMIES[b].tier - ENEMIES[a].tier).forEach((id, k) => { const [x, z] = order[k % order.length]; const jx = (Math.random() - 0.5) * 2.4 * Math.floor(k / order.length + 0.5), jz = (Math.random() - 0.5) * 2.4 * Math.floor(k / order.length + 0.5); let fx = x + jx, fz = z + jz; if (g.nav.idx(fx, fz) < 0 || !g.nav.ok[g.nav.idx(fx, fz)]) { fx = x; fz = z; } this.enc.pend.push({ t: 0.2 + k * 0.32, id, x: fx, z: fz }); });
    this.enc.wave = i; this.enc.size = list.length; this.enc.state = 'active'; if (i > 0 || true) g.banner(i === def.waves.length - 1 ? 'Última onda' : `Onda ${i + 1} de ${def.waves.length}`, 1.8); audio.play('portal', { vol: 0.35 });
  }
  updateEncounter(dt: number) {
    if(this.sentinelaTest) return;
    if (this.forjaTest) { audio.intensity = this.g.forjaVigia && !this.g.forjaVigia.dead ? 0.85 : 0.2; return; }
    const g = this.g, def = this.mapDef, e = this.enc;
    if (e.state==='cleared' && !this.won && !g.map.portal.active) {
      e.t-=dt;
      if(e.t<=0&&!g.expedition?.downed&&!g.expedition?.peerDown){if(def.kind==='boss'&&this.idx===STAGES.length-1){this.won=true;this.finish(true);}else this.showReward(def.kind==='boss'?'Espólio do guardião':'Melhoria de Combate',def.kind==='boss');}
      return;
    }
    if (def.kind === 'boss') {
      if (e.state === 'wait') { e.t -= dt; if (e.t <= 0 && !this.bossSpawned) this.spawnBoss(); } audio.intensity = g.boss ? 1 : 0.2; return;
    }
    if (def.kind !== 'arena') { audio.intensity = def.kind === 'sanct' ? 0.15 : 0; return; }
    if (e.state === 'wait') { e.t -= dt; if (e.t <= 0) this.spawnWave(0); return; }
    if (e.state !== 'active') { audio.intensity = 0.1; return; }
    for (let i = e.pend.length - 1; i >= 0; i--) { const p = e.pend[i]; p.t -= dt; if (p.t <= 0) { g.spawnEnemy(p.id, p.x, p.z); e.pend.splice(i, 1); } }
    const alive = g.enemies.filter(x => !x.dead && !x.rewardless).length; audio.intensity = 1;
    if (!e.pend.length) { const last = e.wave >= def.waves.length - 1; if (alive === 0) { e.next += dt; if (e.next > (last ? 0.55 : 0.74)) { e.next = 0; if (last) this.clearEncounter(); else this.spawnWave(e.wave + 1); } } else if (!last && alive <= Math.max(1, Math.floor(e.size * 0.25))) { e.next += dt * 0.5; if (e.next > 2) { e.next = 0; this.spawnWave(e.wave + 1); } } else e.next = 0; }
  }
  clearEncounter() {
    const g = this.g, def = this.mapDef; this.enc.state = 'cleared'; this.arenasDone++; g.sfx('portal'); if (g.mods.encounterHeal > 0) { g.healPlayer(g.maxHpTotal() * g.mods.encounterHeal); g.banner('Encontro concluído — vida restaurada', 2.4); } else g.banner('Encontro concluído', 2.2);
    ui.get().hud.objective = 'Escolha uma melhoria e siga ao portal'; if (def.loot[0] && Math.random() < 0.75) this.makeWeaponItem(def.loot[0][0], def.loot[0][1], this.rollWeapon(1 + this.rIdx()), 0, true);
    this.enc.t=1.3;
  }
  spawnBoss() {
    const g = this.g, def = this.mapDef; this.bossSpawned = true; const [x, z] = def.bossAt!; const hpBase = Math.round([2100, 2600, 3200][this.rIdx()] * (1 + this.cycle * .32)); let b: Boss;
    if (def.boss === 'kargan') b = new Kargan(g, x, z, hpBase); else if (def.boss === 'vyra') b = new Vyra(g, x, z, hpBase); else b = new Aetherion(g, x, z, hpBase);
    g.boss = b; g.bossR12?.start(b); this.enc.state = 'active'; g.banner(`${b.name.toUpperCase()}, ${b.title.toUpperCase()}`, 3.4); g.sfx('roar', b.pos, 1); audio.intensity = 1; g.shake(0.3);
  }
  tickGambleDrop(dt: number) { const d = this.gambleDrop; if (!d) return; d.wheel.rotation.z += dt * 3; if (d.obj.position.y > d.targetY) { d.vy += 22 * dt; d.obj.position.y = Math.max(d.targetY, d.obj.position.y - d.vy * dt); if (d.obj.position.y <= d.targetY) { this.g.fx.ring(d.obj.position.x, d.targetY + 0.1, d.obj.position.z, 0xffa63d, 0.5, 5, 0.6); this.g.sfx('hit', d.obj.position, 0.8); this.g.shake(0.25); } } }
  onBossDead(b: Boss) {
    const g = this.g; this.enc.state = 'cleared'; this.arenasDone++; for (let i = 0; i < 24; i++) this.dropGold(b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 2, (Math.random() - 0.5) * 6)), 8); g.sfx('victory'); ui.get().hud.objective = 'Escolha uma recompensa';
    const final = this.idx === STAGES.length - 1; const pos = new THREE.Vector3(this.mapDef.bossAt![0],0,this.mapDef.bossAt![1]); const m = g.map; const pp = m.portal.group; pp.position.set(pos.x, g.col.groundAt(pos.x, pos.z, 0.5, 30, 0.5), pos.z); pp.visible = true;
    const pi = this.ints.find(i => i.kind === 'portal'); if (pi) pi.pos.set(pp.position.x, pp.position.y, pp.position.z);
    if (final) { pp.visible=false; g.banner('O núcleo foi destruído', 4); if(g.expedition?.downed||g.expedition?.peerDown){this.enc.t=0;return;}this.won = true; this.finish(true); return; }
    g.banner(`${b.name} foi derrotado`, 3); this.enc.t=2;
    // Roleta da Forja cai onde o boss morreu (ou no ponto alcancavel mais proximo)
    const bd = this.mapDef.b; let gx = Math.max(bd.x0 + 4, Math.min(bd.x1 - 4, b.pos.x)); let gz = Math.max(bd.z0 + 4, Math.min(bd.z1 - 4, b.pos.z));
    let gy = g.col.groundAt(gx, gz, 0.5, 30, 0.5); if (!isFinite(gy) || gy < -2) { gx = pos.x; gz = pos.z; gy = g.col.groundAt(gx, gz, 0.5, 30, 0.5); }
    const machine = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.6), new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.8 }));
    base.position.y = 0.55; const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 20), new THREE.MeshStandardMaterial({ color: 0xffa63d, emissive: 0xff7a1a, emissiveIntensity: 1.2 }));
    wheel.position.y = 1.7; machine.add(base, wheel); machine.position.set(gx, gy + 14, gz); g.scene.add(machine);
    this.gambleDrop = { obj: machine, wheel, targetY: gy, vy: 0 };
    this.ints.push({ kind: 'gamble', pos: new THREE.Vector3(gx, gy, gz), r: 3.4 });
    ui.get().hud.objective = 'A Roleta da Forja caiu! Aposte sua arma (segure E) ou siga pelo portal';
  }
  // ============ Eliminações / drops ============
  routeCell=-1; routeTime=0; gambleDrop: { obj: THREE.Group; wheel: THREE.Mesh; targetY: number; vy: number } | null = null;
  waitRelease=false; dryKills=0;
  lastKill=-10; chainCount=0;
  killStreak() {
    const g = this.g;
    if(g.ups.has('mare')){g.qCd=Math.max(0,g.qCd-.65);g.fCd=Math.max(0,g.fCd-.65)}
    this.chainCount=g.time-this.lastKill<=3.5?this.chainCount+1:1;
    this.lastKill=g.time;
    if (g.ups.has('refluxo') && this.chainCount % 3 === 0) g.healPlayer(8);
    if(this.chainCount>=2){
      g.qCd=Math.max(0,g.qCd-.8); g.fCd=Math.max(0,g.fCd-.8);
      g.reactionBanner(this.chainCount+'× EM SÉRIE   ·   −0,8 s   Q / F','comb');
    }
  }
  onKill(t: Target) {
    const g = this.g; if (t.isBoss) return; const e = t as Enemy; if (e.dummy) { g.stats.kills--; this.dummyRespawn.push({ t: 3, x: e.pos.x, z: e.pos.z }); this.tut('dummykill'); return; }
    this.killStreak();
    const drop=e.pos.y<0?g.player.pos.clone():e.pos.clone();
    drop.y+=1;
    const gold=Math.round(e.def.gold*(.8+Math.random()*.5)*g.mods.goldMul);
    this.dropGold(drop,Math.max(1,Math.ceil(gold/4)),gold);
    const low=g.wp.some(w=>w && w.reserve+w.mag<=2*g.magSize(w));
    const need=g.wp.some(w=>w && w.reserve<g.reserveMax(w));
    if(need && (low || ++this.dryKills>=3 || Math.random()<.48)){
      this.dropPick(drop,'ammo',1);this.dryKills=0;
    }
    if(Math.random()<(g.player.hp<g.maxHpTotal()*.4?.55:.23))this.dropPick(drop,'hp',18);
  }
  dropGold(pos: THREE.Vector3, n: number, total = 0) { const each = total ? Math.max(1, Math.round(total / n)) : 3; for (let i = 0; i < n; i++) this.dropPick(pos, 'gold', each); }
  dropPick(pos: THREE.Vector3, kind: Pickup['kind'], val: number) {
    const g = this.g; let mesh: THREE.Object3D;
    if (kind === 'gold') mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10).rotateX(Math.PI / 2), new THREE.MeshToonMaterial({ color: 0xf2c15a, emissive: 0xb58b4f, emissiveIntensity: 0.9, gradientMap: D.toon(0).gradientMap }));
    else {
      mesh=relic(kind==='hp'?'Elixir':'Flux');
      mesh.add(D.glowSprite(kind==='hp'?0xff4a32:0x41e5ff,1.45,.55));
    }
    mesh.position.copy(pos); g.pickupMeshes.add(mesh); this.picks.push({ mesh, pos: pos.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 6, 4 + Math.random() * 3, (Math.random() - 0.5) * 6), kind, val, t: 0 });
  }
  pickups(dt: number) {
    const g = this.g, pl = g.player.pos;
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const p = this.picks[i]; p.t += dt; const d = Math.hypot(pl.x - p.pos.x, pl.z - p.pos.z, (pl.y + 1 - p.pos.y) * 0.7);
      const useful=!g.downed&&(p.kind==='gold'||(p.kind==='hp'?g.player.hp<g.maxHpTotal():g.wp.some(w=>w&&w.reserve<g.reserveMax(w))));
      const magnet=useful && p.t>.28 && d<(p.kind==='ammo'?13:8);
      if (magnet) { const dir = new THREE.Vector3(pl.x - p.pos.x, pl.y + 1 - p.pos.y, pl.z - p.pos.z).normalize(); p.vel.lerp(dir.multiplyScalar(12 + (7 - d) * 3), Math.min(1, dt * 9)); }
      else { p.vel.y -= 22 * dt; const gy = g.col.groundAt(p.pos.x, p.pos.z, 0.2, p.pos.y, 0.4) + 0.25; if (p.pos.y + p.vel.y * dt < gy) { p.pos.y = gy; p.vel.y *= -0.35; p.vel.x *= 0.7; p.vel.z *= 0.7; if (Math.abs(p.vel.y) < 0.8) p.vel.y = 0; } }
      if(!magnet && Math.abs(p.vel.y)<.85){
        p.vel.x*=Math.exp(-9*dt);p.vel.z*=Math.exp(-9*dt);
        for(const other of this.picks){
          if(other===p || Math.abs(other.pos.y-p.pos.y)>.6)continue;
          const x=p.pos.x-other.pos.x,z=p.pos.z-other.pos.z,r=Math.hypot(x,z);
          if(r>0 && r<.64){p.vel.x+=x/r*(.64-r)*dt*20;p.vel.z+=z/r*(.64-r)*dt*20}
        }
      }
      const nx=p.pos.x+p.vel.x*dt,nz=p.pos.z+p.vel.z*dt;
      if(magnet || g.col.groundAt(nx,nz,.1,30,.1)>-7){p.pos.x=nx;p.pos.z=nz}
      p.pos.y+=p.vel.y*dt;
      if(p.pos.y< -3){p.pos.copy(g.player.lastSafe);p.pos.y+=.5;p.vel.set(0,0,0)}
      p.mesh.position.copy(p.pos); p.mesh.rotation.y += dt * 2;
      if (useful && d < 1.3) {
        if (p.kind === 'gold') { g.gold += p.val; g.stats.gold += p.val; g.expedition?.shareGold(p.val); g.sfx('gold', undefined, 0.5); } else if (p.kind === 'hp') { if (g.player.hp >= g.maxHpTotal()) { continue; } g.healPlayer(p.val); g.sfx('pickup', undefined, 0.6); g.fx.burst(pl.x, pl.y + 1, pl.z, 10, 3, 0.5, 0.2, 0xff7a5a, -1, 0.6); }
        else { const w = g.wp[g.cur]; const w2 = g.wp[1 - g.cur]; let given = false; for (const x of [w, w2]) if (x) { const mx = g.reserveMax(x); if (x.reserve < mx) { x.reserve = Math.min(mx, x.reserve + Math.max(2, Math.round(g.magSize(x) * 1.25))); given = true; } } if (!given) continue; g.sfx('pickup', undefined, 0.6); }
        g.pickupMeshes.remove(p.mesh); this.picks.splice(i, 1); this.saveSafeRoom();
      }
    }
  }
  openSecretForge(from: THREE.Vector3) {
    const gate=this.g.map?.secretForge;
    if(!gate||this.g.expedition?.guest||this.secretForge!==0||!atForgeRune(from))return;
    this.secretForge=secretNext(this.secretForge,'open');
    gate.open(); this.ints.filter(i=>i.kind==='forgeRune').forEach(i=>i.used=true);
    this.g.sfx('core_open',from,.75); this.g.banner('Uma parede falsa cedeu…',2.8);
    this.checkpoint();
  }
  syncSecretForge(state: SecretState | undefined, frame: SecretVigiaFrame | null | undefined) {
    const g=this.g,gate=g.map?.secretForge;
    if(!gate||state===undefined||!Number.isInteger(state)||state<0||state>3)return;
    if(state&&!this.secretForge){g.banner('Seu aliado encontrou a passagem secreta',2.4);g.sfx('core_open',undefined,.7);}
    this.secretForge=state;
    if(state){gate.open();this.ints.filter(i=>i.kind==='forgeRune').forEach(i=>i.used=true);}
    if(frame){if(!g.forjaVigia)g.forjaVigia=new VigiaComporta(g,()=>{},true);g.forjaVigia.applySecretFrame(frame);}
    else if(g.forjaVigia){g.forjaVigia.dispose();g.forjaVigia=null;}
  }
  private updateSecretForge() {
    const g=this.g,p=g.expedition?.remote;
    if(this.secretForge!==1 || !(insideSecret(g.player.pos)||(p&&insideSecret(p))))return;
    this.secretForge=secretNext(this.secretForge,'enter');
    g.forjaVigia=new VigiaComporta(g,()=>{
      if(this.secretForge!==2)return;
      this.secretForge=secretNext(this.secretForge,'defeat');
      g.gold+=SECRET_REWARD;g.stats.gold+=SECRET_REWARD;g.stats.kills++;
      g.expedition?.shareGold(SECRET_REWARD);g.sfx('victory');
      g.banner('Vigia derrotado · +'+SECRET_REWARD+' ouro',3.5);this.checkpoint();
    },true);
    if(g.expedition){g.forjaVigia.hp=760;g.forjaVigia.maxHp=760;}
    g.banner('Câmara secreta · Vigia da Comporta',3);
  }
  // ============ Interações ============
  nearestInt(): Int | null {
    const g = this.g, p = g.player.pos; const f = new THREE.Vector3(0, 0, -1).applyQuaternion(g.camera.quaternion); let best: Int | null = null, bd = 1e9;
    for (const it of this.ints) { if (it.used && it.kind !== 'portal') continue; const dx = it.pos.x - p.x, dz = it.pos.z - p.z, d = Math.hypot(dx, dz); if (d > it.r || Math.abs(it.pos.y - p.y) > 4) continue; const dot = (dx * f.x + dz * f.z) / (d || 1); if (d > 1.6 && dot < 0.25) continue; if (d < bd) { bd = d; best = it; } }
    return best;
  }
  updateInteract(dt: number) {
    const g = this.g, gate=g.map.portal, pos=g.player.pos, origin=gate.group.position;
    if(g.chatOpen||g.downed||g.expedition?.canRescue){this.holdE=0;this.ePrev=false;ui.get().hud.prompt=null;ui.get().hud.compare=null;return;}
    // Volume local independente da câmera, do foco de interação e do botão E.
    if (gate.active && gate.group.visible && g.state==='playing' && this.idx<STAGES.length-1 &&
        Math.abs(pos.z-origin.z)<.84 && Math.abs(pos.x-origin.x)<1.85 &&
        pos.y>=origin.y-.45 && pos.y<origin.y+3.9) {
      if (g.expedition) {
        if (!g.expedition.ready) g.expedition.vote();
      } else {
        this.nextStage();
        return;
      }
    }
    const hud = ui.get().hud; const it = this.nearestInt(); const touchInteract = g.touch?.readInteract(); const eDown = touchInteract || g.keys.has('KeyE') || !!g.padState?.interact; const edge = eDown && !this.ePrev; this.ePrev = eDown; if(!eDown)this.waitRelease=false;
    hud.prompt = null; hud.compare = null; if (!it) { this.holdE = 0; return; }
    const portalOn = g.map.portal.active;
    switch (it.kind) {
      case 'portal': {
        const ex=g.expedition;
        if(ex&&portalOn){hud.prompt={text:ex.ready?'Confirmado · Esperando seu aliado':'Entre no portal ou confirme aqui',key:ex.ready?'':'E',hold:0};if(edge&&ex.atPortal(pos))ex.vote();}
        else hud.prompt={text:portalOn?'Entre no círculo para atravessar':this.forjaTest?'Saída selada · derrote o Vigia da Comporta':'Portal selado · conclua o encontro',key:'',hold:0};break;
      }
      case 'forgeRune': {
        hud.prompt={text:'Inspecionar o selo rachado',key:'E',hold:0};
        if(edge){if(g.expedition?.guest)g.expedition.openForgeRune();else this.openSecretForge(pos);}
        break;
      }
      case 'gamble': {
        const cur = g.wp[g.cur];
        hud.prompt = { text: cur ? `Roleta da Forja: segure para apostar a ${WEAPONS[cur.id].name} (10% jackpot lendário)` : 'Roleta da Forja: equipe uma arma para apostar', key: 'E', hold: this.holdE / 1.0 };
        if (cur && eDown && !this.waitRelease) { this.holdE += dt; if (this.holdE >= 1.0) { this.holdE = 0; this.waitRelease = true; this.gambleWeapon(); } } else if (!eDown) this.holdE = 0;
        break; }
      case 'recover': hud.prompt = { text: it.used ? 'Fonte de recuperação esgotada' : 'Segure para recuperar vida e munição', key: 'E', hold: this.holdE / 1.0 };
        if (!it.used && eDown && !this.waitRelease) { this.holdE += dt; if (this.holdE >= 1.0) { this.holdE = 0; this.waitRelease = true; it.used = true; g.healPlayer(g.maxHpTotal() * 0.5); for (const w of g.wp) if (w) { w.mag = g.magSize(w); w.reserve = g.reserveMax(w); } g.banner('Vida e munição recuperadas', 2.2); g.sfx('buy'); this.saveSafeRoom(); } } else if (!eDown) this.holdE = 0;
        break;
      case 'chest': hud.prompt = { text: 'Abrir baú', key: 'E', hold: 0 }; if (edge) this.openChest(it); break;
      case 'merchant': hud.prompt = { text: 'Negociar com o Ferreiro Errante', key: 'E', hold: 0 }; if (edge) this.openShop(); break;
      case 'altar': hud.prompt = { text: 'Altar de Essência', key: 'E', hold: 0 }; if (edge) { ui.set({ sub: null }); g.setUIState('altar'); } break;
      case 'weapon': {
        const w = it.inst!, price = it.price || 0, cur = g.wp[g.cur]; const bst = g.wstat(w)!; hud.compare = { a: g.wstat(cur), b: bst, price, free: !!it.free || price === 0 };
        const afford = g.gold >= price; hud.prompt = { text: price > 0 ? (afford ? 'Segure para comprar' : 'Ouro insuficiente') : (g.wp[0] && g.wp[1] ? 'Segure para substituir ' + (cur ? WEAPONS[cur.id].name : '') : 'Segure para equipar'), key: 'E', hold: this.holdE / 0.6, price: price || undefined };
        if (eDown && !this.waitRelease) { this.holdE += dt; if (this.holdE >= 0.6) { this.holdE = 0; this.waitRelease=true; this.takeWeapon(it); } } else this.holdE = 0; if (edge && !afford && price > 0) { g.sfx('deny'); g.banner('Ouro insuficiente', 1.2); }
        break; }
    }
    if (it.kind !== 'weapon' && it.kind !== 'gamble' && it.kind !== 'recover') this.holdE = 0;
  }
  gambleWeapon() {
    const g = this.g; const cur = g.wp[g.cur]; if (!cur) return;
    const roll = Math.random(); const name = WEAPONS[cur.id].name;
    if (roll < 0.10) { cur.rarity = 3; cur.lvl += 3; cur.jackpot = true; g.banner(`JACKPOT! ${name} lendária com TODOS os elementos!`, 3); g.sfx('buy'); }
    else if (roll < 0.35) { cur.rarity = Math.min(3, cur.rarity + 1); cur.lvl += 1; g.banner(`A forja sorriu: ${name} subiu de raridade!`, 2.5); g.sfx('buy'); }
    else if (roll < 0.70) { cur.el = (['fire','elec','poison'] as const)[Math.floor(Math.random()*3)]; g.banner(`Elemento reforjado: ${name} agora é ${cur.el === 'fire' ? 'fogo' : cur.el === 'elec' ? 'eletricidade' : 'veneno'}`, 2.5); g.sfx('pickup'); }
    else { const other = g.wp[1 - g.cur]; if (other) { g.wp[g.cur] = null; g.cur = 1 - g.cur; g.banner(`A forja consumiu a ${name}...`, 2.5); } else { cur.rarity = 0; cur.lvl = 0; cur.jackpot = false; g.banner(`A forja devolveu a ${name} quebrada (raridade comum)`, 2.5); } g.sfx('deny'); }
    cur.mag = Math.min(cur.mag, g.magSize(cur)); g.equipView(); this.saveSafeRoom();
  }
  takeWeapon(it: Int) {
    const g = this.g; if(it.used||g.expedition?.weapon(it)) return; const price = it.price || 0; if (g.gold < price) { g.sfx('deny'); return; } g.gold -= price; const inst = it.inst!; inst.mag = g.magSize(inst); inst.reserve = Math.round(g.reserveMax(inst) * (price > 0 ? 1 : 0.7));
    let slot = g.wp[0] ? (g.wp[1] ? g.cur : 1) : 0; const old = g.wp[slot]; g.wp[slot] = inst; if (slot !== g.cur) g.cur = slot; g.vm.reloadPhase=0; g.reloadT = 0; g.swapT = 0.4; g.equipView();
    // O suporte liberado recebe a arma anterior e perde a colisão antiga.
    const box=g.col.boxes.findIndex(b=>b.x===it.pos.x && b.z===it.pos.z && b.w===1.3 && b.d===1.3);
    if(box>=0)g.col.boxes.splice(box,1);
    if(old)this.makeWeaponItem(it.pos.x,it.pos.z,{...old},0,true);
    it.used = true; if (it.group) g.pickupMeshes.remove(it.group); g.fx.flash(it.pos.x, it.pos.y + 1.5, it.pos.z, 0xffe0a0, 1, 4, 0.4, 1); g.sfx(price > 0 ? 'buy' : 'pickup'); g.banner(inst.id==='lira'?'Q · Raio atinge até 4 alvos à frente':inst.id==='dalia'?'F · Seiva drena vida dos inimigos próximos':`${WEAPONS[inst.id].name} equipada`, 1.8); this.tut('rack');
    this.saveSafeRoom();
  }
  openChest(it: Int) {
    const g = this.g; if(it.used||g.expedition?.chest(it)) return; it.used = true; g.sfx('chest', it.pos, 1); const p = it.pos.clone().setY(it.pos.y + 1.4); g.fx.burst(p.x, p.y, p.z, 40, 7, 0.9, 0.3, 0xf2c15a, 8, 1); g.fx.flash(p.x, p.y, p.z, 0xf2c15a, 1, 5, 0.4, 1); if (it.group) { it.group.children[1] && (it.group.children[1].visible = false); it.group.rotation.x = -0.06; }
    this.dropGold(p, 8, Math.round((26 + this.idx * 4) * g.mods.goldMul)); this.dropPick(p, 'ammo', 1); this.dropPick(p, 'ammo', 1); if (Math.random() < 0.55) this.dropPick(p, 'hp', 15);
    if (Math.random() < 0.3) { const px = it.pos.x + 2.4, pz = it.pos.z; this.makeWeaponItem(px, pz, this.rollWeapon(1 + this.rIdx()), 0, true); g.banner('O baú continha uma arma', 2); }
    this.saveSafeRoom();
  }
  nextStage() {
    if (this.forjaTest || this.karganTest || this.sentinelaTest) { if (this.g.map.portal.active && this.g.state === 'playing') { this.g.sfx('portal'); this.g.banner('Arena concluída — voltando ao menu', 2.4); setTimeout(() => this.toMenu(), 650); } return; }
    const g = this.g; if (g.expedition || this.idx >= STAGES.length - 1 || !g.map.portal.active || g.state!=='playing' ||
        (this.mapDef.kind!=='shop' && this.mapDef.kind!=='sanct' && this.enc.state!=='cleared')) return;
    this.saveSafeRoom(); g.map.portal.begin(); this.tut('portal');
    const portalIt = this.ints.find(i => i.kind === 'portal'); if (portalIt) portalIt.used = true; g.sfx('portal');
    if (STAGES[this.idx + 1] === 'ash1' && this.idx === 0) { g.save.tutorialDone = true; writeSave(g.save); } this.go(this.idx + 1);
  }
  // ============ Loja ============
  private shopQuoteSerial = 0;
  private rarityOffer: {
    id: string; stage: number; slot: number; weapon: WeaponInst; terms: NonNullable<ReturnType<typeof rarityTerms>>;
  } | null = null;
  openShop() {
    const g = this.g; const r = this.rIdx(); const heal = Math.round(35 + r * 15 + this.shopState.healed * 12); const ammo = Math.round(24 + r * 8); const w = g.wp[g.cur]; const up = Math.round((70 + r * 30) * (1 + (w?.lvl || 0) * 0.7));
    const mhp = g.maxHpTotal();
    const terms = rarityTerms(w, r);
    this.rarityOffer = w && terms ? { id: 'rarity:' + ++this.shopQuoteSerial, stage: this.idx, slot: g.cur, weapon: w, terms } : null;
    const next = terms ? RARITY[terms.next] : null;
    ui.set({ message: '', shop: { gold: g.gold, items: this.shopUps.filter(x => !x.sold), services: [
      { id: 'heal', name: 'Remendar feridas', desc: `Recupera 60% da vida (${Math.round(mhp * 0.6)})`, price: heal, enabled: g.player.hp < mhp, note: g.player.hp >= mhp ? 'Vida cheia' : undefined },
      { id: 'ammo', name: 'Reabastecer munição', desc: 'Enche a reserva de todas as armas', price: ammo, enabled: g.wp.some(x => x && x.reserve < g.reserveMax(x)), note: 'Reserva cheia' },
      { id: 'upW', name: w ? `Aprimorar ${WEAPONS[w.id].name}` : 'Aprimorar arma', desc: w ? `Nível ${w.lvl} → ${w.lvl + 1}: +12% de dano` : '—', price: up, enabled: !!w && w.lvl < 3, note: w && w.lvl >= 3 ? 'Nível máximo' : undefined },
      { id: this.rarityOffer?.id ?? 'rarity:off', name: 'Elevar raridade da arma',
        desc: w && next ? `${WEAPONS[w.id].name}: ${RARITY[w.rarity].name} → ${next.name}. Mais dano e capacidade${terms?.next === RARITY.length - 1 ? ' · libera o traço lendário' : ''}.` : '',
        price: terms?.price ?? 0, enabled: !!this.rarityOffer, note: w ? 'Raridade lendária: no máximo' : 'Nenhuma arma equipada' }
    ] } });
    const npc = this.npcs[0]; if (npc?.acts.Cheer) { npc.acts.Cheer.reset().setLoop(THREE.LoopOnce, 1).play(); } g.setUIState('shop');
  }
  buy(id: string) {
    const g = this.g; const { shop: sh, screen } = ui.get(); if (!sh || screen !== 'shop' || g.state !== 'ui' || this.mapDef?.kind !== 'shop') return;
    const hudRefresh = () => { this.openShopRefresh(); g.pushHud(true); this.checkpoint(); };
    if (id.startsWith('rarity:')) {
      const offer = this.rarityOffer;
      if (!offer || offer.id !== id || offer.stage !== this.idx || offer.slot !== g.cur || offer.weapon !== g.wp[g.cur]) return;
      const result = purchaseRarity(offer.weapon, g, offer.terms, this.rIdx());
      if (result !== 'ok') { if (result === 'funds') { audio.play('deny'); ui.set({ message: 'Ouro insuficiente' }); } return; }
      this.rarityOffer = null;
      audio.play('buy'); hudRefresh();
      const message = `${WEAPONS[offer.weapon.id].name} agora é ${RARITY[offer.weapon.rarity].name}`;
      g.banner(message, 2.8); ui.set({ message });
      return;
    }
    if (id.startsWith('up:')) { const it = this.shopUps.find(x => x.id === id.slice(3)); if (!it || it.sold) return; if (g.gold < (it.price || 0)) { audio.play('deny'); ui.set({ message: 'Ouro insuficiente' }); return; } g.gold -= it.price || 0; it.sold = true; this.applyUpgrade(it.id); audio.play('buy'); hudRefresh(); return; }
    const svc = sh.services.find(s => s.id === id); if (!svc || !svc.enabled) return; if (g.gold < svc.price) { audio.play('deny'); ui.set({ message: 'Ouro insuficiente' }); return; }
    g.gold -= svc.price; audio.play('buy'); const mhp = g.maxHpTotal();
    if (id === 'heal') { g.healPlayer(mhp * 0.6); this.shopState.healed++; } if (id === 'ammo') { for (const w of g.wp) if (w) w.reserve = g.reserveMax(w); } if (id === 'upW') { const w = g.wp[g.cur]; if (w) { w.lvl++; } }
    hudRefresh();
  }
  openShopRefresh() { const keep = this.g.state; this.g.state = 'ui'; this.openShop(); this.g.state = keep; }
  // ============ Altar (meta) ============
  buyMeta(id: string) { const g = this.g; const m = META.find(x => x.id === id)!; const lvl = g.save.meta[id] || 0; if (lvl >= m.max) return; const c = m.cost(lvl); if (g.save.essence < c) { audio.play('deny'); return; } g.save.essence -= c; g.save.meta[id] = lvl + 1; writeSave(g.save); audio.play('buy'); ui.set({ save: { ...g.save } }); }
  unlockW(id: string) { const g = this.g; const w = WEAPONS[id]; if (g.save.unlocked.includes(id) || g.save.essence < w.unlock) { audio.play('deny'); return; } g.save.essence -= w.unlock; g.save.unlocked.push(id); writeSave(g.save); audio.play('reward'); ui.set({ save: { ...g.save } }); }
  // ============ Tutorial ============
  tut(step: string) {
    if (this.idx !== 0) return; const t = this.tutC; t[step] = (t[step] || 0) + 1; this.checkTut();
  }
  checkTut() {
    const g = this.g, hud = ui.get().hud; let guard = 0;
    while (this.tutI < TUT.length && guard++ < 12) {
      const id = TUT[this.tutI][0]; const c = this.tutC; let ok = false;
      switch (id) { case 'move': ok = (c.moved || 0) > 6; break; case 'look': ok = (c.looked || 0) > 2.5; break; case 'jump': ok = (c.jump || 0) > 0; break; case 'sprint': ok = (c.sprint || 0) > 1.2; break; case 'dash': ok = (c.dash || 0) > 0; break; case 'shoot': ok = (c.shoot_hit || 0) >= 4; break; case 'reload': ok = (c.reload || 0) > 0; break; case 'rack': ok = !!g.wp[1]; break; case 'swap': ok = (c.swap || 0) > 0; break; case 'core': ok = (c.core || 0) > 0; break; case 'pulse': ok = (c.pulse || 0) > 0; break; default: ok = false; }
      if (!ok) break; this.tutI++; audio.play('ui');
    }
    const step = TUT[Math.min(this.tutI, TUT.length - 1)]; hud.hint = this.tutI >= TUT.length - 1 && !g.save.tutorialDone ? TUT[TUT.length - 1][1] : step[1]; if(g.touchMode)hud.hint=TOUCH_TUT[Math.min(this.tutI,TOUCH_TUT.length-1)]; hud.hintStep = `${Math.min(this.tutI + 1, TUT.length)}/${TUT.length}`;
    if (this.tutI >= TUT.length - 1) { g.save.tutorialDone = true; }
  }
  // ============ Atualização por quadro ============
  update(dt: number) { this.tickGambleDrop(dt);
    const g = this.g, p = g.player;
    if(this.idx===1||this.idx===2) for(const pad of springs(this.mapDef.id)){
      if(p.onGround && p.pos.y<.3 && Math.hypot(p.pos.x-pad.x,p.pos.z-pad.z)<1.55){
        p.onGround=false;p.vy=17;p.coyote=0;p.dashCharges=g.mods.dashCharges;
        g.sfx('dash');g.banner('Impulso · esquiva restaurada',1);
        g.fx.ring(pad.x,.18,pad.z,0x60eaff,.4,3,.35);
      }
    }
    // Um único campo de distâncias para a onda inteira.
    if(g.enemies.length && this.idx!==0){
      this.routeTime-=dt;
      const cell=g.nav.idx(p.pos.x,p.pos.z);
      if(cell!==this.routeCell && this.routeTime<=0){
        g.nav.field(p.pos.x,p.pos.z);
        this.routeCell=cell;this.routeTime=.22;
      }
    }
    if(!g.expedition?.guest){this.updateEncounter(dt);this.updateSecretForge();} if(g.state!=='playing') return; this.updateInteract(dt);
    for (const n of this.npcs) { n.mixer.update(dt); if (n.root) { const dx = p.pos.x - n.root.position.x, dz = p.pos.z - n.root.position.z; const t = Math.atan2(dx, dz); let d = t - n.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); n.root.rotation.y += d * Math.min(1, dt * 4); } }
    for (const it of this.ints) if (it.item && !it.used) { const t = g.time; it.item.view.root.rotation.y = ['lira','dalia'].includes(it.inst!.id)?Math.atan2(p.pos.x-it.pos.x,p.pos.z-it.pos.z)+Math.sin(t*1.6)*.38:t*.9; it.item.view.root.position.y = 1.9 + Math.sin(t * 2) * 0.08; updateCore(it.item.view, { f: 0, e: 0, p: 0, rarity: it.inst!.rarity, base: it.inst!.el, charge: 0 }, t, true); it.item.beam.rotation.y = t * 0.3; }
    if(!g.expedition?.guest)for (let i = this.dummyRespawn.length - 1; i >= 0; i--) { const d = this.dummyRespawn[i]; d.t -= dt; if (d.t <= 0) { const e = new Enemy(g, 'guardiao', d.x, d.z, 1, 1, true); e.yaw = Math.PI * 0.8; g.enemies.push(e); this.dummyRespawn.splice(i, 1); } }
    // tutorial: contadores de movimento/olhar
    if (this.idx === 0 && !g.expedition) { const c = this.tutC; c.moved = (c.moved || 0) + Math.hypot(p.vel.x, p.vel.z) * dt; c.looked = (c.looked || 0) + Math.abs(Math.atan2(Math.sin(p.yaw - this.tutYaw), Math.cos(p.yaw - this.tutYaw))); this.tutYaw = p.yaw; if (p.sprinting && Math.hypot(p.vel.x, p.vel.z) > 8) c.sprint = (c.sprint || 0) + dt; this.checkTut(); }
    const hud = ui.get().hud; if (this.idx !== 0) { hud.hint = ''; hud.hintStep = ''; }
    if(g.map.secretForge){
      const inRoom=insideSecret(p.pos);
      hud.stage=inRoom?'Câmara secreta da Forja':STAGE_LABEL[STAGES[this.idx]];
      hud.objective=inRoom?(this.secretForge===3?'Vigia derrotado · volte pelo corredor':'Derrote o Vigia da Comporta'):this.mapDef.objective;
    }
    audio.setTheme(this.mapDef.theme === 'sanct' ? 'sanct' : this.mapDef.theme);
  }
  hazards(dt: number) {
    const g = this.g; for (const hz of this.haz) { hz.t -= dt; if (hz.t <= 0) { hz.t = hz.h.period; const gy = g.col.groundAt(hz.h.x, hz.h.z, 0.3, 30, 0.6); g.addZone({ x: hz.h.x, z: hz.h.z, y: gy, r: hz.h.r, warn: hz.h.warn, active: 0.2, burst: hz.h.dmg, el: hz.h.el, color: this.hazardHue(hz.h.el ? EL_COLOR[hz.h.el as El] : 0xff6a2a), kind: 'burst', bolt: hz.h.kind === 'strike' }); if (hz.h.kind === 'vent') g.sfx('telegraph', new THREE.Vector3(hz.h.x, gy, hz.h.z), 0.6); } }
  }
  ambient(dt: number) {
    const g = this.g, m = g.map, f = g.fx, p = g.player.pos;
    for (const e of m.emitters) { const n = e.rate * dt * f.amount; let k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); if (Math.hypot(e.x - p.x, e.z - p.z) > 60) continue;
      while (k-- > 0) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * e.r; const x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r;
        if (e.kind === 'flame') { f.add.emit(x, e.y, z, (Math.random() - 0.5) * 0.4, 1.6 + Math.random(), (Math.random() - 0.5) * 0.4, 0.7, 0.55, 0.05, Math.random() < 0.5 ? e.color : 0xffd080, -0.5, 0.3); if (Math.random() < 0.3) f.smoke.emit(x, e.y + 0.4, z, 0, 0.8, 0, 1.6, 0.3, 1.2, 0x3a302a, 0, 0.6); }
        else if (e.kind === 'ember') f.add.emit(x, e.y, z, (Math.random() - 0.5) * 1, 2 + Math.random() * 3, (Math.random() - 0.5) * 1, 2.2, 0.28, 0.03, Math.random() < 0.7 ? 0xff7a30 : 0xffc060, -0.3, 0.1);
        else if (e.kind === 'spark') { f.add.emit(x, e.y, z, (Math.random() - 0.5) * 3, (Math.random() - 0.3) * 3, (Math.random() - 0.5) * 3, 0.25, 0.2, 0.02, e.color, 0, 1); if (Math.random() < 0.15) f.bolt(new THREE.Vector3(e.x, e.y, e.z), new THREE.Vector3(e.x + (Math.random() - 0.5) * 3, e.y + (Math.random() - 0.7) * 2.5, e.z + (Math.random() - 0.5) * 3), e.color, 0.09, 0.2); }
        else if (e.kind === 'mist') f.smoke.emit(x, e.y, z, (Math.random() - 0.5) * 0.5, 0.2, (Math.random() - 0.5) * 0.5, 5, 2.5, 5, e.color, -0.05, 0.1);
        else f.add.emit(x, e.y + Math.random() * 1.5, z, (Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4, 3, 0.12, 0.02, e.color, 0, 0.1); } }
    const th = m.def.theme; if (Math.random() < dt * 9 * f.amount) { const a = Math.random() * 6.28, r = 5 + Math.random() * 22; const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = p.y + 0.5 + Math.random() * 7;
      if (th === 'ash' || th === 'sanct') f.add.emit(x, y, z, 0.6, 0.6 + Math.random(), 0.3, 5, 0.1, 0.02, Math.random() < 0.6 ? 0xff9a50 : 0xffd9a0, 0, 0); else if (th === 'jade') f.add.emit(x, y, z, 0.1, 0.25, 0.1, 6, 0.12, 0.02, 0xcff0a0, 0, 0.1); else f.add.emit(x, y, z, 2.5, -6, 0.4, 1.2, 0.05, 0.02, 0xbfe4f0, 0, 0); }
    if (th === 'storm') { this.lightningT -= dt; if (this.lightningT <= 0) { this.lightningT = 7 + Math.random() * 9; if (!g.settings.reduceFlash) { this.flashT = 0.22; } g.sfx('thunder', undefined, 0.5); } }
    if (this.flashT > 0) { this.flashT -= dt; m.hemi.intensity = THEMES.storm.hemiI + (this.flashT > 0.1 ? 3 : 1.2) * Math.min(1, this.flashT * 8); } else if (th === 'storm') m.hemi.intensity = THEMES.storm.hemiI;
  }
}
export { THEMES };
