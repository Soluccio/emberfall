import * as T from 'three';

// Folded vanes with bright ridges. All facets of a wing share a draw call.
type Point=[number,number,number];
function facets(){
 const xyz:number[]=[], rgb:number[]=[];
 return {
 tri(a:Point,b:Point,c:Point,k:number,l=k,m=k){
   xyz.push(...a,...b,...c);rgb.push(k,k,k,l,l,l,m,m,m);
 },
 build(){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));return g;
 }
 };
}
function plume(){
 const f=facets();
 for(let i=0;i<7;i++){
   const x=.08+i*.055,y=-.21+i*.073;
   const root:Point=[.025,y*.35,0], ridge:Point=[x+.24,y,.13];
   const tip:Point=[.49+i*.136,y*2.3+.11,.28],edge:Point=[x+.16,y+.115,.02];
   f.tri(root,ridge,tip,1,2,.55);f.tri(root,edge,ridge,.45,1,2);
   f.tri(edge,tip,ridge,1,3,4);
 }
 // Swept tail and flared mantle
 for(let i=0;i<3;i++){
   const tip:Point=[.13+i*.21,-.88+i*.23,.16];
   const mid:Point=[.13+i*.086,-.27,.14];
   f.tri([0,.08,0],mid,tip,.25,1.2,.3);
   f.tri([.38,-.04,0],mid,tip,.25,3,.65);
 }
 return f.build();
}
function crown(){
 const f=facets();
 for(let i=0;i<48;i++){
   const a=i*Math.PI/24,h=i%4===0?1.35:i%2===0?.76:.38;
   const p=(da:number,r:number,y:number):Point=>[Math.sin(a+da)*r,y,Math.cos(a+da)*r];
   const foot=p(0,.91,0),tip=p(.042,1.025,h),mid=p(0,.95,h*.45);
   for(const s of [-1,1]){
     const side=p(s*.049,1,h*.24);
     f.tri(foot,side,mid,.1,.55,2);f.tri(mid,side,tip,2,.3,1.6);
     f.tri(p(0,.73,0),p(s*.028,.97,0),foot,.1,1,2);
   }
   f.tri(p(-.066,1,0),p(.066,1,0),p(.066,1,.21),1,1,.05);
   f.tri(p(-.066,1,0),p(-.066,1,.21),p(.066,1,.21),1,.05,.05);
 }
 return f.build();
}
const wing=plume(),wave=crown(),mats=new Map<number,T.MeshBasicMaterial>();
export function wings(g:T.Group,color:number){
 if(!mats.has(color))mats.set(color,new T.MeshBasicMaterial({color,vertexColors:true,side:T.DoubleSide}));
 for(const s of [-1,1]){
   const w=new T.Mesh(wing,mats.get(color));w.scale.x=s;w.name='pluma';g.add(w);
 }
 g.scale.setScalar(.12);
}
export function fly(g:T.Object3D,age:number){
 g.scale.setScalar(Math.min(1,.12+age*7));
 for(const w of g.children)if(w.name==='pluma')w.rotation.z=w.scale.x*Math.sin(age*18)*.43;
}
export class Crowns{
 active:{mesh:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>,age:number,r:number}[]=[];
 cast(parent:T.Object3D,pos:T.Vector3,color:number,r:number){
   const mesh=new T.Mesh(wave,new T.MeshBasicMaterial({color,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}));
   mesh.position.copy(pos);mesh.position.y+=.08;parent.add(mesh);
   this.active.push({mesh,age:0,r});
 }
 update(dt:number,dim:boolean){
   for(let i=this.active.length-1;i>=0;i--){
     const e=this.active[i],m=e.mesh,t=Math.min(1,(e.age+=dt)/.76);
     if(t>=1){m.removeFromParent();m.material.dispose();this.active.splice(i,1);continue}
     const r=e.r*(1-(1-t)**3);
     m.scale.set(r,Math.sin(Math.PI*t)*1.7,r);m.rotation.y=t*.35;
     m.material.opacity=(dim?.32:.82)*(1-t*t);
   }
 }
}
