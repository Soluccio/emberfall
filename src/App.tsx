import { TouchControls } from './ui/TouchControls';
import { useEffect, useRef } from 'react';
import { Game } from './game/game';
import { prepareOnlineRoom } from './game/relay';
import { loadAssets } from './game/assets';
import { ui } from './game/store';
import { Hud, useUI } from './ui/Hud';
import { MainMenu, PauseMenu } from './ui/Menus';
import { Reward, Shop, End, AltarScreen } from './ui/Panels';

function Loading({ p }: { p: number }) {
  return <div className="overlay" style={{ placeItems: 'center', background: '#0b1012', zIndex: 30 }}>
    <div style={{ textAlign: 'center' }}>
      <div className="title" style={{ fontSize: 56 }}>EMBERFALL</div>
      <div className="label" style={{ margin: '14px 0 18px', letterSpacing: '.5em' }}>Acendendo as brasas</div>
      <div style={{ width: 'min(320px, 80vw)', height: 6, background: '#1c2528', border: '1px solid #6e5532', margin: '0 auto' }}><div style={{ height: '100%', width: `${Math.round(p * 100)}%`, background: 'linear-gradient(90deg,#b58b4f,#f07837)', transition: 'width .2s' }} /></div>
    </div></div>;
}

function Compatibility() {
  return <main style={{position:'fixed',inset:0,display:'grid',placeItems:'center',background:'#0b1012',overflow:'auto'}}>
    <div style={{width:'min(720px,90vw)',padding:'5vh 0'}}>
      <div className="label" style={{color:'#dda760'}}>EMBERFALL · THE AWAKENING</div>
      <h1 className="disp" style={{fontSize:'clamp(28px,4vw,44px)',margin:'10px 0'}}>WebGL 2 indisponível</h1>
      <p style={{fontSize:21,lineHeight:1.35}}>O navegador não conseguiu iniciar a cena 3D. Abra este endereço em um navegador desktop com WebGL 2 e aceleração gráfica disponíveis.</p>
      <button className="btn" onClick={()=>location.reload()}>Tentar novamente</button>
      <img src={new URL('./assets/compat.jpg', import.meta.url).href} alt="Captura do portal no Santuário das Brasas" style={{display:'block',width:'100%',marginTop:24}}/>
      <p className="label">Captura do jogo · Santuário das Brasas</p>
    </div>
  </main>;
}

export default function App() {
  const game = useRef<Game>(null);
  const cv = useRef<HTMLCanvasElement>(null); const dl = useRef<HTMLDivElement>(null); const s = useUI(); const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    prepareOnlineRoom();
    const g = new Game(); game.current = g; (window as unknown as { __game: Game }).__game = g;
    (async () => {
      try { await loadAssets(p => ui.set({ progress: p })); await g.init(cv.current!, dl.current!); }
      catch (e) { console.error(e); ui.set({ message: String(e) }); }
    })();
  }, []);
  useEffect(() => { document.body.classList.toggle('in-play', s.screen === 'playing'); document.body.classList.toggle('touch-inventory', s.screen === 'playing' && s.tab); }, [s.screen, s.tab]);
  if (s.screen === "loading" && /WebGL/i.test(s.message)) return <Compatibility />;
  return <>
    <canvas id="game" ref={cv} tabIndex={-1} />
    <div id="dmglayer" ref={dl} style={{ position: 'fixed', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} />
    <Hud />
    {s.screen === 'playing' && game.current?.touchMode && <TouchControls game={game.current} inventory={s.tab} />}
    {s.screen === 'loading' && <Loading p={s.progress} />}
    {s.screen === 'menu' && <MainMenu />}
    {s.screen === 'pause' && <PauseMenu />}
    {s.screen === 'reward' && <Reward />}
    {s.screen === 'shop' && <Shop />}
    {s.screen === 'altar' && <AltarScreen />}
    {(s.screen === 'dead' || s.screen === 'victory') && <End />}
    <div className="fade" style={{ opacity: s.fade }} />
    {s.message && (s.screen === 'loading'||s.message.startsWith('Armazenamento')) && <div style={{ position: 'fixed', bottom: 20, left: 20, color: '#ff8a6a', zIndex: 40 }}>{s.message}</div>}
  </>;
}
