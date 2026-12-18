// Chefes: Kargan (modelo KayKit + armadura autoral), Vyra (serpente procedural) e Aetherion (núcleo partido procedural).
import * as THREE from 'three';
import { EL_COLOR, type El } from './data';
import { cloneChar, models, type CharInst } from './assets';
import { newStatus, tickStatus, statusGlow, type Shape, type Status, type Target } from './combat';
import { toon, glowSprite, BRONZE, DARKMET } from './decor';
import type { Game } from './game';

interface Wave { x: number; z: number; r: number; speed: number; max: number; dmg: number; mesh: THREE.Group; hit: boolean; el: El | null }
const V = new THREE.Vector3();
let BID = 9000;

export abstract class Boss implements Target {
  id = BID++; isBoss = true; pos = new THREE.Vector3(); hp: number; maxHp: number; dead = false; st: Status = newStatus(); radius = 1.4; height = 4; invuln = true; cc = 0.95;
  root = new THREE.Group(); yaw = 0; phase = 1; t = 0; atk: { id: string; t: number; wind: number; total: number; fired: boolean; t0hit?: number; lt?: number } | null = null; cd = 2.5; flash = 0; vuln = 0; waves: Wave[] = []; intro = 3; last = ''; deadT = 0; transT = 0; gy = 0;
  private readonly r11Ornaments: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>[] = [];
  abstract name: string; abstract title: string;
  constructor(public g: Game, hp: number) { this.hp = this.maxHp = hp; g.scene.add(this.root); }
  abstract shapes(): Shape[];
  abstract center(): THREE.Vector3;
  abstract think(dt: number, dist: number): void;
  abstract runAtk(dt: number, dist: number): void;
  abstract anim(dt: number): void;
  abstract enterPhase2(): void;
  abstract onDeathFx(dt: number): boolean;
  hurt(_d: number, _c: boolean, _f: THREE.Vector3) { void _d; void _c; void _f; this.flash = 0.08; if (this.phase === 1 && this.hp < this.maxHp * 0.5 && this.transT <= 0) { this.phase = 2; this.transT = 2.6; this.atk = null; this.enterPhase2(); } }
  push() { /* chefes resistem a controle */ }
  interrupt() { /* sem interrupção */ }
  kill() { this.g.bossR12?.clear(this); this.dead = true; this.hp = 0; this.atk = null; this.deadT = 0; this.g.sfx('roar', this.pos, 1); }
  begin(id: string, wind: number, total: number) { this.atk = { id, t: 0, wind, total, fired: false }; this.last = id; }
  ready(): boolean { return !this.atk; }
  followChainChop(_target:THREE.Vector3) {}
  mkWave(x: number, z: number, speed: number, max: number, dmg: number, color: number, el: El | null = null) {
    const grp = new THREE.Group(); const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.55 });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), mat); wall.scale.set(1, 0.9, 1); grp.add(wall);
    const rg = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 })); rg.position.y = 0.05; grp.add(rg);
    grp.position.set(x, this.gy + 0.02, z); this.g.scene.add(grp); this.waves.push({ x, z, r: 1, speed, max, dmg, mesh: grp, hit: false, el }); this.g.sfx('pulse', this.pos, 0.7);
  }
  updateWaves(dt: number) {
    const g = this.g, p = g.player.pos;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.r += w.speed * dt; w.mesh.scale.set(w.r, 1, w.r); (w.mesh.children[0] as THREE.Mesh).scale.y = 0.9; const fade = 1 - w.r / w.max; ((w.mesh.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.min(1, fade * 2.2);
      const d = Math.hypot(p.x - w.x, p.z - w.z);
      if (!w.hit && Math.abs(d - w.r) < 0.8 && p.y - g.col.groundAt(p.x, p.z, 0.3, p.y, 0.7) < 0.85) { w.hit = true; g.hitPlayer(w.dmg, new THREE.Vector3(w.x, p.y, w.z), { el: w.el }); }
      if (w.r >= w.max) { g.scene.remove(w.mesh); w.mesh.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.waves.splice(i, 1); }
    }
  }
  clearWaves() { for (const w of this.waves) this.g.scene.remove(w.mesh); this.waves = []; }
  update(dt: number): boolean {
    const g = this.g; this.t += dt; if (this.flash > 0) this.flash -= dt; if (this.vuln > 0) this.vuln -= dt;
    this.gy = g.col.groundAt(this.pos.x, this.pos.z, 0.5, 30, 0.7); this.updateWaves(dt);
    if (this.dead) { this.deadT += dt; return this.onDeathFx(dt); }
    tickStatus(g, this, dt, g.mods);
    if (this.intro > 0) { this.intro -= dt; this.invuln = true; this.anim(dt); if (this.intro <= 0) this.invuln = false; return false; }
    if (this.transT > 0) { this.transT -= dt; this.invuln = true; this.anim(dt); if (this.transT <= 0) this.invuln = false; return false; }
    const p = g.player.pos, dist = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (this.atk) { this.atk.t += dt; this.runAtk(dt, dist); } else this.think(dt, dist);
    this.anim(dt); return false;
  }
  face(dx: number, dz: number, r: number, dt: number) { const t = Math.atan2(dx, dz); let d = t - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, r * dt); }
  // Decorative geometry has no effect on shapes(), attack state or damage.
  protected ornament(
    parent: THREE.Object3D | undefined, name: string, geo: THREE.BufferGeometry, color: number,
    x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, emissive = 0, glow = 0,
  ) {
    const mesh = new THREE.Mesh(geo, toon(color, emissive, glow));
    mesh.name = name; mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true;
    parent?.add(mesh); this.r11Ornaments.push(mesh);
    return mesh;
  }
  dispose() {
    this.g.bossR12?.clear(this); this.g.scene.remove(this.root); this.clearWaves();
    for (const mesh of this.r11Ornaments) { mesh.geometry.dispose(); mesh.material.dispose(); }
    this.r11Ornaments.length = 0;
  }
}

// ===================== KARGAN =====================
export class Kargan extends Boss {
  name = 'Kargan'; title = 'o Forjador'; ch: CharInst; mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction> = {}; cur = ''; head?: THREE.Object3D; chest?: THREE.Object3D; headP = new THREE.Vector3(); coreP = new THREE.Vector3();
  hammerMesh!:THREE.Group;
  plates: THREE.Object3D[] = []; core: THREE.Mesh; dash = new THREE.Vector3(); tele: ReturnType<Game['fx']['tele']> | null = null; speed = 4.6; sx = 0; sz = 0; glows: THREE.MeshToonMaterial[] = []; baseMats: THREE.MeshToonMaterial[];
  constructor(g: Game, x: number, z: number, hp: number) {
    super(g, hp); this.radius = 1.5; this.height = 4.8; this.pos.set(x, 0, z);
    const forgeLook = !!models.KarganKayKit20;
    const oldClips = models.Barbarian.animations;
    this.ch = forgeLook ? cloneChar('KarganKayKit20', 4.8, 0xffffff)
      : cloneChar('Barbarian', 4.8, 0x7a6a62, ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug', 'Barbarian_Hat', 'Barbarian_Cape']);
    if (forgeLook) for (const clip of oldClips) {
      // KayKit 2 omits editor-only IK controls. The baked deform tracks
      // and attachment sockets remain, with their original time samples.
      const visibleTracks = clip.tracks.filter(track => this.ch.root.getObjectByName(THREE.PropertyBinding.parseTrackName(track.name).nodeName));
      this.ch.clips.set(clip.name, new THREE.AnimationClip(clip.name, clip.duration, visibleTracks, clip.blendMode));
    }

    this.root.add(this.ch.root); this.mixer = new THREE.AnimationMixer(this.ch.root); this.head = this.ch.bone('head'); this.chest = this.ch.bone('chest') || this.ch.bone('spine');
    for (const m of this.ch.mats) { m.emissive.setHex(0x401400); m.emissiveIntensity = 0.5; } this.baseMats = this.ch.mats;
    const hb = this.ch.bone('handslot.r'); const ham = this.hammerMesh = new THREE.Group();
    { const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.9, 8), toon(0x4a3426)); hd.position.set(0, 0.4, 0); ham.add(hd); }
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.55), toon(0x3a3f42)); head.position.y = 1.4; ham.add(head);
    for (const sx of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 8), toon(BRONZE)); cap.rotation.z = Math.PI / 2; cap.position.set(sx * 0.5, 1.4, 0); ham.add(cap); const gl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.4, 0.4), toon(0xf07837, 0xf07837, 1.8)); gl.position.set(sx * 0.48, 1.4, 0); ham.add(gl); }
    ham.rotation.set(Math.PI / 2, 0, 0); ham.scale.setScalar(1.1); hb?.add(ham);
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(forgeLook ? .22 : .34, 0), toon(0xf07837, 0xf07837, 1.3));
    this.core.position.set(0, 0.05, 0.3); this.chest?.add(this.core);
    if (forgeLook) {
      this.forgeCostume();
    } else {
    for (const side of ['upperarm.l', 'upperarm.r']) { const b = this.ch.bone(side); if (!b) continue; const p = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon(BRONZE)); p.scale.set(1.1, 0.9, 1.1); p.position.y = 0.1; p.rotation.z = side.endsWith('l') ? -0.5 : 0.5; b.add(p); for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 5), toon(DARKMET)); sp.position.set(0, 0.34, (i - 1) * 0.16); p.add(sp); } }
    for (const [px, rz] of [[-0.2, 0.3], [0.2, -0.3]]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.62, 0.1), toon(BRONZE)); pl.position.set(px, 0.05, 0.42); pl.rotation.z = rz; this.chest?.add(pl); this.plates.push(pl); }
    const hg = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 5), toon(DARKMET)); hg.position.set(0.18, 0.28, 0.0); hg.rotation.z = -0.4; this.head?.add(hg); const hg2 = hg.clone(); hg2.position.x = -0.18; hg2.rotation.z = 0.4; this.head?.add(hg2);
    this.ornament(this.head, 'R11KarganBrow', new THREE.BoxGeometry(.58, .09, .08), 0xe7b171, 0, .24, .38);
    for (const side of [-1, 1]) {
      this.ornament(this.head, 'R11KarganHorn', new THREE.ConeGeometry(.06, .44, 6), 0xe7b171, side * .34, .34, .02, 0, 0, -side);
    }
    this.ornament(this.head, 'R11KarganRoofBase', new THREE.BoxGeometry(.98, .08, .78), 0x105140, 0, .46, 0);
    this.ornament(this.head, 'R11KarganRoofCap', new THREE.BoxGeometry(.70, .08, .58), 0x8e4426, 0, .56, 0);
    this.ornament(this.head, 'R11KarganSpire', new THREE.ConeGeometry(.07, .22, 6), 0xe7b171, 0, .70, 0);
    for (const side of [-1, 1]) {
      this.ornament(this.chest, 'R11KarganStandardPole', new THREE.CylinderGeometry(.025, .025, 1.5, 6), 0xb58b4f, side * .44, .55, -.34, 0, 0, side * .06);
      this.ornament(this.chest, 'R11KarganStandard', new THREE.BoxGeometry(.40, .86, .04), 0x8e4426, side * .48, .72, -.38, 0, 0, side * .06);
      this.ornament(this.chest, 'R11KarganStandardValance', new THREE.BoxGeometry(.40, .12, .045), 0xe7b171, side * .48, 1.10, -.38, 0, 0, side * .06);
    }
    for (let i = -2; i <= 2; i++) {
      this.ornament(this.chest, 'R11KarganSkirtPlate', new THREE.BoxGeometry(.24, .42, .05), i % 2 ? 0x105140 : 0x8e4426, i * .24, -.62, .30, .18, i * .18);
    }
    }
    this.root.position.copy(this.pos); this.play('Taunt', true);
    this.glows = [this.core.material as THREE.MeshToonMaterial];
  }
  private forgeCostume() {
    // One fitted iron hood, one pauldron, split chest shield. No old
    // ornaments survive in this branch; the full 2.0 body is the new skin.
    for (const m of this.ch.meshes) {
      const mat = m.material as THREE.MeshToonMaterial;
      if (m.name === 'Barbarian_BearHat') mat.color.setHex(0x7b706b);
      if (m.name.includes('Leg')) mat.color.setHex(0xa29b95);
      if (m.name === 'Barbarian_Body') mat.color.setHex(0xe4b493);
      if (mat.map) m.userData.previewPalette = true;
    }
    const iron = 0x333746, edge = 0xb56f43, oxide = 0x713427;
    const shoulder = this.ch.bone('upperarm.l');
    const armor = new THREE.SphereGeometry(.29, 8, 5, 0, Math.PI * 2, 0, Math.PI * .57);
    this.ornament(shoulder, 'KarganOmbreira', armor, iron, 0, .12, 0, 0, 0, -.42).scale.set(1.15, .86, 1.02);
    for (const side of [-1, 1]) {
      const wrist = this.ch.bone(side < 0 ? 'wrist.r' : 'wrist.l');
      this.ornament(wrist, 'KarganBraçadeira', new THREE.CylinderGeometry(.125,.145,.16,8), iron, 0, .05, 0);
      this.ornament(wrist, 'KarganAro', new THREE.CylinderGeometry(.132,.132,.025,8), edge, 0, .125, 0);
    }
    const forgePlate = (points: Array<[number,number]>, depth: number) => {
      const path = new THREE.Shape(); points.forEach(([x,y], i)=> i===0 ? path.moveTo(x,y) : path.lineTo(x,y)); path.closePath();
      return new THREE.ExtrudeGeometry(path,{depth,bevelEnabled:true,bevelSize:.015,bevelThickness:.012,bevelSegments:1,steps:1});
    };
    for (const side of [-1, 1]) {
      const shape = ([[.055,.27],[.23,.24],[.29,.13],[.27,-.15],[.10,-.24],[.055,-.19]] as Array<[number,number]>).map(([x,y]):[number,number]=>[x*side,y]);
      const lid = this.ornament(this.chest, 'KarganPlacaFrontal', forgePlate(shape,.035), iron, 0, .05, .393);
      const seam = this.ornament(lid, 'KarganRebite', new THREE.IcosahedronGeometry(.033,0), edge, .20*side, .172, .057);
      seam.castShadow = false; this.plates.push(lid);
    }
    this.ornament(this.chest,'KarganAvental',forgePlate([[-.23,.04],[.23,.04],[.25,-.30],[.13,-.38],[-.17,-.35],[-.25,-.28]],.024),oxide,0,-.62,.25);
    // Same hammer origin and silhouette at combat scale; only a muted finish.
    const finish = [0x573f32, 0x31323c, edge, 0xf07837, edge, 0xf07837];
    this.hammerMesh.children.forEach((part, i) => {
      if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshToonMaterial) part.material.color.setHex(finish[i]);
    });
  }
  play(n: string, loop = true, ts = 1, fade = 0.2) {
    let a = this.actions[n]; if (!a) { const c = this.ch.clips.get(n); if (!c) return null; a = this.actions[n] = this.mixer.clipAction(c); }
    if (this.cur === n && loop) { a.timeScale = ts; return a; } const prev = this.actions[this.cur]; a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; a.timeScale = ts; a.fadeIn(fade).play(); if (prev && prev !== a) prev.fadeOut(fade); this.cur = n; return a;
  }
  center() { return V.set(this.pos.x, this.pos.y + 2.5, this.pos.z).clone(); }
  shapes(): Shape[] {
    if (this.dead || this.invuln) return []; const o: Shape[] = [{ t: 'sphere', c: this.headP, r: 0.55, mult: 1, crit: true }];
    if (this.phase === 2 || this.vuln > 0) o.push({ t: 'sphere', c: this.coreP, r: 0.6, mult: this.phase === 2 ? 2.2 : 1.6, crit: true });
    o.push({ t: 'cyl', x: this.pos.x, z: this.pos.z, y0: this.pos.y, y1: this.pos.y + 4.1, r: 1.25, mult: (this.phase === 2 ? 0.85 : 0.65) * (this.vuln > 0 ? 1.5 : 1), crit: false }); return o;
  }
  enterPhase2() { this.g.sfx('roar', this.pos, 1); this.g.shake(0.6); this.speed = 5.8; this.clearWaves(); this.g.bossBanner('Kargan expõe o núcleo!'); this.play('Taunt', false, 0.8); const c = this.center(); this.g.fx.burst(c.x, c.y + 0.5, c.z, 60, 12, 1, 0.5, 0xb58b4f, 8, 0.6); this.g.fx.ring(this.pos.x, this.gy + 0.1, this.pos.z, 0xf07837, 1, 14, 0.8); this.plates.forEach(p => { p.visible = false; }); this.cd = 1.8; this.glows.forEach(m => { m.emissiveIntensity = 2.4; }); }
  think(dt: number, dist: number) {
    this.mixer?.update(dt);
    const g = this.g, p = g.player.pos; this.cd -= dt; this.face(p.x - this.pos.x, p.z - this.pos.z, 3, dt);
    const sp = this.speed * (1 - Math.min(0.3, this.st.poison * 0.05)); if (dist > 5.5 && (g.bossR12?.hammerHeld()??true)) { g.col.move(this.pos, Math.sin(this.yaw) * sp * dt, Math.cos(this.yaw) * sp * dt, 1.3, 4, 0.5); this.play(this.phase === 2 ? 'Running_A' : 'Walking_A', true, this.phase === 2 ? 1.0 : 1.1); } else this.play('2H_Melee_Idle');
    if (this.cd > 0) return;
    if(dist>=5&&dist<=26&&g.bossR12?.beginHammer(this,p,this.hammerMesh.getWorldPosition(new THREE.Vector3()))){this.begin('r12hammer',1,1);this.play('Throw',false,1);return;}
    if(dist>=5&&dist<19&&g.bossR12?.beginChain(this,p)){this.begin('r12chain',.8,1.05);this.play('Throw',false,1.15);return;}
    const r = Math.random(); const normal = dist < 8 ? ['chop', 'chop', 'wave', 'embers'] : dist < 16 ? ['charge', 'embers', 'wave', 'embers'] : ['charge', 'charge', 'embers'];
    const opts=g.bossR12?.hammerOptions(normal)??normal; let id = opts[Math.floor(r * opts.length)]; if (id === this.last && Math.random() < 0.7) id = opts[(opts.indexOf(id) + 1) % opts.length];
    const k = this.phase === 2 ? 0.8 : 1;
    if(id==='chop'){this.followChainChop(p);return;} else if (id === 'wave') this.begin('wave', 1.0 * k, 2.4); else if (id === 'charge') this.begin('charge', 1.3 * k, 4); else this.begin('embers', 0.9 * k, 1.8);
    const a = this.atk!;
    if (id === 'wave') { this.play('Spellcast_Raise', false, 1.0); this.tele = g.fx.tele(this.pos.x, this.gy, this.pos.z, 7, a.wind, 0xff7a30); }
    else if (id === 'charge') { this.play('Taunt', false, 1.6); this.dash.set(p.x - this.pos.x, 0, p.z - this.pos.z).normalize(); this.tele = g.fx.tele(this.pos.x, this.gy, this.pos.z, 1.7, a.wind, 0xff4a2a, { rect: true, len: 26, yaw: Math.atan2(this.dash.x, this.dash.z) + Math.PI }); this.sx = 0; }
    else this.play('Throw', false, 1.0);
    g.sfx('telegraph', this.pos, 0.8);
  }
  followChainChop(_target:THREE.Vector3){
    const g=this.g,k=this.phase===2?.8:1;
    // Same preparation/damage/timing as the old stand-alone Chop regardless of caller.
    this.begin('chop',1.15*k,2.3);
    const a=this.atk!;
    this.play('2H_Melee_Attack_Chop',false,1.5/a.wind*.65);
    const fx=this.pos.x+Math.sin(this.yaw)*4.6,fz=this.pos.z+Math.cos(this.yaw)*4.6;
    this.tele=g.fx.tele(fx,this.gy,fz,4.6,a.wind,0xff4a2a);this.sx=fx;this.sz=fz;
    g.sfx('telegraph',this.pos,.8);
  }
  runAtk(dt: number, dist: number) {
    const a = this.atk!, g = this.g, p = g.player.pos; void dist;
    if(a.id==='r12chain'){if(a.t>=a.total){this.atk=null;this.cd=.85;}return;}
    if(a.id==='r12hammer'){if(a.t>=a.wind){this.atk=null;this.cd=.16;}return;}
    if (a.id !== 'charge' || a.t < a.wind) this.face(p.x - this.pos.x, p.z - this.pos.z, a.id === 'charge' ? 0.6 : 2.2, dt);
    if (a.id === 'chop' && !a.fired && a.t >= a.wind) { a.fired = true; g.sfx('slam', this.pos, 1); g.shake(0.5); g.fx.ring(this.sx, this.gy + 0.1, this.sz, 0xf07837, 0.5, 5, 0.5); g.fx.burst(this.sx, this.gy + 0.3, this.sz, 40, 10, 0.8, 0.36, 0xf07837, 8, 0.9); g.fx.puff(this.sx, this.gy + 0.2, this.sz, 10, 1.8, 0x5a4a40, 3); if (Math.hypot(p.x - this.sx, p.z - this.sz) < 4.6 && p.y - this.gy < 1.4) g.hitPlayer(38, this.pos, { el: 'fire' }); if (this.phase === 2) for (let i = 0; i < 8; i++) { const an = i / 8 * 6.28; g.spawnEProj({ pos: new THREE.Vector3(this.sx, this.gy + 0.6, this.sz), vel: new THREE.Vector3(Math.cos(an) * 9, 3, Math.sin(an) * 9), r: 0.3, dmg: 10, el: 'fire', kind: 'ember', life: 2.5, grav: 8, color: 0xf07837, owner: this.id }); } this.vuln = 1.4; }
    if (a.id === 'wave' && !a.fired && a.t >= a.wind) { a.fired = true; g.shake(0.45); this.mkWave(this.pos.x, this.pos.z, 11, 30, 24, 0xf07837, 'fire'); g.fx.burst(this.pos.x, this.gy + 0.3, this.pos.z, 30, 9, 0.7, 0.3, 0xf07837, 6, 0.6); this.play('Cheer', false, 2); }
    if (a.id === 'wave' && this.phase === 2 && a.t > a.wind + 0.55 && a.fired && a.total < 99) { a.total = 99; this.mkWave(this.pos.x, this.pos.z, 11, 30, 24, 0xf07837, 'fire'); setTimeout(() => { }, 0); }
    if (a.id === 'embers' && !a.fired && a.t >= a.wind) { a.fired = true; g.sfx('eshoot', this.pos, 1); const n = this.phase === 2 ? 7 : 5; const o = this.center().add(new THREE.Vector3(Math.sin(this.yaw) * 1.5, 0.8, Math.cos(this.yaw) * 1.5)); const base = Math.atan2(p.x - o.x, p.z - o.z);
      for (let i = 0; i < n; i++) { const an = base + (i - (n - 1) / 2) * 0.17; const tgt = new THREE.Vector3(Math.sin(an) * 16, (p.y + 1.2 - o.y) * 0.8, Math.cos(an) * 16); g.spawnEProj({ pos: o.clone(), vel: tgt, r: 0.32, dmg: 14, el: 'fire', kind: 'ember', life: 4, grav: 0, color: 0xf07837, owner: this.id }); } }
    if (a.id === 'charge') {
      if (a.t >= a.wind) {
        if (!a.fired) { a.fired = true; this.tele?.kill(); this.tele = null; g.sfx('roar', this.pos, 0.7); this.play('Running_B', true, 1.5); }
        const sp = 21; const x0 = this.pos.x, z0 = this.pos.z; g.col.move(this.pos, this.dash.x * sp * dt, this.dash.z * sp * dt, 1.3, 4, 0.5); this.yaw = Math.atan2(this.dash.x, this.dash.z); this.sx += sp * dt;
        if (Math.random() < 0.8) g.fx.puff(this.pos.x, this.gy + 0.3, this.pos.z, 2, 1.2, 0x6a5a4a, 1.5, 0.6);
        if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2.6 && Math.abs(p.y - this.gy) < 2.2 && !a.t0hit) { a.t0hit = 1; g.hitPlayer(36, this.pos, { knock: 14 }); }
        const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0);
        if (moved < sp * dt * 0.4 || this.sx > 30) { this.atk = null; this.cd = 2; if (moved < sp * dt * 0.4) { this.vuln = 3; g.shake(0.6); g.sfx('slam', this.pos, 1); g.fx.burst(this.pos.x, this.gy + 1.5, this.pos.z, 40, 9, 0.8, 0.4, 0xb58b4f, 8, 0.7); g.bossBanner('Kargan está atordoado!'); this.play('Hit_A', false, 0.5); } else this.cd = 1.2; return; }
      }
    }
    if (a.t >= a.total) { this.atk = null; this.cd = (this.phase === 2 ? 0.9 : 1.5) + Math.random() * 0.8; this.tele?.kill(); this.tele = null; }
  }
  anim(dt: number) {
    this.hammerMesh.visible=this.g.bossR12?.hammerHeld()??true;
    this.mixer.update(dt); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    if (this.head) { this.head.getWorldPosition(this.headP); this.headP.y += 0.15; } if (this.core) this.core.getWorldPosition(this.coreP); this.core.rotation.y += dt * 2;
    const a = this.atk;
    this.core.scale.setScalar(a && a.t < a.wind ? 1 + a.t / a.wind * .45 : 1);
    const gl = statusGlow(this, this.g.time);
    for (const m of this.baseMats) { if (this.flash > 0) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.6; } else if (gl.i > 0) { m.emissive.setHex(gl.c); m.emissiveIntensity = gl.i; } else { m.emissive.setHex(0x401400); m.emissiveIntensity = this.vuln > 0 ? 1.1 : 0.5; } }
  }
  onDeathFx(dt: number) {
    if (this.deadT < dt * 1.5) { this.play('Death_A', false, 0.8); } this.mixer.update(dt);
    const c = this.center(); if (Math.random() < dt * 12) this.g.fx.burst(c.x + (Math.random() - 0.5) * 2, c.y + (Math.random() - 0.5) * 2, c.z + (Math.random() - 0.5) * 2, 8, 7, 0.7, 0.4, 0xf07837, 3, 0.5);
    this.core.scale.setScalar(1 + this.deadT * 1.5); if (this.deadT > 3.4) { this.g.fx.flash(c.x, c.y, c.z, 0xffd090, 3, 16, 0.8, 1); this.g.fx.ring(this.pos.x, this.gy + 0.1, this.pos.z, 0xf07837, 1, 18, 0.9); return true; } return false;
  }
}

// ===================== VYRA =====================
export class Vyra extends Boss {
  name = 'Vyra'; title = 'a Serpente de Jade'; segs: THREE.Group[] = []; trail: THREE.Vector3[] = []; headG = new THREE.Group(); jaw = new THREE.Group(); lift = 0; liftT = 0; jawOpen = 0; orbit = 1; target = new THREE.Vector3(); speed = 6.5; dash = new THREE.Vector3(); eyeMats: THREE.MeshToonMaterial[] = []; allMats: THREE.MeshToonMaterial[] = []; mixer: THREE.AnimationMixer | null = null; slamPos = new THREE.Vector3(); tele: ReturnType<Game['fx']['tele']> | null = null; N = 24; gap = 0.95;
  constructor(g: Game, x: number, z: number, hp: number) {
    super(g, hp); this.radius = 1.1; this.height = 2; this.pos.set(x, 0, z);
    const jade = [0x3f7a4a, 0x2f6a44], belly = 0xd6dca0;
    for (let i = 0; i < this.N; i++) {
      const k = i / this.N, r = 1.05 * (1 - k * 0.82) + 0.1; const s = new THREE.Group();
      const mat = toon(jade[i % 2]); this.allMats.push(mat); const prof=[[0.02,-0.62],[0.62,-0.5],[0.92,-0.25],[1.0,0],[0.94,0.28],[0.68,0.52],[0.05,0.66]].map(([a,z])=>new THREE.Vector2(a*r,z*this.gap));
      const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 16).rotateX(Math.PI/2), mat); body.scale.set(1, 0.88, 1); s.add(body); const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, r * 0.10, 6, 14), toon(0xe7b171)); ring.position.z = this.gap * 0.42; s.add(ring);
      const bm = toon(belly); this.allMats.push(bm); const bl = new THREE.Mesh(new THREE.SphereGeometry(r * 0.82, 12, 8), bm); bl.scale.set(0.92, 0.55, 1.15); bl.position.y = -r * 0.48; s.add(bl);
      if (i % 2 === 0 && r > 0.25) { const sp = new THREE.Mesh(new THREE.ConeGeometry(r * 0.22, r * 0.9, 4), toon(0xb58b4f)); sp.position.y = r * 0.85; s.add(sp); }
      s.userData.r = r; s.traverse(o => { (o as THREE.Mesh).castShadow = true; }); this.segs.push(s); this.root.add(s);
    }
    // cabeça: focinho torneado + crânio + mandíbula + chifres + presas + olhos
    const sk = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.5, 0.1], [0.82, 0.6], [0.7, 1.1], [0.55, 1.5], [0.3, 1.9], [0.0, 2.0]].map(([r, z]) => new THREE.Vector2(r, z)), 10).rotateX(Math.PI / 2), toon(0x3a7a4c)); sk.scale.set(1.15, 0.8, 1.1); sk.position.z = -0.2; this.headG.add(sk);
    this.jaw.position.set(0, -0.28, 0.3); const jw = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.4, 0.1], [0.55, 0.6], [0.4, 1.2], [0.2, 1.65], [0, 1.75]].map(([r, z]) => new THREE.Vector2(r, z)), 8).rotateX(Math.PI / 2), toon(0x2f6a44)); jw.scale.set(1, 0.4, 1); this.jaw.add(jw);
    for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 6), toon(0xf0ecd0)); f.position.set(sx * 0.28, 0.2, 1.65); f.rotation.x = Math.PI; this.jaw.add(f); const f2 = f.clone(); f2.position.set(sx * 0.3, -0.05, 1.7); f2.rotation.x = 0; f2.position.y = -0.1; f2.position.set(sx * 0.3, -0.35, 1.5); this.headG.add(f2); }
    this.headG.add(this.jaw);
    for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.3, 6), toon(0xb58b4f)); h.position.set(sx * 0.55, 0.6, -0.5); h.rotation.set(-1.1, 0, sx * 0.5); this.headG.add(h);
      const em = toon(0xf2e04a, 0xf2e04a, 1.6); this.eyeMats.push(em); const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), em); e.position.set(sx * 0.46, 0.28, 0.7); e.scale.set(1, 0.6, 1.8); this.headG.add(e); }
    for (let i = 0; i < 5; i++) { const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 1.1 + (i === 2 ? 0.4 : 0), 4), toon(i % 2 ? 0x87af52 : 0xb58b4f)); fin.position.set(0, 0.85 - Math.abs(i - 2) * 0.12, -0.9 - i * 0.2 + 0.4); fin.rotation.x = -0.6 - i * 0.05; fin.scale.z = 0.4; this.headG.add(fin); }
    for (const sx of [-1, 1]) { const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(sx*0.3,0.05,1.55), new THREE.Vector3(sx*0.85,0.25,1.9), new THREE.Vector3(sx*1.35,0.1,1.55), new THREE.Vector3(sx*1.6,0.45,1.1)]); const whisker = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.035, 6), toon(0xe7b171)); this.headG.add(whisker); }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), toon(0x87af52, 0x87af52, 1.5)); gem.position.set(0, 0.62, 0.2); gem.name = 'gem'; this.headG.add(gem);
    for (const [i, segment] of this.segs.entries()) {
      const radius = segment.userData.r as number;
      this.ornament(segment, 'R11VyraDorsalPlate', new THREE.BoxGeometry(radius * 1.15, .09, this.gap * .9),
        i % 2 ? 0x87af52 : 0xe7b171, 0, radius * .92, 0, -.18);
      if (i % 3 === 0 && radius > .3) for (const side of [-1, 1]) {
        this.ornament(segment, 'R11VyraFin', new THREE.ConeGeometry(radius * .34, radius * 1.1, 4),
          0x105140, side * radius * .95, radius * .25, 0, 0, 0, -side * 1.15);
      }
    }
    for (let i = -2; i <= 2; i++) {
      const fin = this.ornament(this.headG, 'R11VyraCrest', new THREE.ConeGeometry(.13, 1.25 - Math.abs(i) * .16, 4),
        i % 2 ? 0xe7b171 : 0x87af52, i * .30, 1.05, -.55, -.55, 0, -i * .34);
      fin.scale.z = .4;
    }
    this.ornament(this.headG, 'R11VyraMask', new THREE.BoxGeometry(.95, .34, .16), 0xe7b171, 0, .42, 1.05, .25);
    for (const side of [-1, 1]) {
      const talisman = this.ornament(this.headG, 'R11VyraTalisman', new THREE.BoxGeometry(.16, .62, .03),
        0xd9da24, side * .62, -.1, .55, 0, 0, side * .15);
      talisman.castShadow = false;
    }
    this.root.add(this.headG);
    // Vyra visual: dragao real (Quaternius, CC0) no lugar das primitivas.
    const dragon = models['VyraDragon'];
    if (dragon) {
      for (const s of this.segs) s.visible = false;
      this.headG.visible = false;
      const body = dragon.scene.clone(true);
      body.scale.setScalar(2.6); body.position.y = 0.4;
      body.traverse(o => { const mm = o as THREE.Mesh; if (mm.isMesh) mm.castShadow = true; });
      this.root.add(body);
      this.mixer = new THREE.AnimationMixer(body);
      const clip = dragon.animations.find(c => /fly|idle/i.test(c.name)) || dragon.animations[0];
      if (clip) this.mixer.clipAction(clip).play();
    }
    for (let i = 0; i < 240; i++) this.trail.push(new THREE.Vector3(x, 0, z + i * 0.2)); this.yaw = Math.PI; this.layout(0);
  }
  center() { return V.set(this.pos.x, this.pos.y + 1.4 + this.lift * 0.6, this.pos.z).clone(); }
  headPos() { return this.g.bossR12?.spiralPose(0,1.0+this.lift)??new THREE.Vector3(this.pos.x, this.gy + 1.0 + this.lift, this.pos.z); }
  shapes(): Shape[] {
    if (this.dead || this.invuln) return []; const hp = this.headPos(); const o: Shape[] = [{ t: 'sphere', c: hp, r: 1.05, mult: this.vuln > 0 ? 1.8 : 1, crit: true }];
    for (let i = 0; i < 12; i += 2) { const s = this.segs[i]; o.push({ t: 'sphere', c: s.position.clone().setY(s.position.y + 0.1), r: s.userData.r * 0.95, mult: 0.45, crit: false }); } return o;
  }
  enterPhase2() { this.g.sfx('roar', this.pos, 1); this.g.shake(0.5); this.speed = 8.5; this.g.bossBanner('Vyra desperta sua fúria!'); this.g.fx.ring(this.pos.x, this.gy + 0.1, this.pos.z, 0x87af52, 1, 16, 0.8); this.cd = 1.5; this.allMats.forEach(m => { m.emissive.setHex(0x1a5a20); m.emissiveIntensity = 0.5; }); this.eyeMats.forEach(m => m.emissive.setHex(0xff4a1a)); }
  think(dt: number, dist: number) {
    const g = this.g, p = g.player.pos; this.cd -= dt; this.lift += (0.4 - this.lift) * Math.min(1, dt * 3); this.jawOpen *= 0.94;
    // órbita em torno do jogador
    const ang = Math.atan2(this.pos.z - p.z, this.pos.x - p.x) + this.orbit * dt * 0.35; const R = 13;
    this.target.set(p.x + Math.cos(ang) * R, 0, p.z + Math.sin(ang) * R); const b = g.map.def.b; this.target.x = THREE.MathUtils.clamp(this.target.x, b.x0 + 4, b.x1 - 4); this.target.z = THREE.MathUtils.clamp(this.target.z, b.z0 + 4, b.z1 - 4);
    const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z, l = Math.hypot(dx, dz); if (l > 0.6) { const sp = this.speed * (1 - Math.min(0.3, this.st.poison * 0.05)); this.pos.x += dx / l * sp * dt; this.pos.z += dz / l * sp * dt; this.yaw = Math.atan2(dx / l, dz / l); }
    if (this.cd > 0) return; if(g.bossR12?.beginEggs(this)){this.begin('r12eggs',1.4,1.75);return;} if(g.bossR12?.beginSpiral(this,p)){this.begin('r12spiral',1.2,5.2);return;} const opts = dist < 10 ? ['slam', 'spit', 'lunge'] : ['spit', 'lob', 'lunge', 'lob']; let id = opts[Math.floor(Math.random() * opts.length)]; if (id === this.last) id = opts[(opts.indexOf(id) + 1) % opts.length];
    const k = this.phase === 2 ? 0.8 : 1; g.sfx('telegraph', this.pos, 0.8);
    if (id === 'spit') this.begin('spit', 1.0 * k, 2.0); else if (id === 'lob') { this.begin('lob', 1.5 * k, 2.4); this.lobPts = []; for (let i = 0; i < (this.phase === 2 ? 6 : 4); i++) { const a = Math.random() * 6.28, d = 1 + Math.random() * 6; const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; this.lobPts.push([x, z]); g.addZone({ x, z, y: g.col.groundAt(x, z, 0.3, p.y, 0.7), r: 2.6, warn: 1.5 * k, active: 6, dps: 7, el: 'poison', color: EL_COLOR.poison, kind: 'dot' }); } }
    else if (id === 'lunge') { this.begin('lunge', 1.0 * k, 3.4); this.dash.set(p.x - this.pos.x, 0, p.z - this.pos.z).normalize(); this.tele = g.fx.tele(this.pos.x, this.gy, this.pos.z, 1.4, 1.0 * k, EL_COLOR.poison, { rect: true, len: 26, yaw: Math.atan2(this.dash.x, this.dash.z) + Math.PI }); this.sx = 0; }
    else { this.begin('slam', 1.6 * k, 4.8); this.slamPos.set(p.x, 0, p.z); this.tele = g.fx.tele(p.x, g.col.groundAt(p.x, p.z, 0.3, p.y, 0.7), p.z, 5.6, 1.6 * k, 0xff5a2a); }
  }
  lobPts: Array<[number, number]> = []; sx = 0;
  runAtk(dt: number, dist: number) {
    const a = this.atk!, g = this.g, p = g.player.pos; void dist; const k = this.phase === 2 ? 0.8 : 1;
    if(a.id==='r12spiral'){this.lift+=(.3-this.lift)*Math.min(1,dt*6);this.jawOpen=.3;if(a.t>=a.total){this.atk=null;this.cd=1.1;}return;}
    if(a.id==='r12eggs'){this.lift+=(-.28-this.lift)*Math.min(1,dt*7);this.jawOpen=.22;if(a.t>=a.total){this.atk=null;this.cd=1.2;}return;}
    if (a.id === 'spit') { this.face(p.x - this.pos.x, p.z - this.pos.z, 4, dt); this.lift += (2.6 - this.lift) * Math.min(1, dt * 6); this.jawOpen = Math.min(1, a.t / a.wind);
      if (!a.fired && a.t >= a.wind) { a.fired = true; g.sfx('poison', this.pos, 1); const hp = this.headPos().add(new THREE.Vector3(Math.sin(this.yaw) * 1.8, 0, Math.cos(this.yaw) * 1.8)); const n = this.phase === 2 ? 5 : 3; const base = Math.atan2(p.x - hp.x, p.z - hp.z);
        for (let i = 0; i < n; i++) { const an = base + (i - (n - 1) / 2) * 0.2; const tgt = Math.hypot(p.x - hp.x, p.z - hp.z); g.spawnEProj({ pos: hp.clone(), vel: new THREE.Vector3(Math.sin(an) * 15, (p.y + 1 - hp.y) / (tgt / 15) + 2.5 * 0.5, Math.cos(an) * 15), r: 0.4, dmg: 12, el: 'poison', kind: 'toxic', life: 4, grav: 3, color: EL_COLOR.poison, owner: this.id }); } } }
    else if (a.id === 'lob') { this.lift += (2.2 - this.lift) * Math.min(1, dt * 5); this.jawOpen = 0.6; this.face(p.x - this.pos.x, p.z - this.pos.z, 3, dt); if (!a.fired && a.t >= 0.9 * k) { a.fired = true; g.sfx('poison', this.pos, 1); const hp = this.headPos(); for (const [x, z] of this.lobPts) g.fx.bolt(hp, new THREE.Vector3(x, g.col.groundAt(x, z, 0.3, p.y, 0.7) + 0.2, z), EL_COLOR.poison, 0.5, 1.2); } }
    else if (a.id === 'lunge') {
      if (a.t < a.wind) { this.face(p.x - this.pos.x, p.z - this.pos.z, 0.5, dt); this.lift += (1.4 - this.lift) * Math.min(1, dt * 6); this.jawOpen = a.t / a.wind; this.dash.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); if (this.tele) { this.tele.group.rotation.y = this.yaw + Math.PI; this.tele.group.position.set(this.pos.x, this.gy + 0.06, this.pos.z); } }
      else { if (!a.fired) { a.fired = true; g.sfx('roar', this.pos, 0.8); this.tele?.kill(); this.tele = null; } const sp = 24; const x0 = this.pos.x, z0 = this.pos.z; g.col.move(this.pos, this.dash.x * sp * dt, this.dash.z * sp * dt, 1.1, 2, 0.5); this.sx += sp * dt; this.lift += (0.2 - this.lift) * Math.min(1, dt * 8);
        if (!a.t0hit && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2.3 && Math.abs(p.y - this.gy) < 2.4) { a.t0hit = 1; g.hitPlayer(30, this.pos, { el: 'poison', knock: 12 }); }
        if (Math.hypot(this.pos.x - x0, this.pos.z - z0) < sp * dt * 0.4 || this.sx > 28) { this.atk = null; this.vuln = 3.2; this.cd = 1.6; g.bossBanner('Vyra está exposta!'); g.shake(0.4); this.jawOpen = 0.5; return; } }
    }
    else if (a.id === 'slam') {
      if (a.t < a.wind) { this.lift += (4.2 - this.lift) * Math.min(1, dt * 4); this.jawOpen = 1; if (a.t < a.wind * 0.55) { this.slamPos.set(p.x, 0, p.z); this.tele?.group.position.set(p.x, g.col.groundAt(p.x, p.z, 0.3, p.y, 0.7) + 0.06, p.z); } const hp = this.headPos(); const dd = new THREE.Vector3(this.slamPos.x - hp.x, 0, this.slamPos.z - hp.z); this.face(dd.x, dd.z, 5, dt); }
      else if (!a.fired) { a.fired = true; this.pos.x += (this.slamPos.x - this.pos.x) * 0.55; this.pos.z += (this.slamPos.z - this.pos.z) * 0.55; this.lift = 0.1; this.jawOpen = 0.8; g.sfx('slam', this.pos, 1); g.shake(0.55); const sy = g.col.groundAt(this.slamPos.x, this.slamPos.z, 0.3, 30, 0.7);
        g.fx.ring(this.slamPos.x, sy + 0.1, this.slamPos.z, EL_COLOR.poison, 0.5, 6, 0.5); g.fx.burst(this.slamPos.x, sy + 0.3, this.slamPos.z, 40, 9, 0.8, 0.4, EL_COLOR.poison, 6, 0.9); g.fx.puff(this.slamPos.x, sy + 0.3, this.slamPos.z, 10, 2, 0x4a6a3a, 3);
        if (Math.hypot(p.x - this.slamPos.x, p.z - this.slamPos.z) < 5.6 && p.y - sy < 1.4) g.hitPlayer(34, this.slamPos, { el: 'poison' }); g.addZone({ x: this.slamPos.x, z: this.slamPos.z, y: sy, r: 3.6, warn: 0.01, active: 7, dps: 7, el: 'poison', color: EL_COLOR.poison, kind: 'dot' }); this.vuln = 3.6; g.bossBanner('Vyra está exposta!'); }
      else { this.lift += (0.1 - this.lift) * Math.min(1, dt * 8); }
    }
    if (a.t >= a.total * k) { this.atk = null; this.cd = (this.phase === 2 ? 0.8 : 1.4) + Math.random() * 0.8; this.tele?.kill(); this.tele = null; }
  }
  layout(dt: number) {
    const hp = new THREE.Vector3(this.pos.x, 0, this.pos.z); const last = this.trail[0]; if (last.distanceTo(hp) > 0.2) { this.trail.unshift(hp.clone()); if (this.trail.length > 400) this.trail.pop(); }
    this.pos.y = this.gy; const pt = (d: number) => { let acc = 0; for (let i = 0; i < this.trail.length - 1; i++) { const l = this.trail[i].distanceTo(this.trail[i + 1]); if (acc + l >= d) return this.trail[i].clone().lerp(this.trail[i + 1], (d - acc) / (l || 1)); acc += l; } return this.trail[this.trail.length - 1].clone(); };
    const hy = this.gy + 1.0 + this.lift; this.headG.position.set(this.pos.x, hy, this.pos.z); this.headG.rotation.set(0, this.yaw, 0);
    this.jaw.rotation.x = this.jawOpen * 0.7;
    const spiral=this.g.bossR12?.spiralPose(0,1.0+this.lift);
    if(spiral){
      this.headG.position.copy(spiral);
      const next=this.g.bossR12!.spiralPose(.045,1.0+this.lift);
      if(next)this.headG.lookAt(next);
      for(let i=0;i<this.N;i++){
        const part=this.segs[i],h=Math.max(.24,part.userData.r*.87),f=(i+1)/(this.N+1);
        const p=this.g.bossR12!.spiralPose(f,h),q=this.g.bossR12!.spiralPose(Math.min(1,f+.025),h);
        if(p){part.position.copy(p);if(q)part.lookAt(q);}
      }
      return;
    }
    for (let i = 0; i < this.N; i++) {
      const d = 1.9 + i * this.gap, c = pt(d), c2 = pt(d - this.gap * 0.6); const s = this.segs[i]; const lf = Math.max(0, this.lift - 0.4) * Math.max(0, 1 - d / 9); const r = s.userData.r;
      const sy = this.gy + Math.max(r * 0.85, 0.2) + lf * 1.0 + (this.lift > 1 ? 0 : 0) + Math.sin(this.t * 3 + i * 0.6) * 0.04; s.position.set(c.x, sy, c.z); s.lookAt(c2.x, sy + (lf > 0 ? lf * 0.2 : 0), c2.z);
    }
    void dt;
  }
  anim(dt: number) {
    this.layout(dt); const gl = statusGlow(this, this.g.time); const gem = this.headG.getObjectByName('gem'); if (gem) gem.rotation.y += dt * 3;
    for (const m of this.allMats) { if (this.flash > 0) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.6; } else if (gl.i > 0) { m.emissive.setHex(gl.c); m.emissiveIntensity = gl.i; } else if (this.vuln > 0) { m.emissive.setHex(0xf2e04a); m.emissiveIntensity = 0.35; } else if (this.phase === 2) { m.emissive.setHex(0x1a5a20); m.emissiveIntensity = 0.5; } else m.emissiveIntensity = 0; }
    if (this.transT > 0 && Math.random() < 0.5) { const h = this.headPos(); this.g.fx.burst(h.x, h.y, h.z, 3, 6, 0.6, 0.3, EL_COLOR.poison, 2, 0.6); }
  }
  onDeathFx(dt: number) { this.lift += (0.3 - this.lift) * dt * 2; this.jawOpen = 1; this.layout(dt); const c = this.headPos(); if (Math.random() < dt * 14) this.g.fx.burst(c.x + (Math.random() - 0.5) * 3, c.y, c.z + (Math.random() - 0.5) * 3, 8, 6, 0.8, 0.4, EL_COLOR.poison, 2, 0.6); this.root.position.y = -this.deadT * 0.25; if (this.deadT > 3.4) { this.g.fx.flash(c.x, c.y, c.z, 0xc0ffa0, 3, 14, 0.8, 1); return true; } return false; }
}

// ===================== AETHERION =====================
export class Aetherion extends Boss {
  private readonly crown = new THREE.Group();
  name = 'Aetherion'; title = 'o Núcleo Partido'; core: THREE.Mesh; shards: THREE.Mesh[] = []; rings: THREE.Mesh[] = []; halo: THREE.Sprite; light: THREE.PointLight; hover = 5.2; hoverT = 5.2; spread = 2.6; spreadT = 2.6; orbitA = 0; home = new THREE.Vector3(); beamA = 0; beamOn = false; beamTele: ReturnType<Game['fx']['tele']> | null = null; summonCd = 14; elIdx = 0; fallen = 0;
  constructor(g: Game, x: number, z: number, hp: number) {
    super(g, hp); this.radius = 1.8; this.height = 3.4; this.pos.set(x, 0, z); this.home.set(x, 0, z);
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 1), toon(0x68c6db, 0x68c6db, 1.4)); this.root.add(this.core);
    const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })); this.core.add(inner);
    for (let i = 0; i < 7; i++) { const sh = new THREE.Mesh(new THREE.ConeGeometry(0.42 + (i % 3) * 0.08, 1.9 + (i % 2) * 0.5, 4), toon(i % 2 ? 0x8fdcef : 0x68c6db, 0x68c6db, 0.8)); sh.userData.i = i; this.shards.push(sh); this.root.add(sh); }
    const rc = [3.4, 4.3, 5.2]; rc.forEach((r, i) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 6, 64), toon(BRONZE, 0x4a3010, 0.4)); for (let k = 0; k < 16; k++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), toon(BRONZE)); const a = k / 16 * 6.283; tk.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); tk.rotation.z = a; ring.add(tk); } ring.userData.i = i; this.rings.push(ring); this.root.add(ring); });
    this.halo = glowSprite(0x68c6db, 14, 0.5); this.root.add(this.halo); this.light = new THREE.PointLight(0x68c6db, 90, 40, 1.6); this.root.add(this.light);
    this.crown.name = 'R11AetherionCrown';
    for (const [width, height, color, y] of [[2.3, .34, 0x105140, 1.95], [1.75, .30, 0x8e4426, 2.28], [1.2, .26, 0xe7b171, 2.56]]) {
      this.ornament(this.crown, 'R11AetherionRoof', new THREE.BoxGeometry(width, height, width), color, 0, y, 0, 0, Math.PI / 4);
    }
    this.ornament(this.crown, 'R11AetherionSpire', new THREE.ConeGeometry(.16, .85, 6), 0xe7b171, 0, 3.1, 0).castShadow = false;
    this.ornament(this.crown, 'R11AetherionGem', new THREE.IcosahedronGeometry(.22, 0), 0x68c6db, 0, 2.56, 0, 0, 0, 0, 0x68c6db, 1.6).castShadow = false;
    this.root.add(this.crown);
    this.rings.forEach((ring, i) => {
      const radius = rc[i];
      for (let k = 0; k < 4; k++) {
        const angle = k / 4 * 6.283 + i;
        this.ornament(ring, 'R11AetherionTalisman', new THREE.BoxGeometry(.22, .85, .03), k % 2 ? 0x8e4426 : 0xd9da24,
          Math.cos(angle) * radius, Math.sin(angle) * radius - .45, 0, 0, 0, angle + Math.PI / 2).castShadow = false;
      }
    });
    this.invuln = true;
  }
  center() { return V.set(this.pos.x, this.pos.y + this.hover, this.pos.z).clone(); }
  shapes(): Shape[] { if (this.dead || this.invuln) return []; return [{ t: 'sphere', c: this.center(), r: 1.75, mult: this.vuln > 0 ? 1.7 : 1, crit: false }, { t: 'sphere', c: this.center(), r: 0.8, mult: 1.4, crit: true }]; }
  enterPhase2() { const g = this.g; g.sfx('roar', this.pos, 1); g.shake(0.7); g.bossBanner('O núcleo se parte — Fase II'); this.spreadT = 6; this.clearWaves(); this.beamTele?.kill(); this.cd = 2; g.fx.ring(this.pos.x, this.gy + 0.1, this.pos.z, 0xffffff, 1, 22, 0.9); g.fx.flash(this.pos.x, this.hover, this.pos.z, 0xffffff, 3, 20, 0.6, 1); (this.core.material as THREE.MeshToonMaterial).color.setHex(0xfff2c0); (this.core.material as THREE.MeshToonMaterial).emissive.setHex(0xffb040); this.light.color.setHex(0xffd080); this.halo.material.color.setHex(0xffc060); this.shards.forEach(s => { (s.material as THREE.MeshToonMaterial).color.setHex([0xf07837, 0x87af52, 0x68c6db][s.userData.i % 3]); (s.material as THREE.MeshToonMaterial).emissive.setHex([0xf07837, 0x87af52, 0x68c6db][s.userData.i % 3]); }); }
  think(dt: number, dist: number) {
    const g = this.g, p = g.player.pos; this.cd -= dt; this.summonCd -= dt; this.hoverT += (5.2 - this.hoverT) * Math.min(1, dt); this.spreadT += (this.phase === 2 ? 6 : 2.6 - this.spreadT) * 0; this.orbitA += dt * 0.25;
    if(!g.bossR12?.mirrorActive()){
      this.pos.x += (this.home.x + Math.cos(this.orbitA) * 6 - this.pos.x) * dt * 0.8; this.pos.z += (this.home.z + Math.sin(this.orbitA * 1.3) * 6 - this.pos.z) * dt * 0.8;
    } void dist;
    if (this.cd > 0) return; if(g.bossR12?.beginEclipse(this,p)){this.begin('r12eclipse',1.3,1.65);return;} if(g.bossR12?.beginMirror(this,p)){this.begin('r12mirror',1.15,1.47);return;} const opts = this.phase === 1 ? ['discharge', 'volley', 'wave', 'discharge'] : ['discharge', 'volley', 'wave', 'beam', 'combo']; let id = opts[Math.floor(Math.random() * opts.length)]; if (id === this.last) id = opts[(opts.indexOf(id) + 1) % opts.length];
    if (this.summonCd <= 0 && g.enemies.filter(e => !e.dead).length < 2) { id = 'summon'; this.summonCd = 26; }
    const k = this.phase === 2 ? 0.8 : 1; g.sfx('telegraph', this.pos, 0.9);
    if (id === 'discharge') { this.begin('discharge', 1.5 * k, 2.6); const n = this.phase === 2 ? 7 : 5; this.pts = []; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = i === 0 ? 0 : 2 + Math.random() * 8; const x = p.x + Math.cos(a) * d + (i === 0 ? g.playerVel.x * 0.8 : 0), z = p.z + Math.sin(a) * d + (i === 0 ? g.playerVel.z * 0.8 : 0); const bd = g.map.def.b; const cx = THREE.MathUtils.clamp(x, bd.x0 + 5, bd.x1 - 5), cz = THREE.MathUtils.clamp(z, bd.z0 + 5, bd.z1 - 5); this.pts.push([cx, cz]); g.addZone({ x: cx, z: cz, y: g.col.groundAt(cx, cz, 0.3, p.y, 0.7), r: 2.6, warn: 1.5 * k, active: 0.2, burst: 22, el: 'elec', color: EL_COLOR.elec, kind: 'burst', bolt: true }); } }
    else if (id === 'volley') this.begin('volley', 1.1 * k, 2.2); else if (id === 'wave') { this.begin('wave', 1.2 * k, 2.6); this.tele0 = g.fx.tele(this.pos.x, this.gy, this.pos.z, 8, 1.2 * k, EL_COLOR.elec); }
    else if (id === 'beam') { this.begin('beam', 1.6 * k, 5.2); this.beamA = Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - 1.0; this.beamOn = false; this.beamTele = g.fx.tele(this.pos.x, this.gy, this.pos.z, 0.9, 1.6 * k, 0xfff0a0, { rect: true, len: 34, yaw: this.beamA + Math.PI, fixed: true }); }
    else if (id === 'combo') this.begin('combo', 1.2 * k, 3.4); else this.begin('summon', 1.8, 2.6);
  }
  pts: Array<[number, number]> = []; tele0: ReturnType<Game['fx']['tele']> | null = null;
  runAtk(dt: number, dist: number) {
    const a = this.atk!, g = this.g, p = g.player.pos; void dist; const k = this.phase === 2 ? 0.8 : 1; const c = this.center();
    if(a.id==='r12mirror'){this.pulse=.72+Math.sin(a.t*7)*.18;if(a.t>=a.total){this.atk=null;this.cd=1.15;}return;}
    if(a.id==='r12eclipse'){this.pulse=Math.min(1,a.t/a.wind)*.85;if(a.t>=a.total){this.atk=null;this.cd=1.16;}return;}
    this.spreadT += ((a.t < a.wind ? 1.6 : 3) - this.spreadT) * 0; this.pulse = a.t < a.wind ? a.t / a.wind : 0;
    if (a.id === 'discharge' && !a.fired && a.t >= a.wind) { a.fired = true; g.sfx('thunder', this.pos, 1); g.shake(0.35); }
    if (a.id === 'volley' && !a.fired && a.t >= a.wind) { a.fired = true; g.sfx('eshoot', this.pos, 1); const els: El[] = ['fire', 'elec', 'poison']; const n = this.phase === 2 ? 6 : 3; const base = Math.atan2(p.x - c.x, p.z - c.z);
      for (let i = 0; i < n; i++) { const el = els[(this.elIdx++) % 3]; const an = base + (i - (n - 1) / 2) * 0.22; const dy = (p.y + 1.1 - c.y) / 17; g.spawnEProj({ pos: c.clone(), vel: new THREE.Vector3(Math.sin(an) * 17, dy * 3, Math.cos(an) * 17), r: 0.4, dmg: 14, el, kind: 'orb', life: 5, grav: 0, color: EL_COLOR[el], owner: this.id }); } }
    if (a.id === 'combo' && a.t >= a.wind) { const n = Math.floor((a.t - a.wind) / 0.35); if ((a.fired as unknown as number) !== n && n < 6) { (a as unknown as { fired: number }).fired = n; const el: El = (['fire', 'poison', 'elec'] as El[])[n % 3]; const base = Math.atan2(p.x - c.x, p.z - c.z); for (let i = -1; i <= 1; i++) { const an = base + i * 0.35 + n * 0.1; g.spawnEProj({ pos: c.clone(), vel: new THREE.Vector3(Math.sin(an) * 15, -1.5, Math.cos(an) * 15), r: 0.4, dmg: 12, el, kind: 'orb', life: 5, grav: 0, color: EL_COLOR[el], owner: this.id }); } g.sfx('eshoot', this.pos, 0.8); if (n === 2) { g.addZone({ x: p.x, z: p.z, y: g.col.groundAt(p.x, p.z, 0.3, p.y, 0.7), r: 3, warn: 1.2, active: 5, dps: 7, el: 'fire', color: 0xf0b030, kind: 'dot' }); } } }
    if (a.id === 'wave' && !a.fired && a.t >= a.wind) { a.fired = true; this.tele0?.kill(); this.mkWave(this.pos.x, this.pos.z, 12, 34, 20, EL_COLOR.elec, 'elec'); if (this.phase === 2) setTimeout(() => { if (!this.dead) this.mkWave(this.pos.x, this.pos.z, 12, 34, 20, 0xf07837, 'fire'); }, 450); g.shake(0.45); this.vuln = 4; this.fallen = 4; g.bossBanner('Aetherion sobrecarrega — ataque agora!'); }
    if (a.id === 'beam') {
      if (a.t >= a.wind) {
        if (!a.fired) { a.fired = true; this.beamOn = true; g.sfx('pulse', this.pos, 1); }
        const dur = 2.8 * k, pr = Math.min(1, (a.t - a.wind) / dur); this.beamA += dt * (2.0 / dur) * 1.0; const ang = this.beamA;
        if (this.beamTele) { this.beamTele.group.rotation.y = ang + Math.PI; this.beamTele.group.position.set(this.pos.x, this.gy + 0.06, this.pos.z); this.beamTele.set(0.999); }
        const dx = Math.sin(ang), dz = Math.cos(ang), px = p.x - this.pos.x, pz = p.z - this.pos.z, along = px * dx + pz * dz, perp = Math.abs(px * dz - pz * dx);
        const e = new THREE.Vector3(this.pos.x + dx * 34, this.gy + 0.4, this.pos.z + dz * 34); if (Math.random() < 0.9) g.fx.bolt(new THREE.Vector3(c.x, c.y - 0.5, c.z), e, 0xfff0a0, 0.06, 0.3);
        for (let i = 3; i < 34; i += 3) g.fx.burst(this.pos.x + dx * i, this.gy + 0.3, this.pos.z + dz * i, 1, 3, 0.3, 0.3, 0xfff0a0, 2, 0.3);
        if (along > 0 && along < 34 && perp < 1.0 && p.y - this.gy < 2.0 && a.t - (a as unknown as { lt: number }).lt > 0.4 || (along > 0 && along < 34 && perp < 1.0 && p.y - this.gy < 2.0 && !(a as unknown as { lt?: number }).lt)) { (a as unknown as { lt: number }).lt = a.t; g.hitPlayer(26, this.pos, { el: 'elec' }); }
        if (pr >= 1) { this.beamTele?.kill(); this.beamTele = null; this.beamOn = false; a.total = a.t + 0.1; this.vuln = 4; this.fallen = 4; g.bossBanner('Aetherion sobrecarrega — ataque agora!'); }
      } else if (this.beamTele) { this.beamTele.group.position.set(this.pos.x, this.gy + 0.06, this.pos.z); this.beamTele.set(a.t / a.wind * 0.9); }
    }
    if (a.id === 'summon' && !a.fired && a.t >= a.wind) { a.fired = true; g.sfx('spawn', this.pos, 1); const bd = g.map.def.b; for (let i = 0; i < 2; i++) { const ang = Math.random() * 6.28, d = 8 + Math.random() * 3; const x = THREE.MathUtils.clamp(this.pos.x + Math.cos(ang) * d, bd.x0 + 5, bd.x1 - 5), z = THREE.MathUtils.clamp(this.pos.z + Math.sin(ang) * d, bd.z0 + 5, bd.z1 - 5); g.spawnEnemy('guardiao', x, z); g.fx.bolt(c, new THREE.Vector3(x, this.gy + 1, z), EL_COLOR.elec, 0.4, 1); } }
    if (a.t >= a.total * (a.id === 'beam' ? 1 : k)) { this.atk = null; this.cd = (this.phase === 2 ? 1.0 : 1.6) + Math.random() * 0.8; this.beamTele?.kill(); this.beamTele = null; }
  }
  pulse = 0;
  anim(dt: number) {
    const g = this.g; this.fallen = Math.max(0, this.fallen - dt); const tgtH = this.fallen > 0 ? 2.6 : this.hoverT; this.hover += (tgtH - this.hover) * Math.min(1, dt * 2); this.spread = this.fallen > 0 ? 1.2 : this.spreadT; if (this.fallen <= 0) { this.spreadT = this.phase === 2 ? 6 : 2.6; }
    this.pos.y = this.gy; this.root.position.set(this.pos.x, this.gy + this.hover + Math.sin(this.t * 1.4) * 0.25, this.pos.z);
    const ph = this.phase === 2;
    this.core.rotation.y += dt * (ph ? 2 : 1); this.core.rotation.x += dt * 0.6; this.crown.rotation.y += dt * .5; this.core.scale.setScalar(1 + this.pulse * 0.2 + Math.sin(this.t * (ph ? 9 : 5)) * 0.05 + (this.vuln > 0 ? 0.1 : 0));
    const cm = this.core.material as THREE.MeshToonMaterial; cm.emissiveIntensity = (this.flash > 0 ? 3 : 1.2) + (this.vuln > 0 ? 0.8 + Math.sin(this.t * 14) * 0.5 : 0) + this.pulse; this.halo.scale.setScalar(12 + Math.sin(this.t * 3) * 1.5); this.light.intensity = 70 + Math.sin(this.t * 7) * 20 + this.pulse * 60;
    this.shards.forEach((s, i) => { const a = this.t * (ph ? 0.9 : 0.6) + i / this.shards.length * 6.283; const r = this.spread + (ph ? Math.sin(this.t * 2 + i) * 0.8 : 0.2 * Math.sin(this.t + i)); s.position.set(Math.cos(a) * r, Math.sin(this.t * 1.1 + i * 1.3) * (ph ? 1.8 : 0.7), Math.sin(a) * r); s.rotation.set(this.t * 0.8 + i, this.t * 0.5, a); });
    this.rings.forEach((r, i) => { r.rotation.x = this.t * (0.4 + i * 0.25) * (i % 2 ? -1 : 1) + i; r.rotation.y = this.t * (0.3 + i * 0.2) + i * 1.3; r.scale.setScalar(ph ? 1.5 + i * 0.1 : 1); });
    void g;
  }
  onDeathFx(dt: number) {
    const c = this.center(); this.root.position.y += dt * 0.4; this.core.scale.setScalar(1 + this.deadT * 0.5); this.spreadT += dt * 8; this.spread = this.spreadT; this.anim(dt); this.light.intensity = 120 + this.deadT * 80;
    if (Math.random() < dt * 14) this.g.fx.bolt(c, c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 16)), 0xffffff, 0.2, 0.8);
    if (Math.random() < dt * 10) this.g.fx.burst(c.x, c.y, c.z, 10, 10, 0.8, 0.5, [0xf07837, 0x68c6db, 0x87af52][Math.floor(Math.random() * 3)], 0, 0.5);
    if (this.deadT > 4) { this.g.fx.flash(c.x, c.y, c.z, 0xffffff, 4, 30, 1.2, 1); this.g.fx.ring(this.pos.x, this.gy + 0.2, this.pos.z, 0xffffff, 1, 30, 1.2); return true; } return false;
  }
}
void EL_COLOR;
