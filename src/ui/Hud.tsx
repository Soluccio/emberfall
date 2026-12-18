import { useSyncExternalStore } from 'react';
import { ui, type WStat, type UIState } from '../game/store';
import { RARITY, EL_CSS, EL_NAME, type El } from '../game/data';

export const useUI = (): UIState => useSyncExternalStore(ui.subscribe, ui.get);
const P: Record<string, string> = {
  fire: 'M32 8 L54 52 H10 Z M32 26 L42 46 H22 Z', bolt: 'M36 6 L16 36 H30 L26 58 L48 26 H34 Z', drop: 'M32 8 C20 26 14 34 14 42 A18 18 0 0 0 50 42 C50 34 44 26 32 8 Z',
  ammo: 'M12 54V30q0-10 6-14q6 4 6 14v24z M26 54V30q0-10 6-14q6 4 6 14v24z M40 54V30q0-10 6-14q6 4 6 14v24z', gear: 'M32 22a10 10 0 1 0 .01 0z M32 6v8 M32 50v8 M6 32h8 M50 32h8 M13 13l6 6 M45 45l6 6 M13 51l6-6 M45 19l6-6',
  eye: 'M6 32 Q32 6 58 32 Q32 58 6 32 Z M32 25a7 7 0 1 0 .01 0z', cross: 'M32 14a18 18 0 1 0 .01 0z M32 4v14 M32 46v14 M4 32h14 M46 32h14', echo: 'M24 22a10 10 0 1 0 .01 0z M42 22a10 10 0 1 0 .01 0z M14 46h36',
  flask: 'M26 8H38 M28 8V26L12 52Q10 58 16 58H48Q54 58 52 52L36 26V8 M20 44H44', tri: 'M32 8 L56 52 H8 Z M32 30a6 6 0 1 0 .01 0z', heart: 'M32 54 C6 36 10 12 26 14 C30 15 32 19 32 22 C32 19 34 15 38 14 C54 12 58 36 32 54 Z',
  shield: 'M32 6 L54 14 V32 C54 44 44 54 32 58 C20 54 10 44 10 32 V14 Z M32 18V46', dash: 'M10 18 L28 32 L10 46 M30 18 L48 32 L30 46', core: 'M32 6 L52 16 L58 38 L44 56 H20 L6 38 L12 16 Z M32 24a8 8 0 1 0 .01 0z', pulse: 'M32 26a6 6 0 1 0 .01 0z M32 18a14 14 0 1 0 .01 0z M32 10a22 22 0 1 0 .01 0z',
};
export const Glyph = ({ k, size = 64, color = 'currentColor', w = 3 }: { k: string; size?: number; color?: string; w?: number }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" className="glyph" aria-hidden><path d={P[k] || P.core} /></svg>
);
export const Pips = ({ n, max = 4 }: { n: number; max?: number }) => <span className="pips">{Array.from({ length: max }, (_, i) => <i key={i} className={i <= n ? 'on' : ''} />)}</span>;
export const rc = (r: number) => RARITY[r].css;
export const ElTag = ({ el }: { el: El | null }) => el ? <span className="status-chip" style={{ color: EL_CSS[el], fontWeight: 700 }}>{EL_NAME[el]}</span> : <span style={{ color: '#8b7d60' }}>—</span>;

function Cmp({ a, b, price, free }: { a: WStat | null; b: WStat; price: number; free: boolean }) {
  const row = (label: string, va: number | undefined, vb: number, better: 'hi' | 'lo' = 'hi', fmt = (n: number) => String(n)) => {
    const d = va === undefined ? 0 : vb - va; const good = d === 0 ? 0 : (better === 'hi' ? d > 0 : d < 0) ? 1 : -1;
    return <tr><td className="label" style={{ letterSpacing: '.12em' }}>{label}</td><td style={{ color: '#a99a78' }}>{va === undefined ? '—' : fmt(va)}</td><td className={good > 0 ? 'up' : good < 0 ? 'dn' : ''}>{fmt(vb)} {good > 0 ? '▲' : good < 0 ? '▼' : ''}</td></tr>;
  };
  return <div className="cmp plate anim-in" style={{ padding: '14px 16px' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span className="disp" style={{ fontSize: 20, color: rc(b.rarity) }}>{b.name}</span><span className="chip" style={{ color: rc(b.rarity) }}>{b.rarityName} <Pips n={b.rarity} /></span></div>
    <div style={{ color: '#a99a78', fontSize: 15, marginBottom: 6 }}>{b.type} · <ElTag el={b.el} /></div>
    <table><thead><tr><td /><td className="label" style={{ textAlign: 'right' }}>Equipada</td><td className="label" style={{ textAlign: 'right' }}>Encontrada</td></tr></thead><tbody>
      {row('Dano', a?.dmg, b.dmg)}{row('Disparos', a?.pellets, b.pellets)}{row('DPS', a?.dps, b.dps)}{row('Carregador', a?.mag, b.mag)}{row('Recarga', a?.reload, b.reload, 'lo', n => n + 's')}
    </tbody></table>
    {(b.perkOn) && <div style={{ marginTop: 6, color: '#F2B84B', fontSize: 15 }}><b>{b.perk}:</b> {b.perkDesc}</div>}
    <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between' }}><span className="label">{free ? 'Gratuita' : 'Preço'}</span>{!free && <span className="price">{price} ouro</span>}</div>
  </div>;
}

export function Hud() {
  const s = useUI(); const h = s.hud; const w = h.weapons[h.cur]; const hpP = h.hp / h.maxHp; const hit = (typeof window !== 'undefined' ? (window as unknown as { __hitDir?: number }).__hitDir : 999) ?? 999;
  const low = hpP < 0.3; const adsDim = h.ads ? 0.35 : 1;
  return <div className="hud" style={{ display: s.screen === 'playing' || s.screen === 'pause' || s.screen === 'dead' || s.screen === 'victory' ? 'block' : 'none' }}>
    <div className="vignette" style={{ opacity: low ? 0.55 : 0 }} />
    {hit < 900 && <div className="hitdir" style={{ transform: `rotate(${-hit}rad)` }}><i /></div>}
    {h.stance && <div className="label" style={{position:'absolute',bottom:'15%',width:'100%',textAlign:'center',color:'#ffdb98',textShadow:'0 2px 3px black'}}>{h.stance}</div>}
    {h.dashFX && <div className="dash-edge" style={{color:h.dashFX}} />}
    <div className="xhair" style={{ opacity: adsDim }}>
      <i style={{ left: -1, top: -1, width: 3, height: 3, borderRadius: 2 }} />
      {[[-11, -1, 6, 2], [6, -1, 6, 2], [-1, -11, 2, 6], [-1, 6, 2, 6]].map(([x, y, ww, hh], i) => <i key={i} style={{ left: x+(ww>hh?Math.sign(x)*(h.spread||0):0), top: y+(hh>ww?Math.sign(y)*(h.spread||0):0), width: ww, height: hh }} />)}
    </div>
    <div id="hitmarker" />
    {/* topo esquerdo: objetivo */}
    <div className="hud-objective" style={{ position: 'absolute', left: 28, top: 22, maxWidth: 420, textShadow: '0 2px 4px #000' }}>
      <div className="label" style={{ color: '#c9b78a' }}>{h.region}</div>
      <div style={{ fontSize: 22, fontWeight: 600 }}>{h.stage}</div>
      <div style={{ fontSize: 18, color: '#cdbf9d' }}>{h.objective}{h.left > 0 && !h.boss ? ` · ${h.left} restante${h.left > 1 ? 's' : ''}` : ''}</div>
      {h.hint && <div style={{ marginTop: 8, fontSize: 19, color: '#ffe0a0', borderLeft: '3px solid #F07837', paddingLeft: 10 }}><span className="label">Treino {h.hintStep}</span><br />{h.hint}</div>}
    </div>
    {/* topo direito: ouro + status */}
    <div className="hud-gold" style={{ position: 'absolute', right: 28, top: 22, textAlign: 'right', textShadow: '0 2px 4px #000' }}>
      <div className="price" style={{ fontSize: 28 }}>{h.gold} <span className="label" style={{ color: '#c9a860' }}>ouro</span></div>
      {h.status.map(t => <div key={t} className="status-chip" style={{ color: '#ff9a6a', fontWeight: 700, fontSize: 16 }}>{t}</div>)}
      {h.cpu!==undefined && <div style={{fontSize:14,color:'#eed2aa',marginTop:6}}>Prévia CPU · {h.cpu} FPS</div>}
      {h.debug && <div style={{ fontSize: 14, color: '#9fe4ff', marginTop: 6 }}>{h.debug}</div>}
    </div>
    {h.boss && <div className={'bossbar' + (h.boss.vuln ? ' vuln' : '')}>
      <div className="disp" style={{ fontSize: 24, textShadow: '0 2px 8px #000' }}>{h.boss.name}<span style={{ fontFamily: 'var(--font-body)', fontSize: 17, color: '#c9b78a', marginLeft: 10, letterSpacing: '.1em' }}>{h.boss.title} · FASE {h.boss.phase}</span></div>
      <div className="b"><i style={{ transform: `scaleX(${Math.max(0, h.boss.hp / h.boss.max)})` }} /><span className="mark" /></div>
      {h.boss.vuln && <div className="label status-chip" style={{ color: '#ffe27a', marginTop: 4 }}>Vulnerável</div>}
    </div>}
    {h.banner && <div className="banner">{h.banner}</div>}
    {h.reaction && <div className="react-tag" key={h.reaction.t} style={{ color: h.reaction.kind === 'comb' ? '#f0b030' : h.reaction.kind === 'over' ? '#fff0a0' : '#6fe0b0' }}>{h.reaction.name}</div>}
    {h.prompt && <div className="prompt">{h.prompt.key && <span className="key" style={{ marginRight: 8 }}>{document.body.classList.contains('touch-game') && h.prompt.key === 'E' ? 'Usar' : h.prompt.key}</span>}{h.prompt.text}{h.prompt.price ? <span className="price" style={{ marginLeft: 10 }}>{h.prompt.price}</span> : null}{h.prompt.hold > 0 && <div className="holdbar"><i style={{ width: `${Math.min(100, h.prompt.hold * 100)}%` }} /></div>}</div>}
    {h.compare && <Cmp {...h.compare} />}
    {/* base esquerda: vida */}
    <div style={{ position: 'absolute', left: 28, bottom: 26, width: 300 }} className={'hud-health' + (low ? ' hp-low' : '')}>
      {h.maxShield > 0 && <div className="bar sh"><i style={{ transform: `scaleX(${h.shield / h.maxShield})` }} /></div>}
      <div className="bar"><i style={{ transform: `scaleX(${Math.max(0, hpP)})` }} /></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700, marginTop: 3, textShadow: '0 2px 3px #000' }}><span>{h.hp}<span style={{ color: '#a99a78' }}> / {h.maxHp}</span></span>{h.maxShield > 0 && <span style={{ color: '#9fe4ff' }}>{h.shield}</span>}</div>
      <div style={{ display: 'flex', width:'max-content',gap: 7, marginTop: 10, alignItems: 'center' }}>
        {[{ k:'Q',name:w?.id==='lira'?'Raio':'Núcleo',g:'core',cd:h.qCd,mx:h.qMax,color:w?.id==='lira'?'#72edff':'#ffac57' },{ k:'F',name:w?.id==='dalia'?'Seiva':'Pulso',g:'pulse',cd:h.fCd,mx:h.fMax,color:w?.id==='dalia'?'#caff60':'#74e7f6' }].map(a=>
          <div key={a.k} className={'spell'+(a.cd>0?' cool':'')} style={{['--ink' as string]:a.color}}>
            <Glyph k={a.g} size={44} color={a.color}/>
            <div><strong>{a.name}</strong><small><em>{a.k}</em>{a.cd>0?a.cd.toFixed(1)+' s':'PRONTO'}</small></div>
            <i style={{width:100*(1-a.cd/a.mx)+'%'}}/>
          </div>)}
        <div style={{ display: 'flex', gap: 4 }} title="Cargas de dash">{Array.from({ length: h.dashMax }, (_, i) => <i key={i} style={{ width: 22, height: 8, background: i < Math.floor(h.dash) ? '#e6d9b8' : '#3a4448', transform: 'skewX(-20deg)', boxShadow: '0 0 0 1px #000' }} />)}</div>
      </div>
    </div>
    {/* base direita: munição */}
    <div className="hud-weapon" style={{ position: 'absolute', right: 30, bottom: 24, textAlign: 'right', textShadow: '0 2px 6px #000' }}>
      {w && <><div className="label" style={{ color: rc(w.rarity) }}>{w.rarityName} <Pips n={w.rarity} /> {w.lvl > 0 && `· +${w.lvl}`} · <ElTag el={w.el} /></div>
        <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>{w.name}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', gap: 12 }}>
          <span className={'ammo tnum' + (h.lowAmmo ? ' low' : '')}>{h.reloading > 0 ? '··' : h.ammo}</span><span className="res tnum">/ {h.reserve}</span></div>
        {h.reloading > 0 && <div className="holdbar" style={{ marginLeft: 'auto', width: 190 }}><i style={{ width: `${h.reloading * 100}%` }} /></div>}
        {h.lowAmmo && h.reloading === 0 && <div className="label status-chip" style={{ color: '#ff9a6a' }}>{h.ammo === 0 ? 'Recarregue' : 'Munição baixa'}</div>}</>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 6 }}>{h.weapons.map((x, i) => <span key={i} className="chip" style={{ color: i === h.cur ? '#fff2d0' : '#6e6a58', background: i === h.cur ? '#ffffff14' : 'transparent' }}>{i + 1} {x ? x.name : '—'}</span>)}</div>
    </div>
    {s.screen === 'playing' && s.noLock && <div className="mouse-capture-hint label">Mouse livre · M para capturar · Segure V para reposicionar</div>}
    {s.tab && <TabPanel />}
    <div className="hud-tab-hint" style={{ position: 'absolute', left: '50%', bottom: 10, transform: 'translateX(-50%)', fontSize: 13, color: '#8b7d6099', letterSpacing: '.14em' }}>TAB · INVENTÁRIO</div>
  </div>;
}
function TabPanel() {
  const h = useUI().hud; const m = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  return <div className="tabpanel plate anim-in">
    <div className="disp" style={{ fontSize: 22 }}>Inventário do Caçador</div><div className="rule" style={{ margin: '8px 0 10px' }} />
    {h.weapons.map((w, i) => w && <div key={i} style={{ marginBottom: 8 }}><div style={{ color: rc(w.rarity), fontWeight: 700, fontSize: 20 }}>{i + 1}. {w.name} <span className="chip" style={{ fontSize: 11 }}>{w.rarityName}</span></div><div style={{ color: '#a99a78', fontSize: 16 }}>Dano {w.dmg}×{w.pellets} · DPS {w.dps} · Carr. {w.mag} · Recarga {w.reload}s · {w.lvl ? `Nível +${w.lvl} · ` : ''}<ElTag el={w.el} /></div>{w.perkOn && <div style={{ color: '#F2B84B', fontSize: 15 }}>{w.perk}: {w.perkDesc}</div>}</div>)}
    <div className="label" style={{ margin: '10px 0 4px' }}>Melhorias ({h.ups.reduce((a, b) => a + b.n, 0)})</div>
    <div style={{ overflow: 'hidden', maxHeight: 250 }}>{h.ups.length === 0 && <div style={{ color: '#8b7d60' }}>Nenhuma ainda.</div>}{h.ups.map(u => <div key={u.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '2px 0', fontSize: 16 }}><span style={{ color: u.el ? EL_CSS[u.el] : rc(u.rarity), width: 22 }}><Glyph k={u.glyph} size={20} w={4} /></span><span style={{ flex: 1 }}>{u.name}{u.n > 1 ? ` ×${u.n}` : ''}</span><Pips n={u.rarity} /></div>)}</div>
    <div className="rule" style={{ margin: '10px 0' }} />
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 14px', fontSize: 17 }}><span>Abates</span><b>{h.stats.kills}</b><span>Dano causado</span><b>{h.stats.damage}</b><span>Reações</span><b>{h.stats.reactions}</b><span>Tempo</span><b>{m(h.stats.time)}</b></div>
  </div>;
}
