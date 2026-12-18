import * as T from 'three';
import { models, toToon } from './assets';
import { toon } from './decor';
import type { MapDef } from './maps';
import type { Collision } from './world';

export type SecretState = 0 | 1 | 2 | 3; // hidden, open, encounter, claimed
export const SECRET_REWARD = 60;
export const FORGE_RUNE = { x: 8.8, z: 13.15 };
export const SECRET_GUARD = { x: -3, z: 34, yaw: 2.60 };
export const SECRET_BOUNDS = { x0: -11.1, x1: 11.1, z0: 20.7, z1: 40.6 };
export const insideSecret = (p: { x: number; z: number }) => p.z >= SECRET_BOUNDS.z0 && p.z <= 42 && Math.abs(p.x) <= 12;
export const atForgeRune = (p: { x: number; y: number; z: number }) =>
  Math.hypot(p.x - FORGE_RUNE.x, p.z - FORGE_RUNE.z) <= 2.6 && Math.abs(p.y) < 2.2;
export const secretNext = (state: SecretState, event: 'open' | 'enter' | 'defeat'): SecretState =>
  event === 'open' && state === 0 ? 1 : event === 'enter' && state === 1 ? 2 : event === 'defeat' && state === 2 ? 3 : state;

export function extendSecretShop(def: MapDef) {
  const wall = (x: number, z: number, w: number, d: number, y1=6) => ({ x,z,w,d,y0:0,y1,style:'wall' as const });
  def.b = {...def.b,z1:42};
  def.blocks.push(
    wall(-4.0, 14.3, 22, 1.1), wall(13.0,14.3,4,1.1), // notch x=7..11
    wall(-13.5,28,3,27), wall(13.5,28,3,27),             // room sidewalls
    wall(5.05,17.9,4.2,6.1), wall(11.7,17.3,1.1,5.0),  // entrance jog
    wall(0,41.3,24,1.4),
    wall(-5.6,27.8,2.3,2.0,2.55), wall(4.8,32.4,2.1,3.9,2.1)
  );
  def.lights.push({x:0,y:4,z:30,c:0xff7434,i:92,d:24,flick:true},{x:7,y:3,z:21,c:0xc98249,i:46,d:14});
}
export function buildSecretShop(group: T.Group, col: Collision, anim: Array<(t:number,dt:number)=>void>) {
  const box=(name:string,w:number,h:number,d:number,x:number,y:number,z:number,color:number) => {
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),toon(color)); mesh.name=name; mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true; group.add(mesh); return mesh;
  };
  const gateBox = {x:9,z:14.3,w:4.02,d:1.12,y0:0,y1:6};
  col.add(gateBox);
  // Collision.add copies its argument. Keep the actual box for the one-way removal.
  const blocker=col.boxes[col.boxes.length-1];
  const door=box('ParedeFalsa',4.02,5.9,1.07,9,2.95,14.3,0x61544a);
  const rune=new T.Mesh(new T.TorusGeometry(.325,.052,5,6),toon(0xb98761,0xe47631,.6));
  rune.position.set(FORGE_RUNE.x,1.34,13.71); group.add(rune);
  const plinth=box('PlintoDoVigia',6.0,.20,3.8,0,.10,38.2,0x55483f);
  plinth.castShadow=false;
  const furnace=models.LargeFurnace?.scene.clone(true);
  if(furnace){
    furnace.name='FornalhaDaCâmara'; furnace.scale.setScalar(1.9); furnace.position.set(0,.20,39); furnace.rotation.y=Math.PI;
    furnace.traverse(o=>{if(o instanceof T.Mesh){o.material=toToon(o.material as T.Material);o.castShadow=true;}});
    group.add(furnace); col.add({x:0,z:39,w:3.15,d:2.75,y0:0,y1:5.4});
  }
  box('TravessaDaCamara',24,.4,6,0,6.2,24,0x3c312d);
  box('TravessaDaCamara',24,.4,5,0,6.2,36,0x3c312d);
  for(const side of [-1,1]){
    const x=side*11.70;
    for(const z of [23.4,30.9,37.2]){
      box('PilareteDeFerro',.32,5.3,.44,x,2.72,z,0x41383a);
      box('AroDoPilarete',.46,.2,.63,x,2.28,z,0xa36d43);
      box('TopoForjado',.58,.32,.72,x,5.13,z,0x956243);
      const flame=new T.Mesh(new T.IcosahedronGeometry(.19,0),toon(0xf4a64d,0xfd7328,1.55));
      flame.position.set(x-side*.27,2.62,z);group.add(flame);
      anim.push(t=>{flame.rotation.y=t*.52+z;flame.scale.setScalar(.93+Math.sin(t*7+z)*.095);});
    }
  }
  for(const [x,z] of [[8,22],[7.6,24.8],[6.3,27.6],[4.2,29.8],[-1.1,31.5]]){
    const tile=new T.Mesh(new T.BoxGeometry(.39,.026,.12),toon(0x5c3230,0xdb6e38,.44));
    tile.position.set(x,.024,z);tile.rotation.y=.5;group.add(tile);
  }
  let opened=false, shift=0;
  anim.push((t,dt)=>{
    if(opened){shift=Math.min(1,shift+dt*1.75);door.position.y=2.95+6.05*T.MathUtils.smoothstep(shift,0,1);if(shift===1)door.visible=false;}
    const m=rune.material as T.MeshToonMaterial;m.emissiveIntensity=opened?.22:.45+.16*Math.sin(t*2.4);
  });
  return { open(){ if(opened)return;opened=true;const i=col.boxes.indexOf(blocker);if(i>=0)col.boxes.splice(i,1); }, get opened(){return opened;} };
}
