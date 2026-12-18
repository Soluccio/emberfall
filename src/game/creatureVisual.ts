import * as THREE from 'three';
import {cloneChar,gearPiece} from './assets';
import {hideLegacyEnemyHeadgear} from './enemyLooks';
import {finishAuthoredEnemy} from './enemyFinish';
import type {EnemyDef} from './data';

// The same body, equipment, variants and rig are used by the arena and the bestiary.
export function creatureScale(d:EnemyDef) {
  return {melee:1.28,ranged:1.25,rusher:1.32,shaman:1.26,storm:1.2,colossus:1.2}[d.kind];
}
export function creatureVisual(d:EnemyDef,_seed:number) {
  const hide=[...(d.hide||[]),...(d.kind==='colossus'?['2H_Sword']:d.kind==='storm'?['Spellbook','2H_Staff']:[])];
  const ch=cloneChar(d.model,d.height*creatureScale(d),d.tint,hide,d.glow,true);
  hideLegacyEnemyHeadgear(ch,d);
  const head=ch.bone('head'),chest=ch.bone('chest')||ch.bone('spine');
  for(const gp of d.gear||[]){
    const b=ch.bone(gp.bone), piece=gearPiece(gp.m,0xffffff);
    if(!b||!piece)continue;
    piece.scale.setScalar(gp.s||1);
    if(gp.rot)piece.rotation.set(...gp.rot);
    if(gp.pos)piece.position.set(...gp.pos);
    b.add(piece);
    piece.traverse(o=>{
      const m=o as THREE.Mesh<THREE.BufferGeometry,THREE.MeshToonMaterial>;
      if(m.isMesh)ch.mats.push(m.material);
    });
  }
  if(d.kind==='colossus'&&chest) {
    const core=new THREE.Mesh(new THREE.OctahedronGeometry(.2),new THREE.MeshBasicMaterial({color:0xffa040}));
    core.name='wcore';core.position.set(0,.1,.32);chest.add(core);
  }
  finishAuthoredEnemy(ch,d);
  return {ch,head,chest,hand:ch.bone('handslot.r')};
}
