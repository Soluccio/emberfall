// Dados estáticos do jogo: armas, melhorias, inimigos, regiões, configurações e salvamento.
export type El = 'fire' | 'elec' | 'poison';
export const EL_COLOR: Record<El, number> = { fire: 0xf07837, elec: 0x68c6db, poison: 0x87af52 };
export const EL_CSS: Record<El, string> = { fire: '#F07837', elec: '#68C6DB', poison: '#87AF52' };
export const EL_NAME: Record<El, string> = { fire: 'Fogo', elec: 'Eletricidade', poison: 'Veneno' };

export const RARITY = [
  { name: 'Comum', css: '#cfc8b0', dmg: 1, mag: 1, rel: 1, el: 1 },
  { name: 'Raro', css: '#68C6DB', dmg: 1.15, mag: 1.2, rel: 0.95, el: 1.25 },
  { name: 'Épico', css: '#d08cff', dmg: 1.3, mag: 1.4, rel: 0.82, el: 1.6 },
  { name: 'Lendário', css: '#F2B84B', dmg: 1.5, mag: 1.6, rel: 0.7, el: 2 },
];
// raridade épica usa um tom ametista apenas como identificador textual; a forma (pips) comunica o nível sem depender da cor

export interface WeaponDef {
  id: string; name: string; type: string; desc: string;
  dmg: number; pellets: number; spread: number; ads: number; mag: number; reserve: number;
  rate: number; reload: number; auto: boolean; el: El | null; elChance: number;
  range: number; falloff?: [number, number, number];
  proj?: { speed: number; grav: number; aoe: number; aoeDmg: number; life: number };
  kick: number; pitch: number; yaw: number; bloom: number;
  price: number; perk: string; perkDesc: string; unlock: number; adsZoom: number;
}
export const WEAPONS: Record<string, WeaponDef> = {
  brasa: { id: 'brasa', name: 'Brasa', type: 'Pistola alquímica', desc: 'Versátil e precisa. A brasa no cano acende alvos.',
    dmg: 24, pellets: 1, spread: 1.1, ads: 0.15, mag: 12, reserve: 96, rate: 4.6, reload: 1.35, auto: false, el: 'fire', elChance: 0.18, range: 90,
    kick: 0.05, pitch: 0.9, yaw: 0.25, bloom: 0.2, price: 90, perk: 'Fênix', perkDesc: 'A cada 4º disparo, o impacto detona em chamas.', unlock: 0, adsZoom: 0.82 },
  estilhaco: { id: 'estilhaco', name: 'Estilhaço', type: 'Escopeta de cristais', desc: 'Oito fragmentos. Devastadora a curta distância.',
    dmg: 8, pellets: 8, spread: 5.2, ads: 3.8, mag: 6, reserve: 42, rate: 1.35, reload: 2.2, auto: false, el: 'elec', elChance: 0.08, range: 40, falloff: [5, 20, 0.18],
    kick: 0.16, pitch: 4.6, yaw: 0.8, bloom: 0, price: 130, perk: 'Prisma', perkDesc: 'Fragmentos atravessam o primeiro inimigo.', unlock: 0, adsZoom: 0.9 },
  vespa: { id: 'vespa', name: 'Vespa', type: 'Automática de ferrão', desc: 'Cadência altíssima. Cada acerto acumula efeitos elementais.',
    dmg: 7, pellets: 1, spread: 2.2, ads: 1.2, mag: 40, reserve: 280, rate: 13, reload: 1.8, auto: true, el: null, elChance: 0.16, range: 70,
    kick: 0.03, pitch: 0.55, yaw: 0.35, bloom: 0.38, price: 120, perk: 'Ricochete', perkDesc: '25% dos disparos ricocheteiam para outro inimigo.', unlock: 70, adsZoom: 0.85 },
  condutor: { id: 'condutor', name: 'Condutor', type: 'Rifle elétrico', desc: 'Tiro de precisão. Críticos liberam descargas entre inimigos.',
    dmg: 64, pellets: 1, spread: 0.5, ads: 0, mag: 6, reserve: 42, rate: 1.8, reload: 2.3, auto: false, el: 'elec', elChance: 0.5, range: 200,
    kick: 0.1, pitch: 2.2, yaw: 0.2, bloom: 0, price: 170, perk: 'Pararraios', perkDesc: 'Os disparos atravessam todos os inimigos na linha.', unlock: 120, adsZoom: 0.5 },
  solpartido: { id: 'solpartido', name: 'Sol Partido', type: 'Lançador de sóis', desc: 'Projétil explosivo, lento e visível. Dano em área.',
    dmg: 50, pellets: 1, spread: 0.6, ads: 0.2, mag: 3, reserve: 18, rate: 1.1, reload: 2.7, auto: false, el: 'fire', elChance: 0.6, range: 120,
    proj: { speed: 36, grav: 5, aoe: 4.4, aoeDmg: 75, life: 4 },
    kick: 0.22, pitch: 3.4, yaw: 0.5, bloom: 0, price: 190, perk: 'Corona', perkDesc: 'Explosões deixam chamas no chão por 4s.', unlock: 180, adsZoom: 0.85 },
  presa: { id: 'presa', name: 'Presa de Jade', type: 'Arma de veneno', desc: 'Presas rápidas. Cada acerto envenena.',
    dmg: 14, pellets: 1, spread: 1.7, ads: 0.6, mag: 18, reserve: 126, rate: 6.8, reload: 1.7, auto: true, el: 'poison', elChance: 1, range: 100,
    proj: { speed: 75, grav: 0, aoe: 0, aoeDmg: 0, life: 1.6 },
    kick: 0.045, pitch: 0.8, yaw: 0.4, bloom: 0.2, price: 150, perk: 'Praga', perkDesc: 'Ao morrer, o veneno se espalha aos vizinhos.', unlock: 120, adsZoom: 0.85 },
};
Object.assign(WEAPONS,{
 lira:{...WEAPONS.brasa,id:'lira',name:'Lira da Tempestade',type:'Harpa elétrica · Q Raio',desc:'Sustente o disparo para encadear notas. Q fulmina até quatro alvos à frente.',el:'elec',dmg:15,mag:22,reserve:154,rate:7,auto:true,elChance:.22,kick:.025,pitch:.42,bloom:.09,perk:'Acorde',perkDesc:'Cada acerto encadeia um raio para outro alvo.'},
 dalia:{...WEAPONS.estilhaco,id:'dalia',name:'Dália de Jade',type:'Flor venenosa · F Seiva',desc:'Leque de cinco espinhos. F drena vida ao redor.',el:'poison',dmg:12,pellets:5,mag:9,reserve:72,rate:1.85,reload:1.75,elChance:.27,kick:.085,pitch:1.8,falloff:[12,34,.35],perk:'Pétalas gêmeas',perkDesc:'Lança mais dois espinhos por disparo.'}
} satisfies Record<string,WeaponDef>);
export const WEAPON_IDS = Object.keys(WEAPONS);

export type Cat = 'arsenal' | 'elementos' | 'sobrevivencia';
export interface Mods {
  maxHp: number; maxShield: number; shieldRegen: boolean; magMul: number; reloadMul: number; critMul: number; spreadMul: number;
  echo: number; killRefund: number; fireSpread: boolean; chain: number; chainFire: boolean; poisonMax: number; poisonDmg: number;
  reactMul: number; reactCd: number; burnBlast: boolean; convergence: number; dashCharges: number; dashCd: number; cdMul: number;
  encounterHeal: number; coreRadius: number; coreSplit: boolean; pulseShock: boolean; shieldPulse: boolean; lifesteal: number;
  dmgMul: number; goldMul: number; elMul: number; shockPoison: boolean; ammoPick: number; pelletBonus: number;
}
export const newMods = (): Mods => ({
  maxHp: 100, maxShield: 0, shieldRegen: false, magMul: 1, reloadMul: 1, critMul: 2, spreadMul: 1, echo: 0, killRefund: 0, fireSpread: false,
  chain: 0, chainFire: false, poisonMax: 5, poisonDmg: 1, reactMul: 1, reactCd: 1, burnBlast: false, convergence: 0, dashCharges: 1, dashCd: 1.85,
  cdMul: 1, encounterHeal: 0, coreRadius: 1, coreSplit: false, pulseShock: false, shieldPulse: false, lifesteal: 0, dmgMul: 1, goldMul: 1, elMul: 1,
  shockPoison: false, ammoPick: 1, pelletBonus: 0,
});
export interface UpgradeDef { id: string; name: string; cat: Cat; rarity: number; desc: string; behavior: boolean; glyph: string; el?: El; apply: (m: Mods) => void; max?: number }
export const UPGRADES: UpgradeDef[] = [
  { id: 'ignicao', name: 'Rastro de Mercúrio', cat: 'arsenal', rarity: 1, glyph: 'dash', behavior: true,
    desc: 'Após um dash, o próximo disparo aplica o elemento da arma com certeza.', apply: () => {} },
  { id: 'refluxo', name: 'Segundo Fôlego', cat: 'sobrevivencia', rarity: 1, glyph: 'heart', behavior: true,
    desc: 'A cada 3 abates em série, recupere 8 de vida. Mantenha até 3,5 s entre abates.', apply: () => {} },
  { id: 'bolsa', name: 'Bolsa de Munição', cat: 'arsenal', rarity: 0, glyph: 'ammo', behavior: false, desc: 'Carregadores +30% e reserva maior.', apply: m => { m.magMul += 0.3; m.ammoPick += 0.25; }, max: 3 },
  { id: 'gatilho', name: 'Gatilho de Latão', cat: 'arsenal', rarity: 0, glyph: 'gear', behavior: false, desc: 'Recarga 25% mais rápida.', apply: m => { m.reloadMul *= 0.75; }, max: 3 },
  { id: 'olho', name: 'Olho do Ferreiro', cat: 'arsenal', rarity: 1, glyph: 'eye', behavior: false, desc: 'Dano crítico +0,6x.', apply: m => { m.critMul += 0.6; }, max: 3 },
  { id: 'mira', name: 'Mira de Cristal', cat: 'arsenal', rarity: 0, glyph: 'cross', behavior: false, desc: 'Dispersão -30%. Dano +6%.', apply: m => { m.spreadMul *= 0.7; m.dmgMul += 0.06; }, max: 3 },
  { id: 'eco', name: 'Disparo Eco', cat: 'arsenal', rarity: 2, glyph: 'echo', behavior: true, desc: '22% de chance de cada tiro disparar um projétil extra de eco.', apply: m => { m.echo += 0.22; m.pelletBonus += 1; }, max: 2 },
  { id: 'reciclada', name: 'Munição Reciclada', cat: 'arsenal', rarity: 1, glyph: 'ammo', behavior: true, desc: 'Cada abate devolve 14% do carregador.', apply: m => { m.killRefund += 0.14; }, max: 3 },
  { id: 'brasaviva', name: 'Brasa Viva', cat: 'elementos', rarity: 0, glyph: 'fire', el: 'fire', behavior: true, desc: 'Inimigos em chamas espalham queimadura aos vizinhos ao morrer.', apply: m => { m.fireSpread = true; } },
  { id: 'cadeia', name: 'Cadeia Voltaica', cat: 'elementos', rarity: 1, glyph: 'bolt', el: 'elec', behavior: true, desc: 'Críticos e cargas liberam descarga em +2 inimigos próximos.', apply: m => { m.chain += 2; }, max: 3 },
  { id: 'veneno', name: 'Veneno Concentrado', cat: 'elementos', rarity: 0, glyph: 'drop', el: 'poison', behavior: false, desc: 'Máx. de acúmulos tóxicos +3. Dano tóxico +30%.', apply: m => { m.poisonMax += 3; m.poisonDmg += 0.3; }, max: 2 },
  { id: 'catalisador', name: 'Catalisador', cat: 'elementos', rarity: 2, glyph: 'flask', behavior: true, desc: 'Reações elementais +60% de dano e recarregam na metade do tempo.', apply: m => { m.reactMul += 0.6; m.reactCd *= 0.5; } },
  { id: 'pira', name: 'Pira Funerária', cat: 'elementos', rarity: 1, glyph: 'fire', el: 'fire', behavior: true, desc: 'Inimigos que morrem queimando explodem.', apply: m => { m.burnBlast = true; } },
  { id: 'convergencia', name: 'Convergência', cat: 'elementos', rarity: 2, glyph: 'tri', behavior: true, desc: '+25% de dano em alvos com 2 elementos; +50% com 3.', apply: m => { m.convergence += 0.25; }, max: 2 },
  { id: 'faisca', name: 'Faísca Tóxica', cat: 'elementos', rarity: 2, glyph: 'bolt', el: 'elec', behavior: true, desc: 'Descargas aplicam fogo em alvos envenenados (dispara Combustão).', apply: m => { m.chainFire = true; m.chain = Math.max(m.chain, 2); } },
  { id: 'seiva', name: 'Seiva Condutiva', cat: 'elementos', rarity: 1, glyph: 'drop', el: 'poison', behavior: true, desc: 'Eletricidade em alvos envenenados causa +40% de dano.', apply: m => { m.shockPoison = true; } },
  { id: 'coracao', name: 'Coração de Pedra', cat: 'sobrevivencia', rarity: 0, glyph: 'heart', behavior: false, desc: 'Vida máxima +25 e cura imediata.', apply: m => { m.maxHp += 25; }, max: 4 },
  { id: 'egide', name: 'Égide de Bronze', cat: 'sobrevivencia', rarity: 1, glyph: 'shield', behavior: true, desc: 'Escudo +30 que regenera fora de combate.', apply: m => { m.maxShield += 30; m.shieldRegen = true; }, max: 3 },
  { id: 'passo', name: 'Passo Duplo', cat: 'sobrevivencia', rarity: 1, glyph: 'dash', behavior: true, desc: '+1 carga de dash e recarga mais curta.', apply: m => { m.dashCharges += 1; m.dashCd *= 0.85; }, max: 2 },
  { id: 'sede', name: 'Sede da Forja', cat: 'sobrevivencia', rarity: 0, glyph: 'gear', behavior: false, desc: 'Habilidades recarregam 25% mais rápido.', apply: m => { m.cdMul *= 0.75; }, max: 2 },
  { id: 'bencao', name: 'Bênção da Brasa', cat: 'sobrevivencia', rarity: 0, glyph: 'heart', el: 'fire', behavior: true, desc: 'Recupera 25% da vida ao concluir um encontro.', apply: m => { m.encounterHeal += 0.25; }, max: 2 },
  { id: 'nucleo', name: 'Núcleo Fragmentado', cat: 'sobrevivencia', rarity: 2, glyph: 'core', behavior: true, desc: 'Núcleo Instável +35% de raio e se parte em 3 mini-núcleos.', apply: m => { m.coreRadius += 0.35; m.coreSplit = true; } },
  { id: 'retumbante', name: 'Pulso Retumbante', cat: 'sobrevivencia', rarity: 1, glyph: 'pulse', behavior: true, desc: 'Pulso de Forja causa dano e aplica carga elétrica.', apply: m => { m.pulseShock = true; } },
  { id: 'vinganca', name: 'Vingança das Cinzas', cat: 'sobrevivencia', rarity: 2, glyph: 'shield', el: 'fire', behavior: true, desc: 'Quando o escudo quebra, libera um Pulso automático (10s).', apply: m => { m.shieldPulse = true; m.maxShield += 15; } },
  { id: 'sangue', name: 'Sede de Brasa', cat: 'sobrevivencia', rarity: 1, glyph: 'heart', el: 'fire', behavior: true, desc: 'Abater inimigos em chamas cura 5 de vida.', apply: m => { m.lifesteal += 5; }, max: 2 },
  { id: 'aetherion', name: 'Fragmento de Aetherion', cat: 'elementos', rarity: 3, glyph: 'core', behavior: true, desc: 'Todos os elementos +60% de chance de aplicação e +20% de dano.', apply: m => { m.elMul += 0.6; m.dmgMul += 0.2; } },
  {id:'mare',name:'Maré de Cinzas',cat:'sobrevivencia',rarity:1,glyph:'core',behavior:true,desc:'Cada abate comum reduz a espera de Q e F em 0,65 s.',apply:()=>{},max:1},
  {id:'seda',name:'Passo de Seda',cat:'arsenal',rarity:1,glyph:'gear',behavior:true,desc:'O dash transfere até 3 munições da reserva para a arma ativa.',apply:()=>{},max:1},
  {id:'polen',name:'Pólen Negro',cat:'elementos',rarity:1,glyph:'core',behavior:true,desc:'Habilidades causam 35% mais dano em inimigos envenenados.',apply:()=>{},max:1},
  {id:'aurora',name:'Primeira Luz',cat:'arsenal',rarity:2,glyph:'echo',behavior:true,desc:'O primeiro disparo de um carregador cheio causa 50% mais dano.',apply:()=>{},max:1},
  { id: 'forjador', name: 'Marteloforja', cat: 'arsenal', rarity: 3, glyph: 'gear', behavior: true, desc: 'Dano +25%, recarga -20%, Habilidades -20%.', apply: m => { m.dmgMul += 0.25; m.reloadMul *= 0.8; m.cdMul *= 0.8; } },
];

// ------- Meta-progressão -------
export interface MetaDef { id: string; name: string; desc: string; max: number; cost: (lvl: number) => number }
export const META: MetaDef[] = [
  { id: 'vigor', name: 'Vigor das Cinzas', desc: '+10 de vida máxima por nível', max: 5, cost: l => 25 + l * 20 },
  { id: 'tempera', name: 'Têmpera', desc: '+4% de dano por nível', max: 5, cost: l => 35 + l * 25 },
  { id: 'fortuna', name: 'Fortuna do Errante', desc: '+30 de ouro inicial por nível', max: 4, cost: l => 20 + l * 15 },
  { id: 'chamas', name: 'Chama Persistente', desc: '+8% de chance de elementos por nível', max: 4, cost: l => 30 + l * 20 },
];

// ------- Inimigos -------
export interface EnemyDef {
  id: string; name: string; model: string; height: number; hp: number; speed: number; radius: number; dmg: number; gold: number;
  kind: 'melee' | 'ranged' | 'rusher' | 'shaman' | 'colossus' | 'storm'; tint: number; glow: number; weight: number;
  anim: { idle: string; walk: string; run: string; attack: string; hit: string; death: string; spawn: string; cast?: string; aim?: string };
  hitFrac: number; windup: number; recover: number; range: number; gear?: Array<{ m: string; bone: string; s?: number; rot?: [number, number, number]; pos?: [number, number, number] }>;
  hide?: string[]; float?: number; armor?: number; el?: El; tier: number;
}
export const ENEMIES: Record<string, EnemyDef> = {
  guardiao: { id: 'guardiao', name: 'Guardião', model: 'SkWarrior', height: 1.95, hp: 95, speed: 4.4, radius: 0.5, dmg: 17, gold: 6, kind: 'melee', tint: 0xd9b48a, glow: 0xf07837, weight: 3, tier: 0,
    anim: { idle: 'Idle_Combat', walk: 'Walking_A', run: 'Running_B', attack: '1H_Melee_Attack_Slice_Diagonal', hit: 'Hit_A', death: 'Death_A', spawn: 'Spawn_Ground' },
    hitFrac: 0.45, windup: 0.62, recover: 0.9, range: 2.3, gear: [{ m: 'sk_blade', bone: 'handslot.r', s: 1, rot: [0, 0, 0] }, { m: 'sk_shield', bone: 'handslot.l', s: 1, rot: [0, 0, 0] }] },
  sentinela: { id: 'sentinela', name: 'Sentinela', model: 'SkRogue', height: 1.9, hp: 62, speed: 4.0, radius: 0.45, dmg: 14, gold: 8, kind: 'ranged', tint: 0xc8c1a0, glow: 0xf07837, weight: 2, tier: 0,
    anim: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: '2H_Ranged_Shoot', hit: 'Hit_A', death: 'Death_B', spawn: 'Spawn_Ground', aim: '2H_Ranged_Aiming' },
    hitFrac: 0.3, windup: 0.95, recover: 1.1, range: 22, gear: [{ m: 'sk_crossbow', bone: 'handslot.r', s: 1, pos: [-0.28, 0, 0], rot: [0, Math.PI / 2, 0] }] },
  corredor: { id: 'corredor', name: 'Corredor de Cinzas', model: 'ForgeBoar', height: 1.7, hp: 48, speed: 8.4, radius: 0.42, dmg: 15, gold: 5, kind: 'rusher', tint: 0xd8c8a8, glow: 0xff7a1a, weight: 3, tier: 0,
    anim: { idle: 'Idle', walk: 'Walking_A', run: 'Running_C', attack: 'Unarmed_Melee_Attack_Punch_A', hit: 'Hit_A', death: 'Death_A', spawn: 'Spawn_Air', cast: 'Taunt' },
    hitFrac: 0.4, windup: 0.8, recover: 1.3, range: 13 },
  xama: { id: 'xama', name: 'Xamã de Jade', model: 'SkMage', height: 2.0, hp: 78, speed: 3.6, radius: 0.45, dmg: 12, gold: 10, kind: 'shaman', tint: 0xb8e89a, glow: 0x6aff7a, weight: 2, tier: 1, el: 'poison',
    anim: { idle: 'Idle', walk: 'Walking_A', run: 'Walking_A', attack: 'Spellcast_Shoot', hit: 'Hit_A', death: 'Death_A', spawn: 'Spawn_Ground', cast: 'Spellcast_Raise' },
    hitFrac: 0.4, windup: 0.9, recover: 1.0, range: 20, gear: [{ m: 'sk_staff', bone: 'handslot.r', s: 1.2 }] },
  colosso: { id: 'colosso', name: 'Colosso', model: 'Knight', height: 3.5, hp: 440, speed: 2.7, radius: 0.95, dmg: 34, gold: 26, kind: 'colossus', tint: 0xffb060, glow: 0xff5a00, weight: 1, tier: 1, armor: 0.55,
    anim: { idle: '2H_Melee_Idle', walk: 'Walking_B', run: 'Walking_B', attack: '2H_Melee_Attack_Slice', hit: 'Hit_A', death: 'Death_A', spawn: 'Block' },
    hitFrac: 0.5, windup: 1.2, recover: 1.5, range: 3.8, hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', 'Knight_Cape'], gear: [{ m: 'axe2', bone: 'handslot.r', s: 1.5 }] },
  braseiro: { id: 'braseiro', name: 'Braseiro Vivo', model: 'SkeletonQ', height: 1.7, hp: 70, speed: 4.8, radius: 0.45, dmg: 16, gold: 7, kind: 'melee', tint: 0xe8a070, glow: 0xff5a1f, weight: 2, tier: 0, el: 'fire',
    anim: { idle: 'SkeletonArmature|Skeleton_Idle', walk: 'SkeletonArmature|Skeleton_Running', run: 'SkeletonArmature|Skeleton_Running', attack: 'SkeletonArmature|Skeleton_Attack', hit: 'SkeletonArmature|Skeleton_Idle', death: 'SkeletonArmature|Skeleton_Death', spawn: 'SkeletonArmature|Skeleton_Spawn' },
    hitFrac: 0.45, windup: 0.55, recover: 0.9, range: 2.2 },
  pantaneiro: { id: 'pantaneiro', name: 'Slime do Pântano', model: 'SlimeQ', height: 1.3, hp: 58, speed: 8.0, radius: 0.42, dmg: 14, gold: 7, kind: 'rusher', tint: 0x8ab070, glow: 0x87af52, weight: 2, tier: 1, el: 'poison',
    anim: { idle: 'Armature|Slime_Idle', walk: 'Armature|Slime_Walk', run: 'Armature|Slime_Walk', attack: 'Armature|Slime_Attack', hit: 'Armature|Slime_Idle', death: 'Armature|Slime_Death', spawn: 'Armature|Slime_Idle', cast: 'Armature|Slime_Attack' },
    hitFrac: 0.4, windup: 0.85, recover: 1.3, range: 13 },
  pararraios: { id: 'pararraios', name: 'Para-raios', model: 'SkMage', height: 2.05, hp: 66, speed: 3.8, radius: 0.45, dmg: 15, gold: 9, kind: 'ranged', tint: 0x9fe4ff, glow: 0x38c8ff, weight: 2, tier: 2, el: 'elec',
    anim: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: 'Spellcast_Shoot', hit: 'Hit_A', death: 'Death_B', spawn: 'Spawn_Ground', aim: 'Spellcast_Long' },
    hitFrac: 0.4, windup: 1.0, recover: 1.1, range: 22, gear: [{ m: 'sk_staff', bone: 'handslot.r', s: 1.2 }] },
  vigia: { id: 'vigia', name: 'Morcego da Tempestade', model: 'BatQ', height: 1.6, hp: 84, speed: 3.4, radius: 0.45, dmg: 20, gold: 14, kind: 'storm', tint: 0x9fd8e8, glow: 0x68c6db, weight: 2, tier: 2, float: 1.0, el: 'elec',
    anim: { idle: 'BatArmature|Bat_Flying', walk: 'BatArmature|Bat_Flying', run: 'BatArmature|Bat_Flying', attack: 'BatArmature|Bat_Attack', hit: 'BatArmature|Bat_Hit', death: 'BatArmature|Bat_Death', spawn: 'BatArmature|Bat_Flying', cast: 'BatArmature|Bat_Attack2' },
    hitFrac: 0.5, windup: 1.4, recover: 1.2, range: 24 },
};

// ------- Regiões -------
export interface Theme {
  id: 'sanct' | 'ash' | 'jade' | 'storm'; name: string; fog: number; fogNear: number; fogFar: number; sun: number; sunI: number; hemiSky: number; hemiGround: number; hemiI: number;
  floor: [string, string, string]; wall: [string, string, string]; tintProp: number; accent: number; sky: [string, string, string]; ambient: string;
}
export const THEMES: Record<string, Theme> = {
  sanct: { id: 'sanct', name: 'Santuário das Brasas', fog: 0x2b2a26, fogNear: 25, fogFar: 150, sun: 0xffd9a0, sunI: 2.0, hemiSky: 0x9fc4d8, hemiGround: 0x765840, hemiI: 1.28,
    floor: ['#6b6a5e', '#57564c', '#8b8a78'], wall: ['#5c5b50', '#3f3e37', '#8a8570'], tintProp: 0xffffff, accent: 0xf07837, sky: ['#15212a', '#527b93', '#d4a867'], ambient: 'sanct' },
  ash: { id: 'ash', name: 'Templo das Cinzas', fog: 0x6a4a3a, fogNear: 30, fogFar: 170, sun: 0xffb36b, sunI: 2.3, hemiSky: 0xbad8ef, hemiGround: 0x815449, hemiI: 1.38,
    floor: ['#5d5249', '#463d36', '#7c6a58'], wall: ['#4f4540', '#2f2a27', '#8a7358'], tintProp: 0xffdebc, accent: 0xf07837, sky: ['#2a1c1e', '#cc6642', '#f2a45c'], ambient: 'ash' },
  jade: { id: 'jade', name: 'Jardins de Jade', fog: 0x6b8a78, fogNear: 22, fogFar: 130, sun: 0xeaf5c8, sunI: 2.0, hemiSky: 0xb6e0c8, hemiGround: 0x2e4a30, hemiI: 1.15,
    floor: ['#5f6b57', '#47523f', '#7e8f6a'], wall: ['#54604f', '#323c30', '#8fa07a'], tintProp: 0xb8d8a0, accent: 0x87af52, sky: ['#17302e', '#4d8574', '#d5ecc0'], ambient: 'jade' },
  storm: { id: 'storm', name: 'Citadela da Tempestade', fog: 0x25353f, fogNear: 20, fogFar: 120, sun: 0xa8d4ff, sunI: 1.5, hemiSky: 0x7aa4c0, hemiGround: 0x354755, hemiI: 1.38,
    floor: ['#3d464d', '#2b3238', '#5a6872'], wall: ['#38424a', '#232a30', '#6c8694'], tintProp: 0x9ab4c8, accent: 0x68c6db, sky: ['#0a1218', '#233845', '#6c95aa'], ambient: 'storm' },
};

// ------- Configurações e salvamento -------
export interface Settings {
  sens: number; padSens: number; fov: number; invertY: boolean; bob: boolean; shake: number; dmgNumbers: boolean;
  adaptive: boolean; quality: 'low' | 'med' | 'high'; renderScale: number; shadows: boolean; particles: number;
  volMaster: number; volMusic: number; volSfx: number; hudScale: number; reduceFlash: boolean; reduceMotion: boolean; markers: boolean; deadzone: number;
}
export const defaultSettings = (): Settings => ({
  sens: 1, padSens: 1, fov: 85, invertY: false, bob: true, shake: 0.6, dmgNumbers: true, adaptive: false, quality: 'med', renderScale: 1, shadows: true, particles: 1,
  volMaster: 0.7, volMusic: 0.5, volSfx: 0.8, hudScale: 1, reduceFlash: false, reduceMotion: false, markers: true, deadzone: 0.15,
});
export interface RoomSnapshot {
  secretForge?: 0 | 1 | 2 | 3;
  cleared: boolean; portal: number[]; opened: string[]; arenas: number;
  oracles?:boolean;
  stands: {x:number; z:number; weapon:import('./game').WeaponInst; price:number}[];
  drops: {pos:number[]; kind:'ammo'|'hp'|'gold'; val:number}[];
  shop: import('./store').Choice[]; healed: number;
  stats: {shots:number; hits:number; gold:number; reactions:number};
  reward: import('./store').UIState['reward'];
}
export interface RunSave {
  room?: RoomSnapshot;
  cycle?: number; victory?: boolean; r11seed?: number | null;
  stage: number; hp: number; shield: number; gold: number; time: number; kills: number; damage: number; ups: string[];
  weapons: Array<{ id: string; rarity: number; el: El | null; lvl: number; mag: number; reserve: number } | null>; cur: number; essenceRun: number;
}
export interface Save {
  essence: number; meta: Record<string, number>; unlocked: string[]; records: { bestTime: number; bestKills: number; runs: number; wins: number; deepest: number; totalKills: number };
  run: RunSave | null; settings: Settings; tutorialDone: boolean;
}
const previewParams = new URLSearchParams(location.search);
const preview = /^(?:online|local|[a-f0-9]{32})$/.test(previewParams.get('coop') || '') || previewParams.get('treino')==='vigia';
const KEY = 'emberfall.save.v1';
export const defaultSave = (): Save => ({ essence: 0, meta: {}, unlocked: ['brasa', 'estilhaco'], records: { bestTime: 0, bestKills: 0, runs: 0, wins: 0, deepest: 0, totalKills: 0 }, run: null, settings: defaultSettings(), tutorialDone: false });
export function loadSave(): Save {
  try {
    if (preview) return defaultSave();
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const s: Save = JSON.parse(raw); const d = defaultSave();
    const r = s.run;
    if(r?.r11seed!=null && (!Number.isInteger(r.r11seed)||r.r11seed<0||r.r11seed>0xffffffff)) r.r11seed=null;
    if (r && ((r.cycle!==undefined && (!Number.isSafeInteger(r.cycle)||r.cycle<0)) || (r.victory && (r.stage!==STAGES.length-1||!Number.isFinite(r.essenceRun))) || !Number.isInteger(r.stage) || !STAGES[r.stage] || !(r.hp > 0) ||
      ![r.hp,r.shield,r.gold,r.time,r.damage,r.kills].every(Number.isFinite) ||
      !Array.isArray(r.weapons) || r.weapons.length !== 2 || !r.weapons[r.cur] ||
      !r.weapons.every(w=>!w || (WEAPON_IDS.includes(w.id) && RARITY[w.rarity] && [w.mag,w.reserve,w.lvl].every(Number.isFinite))) ||
      !Array.isArray(r.ups) || !r.ups.every(x=>typeof x==='string' && /^[^:]+:[1-9]\d?$/.test(x)) ||
      (r.room && (![r.room.stands,r.room.shop,r.room.opened,r.room.drops,r.room.portal].every(Array.isArray)
        || !r.room.stands.every(a=>WEAPON_IDS.includes(a.weapon.id) && RARITY[a.weapon.rarity]))))) s.run=null;
    return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) }, records: { ...d.records, ...(s.records || {}) } };
  } catch { return defaultSave(); }
}
export function writeSave(s: Save) { if (preview) return; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { window.dispatchEvent(new Event('emberfall-storage-error')); } }

// ------- Sequência de fases -------
export const STAGES = [
  'sanct', 'ash1', 'ash2', 'ashshop', 'ashboss', 'ashrec', 'jade1', 'jade2', 'jadeshop', 'jadeboss', 'jaderec', 'storm1', 'storm2', 'stormshop', 'stormboss',
] as const;
export type StageId = typeof STAGES[number];
export const STAGE_LABEL: Record<string, string> = {
  sanct: 'Santuário Inicial', ash1: 'Muralha do Sol', ash2: 'Coração da Fundição', ashshop: 'Acampamento do Ferreiro', ashrec: 'Sala de Recuperação', ashboss: 'Kargan, o Forjador',
  jade1: 'Jardim em Níveis', jade2: 'Santuário das Pontes', jadeshop: 'Acampamento do Ferreiro', jaderec: 'Sala de Recuperação', jadeboss: 'Vyra, a Serpente de Jade',
  forja: 'Forja das Comportas (teste)',
  storm1: 'Ponte Fortificada', storm2: 'Câmara de Máquinas', stormshop: 'Acampamento do Ferreiro', stormrec: 'Sala de Recuperação', stormboss: 'Aetherion, o Núcleo Partido',
};
export const REGION_OF = (id: string) => id === 'sanct' ? 'sanct' : id.startsWith('ash') || id === 'forja' ? 'ash' : id.startsWith('jade') ? 'jade' : 'storm';
