import {ChatPanel} from './roomChat';
import { TouchState, useTouchControls } from './touch';
import { BossR12Live } from './bossR12Live';
import { inStaticPrison, VIGIA_JUMP, VIGIA_PRISON, type StaticPrison } from './stormR12';
import { JadeActors } from './jadeActors';
import { BELL, type SentinelBell } from './sentinel';
import type { GuardianBanner } from './guardian';
import { SoftwareView } from './software';
import { CoopPreview } from './coop';
import { onlineRoom } from './relay';
import {wings,fly} from './invocation';
import {trackEnemies} from './markers';
import * as THREE from 'three';
import { WEAPONS, RARITY, UPGRADES, META, EL_COLOR, defaultSettings, loadSave, writeSave, newMods, type El, type Mods, type Save, type Settings, type WeaponDef } from './data';
import { FX, DmgNumbers } from './fx';
import { audio } from './audio';
import { buildWeapon, updateCore, type WeaponView, type CoreState } from './weaponModels';
import { applyPulse, pulseRadius, dealDamage, explodeAt, chainLightning, applyEl, type Shape, type Target } from './combat';
import { Enemy } from './enemies';
import type { VigiaComporta } from './forja';
import { Boss } from './bosses';
import type { MapInst } from './maps';
import { ui, type WStat, type Hud } from './store';
import { Flow } from './flow';
import { glowTex } from './assets';

export interface WeaponInst { id: string; rarity: number; el: El | null; lvl: number; mag: number; reserve: number; jackpot?: boolean }
export interface EProj { pos: THREE.Vector3; vel: THREE.Vector3; r: number; dmg: number; el: El | null; kind: 'bolt' | 'orb' | 'toxic' | 'ember'; life: number; grav: number; color: number; owner: number; mesh?: THREE.Object3D }
interface Proj { pos: THREE.Vector3; vel: THREE.Vector3; r: number; life: number; grav: number; kind: 'sol' | 'presa' | 'core' | 'mini'; dmg: number; el: El | null; aoe: number; aoeDmg: number; mesh: THREE.Object3D; rarity: number; fuse: number; trail: number; legendary: boolean }
export interface Zone { x: number; z: number; y: number; r: number; warn: number; active: number; dps?: number; burst?: number; el: El | null; color: number; kind: 'dot' | 'burst'; bolt?: boolean; t: number; fired: boolean; tele: ReturnType<FX['tele']> | null; mesh?: THREE.Object3D; acc: number; owner?: string }
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

export class Game {
  canvas!: HTMLCanvasElement; renderer!: THREE.WebGLRenderer | SoftwareView; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(85, 1, 0.08, 500);
  vScene = new THREE.Scene(); vCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10); fx!: FX; dmg!: DmgNumbers; settings: Settings = defaultSettings(); save: Save = loadSave();
  state: 'loading' | 'menu' | 'playing' | 'paused' | 'ui' | 'dead' | 'victory' = 'loading';
  map!: MapInst; get col() { return this.map.col; } get nav() { return this.map.nav; }
  time = 0; runTime = 0; mods: Mods = newMods(); metaDmg = 1; stats = { kills: 0, damage: 0, reactions: 0, gold: 0, shots: 0, hits: 0 };
  player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, hp: 100, shield: 0, onGround: true, vy: 0, dashT: 0, dashDir: new THREE.Vector3(), dashCharges: 1, dashCd: 0, iframes: 0, coyote: 0, jumpBuf: 0, sprinting: false, lastHurt: -99, burn: 0, slow: 0, bellSlow: 0, noDash: 0, bobT: 0, stepT: 0, recoil: 0, fall: 0, lastSafe: new THREE.Vector3(), flash: 0, lowHp: 0 };
  playerVel = new THREE.Vector3(); gold = 0; ups = new Map<string, number>(); wp: Array<WeaponInst | null> = [null, null]; cur = 0; qCd = 0; fCd = 0; shieldPulseCd = 0;
  guardianBanner: GuardianBanner | null = null;
  sentinelBells: SentinelBell[] = [];
  stormPrisons: StaticPrison[] = [];
  stormPrisonSeq=500000000;
  jade = new JadeActors(this);
  readonly bossR12=new BossR12Live(this);
  enemies: Enemy[] = []; boss: Boss | null = null; forjaVigia: VigiaComporta | null = null; eprojs: EProj[] = []; projs: Proj[] = []; zones: Zone[] = []; pendingBlasts: Array<{ c: THREE.Vector3; r: number; dmg: number; el: El | null; ignore?: Target }> = [];
  views: Record<string, WeaponView> = {}; view!: WeaponView; flow!: Flow;
  keys = new Set<string>(); mouse = [false, false, false, false, false]; latch = { fire: false, jump: false, reload: false, dash: false, q: false, f: false, e: false, swap: false }; lookDX = 0; lookDY = 0; pad: Gamepad | null = null; padPrev: boolean[] = []; locked = false; noLock = false; debug = false;
  // arma
  primedShot = false;
  fireCd = 0; reloadT = 0; reloadTotal = 0; bloom = 0; ads = 0; adsT = 0; swapT = 0; shotCount = 0; recoilPitch = 0; vm = { kick: 0, rot: 0, sx: 0, sy: 0, bob: 0, reloadPhase: 0, abil: 0, flash: 0, equip: 0 }; coreCharge = 0; muzzleLight!: THREE.PointLight; shakeAmt = 0; fovKick = 0; hitFlash = 0; reloadSounds = [false, false];
  hudT = 0; fps = 60; fpsAcc = 0; fpsN = 0; clock = new THREE.Clock(); dbgGroup: THREE.Group | null = null; dbgSpheres: THREE.Mesh[] = []; bannerT = 0; reactT = 0; shieldDown = false;
  menuScene!: THREE.Scene; menuCam = new THREE.PerspectiveCamera(40, 1, 0.1, 200); menuT = 0; menuObjs: { weapon?: WeaponView; chars: Array<{ m: THREE.AnimationMixer }> } = { chars: [] }; menuFx!: FX;
  private coop?: CoopPreview;
  get expedition() { return this.coop?.expedition; }
  pickupMeshes = new THREE.Group();

  chatPanel?:ChatPanel;
  get downed(){return !!this.expedition?.downed;}
  get chatOpen(){return !!this.chatPanel?.open;}
  clearCommands(){
    this.keys.clear();this.mouse.fill(false);this.touch.reset();this.padState=null;
    for(const key of Object.keys(this.latch) as (keyof typeof this.latch)[])this.latch[key]=false;
    this.firePressed=false;this.slideQueued=false;this.shiftHeld=0;this.edgeX=this.edgeY=0;
    this.player.vel.x=this.player.vel.z=0;this.player.dashT=0;this.slideT=0;this.player.jumpBuf=0;this.player.sprinting=false;
  }
  touchMode = false;
  readonly touch = new TouchState();
  touchLook(dx: number, dy: number) {
    if (this.state === 'playing' && !this.chatOpen && !ui.get().tab) this.look(dx * 2.2, dy * 2.2);
  }
  touchAction(action: string, down: boolean) {
    if(action==='chat'){if(down)this.chatPanel?.show();return;}
    if(this.chatOpen)return;
    if (!down) {
      if (action === 'fire') this.touch.fire = false;
      if (action === 'aim') this.touch.aim = false;
      if (action === 'interact') this.touch.interact = false;
      return;
    }
    if (this.downed || this.state !== 'playing' || (ui.get().tab && action !== 'inventory' && action !== 'pause')) return;
    if (action === 'fire') { audio.init(); this.touch.fire = true; this.firePressed = true; this.latch.fire = false; }
    else if (action === 'aim') this.touch.aim = true;
    else if (action === 'interact') this.touch.pressInteract();
    else if (action === 'swap') this.switchTo(1 - this.cur);
    else if (action === 'inventory') ui.set({tab: !ui.get().tab});
    else if (action === 'pause') this.pause();
    else if (action === 'jump' || action === 'reload' || action === 'dash' || action === 'q' || action === 'f') this.latch[action] = true;
  }

  private forceFree = false;
  private edgeX = 0;
  private edgeY = 0;
  private captureAttempt = 0;
  private retryOnClick = false;
  private padDenied = false;
  private firePressed = false;
  createRenderer(canvas: HTMLCanvasElement) {
    const antialias = !this.touchMode;
    const context=new URLSearchParams(location.search).has('cpu')?null:canvas.getContext('webgl2',{antialias,powerPreference:'high-performance',alpha:true});
    if(!context)return new SoftwareView(canvas);
    return new THREE.WebGLRenderer({ canvas, context, antialias, powerPreference: 'high-performance' });
  }
  async init(canvas: HTMLCanvasElement, dmgLayer: HTMLElement) {
    this.canvas = canvas; this.settings = { ...this.settings, ...this.save.settings };
    this.touchMode = useTouchControls();
    document.body.classList.toggle('touch-game', this.touchMode);
    this.forceFree = this.noLock = new URLSearchParams(location.search).has("nolock");
    this.renderer = this.createRenderer(canvas);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.autoClear = false; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.76;
    this.fx = new FX(); this.scene.add(this.fx.group); this.dmg = new DmgNumbers(dmgLayer); this.scene.add(this.camera, this.pickupMeshes);
    this.muzzleLight = new THREE.PointLight(0xffb060, 0, 14, 1.8); this.scene.add(this.muzzleLight);
    this.vScene.add(new THREE.AmbientLight(0xfff0e0, 0.55)); const dl = new THREE.DirectionalLight(0xffe6c0, 1.5); dl.position.set(-0.5, 1, 0.8); this.vScene.add(dl); const rim = new THREE.DirectionalLight(0x8fd0ff, 0.9); rim.position.set(1, 0.2, -0.5); this.vScene.add(rim); this.vScene.add(this.vCam);
    this.flow = new Flow(this); this.applySettings(); this.bind();
    window.addEventListener('resize', () => this.resize()); this.resize();
    this.loadWeapons(); this.flow.buildMenuScene();
    ui.set({ save: this.save, settings: this.settings, hasRun: !!this.save.run });
    const room = new URLSearchParams(location.search).get('coop');
    if (room && (onlineRoom.test(room) || room==='local') && /^https?:$/.test(location.protocol)) {
      this.coop = new CoopPreview(this, room);
      if(this.expedition)this.chatPanel=new ChatPanel(this,this.expedition.relay.chat);
    }
    this.state = 'menu'; ui.set({ screen: 'menu' }); if(location.hash==='#bestiario')ui.act.inspect('guardiao');else if(location.hash==='#arsenal')ui.act.inspect('brasa'); this.loop();
  }
  loadWeapons() { for (const id of Object.keys(WEAPONS)) this.views[id] = buildWeapon(id); }
  resize() {
    const w = window.innerWidth, h = window.innerHeight; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.touchMode ? 1.15 : this.settings.quality === 'high' ? 2 : 1.5) * this.settings.renderScale * this.resolutionFactor); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.vCam.aspect = w / h; this.vCam.updateProjectionMatrix(); this.menuCam.aspect = w / h; this.menuCam.setViewOffset(w, h, -w * 0.2, 0, w, h); this.menuCam.updateProjectionMatrix();
    this.fx?.setScale(h * this.renderer.getPixelRatio(), this.camera.fov);
  }
  applySettings(s?: Partial<Settings>) {
    if (s) { this.settings = { ...this.settings, ...s }; this.save.settings = this.settings; writeSave(this.save); }
    this.resolutionFactor=1; this.fpsWindows=0; const st = this.settings; const q = st.quality; this.fx.amount = (this.touchMode ? .58 : 1) * st.particles * (q === 'low' ? 0.5 : q === 'high' ? 1.2 : 1) * (st.reduceMotion ? 0.7 : 1); this.fx.reduceFlash = st.reduceFlash; this.dmg.enabled = st.dmgNumbers;
    this.renderer.shadowMap.enabled = !this.touchMode && st.shadows && q !== 'low'; audio.setVolumes(st.volMaster, st.volMusic, st.volSfx);
    document.documentElement.style.setProperty('--hud', String(st.hudScale)); document.body.classList.toggle('reduce-motion', st.reduceMotion); document.body.classList.toggle('markers', st.markers);
    if (this.map) { this.map.sun.castShadow = this.renderer.shadowMap.enabled; this.map.sun.shadow.mapSize.set(q === 'high' ? 4096 : 2048, q === 'high' ? 4096 : 2048); this.map.sun.shadow.map?.dispose(); this.map.sun.shadow.map = null; this.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; }); }
    this.resize(); ui.set({ settings: this.settings, save: this.save });
  }
  // ---------------- Entrada ----------------
  bind() {
    const c = this.canvas;
    window.addEventListener('keydown', e => {
      if(this.chatOpen)return;
      if(e.code==='Enter'&&this.state==='playing'&&this.chatPanel){e.preventDefault();if(!e.repeat)this.chatPanel.show();return;}
      if(this.downed){if(e.code==='KeyM'&&!this.locked)this.lockPointer();return;}
      if (e.code === 'Tab' && this.state === 'playing') {
        e.preventDefault();
        if (!e.repeat) ui.set({ tab: !ui.get().tab });
        return;
      }
      if (e.repeat) return; if (['Space', 'ArrowUp', 'ArrowDown', 'F3'].includes(e.code)) e.preventDefault(); this.keys.add(e.code);
      if (e.code === 'Escape' && this.state === 'playing' && (this.noLock || !this.locked)) this.pause();
      else if (e.code === 'Escape' && (this.state === 'paused') && ui.get().sub) ui.set({ sub: null });
      if (this.state !== 'playing') return;
      if (e.code === 'KeyM' && !this.locked) this.lockPointer();
      if (e.code === 'KeyV') this.edgeX = this.edgeY = 0;
      if (e.code === 'F3') this.toggleDebug();
      if (e.code === 'Digit1') this.switchTo(0); if (e.code === 'Digit2') this.switchTo(1); if (e.code === 'KeyR') this.latch.reload = true; if (e.code === 'KeyQ') this.latch.q = true; if (e.code === 'KeyF') this.latch.f = true;
      if (e.code === 'KeyC') this.slideQueued=true;
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ControlLeft') this.latch.dash = true; if (e.code === 'Space') this.latch.jump = true;
    });
    window.addEventListener('keyup', e => { this.keys.delete(e.code); if(e.code.startsWith('Shift'))this.shiftHeld=0; });
    c.addEventListener('mousedown', e => {
      if (this.state !== 'playing' || this.touchMode || this.chatOpen) return;
      if(this.downed){if(e.button===0&&!this.locked)this.lockPointer();return;}
      audio.init();
      if (!this.locked && e.button === 0 && this.retryOnClick) {
        this.retryOnClick = false;
        this.lockPointer();
      }
      // Preserve o clique mesmo quando o botão for solto entre dois quadros.
      if (e.button === 0) { this.firePressed = true; this.latch.fire = false; }
      this.mouse[e.button] = true;
      if (e.button === 3 || e.button === 4) { this.latch.dash = true; e.preventDefault(); }
    });
    window.addEventListener('mouseup', e => { this.mouse[e.button] = false; });
    c.addEventListener('mouseleave', () => { this.edgeX = this.edgeY = 0; });
    window.addEventListener('mousemove', e => {
      if (this.chatOpen || this.state !== 'playing') return;
      if (!this.locked) {
        if (!this.noLock || e.target !== c || this.keys.has('KeyV')) return;
        // Sem captura, continue girando nas bordas. V permite recentrar sem girar.
        const edge = (v: number, size: number) => v < 16 ? (v-16)/16 : v > size-17 ? (v-size+17)/16 : 0;
        this.edgeX = edge(e.clientX, innerWidth);
        this.edgeY = edge(e.clientY, innerHeight);
      }
      this.look(e.movementX, e.movementY);
    });
    window.addEventListener('wheel', e => { if (!this.chatOpen && !this.downed && this.state === 'playing' && Math.abs(e.deltaY) > 1) this.switchTo(1 - this.cur); }, { passive: true });
    window.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === c;
      document.body.classList.toggle('playing-locked', this.locked);
      if (this.locked) {
        this.captureAttempt++;
        this.edgeX = this.edgeY = 0;
        this.noLock = false;
        this.retryOnClick = false;
        ui.set({ noLock: false });
        if (this.state !== 'playing' && !(this.state === 'ui' && ui.get().fade)) document.exitPointerLock?.();
      } else if (wasLocked && this.state === 'playing') { if(this.expedition)this.freeMouse();else this.pause(); }
    });
    document.addEventListener('pointerlockerror', () => {
      this.freeMouse();
    });
    window.addEventListener('blur', () => { this.touch.reset(); this.keys.clear(); this.shiftHeld=0; this.latch.dash=false; this.mouse.fill(false); this.firePressed = false; if (this.state === 'playing' && !this.expedition) this.pause(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) return; this.touch.reset(); this.firePressed = false; if (this.state === 'playing' && !this.expedition) this.pause(); });
  }
  private look(dx: number, dy: number) {
    const k = .0022 * this.settings.sens * this.fovScale();
    this.player.yaw -= dx * k;
    this.player.pitch -= dy * k * (this.settings.invertY ? -1 : 1);
    this.lookDX += dx;
    this.lookDY += dy;
    this.clampPitch();
  }
  private freeMouse() {
    if (this.touchMode || this.state !== 'playing' || document.pointerLockElement === this.canvas) return;
    this.noLock = true;
    if (!ui.get().noLock) ui.set({ noLock: true });
  }
  lockPointer() {
    this.edgeX = this.edgeY = 0;
    if (this.touchMode || document.pointerLockElement === this.canvas || this.forceFree) return;
    if (!this.noLock) this.retryOnClick = true;
    const attempt = ++this.captureAttempt;
    const fallback = () => { if (attempt === this.captureAttempt) this.freeMouse(); };
    try {
      this.canvas.focus({ preventScroll: true });
      const request = this.canvas.requestPointerLock() as Promise<void> | undefined;
      request?.catch(fallback);
      // Alguns navegadores não disparam pointerlockerror quando o pedido é ignorado.
      window.setTimeout(fallback, 850);
    } catch { fallback(); }
  }
  fovScale() { return this.camera.fov / 85; }
  clampPitch() { this.player.pitch = clamp(this.player.pitch, -1.5, 1.5); }
  pause() { if (this.state !== 'playing') return; this.flow.saveSafeRoom(); this.state = 'paused'; this.touch.reset(); this.keys.clear(); this.shiftHeld=0; this.latch.dash=false; this.mouse.fill(false); this.firePressed = false; this.slideQueued=false; document.exitPointerLock?.(); ui.set({ screen: 'pause', sub: null, tab: false }); audio.suspend(false); }
  resume() { if (this.state !== 'paused') return; this.state = 'playing'; ui.set({ screen: 'playing', sub: null }); audio.init(); this.lockPointer(); this.clock.getDelta(); }
  setUIState(screen: 'reward' | 'shop' | 'altar') { this.state = 'ui'; this.touch.reset(); this.keys.clear(); this.shiftHeld=0; this.latch.dash=false; this.mouse.fill(false); this.firePressed = false; this.slideQueued=false; document.exitPointerLock?.(); ui.set({ screen, tab: false }); }
  backToPlay() { this.state = 'playing'; ui.set({ screen: 'playing', reward: null, shop: null }); this.lockPointer(); this.clock.getDelta(); }
  toggleDebug() { this.debug = !this.debug; if (!this.debug && this.dbgGroup) { this.scene.remove(this.dbgGroup); this.dbgGroup = null; } }
  // ---------------- Utilidades ----------------
  targets(): Target[] { const t: Target[] = this.enemies.filter(e => !e.dead); if (this.boss && !this.boss.dead) t.push(this.boss); if (this.forjaVigia && !this.forjaVigia.dead) t.push(this.forjaVigia); if(this.guardianBanner&&!this.guardianBanner.dead)t.push(this.guardianBanner); for(const bell of this.sentinelBells??[])if(!bell.dead)t.push(bell); for(const prison of this.stormPrisons??[])if(!prison.closed)t.push(...prison.pylons.filter(p=>!p.dead)); t.push(...(this.jade?.targets()??[]),...(this.bossR12?.targets()??[])); return t; }
  sfx(name: string, pos?: THREE.Vector3, vol = 1) {
    if (!pos) { audio.play(name, { vol }); return; } const d = V1.subVectors(pos, this.camera.position); const dist = d.length(); if (dist > 70) return;
    const right = V2.set(1, 0, 0).applyQuaternion(this.camera.quaternion); audio.play(name, { vol: vol / (1 + dist * 0.09), pan: dist > 1 ? d.normalize().dot(right) * 0.8 : 0 });
  }
  shake(a: number) { this.shakeAmt = Math.min(1, this.shakeAmt + a * this.settings.shake * (this.settings.reduceMotion ? 0.2 : 1)); }
  banner(text: string, t = 2.6) { ui.get().hud.banner = text; this.bannerT = t; this.pushHud(true); }
  bossBanner(text: string) { this.banner(text, 2.8); }
  reactionBanner(name: string, kind: string) { ui.get().hud.reaction = { name, kind, t: this.time }; this.reactT = 1.2; this.coreCharge = 1; }
  healPlayer(n: number) { if(this.downed)return;const p = this.player; p.hp = Math.min(this.maxHpTotal(), p.hp + n); }
  weaponPerk(id: string) { const w = this.wp[this.cur]; return !!w && w.id === id && w.rarity === 3; }
  refundMag(f: number) { const w = this.wp[this.cur]; if (!w) return; const ms = this.magSize(w); const add = Math.max(1, Math.round(ms * f)); w.mag = Math.min(ms, w.mag + add); }
  magSize(w: WeaponInst) { return Math.max(1, Math.round(WEAPONS[w.id].mag * RARITY[w.rarity].mag * this.mods.magMul)); }
  reserveMax(w: WeaponInst) { return Math.round(WEAPONS[w.id].reserve * RARITY[w.rarity].mag * this.mods.magMul * this.mods.ammoPick); }
  wstat(w: WeaponInst | null): WStat | null {
    if (!w) return null; const d = WEAPONS[w.id], r = RARITY[w.rarity]; const dmg = d.dmg * r.dmg * (1 + 0.12 * w.lvl) * this.mods.dmgMul * this.metaDmg * (this.flow?.weaponCycleMul?.() ?? 1); const reload = d.reload * r.rel * this.mods.reloadMul;
    return { id: w.id, name: d.name, type: d.type, rarity: w.rarity, rarityName: r.name, el: w.el, lvl: w.lvl, dmg: Math.round(dmg), pellets: d.pellets, rate: d.rate, mag: this.magSize(w), reload: +reload.toFixed(2), dps: Math.round(dmg * d.pellets * d.rate), perk: d.perk, perkOn: w.rarity === 3, perkDesc: d.perkDesc };
  }
  newWeapon(id: string, rarity: number): WeaponInst {
    const d = WEAPONS[id]; let el = d.el; if (id === 'vespa') el = (['fire', 'elec', 'poison'] as El[])[Math.floor(Math.random() * 3)];
    const w: WeaponInst = { id, rarity, el, lvl: 0, mag: 0, reserve: 0 }; w.mag = this.magSize(w); w.reserve = Math.round(this.reserveMax(w) * (id==='brasa'?1:.6)); return w;
  }
  switchTo(i: number) {
    if (i === this.cur || !this.wp[i] || this.swapT > 0.2) return; const old = this.wp[this.cur]; if (old && this.reloadT > 0) { this.reloadT = 0; } this.vm.reloadPhase=0; this.cur = i; this.swapT = 0.38; this.reloadT = 0; this.equipView(); this.sfx('equip'); this.flow.tut('swap');
  }
  equipView() {
    const w = this.wp[this.cur]; if (this.view) this.vScene.remove(this.view.root); if (!w) return; this.view = this.views[w.id]; this.vScene.add(this.view.root); this.view.flash.visible = false; this.vm.equip = 1;
  }
  // ---------------- Jogador ----------------
  maxHpTotal() { return this.mods.maxHp + (this.save.meta.vigor || 0) * 10; }
  hitPlayer(dmg: number, from: THREE.Vector3, o: { el?: El | null; knock?: number; silent?: boolean } = {}) {
    if(this.expedition?.routeHurt(dmg,from,o))return;
    const p = this.player; if (this.state !== 'playing' || p.iframes > 0 || p.hp <= 0) return;
    p.iframes = o.silent ? 0.05 : 0.14; p.lastHurt = this.time; let d = Math.max(1, Math.round(dmg));
    if (p.shield > 0) { const a = Math.min(p.shield, d); p.shield -= a; d -= a; if (p.shield <= 0 && !this.shieldDown) { this.shieldDown = true; if (this.mods.shieldPulse && this.shieldPulseCd <= 0) { this.shieldPulseCd = 10; this.pulse(true); } } }
    p.hp -= d; p.flash = 1; this.sfx('hurt', undefined, o.silent ? 0.5 : 1); this.shake(o.silent ? 0.1 : 0.3);
    const dir = V1.subVectors(from,p.pos);
    if (Math.hypot(dir.x,dir.z) > .01) {
      this.hitDirT = .9;
      this.hitDirA = Math.atan2(-dir.x,-dir.z);
    }
    if (o.el === 'fire') p.burn = 3; if (o.el === 'poison') p.slow = 3; if (o.el === 'elec') p.noDash = 1.5;
    if (o.knock) { const k = V1.subVectors(p.pos, from).setY(0).normalize(); p.vel.x += k.x * o.knock; p.vel.z += k.z * o.knock; p.vy = Math.max(p.vy, 4); p.onGround = false; }
    if (p.hp <= 0) this.flow.die();
  }
  hitDirT = 0; hitDirA = 0;
  shiftHeld=0;
  crouched=false; crouchBlend=0;
  slideT=0; slideCd=0; slideBlend=0; slideQueued=false;
  slideDir=new THREE.Vector3();
  resolutionFactor=1;
  private fpsWindows=0;
  private adaptResolution() {
    if (this.renderer instanceof SoftwareView || !this.settings.adaptive || this.state!=='playing' || document.hidden) {this.fpsWindows=0;return;}
    const sign=this.fps<43?-1:this.fps>57?1:0;
    this.fpsWindows=sign && Math.sign(this.fpsWindows)===sign ? this.fpsWindows+sign : sign;
    if(this.fpsWindows>-3 && this.fpsWindows<8)return;
    this.fpsWindows=0;
    const factor=clamp(this.resolutionFactor+sign*.1,.7,1);
    if(factor!==this.resolutionFactor){this.resolutionFactor=factor;this.resize();}
  }
  trailColor(){const el=this.wp[this.cur]?.el;return el?EL_COLOR[el]:0xe6d9b8;}
  stepPlayer(dt: number) {
    const p = this.player, m = this.mods; if (p.iframes > 0) p.iframes -= dt; if (p.flash > 0) p.flash -= dt * 2.5; if (p.noDash > 0) p.noDash -= dt;
    // status
    if (p.burn > 0) { p.burn -= dt; if (Math.random() < dt * 3) { p.hp -= 2; p.flash = 0.3; if (p.hp <= 0) this.flow.die(); } } if(this.downed)return; if (p.slow > 0) p.slow -= dt; if(p.bellSlow>0)p.bellSlow-=dt;
    // gamepad
    const gp = this.readPad(); let mx = this.touch.x, mz = this.touch.y;
    if (this.keys.has('KeyW')) mz -= 1; if (this.keys.has('KeyS')) mz += 1; if (this.keys.has('KeyA')) mx -= 1; if (this.keys.has('KeyD')) mx += 1;
    if (gp) { mx += gp.lx; mz += gp.ly; this.player.yaw -= gp.rx * 2.6 * this.settings.padSens * dt * this.fovScale(); this.player.pitch -= gp.ry * 2.2 * this.settings.padSens * dt * this.fovScale() * (this.settings.invertY ? -1 : 1); this.clampPitch(); }
    const wishLen = Math.hypot(mx, mz); if (wishLen > 1) { mx /= wishLen; mz /= wishLen; }
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw); const wx = mx * cos + mz * sin, wz = -mx * sin + mz * cos;
    this.shiftHeld=(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'))?this.shiftHeld+dt:0;
    const wantSprint = p.dashT<=0 && (this.shiftHeld>=.2 || (gp?.sprint ?? false) || (this.touchMode && this.touch.y < -.88)) && mz < -0.3 && this.ads < 0.3; p.sprinting = wantSprint;
    this.slideCd=Math.max(0,this.slideCd-dt);
    if(this.slideQueued && wantSprint && p.onGround && p.noDash<=0 && !this.slideCd && Math.hypot(p.vel.x,p.vel.z)>7){
      this.slideT=.56; this.slideCd=1.15;
      this.slideDir.set(wx,0,wz).normalize(); this.sfx('slide'); this.fovKick=6;
    }
    this.slideQueued=false;
    if(!p.onGround || this.latch.jump || gp?.jump || this.latch.dash || mz>.4 || p.noDash>0)this.slideT=0;
    this.slideBlend=lerp(this.slideBlend,this.slideT>0?1:0,1-Math.exp(-17*dt));
    const ceiling=this.col.ceilingAt(p.pos.x,p.pos.z,.42,p.pos.y+1.2);
    const blocked=ceiling<p.pos.y+1.8;
    this.crouched=blocked || this.slideT>0 || ((this.keys.has('KeyC') || !!gp?.crouch) && p.dashT<=0);
    const height=this.crouched ? 1.2 : 1.8;
    this.crouchBlend=blocked || this.settings.reduceMotion ? +this.crouched :
      lerp(this.crouchBlend,+this.crouched,1-Math.exp(-20*dt));
    p.sprinting=wantSprint && !this.crouched;
    const base = (this.crouched ? 3.55 : wantSprint ? 11.5 : 7.7) * (p.bellSlow > 0 ? BELL.slowFactor : p.slow > 0 || this.inStormPrison(p.pos) ? VIGIA_PRISON.slowFactor : 1) * (1 - this.ads * 0.25);
    if (p.dashT > 0) { p.dashT -= dt; p.vel.x = p.dashDir.x * 25; p.vel.z = p.dashDir.z * 25; p.vy = Math.max(p.vy, 0) * 0.5; if (Math.random() < 0.8) this.fx.add.emit(p.pos.x + (Math.random() - 0.5) * 0.4, p.pos.y + 0.9, p.pos.z + (Math.random() - 0.5) * 0.4, 0, 0, 0, 0.3, 0.3, 0.05, this.trailColor(), 0, 2);
      if(!this.settings.reduceMotion){
        for(const side of [-1,1])this.fx.add.emit(p.pos.x-sin+side*cos*.55,p.pos.y+1.2,p.pos.z-cos-side*sin*.55,-p.vel.x*.28,.3,-p.vel.z*.28,.17,.09,.01,this.trailColor(),0,1);
      }
    } else if(this.slideT>0){
      this.slideT=Math.max(0,this.slideT-dt);
      const speed=(8+9*this.slideT/.56)*(p.bellSlow>0?BELL.slowFactor:p.slow>0||this.inStormPrison(p.pos)?VIGIA_PRISON.slowFactor:1);
      p.vel.copy(this.slideDir).multiplyScalar(speed);
      if(Math.random()<dt*24)this.fx.puff(p.pos.x,p.pos.y+.1,p.pos.z,1,.38,0xba9868,.5);
    }
    else {
      const acc = p.onGround ? 76 : 23, fr = p.onGround ? 11 : 0.4; const hv = Math.hypot(p.vel.x, p.vel.z);
      if (wishLen > 0.05) { p.vel.x += wx * acc * dt; p.vel.z += wz * acc * dt; const nv = Math.hypot(p.vel.x, p.vel.z); const cap = Math.max(base, p.onGround ? 0 : Math.min(hv, 12)); if (nv > cap) { p.vel.x *= cap / nv; p.vel.z *= cap / nv; } }
      if (p.onGround || wishLen < 0.05) { const k = Math.max(0, 1 - fr * dt * (wishLen < 0.05 ? 1.2 : 0.35)); if (wishLen < 0.05 || hv > base) { p.vel.x *= k; p.vel.z *= k; } }
    }
    // dash
    p.dashCd -= dt; if (p.dashCd <= 0 && p.dashCharges < m.dashCharges) { p.dashCharges++; p.dashCd = m.dashCd; } if (p.dashCharges >= m.dashCharges) p.dashCd = Math.min(p.dashCd, m.dashCd);
    if (this.latch.dash) { this.latch.dash = false; if (p.dashCharges >= 1 && p.noDash <= 0 && p.dashT <= 0) { p.dashCharges--;
      if (this.ups.has('ignicao')) {
        this.primedShot = true;
        this.coreCharge = 1;
      }
      const active=this.wp[this.cur];
      if(active && this.ups.has('seda')){
        const n=Math.max(0,Math.min(3,this.magSize(active)-active.mag,active.reserve));
        active.mag+=n;active.reserve-=n;
      }
       if (p.dashCd <= 0 || p.dashCharges === m.dashCharges - 1) p.dashCd = m.dashCd; p.dashT = 0.17; p.iframes = 0.24; if (wishLen > 0.1) p.dashDir.set(wx, 0, wz).normalize(); else p.dashDir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); this.fovKick = 9; this.sfx('dash'); this.flow.tut('dash'); } else if (p.noDash > 0) this.sfx('deny'); }
    // pulo
    p.coyote -= dt; p.jumpBuf -= dt; if (p.onGround) p.coyote = 0.1; if (this.latch.jump || this.keys.has('Space') && false) { p.jumpBuf = 0.12; this.latch.jump = false; } if (gp?.jump) p.jumpBuf = 0.12;
    if (p.jumpBuf > 0 && p.coyote > 0) { p.vy = 8.8; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; this.sfx('jump', undefined, 0.5); this.flow.tut('jump'); }
    p.vy -= 26 * dt; if (p.vy < -40) p.vy = -40;
    // movimento horizontal com colisão
    const pos = p.pos; const col = this.col; const steps=Math.min(12,Math.max(1,Math.ceil(Math.hypot(p.vel.x,p.vel.z)*dt/.34)));
    for(let i=0;i<steps;i++)col.move(pos, p.vel.x * dt/steps, p.vel.z * dt/steps, 0.42, height, 0.55);
    // vertical
    const wasGround = p.onGround; let gy = col.groundAt(pos.x, pos.z, 0.38, pos.y, 0.55); pos.y += p.vy * dt;
    const ceil = col.ceilingAt(pos.x, pos.z, 0.42, pos.y - p.vy*dt + height); if (pos.y + height > ceil && p.vy > 0) { pos.y = ceil - height; p.vy = 0; }
    if (pos.y <= gy) { if (p.vy < -11 && gy > -5) { this.sfx('land', undefined, Math.min(1, -p.vy / 20)); this.shake(0.1); this.fx.puff(pos.x, gy + 0.1, pos.z, 4, 0.8, 0x8a7a68, 1.5); } pos.y = gy; p.vy = 0; p.onGround = true; }
    else if (wasGround && p.vy <= 0 && pos.y - gy < 0.45 && p.dashT <= 0) { pos.y = gy; p.vy = 0; p.onGround = true; } else p.onGround = false;
    gy = col.groundAt(pos.x, pos.z, 0.38, pos.y, 0.55);
    if (p.onGround && gy > -3 && col.groundAt(pos.x + 1.2, pos.z, 0.2, pos.y, 1) > -3 && col.groundAt(pos.x - 1.2, pos.z, 0.2, pos.y, 1) > -3 && col.groundAt(pos.x, pos.z + 1.2, 0.2, pos.y, 1) > -3 && col.groundAt(pos.x, pos.z - 1.2, 0.2, pos.y, 1) > -3) p.lastSafe.copy(pos);
    if (pos.y < -7) { p.hp -= 15; p.flash = 1; this.sfx('hurt'); p.vy = 0; pos.copy(p.lastSafe); p.iframes = 1; if (p.hp <= 0) this.flow.die(); this.banner('Você caiu no abismo!', 1.6); }
    // passos / bob
    const sp = Math.hypot(p.vel.x, p.vel.z); this.playerVel.set(p.vel.x, 0, p.vel.z);
    if (p.onGround && this.slideT<=0 && sp > 1) { p.bobT += dt * sp * 1.25; p.stepT -= dt * sp; if (p.stepT <= 0) { p.stepT = 4.2; this.sfx('step', undefined, this.crouched ? .24 : .5); } } else p.bobT += dt * 1;
    if (p.sprinting && sp > 8) this.fovKick = Math.max(this.fovKick, 4);
    if (this.mods.shieldRegen && this.time - p.lastHurt > 4 && p.shield < this.mods.maxShield) { p.shield = Math.min(this.mods.maxShield, p.shield + 14 * dt); if (p.shield > 5) this.shieldDown = false; }
    this.shieldPulseCd -= dt;
    // fora do mapa
    if (!isFinite(pos.x)) pos.set(0, 1, 0);
  }
  readPad() {
    if (this.chatOpen || this.padDenied) return null;
    let pads: (Gamepad | null)[];
    try { pads = navigator.getGamepads?.() ?? []; }
    catch { this.padDenied = true; this.padState = null; return null; }
    let gp: Gamepad | null = null; for (const g of pads) if (g && g.connected) { gp = g; break; } if (!gp) {this.padState=null;this.pad=null;this.padPrev=[];return null;}
    const dz = this.settings.deadzone, ax = (i: number) => { const v = gp!.axes[i] || 0; return Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz); }; const b = (i: number) => !!gp!.buttons[i]?.pressed;
    const cur = gp.buttons.map(x => x.pressed); const edge = (i: number) => cur[i] && !this.padPrev[i];
    if (edge(9)) { this.pause(); this.padPrev = cur; return null; }
    if (edge(11)) this.slideQueued=true;
    if (edge(1)) this.latch.dash = true; if (edge(2)) this.latch.reload = true; if (edge(3)) this.switchTo(1 - this.cur); if (edge(4)) this.latch.q = true; if (edge(5)) this.latch.f = true;
    const out = { lx: ax(0), ly: ax(1), rx: ax(2), ry: ax(3), jump: edge(0), crouch:b(11), sprint: b(10) || Math.hypot(ax(0), ax(1)) > 0.97, fire: (gp.buttons[7]?.value || 0) > 0.3, aim: (gp.buttons[6]?.value || 0) > 0.3, interact: b(12) };
    this.padPrev = cur; this.pad = gp; (this as unknown as { padState: typeof out }).padState = out; return out;
  }
  padState: { fire: boolean; aim: boolean; interact: boolean } | null = null;
  // ---------------- Armas ----------------
  updateWeapon(dt: number) {
    const w = this.wp[this.cur]; this.padState = this.padState || null; if (!w) return; const d = WEAPONS[w.id], st = this.padState;
    this.fireCd -= dt; this.swapT -= dt; if (this.bloom > 0) this.bloom = Math.max(0, this.bloom - dt * 2.4);
    const wantAds = this.touch.aim || this.mouse[2] || !!st?.aim; this.adsT = lerp(this.adsT, wantAds && this.reloadT <= 0 && this.player.dashT <= 0 ? 1 : 0, Math.min(1, dt * 12)); this.ads = this.adsT;
    const fireDown = this.firePressed || this.touch.fire || this.mouse[0] || !!st?.fire;
    this.firePressed = false;
    if (this.latch.reload) { this.latch.reload = false; this.startReload(w); }
    if (this.reloadT > 0) {
      this.reloadT -= dt; const prog = 1 - this.reloadT / this.reloadTotal; this.vm.reloadPhase = prog;
      if (prog > 0.05 && !this.reloadSounds[0]) { this.reloadSounds[0] = true; this.sfx('reload1'); } if (prog > 0.78 && !this.reloadSounds[1]) { this.reloadSounds[1] = true; this.sfx('reload2'); }
      if (this.reloadT <= 0) { const ms = this.magSize(w), need = ms - w.mag, take = Math.min(need, w.reserve); w.mag += take; w.reserve -= take; this.vm.reloadPhase = 0; }
    } else if (this.swapT <= 0) {
      if (fireDown && this.fireCd <= 0 && (d.auto || !this.latch.fire)) { if (w.mag > 0) this.fire(w, d); else { this.sfx('empty'); this.fireCd = 0.25; if (w.reserve > 0) this.startReload(w); else this.banner('Sem munição!', 1.2); } this.latch.fire = true; }
    }
    if (!fireDown) this.latch.fire = false;
    // recuo da câmera retorna parcialmente
    if (!fireDown && this.recoilPitch > 0) { const r = Math.min(this.recoilPitch, dt * 0.07 * 57.3 * 0.06 + dt * 0.05); this.player.pitch -= r * 0.8; this.clampPitch(); this.recoilPitch -= r; }
  }
  startReload(w: WeaponInst) { if (this.reloadT > 0 || this.swapT > 0) return; const ms = this.magSize(w); if (w.mag >= ms || w.reserve <= 0) { if (w.reserve <= 0 && w.mag < ms) this.banner('Sem munição de reserva', 1.2); return; } const d = WEAPONS[w.id]; this.reloadTotal = this.reloadT = d.reload * RARITY[w.rarity].rel * this.mods.reloadMul; this.reloadSounds = [false, false]; this.flow.tut('reload'); }
  muzzleWorld(out: THREE.Vector3) { this.view.muzzle.getWorldPosition(out); return this.camera.localToWorld(out); }
  fire(w: WeaponInst, d: WeaponDef) {
    const R = RARITY[w.rarity]; const cam = this.camera; w.mag--; this.fireCd = 1 / d.rate; this.stats.shots++; this.shotCount++; this.flow.tut('shoot_fire');
    const adsK = this.ads; const spreadDeg = lerp(d.spread, d.ads, adsK) * this.mods.spreadMul + this.bloom * 3 + (this.player.onGround ? 0 : 1.2) + (Math.hypot(this.player.vel.x, this.player.vel.z) > 8 ? 0.6 : 0);
    const opening=this.ups.has('aurora') && w.mag+1===this.magSize(w);
    const dmgBase = (opening?1.5:1)*d.dmg * R.dmg * (1 + 0.12 * w.lvl) * (this.flow?.weaponCycleMul?.() ?? 1); const origin = cam.getWorldPosition(new THREE.Vector3()); const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const mz = this.muzzleWorld(new THREE.Vector3()); const el = w.jackpot ? (['fire','elec','poison'] as const)[this.shotCount % 3] : w.el; const chance = this.primedShot ? 1 : d.elChance * R.el * this.mods.elMul * (1 + (this.save.meta.chamas || 0) * 0.08);
    this.primedShot = false;
    const n = (this.weaponPerk("dalia")?2:0)+d.pellets + (d.pellets > 1 ? this.mods.pelletBonus * 2 : 0) + (Math.random() < this.mods.echo ? 1 : 0) * (d.pellets > 1 ? 0 : 1);
    const perkBlast = w.id === 'brasa' && w.rarity === 3 && this.shotCount % 4 === 0;
    const hitSet = new Map<Target, number>();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * Math.tan(THREE.MathUtils.degToRad(spreadDeg)); const dir = fwd.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      if(d.id==='dalia'){
        const offset=(i-(n-1)/2)/Math.max(1,(n-1)/2);
        dir.copy(fwd).addScaledVector(right,offset*Math.tan(THREE.MathUtils.degToRad(spreadDeg))).addScaledVector(up,.012*offset*offset).normalize();
      }
      if (d.proj) { this.spawnProj(d.id === 'solpartido' ? 'sol' : 'presa', d, w, mz, dir, dmgBase, el, chance, R, i); continue; }
      this.hitscan(origin, dir, mz, d, w, dmgBase, el, chance, hitSet, perkBlast && i === 0, i);
    }
    // efeitos
    this.vm.kick = Math.min(1.4, this.vm.kick + Math.sqrt(d.kick)*1.6 * (1 - adsK * 0.5)); this.vm.rot = Math.min(1.2, this.vm.rot + Math.sqrt(d.pitch) * .21); this.vm.flash = this.settings.reduceFlash ? 0 : 0.06;
    const rk = d.pitch * (1 - adsK * 0.35) * (0.8 + Math.random() * 0.4) * 0.0174; const rise=Math.min(rk,Math.max(0,1.5-this.player.pitch)); this.player.pitch += rise; this.recoilPitch = Math.min(.12,this.recoilPitch+rise*.8); this.player.yaw += (Math.random() - 0.5) * d.yaw * 0.0174; this.bloom = Math.min(1, this.bloom + d.bloom * 0.35);
    this.sfx(d.id); this.shake(d.id === 'estilhaco' ? 0.16 : d.id === 'solpartido' ? 0.22 : 0.04);
    this.muzzleLight.position.copy(mz); this.muzzleLight.color.setHex(el ? EL_COLOR[el] : 0xffb060); this.muzzleLight.intensity = (this.settings.reduceFlash ? 3 : 19) * (d.id === 'estilhaco' ? 1.5 : 1);
    this.fx.add.emit(mz.x, mz.y, mz.z, fwd.x * 3, fwd.y * 3, fwd.z * 3, 0.09, 0.28, 0.1, 0xffd9a0, 0, 0);
    if (['brasa', 'vespa', 'condutor'].includes(d.id)) { const ej = this.view.ejector.getWorldPosition(new THREE.Vector3()); this.camera.localToWorld(ej); this.fx.smoke.emit(ej.x, ej.y, ej.z, right.x * 2 + Math.random(), 2 + Math.random(), right.z * 2 + Math.random(), 0.7, 0.07, 0.05, 0xb58b4f, 14, 0); }
    const sl = this.view.moving.slide, pm = this.view.moving.pump; if (sl) sl.userData.k = 1; if (pm) pm.userData.k = 1;
    if (this.view.moving.coil) this.view.moving.coil.userData.k = 1;
  }
  hitscan(origin: THREE.Vector3, dir: THREE.Vector3, mz: THREE.Vector3, d: WeaponDef, w: WeaponInst, dmgBase: number, el: El | null, chance: number, _hs: Map<Target, number>, blast: boolean, idx: number) {
    const range = d.range; const wall = this.col.ray(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, range); const maxT = isFinite(wall) ? wall : range;
    const hits: Array<{ t: Target; dist: number; s: Shape }> = [];
    for (const t of this.targets()) { if (t.invuln) continue; const c = t.center(); const toC = V1.subVectors(c, origin); const proj = toC.dot(dir); if (proj < -3 || proj > maxT + 4 || toC.addScaledVector(dir, -proj).length() > t.height + t.radius + 4) continue;
      let best: { dist: number; s: Shape } | null = null; for (const s of t.shapes()) { const di = this.rayShape(origin, dir, s); if (di >= 0 && di <= maxT && (!best || di < best.dist + (s.crit === best.s.crit ? 0 : s.crit ? .12 : -.12))) best = { dist: di, s }; } if (best) hits.push({ t, dist: best.dist, s: best.s }); }
    hits.sort((a, b) => a.dist - b.dist);
    const pierceAll = w.id === 'condutor' && w.rarity === 3, pierceOne = w.id === 'estilhaco' && w.rarity === 3; const maxHits = pierceAll ? 99 : pierceOne ? 2 : 1;
    let endDist = maxT; let count = 0;
    for (const h of hits) {
      if (count >= maxHits) break; count++; endDist = h.dist; const hp = origin.clone().addScaledVector(dir, h.dist);
      let base = dmgBase; if (d.falloff) { const [a, b, mn] = d.falloff; base *= lerp(1, mn, clamp((h.dist - a) / (b - a), 0, 1)); }
      const crit = h.s.crit; const roll = el && Math.random() < chance ? el : null;
      this.registerHit(h.t, base * h.s.mult, crit, roll, hp, origin, w);
      if (this.weaponPerk('lira')) chainLightning(this,h.t,1,base*.42);
      if (d.id === 'vespa' && w.rarity === 3 && Math.random() < 0.25) { const near = this.targets().filter(o => o !== h.t && !o.dead && o.pos.distanceTo(h.t.pos) < 9).sort((a, b) => a.pos.distanceTo(h.t.pos) - b.pos.distanceTo(h.t.pos))[0]; if (near) { this.fx.bolt(hp, near.center(), 0xffd9a0, 0.1, 0.1); dealDamage(this, near, base * 0.8, { src: 'weapon', el: roll, at: near.center(), from: hp, noChain: true }); } }
      if (blast) { this.fx.ring(hp.x, hp.y, hp.z, 0xf07837, 0.3, 3, 0.35); this.fx.burst(hp.x, hp.y, hp.z, 20, 8, 0.5, 0.3, 0xf07837, 4, 0.7); this.sfx('smallboom', hp, 0.7); this.pendingBlasts.push({ c: hp.clone(), r: 3.5, dmg: 40, el: 'fire', ignore: h.t }); blast = false; }
    }
    const end = origin.clone().addScaledVector(dir, endDist); const tracerCol = el ? EL_COLOR[el] : 0xffe2a8;
    if (idx < 8) this.fx.tracer(mz, end, tracerCol, d.id === 'condutor' ? 0.035 : 0.014, d.id === 'condutor' ? 0.14 : 0.06);
    if(d.id==='lira')this.fx.bolt(mz,end,0x69efff,.12,.085);
    if(d.id==='dalia')this.fx.burst(end.x,end.y,end.z,4,2,.3,.12,0xbefa54,1,.18);
    if (d.id === 'condutor') this.fx.bolt(mz, end, 0x68c6db, 0.1, 0.1);
    if (!count && isFinite(wall)) {
      const floor=dir.y<0 && Math.abs(this.col.groundAt(end.x,end.z,.04,end.y,.12)-end.y)<.16;
      this.fx.burst(end.x,end.y,end.z,floor?3:6,floor?2:5,.25,.14,el?EL_COLOR[el]:0xffd9a0,8,.5);
      this.fx.puff(end.x,end.y,end.z,floor?3:1,floor?.58:.3,floor?0xad906b:0x888889,.6,.4);
      if(idx===0)this.sfx('stone',end,floor?.42:.72);
    }
  }
  registerHit(t: Target, dmg: number, crit: boolean, el: El | null, at: THREE.Vector3, from: THREE.Vector3, w: WeaponInst) {
    this.stats.hits++; const dealt = dealDamage(this, t, dmg, { crit, el, src: 'weapon', at, from, weaponId: w.id }); void dealt;
    this.fx.burst(at.x, at.y, at.z, crit ? 10 : 5, crit ? 6 : 4, 0.3, crit ? 0.22 : 0.16, el ? EL_COLOR[el] : crit ? 0xfff0a0 : 0xffe2a8, 8, 0.4);
    if(!this.expedition?.guest){this.hitMarker(crit,t.dead);this.sfx(crit?'crit':'hit',undefined,crit?.9:.55);if(!t.isBoss)this.sfx('enemyhit',at,.3);}
    if(dealt>0 && !t.dead && !t.isBoss && (crit || w.id==='estilhaco')){
      const push=at.clone().sub(from).setY(0).normalize().multiplyScalar(crit?1.6:.52);
      t.push(push.x,push.z);
    }
    this.flow.tut('shoot_hit');
    if (crit && !t.dead) { if (this.mods.chain > 0 || w.el === 'elec' && w.id === 'condutor') chainLightning(this, t, 2 + this.mods.chain, dmg * 0.45); }
    else if (!t.dead && this.mods.chain > 0 && t.st.shockT > 0 && Math.random() < 0.08) chainLightning(this, t, this.mods.chain, dmg * 0.4);
  }
  hitMarker(crit: boolean, kill: boolean) { const el = document.getElementById('hitmarker'); if (!el) return; el.className = ''; void el.offsetWidth; if(crit && kill)this.sfx('shatter'); el.className = kill && crit ? 'on kill finisher' : kill ? 'on kill' : crit ? 'on crit' : 'on'; }
  rayShape(o: THREE.Vector3, d: THREE.Vector3, s: Shape): number {
    if (s.t === 'sphere') { const ox = o.x - s.c.x, oy = o.y - s.c.y, oz = o.z - s.c.z; const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - s.r * s.r; const disc = b * b - c; if (disc < 0) return -1; const t = -b - Math.sqrt(disc); return t >= 0 ? t : (-b + Math.sqrt(disc) >= 0 ? 0 : -1); }
    const ox = o.x - s.x, oz = o.z - s.z; const a = d.x * d.x + d.z * d.z; if (a < 1e-9) return -1; const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - s.r * s.r; const disc = b * b - a * c; if (disc < 0) return -1;
    let t = (-b - Math.sqrt(disc)) / a; if (t < 0) { t = (-b + Math.sqrt(disc)) / a; if (t < 0) return -1; } const y = o.y + d.y * t; return y >= s.y0 && y <= s.y1 ? t : -1;
  }
  spawnProj(kind: 'sol' | 'presa' | 'core' | 'mini', d: WeaponDef | null, w: WeaponInst | null, pos: THREE.Vector3, dir: THREE.Vector3, dmg: number, el: El | null, chance: number, R: typeof RARITY[0] | null, i = 0, speed?: number) {
    void i; const g = new THREE.Group(); const col = kind === 'presa' ? 0x87af52 : kind === 'sol' ? 0xf07837 : el ? EL_COLOR[el] : 0xf07837;
    if (kind === 'sol') { g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }))); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xf07837, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(1.6); g.add(s); const rg = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 4, 14), new THREE.MeshBasicMaterial({ color: 0xffb060 })); g.add(rg); }
    else if (kind === 'presa') { const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.55, 5), new THREE.MeshBasicMaterial({ color: 0xcfe89a })); f.rotation.x = -Math.PI / 2; g.add(f); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x87af52, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(0.7); g.add(s); }
    else { g.add(new THREE.Mesh(kind === 'core' ? new THREE.OctahedronGeometry(.22).scale(.8,1.9,1) : new THREE.IcosahedronGeometry(.15, 1), new THREE.MeshToonMaterial({ color: 0xffd0a0, emissive: col, emissiveIntensity: 2 }))); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(kind === 'core' ? 1.35 : 1); g.add(s); }
    if(kind==='core'){wings(g,col);g.quaternion.copy(this.camera.quaternion)}
    g.position.copy(pos); this.scene.add(g); const pr = d?.proj; const sp = speed ?? pr?.speed ?? 20;
    const aoe = kind === 'sol' ? pr!.aoe : 0, aoeDmg = kind === 'sol' ? pr!.aoeDmg * R!.dmg * (1 + 0.12 * (w?.lvl || 0)) * (this.flow?.weaponCycleMul?.() ?? 1) * this.mods.dmgMul * this.metaDmg : 0;
    this.projs.push({ pos: pos.clone(), vel: dir.clone().multiplyScalar(sp), r: kind === 'presa' ? 0.1 : 0.25, life: pr?.life ?? 3, grav: pr?.grav ?? 0, kind, dmg, el: el && (kind !== 'presa' ? Math.random() < Math.max(chance, 0.8) : true) ? el : null, aoe, aoeDmg, mesh: g, rarity: w?.rarity ?? 0, fuse: 0, trail: 0, legendary: !!w && w.rarity === 3 });
  }
  updateProjectiles(dt: number) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i]; p.life -= dt; p.fuse += dt; p.vel.y -= p.grav * dt; const prev = p.pos.clone(); const len = p.vel.length() * dt; const steps = Math.max(1, Math.ceil(len / 0.3)); let hit: { t?: Target; at: THREE.Vector3; wall?: boolean } | null = null;
      if(p.kind==='core'){
        fly(p.mesh,p.fuse);
        this.fx.add.emit(p.pos.x,p.pos.y,p.pos.z,0,.6,0,.38,.36,.025,p.el?EL_COLOR[p.el]:0xffaf40,0,.3);
      }
      const dir = V3.copy(p.vel).normalize();
      const wall = this.col.ray(prev.x, prev.y, prev.z, dir.x, dir.y, dir.z, len + p.r);
      for (let s = 1; s <= steps && !hit; s++) { const q = prev.clone().addScaledVector(dir, len * s / steps); if (isFinite(wall) && len * s / steps >= wall - p.r) break;
        for (const t of this.targets()) { if (t.invuln || (p.kind === 'mini' && false)) continue; for (const sh of t.shapes()) { const hitS = sh.t === 'sphere' ? q.distanceTo(sh.c) < sh.r + p.r : Math.hypot(q.x - sh.x, q.z - sh.z) < sh.r + p.r && q.y > sh.y0 - p.r && q.y < sh.y1 + p.r; if (hitS) { hit = { t, at: q, }; (hit as { s?: Shape }).s = sh; break; } } if (hit) break; } }
      if (!hit && isFinite(wall)) hit = { at: prev.clone().addScaledVector(dir, Math.max(0, wall - 0.05)), wall: true };
      if (hit) { this.projImpact(p, hit); this.scene.remove(p.mesh); this.projs.splice(i, 1); continue; }
      p.pos.addScaledVector(dir, len); p.mesh.position.copy(p.pos); if (p.kind === 'sol') p.mesh.rotation.z += dt * 8; if (p.kind === 'presa') p.mesh.lookAt(p.pos.clone().add(p.vel));
      p.trail -= dt; if (p.trail <= 0) { p.trail = p.kind === 'presa' ? 0.012 : 0.02; const c = p.kind === 'presa' ? 0x87af52 : p.el ? EL_COLOR[p.el] : 0xf07837; this.fx.add.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.35, p.kind === 'presa' ? 0.12 : 0.4, 0.02, c, -1, 1); if (p.kind === 'sol') this.fx.smoke.emit(p.pos.x, p.pos.y, p.pos.z, 0, 0.3, 0, 0.6, 0.3, 0.8, 0x6a5a4a, 0, 1); }
      if (p.kind === 'mini' && p.fuse > 0.55) { this.projImpact(p, { at: p.pos.clone() }); this.scene.remove(p.mesh); this.projs.splice(i, 1); continue; }
      if (p.life <= 0 || p.pos.y < -10) { if (p.kind !== 'presa') this.projImpact(p, { at: p.pos.clone() }); this.scene.remove(p.mesh); this.projs.splice(i, 1); }
    }
    // explosões diferidas (evita recursão em onKill)
    while (this.pendingBlasts.length) { const b = this.pendingBlasts.pop()!; explodeAt(this, b.c, b.r, b.dmg, 'ability', b.el, b.ignore); }
  }
  projImpact(p: Proj, hit: { t?: Target; at: THREE.Vector3; wall?: boolean }) {
    const at = hit.at, m = this.mods;
    if (p.kind === 'presa') { if (hit.t) { const s = (hit as { s?: Shape }).s; const crit = !!s?.crit; const w = this.wp[this.cur]; dealDamage(this, hit.t, p.dmg * (s?.mult ?? 1), { crit, el: 'poison', elN: 1 + (p.rarity >= 2 ? 1 : 0), src: 'weapon', at, from: this.camera.position }); this.hitMarker(crit, hit.t.dead); this.sfx(crit ? 'crit' : 'hit', undefined, 0.6); if (crit && m.chain > 0 && !hit.t.dead) chainLightning(this, hit.t, m.chain, p.dmg * 0.5); void w; } this.fx.burst(at.x, at.y, at.z, 6, 4, 0.35, 0.18, 0x87af52, 4, 0.5); return; }
    if (p.kind === 'sol' || p.kind === 'core' || p.kind === 'mini') {
      const big = p.kind !== 'mini'; const R = p.kind === 'sol' ? p.aoe : (p.kind === 'core' ? 5 * m.coreRadius : 3 * (m.coreRadius)); const col = p.el ? EL_COLOR[p.el] : 0xf07837;
      if (hit.t && p.kind === 'sol') { const s = (hit as { s?: Shape }).s; dealDamage(this, hit.t, p.dmg * (s?.mult ?? 1), { crit: !!s?.crit, src: 'weapon', at, from: this.camera.position }); this.hitMarker(!!s?.crit, false); }
      const dmg = p.kind === 'sol' ? p.aoeDmg : p.dmg; this.fx.flash(at.x, at.y, at.z, 0xffd9a0, 1.2, R * 1.3, 0.28, 1); this.fx.ring(at.x, at.y + 0.1, at.z, col, 0.5, R, 0.45); this.fx.burst(at.x, at.y, at.z, big ? 46 : 20, big ? 12 : 8, 0.7, 0.4, col, 6, 0.6); this.fx.burst(at.x, at.y, at.z, 16, 6, 0.9, 0.3, 0xffe0a0, 2, 0.5); this.fx.puff(at.x, at.y, at.z, 8, 1.8, 0x5a4a40, 3);
      this.sfx(big ? 'explosion' : 'smallboom', at, 1); const dd = at.distanceTo(this.camera.position); this.shake(big ? Math.max(0, 0.5 - dd * 0.02) : 0.1);
      if(p.kind==='core') this.fx.crowns.cast(this.fx.group,at,col,R);
      if(p.kind==='core') this.fx.ring(at.x,at.y+.15,at.z,p.el?EL_COLOR[p.el]:0xffaf40,.2,R,.55);
      explodeAt(this, at, R, dmg, 'ability', p.el, p.kind === 'sol' ? hit.t : undefined, p.kind === 'sol' || p.kind === 'core');
      for (const t of this.targets()) if (!t.dead && p.el && t.center().distanceTo(at) < R + t.radius) applyEl(this, t, p.el, 1);
      if (p.kind === 'core' && m.coreSplit) for (let k = 0; k < 3; k++) { const a = k / 3 * 6.28 + Math.random(); this.spawnProj('mini', null, null, at.clone().add(new THREE.Vector3(0, 0.4, 0)), new THREE.Vector3(Math.cos(a) * 0.7, 0.9, Math.sin(a) * 0.7).normalize(), 30 * m.dmgMul, p.el, 1, null, 0, 9); const pj = this.projs[this.projs.length - 1]; pj.grav = 22; }
      if (p.kind === 'sol' && p.legendary) this.addZone({ x: at.x, z: at.z, y: at.y, r: 3, warn: 0.01, active: 4, dps: 9, el: 'fire', color: 0xf07837, kind: 'dot', owner: 'player' });
    }
  }
  // ---------------- Habilidades ----------------
  invokeRelic(storm:boolean){
    const from=this.camera.position.clone(),forward=this.camera.getWorldDirection(new THREE.Vector3());
    const targets=this.targets().filter(t=>{
      const pos=t.center(),v=pos.clone().sub(from);
      return !t.invuln && v.length()<=(storm?27:9.5)+t.radius &&
        (!storm||v.normalize().dot(forward)>.68) && this.col.los(from,pos);
    }).sort((a,b)=>a.pos.distanceToSquared(from)-b.pos.distanceToSquared(from)).slice(0,storm?4:8);
    if(!targets.length){this.banner(storm?'Mire em um alvo visível':'Aproxime-se de um alvo',.85);return}
    if(storm)this.qCd=9*this.mods.cdMul;else this.fCd=14*this.mods.cdMul;
    this.flow.tut(storm?'core':'pulse');this.vm.abil=1;
    this.sfx(storm?'condutor':'pulse');this.shake(.16);
    const color=storm?0x57deff:0xbbf858;
    let heal=0;
    for(const t of targets){
      const at=t.center().clone();
      if(storm){
        const top=at.clone();top.y+=8;
        this.fx.bolt(top,at,0xe1ffff,.42,.53);
        this.fx.bolt(top,at,color,.55,.92);
        this.fx.tracer(top,at,color,.11,.33);
        this.fx.crowns.cast(this.fx.group,t.pos,color,1.65);
        if(!t.isBoss)t.interrupt();
      }else{
        const end=from.clone().addScaledVector(forward,.75);end.y-=.25;
        this.fx.bolt(at,end,color,.44,.2);
        for(let j=0;j<22;j++){
          const v=at.clone().lerp(end,j/22),a=j*.66;
          this.fx.add.emit(v.x+Math.sin(a)*.22,v.y+Math.cos(a)*.22,v.z,0,.65,0,.55,.22,.02,j%2?0xf7dd72:color,0,.1);
        }
      }
      this.fx.burst(at.x,at.y,at.z,20,6,.54,.22,color,3,.28);
      const dealt = dealDamage(this,t,storm?65:38,{src:'ability',el:storm?'elec':'poison',at});
      if (!storm && (dealt > 0 || this.expedition?.guest)) heal += 5;
    }
    if(!storm){
      const before=this.player.hp;
      this.player.hp=Math.min(this.maxHpTotal(),before+Math.min(20,heal));
      this.fx.ring(from.x,this.player.pos.y+.12,from.z,color,9.5,.1,.56);
      this.banner('Seiva · +'+Math.round(this.player.hp-before)+' vida',1);
    }
  }
  throwCore() {
    if (this.qCd > 0 || this.state !== 'playing') return;
    if(this.wp[this.cur]?.id==='lira')return this.invokeRelic(true);
    const w = this.wp[this.cur]; const el: El = w?.el || 'fire'; this.qCd = 9 * this.mods.cdMul; this.vm.abil = 1; this.sfx('core');
    const o = this.camera.getWorldPosition(new THREE.Vector3()); const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion); const start = o.clone().addScaledVector(f, 0.6).add(new THREE.Vector3(0, -0.2, 0));
    const dir = f.clone(); dir.y += 0.12; dir.normalize(); this.spawnProj('core', null, null, start, dir, 70 * this.mods.dmgMul * this.metaDmg, el, 1, null, 0, 26); this.projs[this.projs.length - 1].grav = 13; this.flow.tut('core');
  }
  pulse(auto = false) {
    if (!auto && (this.fCd > 0 || this.state !== 'playing')) return; if(!auto && this.wp[this.cur]?.id==='dalia')return this.invokeRelic(false);
    if (!auto) this.fCd = 14 * this.mods.cdMul; this.vm.abil = 1; const c = this.player.pos.clone().setY(this.player.pos.y + 0.9); const R = pulseRadius; this.sfx('pulse'); this.shake(0.35);
    this.fx.crowns.cast(this.fx.group,this.player.pos,0x35daff,R);
    this.fx.flash(c.x, c.y, c.z, 0x74e7f6, 1, 6, 0.25, 0.9); this.fx.burst(c.x, c.y - 0.5, c.z, 40, 12, 0.6, 0.3, 0x74e7f6, 2, 0.1);
    for (const t of this.targets()) { const d = t.pos.distanceTo(this.player.pos); if (d > R + t.radius || t.dead || t.invuln || !this.col.los(c,t.center())) continue; const dir = V1.subVectors(t.pos, this.player.pos).setY(0).normalize(); if(!this.expedition?.guest)applyPulse(t,this.player.pos);
      const contact=t.center();
      this.fx.bolt(c.clone().addScaledVector(dir,.9).setY(c.y-.25),contact,0x67edff,.28,.22);
      this.fx.burst(contact.x,contact.y,contact.z,13,5,.35,.18,0x9effff,4,.2);
      dealDamage(this, t, (this.mods.pulseShock ? 45 : 22) * (t.isBoss ? 0.6 : 1), { src: 'ability', pulse:true, el: this.mods.pulseShock ? 'elec' : null, at: t.center() }); }
    for (let i = this.eprojs.length - 1; i >= 0; i--) { if (this.eprojs[i].pos.distanceTo(this.player.pos) < R) { const e = this.eprojs[i]; this.fx.burst(e.pos.x, e.pos.y, e.pos.z, 6, 4, 0.3, 0.2, e.color, 0, 0.5); if (e.mesh) this.scene.remove(e.mesh); this.eprojs.splice(i, 1); } }
    this.flow.tut('pulse');
  }
  // ---------------- Projéteis inimigos / zonas ----------------
  spawnEProj(o: Omit<EProj, 'mesh'>) {
    const g = new THREE.Group(); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: o.color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(o.kind === 'bolt' ? 0.9 : 1.7); g.add(s);
    g.add(new THREE.Mesh(o.kind === 'bolt' ? new THREE.OctahedronGeometry(0.16, 0) : new THREE.IcosahedronGeometry(o.r * 0.7, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }))); g.position.copy(o.pos); this.scene.add(g); this.eprojs.push({ ...o, mesh: g });
  }
  updateEProjs(dt: number) {
    const pl=this.player, guest=this.expedition?.remote;
    for (let i = this.eprojs.length - 1; i >= 0; i--) {
      const e = this.eprojs[i]; e.life -= dt; e.vel.y -= e.grav * dt; const len = e.vel.length() * dt; const dir = V3.copy(e.vel).normalize(); const wall = this.col.ray(e.pos.x, e.pos.y, e.pos.z, dir.x, dir.y, dir.z, len + e.r);
      let hitP=false,hitGuest=false;const reachable=Number.isFinite(wall)?Math.max(0,Math.min(wall-.05,len)):len;const steps=Math.max(1,Math.ceil(reachable/.35));for(let s=1;reachable>0&&s<=steps;s++){const q=V1.copy(e.pos).addScaledVector(dir,reachable*s/steps); if (pl.hp>0 && Math.hypot(q.x - pl.pos.x, q.z - pl.pos.z) < 0.45 + e.r && q.y > pl.pos.y - e.r && q.y < pl.pos.y + (this.crouched ? 1.2 : 1.85) + e.r) { hitP = true; break; } if(guest&&Math.hypot(q.x-guest.x,q.z-guest.z)<.45+e.r&&q.y>guest.y-e.r&&q.y<guest.y+(this.expedition?.peer?.crouched ? 1.2 : 1.85)+e.r){hitGuest=true;break;} }
      let remove = false; if (hitP) { this.hitPlayer(e.dmg, e.pos, { el: e.el }); remove = true; } else if(hitGuest){this.expedition?.hurtGuest(e.dmg,e.pos,{el:e.el});remove=true;} else if (isFinite(wall)) { remove = true; } else if (e.life <= 0) remove = true;
      if (remove) { const q = e.pos.clone().addScaledVector(dir, isFinite(wall) ? Math.max(0, wall - 0.1) : len * 0.5); this.fx.burst(q.x, q.y, q.z, 10, 5, 0.4, 0.22, e.color, 4, 0.5); this.fx.flash(q.x, q.y, q.z, e.color, 0.4, 1.8, 0.2, 0.8);
        if (e.kind === 'toxic' && !hitP && !hitGuest) { const gy = this.col.groundAt(q.x, q.z, 0.3, q.y + 1, 0.7); this.addZone({ x: q.x, z: q.z, y: gy, r: 2.3, warn: 0.01, active: 4, dps: 6, el: 'poison', color: EL_COLOR.poison, kind: 'dot' }); }
        if (e.kind === 'ember' && !hitP && !hitGuest) this.sfx('smallboom', q, 0.3);
        this.scene.remove(e.mesh!); this.eprojs.splice(i, 1); continue; }
      e.pos.addScaledVector(dir, len); e.mesh!.position.copy(e.pos); if (Math.random() < dt * 40) this.fx.add.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.3, 0.35, 0.02, e.color, 0, 1);
    }
  }
  addZone(o: Partial<Zone> & { x: number; z: number; y: number; r: number; warn: number; active: number; el: El | null; color: number; kind: 'dot' | 'burst' }) {
    const z: Zone = { dps: 0, burst: 0, bolt: false, ...o, t: 0, fired: false, tele: null, acc: 0 };
    if (z.warn > 0.05) z.tele = this.fx.tele(z.x, z.y, z.z, z.r, z.warn, z.color); this.zones.push(z);
  }
  lightningStrike(x: number, gy: number, z: number, r: number, dmg: number) {
    this.fx.bolt(new THREE.Vector3(x + (Math.random() - 0.5) * 2, gy + 18, z), new THREE.Vector3(x, gy, z), 0xd8f6ff, 0.28, 1.4); this.fx.bolt(new THREE.Vector3(x, gy + 18, z), new THREE.Vector3(x, gy, z), EL_COLOR.elec, 0.35, 0.6);
    this.fx.ring(x, gy + 0.1, z, EL_COLOR.elec, 0.4, r + 0.6, 0.4); this.fx.flash(x, gy + 1, z, 0xd8f6ff, 1, r * 2, 0.25, 1); this.fx.burst(x, gy + 0.3, z, 24, 8, 0.5, 0.25, 0xd8f6ff, 6, 0.8); this.sfx('elec', new THREE.Vector3(x, gy, z), 1); this.shake(0.12);
    const p = this.player.pos; if (Math.hypot(p.x - x, p.z - z) < r && p.y - gy < 3) this.hitPlayer(dmg, new THREE.Vector3(x, gy, z), { el: 'elec' });
  }
  updateZones(dt: number) {
    const guest=this.expedition?.remote;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]; z.t += dt; const p = this.player.pos;
      if(guest && !this.expedition?.guest && z.owner!=='player' && Math.hypot(guest.x-z.x,guest.z-z.z)<z.r && guest.y-z.y<(z.kind==='dot'?1.4:3.2)){
        if(z.kind==='burst'&&!z.fired&&z.t>=z.warn)this.expedition?.hurtGuest(z.burst||20,new THREE.Vector3(z.x,z.y,z.z),{el:z.el});
        else if(z.kind==='dot'&&z.fired){
          const aux=z as Zone & {netAcc?:number};aux.netAcc=(aux.netAcc||0)+dt;
          if(aux.netAcc>=.5){aux.netAcc=0;this.expedition?.hurtGuest((z.dps||6)*.5,new THREE.Vector3(z.x,z.y,z.z),{el:z.el,silent:true});}
        }
      }
      if (!z.fired && z.t >= z.warn) { z.fired = true; z.tele?.kill(); z.tele = null;
        if (z.kind === 'burst') { if (z.bolt) this.lightningStrike(z.x, z.y, z.z, z.r, z.burst || 20); else { this.fx.ring(z.x, z.y + 0.1, z.z, z.color, 0.5, z.r + 0.8, 0.45); this.fx.burst(z.x, z.y + 0.3, z.z, 40, 9, 0.9, 0.4, z.color, -4, 1.4); this.fx.flash(z.x, z.y + 1, z.z, z.color, 1, z.r * 2, 0.3, 1); this.sfx('smallboom', new THREE.Vector3(z.x, z.y, z.z), 0.9); this.shake(0.12); if (Math.hypot(p.x - z.x, p.z - z.z) < z.r && p.y - z.y < 3.2) this.hitPlayer(z.burst || 20, new THREE.Vector3(z.x, z.y, z.z), { el: z.el }); } }
        else { const m = new THREE.Mesh(new THREE.CircleGeometry(z.r, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(z.x, z.y + 0.07, z.z); this.scene.add(m); z.mesh = m; } }
      if (z.fired && z.kind === 'dot') {
        if (Math.random() < dt * 12 * this.fx.amount) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r; this.fx.add.emit(z.x + Math.cos(a) * r, z.y + 0.1, z.z + Math.sin(a) * r, 0, 1.0 + Math.random(), 0, 0.8, 0.3, 0.05, z.color, 0, 0.3); }
        if (z.mesh) ((z.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.3 + Math.sin(this.time * 4 + i) * 0.08 + Math.min(0, (z.warn + z.active - z.t)) * 0;
        if (Math.hypot(p.x - z.x, p.z - z.z) < z.r && p.y - z.y < 1.4 && z.owner !== 'player') { z.acc += dt; if (z.acc >= 0.5) { z.acc = 0; this.hitPlayer((z.dps || 6) * 0.5, new THREE.Vector3(z.x, z.y, z.z), { el: z.el, silent: true }); } }
        if (z.owner === 'player') { z.acc += dt; if (z.acc >= 0.5) { z.acc = 0; for (const t of this.targets()) if (!t.dead && Math.hypot(t.pos.x - z.x, t.pos.z - z.z) < z.r + t.radius) dealDamage(this, t, (z.dps || 6) * 0.5, { src: 'dot', el: z.el }); } }
      }
      if (z.t >= z.warn + z.active) { z.tele?.kill(); if (z.mesh) { this.scene.remove(z.mesh); ((z.mesh as THREE.Mesh).material as THREE.Material).dispose(); } this.zones.splice(i, 1); }
    }
  }
  inStormPrison(p:THREE.Vector3) {
    return (this.stormPrisons??[]).some(prison=>!prison.closed&&inStaticPrison(prison.vertices,p));
  }
  stormVisual(kind:'nova'|'vertex',point:THREE.Vector3) {
    const radius=kind==='nova'?VIGIA_JUMP.radius:2.5;
    this.fx.bolt(point.clone().add(new THREE.Vector3(0,kind==='nova'?9:15,0)),point,0xd8f6ff,.28,.62);
    this.fx.ring(point.x,point.y+.1,point.z,0x9fdaff,.48,radius,.44);
    this.fx.burst(point.x,point.y+.28,point.z,kind==='nova'?23:17,8,.43,.23,0xc8f4ff,5,.62);
    this.sfx(kind==='nova'?'storm_snap':'elec',point,.93);
  }
  private updateStormPrisons(dt:number) {
    if(!this.stormPrisons?.length)return;
    // Movement applies the same deterministic predicate against the host's
    // replicated triangle. Only the host advances strikes and lifetime.
    for(const prison of this.stormPrisons)prison.advanceAuthoritative(dt,[],()=>{},point=>{
      this.stormVisual('vertex',point);this.expedition?.stormCue('vertex',point);
      const hit=(p:THREE.Vector3)=>Math.hypot(p.x-point.x,p.z-point.z)<2.5&&p.y>=point.y-.35&&p.y-point.y<2.5;
      if(this.expedition)this.expedition.guardianImpact(hit,prison.damage,point,0,'elec');
      else if(hit(this.player.pos))this.hitPlayer(prison.damage,point,{el:'elec'});
    });
    this.stormPrisons=this.stormPrisons.filter(p=>!p.closed);
  }
  slowFromBell(_pos:THREE.Vector3) {
    if(this.state!=='playing' || this.player.hp<=0)return;
    this.player.bellSlow=Math.max(this.player.bellSlow,BELL.slow);
  }
  private updateSentinelBells() {
    if(!this.sentinelBells.length)return;
    const guest=this.expedition?.remote,local=this.player.pos;
    for(const bell of this.sentinelBells){
      if(bell.dead)continue;
      const owner=this.enemies.find(e=>e.id===bell.owner&&!e.dead);
      if(!owner){bell.dispose();bell.dead=true;continue;}
      const near=(p:THREE.Vector3)=>Math.hypot(p.x-bell.pos.x,p.z-bell.pos.z)<BELL.radius
        &&Math.abs(p.y-bell.pos.y)<1.55
        &&this.col.los(p.clone().add(new THREE.Vector3(0,.6,0)),bell.center());
      const a=this.player.hp>0&&near(local),b=guest&&near(guest);
      if(!a&&!b)continue;
      const id=b&&(!a||guest.distanceToSquared(bell.pos)<local.distanceToSquared(bell.pos))?2:1;
      owner.sentinelMark=id;bell.trigger();
      this.expedition?.bellEvent(bell.pos,id===2);
      if(id===1)this.slowFromBell(bell.pos);
    }
    this.sentinelBells=this.sentinelBells.filter(b=>!b.dead);
  }
  spawnEnemy(id: string, x: number, z: number) { const e = new Enemy(this, id, x, z, this.flow.hpMul(), this.flow.dmgMul()); this.enemies.push(e); return e; }
  onTargetKilled(t: Target) { this.flow.onKill(t); }
  // ---------------- Câmera e View model ----------------
  downEye=0;
  updateCamera(dt: number) {
    this.downEye=lerp(this.downEye,this.downed?1:0,Math.min(1,dt*6));
    const p = this.player, cam = this.camera, st = this.settings; const sp = Math.hypot(p.vel.x, p.vel.z);
    const bobOn = st.bob && !st.reduceMotion; const bob = bobOn && p.onGround ? Math.sin(p.bobT * 1.6) * Math.min(1, sp / 8) * 0.045 : 0; const bobX = bobOn && p.onGround ? Math.cos(p.bobT * 0.8) * Math.min(1, sp / 8) * 0.03 : 0;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.8); const sh = this.shakeAmt * this.shakeAmt;
    cam.position.set(p.pos.x + bobX * Math.cos(p.yaw), p.pos.y + (1.62-1.24*this.downEye) - .58*(this.downed?0:this.crouchBlend) + bob + (st.reduceMotion ? 0 : (p.dashT > 0 ? -0.15 : 0)), p.pos.z - bobX * Math.sin(p.yaw));
    cam.rotation.order = 'YXZ'; cam.rotation.set(p.pitch + (Math.random() - 0.5) * sh * 0.05, p.yaw + (Math.random() - 0.5) * sh * 0.05, (Math.random() - 0.5) * sh * 0.03 - (bobOn ? bobX * 0.1 : 0));
    this.fovKick = Math.max(0, this.fovKick - dt * 30); const w = this.wp[this.cur]; const zoom = w ? lerp(1, WEAPONS[w.id].adsZoom, this.ads) : 1;
    const fov = st.fov * zoom + (st.reduceMotion ? 0 : this.fovKick); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); this.fx.setScale(window.innerHeight * this.renderer.getPixelRatio(), fov); }
    this.muzzleLight.intensity *= Math.max(0, 1 - dt * 25);
  }
  updateView(dt: number) {
    const v = this.view; if (!v) return; const p = this.player, w = this.wp[this.cur]!; const vm = this.vm; const sp = Math.hypot(p.vel.x, p.vel.z); const t = this.time;
    const heavy=WEAPONS[w.id].kick>=.1;
    vm.kick *= Math.exp(-(heavy?10:15)*dt); vm.rot *= Math.exp(-(heavy?8:12)*dt); vm.abil = Math.max(0, vm.abil - dt * 3); vm.equip = Math.max(0, vm.equip - dt * 3.2); vm.flash -= dt;
    vm.sx = lerp(vm.sx, clamp(-this.lookDX * 0.0006, -0.05, 0.05), Math.min(1, dt * 8)); vm.sy = lerp(vm.sy, clamp(this.lookDY * 0.0006, -0.05, 0.05), Math.min(1, dt * 8)); this.lookDX *= Math.exp(-42*dt); this.lookDY *= Math.exp(-42*dt);
    const run = p.sprinting && p.onGround && sp > 5 ? 1 : 0; vm.bob = lerp(vm.bob, p.onGround ? Math.min(1, sp / 8) : 0.2, Math.min(1, dt * 8));
    const bobOn = this.settings.bob && !this.settings.reduceMotion ? 1 : 0.2; const bx = Math.sin(p.bobT * 0.8) * 0.012 * vm.bob * bobOn * (1 - this.ads * 0.8), by = Math.abs(Math.sin(p.bobT * 0.8)) * -0.012 * vm.bob * bobOn * (1 - this.ads * 0.8);
    const idle = Math.sin(t * 1.6) * 0.003, idleX = Math.cos(t * 1.1) * 0.003;
    const pos = V1.copy(v.base).lerp(v.ads, this.ads); const rp = vm.reloadPhase; let rx = 0, rz = 0, ry = 0, ox = 0, oy = 0;
    if (rp > 0) { const h = Math.min(1,rp*5,(1-rp)*5); const e=h*h*(3-2*h); rx = -0.55 * e; rz = 0.35 * e; oy = -0.06 * e; ox = -0.04 * e; if (rp > 0.3 && rp < 0.75) { ox += Math.sin(rp * 40) * 0.004; } const dr = v.moving.drum || v.moving.mag; if (dr) dr.rotation.x = rp * Math.PI * 4; if (v.moving.pump && rp > 0.5) v.moving.pump.position.z = -0.31 + Math.sin((rp - 0.5) * Math.PI * 2) * 0.06; }
    const ab = vm.abil; const eq = vm.equip;
    const motion=this.settings.reduceMotion?.25:1;
    const dip=Math.sin(Math.PI*rp)**2*motion;
    ox-=dip*.09; oy-=dip*.075; rz-=dip*(heavy?.52:.34)+this.slideBlend*.27*motion;
    ry+=dip*.26; rx+=Math.sin(2*Math.PI*rp)*dip*.2;
    v.root.position.set(pos.x + bx + vm.sx + idleX + ox + run * 0.04, pos.y + by + vm.sy + idle + oy - run * 0.06 - eq * 0.35 - ab * 0.16, pos.z + vm.kick * 0.12*motion + ab * 0.08);
    v.root.rotation.set(rx + vm.rot * 0.22*motion + ab * -0.5 + run * -0.2 + eq * 0.7 + vm.sy * 1.2, ry + vm.sx * 1.2 + run * 0.35, rz + run * -0.18 + bx * 2 + ab * 0.4);
    const sl = v.moving.slide; if (sl) { sl.userData.k = (sl.userData.k || 0) * Math.max(0, 1 - dt * 16); sl.position.z = sl.userData.k * 0.045; }
    const pm = v.moving.pump; if (pm && rp <= 0) { pm.userData.k = (pm.userData.k || 0) * Math.max(0, 1 - dt * 5); pm.position.z = -0.31 + Math.sin(pm.userData.k * Math.PI) * 0.09; }
    const co = v.moving.coil; if (co) { co.userData.k = (co.userData.k || 0) * Math.max(0, 1 - dt * 4); co.children.forEach((c, i) => { c.scale.setScalar(1 + co.userData.k * 0.35 * Math.sin(t * 40 + i)); }); }
    const rg = v.moving.ring; if (rg) rg.rotation.z += dt * (1 + this.coreCharge * 4);
    v.flash.visible = vm.flash > 0; if (v.flash.visible) { const s = 0.7 + Math.random() * 0.6; v.flash.scale.setScalar(s); v.flash.rotation.z = Math.random() * 6; }
    this.coreCharge = Math.max(0, this.coreCharge - dt * 1.4); if (this.fCd <= 0 && this.qCd <= 0) this.coreCharge = Math.max(this.coreCharge, 0.08);
    updateCore(v, this.coreState(w), t, this.settings.reduceFlash);
  }
  coreState(w: WeaponInst): CoreState { let f = 0, e = 0, pz = 0; for (const [id, n] of this.ups) { const u = UPGRADES.find(x => x.id === id); if (u?.el === 'fire') f += n; if (u?.el === 'elec') e += n; if (u?.el === 'poison') pz += n; } return { f: f + (w.el === 'fire' ? 0 : 0), e, p: pz, rarity: w.rarity, base: w.el, charge: this.coreCharge }; }
  // ---------------- Atualização principal ----------------
  update(dt: number) {
    if (this.noLock && !this.locked && (this.edgeX || this.edgeY)) this.look(this.edgeX * 1100 * dt, this.edgeY * 800 * dt);
    const room=this.expedition;
    if(room?.blocked&&this.flow.idx>0){this.firePressed=false;this.updateCamera(dt);this.updateView(dt);return;}
    if(this.chatOpen)this.clearCommands();
    this.time += dt; this.runTime += dt; if(!this.downed)this.stepPlayer(dt);else this.clearCommands(); if(this.state!=="playing") return; if (this.latch.q) { this.latch.q = false; this.throwCore(); } if (this.latch.f) { this.latch.f = false; this.pulse(); }
    this.qCd = Math.max(0, this.qCd - dt); this.fCd = Math.max(0, this.fCd - dt);
    if(!this.chatOpen&&!this.downed)this.updateWeapon(dt); this.flow.update(dt); if(this.state!=='playing') return;
    if(!room?.guest){
      for (let i=this.enemies.length-1;i>=0;i--){
        const e=this.enemies[i], remove=room ? room.simulate(e.pos,()=>e.update(dt)) : e.update(dt);
        if(remove){e.dispose();this.enemies.splice(i,1);}
      }
      if (this.forjaVigia && (room&&this.map.secretForge ? room.simulate(this.forjaVigia.pos,()=>this.forjaVigia!.update(dt)) : this.forjaVigia.update(dt))) { this.forjaVigia.dispose(); this.forjaVigia = null; }
      const boss=this.boss;
      if(boss&&(room?room.simulate(boss.pos,()=>boss.update(dt)):boss.update(dt))){
        this.flow.onBossDead(boss);boss.dispose();this.boss=null;if(this.flow.won)return;
      }
    }
    if(this.state==='playing')this.bossR12?.tick(dt);
    this.updateProjectiles(dt);
    if(!room?.guest){this.jade.tick();this.updateStormPrisons(dt);this.updateSentinelBells();this.updateEProjs(dt);this.updateZones(dt);if(this.state!=='playing')return;this.flow.hazards(dt);room?.collectGuest();this.flow.pickups(dt);}
    else this.updateZones(dt);

    this.guardianBanner?.update(); this.jade.advanceVisual();
    this.fx.update(dt, this.camera); this.map.anim.forEach(f => f(this.time, dt)); this.flow.ambient(dt);
    this.updateCamera(dt); this.updateView(dt);
    // sol segue o jogador (sombras)
    const s = this.map.sun; s.position.set(this.player.pos.x - 38, 70, this.player.pos.z - 26); s.target.position.copy(this.player.pos); s.target.updateMatrixWorld();
    for (const l of this.map.lights) { l.l.intensity = l.base * (l.flick ? 0.85 + Math.sin(this.time * 11 + l.ph) * 0.1 + Math.sin(this.time * 23 + l.ph) * 0.05 : 1); }
    this.dmg.update(dt, this.camera, window.innerWidth, window.innerHeight);
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) { ui.get().hud.banner = ''; this.pushHud(true); } } if (this.reactT > 0) { this.reactT -= dt; if (this.reactT <= 0) { ui.get().hud.reaction = null; } }
    if (this.hitDirT > 0) this.hitDirT -= dt;
  }
  // ---------------- HUD ----------------
  pushHud(force = false) {
    this.hudT -= this.renderer instanceof SoftwareView ? .1 : 1 / 60; if (!force && this.hudT > 0) return; this.hudT = 0.06; const p = this.player; const w = this.wp[this.cur]; const h = ui.get().hud; const m = this.mods;
    const hud: Hud = { ...h, hp: Math.max(0, Math.ceil(p.hp)), maxHp: this.maxHpTotal(), shield: Math.ceil(p.shield), maxShield: m.maxShield, ammo: w?.mag ?? 0, mag: w ? this.magSize(w) : 0, reserve: w?.reserve ?? 0, reloading: this.reloadT > 0 ? 1 - this.reloadT / this.reloadTotal : 0,
      weapons: this.wp.map(x => this.wstat(x)), cur: this.cur, qCd: this.qCd, qMax: 9 * m.cdMul, fCd: this.fCd, fMax: 14 * m.cdMul, gold: this.gold, dash: p.dashCharges,
      stance:this.slideT>0?'Deslizando':this.crouched?'Agachado':p.sprinting?'C · Deslizar':'',
      cpu:this.renderer instanceof SoftwareView ? Math.round(this.fps) : undefined,
      dashFX: p.dashT>0 && !this.settings.reduceMotion && !this.settings.reduceFlash ? '#'+this.trailColor().toString(16).padStart(6,'0') : undefined,
      spread: this.settings.reduceMotion?0:Math.round((this.bloom*8+this.vm.kick*10)*(1-this.ads*.7)), dashMax: m.dashCharges,
      boss: this.boss ? { name: this.boss.name, title: this.boss.title, hp: Math.max(0, this.boss.hp), max: this.boss.maxHp, phase: this.boss.phase, vuln: this.boss.vuln > 0 } : this.forjaVigia && !this.forjaVigia.dead && this.player.pos.z>=20.7 ? {name:this.forjaVigia.name,title:'Guardião da Câmara',hp:Math.max(0,this.forjaVigia.hp),max:this.forjaVigia.maxHp,phase:1,vuln:this.forjaVigia.exposed}:null, left: this.enemies.filter(e => !e.dead && !e.dummy).length + (this.boss ? 1 : 0) + (this.forjaVigia && !this.forjaVigia.dead ? 1 : 0),
      status: [p.burn > 0 ? 'EM CHAMAS' : '', p.slow > 0 ? 'ENVENENADO' : '', p.bellSlow > 0 ? 'MARCADO PELO SINO' : '', this.inStormPrison(p.pos) ? 'PRISÃO ESTÁTICA' : '', p.noDash > 0 ? 'CARGA ELÉTRICA' : ''].filter(Boolean), ads: this.ads > 0.5, lowAmmo: !!w && w.mag <= Math.max(1, this.magSize(w) * 0.25),
      ups: [...this.ups.entries()].map(([id, n]) => { const u = UPGRADES.find(x => x.id === id)!; return { id, name: u.name, n, rarity: u.rarity, cat: u.cat, glyph: u.glyph, desc: u.desc, el: u.el }; }), stats: { kills: this.stats.kills, damage: Math.round(this.stats.damage), time: this.runTime, reactions: this.stats.reactions, gold: this.gold }, essence: this.save.essence,
      debug: this.debug ? `FPS ${this.fps.toFixed(0)} · inimigos ${this.enemies.length} · proj ${this.projs.length + this.eprojs.length} · pos ${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}` : '' };
    ui.set({ hud }); (window as unknown as { __hitDir: number }).__hitDir = this.hitDirT > 0 ? this.hitDirA - p.yaw : 999;
  }
  // ---------------- Debug ----------------
  drawDebug() {
    if (!this.dbgGroup) { this.dbgGroup = new THREE.Group(); const lm = new THREE.LineBasicMaterial({ color: 0x00ff88 }); for (const b of this.col.boxes) { if (b.y1 > 50) continue; const g = new THREE.BoxGeometry(b.w, b.y1 - b.y0, b.d); const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), lm); e.position.set(b.x, (b.y0 + b.y1) / 2, b.z); this.dbgGroup.add(e); }
      const pm = new THREE.PointsMaterial({ color: 0x66aaff, size: 0.15 }); const pts: number[] = []; const n = this.nav; for (let i = 0; i < n.ok.length; i++) if (n.ok[i]) pts.push(n.x0 + ((i % n.nx) + 0.5), n.h[i] + 0.1, n.z0 + (((i / n.nx) | 0) + 0.5)); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); this.dbgGroup.add(new THREE.Points(pg, pm));
      const sp = new THREE.PointsMaterial({ color: 0xff3366, size: 0.6 }); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(this.map.def.spawns.flatMap(([x, z]) => [x, this.col.groundAt(x, z, 0.3, 30, 0.6) + 0.3, z]), 3)); this.dbgGroup.add(new THREE.Points(sg, sp)); this.scene.add(this.dbgGroup);
      for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff0044, wireframe: true })); m.visible = false; this.scene.add(m); this.dbgSpheres.push(m); } }
    let k = 0; for (const t of this.targets()) for (const s of t.shapes()) { if (k >= 40) break; const m = this.dbgSpheres[k++]; m.visible = true; if (s.t === 'sphere') { m.position.copy(s.c); m.scale.setScalar(s.r); } else { m.position.set(s.x, (s.y0 + s.y1) / 2, s.z); m.scale.set(s.r, (s.y1 - s.y0) / 2, s.r); } } for (; k < 40; k++) this.dbgSpheres[k].visible = false;
  }
  // ---------------- Loop ----------------
  loop = () => {
    requestAnimationFrame(this.loop); const elapsed=this.clock.getDelta();
    const dt = Math.min(0.05, elapsed); this.fpsAcc += elapsed; this.fpsN++; if (this.fpsAcc > 0.5) { this.fps = this.fpsN / this.fpsAcc; this.adaptResolution(); this.fpsAcc = 0; this.fpsN = 0; }
    this.coop?.tick(dt);this.chatPanel?.tick();
    const r = this.renderer; r.clear(); trackEnemies(this);
    if (this.state === 'menu' || this.state === 'loading') { this.flow.renderMenu(dt); return; }
    if (this.state === 'playing') {
      const span=r instanceof SoftwareView ? Math.min(.15,elapsed) : dt;
      const steps=Math.max(1,Math.ceil(span/.05));
      for(let i=0;i<steps && this.state==='playing';i++)this.update(span/steps);
      this.pushHud();
    } else if (this.state === 'paused' || this.state === 'ui') { /* mundo congelado */ } else if (this.state === 'dead' || this.state === 'victory') { this.flow.endUpdate(dt); }
    if (this.debug) this.drawDebug();
    if (!this.map) return; r.render(this.scene, this.camera);
    if (this.view && !this.downed && (this.state === 'playing' || this.state === 'paused' || this.state === 'ui') && this.wp[this.cur]) { r.clearDepth(); r.render(this.vScene, this.vCam); }
  };
}
export { META };
