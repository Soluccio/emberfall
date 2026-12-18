import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { models, toonGradient, type CharInst } from './assets';
import type { EnemyDef } from './data';

type Bone = 'head' | 'chest' | 'spine' | 'hips' | 'lowerleg.l' | 'lowerleg.r';
type Kind = EnemyDef['kind'] | 'paladin';
type Finish = 'base' | 'trim' | 'cloth' | 'glow';
type Piece = { bone: Bone; finish: Finish; geo: THREE.BufferGeometry };
type Vec = [number, number, number];
const cache = new Map<string, Piece[]>();
export function enemyLookSeed(id: string, x: number, z: number) {
  let h = 0x811c9dc5;
  for (const c of id + ':' + Math.round(x * 4) + ':' + Math.round(z * 4)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

function makePieces(kind: Kind, variant: number): Piece[] {
  const key = kind + ':' + variant;
  const existing = cache.get(key);
  if (existing) return existing;
  const buckets = new Map<string, { bone: Bone; finish: Finish; pieces: THREE.BufferGeometry[] }>();
  const join = (bone: Bone, finish: Finish, g: THREE.BufferGeometry, p: Vec, s: Vec, r: Vec) => {
    const bucketKey = bone + ':' + finish;
    let b = buckets.get(bucketKey);
    if (!b) { b = { bone, finish, pieces: [] }; buckets.set(bucketKey, b); }
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    flat.scale(...s).rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]).translate(...p);
    // Negative-axis mirroring preserves normals but flips winding; restoring
    // the winding keeps left plates/shapes solid with FrontSide materials.
    if (s[0]*s[1]*s[2] < 0) {
      for(const attribute of Object.values(flat.attributes)){
        const size = attribute.itemSize, array = attribute.array;
        for(let i=0;i<array.length;i+=size*3)
          for(let j=0;j<size;j++){const a=i+size+j,b=i+size*2+j,v=array[a];array[a]=array[b];array[b]=v;}
      }
    }
    b.pieces.push(flat);
  };
  const plate = (b: Bone, f: Finish, p: Vec, s: Vec, r: Vec = [0, 0, 0]) =>
    join(b, f, new THREE.BoxGeometry(1, 1, 1), p, s, r);
  const gem = (b: Bone, f: Finish, p: Vec, s: Vec, r: Vec = [0, 0, 0]) =>
    join(b, f, new THREE.OctahedronGeometry(1), p, s, r);
  const spike = (b: Bone, f: Finish, p: Vec, s: Vec, r: Vec = [0, 0, 0]) =>
    join(b, f, new THREE.ConeGeometry(1, 1, 5), p, s, r);
  const ring = (b: Bone, f: Finish, p: Vec, s: Vec, edges: number, r: Vec = [0, 0, 0]) =>
    join(b, f, new THREE.TorusGeometry(1, .075, 4, edges), p, s, r);
  // Beveled panels, thick molded shells and curved horns form actual volume,
  // not flat decals. Buffers are batched per bone + finish for combat waves.
  const panel = (b: Bone, f: Finish, path: Array<[number, number]>, depth: number, bevel: number, p: Vec, s: Vec = [1,1,1], r: Vec = [0,0,0]) => {
    const shape = new THREE.Shape();
    path.forEach(([x,y],i)=>i ? shape.lineTo(x,y) : shape.moveTo(x,y)); shape.closePath();
    join(b,f,new THREE.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2}),p,s,r);
  };
  const shell = (b: Bone, f:Finish, p:Vec, s:Vec, rings: Array<[number,number]>, r: Vec=[0,0,0]) =>
    join(b,f,new THREE.LatheGeometry(rings.map(([radius,y])=>new THREE.Vector2(radius,y)),12),p,s,r);
  const bead = (b:Bone,f:Finish,p:Vec,s:Vec,r:Vec=[0,0,0]) =>
    join(b,f,new THREE.SphereGeometry(1,8,5),p,s,r);
  const horn = (b:Bone,f:Finish, points:Vec[], sizes:number[]) => {
    const curve = new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));
    const frames = curve.computeFrenetFrames(7,false), positions:number[]=[],uv:number[]=[],indices:number[]=[];
    for(let i=0;i<=7;i++){
      const t=i/7,p=curve.getPointAt(t), k=t*(sizes.length-1), lo=Math.min(Math.floor(k),sizes.length-2);
      const radius=THREE.MathUtils.lerp(sizes[lo],sizes[lo+1],k-lo);
      for(let j=0;j<=6;j++){
        const a=j*Math.PI/3,v=p.clone().addScaledVector(frames.normals[i],Math.cos(a)*radius).addScaledVector(frames.binormals[i],Math.sin(a)*radius);
        positions.push(v.x,v.y,v.z);uv.push(t,j/6);
        if(i&&j){const n=i*7+j;indices.push(n-8,n-7,n-1,n-7,n,n-1);}
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    join(b,f,g,[0,0,0],[1,1,1],[0,0,0]);
  };
  const side = variant === 1 ? -1 : 1;
  if (kind === 'melee' || kind === 'paladin') {
    const ally = kind === 'paladin';
    // Rounded cast-metal torso. Large shoulder forms are layered so their
    // profile stays legible at the camera's normal combat distance.
    const cuirass:Array<[number,number]>=[[-.34,.07],[-.25,.21],[0,.24],[.25,.21],[.34,.07],[.27,-.20],[0,-.35],[-.27,-.20]];
    panel('chest','trim',cuirass,.062,.024,[0,-.04,.313]);
    panel('chest','base',cuirass,.072,.048,[0,-.04,.345],[.91,.91,1]);
    for (const sign of [-1,1]) {
      const x=sign*.44;
      bead('chest','base',[x,.095,.004],[ally?.24:.32,.23,.345],[0,sign*.16,sign*-.26]);
      const shoulder:Array<[number,number]>=[[-.15,-.05],[-.13,.115],[.07,.16],[.19,.05],[.17,-.08],[.024,-.14]];
      panel('chest','trim',shoulder,.05,.022,[x,.08,.235],[sign,1,1],[0,sign*.16,sign*-.17]);
      panel('chest','base',shoulder,.055,.029,[x,.09,.277],[sign*.83,.78,1],[0,sign*.16,sign*-.17]);
      for(let i=0;i<3;i++) bead('chest','trim',[x+sign*(i*.082-.082),.11-.04*Math.abs(i-1),.338],[.033,.033,.023]);
    }
    if(ally){
      // Mask casing wraps to the back. The front inset is sculpted separately
      // with a dark brow and two deeply recessed eye slits.
      shell('head','base',[0,.17,-.02],[.54,1,.55],[[0,-.1],[.55,-.08],[.84,.02],[.99,.21],[1,.46],[.94,.61],[.65,.75],[.30,.80],[0,.81]]);
      const mask:Array<[number,number]>=[[-.40,.55],[-.25,.67],[.25,.67],[.40,.55],[.36,.25],[.26,.06],[0,-.02],[-.26,.06],[-.36,.25]];
      panel('head','trim',mask,.072,.032,[0,.115,.401]);
      panel('head','base',mask,.07,.032,[0,.105,.456],[.87,.83,1]);
      for(const sign of [-1,1]){
        const visor:Array<[number,number]>=[[-.145,-.045],[-.11,.04],[.135,.026],[.14,-.023],[.055,-.055]];
        panel('head','cloth',visor,.018,.012,[sign*.175,.544,.543],[sign,1,1]);
        panel('head','glow',visor,.011,.008,[sign*.172,.544,.562],[sign*.76,.42,1]);
        for(let i=0;i<2;i++) bead('head','trim',[sign*(.295+.025*i),.417+.086*i,.549],[.03,.028,.02]);
      }
      const center:Array<[number,number]>=[[-.105,.16],[0,.23],[.105,.16],[.128,-.05],[0,-.17],[-.128,-.05]];
      panel('head','trim',center,.027,.018,[0,.20,.537],[.82,.92,.89]);
      for(let i=-1;i<=1;i++) plate('head','base',[i*.053,.278,.584],[.023,.092,.023],[0,0,i*.13]);
      const crest:Array<[number,number]>=[[-.07,0],[-.105,.16],[0,.32],[.105,.16],[.07,0]];
      panel('head','trim',crest,.085,.027,[0,.85,-.07],[1,1.02,1],[0,Math.PI/2,0]);
      panel('head','cloth',crest,.066,.025,[0,.94,-.07],[1,.83,1],[0,Math.PI/2,0]);
    }else{
      // Elmo solar. A copa e a viseira envolvem o crânio até a nuca.
      shell('head','base',[0,.04,0],[.45,1,.43],[[0,-.06],[.65,-.045],[.86,.07],[.96,.37],[1,.54],[.89,.68],[.54,.78],[0,.82]]);
      shell('head','trim',[0,0,0],[.46,1,.45],[[.93,.48],[1,.51],[1,.55],[.93,.57]]);
      const guard:Array<[number,number]>=[[.023,.305],[.345,.37],[.32,.135],[.12,-.01],[.04,.027]];
      for(const sign of [-1,1]){
        panel('head','trim',guard,.064,.013,[0,.034,.398],[sign,1,1],[0,sign*.52,0]);
        panel('head','base',guard,.067,.01,[sign*.022,.055,.427],[sign*.87,.84,1],[0,sign*.52,0]);
        panel('head','glow',[[.028,.444],[.303,.493],[.276,.42],[.076,.37]],.022,.007,[0,0,.46],[sign,1,1],[0,sign*.44,0]);
        horn('head','trim',[[sign*.354,.49,-.05],[sign*.487,.53,-.14],[sign*.562,.734,-.21],[sign*.541,.84,-.30]],[.105,.079,.044,.004]);
      }
      panel('head','trim',[[0,.68],[.063,.55],[.022,.14],[0,.09],[-.022,.14],[-.063,.55]],.052,.009,[0,0,.421]);
      const crest:Array<[number,number]>=[[-.23,-.094],[-.17,.177],[.068,.32],[.44,.265],[.64,.045],[.34,.145],[.15,.134],[.07,-.07]];
      panel('head','cloth',crest,.105,.022,[-.052,.743,.01],[1,variant===2?1.13:1,1],[0,Math.PI/2,0]);
      panel('head','trim',[[0,.086],[-.075,.174],[-.064,.054],[0,0],[.064,.054],[.075,.174]],.051,.008,[0,.706,.218]);
      for(const sign of [-1,1]){
        for(let j=0;j<2;j++)panel('head','trim',[[0,.055],[.013,.068],[.014,-.037],[0,-.047]],.012,.003,
          [sign*(.105+j*.055),.223+j*.018,.472-j*.031],[sign,1,1],[0,sign*.52,-sign*.15]);
      }
      shell('head','trim',[0,.77,0],[.18,1,.20],[[.8,-.046],[1,0],[.85,.05],[0,.08]]);
    }
    const sigil:Array<[number,number]>=[[-.09,-.1],[-.145,.037],[0,.17],[.145,.037],[.09,-.1],[0,-.14]];
    panel('chest','trim',sigil,.038,.018,[0,-.075,.427]);
    panel('chest','glow',sigil,.023,.01,[0,-.066,.48],[.56,.62,1]);
    if(ally){
      const skirt:Array<[number,number]>=[[-.28,.05],[.28,.05],[.265,-.39],[0,-.50],[-.265,-.39]];
      panel('hips','trim',skirt,.027,.016,[0,-.016,.277],[1,1.15,1]);
      panel('hips','cloth',skirt,.03,.019,[0,-.016,.32],[.86,1.04,1]);
      for(const sign of [-1,1]){
        panel('hips','base',[[0,.03],[.18,.02],[.19,-.27],[.08,-.37],[-.04,-.31]],.044,.025,[sign*.285,.035,.128],[sign,1,1],[0,sign*.50,sign*.10]);
      }
    }
  } else if (kind === 'ranged') {
    // Capuz do falcoeiro. A lente assimétrica encaixa na órbita de bronze.
    shell('head','cloth',[0,.04,-.075],[.48,1,.46],[[0,-.07],[.93,-.02],[1,.07],[.90,.31],[.97,.52],[.84,.67],[.36,.83],[0,.91]]);
    const opening:Array<[number,number]>=[[-.37,.40],[-.27,.58],[0,.715],[.27,.58],[.37,.40],[.285,.146],[0,.026],[-.285,.146]];
    panel('head','trim',opening,.124,.018,[0,.008,.221]);
    panel('head','base',opening,.115,.027,[0,.024,.257],[.925,.92,1]);
    ring('head','trim',[side*.157,.425,.411],[.125,.125,.21],16);
    bead('head','glow',[side*.157,.425,.422],[.099,.099,.054]);
    panel('head','glow',[[0,-.026],[.163,.017],[.155,-.032],[.044,-.06]],.015,.004,[-side*.081,.443,.402],[-side,1,1]);
    for(const sign of [-1,1]){
      panel('head','cloth',[[0,.25],[.287,.322],[.248,.135],[0,-.017]],.095,.017,[0,.015,.359],[sign,1,1],[0,sign*.42,0]);
      panel('head','trim',[[0,.29],[.29,.37],[.23,.311],[0,.23]],.02,.005,[0,0,.465],[sign,1,1],[0,sign*.42,0]);
    }
    horn('head','trim',[[0,.32,.387],[0,.295,.508],[0,.195,.561],[0,.11,.536]],[.083,.065,.033,.002]);
    for(let i=0;i<2;i++)panel('head',i?'trim':'cloth',[[0,0],[.04,.32],[.15,.48],[.12,.23],[.05,.08]],.04,.009,
      [side*(.292+.071*i),.49,-.14],[side,1-.2*i,1],[-.5,0,-side*(.2+i*.26)]);
    shell('chest','cloth',[0,.099,0],[.402,1,.403],[[.55,-.155],[.94,-.093],[1,.018],[.83,.098],[.55,.126]]);
    const quiver:Array<[number,number]>=[[-.16,-.395],[.16,-.395],[.213,.27],[.13,.38],[-.17,.35],[-.205,.25]];
    panel('chest','cloth',quiver,.18,.045,[side*.10,-.095,-.53],[1,1,1],[0,0,side*.61]);
    for(const y of [-.33,.13]) panel('chest','base',[[-.22,-.058],[.22,-.058],[.22,.058],[-.22,.058]],.20,.012,[side*.10-side*y*.47,-.095+y,-.555],[1,1,1],[0,0,side*.61]);
    for(let i=0;i<4;i++){
      const x=-side*(.175+i*.081),y=.27+i*.055;
      plate('chest','trim',[x,y,-.451],[.032,.44,.032],[0,0,side*.29]);
      panel('chest',i===3?'glow':'base',[[0,.10],[.095,.030],[.084,-.06],[0,-.14]],.025,.011,[x-side*.055,y+.189,-.461],[side,.78,1],[0,0,side*.25]);
    }
    const harness:Array<[number,number]>=[[-.34,-.14],[-.25,-.219],[.347,.053],[.278,.169],[.151,.14],[-.142,-.035]];
    panel('chest','trim',harness,.038,.017,[0,-.104,.335],[side,1,1]);
    panel('chest','cloth',harness,.047,.016,[0,-.104,.365],[side*.87,.76,1]);
    for(let i=0;i<5;i++) bead('chest','trim',[side*(i*.101-.202),-.211+i*.056,.424],[.027,.027,.02]);
    panel('chest','base',[[0,.184],[.20,.07],[.17,-.12],[0,-.15],[-.14,-.07],[-.165,.081]],.09,.047,[-side*.40,.078,.134],[1,1,1],[.02,side*.26,side*.12]);
  } else if (kind === 'rusher') {
    // Máscara de chacal, com maxilar longo e orelhas recortadas.
    shell('head','base',[0,0,-.024],[.42,1,.425],[[0,-.04],[.67,.003],[.96,.23],[1,.41],[.72,.575],[0,.65]]);
    for(const sign of [-1,1]){
      const ear:Array<[number,number]>=[[.08,.46],[.40,.924],[.384,.582],[.29,.384]];
      panel('head','trim',ear,.135,.023,[0,0,-.072],[sign,1,1],[-.19,0,0]);
      panel('head','cloth',ear,.06,.013,[sign*.055,.096,.021],[sign*.79,.82,1],[-.19,0,0]);
      panel('head','cloth',[[0,.40],[.137,.594],[.371,.503],[.436,.228],[.232,.079],[.067,.132]],.124,.026,[0,.01,.296],[sign,1,1],[0,sign*.58,0]);
      panel('head','base',[[.032,.38],[.36,.474],[.26,.291],[.096,.277]],.056,.01,[0,0,.449],[sign,1,1],[0,sign*.58,0]);
      panel('head','glow',[[.07,.362],[.29,.418],[.225,.344],[.111,.314]],.02,.006,[0,0,.513],[sign,1,1],[0,sign*.58,0]);
      horn('head','trim',[[sign*.146,.18,.524],[sign*.153,.05,.57],[sign*.127,-.065,.538]],[.049,.032,.002]);
      bead('chest','base',[sign*.265,.092,-.219],[.248,.18,.27],[0,0,sign*.25]);
    }
    shell('head','trim',[0,.17,.326],[.225,1,.146],[[0,-.11],[1,0],[.92,.127],[.54,.299],[0,.32]],[Math.PI/2,0,0]);
    panel('head','base',[[-.099,.041],[.099,.041],[.073,-.025],[0,-.062],[-.073,-.025]],.053,.016,[0,.19,.618]);
    panel('chest','cloth',[[-.30,.089],[-.21,.13],[.22,-.08],[.17,-.22],[-.24,-.045]],.043,.025,[0,-.085,.342],[side,1,1]);
    for(let i=0;i<3;i++) bead('chest','trim',[side*(.122*i-.159),-.1-.056*i,.422],[.03,.03,.029]);
  } else if (kind === 'shaman') {
    // Máscara ritual, com ramificações de jade no lugar do velho chapéu.
    shell('head','base',[0,0,-.04],[.422,1,.427],[[0,-.04],[.65,0],[1,.34],[.91,.56],[.58,.73],[0,.81]]);
    const jade:Array<[number,number]>=[[0,-.046],[.299,.151],[.431,.498],[.206,.615],[0,.82],[-.206,.615],[-.431,.498],[-.299,.151]];
    panel('head','trim',jade,.156,.017,[0,0,.232]);
    panel('head','base',jade,.094,.019,[0,.034,.33],[.894,.864,1]);
    for(const sign of [-1,1]){
      panel('head','trim',[[.024,.125],[.176,.223],[.199,.184],[.073,.076]],.012,.006,[0,0,.457],[sign,1,1]);
      horn('head','cloth',[[sign*.275,.51,.055],[sign*.46,.728,.045],[sign*.55,.976,-.1],[sign*.445,1.207,-.14]],[.133,.10,.051,.002]);
      horn('head','trim',[[sign*.443,.697,.03],[sign*.662,.797,-.024],[sign*.805,.978,-.099]],[.073,.046,.003]);
      panel('head','glow',[[.051,.41],[.284,.498],[.247,.386],[.099,.353]],.022,.011,[0,0,.457],[sign,1,1]);
      panel('head','cloth',[[.082,.105],[.189,.173],[.363,.353],[.274,.131],[.172,.059]],.044,.009,[0,0,.421],[sign,1,1]);
    }
    panel('head','trim',[[0,.79],[.064,.542],[0,.175],[-.064,.542]],.067,.011,[0,0,.446]);
    gem('chest', 'trim', [0, -.18, .38], [.14, .22, .094]);
    gem('chest', 'glow', [0, -.16, .46], [.077, .123, .052]);
    if (variant === 2) ring('chest', 'trim', [0, -.15, .454], [.27, .27, .15], 6);
  } else if (kind === 'colossus') {
    // Quarry-carved pauldrons; the gap between the front bars leaves the weak core visible.
    for (const sign of [-1, 1]) {
      gem('chest', 'base', [sign * .52, .1, .0], [.37, .33, .39], [0, 0, sign * -.19]);
      gem('chest', 'trim', [sign * .47, .095, .285], [.22, .16, .17], [0, 0, sign * -.19]);
      plate('chest', 'trim', [sign * .26, -.11, .362], [.083, .54, .08], [0, 0, sign * -.22]);
      if (variant !== 1 || sign === side) spike('chest', 'base', [sign * .58, .36, -.08], [.23, .50, .22], [0, 0, -sign * .47]);
    }
    shell('head','base',[0,0,0],[.504,1,.51],[[0,-.045],[.79,-.028],[.965,.112],[1,.625],[.90,.799],[.52,.928],[0,.978]]);
    shell('head','trim',[0,0,0],[.51,1,.52],[[.928,.685],[1,.721],[.973,.763],[.846,.788]]);
    for(const sign of [-1,1]){
      panel('head','base',[[.045,.613],[.321,.705],[.272,.586],[.075,.517]],.023,.009,[0,0,.542],[sign,1,1],[0,sign*.40,0]);
      panel('head','trim',[[.11,.387],[.352,.47],[.422,.229],[.163,.082]],.071,.018,[0,0,.451],[sign,1,1],[0,sign*.476,0]);
    }
  } else if (kind === 'storm') {
    shell('head','base',[0,0,-.04],[.404,1,.45],[[0,0],[.39,.065],[.87,.261],[1,.54],[.86,.7],[.34,.81],[0,.842]]);
    ring('head','trim',[0,.64,-.33],[.65,.65,.4],24);
    for(const sign of [-1,1]){
      panel('head','cloth',[[0,.11],[.223,.309],[.391,.455],[.25,.098],[0,-.079]],.092,.016,[0,0,.334],[sign,1,1],[0,sign*.4,0]);
    }
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI / 4 + (variant === 1 ? Math.PI / 6 : 0);
      const p: Vec = [Math.cos(a) * .65, .67 + Math.sin(a) * .66, -.36];
      gem('head', i % 3 === 1 ? 'glow' : 'trim', p, [.102, i % 2 ? .19 : .145, .075], [0, 0, a - Math.PI / 2]);
    }
    gem('head', 'base', [0, .39, .464], [.40, .29, .15]);
    gem('head', 'glow', [0, .44, .608], [.12, .174, .05]);
    for (const sign of [-1, 1])
      gem('chest', 'trim', [sign * .38, .03, -.17], [.14, .38, .115], [0, 0, -sign * .35]);
  }
  // Integre as malhas esculpidas aos lotes por junta e acabamento.
  if(kind!=='paladin'){
    for(const bone of ['head','chest','hips','lowerleg.l','lowerleg.r'] as const){
      if(bone==='head' && (kind==='melee'||kind==='ranged'||kind==='rusher'||kind==='shaman'))continue;
      const group=models.Orders.scene.getObjectByName(kind+'_'+(bone.startsWith('lowerleg')?'greave':bone));
      if(!group) throw Error('Armadura ausente: '+kind+'_'+bone);
      group.traverse(mesh=>{
        if(!(mesh instanceof THREE.Mesh))return;
        const geo=mesh.geometry.clone();
        if(!geo.attributes.uv)geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
        join(bone,mesh.material.name as Finish,geo,[0,0,0],[1,1,1],[0,0,0]);
      });
    }
  }
  const merged: Piece[] = [];
  for (const { bone, finish, pieces } of buckets.values()) {
    const geo = mergeGeometries(pieces);
    for (const p of pieces) p.dispose();
    if (geo) merged.push({ bone, finish, geo });
  }
  cache.set(key, merged);
  return merged;
}

function applyLook(c:CharInst,kind:Kind,variant:number,colors:number[]){
  const finishes: Finish[] = ['base', 'trim', 'cloth', 'glow'];
  const materials = new Map(finishes.map((f, i) => {
    const mat = new THREE.MeshToonMaterial({
      color: colors[i], gradientMap: toonGradient,
      emissive: f === 'glow' ? colors[i] : 0, emissiveIntensity: f === 'glow' ? (kind === 'paladin' ? .92 : 1.6) : 0,
    });
    return [f, mat] as const;
  }));
  c.mats.push(...materials.values());
  for (const { bone, finish, geo } of makePieces(kind, variant)) {
    const joint = c.bone(bone);
    if (!joint) continue;
    const mesh = new THREE.Mesh(geo, materials.get(finish)!);
    if(kind==='melee' && bone==='hips')mesh.scale.set(.94,.86,.92);
    mesh.name = 'enemy-armor-' + bone + '-' + finish;
    mesh.castShadow = finish !== 'glow';
    joint.add(mesh);
  }
  // Retain the base texture's detail but color the cloth and unmodified metal.
  c.root.traverse(o => {
    const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
    if (!m.isMesh || !m.visible || !m.material.isMeshToonMaterial || m.name.startsWith('enemy-armor-')) return;
    if (/(Cape|Cloak|Hood)/.test(m.name)) m.material.color.setHex(colors[2]);
    else if (/_(Helmet|Hat)$/.test(m.name)) m.material.color.setHex(colors[0]);
  });
}

const oldHeadgear:Partial<Record<EnemyDef['kind'], string[]>> = {
  shaman:['Skeleton_Mage_Hat'],
  colossus:['Knight_Helmet'],
  melee:['Skeleton_Warrior_Helmet'],
  ranged:['Skeleton_Rogue_Hood'],
};

/** The r12 GLBs keep the original face. Only hide superseded headgear. */
export function hideLegacyEnemyHeadgear(c: CharInst, d: EnemyDef) {
  if (d.model === 'ForgeBoar') return;
  for(const name of oldHeadgear[d.kind]??[]){const n=c.root.getObjectByName(name);if(n)n.visible=false;}
}

/** Both colorways share a sculpt; no changes to the avatar rig or its clips. */
export function dressExpeditionKnight(c:CharInst,colorway:'ember'|'azure'='azure') {
  for(const name of ['Knight_Helmet','Knight_Head','2H_Sword']){
    const n=c.root.getObjectByName(name);if(n)n.visible=false;
  }
  applyLook(c,'paladin',0,colorway==='azure'?[0x273e50,0xb9d5d7,0x3f5473,0x92e8ef]:[0x512e35,0xd4a75d,0x843834,0xffbc61]);
}
