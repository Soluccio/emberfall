// In-place finish for the authored r12 meshes. No meshes, textures or bones
// are added; attachment pivots and the locomotion/collision rig remain intact.
import * as THREE from 'three';
import type {CharInst} from './assets';
import type {EnemyDef} from './data';

type Scale = readonly [number,number,number];
type Finish = { name:string; scale?:Scale; tone?:number; power?:number; lift?:number };
const byRole:Partial<Record<EnemyDef['id'],readonly Finish[]>> = {
  guardiao:[
    {name:'R9GuardiaoMask',scale:[.96,1,1],tone:0xffefdb,power:.16},
    {name:'R9GuardiaoRoofArmor',scale:[1.065,.96,1.00],tone:0xeed0ad,power:.46},
    {name:'R9GuardiaoStandard',scale:[.81,1.07,.91],tone:0xffcfb4,power:.43},
    {name:'R9GuardiaoSleever',scale:[1.07,1.04,1.04],tone:0xf8dfc0,power:.4},
    {name:'R9GuardiaoSleevel',scale:[1.07,1.04,1.04],tone:0xf8dfc0,power:.4},
    {name:'R9ShieldOrnament',scale:[1.06,1.03,1.00],tone:0xffcf96,power:.52,lift:.045},
    {name:'R9BladeOrnament',tone:0xffdfb2,power:.46},
  ],
  sentinela:[
    {name:'R9SentinelaHat',scale:[.91,.965,.93],tone:0xc0f2f8,power:.49,lift:.024},
    {name:'R9SentinelaGear9',scale:[.92,1.023,.96],tone:0xd4e3ff,power:.38},
    {name:'R9SentinelaSleeveR',scale:[.94,1.03,.91],tone:0xcee2ff,power:.41},
    {name:'R9SentinelaSleeveL',scale:[.94,1.03,.91],tone:0xcee2ff,power:.41},
    {name:'R9CrossbowOrnament',scale:[.90,.93,.94],tone:0xcde4ff,power:.49,lift:.035},
  ],
  xama:[
    {name:'R9XamaTallHat',scale:[.965,.962,.972],tone:0xe8f5d1,power:.30},
    {name:'R9XamaRitual',tone:0xe4ffca,power:.38},
    {name:'R9StaffOrnament',tone:0xd9f4b2,power:.42},
  ],
  colosso:[
    {name:'R9ColossoPagoda',scale:[1.035,.98,1],tone:0xf0dfcd,power:.38},
    {name:'R9ColossoSleever',scale:[1.09,1.045,1],tone:0xe8d0bb,power:.33},
    {name:'R9ColossoSleevel',scale:[1.025,1.025,1],tone:0xe8d0bb,power:.33},
    {name:'R9AxeOrnament',tone:0xffd5ad,power:.34},
  ],
  vigia:[
    {name:'R9VigiaHalo',tone:0xffe1a6,power:.31,lift:.035},
    {name:'R9VigiaMantle9',scale:[.97,1.022,.98],tone:0xc9ebff,power:.36},
    {name:'R9OrbStaffOrnament',tone:0xcaf3ff,power:.33},
  ],
};
const white=new THREE.Color(0xffffff);
export function finishAuthoredEnemy(c:CharInst,d:EnemyDef){
  if(c.root.userData.enemyVisualFinish==='r12.1')return;
  const finish=byRole[d.id];
  if(!finish)return; // Corredor de Cinzas already reads clearly: no changes.
  c.root.userData.enemyVisualFinish='r12.1';
  for(const {name,scale,tone,power=0,lift=0} of finish){
    const n=c.root.getObjectByName(name);
    if(!n)continue;
    if(scale)n.scale.multiply(new THREE.Vector3(...scale));
    if(tone===undefined)continue;
    const bias=white.clone().lerp(new THREE.Color(tone),power);
    n.traverse(o=>{
      if(!(o instanceof THREE.Mesh)||!(o.material instanceof THREE.MeshToonMaterial))return;
      const mat=o.material;
      if(mat.emissiveIntensity>1.4&&mat.emissive.getHex()!==0)return;
      mat.color.multiply(bias);
      // A tiny diffuse lift, not an extra glow layer or replacement texture.
      mat.color.lerp(white,lift);
      if(mat.map)o.userData.previewPalette=true;
    });
  }
}
