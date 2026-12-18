import {samples} from './soundBank';
// Áudio 100% sintetizado (WebAudio): efeitos, ambiência por região e música gerativa.
type Opts = { vol?: number; rate?: number; pan?: number };
class AudioSys {
  ctx: AudioContext | null = null; master!: GainNode; sfx!: GainNode; music!: GainNode; amb!: GainNode; noiseBuf!: AudioBuffer;
  vol = { master: 0.7, music: 0.5, sfx: 0.8 }; theme = ''; intensity = 0; private step = 0; private nextT = 0; private ambNodes: AudioNode[] = []; private lastPlay: Record<string, number> = {};
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!C) return;
    this.ctx = new C(); const c = this.ctx;
    this.master = c.createGain(); this.sfx = c.createGain(); this.music = c.createGain(); this.amb = c.createGain();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
    this.sfx.connect(this.master); this.music.connect(this.master); this.amb.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2; this.noiseBuf = c.createBuffer(1, len, c.sampleRate); const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.setVolumes(this.vol.master, this.vol.music, this.vol.sfx);
    window.setInterval(() => this.tick(), 90);
  }
  setVolumes(m: number, mu: number, s: number) { this.vol = { master: m, music: mu, sfx: s }; if (!this.ctx) return; this.master.gain.value = m; this.music.gain.value = mu * 0.5; this.sfx.gain.value = s; this.amb.gain.value = 0.5 * s; }
  suspend(v: boolean) { if (!this.ctx) return; if (v) void this.ctx.suspend(); else void this.ctx.resume(); }
  private out(pan: number): AudioNode { const c = this.ctx!; if (!pan) return this.sfx; const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(this.sfx); return p; }
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, o: Opts = {}, delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay, os = c.createOscillator(), g = c.createGain(); const r = o.rate || 1;
    os.type = type; os.frequency.setValueAtTime(f0 * r, t); os.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * r), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (o.vol ?? 1), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    os.connect(g); g.connect(this.out(o.pan || 0)); os.start(t); os.stop(t + dur + 0.02);
  }
  private noise(dur: number, ft: BiquadFilterType, f0: number, f1: number, vol: number, o: Opts = {}, delay = 0, q = 1) {
    const c = this.ctx!, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); const r = o.rate || 1;
    s.buffer = this.noiseBuf; s.loop = true; f.type = ft; f.Q.value = q; f.frequency.setValueAtTime(f0 * r, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * r), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (o.vol ?? 1), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out(o.pan || 0)); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  private buffers=new Map<string,AudioBuffer>();
  private voices=new Map<string,Set<AudioBufferSourceNode>>();
  private sample(n:string,o:Opts){
    const c=this.ctx!;
    if(!Object.hasOwnProperty.call(samples,n))return false;
    let b=this.buffers.get(n);
    if(!b){
      const raw=atob(samples[n]);
      b=c.createBuffer(1,raw.length/2,24000);
      const channel=b.getChannelData(0);
      for(let i=0;i<channel.length;i++){
        const bits=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);
        channel[i]=((bits<<16)>>16)/32768;
      }
      this.buffers.set(n,b);
    }
    const active=this.voices.get(n)??new Set<AudioBufferSourceNode>();
    this.voices.set(n,active);
    const cap=n.startsWith('warn_')?4:8;
    if(active.size>=cap)return true;
    const voice=c.createBufferSource(), gain=c.createGain();
    voice.buffer=b;voice.playbackRate.value=o.rate??1;
    gain.gain.value=(o.vol??1)/Math.sqrt(1+active.size*.36);
    voice.connect(gain);gain.connect(this.out(o.pan??0));
    active.add(voice);voice.onended=()=>{active.delete(voice);voice.disconnect();gain.disconnect()};
    voice.start();return true;
  }
  play(n: string, o: Opts = {}) {
    if (!this.ctx || this.ctx.state === "closed") return;
    const now = this.ctx.currentTime; if (now - (this.lastPlay[n] ?? -1) < 0.025) return; this.lastPlay[n] = now;
    const v = (o.vol ?? 1), rr = 1 + (Math.random() - 0.5) * 0.08; o = { ...o, rate: (o.rate || 1) * rr };
    if(this.sample(n,o))return;
    switch (n) {
      case 'brasa': this.noise(0.12, 'bandpass', 3200, 600, 0.5, o, 0, 0.8); this.tone('triangle', 420, 90, 0.14, 0.45, o); this.tone('sawtooth', 900, 300, 0.05, 0.12, o); break;
      case 'estilhaco': this.noise(0.32, 'lowpass', 4200, 200, 0.95, o); this.tone('square', 160, 40, 0.25, 0.5, o); this.tone('triangle', 2400, 700, 0.2, 0.15, o); break;
      case 'lira': this.tone('sine',1180,660,.24,.22,o);this.tone('triangle',880,440,.16,.16,o);break;
      case 'dalia': this.noise(.21,'bandpass',3100,540,.45,o);this.tone('sine',420,105,.2,.32,o);break;
      case 'vespa': this.noise(0.06, 'highpass', 5000, 1800, 0.4, o); this.tone('sawtooth', 620, 340, 0.06, 0.18, o); break;
      case 'condutor': this.tone('sawtooth', 2600, 180, 0.3, 0.3, o); this.noise(0.22, 'bandpass', 6000, 800, 0.5, o, 0, 3); this.tone('square', 90, 40, 0.3, 0.4, o); break;
      case 'solpartido': this.tone('sine', 140, 50, 0.45, 0.8, o); this.noise(0.4, 'lowpass', 1500, 200, 0.6, o); this.tone('triangle', 500, 1500, 0.3, 0.2, o); break;
      case 'presa': this.tone('sine', 700, 300, 0.12, 0.35, o); this.noise(0.12, 'bandpass', 2000, 4200, 0.28, o, 0, 4); this.tone('triangle', 200, 90, 0.1, 0.3, o); break;
      case 'reload1': this.noise(0.05, 'highpass', 2000, 2000, 0.4, o); this.tone('square', 220, 160, 0.06, 0.15, o); break;
      case 'reload2': this.noise(0.08, 'bandpass', 1200, 1200, 0.5, o); this.tone('square', 150, 100, 0.1, 0.25, o); this.tone('triangle', 900, 700, 0.07, 0.1, o, 0.05); break;
      case 'empty': this.tone('square', 300, 280, 0.04, 0.2, o); break;
      case 'equip': this.noise(0.1, 'bandpass', 900, 1800, 0.3, o); this.tone('triangle', 300, 500, 0.12, 0.15, o); break;
      case 'hit': this.tone('triangle', 900, 500, 0.05, 0.35 * v, { rate: o.rate }); this.noise(0.04, 'highpass', 3000, 3000, 0.25, { rate: o.rate }); break;
      case 'crit': this.tone('sine', 1600, 2400, 0.12, 0.5, o); this.tone('triangle', 1000, 600, 0.1, 0.3, o); this.noise(0.08, 'highpass', 5000, 5000, 0.3, o); break;
      case 'kill': this.tone('sine', 520, 780, 0.1, 0.3, o); this.tone('sine', 780, 1170, 0.14, 0.3, o, 0.07); break;
      case 'enemyhit': this.noise(0.1, 'lowpass', 900, 200, 0.5, o); this.tone('sawtooth', 200, 80, 0.1, 0.2, o); break;
      case 'hurt': this.tone('sawtooth', 160, 50, 0.3, 0.6, o); this.noise(0.2, 'lowpass', 600, 150, 0.6, o); break;
      case 'step': this.noise(0.07, 'lowpass', 500, 160, 0.22, o); break;
      case 'jump': this.noise(0.12, 'bandpass', 400, 900, 0.2, o); break;
      case 'land': this.noise(0.14, 'lowpass', 400, 90, 0.45, o); this.tone('sine', 90, 45, 0.12, 0.3, o); break;
      case 'slide': this.noise(.45,'bandpass',1850,320,.38,o); this.tone('triangle',118,48,.26,.16,o); break;
      case 'shatter': this.tone('sine',990,1320,.12,.26,o); this.tone('sine',1485,1980,.19,.21,o,.045); this.noise(.15,'highpass',3600,7200,.19,o); break;
      case 'warn_storm_jump': this.noise(.31,'bandpass',3400,1700,.24,o); this.tone('triangle',755,1240,.39,.24,o); break;
      case 'warn_storm_prison': this.tone('sine',310,390,.72,.36,o); this.tone('triangle',523,585,.62,.17,o,.19); break;
      case 'storm_snap': this.noise(.23,'highpass',4700,3200,.55,o); this.tone('triangle',1400,220,.24,.28,o); break;
      case 'warn_fan': this.tone('triangle',390,790,.30,.34,o); this.tone('triangle',510,950,.38,.23,o,.06); this.noise(.22,'highpass',3200,1800,.20,o); break;
      case 'warn_bell': this.tone('sine',784,740,.35,.30,o); this.tone('sine',1175,1100,.29,.2,o,.07); break;
      case 'bell_trigger': this.tone('triangle',523,440,.32,.32,o); this.tone('sine',1046,880,.54,.24,o); this.tone('sine',1468,1312,.28,.14,o,.09); break;
      case 'warn_quake': this.tone('sine',83,61,.66,.48,o); this.tone('triangle',122,80,.54,.2,o,.26); break;
      case 'warn_comporta': this.noise(.5,'bandpass',900,2400,.4,o); this.tone('triangle',196,392,.55,.42,o); this.tone('sine',98,196,.6,.4,o); this.noise(.3,'bandpass',2600,1400,.25,o,.18); break;
      case 'warn_lock': this.tone('square',1244,1244,.07,.3,o); this.tone('square',1244,1244,.07,.3,o,.11); this.noise(.12,'highpass',4200,4200,.25,o); break;
      case 'core_open': this.noise(.35,'bandpass',700,2600,.35,o); this.tone('sine',392,784,.4,.35,o); this.tone('triangle',1175,1568,.3,.2,o,.08); break;
      case 'hit_armor': this.noise(.08,'bandpass',3200,1400,.3,o); this.tone('triangle',880,520,.09,.22,o); break;
      case 'warn_plate': this.tone('triangle',222,112,.45,.48,o); this.tone('sine',579,260,.48,.27,o,.13); break;
      case 'warn_ricochet': this.tone('triangle',780,244,.23,.46,o); this.tone('sine',429,282,.21,.36,o,.045); break;
      case 'warn_shield': this.tone('sine',122,80,.47,.52,o); this.tone('triangle',187,121,.31,.27,o); this.tone('sine',369,318,.34,.15,o,.025); break;
      case 'warn_oath': this.tone('sine',295,242,.66,.38,o); this.tone('triangle',438,368,.56,.16,o,.09); break;
      case 'stone': this.noise(.095,'bandpass',2400,600,.23,o); break;
      case 'dash': this.noise(0.28, 'bandpass', 500, 3000, 0.6, o, 0, 0.7); this.tone('sine', 200, 600, 0.2, 0.15, o); break;
      case 'gold': this.tone('triangle', 1400, 1800, 0.07, 0.25, o); this.tone('triangle', 1900, 2300, 0.09, 0.25, o, 0.05); break;
      case 'pickup': this.tone('sine', 500, 900, 0.18, 0.35, o); this.tone('sine', 750, 1350, 0.2, 0.3, o, 0.08); break;
      case 'explosion': this.noise(0.7, 'lowpass', 1800, 60, 1.2, o); this.tone('sine', 110, 30, 0.6, 0.9, o); break;
      case 'smallboom': this.noise(0.35, 'lowpass', 1400, 100, 0.8, o); this.tone('sine', 120, 40, 0.3, 0.6, o); break;
      case 'elec': this.noise(0.18, 'bandpass', 3000, 7000, 0.45, o, 0, 6); this.tone('sawtooth', 1800, 400, 0.15, 0.2, o); break;
      case 'burn': this.noise(0.25, 'bandpass', 800, 2500, 0.3, o, 0, 1.5); break;
      case 'poison': this.tone('sine', 300, 120, 0.25, 0.3, o); this.noise(0.15, 'bandpass', 1200, 600, 0.3, o, 0, 3); break;
      case 'reaction': this.tone('sawtooth', 220, 880, 0.3, 0.35, o); this.noise(0.4, 'bandpass', 600, 4000, 0.6, o, 0, 1); this.tone('sine', 880, 1320, 0.3, 0.3, o, 0.1); break;
      case 'pulse': this.tone('sine', 300, 40, 0.6, 0.9, o); this.noise(0.5, 'lowpass', 3000, 100, 0.8, o); this.tone('triangle', 90, 400, 0.25, 0.3, o); break;
      case 'core': this.tone('sine', 300, 900, 0.2, 0.4, o); this.noise(0.15, 'bandpass', 1500, 3500, 0.3, o); break;
      case 'swing': this.noise(0.3, 'bandpass', 400, 1800, 0.5, o, 0, 0.8); break;
      case 'eshoot': this.tone('sawtooth', 700, 200, 0.18, 0.4, o); this.noise(0.1, 'highpass', 3000, 1000, 0.25, o); break;
      case 'boss_chain': this.noise(.24,'bandpass',2650,1100,.33,o); this.noise(.16,'bandpass',1420,520,.28,o,.16); this.tone('triangle',185,84,.35,.29,o,.24); return;
      case 'boss_eclipse': this.tone('sine', 98, 37, 0.68, 0.38, o); this.tone('triangle', 56, 37, 0.47, 0.21, o, 0.12); return;
      case 'telegraph': this.tone('sine', 220, 440, 0.5, 0.25, o); this.tone('sine', 223, 446, 0.5, 0.25, o); break;
      case 'spawn': this.noise(0.5, 'lowpass', 300, 1200, 0.5, o); this.tone('sine', 70, 140, 0.4, 0.5, o); break;
      case 'death': this.noise(0.4, 'lowpass', 1200, 100, 0.5, o); this.tone('triangle', 260, 60, 0.35, 0.3, o); break;
      case 'roar': this.tone('sawtooth', 120, 50, 1.0, 0.7, o); this.tone('sawtooth', 126, 52, 1.0, 0.6, o); this.noise(1.0, 'lowpass', 900, 150, 0.8, o); break;
      case 'slam': this.noise(0.8, 'lowpass', 900, 40, 1.4, o); this.tone('sine', 80, 25, 0.7, 1, o); break;
      case 'thunder': this.noise(1.8, 'lowpass', 600, 60, 1, o, 0, 0.5); this.tone('sine', 60, 25, 1.5, 0.6, o); break;
      case 'portal': this.tone('sine', 200, 800, 1.0, 0.5, o); this.tone('sine', 300, 1200, 1.0, 0.3, o, 0.1); this.noise(1, 'bandpass', 500, 3000, 0.3, o); break;
      case 'ui': this.tone('triangle', 700, 520, 0.05, 0.22, o); break;
      case 'uihover': this.tone('sine', 900, 900, 0.03, 0.08, o); break;
      case 'buy': this.tone('triangle', 1000, 1400, 0.08, 0.35, o); this.tone('triangle', 1500, 2000, 0.12, 0.35, o, 0.07); this.noise(0.1, 'highpass', 5000, 5000, 0.3, o, 0.07); break;
      case 'deny': this.tone('square', 160, 110, 0.18, 0.3, o); break;
      case 'chest': this.noise(0.25, 'bandpass', 500, 900, 0.5, o); this.tone('triangle', 400, 800, 0.3, 0.3, o, 0.1); break;
      case 'reward': for (let i = 0; i < 4; i++) this.tone('triangle', 400 * 2 ** (i * 4 / 12), 400 * 2 ** (i * 4 / 12), 0.35, 0.3, o, i * 0.1); break;
      case 'victory': for (let i = 0; i < 6; i++) this.tone('triangle', 330 * 2 ** ([0, 4, 7, 12, 16, 19][i] / 12), 330 * 2 ** ([0, 4, 7, 12, 16, 19][i] / 12), 0.9, 0.3, o, i * 0.16); break;
    }
  }
  // --------- Ambiência + música gerativa por região ---------
  setTheme(t: string) {
    if (!this.ctx || t === this.theme) return; this.theme = t;
    for (const n of this.ambNodes) { try { (n as AudioScheduledSourceNode).stop?.(); n.disconnect(); } catch { /* */ } } this.ambNodes = [];
    if (!t) return; const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; const g = c.createGain();
    f.frequency.value = t === 'ash' ? 260 : t === 'jade' ? 700 : t === 'storm' ? 420 : 300; g.gain.value = t === 'storm' ? 0.28 : 0.16;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.12; lg.gain.value = f.frequency.value * 0.5; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    src.connect(f); f.connect(g); g.connect(this.amb); src.start(); this.ambNodes.push(src, lfo);
  }
  private tick() {
    const c = this.ctx; if (!c || c.state !== 'running' || !this.theme) return;
    if (this.nextT < c.currentTime) this.nextT = c.currentTime + 0.05;
    const beat = this.intensity > 0.5 ? 0.3 : 0.5;
    while (this.nextT < c.currentTime + 0.2) {
      const t = this.nextT, i = this.step++; const scale = this.theme === 'jade' ? [0, 2, 3, 7, 9] : this.theme === 'storm' ? [0, 3, 5, 6, 10] : this.theme === 'ash' ? [0, 1, 5, 7, 8] : [0, 2, 4, 7, 9];
      const root = this.theme === 'storm' ? 98 : this.theme === 'jade' ? 110 : 82.4;
      if (i % 16 === 0) this.pad(root, 5.5, t);
      if (i % 4 === 0 && (this.intensity > 0.2 || i % 8 === 0)) { const n = scale[(i * 7 + (i >> 3)) % 5]; this.pluck(root * 4 * 2 ** (n / 12), t, 0.5); }
      if (this.intensity > 0.4 && i % 4 === 0) this.kick(t, i % 8 === 0 ? 1 : 0.6);
      if (this.intensity > 0.6 && i % 2 === 1) this.hat(t);
      this.nextT += beat;
    }
  }
  private env(g: GainNode, t: number, a: number, d: number, v: number) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); }
  private pad(f: number, d: number, t: number) { const c = this.ctx!; for (const det of [-6, 6]) { const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; fl.type = 'lowpass'; fl.frequency.value = 420; this.env(g, t, 1.6, d, 0.12); o.connect(fl); fl.connect(g); g.connect(this.music); o.start(t); o.stop(t + d + 0.1); } }
  private pluck(f: number, t: number, v: number) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; this.env(g, t, 0.01, 1.2, 0.1 * v); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 1.3); }
  private kick(t: number, v: number) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.18); this.env(g, t, 0.005, 0.25, 0.5 * v); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.3); }
  private hat(t: number) { const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; this.env(g, t, 0.002, 0.06, 0.08); s.connect(f); f.connect(g); g.connect(this.music); s.start(t); s.stop(t + 0.08); }
}
export const audio = new AudioSys();
