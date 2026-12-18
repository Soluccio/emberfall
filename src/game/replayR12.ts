// Optional replay layer: pure data, intentionally not applied to any live run.
import { ENEMIES } from './data';
import type { MapDef, Variant } from './maps';
import { R11HASH } from './proceduralR11';

export const waveBudget=(wave:Variant) => wave.reduce((o,[id,n])=>{
  const e=ENEMIES[id];
  return {size:o.size+n,points:o.points+n*(e.kind==='colossus'?5:1+e.tier*2),
    gold:o.gold+n*e.gold,elite:o.elite+(e.tier>0?n:0),colossus:o.colossus+(e.kind==='colossus'?n:0)};
},{size:0,points:0,gold:0,elite:0,colossus:0});

function seeded(seed:number,key:string) {
  let state=(seed^R11HASH(key))>>>0;
  return () => {
    state=(state+0x6D2B79F5)>>>0;
    let t=state;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

/**
 * Returns null for legacy saves and the tutorial opening, preserving the authored
 * random choice. Else use one authored recipe as count/gold/elite budget and draw
 * a legal exact-budget recipe from the roster already present in that same wave.
 */
export function replayWave(def:MapDef,index:number,runSeed:number|null):Variant|null {
  const variants=def.waves[index];
  if(runSeed===null||def.kind!=='arena'||!variants?.length||(def.id==='ash1'&&index===0))return null;
  const rng=seeded(runSeed,def.id+':r12-wave:'+index);
  const baseline=variants[Math.floor(rng()*variants.length)];
  const budget=waveBudget(baseline);
  const roster=[...new Set(variants.flatMap(v=>v.map(([id])=>id)))].sort();
  const pool:Array<{recipe:Variant;weight:number}>=[];
  const visit=(i:number,left:number,curr:Variant,weight:number)=>{
    if(i===roster.length){
      if(left)return;
      const b=waveBudget(curr);
      if(b.gold===budget.gold&&b.points===budget.points&&b.elite===budget.elite&&b.colossus<=budget.colossus)
        pool.push({recipe:curr,weight});
      return;
    }
    const id=roster[i],e=ENEMIES[id];
    const max=Math.min(left,e.tier>0?budget.elite:left,e.kind==='colossus'?budget.colossus:left);
    for(let n=0;n<=max;n++)visit(i+1,left-n,n?[...curr,[id,n]]:curr,weight*Math.pow(e.weight,n));
  };
  visit(0,budget.size,[],1);
  let pick=rng()*pool.reduce((sum,r)=>sum+r.weight,0);
  return (pool.find(x=>(pick-=x.weight)<0)?.recipe??baseline).map(([id,n])=>[id,n]);
}

export interface ArenaModifier {
  id:'eternal-embers'|'low-mist'|'dry-heat'|'storm-glare';
  label:string;
  fogDistance:number;
  hazardGlow:number;
  ambientTint:number;
}
const MODIFIERS:Readonly<Record<'ash'|'jade'|'storm',readonly ArenaModifier[]>>={
  ash:[
    {id:'eternal-embers',label:'Brasas Eternas',fogDistance:1,hazardGlow:1.14,ambientTint:0xffcfaf},
    {id:'dry-heat',label:'Calor Seco',fogDistance:1.06,hazardGlow:1,ambientTint:0xffddbb},
  ],
  jade:[
    {id:'low-mist',label:'Névoa Baixa',fogDistance:.92,hazardGlow:1.09,ambientTint:0xbadad0},
    {id:'dry-heat',label:'Véu de Seiva',fogDistance:1.05,hazardGlow:1,ambientTint:0xd0e7bd},
  ],
  storm:[
    {id:'storm-glare',label:'Clarão da Tempestade',fogDistance:1.04,hazardGlow:1.12,ambientTint:0xc6e8ff},
    {id:'low-mist',label:'Névoa de Estática',fogDistance:.94,hazardGlow:1.07,ambientTint:0xcad6ef},
  ]
};
export function arenaModifier(def:MapDef,runSeed:number|null):ArenaModifier|null {
  if(runSeed===null||def.kind!=='arena'||def.theme==='sanct'||def.id==='ash1')return null;
  const options=MODIFIERS[def.theme];
  const roll=seeded(runSeed,def.id+':r12-modifier')();
  return {...options[Math.floor(roll*options.length)]};
}
