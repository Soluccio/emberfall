// Tipos de alvo, dano, elementos e reações elementais.
import * as THREE from 'three';
import { EL_COLOR, EL_CSS, EL_NAME, type El, type Mods } from './data';
import type { Game } from './game';

export type Shape = { t: 'sphere'; c: THREE.Vector3; r: number; mult: number; crit: boolean } | { t: 'cyl'; x: number; z: number; y0: number; y1: number; r: number; mult: number; crit: boolean };
export interface Status { burnT: number; burnAcc: number; shockT: number; poison: number; poisonT: number; poisonAcc: number; breakT: number; rcd: number; stun: number; dmgSrc: number; markT: number; markWeapon: string; markEl: El | null }
export const newStatus = (): Status => ({ burnT: 0, burnAcc: 0, shockT: 0, poison: 0, poisonT: 0, poisonAcc: 0, breakT: 0, rcd: 0, stun: 0, dmgSrc: 0, markT: 0, markWeapon: '', markEl: null });
export interface Target {
  id: number; isBoss: boolean; pos: THREE.Vector3; hp: number; maxHp: number; dead: boolean; st: Status; radius: number; height: number; invuln: boolean; cc: number; // cc: resistência a controle (1 = total)
  shapes(): Shape[]; hurt(dmg: number, crit: boolean, from: THREE.Vector3): void; center(): THREE.Vector3; kill(): void; push(dx: number, dz: number): void; interrupt(): void;
  buff?: number; spawnT?: number; destructible?: boolean; rewardless?:boolean; decoy?:boolean; incomingDamageScale?(from: THREE.Vector3): number;
}
export const pulseRadius=9.5;
export function applyPulse(t:Target,origin:THREE.Vector3){
  const d=t.pos.distanceTo(origin);
  if(t.isBoss || t.invuln || t.dead || d>pulseRadius+t.radius)return;
  const dir=t.pos.clone().sub(origin).setY(0).normalize();
  const impulse=18-9*THREE.MathUtils.clamp((d-3)/(pulseRadius-3),0,1);
  t.push(dir.x*impulse,dir.z*impulse);
  t.interrupt();
}
export interface DmgOpts { pulse?:boolean; crit?: boolean; el?: El | null; elN?: number; from?: THREE.Vector3; noChain?: boolean; at?: THREE.Vector3; src?: 'weapon' | 'ability' | 'remote' | 'react' | 'dot' | 'chain'; mult?: number; quiet?: boolean; weaponId?: string }

export const weak = (t: Target) => Math.min(0.35, t.st.poison * 0.06);
export const elCount = (t: Target) => (t.st.burnT > 0 ? 1 : 0) + (t.st.shockT > 0 ? 1 : 0) + (t.st.poison > 0 ? 1 : 0);

export function dealDamage(g: Game, t: Target, base: number, o: DmgOpts = {}) {
  if (t.dead || t.invuln || g.expedition?.intercept(t,base,o)) return 0; const m = g.mods;
  let d = base * (o.mult ?? 1); if (o.src === 'weapon' || o.src === 'ability' || o.src === 'chain') d *= m.dmgMul * g.metaDmg;
  if(o.src==='ability' && t.st.poison>0 && g.ups.has('polen')) d*=1.35;
  if (o.crit) d *= m.critMul;
  if (t.st.shockT > 0) d *= 1.18; if (t.st.breakT > 0) d *= 1.35;
  if (o.el === 'elec' && t.st.poison > 0 && m.shockPoison) d *= 1.4;
  const c = elCount(t); if (c >= 2 && m.convergence > 0) d *= 1 + m.convergence * (c - 1);
  if (t.buff && t.buff > 0) d *= 0.65;
  const from = o.from || g.player.pos; d *= t.incomingDamageScale?.(from) ?? 1;
  d = Math.max(1, Math.round(d)); t.hp -= d; if(!t.decoy)g.stats.damage += d;
  t.hurt(d, !!o.crit, from);
  if(t.isBoss && (o.src==='weapon'||o.src==='remote'||o.src==='ability'))g.bossR12?.hitTrueCore(t,d);
  if (!o.quiet && g.settings.dmgNumbers) { const p = (o.at || t.center()).clone(); p.y += 0.3; g.dmg.spawn(p, String(d), o.crit ? '#F2E08A' : o.src === 'dot' ? (o.el ? EL_CSS[o.el] : '#E6D9B8') : '#E6D9B8', !!o.crit); }
  // Marca de Brasa: critico de arma marca 4s; acerto elemental de OUTRA
  // arma (ou do aliado, via remote) detona. Solo troca de arma, dupla divide.
  if (o.src === 'weapon' || o.src === 'remote') {
    if (t.st.markT > 0 && o.el && (o.src === 'remote' || (o.weaponId && o.weaponId !== t.st.markWeapon))) {
      t.st.markT = 0; const c = t.center();
      g.fx.ring(t.pos.x, t.pos.y + 0.1, t.pos.z, 0xffa040, 0.4, 3.4, 0.4);
      g.fx.burst(c.x, c.y, c.z, 26, 8, 0.6, 0.3, 0xffa040, 3, 0.7);
      g.dmg.spawn(c.clone().add(new THREE.Vector3(0, 1.2, 0)), 'MARCA DETONADA', '#FFA040', true);
      g.sfx('reaction', t.pos, 0.8);
      explodeAt(g, c, 3.4, 46 * m.reactMul, 'react', o.el, undefined);
    } else if (o.crit && !t.dead) {
      t.st.markT = 4; t.st.markWeapon = o.weaponId || ''; t.st.markEl = o.el || null;
      const c = t.center();
      g.dmg.spawn(c.clone().add(new THREE.Vector3(0, 1.2, 0)), 'MARCADO', '#FFD9A0', false);
    }
  }
  if (o.el && o.src !== 'dot' && o.src !== 'react') applyEl(g, t, o.el, o.elN ?? 1);
  if (t.hp <= 0) { onKill(g, t); }
  return d;
}

export function applyEl(g: Game, t: Target, el: El, n = 1) {
  if (t.dead || t.destructible) return; const m = g.mods, s = t.st;
  const react = (kind: 'comb' | 'over' | 'rupt') => { if (s.rcd > 0) return false; s.rcd = 2.4 * m.reactCd; doReaction(g, t, kind); return true; };
  if (el === 'fire') {
    if (s.poison > 0 && react('comb')) return;
    if (s.shockT > 0 && react('over')) return;
    s.burnT = 4; g.sfx('burn', t.pos, 0.4);
  } else if (el === 'elec') {
    if (s.burnT > 0 && react('over')) return;
    if (s.poison > 0 && react('rupt')) return;
    s.shockT = 5; g.fx.bolt(t.center().add(new THREE.Vector3(0, 1.2, 0)), t.center().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, -0.4, (Math.random() - 0.5) * 1.4)), EL_COLOR.elec, 0.12, 0.2); g.sfx('elec', t.pos, 0.4);
  } else {
    const was = s.poison; if (s.burnT > 0 && react('comb')) return; if (s.shockT > 0 && was > 0 && react('rupt')) return;
    s.poison = Math.min(m.poisonMax, s.poison + n); s.poisonT = 6; g.sfx('poison', t.pos, 0.3);
  }
}

function doReaction(g: Game, t: Target, kind: 'comb' | 'over' | 'rupt') {
  const m = g.mods, c = t.center(), s = t.st; g.stats.reactions++;
  const name = kind === 'comb' ? 'COMBUSTÃO' : kind === 'over' ? 'SOBRECARGA' : 'RUPTURA'; const col = kind === 'comb' ? 0xf0b030 : kind === 'over' ? 0xfff0a0 : 0x6fe0b0;
  g.sfx('reaction', t.pos, 0.9); g.fx.flash(c.x, c.y, c.z, col, 1.2, kind === 'over' ? 5 : 4, 0.35, 0.9); g.shake(kind === 'over' ? 0.35 : 0.2);
  g.dmg.spawn(c.clone().add(new THREE.Vector3(0, 1.1, 0)), name, '#' + col.toString(16).padStart(6, '0'), true); g.reactionBanner(name, kind);
  if (kind === 'comb') {
    const stacks = s.poison; s.poison = 0; s.burnT = 0; s.poisonT = 0;
    g.fx.ring(t.pos.x, t.pos.y + 0.1, t.pos.z, 0x9fd040, 0.5, 4.6, 0.45); g.fx.burst(c.x, c.y, c.z, 36, 9, 0.7, 0.34, 0xf0b030, 4, 0.8); g.fx.burst(c.x, c.y, c.z, 20, 5, 0.9, 0.3, 0x87af52, 2, 0.5);
    explodeAt(g, c, 4.2, (38 + stacks * 9) * m.reactMul, 'react', null, t);
  } else if (kind === 'over') {
    s.burnT = 0; s.shockT = 0; g.fx.ring(t.pos.x, t.pos.y + 0.1, t.pos.z, 0xfff0a0, 0.5, 3.6, 0.4); g.fx.burst(c.x, c.y, c.z, 30, 11, 0.5, 0.26, 0xfff0a0, 2, 0.4);
    for (let i = 0; i < 3; i++) g.fx.bolt(c, c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.3) * 3, (Math.random() - 0.5) * 6)), 0xfff0a0, 0.18, 0.5);
    explodeAt(g, c, 3.2, 62 * m.reactMul, 'react', null, t); if (t.cc < 1) t.interrupt();
  } else {
    s.shockT = 0; s.breakT = 5; const spread = Math.min(3, Math.max(1, Math.floor(s.poison / 2)));
    g.fx.ring(t.pos.x, t.pos.y + 0.1, t.pos.z, 0x6fe0b0, 0.4, 3, 0.5); g.fx.burst(c.x, c.y, c.z, 24, 6, 0.8, 0.26, 0x6fe0b0, 1, 0.7);
    const near = g.targets().filter(o => o !== t && !o.dead && o.pos.distanceTo(t.pos) < 7).sort((a, b) => a.pos.distanceTo(t.pos) - b.pos.distanceTo(t.pos)).slice(0, 3);
    for (const o of near) { o.st.poison = Math.min(m.poisonMax, o.st.poison + spread); o.st.poisonT = 6; g.fx.bolt(c, o.center(), 0x87af52, 0.22, 0.3); }
    dealDamage(g, t, 18 * m.reactMul, { src: 'react', quiet: false });
  }
}

export function explodeAt(g: Game, c: THREE.Vector3, radius: number, dmg: number, src: DmgOpts['src'], el: El | null, ignore?: Target, selfOk = false) {
  for (const o of g.targets()) {
    if (o.dead || o === ignore) continue; const oc = o.center(); const d = oc.distanceTo(c); if (d > radius + o.radius) continue;
    if (!g.col.los(c.clone().setY(c.y + 0.3), oc)) { if (d > 1.5) continue; }
    const k = 1 - Math.max(0, d - o.radius) / radius * 0.55; dealDamage(g, o, dmg * k, { src, el, from: c, at: oc, mult: o.isBoss ? 0.7 : 1 });
  }
  if (selfOk) { const pd = g.player.pos.distanceTo(c); if (pd < radius) g.hitPlayer(Math.max(1, dmg * 0.18 * (1 - pd / radius)), c, { silent: true }); }
}

/** Corrente elétrica entre inimigos próximos (críticos e cargas). */
export function chainLightning(g: Game, from: Target, hops: number, dmg: number) {
  if (hops <= 0) return; const hit = new Set<Target>([from]); let cur: Target = from;
  for (let i = 0; i < hops; i++) {
    let best: Target | null = null, bd = 9.5;
    for (const o of g.targets()) { if (o.dead || hit.has(o)) continue; const d = o.pos.distanceTo(cur.pos); if (d < bd && g.col.los(cur.center(), o.center())) { bd = d; best = o; } }
    if (!best) break; hit.add(best); g.fx.bolt(cur.center(), best.center(), EL_COLOR.elec, 0.2, 0.4); g.sfx('elec', best.pos, 0.6);
    dealDamage(g, best, dmg, { src: 'chain', noChain: true, at: best.center(), from: cur.pos }); if (g.mods.chainFire && best.st.poison > 0 && !best.dead) applyEl(g, best, 'fire', 1);
    else if (!best.dead) { best.st.shockT = Math.max(best.st.shockT, 3); } cur = best;
  }
}

export function onKill(g: Game, t: Target) {
  if (t.dead) return;
  if (t.destructible || t.rewardless) { t.kill(); return; }
  const m = g.mods; const wasBurning = t.st.burnT > 0; const pois = t.st.poison;
  t.kill(); g.stats.kills++; g.sfx('kill', t.pos, 0.7);
  g.onTargetKilled(t);
  if (m.killRefund > 0) g.refundMag(m.killRefund);
  if (wasBurning && m.lifesteal > 0) g.healPlayer(m.lifesteal);
  const c = t.center();
  if (wasBurning && m.burnBlast) { g.fx.ring(t.pos.x, t.pos.y + 0.1, t.pos.z, EL_COLOR.fire, 0.5, 4.5, 0.4); g.fx.burst(c.x, c.y, c.z, 28, 9, 0.6, 0.3, EL_COLOR.fire, 4, 0.8); g.sfx('smallboom', t.pos, 0.6); g.pendingBlasts.push({ c: c.clone(), r: 4, dmg: 42, el: null, ignore: t }); }
  if (wasBurning && m.fireSpread) for (const o of g.targets()) if (!o.dead && o !== t && o.pos.distanceTo(t.pos) < 5.5) { o.st.burnT = 4; g.fx.bolt(c, o.center(), EL_COLOR.fire, 0.18, 0.3); }
  if (pois > 0 && g.weaponPerk('presa')) for (const o of g.targets()) if (!o.dead && o !== t && o.pos.distanceTo(t.pos) < 6) { o.st.poison = Math.min(m.poisonMax, o.st.poison + Math.ceil(pois / 2)); o.st.poisonT = 6; g.fx.bolt(c, o.center(), EL_COLOR.poison, 0.2, 0.3); }
}

/** Dano periódico, decaimento de status e visuais. Retorna cor de brilho. */
export function tickStatus(g: Game, t: Target, dt: number, m: Mods) {
  const s = t.st; if (t.dead) return;
  if (s.rcd > 0) s.rcd -= dt; if (s.markT > 0) { s.markT -= dt; if (Math.random() < dt * 10 * g.fx.amount) { const c = t.center(); g.fx.add.emit(c.x, c.y + t.height * 0.45, c.z, 0, 0.8, 0, 0.4, 0.22, 0.06, 0xffa040, -1, 0.4); } } if (s.breakT > 0) s.breakT -= dt; if (s.stun > 0) s.stun -= dt;
  if (s.burnT > 0) { s.burnT -= dt; s.burnAcc += dt; if (Math.random() < dt * 14 * g.fx.amount) { const c = t.center(); g.fx.add.emit(c.x + (Math.random() - 0.5) * 0.5, t.pos.y + Math.random() * t.height * 0.9, c.z + (Math.random() - 0.5) * 0.5, 0, 1.6 + Math.random(), 0, 0.5, 0.35, 0.05, Math.random() < 0.5 ? 0xf07837 : 0xffc060, -1.5, 0.5); }
    if (s.burnAcc >= 0.5) { s.burnAcc = 0; dealDamage(g, t, 5 * g.mods.elMul * 0.8 + 3, { src: 'dot', el: 'fire', quiet: false }); } }
  if (s.poison > 0) { s.poisonT -= dt; s.poisonAcc += dt; if (Math.random() < dt * 5 * g.fx.amount) { const c = t.center(); g.fx.add.emit(c.x + (Math.random() - 0.5) * 0.5, t.pos.y + Math.random() * t.height, c.z + (Math.random() - 0.5) * 0.5, 0, 0.4, 0, 0.7, 0.28, 0.08, 0x87af52, 1.5, 0.3); }
    if (s.poisonAcc >= 0.7) { s.poisonAcc = 0; dealDamage(g, t, s.poison * 2 * m.poisonDmg, { src: 'dot', el: 'poison' }); } if (s.poisonT <= 0) s.poison = Math.max(0, s.poison - 1), s.poisonT = 1.2; }
  if (s.shockT > 0) { s.shockT -= dt; if (Math.random() < dt * 4 * g.fx.amount) { const c = t.center(); g.fx.add.emit(c.x + (Math.random() - 0.5) * 0.6, c.y + (Math.random() - 0.3), c.z + (Math.random() - 0.5) * 0.6, 0, 0, 0, 0.12, 0.3, 0.1, 0x9fe4ff, 0, 0); } }
}
export const statusGlow = (t: Target, time: number): { c: number; i: number } => {
  const s = t.st; if (s.markT > 0) return { c: 0xffa040, i: 0.55 + Math.sin(time * 16) * 0.25 };
  if (s.breakT > 0) return { c: 0x6fe0b0, i: 0.5 + Math.sin(time * 14) * 0.2 };
  if (s.shockT > 0) return { c: 0x68c6db, i: 0.25 + (Math.sin(time * 40) > 0.3 ? 0.5 : 0) };
  if (s.burnT > 0) return { c: 0xf07837, i: 0.45 + Math.sin(time * 18) * 0.2 };
  if (s.poison > 0) return { c: 0x87af52, i: 0.2 + Math.min(0.4, s.poison * 0.06) };
  return { c: 0, i: 0 };
};
export { EL_NAME };
