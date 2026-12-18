import {Vector3} from 'three';
import type {Game} from './game';

const pos=new Vector3();
const pool:HTMLDivElement[]=[];
export function trackEnemies(g:Game){
  let count=0;
  const cam=g.camera;
  cam.updateMatrixWorld();
  if(g.settings.markers && g.state==='playing') for(const enemy of g.enemies){
    if(enemy.dead || !enemy.root.visible) continue;
    pos.copy(enemy.pos); pos.y+=enemy.height+.18;
    const distance=cam.position.distanceTo(pos);
    if(distance>68 || !g.col.los(cam.position,enemy.headP)) continue;
    pos.project(cam);
    if(Math.abs(pos.x)>1 || Math.abs(pos.y)>1 || Math.abs(pos.z)>1) continue;
    let tag=pool[count++];
    if(!tag){
      tag=document.createElement('div'); tag.className='foe';
      tag.innerHTML='<strong></strong><i></i><b></b>';
      document.body.appendChild(tag);pool.push(tag);
    }
    const warning=enemy.state==='windup';
    const near=distance<16 || Math.hypot(pos.x,pos.y)<.28;
    tag.hidden=false;
    tag.classList.toggle('warning',warning);
    tag.style.transform='translate3d('+((pos.x+1)*innerWidth/2)+'px,'+((1-pos.y)*innerHeight/2)+'px,0) translate(-50%,-100%)';
    tag.style.width=(near||warning?96:52)+'px';
    const label=warning?'! ATAQUE':near?(enemy.dummy?'TREINO':enemy.def.name):'';
    if(tag.children[0].textContent!==label)tag.children[0].textContent=label;
    tag.style.setProperty('--health',Math.max(0,enemy.hp/enemy.maxHp)*100+'%');
  }
  for(let i=count;i<pool.length;i++)pool[i].hidden=true;
}
