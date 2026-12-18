import { useEffect, useRef, type PointerEvent } from 'react';
import type { Game } from '../game/game';
import { joystickDelta } from '../game/touch';

type Pointer = { id: number; x: number; y: number };
type Action = { id: string; label: string; title: string };
const row: Action[] = [
  {id:'q',label:'Núcleo',title:'Ativar Núcleo'},
  {id:'f',label:'Pulso',title:'Ativar Pulso'},
  {id:'aim',label:'Mira',title:'Segurar para mirar'},
  {id:'interact',label:'Usar',title:'Interagir ou segurar para equipar'},
  {id:'reload',label:'Recarga',title:'Recarregar'},
  {id:'fire',label:'Atirar',title:'Atirar'},
  {id:'swap',label:'Trocar',title:'Trocar de arma'},
  {id:'dash',label:'Esquiva',title:'Esquivar'},
  {id:'jump',label:'Pular',title:'Pular'},
];
const top: Action[] = [
  {id:'inventory',label:'Mochila',title:'Inventário'},
  {id:'pause',label:'Ⅱ',title:'Pausar'},
];

export function TouchControls({ game, inventory }: {game:Game; inventory:boolean}) {
  const stick = useRef<Pointer|null>(null), aim = useRef<Pointer|null>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const buttons = useRef(new Map<number,Pointer & {action:string}>());
  const move = (x: number, y: number) => {
    game.touch.x = x; game.touch.y = y;
    thumb.current?.style.setProperty('transform', `translate(${x*25}px,${y*25}px)`);
  };
  useEffect(() => {
    const reset = () => {
      stick.current = aim.current = null; buttons.current.clear();
      game.touch.reset(); thumb.current?.style.removeProperty('transform');
    };
    reset(); window.addEventListener('blur',reset);
    window.addEventListener('resize',reset);
    document.addEventListener('visibilitychange',reset);
    return () => { reset(); window.removeEventListener('blur',reset); window.removeEventListener('resize',reset); document.removeEventListener('visibilitychange',reset); };
  }, [game, inventory]);
  function start(ref: {current:Pointer|null}, e: PointerEvent<HTMLDivElement>) {
    if (ref.current || e.button !== 0) return false;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    ref.current = {id:e.pointerId,x:e.clientX,y:e.clientY};
    return true;
  }
  function setStick(e: PointerEvent<HTMLDivElement>) {
    if (stick.current?.id !== e.pointerId) return;
    const r=e.currentTarget.getBoundingClientRect();
    const {x,y}=joystickDelta(e.clientX-(r.x+r.width/2),e.clientY-(r.y+r.height/2),r.width*.37);
    move(x,y);
  }
  function stopStick(e: PointerEvent<HTMLDivElement>) {
    if(stick.current?.id!==e.pointerId)return;
    stick.current=null; move(0,0);
  }
  function stopAim(e: PointerEvent<HTMLDivElement>) {
    if(aim.current?.id===e.pointerId)aim.current=null;
  }
  function stopButton(e: PointerEvent<HTMLButtonElement>) {
    const p=buttons.current.get(e.pointerId);
    if(!p)return;
    buttons.current.delete(e.pointerId); game.touchAction(p.action,false);
  }
  const button = ({id,label,title}:Action) => <button key={id} type="button" className={`touch-button touch-${id}`} aria-label={title}
    onPointerDown={e=>{
      if(e.button!==0 || [...buttons.current.values()].some(p=>p.action===id))return;
      e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
      buttons.current.set(e.pointerId,{id:e.pointerId,action:id,x:e.clientX,y:e.clientY}); game.touchAction(id,true);
    }}
    onPointerMove={e=>{
      const p=buttons.current.get(e.pointerId);
      if(!p || (p.action!=='fire' && p.action!=='aim'))return;
      if(!aim.current)game.touchLook(e.clientX-p.x,e.clientY-p.y);
      p.x=e.clientX; p.y=e.clientY;
    }}
    onPointerUp={stopButton} onPointerCancel={stopButton} onLostPointerCapture={stopButton}
    onClick={e=>{if(e.detail===0){game.touchAction(id,true); game.touchAction(id,false);}}}>{label}</button>;
  return <div className="touch-controls" aria-label="Controles por toque">
    {!inventory && <>
      <div className="touch-look" aria-label="Arraste para olhar"
        onPointerDown={e=>start(aim,e)}
        onPointerMove={e=>{
          const p=aim.current;
          if (!p || p.id!==e.pointerId) return;
          game.touchLook(e.clientX-p.x,e.clientY-p.y); p.x=e.clientX; p.y=e.clientY;
        }} onPointerUp={stopAim} onPointerCancel={stopAim} onLostPointerCapture={stopAim}/>
      <div className="touch-stick" aria-label="Direcional virtual"
        onPointerDown={e=>{if(start(stick,e))setStick(e);}} onPointerMove={setStick} onPointerUp={stopStick}
        onPointerCancel={stopStick} onLostPointerCapture={stopStick}><span ref={thumb}/></div>
      <div className="touch-actions">{row.map(button)}</div>
    </>}
    <div className="touch-utility">{game.expedition&&button({id:"chat",label:"Chat",title:"Conversar com aliado"})}{top.map(button)}</div>
  </div>;
}
