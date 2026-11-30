// Depth-buffered renderer for browsers without WebGL. Fixed geometry is cached
// in screen space and has a separate, camera-independent directional shadow map.
const size=768,span=70;
const normalize=a=>{const d=Math.hypot(...a);return a.map(x=>x/d);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const lamp=normalize([-.52,.99,.47]),lr=normalize([lamp[2],0,-lamp[0]]);
const lu=[-lamp[1]*(-lr[2]),Math.hypot(lamp[0],lamp[2]),-lamp[1]*lr[0]];
const clampByte=v=>Math.max(0,Math.min(255,Math.round(v)));
const color32=(r,g,b)=>(0xff000000|(clampByte(b)<<16)|(clampByte(g)<<8)|clampByte(r))>>>0;
function over(dst,src,k){
  if(k>.996)return src;
  if(!dst)return ((Math.round(k*255)<<24)|(src&0xffffff))>>>0;
  const alpha=(dst>>>24)/255,combined=k+alpha*(1-k),a=k/combined,b=1-a;
  return ((Math.round(combined*255)<<24)|(Math.round(((dst>>16)&255)*b+((src>>16)&255)*a)<<16)|(Math.round(((dst>>8)&255)*b+((src>>8)&255)*a)<<8)|Math.round((dst&255)*b+(src&255)*a))>>>0;
}
function prepare(mesh){
  if(mesh.software)return mesh.software;
  const hash=new Map(),coords=[],faces=[];
  for(const f of mesh.faces){
    const ids=f.p.map(p=>{
      const key=p.map(n=>Math.round(n*1e5)).join("/");let id=hash.get(key);
      if(id===undefined){id=coords.length/3;coords.push(...p);hash.set(key,id);}
      return id;
    });
    faces.push({ids,n:f.n,c:f.c.map(n=>255*n),uv:f.uv,soft:f.uv?.[0][0]>=2});
  }
  mesh.software={xyz:new Float32Array(coords),verts:new Float32Array(coords.length),faces};return mesh.software;
}
function atlasMips(atlas){
  const img=atlas.getContext("2d").getImageData(0,0,atlas.width,atlas.height);
  let w=img.width,h=img.height,data=new Uint8Array(w*h);
  for(let i=0;i<data.length;i++)data[i]=img.data[4*i+3];
  const levels=[{w,h,data}];
  while(w>=4&&h>=4){
    const nw=w>>1,nh=h>>1,next=new Uint8Array(nw*nh);
    for(let y=0;y<nh;y++)for(let x=0;x<nw;x++){const j=y*2*w+x*2;next[y*nw+x]=(data[j]+data[j+1]+data[j+w]+data[j+w+1])>>2;}
    w=nw;h=nh;data=next;levels.push({w,h,data});
  }
  return levels;
}
const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
const shadeGround=color32(53,73,100);

export class SoftwareScene {
  constructor(atlas){this.mips=atlasMips(atlas);this.frame=0;}
  resize(ctx,w,h){
    this.w=w;this.h=h;this.ctx=ctx;
    this.image=ctx.createImageData(w,h);this.pixels=new Uint32Array(this.image.data.buffer);
    const n=w*h;this.depth=new Float32Array(n);this.staticDepth=new Float32Array(n);
    this.staticColor=new Uint32Array(n);this.received=new Uint32Array(n);this.cacheKey="";
  }
  setupLight(){
    this.basis={right:lr,up:lu,front:lamp};this.target=[0,0,0];this.scale=size/span;
    this.width=size;this.height=size;this.zbuf=this.lightDepth;this.pass="light";
  }
  setupView(r){
    this.basis=r.b;this.target=r.cam.target;this.width=this.w;this.height=this.h;
    this.scale=this.w/r.w*r.scale;this.zbuf=this.depth;
    // Reconstruct light-space position from viewport pixel and camera depth.
    const k=this.scale,b=r.b,t=this.target,l=size/span,w2=this.w/2,h2=this.h/2;
    const coeff=(axis,mul,origin)=>{
      const a=dot(b.right,axis)*mul/k,y=-dot(b.up,axis)*mul/k,z=dot(b.front,axis)*mul;
      return [a,y,z,origin+dot(t,axis)*mul-a*w2-y*h2];
    };
    this.projLight=[coeff(lr,l,size/2),coeff(lu,-l,size/2),coeff(lamp,1,0)];
    this.pass="color";
  }
  render(r,items){
    if(this.w!==r.canvas.width||this.h!==r.canvas.height)this.resize(r.ctx,r.canvas.width,r.canvas.height);
    if(!this.lightDepth){
      this.lightDepth=new Float32Array(size*size);this.lightDepth.fill(-1e5);this.setupLight();
      for(const o of items)if(o.fixed&&o.visible&&!o.flat)this.model(o);
    }
    this.setupView(r);
    const key=[r.w,r.h,r.scale,r.cam.yaw,r.cam.pitch,...r.cam.target].join("|");
    if(key!==this.cacheKey){
      this.pixels.fill(0);this.depth.fill(-1e5);
      for(const o of items)if(o.fixed&&o.visible&&!o.flat)this.model(o);
      for(const o of items)if(o.fixed&&o.visible&&o.flat)this.model(o);
      this.staticColor.set(this.pixels);this.staticDepth.set(this.depth);this.cacheKey=key;
    }else{this.pixels.set(this.staticColor);this.depth.set(this.staticDepth);}
    this.frame++;this.pass="cast";
    for(const o of items)if(!o.fixed&&!o.flat&&o.visible)this.model(o);
    this.pass="color";
    for(const o of items)if(!o.fixed&&o.visible)this.model(o);
    r.ctx.putImageData(this.image,0,0);
  }
  model(o){
    this.edgeClip=o.clip&&Math.abs(o.x)>21.80;
    const m=prepare(o.mesh),p=m.xyz,v=m.verts,cs=Math.cos(o.a),sn=Math.sin(o.a);
    const {right:r,up:u,front:f}=this.basis,s=this.scale,t=this.target;
    const cast=this.pass==="cast",depthOnly=this.pass==="light";
    const dx=o.x-t[0],dy=o.y-t[1],dz=o.z-t[2];
    const bx=this.width/2+(dx*r[0]+dy*r[1]+dz*r[2])*s,by=this.height/2-(dx*u[0]+dy*u[1]+dz*u[2])*s,bz=dx*f[0]+dy*f[1]+dz*f[2];
    const ax=(cs*r[0]-sn*r[2])*s,ay=r[1]*s,az=(sn*r[0]+cs*r[2])*s;
    const ex=-(cs*u[0]-sn*u[2])*s,ey=-u[1]*s,ez=-(sn*u[0]+cs*u[2])*s;
    const fx=cs*f[0]-sn*f[2],fy=f[1],fz=sn*f[0]+cs*f[2];
    if(cast){
      const a=lamp[0]/lamp[1],b=lamp[2]/lamp[1],height=.081;
      for(let j=0;j<p.length;j+=3){
        const y=p[j+1]+o.y-height,x=o.x+p[j]*cs+p[j+2]*sn-y*a-t[0],z=o.z-p[j]*sn+p[j+2]*cs-y*b-t[2],yy=height-t[1];
        v[j]=this.width/2+(x*r[0]+yy*r[1]+z*r[2])*s;v[j+1]=this.height/2-(x*u[0]+yy*u[1]+z*u[2])*s;v[j+2]=x*f[0]+yy*f[1]+z*f[2];
      }
    }else{
      for(let j=0;j<p.length;j+=3){const x=p[j],y=p[j+1],z=p[j+2];
        v[j]=bx+x*ax+y*ay+z*az;v[j+1]=by+x*ex+y*ey+z*ez;v[j+2]=bz+x*fx+y*fy+z*fz;
      }
    }
    for(const face of m.faces){
      if((cast||depthOnly)&&face.uv)continue;
      const n=face.n,nx=cs*n[0]+sn*n[2],ny=n[1],nz=-sn*n[0]+cs*n[2];
      if(!cast&&nx*f[0]+ny*f[1]+nz*f[2]<-.002)continue;
      let colors=null;
      if(!depthOnly&&!cast){
        const sun=Math.max(0,nx*lamp[0]+ny*lamp[1]+nz*lamp[2]),c=face.c,bright=.79+.125*ny+.17*sun;
        colors=[];
        for(let j=0;j<=4;j++){const factor=bright-j*(.14+.145*sun)/4;colors.push(color32(c[0]*factor,c[1]*factor,c[2]*factor));}
      }
      for(let j=1;j<face.ids.length-1;j++)this.triangle(v,face.ids[0]*3,face.ids[j]*3,face.ids[j+1]*3,face,colors,j);
    }
  }
  triangle(v,i,j,k,face,colors,fan){
    const w=this.width,h=this.height,x0=v[i],y0=v[i+1],z0=v[i+2];
    const x1=v[j],y1=v[j+1],z1=v[j+2],x2=v[k],y2=v[k+1],z2=v[k+2];
    const dx1=x1-x0,dx2=x2-x0,dy1=y1-y0,dy2=y2-y0,det=dx1*dy2-dx2*dy1;
    if(Math.abs(det)<.009)return;
    let a=i,b=j,c=k;
    if(v[a+1]>v[b+1]){const q=a;a=b;b=q;}if(v[b+1]>v[c+1]){const q=b;b=c;c=q;}if(v[a+1]>v[b+1]){const q=a;a=b;b=q;}
    const xa=v[a],ya=v[a+1],xb=v[b],yb=v[b+1],xc=v[c],yc=v[c+1];
    const yStart=Math.max(0,Math.ceil(ya-.5)),yEnd=Math.min(h,Math.ceil(yc-.5));
    if(yStart>=yEnd||Math.max(xa,xb,xc)<.5||Math.min(xa,xb,xc)>=w)return;
    const ac=(xc-xa)/(yc-ya),ab=(xb-xa)/(yb-ya||1),bc=(xc-xb)/(yc-yb||1);
    const inv=1/det,zx=((z1-z0)*dy2-(z2-z0)*dy1)*inv,zy=(dx1*(z2-z0)-dx2*(z1-z0))*inv;
    const shadow=this.pass==="light",cast=this.pass==="cast",zb=this.zbuf,out=this.pixels,stencil=this.received;
    const pl=this.projLight,L=this.lightDepth,frame=this.frame;
    const uv=face.uv,soft=face.soft;
    let ux=0,uy=0,vx=0,vy=0,u0=0,t0=0,texture=null;
    if(uv){
      u0=uv[0][0];t0=uv[0][1];const t1=uv[fan],t2=uv[fan+1];
      ux=((t1[0]-u0)*dy2-(t2[0]-u0)*dy1)*inv;uy=(dx1*(t2[0]-u0)-dx2*(t1[0]-u0))*inv;
      vx=((t1[1]-t0)*dy2-(t2[1]-t0)*dy1)*inv;vy=(dx1*(t2[1]-t0)-dx2*(t1[1]-t0))*inv;
      if(!soft){
        const lod=clip(Math.round(Math.log2(Math.max(1,Math.abs(ux)*1024,Math.abs(uy)*1024,Math.abs(vx)*512,Math.abs(vy)*512))),0,this.mips.length-1);
        texture=this.mips[lod];u0*=texture.w;ux*=texture.w;uy*=texture.w;t0*=texture.h;vx*=texture.h;vy*=texture.h;
      }
    }
    const gx=shadow||cast?0:pl[0][0]+pl[0][2]*zx,gy=shadow||cast?0:pl[1][0]+pl[1][2]*zx,gz=shadow||cast?0:pl[2][0]+pl[2][2]*zx;
    for(let yy=yStart;yy<yEnd;yy++){
      const y=yy+.5,left=xa+(y-ya)*ac,right=y<yb?xa+(y-ya)*ab:xb+(y-yb)*bc;
      let first=Math.max(0,Math.ceil(Math.min(left,right)-.5)),last=Math.min(w,Math.ceil(Math.max(left,right)-.5));
      if(this.edgeClip&&first<last){
        const base=first,x=base+.5,depth=z0+zx*(x-x0)+zy*(y-y0),b=this.basis,k=this.scale;
        const worldX=this.target[0]+(x-w/2)*b.right[0]/k-(y-h/2)*b.up[0]/k+depth*b.front[0],walk=b.right[0]/k+zx*b.front[0];
        if(Math.abs(walk)<.000001){if(Math.abs(worldX)>33.85)continue;}
        else{const aa=(-33.85-worldX)/walk,bb=(33.85-worldX)/walk;first=Math.max(first,base+Math.ceil(Math.min(aa,bb)));last=Math.min(last,base+1+Math.floor(Math.max(aa,bb)));}
      }
      if(first>=last)continue;
      const x=first+.5,deltax=x-x0,deltay=y-y0,start=yy*w+first,end=start+last-first;
      let z=z0+zx*deltax+zy*deltay;
      if(shadow){for(let a=start;a<end;a++,z+=zx)if(z>zb[a])zb[a]=z;continue;}
      if(cast){
        for(let a=start;a<end;a++,z+=zx)if(z>=zb[a]-.019&&stencil[a]!==frame&&out[a]>>>24===255){out[a]=over(out[a],shadeGround,.235);stencil[a]=frame;}
        continue;
      }
      let uu=u0+ux*deltax+uy*deltay,tt=t0+vx*deltax+vy*deltay;
      if(soft){
        for(let a=start;a<end;a++,z+=zx,uu+=ux,tt+=vx)if(z>=zb[a]-.001){
          const rx=(uu-2.5)*2,ry=(tt-.5)*2,r=Math.min(1,Math.sqrt(rx*rx+ry*ry)),alpha=(1-r*r*(3-2*r))*.255;
          if(alpha>.002)out[a]=over(out[a],shadeGround,alpha);
        }continue;
      }
      let lx=pl[0][0]*x+pl[0][1]*y+pl[0][2]*z+pl[0][3],ly=pl[1][0]*x+pl[1][1]*y+pl[1][2]*z+pl[1][3],lz=pl[2][0]*x+pl[2][1]*y+pl[2][2]*z+pl[2][3]+.12;
      for(let a=start;a<end;a++,z+=zx,uu+=ux,tt+=vx,lx+=gx,ly+=gy,lz+=gz){
        if(z<zb[a]-.0001)continue;
        let alpha=255;if(texture){alpha=texture.data[(tt|0)*texture.w+(uu|0)]||0;if(alpha<5)continue;}
        let shade=0;
        if(lx>1&&lx<size-2&&ly>1&&ly<size-2){
          const q=(ly|0)*size+(lx|0);
          shade=(L[q-1]>lz)+(L[q+1]>lz)+(L[q-size]>lz)+(L[q+size]>lz);
        }
        out[a]=alpha>=249?colors[shade]:over(out[a],colors[shade],alpha/255);
        if(alpha>64)zb[a]=z;
      }
    }
  }
}

