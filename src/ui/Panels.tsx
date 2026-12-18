import { useEffect } from 'react';
import { ui, type Choice } from '../game/store';
import { EL_CSS, RARITY } from '../game/data';
import { useUI, Glyph, Pips, rc, ElTag } from './Hud';
import { Altar } from './Menus';

const act = (n: string, ...a: unknown[]) => { ui.act.sfx('ui'); ui.act[n]?.(...a); };
const CAT: Record<string, string> = { arsenal: 'Arsenal', elementos: 'Elementos', sobrevivencia: 'Sobrevivência' };
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function UpPlate({ c, i, onPick, price, afford }: { c: Choice; i: number; onPick: () => void; price?: number; afford?: boolean }) {
  const col = c.el ? EL_CSS[c.el] : rc(c.rarity);
  return <button className="rew plate anim-in" style={{ animationDelay: `${i * 0.09}s`, marginTop: [0, 34, 10][i % 3], boxShadow: `inset 0 0 0 1px ${rc(c.rarity)}66, 0 20px 50px #000a` }} onClick={onPick} onMouseEnter={() => ui.act.sfx('uihover')}>
    {!price && <span className="num">{i + 1}</span>}
    <div style={{ color: col, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}><Glyph k={c.glyph} size={64} /><span className="chip" style={{ color: rc(c.rarity) }}>{RARITY[c.rarity].name}</span></div>
    <div className="disp" style={{ fontSize: 22, margin: '12px 0 4px', lineHeight: 1.1 }}>{c.name}</div>
    <div className="label" style={{ color: col }}>{CAT[c.cat]} <Pips n={c.rarity} /></div>
    <div style={{ fontSize: 19, margin: '10px 0', color: '#d8cba8', lineHeight: 1.25, minHeight: 72 }}>{c.desc}</div>
    {c.synergy ? <div className="label status-chip" style={{color:col}}>Afinidade · {c.synergy}</div> : c.behavior && <div className="label status-chip" style={{ color: '#F2B84B' }}>Altera comportamento</div>}
    {c.owned > 0 && <div className="label" style={{ marginTop: 4 }}>Você possui ×{c.owned}</div>}
    {price !== undefined && <div className={'price' + (afford ? '' : ' no')} style={{ marginTop: 8 }}>{price} ouro</div>}
  </button>;
}
export function Reward() {
  const s = useUI(); const r = s.reward;
  useEffect(() => { const f = (e: KeyboardEvent) => { const n = Number(e.key); if (n >= 1 && n <= 3) ui.act.pick(n - 1); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  if (!r) return null;
  return <div className="overlay" style={{ placeItems: 'center', background: 'radial-gradient(ellipse at center, #0a0f11dd, #050809f4)', zIndex: 15 }}>
    <div className="draft"><div className="label anim-in" style={{ textAlign: 'center', color: '#c08a4a' }}>Escolha uma</div><div className="disp anim-in" style={{ fontSize: 40, textAlign: 'center', marginBottom: 26 }}>{r.title}</div>
      <div style={{ display: 'flex', gap: 26, alignItems: 'flex-start' }}>{r.choices.map((c, i) => <UpPlate key={c.id} c={c} i={i} onPick={() => act('pick', i)} />)}</div>
      <div style={{ textAlign: 'center', marginTop: 34, color: '#8b7d60', fontSize: 16 }}>Pressione 1, 2 ou 3 — ou clique.</div></div>
  </div>;
}
export function Shop() {
  const s = useUI(); const sh = s.shop; if (!sh) return null; const gold = sh.gold;
  return <div className="overlay" style={{ placeItems: 'center', background: '#050809c8', zIndex: 15 }}>
    <div className="plate anim-in" style={{ width: 'min(1040px,94vw)', padding: '24px 32px', maxHeight: '90vh', overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><div className="label" style={{ color: '#c08a4a' }}>O Ferreiro Errante</div><div className="disp" style={{ fontSize: 32 }}>“Ferro bom não pergunta de onde veio.”</div></div>
        <div style={{ textAlign: 'right' }}><div className="price" style={{ fontSize: 34 }}>{gold} <span className="label">ouro</span></div><button className="btn ghost" onClick={() => act('closeShop')}>Sair da barraca</button></div></div>
      <div className="rule" style={{ margin: '12px 0' }} />
      {s.message && <div role="status" className="status-chip" style={{ color: s.message.includes(' agora é ') ? '#F2B84B' : '#ff8a6a', fontWeight: 700, marginBottom: 8 }}>{s.message}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 36 }}>
        <div><div className="label" style={{ marginBottom: 4 }}>Serviços</div>{sh.services.map(v => <div key={v.id} className="svc"><div><div style={{ fontSize: 21, fontWeight: 600 }}>{v.name}</div><div style={{ color: '#a99a78', fontSize: 17 }}>{v.enabled ? v.desc : v.note || v.desc}</div></div>
          <button className="btn" aria-label={`${v.name}${v.enabled ? ` por ${v.price} de ouro` : ''}`} disabled={!v.enabled || (v.id.startsWith('rarity:') && gold < v.price)} title={v.enabled && gold < v.price ? 'Ouro insuficiente' : undefined} onClick={() => act('buy', v.id)}><span className={gold < v.price ? 'status-chip' : ''} style={{ color: gold < v.price ? '#7a2a14' : undefined }}>{v.enabled ? v.price : '—'}</span></button></div>)}
          <div style={{ color: '#8b7d60', fontSize: 16, marginTop: 12 }}>As armas estão expostas nos suportes da barraca — aproxime-se e segure E para comparar e comprar.</div></div>
        <div><div className="label" style={{ marginBottom: 8 }}>Melhorias à venda</div><div style={{ display: 'flex', gap: 18 }}>{sh.items.length === 0 && <div style={{ color: '#8b7d60' }}>Tudo vendido.</div>}{sh.items.map((c, i) => <UpPlate key={c.id} c={c} i={i} price={c.price} afford={gold >= (c.price || 0)} onPick={() => act('buy', 'up:' + c.id)} />)}</div></div>
      </div>
    </div></div>;
}
export function AltarScreen() { return <div className="overlay" style={{ placeItems: 'center', background: '#050809c8', zIndex: 15 }}><div className="plate anim-in" style={{ width: 'min(900px,92vw)', padding: '26px 34px', maxHeight: '88vh', overflow: 'auto' }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><div className="disp" style={{ fontSize: 30 }}>Altar de Essência</div><button className="btn ghost" onClick={() => act('closeAltar')}>Fechar</button></div><div className="rule" style={{ margin: '10px 0' }} /><Altar /></div></div>; }
export function End() {
  const s = useUI(); const sm = s.summary; if (!sm) return null;
  return <div className="overlay end-screen" style={{ zIndex: 15, background: sm.win ? 'radial-gradient(ellipse at 30% 40%, #2a2210f0, #050809f6)' : 'radial-gradient(ellipse at 30% 40%, #2a1210f0, #050809f6)' }}>
    <div className="end-layout anim-in">
      <div>
        <div className="label" style={{ color: sm.win ? '#F2B84B' : '#c0603a' }}>{sm.win ? 'Expedição concluída' : 'Expedição encerrada'}</div>
        <div className="title" style={{ fontSize: 'clamp(44px,6vw,84px)', margin: '8px 0 14px', lineHeight: .95 }}>{sm.win ? 'O Núcleo\nSe Calou' : 'As Brasas\nSe Apagaram'}</div>
        <p style={{ fontSize: 21, color: '#cdbf9d', maxWidth: 520, lineHeight: 1.35 }}>{sm.win ? 'Aetherion ruiu em cinzas e os Forjadores, enfim, descansam. Entre as ruínas, uma única brasa ainda pulsa — pronta para o próximo Caçador.' : `Você tombou em ${sm.stage}. A essência recolhida volta ao Altar — a próxima expedição começa mais forte.`}</p>
        {sm.canLoop && <p style={{ color:'#e3c998',maxWidth:540 }}>Gostaria de finalizar por aqui ou deseja continuar? O próximo ciclo preserva armas, melhorias e ouro. Seus tiros ganham força, os inimigos ficam mais difíceis e aparecem armas de raridade maior.</p>}
        <div style={{ display: 'flex', gap: 14, marginTop: 24, flexWrap: 'wrap' }}>
          {sm.canLoop ? <>
            {sm.guest ? <span className="status-chip">O anfitrião decide se a dupla continua.</span> : <button className="btn" onClick={() => act('nextCycle')}>Continuar · Ciclo {sm.cycle+2}</button>}
            <button className="btn ghost" onClick={() => act('finishCycle')}>{sm.guest?'Sair da expedição':'Finalizar expedição'}</button>
          </> : <><button className="btn" onClick={() => act('again')}>Nova expedição</button><button className="btn ghost" onClick={() => { act('toMenu'); setTimeout(() => ui.set({ sub: 'altar' }), 50); }}>Altar de Essência</button><button className="btn ghost" onClick={() => act('toMenu')}>Menu principal</button></>}
        </div>
        <div className="price" style={{ marginTop: 22, fontSize: 30, color: '#F07837' }}>+{sm.essence} <span className="label">essência obtida · total {s.save.essence}</span></div>
      </div>
      <div className="plate" style={{ padding: '22px 28px' }}>
        <div className="label">Estatísticas da expedição</div>
        {[['Local', sm.stage], ['Tempo', mmss(sm.time)], ['Abates', sm.kills], ['Dano causado', sm.damage], ['Reações elementais', sm.reactions], ['Ouro em mãos', sm.gold]].map(([a, b]) => <div key={String(a)} className="stat-row"><span style={{ color: '#a99a78' }}>{a}</span><b>{b}</b></div>)}
        {sm.newRecord && <div className="status-chip" style={{ color: '#F2B84B', fontWeight: 700, marginTop: 6 }}>Novo recorde local!</div>}
        <div className="label" style={{ margin: '14px 0 4px' }}>Armas utilizadas</div>
        {sm.weapons.map(w => <div key={w.id} style={{ fontSize: 19 }}><b style={{ color: rc(w.rarity) }}>{w.name}</b> <span style={{ color: '#a99a78' }}>· {w.rarityName} · DPS {w.dps} · </span><ElTag el={w.el} /></div>)}
        <div className="label" style={{ margin: '14px 0 4px' }}>Melhorias ({sm.ups.reduce((a, b) => a + b.n, 0)})</div>
        <div style={{ fontSize: 17, color: '#cdbf9d', lineHeight: 1.35, maxHeight: 130, overflow: 'hidden' }}>{sm.ups.length ? sm.ups.map(u => <span key={u.name} style={{ marginRight: 12, color: rc(u.rarity) }}>{u.name}{u.n > 1 ? ` ×${u.n}` : ''}</span>) : 'Nenhuma.'}</div>
      </div>
    </div></div>;
}
