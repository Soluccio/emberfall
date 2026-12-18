import * as T from 'three';

// Rasterizador reduzido para QA sem GPU. Reutiliza malhas, ossos, câmeras e o HUD da campanha.
export class SoftwareView {
  shadowMap={enabled:false,type:0};autoClear=false;toneMapping=0;toneMappingExposure=1;
  private ctx:CanvasRenderingContext2D;
  private frame!:ImageData;
  private pixels!:Uint32Array;
  private depth!:Float32Array;
  private ratio=1;
  private background=new T.Color(0x795649);
  private overlay=false;
  private coords=new Float32Array(0);
  private poly=new Float64Array(12);
  private frustum=new T.Frustum();
  constructor(private canvas:HTMLCanvasElement){
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw Error('WebGL e Canvas 2D indisponíveis');
    this.ctx=ctx;
    canvas.dataset.renderer='cpu';
  }
  setClearColor(color:number){this.background.set(color)}
  setPixelRatio(){}
  getPixelRatio(){return this.ratio}
  setSize(w:number,h:number){
    this.ratio=Math.min(1,512/w,342/h);
    this.canvas.width=Math.max(1,Math.round(w*this.ratio));
    this.canvas.height=Math.max(1,Math.round(h*this.ratio));
    this.frame=this.ctx.createImageData(this.canvas.width,this.canvas.height);
    this.pixels=new Uint32Array(this.frame.data.buffer);
    this.depth=new Float32Array(this.pixels.length);
  }
  clear(){this.overlay=false;this.depth.fill(0)}
  clearDepth(){this.overlay=true;this.depth.fill(0)}
  private triangle(x:number,y:number,z:number,X:number,Y:number,Z:number,u:number,v:number,w:number,color:number){
    const W=this.frame.width,H=this.frame.height;
    const left=Math.max(0,Math.ceil(Math.min(x,X,u))),right=Math.min(W-1,Math.floor(Math.max(x,X,u)));
    const top=Math.max(0,Math.ceil(Math.min(y,Y,v))),bottom=Math.min(H-1,Math.floor(Math.max(y,Y,v)));
    if(left>right||top>bottom)return;
    const a=X-x,b=Y-y,c=u-x,d=v-y,det=a*d-b*c;
    if(Math.abs(det)<.05)return;
    const inc=d/det,step=-b/det;
    for(let j=top;j<=bottom;j++){
      let s=((left-x)*d-(j-y)*c)/det,t=((j-y)*a-(left-x)*b)/det;
      for(let i=left,k=j*W+left;i<=right;i++,k++,s+=inc,t+=step){
        if(s< -1e-7||t< -1e-7||s+t>1.0000001)continue;
        const q=z+s*(Z-z)+t*(w-z);
        if(q>this.depth[k]){this.depth[k]=q;this.pixels[k]=color}
      }
    }
  }
  // A malha original continua intacta para o WebGL, colisões e animações.
  private levels=new WeakMap<T.BufferGeometry,T.BufferGeometry>();
  private reduced(source:T.BufferGeometry){
    const cached=this.levels.get(source);
    if(cached)return cached;
    const a=source.attributes.position,idx=source.index;
    if(!source.boundingBox)source.computeBoundingBox();
    const box=source.boundingBox!,size=box.getSize(new T.Vector3());
    const scale=28/Math.max(size.x,size.y,size.z,1e-6);
    const cells=new Map<number,number>(),mapping=new Uint32Array(a.count);
    const xyz:number[]=[],indices:number[]=[],weights:number[]=[];
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
      const key=Math.round((x-box.min.x)*scale)+32*Math.round((y-box.min.y)*scale)+1024*Math.round((z-box.min.z)*scale);
      let n=cells.get(key);
      if(n===undefined){n=cells.size;cells.set(key,n);xyz.push(0,0,0);weights.push(0)}
      mapping[i]=n;xyz[3*n]+=x;xyz[3*n+1]+=y;xyz[3*n+2]+=z;weights[n]++;
    }
    for(let i=0;i<xyz.length;i++)xyz[i]/=weights[Math.floor(i/3)];
    for(let i=0;i<(idx?.count??a.count);i+=3){
      const x=mapping[idx?idx.getX(i):i],y=mapping[idx?idx.getX(i+1):i+1],z=mapping[idx?idx.getX(i+2):i+2];
      if(x!==y && y!==z && x!==z)indices.push(x,y,z);
    }
    const result=indices.length>9?new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(xyz,3)).setIndex(indices):source;
    this.levels.set(source,result);
    return result;
  }
  // The CPU preview samples each authored atlas piece once instead of assigning beige.
  private atlasPixels=new WeakMap<T.Texture,ImageData|null>();
  private pieceColors=new WeakMap<T.BufferGeometry,WeakMap<T.Texture,T.Color|null>>();
  private palette(g:T.BufferGeometry,t:T.Texture){
    let cache=this.pieceColors.get(g);
    if(!cache){cache=new WeakMap();this.pieceColors.set(g,cache);}
    if(cache.has(t))return cache.get(t);
    let img=this.atlasPixels.get(t);
    if(img===undefined){
      img=null;
      try{
        const source=t.image as (CanvasImageSource & {width:number;height:number})|undefined;
        if(source?.width&&source.height){
          const temp=document.createElement('canvas'); temp.width=source.width;temp.height=source.height;
          const ctx=temp.getContext('2d',{willReadFrequently:true});
          if(ctx){ctx.drawImage(source,0,0);img=ctx.getImageData(0,0,temp.width,temp.height);}
        }
      }catch{/* Some image formats cannot be drawn into CPU Canvas. */}
      this.atlasPixels.set(t,img);
    }
    const uv=g.getAttribute('uv');
    if(!img||!uv?.count){cache.set(t,null);return null;}
    if(t.matrixAutoUpdate)t.updateMatrix();
    const p=new T.Vector2();let R=0,G=0,B=0,n=0;
    for(let i=0;i<uv.count;i+=Math.max(1,Math.floor(uv.count/36))){
      t.transformUv(p.set(uv.getX(i),uv.getY(i)));
      const x=Math.min(img.width-1,Math.max(0,Math.floor(p.x*img.width)));
      const y=Math.min(img.height-1,Math.max(0,Math.floor(p.y*img.height)));
      const k=(x+y*img.width)*4;if(img.data[k+3]<128)continue;
      R+=img.data[k];G+=img.data[k+1];B+=img.data[k+2];n++;
    }
    const color=n?new T.Color().setRGB(R/n/255,G/n/255,B/n/255,T.SRGBColorSpace):null;
    cache.set(t,color);return color;
  }
  render(scene:T.Scene,camera:T.PerspectiveCamera){
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    const W=this.frame.width,H=this.frame.height;
    if(!this.overlay){
      const sky=(scene.fog?.color??(scene.background instanceof T.Color?scene.background:this.background)).getHex();
      for(let row=0;row<H;row++){
        const f=.55+.45*Math.sin(Math.PI*row/H);
        this.pixels.fill(0xff000000|((sky&255)*f<<16)|(((sky>>8)&255)*f<<8)|((sky>>16)*f|0),row*W,(row+1)*W);
      }
    }
    const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(vp);
    const mv=new T.Matrix4(),pt=new T.Vector3(),normal=new T.Vector3(),col=new T.Color(),p=camera.projectionMatrix.elements;
    const near=camera.near,hx=W*.5,hy=H*.5;
    const draw=(mesh:T.Mesh,world:T.Matrix4)=>{
      let geo:T.BufferGeometry=mesh.geometry;
      const dist=pt.setFromMatrixPosition(world).distanceTo(camera.position);
      if(!this.overlay && dist>4 && (geo.boundingSphere?.radius??Infinity)*world.getMaxScaleOnAxis()<dist*.4 && !(mesh instanceof T.SkinnedMesh) && !mesh.morphTargetInfluences &&
        geo.attributes.position?.count>550 && geo.drawRange.count===Infinity)geo=this.reduced(geo);
      const attr=geo.attributes.position,idx=geo.index;
      if(!attr)return;
      const mat=(Array.isArray(mesh.material)?mesh.material[0]:mesh.material) as T.MeshStandardMaterial;
      if(!mat?.visible||!mat.color||mat.opacity<.26)return;
      mv.multiplyMatrices(camera.matrixWorldInverse,world);
      if(this.coords.length<attr.count*3)this.coords=new Float32Array(attr.count*3);
      const q=this.coords;
      const m=mv.elements;
      if(!(mesh instanceof T.SkinnedMesh) && !mesh.morphTargetInfluences && attr instanceof T.BufferAttribute && !attr.normalized && attr.itemSize===3){
        const src=attr.array;
        for(let k=0;k<src.length;k+=3){
          const x=src[k],y=src[k+1],z=src[k+2];
          q[k]=m[0]*x+m[4]*y+m[8]*z+m[12];
          q[k+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
          q[k+2]=-m[2]*x-m[6]*y-m[10]*z-m[14];
        }
      }else for(let i=0,k=0;i<attr.count;i++,k+=3){
        mesh.getVertexPosition(i,pt).applyMatrix4(mv);
        q[k]=pt.x;q[k+1]=pt.y;q[k+2]=-pt.z;
      }
      col.copy(mat.color);
      if(mat.transparent && mat.map && mat.depthWrite===false && !this.overlay)return;
      if(mat.map){
        const palette=mesh.userData.previewPalette?this.palette(mesh.geometry,mat.map):null;
        if(palette)col.multiply(palette);else if(col.getHex()===0xffffff)col.setHex(0xb99776);
      }
      if(mat.emissive)col.add(mat.emissive.clone().multiplyScalar(mat.emissiveIntensity));
      const rgb=col.getHex(),red=rgb>>16,green=(rgb>>8)&255,blue=rgb&255;
      const n=Math.min(idx?.count??attr.count,geo.drawRange.start+geo.drawRange.count);
      const poly=this.poly;
      for(let i=geo.drawRange.start;i+2<n;i+=3){
        const a=3*(idx?idx.getX(i):i),b=3*(idx?idx.getX(i+1):i+1),c=3*(idx?idx.getX(i+2):i+2);
        if(q[a+2]<near&&q[b+2]<near&&q[c+2]<near)continue;
        if(q[a+2]>=near && q[b+2]>=near && q[c+2]>=near){
          const ax=q[a]*p[0]/q[a+2]-p[8],bx=q[b]*p[0]/q[b+2]-p[8],cx=q[c]*p[0]/q[c+2]-p[8];
          if((ax>1&&bx>1&&cx>1)||(ax< -1&&bx< -1&&cx< -1))continue;
        }
        const x=q[b]-q[a],y=q[b+1]-q[a+1],z=q[a+2]-q[b+2],u=q[c]-q[a],v=q[c+1]-q[a+1],w=q[a+2]-q[c+2];
        normal.set(y*w-z*v,z*u-x*w,x*v-y*u);
        if(mat.side===T.FrontSide&&normal.x*q[a]+normal.y*q[a+1]-normal.z*q[a+2]>=0)continue;
        normal.normalize();
        const f=mat.emissive?.getHex() ? 1 : .48+.51*Math.max(0,-.42*normal.x+.74*normal.y+.51*normal.z);
        const color=0xff000000|(blue*f<<16)|(green*f<<8)|(red*f|0);
        let count=0,last=c;
        for(let j=0;j<3;j++){
          const cur=j===0?a:j===1?b:c,d=q[cur+2],old=q[last+2];
          if((d<near)!==(old<near)){
            const r=(near-old)/(d-old);
            poly[count++]=hx*(1-p[8]+p[0]*(q[last]+r*(q[cur]-q[last]))/near);
            poly[count++]=hy*(1+p[9]-p[5]*(q[last+1]+r*(q[cur+1]-q[last+1]))/near);
            poly[count++]=1/near;
          }
          if(d>=near){
            poly[count++]=hx*(1-p[8]+p[0]*q[cur]/d);
            poly[count++]=hy*(1+p[9]-p[5]*q[cur+1]/d);
            poly[count++]=1/d;
          }
          last=cur;
        }
        for(let j=6;j<count;j+=3)this.triangle(poly[0],poly[1],poly[2],poly[j-3],poly[j-2],poly[j-1],poly[j],poly[j+1],poly[j+2],color);
      }
    };
    const instance=new T.Matrix4();
    scene.traverseVisible(o=>{
      if(!(o instanceof T.Mesh)||!camera.layers.test(o.layers))return;
      if(o instanceof T.SkinnedMesh)o.skeleton.update();
      else if(!this.frustum.intersectsObject(o))return;
      if(!this.overlay && !(o instanceof T.InstancedMesh) && o.geometry.boundingSphere){
        const r=o.geometry.boundingSphere.radius*o.matrixWorld.getMaxScaleOnAxis();
        const dist=pt.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(camera.position);
        if(dist>r+55 || r*H<dist*3)return;
      }
      if(o instanceof T.InstancedMesh){
        for(let i=0;i<o.count;i++){o.getMatrixAt(i,instance);draw(o,instance.premultiply(o.matrixWorld))}
      }else draw(o,o.matrixWorld);
    });
    this.ctx.putImageData(this.frame,0,0);
  }
}
