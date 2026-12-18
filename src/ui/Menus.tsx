import { useTouchControls } from '../game/touch';
import {CreatureDossier} from './CreatureDossier';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { onlineRoom, newRoom, currentOnlineRelay } from '../game/relay';
import { ui } from '../game/store';
import { ENEMIES, STAGE_LABEL, STAGES, META, WEAPONS, WEAPON_IDS } from '../game/data';
import { useUI, Glyph } from './Hud';

const act = (n: string, ...a: unknown[]) => { ui.act.sfx('ui'); ui.act[n]?.(...a); };
const mmss = (t: number) => t ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '—';

export function Panel({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return <div className="overlay" style={{ placeItems: 'center', background: '#050809b8', zIndex: 20 }} onMouseDown={e => e.stopPropagation()}>
    <div className="plate anim-in" style={{ width: wide ? 'min(980px, 92vw)' : 'min(720px, 92vw)', maxHeight: '88vh', padding: '26px 34px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div className="disp" style={{ fontSize: 30 }}>{title}</div><button className="btn ghost" onClick={() => { act('sub', null); onClose(); }}>Voltar</button></div>
      <div className="rule" style={{ margin: '12px 0 8px' }} /><div style={{ overflowY: 'auto', paddingRight: 8 }}>{children}</div>
    </div></div>;
}

export function MainMenu() {
  const s = useUI(); const r = s.save.records;
  const [confirmNew, setConfirmNew] = useState(false);
  const menuSearch = new URLSearchParams(location.search);
  const secretDrill = menuSearch.get('treino') === 'vigia';
  const duo = onlineRoom.test(menuSearch.get('coop') || '');
  const [roomReady,setRoomReady]=useState(false);
  useEffect(()=>{
    const relay=currentOnlineRelay();if(!duo||!relay)return;
    const sync=()=>setRoomReady(relay.canEnter);
    relay.addEventListener('admission',sync);sync();
    return ()=>relay.removeEventListener('admission',sync);
  },[duo]);
  const canPlayOnline = true; const onlineNeedsHttps = location.protocol !== 'https:' && location.hostname !== '127.0.0.1' && location.hostname !== 'localhost';
  if (s.sub==='arsenal') return <Gallery />;
  if (s.sub) return <SubPanels />;
  if (confirmNew && !duo && s.save.run) return <Panel title="Nova expedição" onClose={() => setConfirmNew(false)}>
    <p style={{fontSize:20, margin:'12px 0 22px'}}>Você tem uma expedição em <b>{STAGE_LABEL[STAGES[s.save.run.stage]]}</b> · {mmss(s.save.run.time)}. Começar outra substituirá esse progresso. A essência e as melhorias permanentes serão mantidas.</p>
    <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
      <button className="btn" autoFocus onClick={() => act('continue')}>Continuar partida salva</button>
      <button className="btn ghost" onClick={() => act('start')}>Começar do zero</button>
    </div>
  </Panel>;
  return <div className="overlay title-screen" style={{ zIndex: 10 }}>
    <div className="scrim-left" />
    <div style={{ position: 'absolute', left: 'clamp(28px, 6vw, 110px)', top: 0, bottom: 0, width: 'min(560px, 90vw)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div className="label anim-in" style={{ color: '#c08a4a', marginBottom: 14 }}>{duo ? 'Expedição em dupla' : 'Ciclos da Forja'} · 0.12.0-rc.6 · candidata</div>
      <h1 className="title anim-in" style={{ fontSize: 'clamp(48px, min(9vw, 12.4vh), 128px)', margin: 0, animationDelay: '.05s' }}>EMBER<br />FALL</h1>
      <div className="anim-in" style={{ fontSize: 'clamp(17px, 1.7vw, 24px)', letterSpacing: '.52em', color: '#cdbf9d', margin: '14px 0 34px 4px', fontWeight: 600, animationDelay: '.12s' }}>THE SHATTERED REALM</div>
      <div className="anim-in title-actions" style={{ animationDelay: '.2s' }}>
        <button className="menu-item" disabled={duo&&!roomReady} onClick={() => { if (!duo && !secretDrill && s.hasRun) setConfirmNew(true); else act('start'); }}><span className="mk" />{duo ? roomReady?(secretDrill?'Entrar no acampamento':'Entrar no santuário'):'Aguardando a sala' : secretDrill?'Testar a câmara secreta':'Iniciar expedição'}</button>
        {canPlayOnline && <button className="menu-item online-mode" onClick={() => {
          const u = new URL(location.href);
          if(duo)u.searchParams.delete('coop');else u.searchParams.set('coop',newRoom());
          location.assign(u);
        }}><span className="mk" />{duo ? 'Voltar ao solo' : onlineNeedsHttps ? 'Jogar em dupla (precisa do link online)' : 'Jogar em dupla'}</button>}
        {!duo && <button className="menu-item" disabled={!s.hasRun} onClick={() => act('continue')}><span className="mk" />Continuar{s.hasRun && s.save.run && <small>{STAGE_LABEL[STAGES[s.save.run.stage]]} · {mmss(s.save.run.time)}</small>}</button>}
        {!duo && <button className="menu-item" onClick={() => act('forja')}><span className="mk" />Arena de teste · Forja das Comportas<small>Vigia da Comporta · não salva</small></button>}
        {!duo && <button className="menu-item" onClick={() => act('sentinela')}><span className="mk" />Arena de teste · Sentinela<small>Não salva</small></button>}
        {!duo && <button className="menu-item" onClick={() => act('kargan')}><span className="mk" />Teste de visual · Kargan<small>Primeiro boss · arena original · não salva</small></button>}
        <button className="menu-item" onClick={()=>{history.replaceState(null,'',location.pathname+location.search+'#bestiario');act('inspect','guardiao')}}><span className="mk"/>Bestiário 3D</button>
        <button className="menu-item" onClick={()=>{history.replaceState(null,'',location.pathname+location.search+'#arsenal');act('inspect','brasa')}}><span className="mk"/>Arsenal 3D</button>
        {!duo && <button className="menu-item" onClick={() => act('sub', 'altar')}><span className="mk" />Altar de Essência<small>{s.save.essence} ess.</small></button>}
        <button className="menu-item" onClick={() => act('sub', 'settings')}><span className="mk" />Configurações</button>
        <button className="menu-item" onClick={() => act('sub', 'controls')}><span className="mk" />Controles</button>
        <button className="menu-item" onClick={() => act('sub', 'credits')}><span className="mk" />Créditos</button>
      </div>
       {duo ? <div className="duo-note">Compartilhem o mesmo link. {secretDrill?'Entrem no acampamento para testar a câmara.':'Entrem no santuário e atravessem o portal juntos.'} A partida em dupla é temporária.</div> :
      <div className="anim-in" style={{ marginTop: 34, display: 'flex', gap: 28, fontSize: 16, color: '#8b7d60', animationDelay: '.3s' }}>
        <span>Expedições <b style={{ color: '#cdbf9d' }}>{r.runs}</b></span><span>Vitórias <b style={{ color: '#cdbf9d' }}>{r.wins}</b></span><span>Melhor tempo <b style={{ color: '#cdbf9d' }}>{mmss(r.bestTime)}</b></span><span>Abates <b style={{ color: '#cdbf9d' }}>{r.totalKills}</b></span>
      </div>}
    </div>
    <div style={{ position: 'absolute', right: 28, bottom: 20, fontSize: 14, color: '#dfcca8', letterSpacing: '.2em' }}>{useTouchControls()?'PT-BR · CONTROLES POR TOQUE':'PT-BR · TECLADO E MOUSE OU CONTROLE'}</div>
  </div>;
}

export function SubPanels() {
  const s = useUI(); const close = () => ui.set({ sub: null });
  if (s.sub === 'settings') return <Panel title="Configurações" onClose={close} wide><Settings /></Panel>;
  if (s.sub === 'controls') return <Panel title="Controles" onClose={close} wide><Controls /></Panel>;
  if (s.sub === 'credits') return <Panel title="Créditos" onClose={close}><Credits /></Panel>;
  if (s.sub === 'altar') return <Panel title="Altar de Essência" onClose={close} wide><Altar /></Panel>;
  return null;
}

type S = ReturnType<typeof useUI>['settings'];
function Slider({ k, label, min, max, step, fmt }: { k: keyof S; label: string; min: number; max: number; step: number; fmt?: (n: number) => string }) {
  const s = useUI().settings; const v = s[k] as number; return <div className="set-row"><label>{label}</label><input type="range" min={min} max={max} step={step} value={v} onChange={e => ui.act.settings({ [k]: Number(e.target.value) })} /><span style={{ textAlign: 'right', fontWeight: 700 }}>{fmt ? fmt(v) : v}</span></div>;
}
function Toggle({ k, label }: { k: keyof S; label: string }) {
  const s = useUI().settings; const v = s[k] as boolean; return <div className="set-row tog"><label>{label}</label><div role="switch" aria-checked={v} tabIndex={0} className={'tg' + (v ? ' on' : '')} onClick={() => { ui.act.sfx('ui'); ui.act.settings({ [k]: !v }); }} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && ui.act.settings({ [k]: !v })} /></div>;
}
function Settings() {
  const [tab, setTab] = useState(0); const s = useUI().settings; const pct = (n: number) => Math.round(n * 100) + '%';
  return <div>
    <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>{['Gameplay', 'Gráficos', 'Áudio', 'Acessibilidade'].map((t, i) => <button key={t} className={'tab' + (tab === i ? ' on' : '')} onClick={() => setTab(i)}>{t}</button>)}</div>
    {tab === 0 && <><Slider k="sens" label="Sensibilidade do mouse" min={0.2} max={3} step={0.05} fmt={n => n.toFixed(2)} /><Slider k="padSens" label="Sensibilidade do controle" min={0.3} max={3} step={0.05} fmt={n => n.toFixed(2)} /><Slider k="deadzone" label="Zona morta do controle" min={0.05} max={0.4} step={0.01} fmt={pct} /><Slider k="fov" label="Campo de visão" min={65} max={110} step={1} fmt={n => n + '°'} />
      <Toggle k="invertY" label="Inverter eixo vertical" /><Toggle k="bob" label="Balanço da câmera ao andar" /><Slider k="shake" label="Intensidade do tremor de tela" min={0} max={1} step={0.05} fmt={pct} /><Toggle k="dmgNumbers" label="Números de dano" /></>}
    {tab === 1 && <><div className="set-row"><label>Qualidade gráfica</label><div style={{ display: 'flex', gap: 6 }}>{(['low', 'med', 'high'] as const).map(q => <button key={q} className={'tab' + (s.quality === q ? ' on' : '')} onClick={() => ui.act.settings({ quality: q, particles: q === 'low' ? 0.5 : q === 'med' ? 1 : 1, shadows: q !== 'low', renderScale: q === 'low' ? 0.8 : 1 })}>{q === 'low' ? 'Baixo' : q === 'med' ? 'Médio' : 'Alto'}</button>)}</div><span /></div>
      <Toggle k="adaptive" label="Reduzir resolução quando o FPS cair" /><Slider k="renderScale" label="Escala de renderização" min={0.5} max={1.5} step={0.05} fmt={pct} /><Toggle k="shadows" label="Sombras dinâmicas" /><Slider k="particles" label="Quantidade de partículas" min={0.2} max={1.5} step={0.1} fmt={pct} /></>}
    {tab === 2 && <><Slider k="volMaster" label="Volume geral" min={0} max={1} step={0.05} fmt={pct} /><Slider k="volMusic" label="Música" min={0} max={1} step={0.05} fmt={pct} /><Slider k="volSfx" label="Efeitos sonoros" min={0} max={1} step={0.05} fmt={pct} /></>}
    {tab === 3 && <><Slider k="hudScale" label="Tamanho da interface" min={0.8} max={1.4} step={0.05} fmt={pct} /><Toggle k="reduceFlash" label="Reduzir flashes (relâmpagos, explosões, núcleo)" /><Toggle k="reduceMotion" label="Reduzir movimento (sem balanço, FOV fixo, tremor mínimo)" /><Toggle k="markers" label="Vida e aviso de ataque sobre os inimigos" /></>}
    <div style={{ marginTop: 14, color: '#8b7d60', fontSize: 16 }}>As alterações são aplicadas na hora e salvas neste navegador.</div>
  </div>;
}
function Controls() {
  const K = ({ c }: { c: string }) => <span className="key">{c}</span>;
  const rows: Array<[string, string, string]> = [['Mover', 'W A S D', 'Analógico esquerdo'], ['Câmera', 'Mouse', 'Analógico direito'], ['Recapturar mouse', 'M', '—'], ['Reposicionar mouse livre', 'Segure V', '—'], ['Disparar', 'Botão esquerdo', 'R2'], ['Mira secundária', 'Botão direito', 'L2'], ['Recarregar', 'R', 'Quadrado'], ['Pular', 'Espaço', 'X'], ['Correr', 'Segure Shift + W', 'L3 / analógico ao máximo'], ['Dash', 'Shift · Ctrl · mouse', 'Círculo'], ['Agachar', 'Segure C', 'Segure R3'], ['Deslizar', 'C durante a corrida', 'R3 correndo'],
    ['Interagir (segurar p/ armas)', 'E', 'D-pad ↑'], ['Núcleo ou Raio', 'Q', 'L1'], ['Pulso ou Seiva', 'F', 'R1'], ['Trocar de arma', '1 · 2 · roda do mouse', 'Triângulo'], ['Inventário / estatísticas', 'Tab (alternar)', '—'], ['Pausar', 'Esc', 'Options'], ['Depuração (hitboxes, FPS)', 'F3', '—']];
  return <div><div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1.2fr 1.2fr', gap: '0 18px', fontSize: 19 }}><span className="label">Ação</span><span className="label">Teclado e mouse</span><span className="label">Controle (DualSense / padrão)</span>
    {rows.map(([a, b, c]) => <><span key={a} style={{ padding: '6px 0', borderBottom: '1px solid #ffffff10' }}>{a}</span><span style={{ padding: '6px 0', borderBottom: '1px solid #ffffff10' }}>{b.split(' · ').map(x => <K key={x} c={x} />)}</span><span style={{ padding: '6px 0', borderBottom: '1px solid #ffffff10', color: '#cdbf9d' }}>{c}</span></>)}</div>
    <p style={{ color: '#a99a78', fontSize: 17, marginTop: 14 }}>Elementos: <b style={{ color: '#F07837' }}>Fogo</b> + <b style={{ color: '#87AF52' }}>Veneno</b> = Combustão · <b style={{ color: '#F07837' }}>Fogo</b> + <b style={{ color: '#68C6DB' }}>Eletricidade</b> = Sobrecarga · <b style={{ color: '#68C6DB' }}>Eletricidade</b> + <b style={{ color: '#87AF52' }}>Veneno</b> = Ruptura.</p></div>;
}
function Credits() {
  return <div style={{ fontSize: 19, lineHeight: 1.5, color: '#cdbf9d' }}>
    <p><b style={{ color: '#E6D9B8' }}>EMBERFALL — The Shattered Realm</b> é um FPS roguelite 3D feito em Three.js, TypeScript e React.</p>
    <p><b>Modelos 3D:</b> Kay Lousberg (KayKit) — Character Pack Skeletons, Adventurers e Dungeon Remastered (CC0).<br /><b>Armas, chefes, portais, cristais e efeitos:</b> geometria procedural autoral.<br /><b>Áudio:</b> síntese em tempo real (WebAudio).</p>
    <p><b>Fontes:</b> Cinzel Decorative (Natanael Gama) e Barlow Condensed (Jeremy Tribby), licença OFL.</p>
    <p style={{ color: '#8b7d60', fontSize: 16 }}>Detalhes de licença em ASSETS.md.</p></div>;
}
export function Altar() {
  const s = useUI(); const sv = s.save;
  return <div>
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}><span className="label">Essência obtida em expedições — permanente</span><span className="price" style={{ fontSize: 30, color: '#F07837' }}>{sv.essence} <span className="label">essência</span></span></div>
    <div className="label" style={{ margin: '16px 0 4px' }}>Bênçãos</div>
    {META.map(m => { const lvl = sv.meta[m.id] || 0; const max = lvl >= m.max; const c = m.cost(lvl); return <div key={m.id} className="svc"><div><div style={{ fontSize: 21, fontWeight: 600 }}>{m.name} <span style={{ color: '#a99a78', fontSize: 16 }}>nível {lvl}/{m.max}</span></div><div style={{ color: '#a99a78', fontSize: 17 }}>{m.desc}</div></div>
      <button className="btn" disabled={max || sv.essence < c} onClick={() => act('buyMeta', m.id)}>{max ? 'Máximo' : `${c} ess.`}</button></div>; })}
    <div className="label" style={{ margin: '18px 0 4px' }}>Arsenal desbloqueável — passa a aparecer em baús, lojas e recompensas</div>
    {WEAPON_IDS.map(id => { const w = WEAPONS[id]; const ok = sv.unlocked.includes(id) || w.unlock === 0; return <div key={id} className="svc"><div><div style={{ fontSize: 21, fontWeight: 600 }}>{w.name} <span style={{ color: '#a99a78', fontSize: 16 }}>{w.type}</span></div><div style={{ color: '#a99a78', fontSize: 17 }}>{w.desc}</div></div>
      {ok ? <span className="chip" style={{ color: '#87AF52' }}>Desbloqueada</span> : <button className="btn" disabled={sv.essence < w.unlock} onClick={() => act('unlock', id)}>{w.unlock} ess.</button>}</div>; })}
    <div className="label" style={{ margin: '18px 0 4px' }}>Recordes locais</div>
    <div style={{ display: 'flex', gap: 30, fontSize: 19 }}><span>Melhor tempo <b>{mmss(sv.records.bestTime)}</b></span><span>Mais abates <b>{sv.records.bestKills}</b></span><span>Mais fundo <b>fase {sv.records.deepest}</b></span><span>Vitórias <b>{sv.records.wins}</b></span></div>
  </div>;
}
export function PauseMenu() {
  const s = useUI(); if (s.sub) return <SubPanels />;
  return <div className="overlay" style={{ zIndex: 10, background: 'linear-gradient(90deg,#050809e8,#05080966 60%,#0000)' }}>
    <div style={{ position: 'absolute', left: 'clamp(28px,6vw,110px)', top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 460 }}>
      <div className="label" style={{ color: '#c08a4a' }}>Expedição em pausa</div><div className="disp" style={{ fontSize: 56, margin: '4px 0 22px' }}>Pausa</div>
      <button className="menu-item" onClick={() => act('resume')}><span className="mk" />Retomar</button>
      <button className="menu-item" onClick={() => act('sub', 'settings')}><span className="mk" />Configurações</button>
      <button className="menu-item" onClick={() => act('sub', 'controls')}><span className="mk" />Controles</button>
      <button className="menu-item" onClick={() => act('toMenu')}><span className="mk" />Abandonar para o menu</button>
      <div style={{ marginTop: 18, color: '#8b7d60', fontSize: 16 }}>{s.save.run ? 'O progresso do início desta fase está salvo.' : 'Sem progresso salvo ainda.'}{s.noLock ? ' Retomar tenta capturar o mouse novamente. Se o navegador bloquear, use M para tentar de novo.' : ''}</div>
    </div></div>;
}
export { Glyph };

function Gallery(){
  const [index,setIndex]=useState(0);
  const [beasts,setBeasts]=useState(location.hash==='#bestiario');
  const [clip,setClip]=useState<'idle'|'move'|'attack'>('idle');
  const [paused,setPaused]=useState(false);
  const [dossier,setDossier]=useState(false);
  const stage=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!stage.current)return;
    const element=stage.current;
    const measure=()=>{
      const r=element.getBoundingClientRect();
      ui.act.inspectFrame(r.left,r.top,r.width,r.height);
    };
    const observer=new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize',measure);
    measure();
    return()=>{observer.disconnect();window.removeEventListener('resize',measure);ui.act.inspectFrame(0,0,0,0)};
  },[]);
  const pointer=useRef<{x:number;y:number}|null>(null);
  const resetClip=()=>{setClip('idle');setPaused(false)};
  const ids=beasts?Object.keys(ENEMIES):WEAPON_IDS;
  const id=ids[index];
  const roster:Record<string,string>={
    guardiao:'Crista de fogo · Combate corpo a corpo',sentinela:'Plumas azuis · Ataques à distância',
    corredor:'Javali de Forja · Investida',xama:'Coroa de folhas · Veneno',
    colosso:'Visor de forja · Núcleo vulnerável no peito',vigia:'Coroa de raios · Eletricidade'};
  const w=beasts?{name:ENEMIES[id].name,type:roster[id],desc:'Vida base · '+ENEMIES[id].hp}:WEAPONS[id];
  const select=(i:number)=>{
    const n=(i+ids.length)%ids.length;
    setIndex(n);resetClip();act('inspect',ids[n]);
  };
  const close=()=>{if(['#arsenal','#bestiario'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search);act('sub',null)};
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(dossier){if(e.key==='Escape')setDossier(false);return;}
      if(e.key==='Escape')close();
      if(e.key==='ArrowLeft')select(index-1);
      if(e.key==='ArrowRight')select(index+1);
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[index,beasts,dossier]);
  return <section className="gallery">
    <div ref={stage} className="turntable" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pointer.current={x:e.clientX,y:e.clientY}}}
      onLostPointerCapture={()=>{pointer.current=null}}
      onPointerMove={e=>{const p=pointer.current;if(p&&e.currentTarget.hasPointerCapture(e.pointerId)){ui.act.rotate((e.clientX-p.x)*.011,(e.clientY-p.y)*.011);pointer.current={x:e.clientX,y:e.clientY}}}}
      onWheel={e=>ui.act.zoom(-Math.sign(e.deltaY)*.08)} />
    <header><div><div className="label">{beasts?'Bestiário':'Arsenal'} · 0{index+1} / 0{ids.length}</div>
      <h1 className="disp">{w.name}</h1><span>{w.type}</span>
      <button className="btn ghost listen" onClick={()=>ui.act.sfx(beasts?'warn_'+ENEMIES[id].kind:id)}>{beasts?'Ouvir aviso':'Ouvir disparo'}</button></div>
      <div className="gallery-actions">{beasts&&<button className="btn ghost" onClick={()=>setDossier(true)}>Fichas</button>}<button className="btn" onClick={()=>{setBeasts(!beasts);setIndex(0);resetClip();history.replaceState(null,'',location.pathname+location.search+(beasts?'#arsenal':'#bestiario'));act('inspect',beasts?'brasa':'guardiao')}}>{beasts?'Arsenal':'Bestiário'}</button><button className="btn ghost" onClick={close}>Voltar</button></div></header>
    <footer>
      {beasts&&<div className="beast-tools" role="group" aria-label="Animações do modelo">
        {([['idle','Repouso'],['move','Corrida'],['attack',id==='corredor'?'Investida':'Ataque']] as const).map(([mode,label])=><button key={mode} className="btn ghost" aria-pressed={clip===mode} onClick={()=>{setClip(mode);setPaused(false);ui.act.inspectClip(mode)}}>{label}</button>)}
        <button className="btn ghost" aria-label="Pausar animação" aria-pressed={paused} onClick={()=>{ui.act.inspectPause(!paused);setPaused(!paused)}}>{paused?'Retomar':'Pausar'}</button>
      </div>}
      <div className="beast-tools" role="group" aria-label="Controles de câmera">
        <button className="btn ghost" aria-label="Afastar modelo" onClick={()=>ui.act.zoom(-.12)}>−</button>
        <button className="btn ghost" aria-label="Aproximar modelo" onClick={()=>ui.act.zoom(.12)}>+</button>
        <button className="btn ghost" onClick={()=>ui.act.inspectReset()}>Recentrar</button>
      </div>
      <div className="inspect-row"><button className="btn ghost" onClick={()=>select(index-1)}>Anterior</button>
        <div><strong>{w.desc}</strong><div>Arraste para girar</div></div>
        <button className="btn ghost" onClick={()=>select(index+1)}>Próxima</button></div>
      <nav>{ids.map((key,i)=><button key={key} aria-pressed={i===index} onClick={()=>select(i)}>{beasts?ENEMIES[key].name:WEAPONS[key].name}</button>)}</nav>
    </footer>
    {dossier&&<CreatureDossier initial={id} onClose={()=>setDossier(false)} />}
  </section>;
}
