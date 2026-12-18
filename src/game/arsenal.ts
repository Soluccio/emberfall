import * as THREE from 'three';
import {buildWeapon,updateCore} from './weaponModels';
import {creatureVisual} from './creatureVisual';
import type {EnemyDef} from './data';
import {ENEMIES,WEAPONS,EL_COLOR} from './data';

// A galeria usa o mesmo modelo, sem mãos, e mantém o equipamento da partida intacto.
export class Arsenal {
  private scene=new THREE.Scene();
  private camera=new THREE.PerspectiveCamera(34,1,.01,10);
  private stand=new THREE.Group();
  private rim=new THREE.DirectionalLight(0xffffff,2);
  private cache=new Map<string,ReturnType<typeof buildWeapon>>();
  private item?:ReturnType<typeof buildWeapon>;
  yaw=1.15; pitch=.18; zoom=1;
  constructor(){
    const key=new THREE.DirectionalLight(0xffedce,1.88);key.position.set(-3,5,3);
    this.rim.position.set(2,3,-4);
    this.scene.add(new THREE.HemisphereLight(0xfff0db,0x947f91,1.04),key,this.rim,this.stand);
  }
  private creatures=new Map<string,{root:THREE.Group,ch:ReturnType<typeof creatureVisual>['ch'],mix:THREE.AnimationMixer,size:number,radius:number}>();
  private creature?:NonNullable<ReturnType<typeof this.creatures.get>>;
  private lastTime?:number;
  private clipPaused=false;
  private creatureId='';
  private frame={left:0,top:0,width:0,height:0};
  setFrame(left:number,top:number,width:number,height:number){this.frame={left,top,width,height};}
  showCreature(id:string){
    const d=ENEMIES[id];
    let model=this.creatures.get(id);
    if(!model){
      const {ch}=creatureVisual(d,0),mix=new THREE.AnimationMixer(ch.root),root=new THREE.Group();
      root.add(ch.root);root.updateMatrixWorld(true);
      const bounds=new THREE.Box3();
      root.traverseVisible(o=>{if((o as THREE.Mesh).isMesh)bounds.expandByObject(o,true);});
      const size=bounds.getSize(new THREE.Vector3());
      ch.root.position.copy(bounds.getCenter(new THREE.Vector3())).negate();
      model={root,ch,mix,size:Math.max(1.05,size.x,size.y,size.z*.8),radius:size.length()*.5};
      this.creatures.set(id,model);
    }
    this.stand.clear();this.stand.add(model.root);this.stand.scale.setScalar(1/Math.max(1,model.size));
    this.creature=model;this.creatureId=id;this.item=undefined;this.rim.color.setHex(d.glow);
    this.resetView();this.playCreature('idle');
  }
  resetView(){
    this.yaw=this.creature?(ENEMIES[this.creatureId].model==='ForgeBoar'?.75:.28):1.15;
    this.pitch=this.creature ? .03 : .18;this.zoom=1;
  }
  playCreature(mode:'idle'|'move'|'attack'){
    const c=this.creature;if(!c)return;
    const d:EnemyDef=ENEMIES[this.creatureId];
    const name=mode==='move'?d.anim.run:mode==='attack'?(d.model==='ForgeBoar'?'Charge':d.anim.cast||d.anim.attack):d.anim.idle;
    const clip=c.ch.clips.get(name)||c.ch.clips.get(d.anim.idle);if(!clip)return;
    c.mix.stopAllAction();c.mix.clipAction(clip).reset().play();c.mix.update(0);
    this.clipPaused=false;this.lastTime=undefined;
  }
  pauseCreature(pause:boolean){this.clipPaused=pause;}
  show(id:string){
    if(ENEMIES[id]){this.showCreature(id);return}
    this.creature=undefined;this.lastTime=undefined;
    if(!WEAPONS[id])return;
    this.stand.clear();
    let item=this.cache.get(id);
    if(!item){
      item=buildWeapon(id,false);
      const bounds=new THREE.Box3();
      item.root.updateMatrixWorld(true);
      item.root.traverseVisible(o=>{
        if(o instanceof THREE.Mesh) bounds.expandByObject(o,true);
      });
      item.root.position.copy(bounds.getCenter(new THREE.Vector3())).negate();
      item.root.userData.size=bounds.getSize(new THREE.Vector3()).length();
      this.cache.set(id,item);
    }
    this.item=item; this.stand.add(item.root);
    this.stand.scale.setScalar(1/item.root.userData.size);
    this.rim.color.setHex(EL_COLOR[WEAPONS[id].el??'fire']);
    this.yaw=1.15;this.pitch=.18;this.zoom=1;
  }
  draw(renderer:THREE.WebGLRenderer | import("./software").SoftwareView,time:number){
    const item=this.item;
    if(this.creature&&!this.clipPaused)this.creature.mix.update(Math.max(0,Math.min(.06,time-(this.lastTime??time))));
    this.lastTime=time;
    const a=innerWidth/innerHeight;
    const c=this.camera;c.aspect=a;
    c.position.z=(this.creature?Math.max(.94/a,2.27):Math.max(1.45/a,2.46))/this.zoom;
    const f=this.frame,w=innerWidth,h=innerHeight;
    if(f.width>0&&f.height>0&&(f.height<h-1||f.width<w-1)){
      // Match the perspective center and framing to the clear space between controls.
      c.setViewOffset(w,h,(w-f.width)*.5-f.left,(h-f.height)*.5-f.top,w,h);
      const radius=this.creature ? this.creature.radius*this.stand.scale.x : .5;
      const tangent=Math.tan(THREE.MathUtils.degToRad(c.fov*.5))*.90*Math.min(f.width,f.height)/h;
      const fit=radius/Math.sin(Math.atan(tangent));
      c.position.z=Math.max(c.position.z,fit*1.16/this.zoom,fit);
      c.far=Math.max(10,c.position.z+3);
    }else{
      c.clearViewOffset();
      c.far=10;
    }
    c.updateProjectionMatrix();
    this.stand.rotation.set(this.pitch,this.yaw,0,'XYZ');
    if(item)updateCore(item,{f:0,e:0,p:0,rarity:0,charge:0,base:WEAPONS[item.id].el},time,true);
    renderer.setClearColor(0x141c21);renderer.clear();renderer.render(this.scene,c);
  }
}
