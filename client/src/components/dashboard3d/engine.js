import {SoftwareScene} from "./raster.js";
// Orthographic miniature renderer. The same geometry drives WebGL and the 2D fallback.
const TAU = Math.PI * 2;
const tintCache = new Map();
export function rgb(hex) {
  if (!tintCache.has(hex)) {
    const n = parseInt(hex.slice(1), 16);
    tintCache.set(hex, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
  }
  return tintCache.get(hex);
}
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit = v => { const l=Math.hypot(...v)||1; return v.map(a=>a/l); };
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const light=unit([-.52,.99,.47]);
const tiles = {};
let atlas;

export function prepareLettering(brandArt) {
  atlas=document.createElement("canvas"); atlas.width=1024; atlas.height=512;
  const g=atlas.getContext("2d");
  function item(name,x,y,w,h,draw) {
    g.save(); g.translate(x,y); draw(g,w,h); g.restore();
    tiles[name]=[x/1024,y/512,(x+w)/1024,(y+h)/512];
  }
  function label(name,str,x,y,w,h,weight=750){
    item(name,x,y,w,h,(c,w,h)=>{c.fillStyle="#fff";c.textAlign="center";c.textBaseline="middle";c.font=weight+" "+Math.round(h*.77)+"px Inter, Arial, sans-serif";c.fillText(str,w/2,h*.53,w-4);});
  }
  item("brand",0,0,450,108,c=>c.drawImage(brandArt,0,0,450,108,0,0,450,108));
  item("brandGold",0,344,450,108,c=>c.drawImage(brandArt,0,108,450,108,0,0,450,108));
  label("hub","CD SINOP",0,120,330,70);
  for(let i=1;i<=5;i++)label("d"+i,"0"+i,450+(i-1)*112,352,110,90,800);
  label("stop","PARE",350,120,205,68);
  label("gate","ACESSO",558,120,235,68);
  label("log","LOGÍSTICA",0,197,330,52,700);
  label("zone","EXPEDIÇÃO",335,196,355,56,750);
  label("n104","RA-104",0,260,220,60);
  label("n208","RA-208",222,260,220,60);
  label("n316","RA-316",444,260,220,60);
}

export class Mesh {
  constructor(){this.faces=[];this.offset=[0,0,0,0];this.layer=0;this.buffer=null;this.count=0;}
  at(x,y,z,rot,fn){
    const old=this.offset,p=this.point([x,y,z]); this.offset=[...p,old[3]+rot];
    fn();this.offset=old;
  }
  point(p){
    const [x,y,z,a]=this.offset,c=Math.cos(a),s=Math.sin(a);
    return [x+p[0]*c+p[2]*s,y+p[1],z-p[0]*s+p[2]*c];
  }
  face(points,color,normal=null,uv=null){
    const p=points.map(v=>this.point(v));
    let n;
    if(normal){const a=this.offset[3],c=Math.cos(a),s=Math.sin(a);n=[normal[0]*c+normal[2]*s,normal[1],-normal[0]*s+normal[2]*c];}
    else n=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
    this.faces.push({p,n,c:rgb(color),uv,layer:this.layer,center:[0,1,2].map(i=>p.reduce((sum,v)=>sum+v[i],0)/p.length)});
  }
  box(x,y,z,w,h,d,col){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
    this.face([[l,t,k],[l,t,f],[r,t,f],[r,t,k]],col,[0,1,0]);
    this.face([[l,b,f],[r,b,f],[r,t,f],[l,t,f]],col,[0,0,1]);
    this.face([[r,b,k],[l,b,k],[l,t,k],[r,t,k]],col,[0,0,-1]);
    this.face([[r,b,f],[r,b,k],[r,t,k],[r,t,f]],col,[1,0,0]);
    this.face([[l,b,k],[l,b,f],[l,t,f],[l,t,k]],col,[-1,0,0]);
    this.face([[l,b,k],[r,b,k],[r,b,f],[l,b,f]],col,[0,-1,0]);
  }
  // A shallow chamfer catches the light on bodywork and roof parapets.
  block(x,base,z,w,h,d,col,r=.14,bevel=.06){
    r=Math.min(r,w*.46,d*.46);bevel=Math.min(bevel,h*.4,r*.65);
    const ring=(inset,yy)=>{
      const a=[];
      [[1,1],[-1,1],[-1,-1],[1,-1]].forEach(([sx,sz],i)=>{
        for(let j=0;j<=2;j++){const ang=(i+j/2)*Math.PI/2;
          a.push([x+sx*(w/2-r)+(r-inset)*Math.cos(ang),yy,z+sz*(d/2-r)+(r-inset)*Math.sin(ang)]);}
      });return a;
    };
    const bottom=ring(0,base),hi=ring(0,base+h-bevel),top=ring(bevel,base+h);
    for(let i=0;i<bottom.length;i++){const j=(i+1)%bottom.length;
      this.face([bottom[i],hi[i],hi[j],bottom[j]],col);
      if(bevel)this.face([hi[i],top[i],top[j],hi[j]],col);
    }
    this.face(top,col,[0,1,0]);this.face(bottom,col,[0,-1,0]);
  }
  tube(a,b,rad,col,steps=8,rad2=rad){
    const axis=unit(sub(b,a)),v=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),u=unit(cross(axis,v));
    const aa=[],bb=[];
    for(let i=0;i<steps;i++){const angle=i*TAU/steps,dx=v.map((n,j)=>n*Math.cos(angle)+u[j]*Math.sin(angle));aa.push(a.map((n,j)=>n+dx[j]*rad));bb.push(b.map((n,j)=>n+dx[j]*rad2));}
    for(let i=0;i<steps;i++){const j=(i+1)%steps;this.face([aa[i],aa[j],bb[j],bb[i]],col);}
    this.face(bb,col,axis);this.face(aa,col,axis.map(x=>-x));
  }
  sign(key,points,col,normal){
    const [l,t,r,b]=tiles[key];this.face(points,col,normal,[[l,b],[r,b],[r,t],[l,t]]);
  }
  spot(x,y,z,w,d){
    this.face([[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2]],"#384966",[0,1,0],[[2,1],[3,1],[3,0],[2,0]]);
  }
  upload(gl){
    const out=[];
    for(const f of this.faces){for(let i=1;i<f.p.length-1;i++)for(const j of [0,i,i+1])out.push(...f.p[j],...f.n,...f.c,...(f.uv?f.uv[j]:[-1,-1]));}
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(out),gl.STATIC_DRAW);this.count=out.length/11;
  }
}

export function cameraBasis(yaw,pitch){
  const c=Math.cos(yaw),s=Math.sin(yaw),h=Math.cos(pitch),v=Math.sin(pitch);
  return {right:[c,0,-s],up:[-s*v,h,-c*v],front:[s*h,v,c*h]};
}
function mat(b,target,sx,sy,range=90){
  const {right:r,up:u,front:f}=b;
  return new Float32Array([r[0]*sx,u[0]*sy,-f[0]/range,0,r[1]*sx,u[1]*sy,-f[1]/range,0,r[2]*sx,u[2]*sy,-f[2]/range,0,-dot(r,target)*sx,-dot(u,target)*sy,dot(f,target)/range,1]);
}
const vshader =
"attribute vec3 aP,aN,aC;attribute vec2 aU;uniform vec4 pose;uniform mat4 vp,lv;varying vec3 N,C;varying vec2 U;varying vec4 S;varying float X;"+
"void main(){float c=cos(pose.w),s=sin(pose.w);mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c);vec4 p=vec4(R*aP+pose.xyz,1.);X=p.x;N=R*aN;C=aC;U=aU;S=lv*p;gl_Position=vp*p;}";
const fshader =
"precision highp float; varying vec3 N,C;varying vec2 U;varying vec4 S;varying float X;uniform sampler2D letters,shadows;uniform float shadowOn,texel,clipEdge;"+
"float readZ(vec2 t){vec2 c=texture2D(shadows,t).rg;return c.x+c.y/255.;}"+
"void main(){if(clipEdge>.5&&abs(X)>33.85)discard;if(U.x>1.5){float a=(1.-smoothstep(.05,1.,length(vec2(U.x-2.5,U.y-.5)*2.)))*.30;if(a<.003)discard;gl_FragColor=vec4(C,a);return;}"+
"if(U.x>=0.&&texture2D(letters,U).a<.41)discard;vec3 n=normalize(N);vec3 l=normalize(vec3(-.52,.99,.47));float d=max(0.,dot(n,l)),vis=1.;"+
"if(shadowOn>.5){vec3 sc=S.xyz*.5+.5;float bias=.00038+.001*(1.-d);float sum=0.;for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){sum+=step(sc.z-bias,readZ(sc.xy+vec2(float(i),float(j))*texel*1.55));}}vis=sum/9.;}"+
"float hemi=.79+.125*n.y;float lighting=hemi+.17*d-(1.-vis)*(.14+.145*d);gl_FragColor=vec4(C*lighting,1.);}";
const shadowFS="precision highp float;varying vec2 U;varying float X;uniform float clipEdge;void main(){if(U.x>=0.||(clipEdge>.5&&abs(X)>33.85))discard;float z=gl_FragCoord.z;gl_FragColor=vec4(floor(z*255.)/255.,fract(z*255.),0.,1.);}";
const shadowVS="attribute vec3 aP;attribute vec2 aU;uniform vec4 pose;uniform mat4 vp;varying vec2 U;varying float X;void main(){float c=cos(pose.w),s=sin(pose.w);vec3 p=vec3(c*aP.x+s*aP.z,aP.y,-s*aP.x+c*aP.z)+pose.xyz;gl_Position=vp*vec4(p,1.);U=aU;X=p.x;}";

function program(gl,vs,fs){
  const out=gl.createProgram();
  for(const [kind,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(out,sh);}
  ["aP","aN","aC","aU"].forEach((s,i)=>gl.bindAttribLocation(out,i,s));gl.linkProgram(out);
  if(!gl.getProgramParameter(out,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(out));
  const u={};for(const key of ["pose","vp","lv","letters","shadows","texel","shadowOn","clipEdge"])u[key]=gl.getUniformLocation(out,key);
  return {prog:out,u};
}
export class Renderer {
  constructor(element){
    this.canvas=element; this.gl=element.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:"low-power"});
    if(this.gl){try{this.initGL();}catch(e){console.warn("Renderização alternativa:",e.message);this.gl=null;}}
    if(!this.gl){
      let g=element.getContext("2d");
      if(!g){const copy=element.cloneNode(false);element.replaceWith(copy);this.canvas=copy;g=copy.getContext("2d");}
      this.ctx=g;this.software=new SoftwareScene(atlas);
    }
  }
  initGL(){
    const g=this.gl;this.scene=program(g,vshader,fshader);this.cast=program(g,shadowVS,shadowFS);
    const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,atlas);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);this.atlas=t;
    this.res=Math.min(2048,g.getParameter(g.MAX_TEXTURE_SIZE),g.getParameter(g.MAX_RENDERBUFFER_SIZE));
    this.shadow=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.shadow);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,this.res,this.res,0,g.RGBA,g.UNSIGNED_BYTE,null);
    for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.NEAREST],[g.TEXTURE_MAG_FILTER,g.NEAREST],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);
    this.fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.shadow,0);
    const depth=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,depth);g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,this.res,this.res);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,depth);
    this.haveShadow=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;g.bindFramebuffer(g.FRAMEBUFFER,null);
    this.lightMat=mat(cameraBasis(Math.atan2(light[0],light[2]),Math.asin(light[1])),[0,0,0],2/72,2/68);
    g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);
  }
  resize(w,h){
    this.w=w;this.h=h;this.dpr=this.gl?Math.min(window.devicePixelRatio||1,1.85):Math.min(Math.max(window.devicePixelRatio||1,1.30),1.65,Math.sqrt(1700000/(w*h)));
    this.canvas.width=Math.round(w*this.dpr);this.canvas.height=Math.round(h*this.dpr);
  }
  setCamera(cam,scale){
    this.cam=cam;this.b=cameraBasis(cam.yaw,cam.pitch);this.scale=scale;
    this.vp=mat(this.b,cam.target,2*scale/this.w,2*scale/this.h);
  }
  project(p){
    const v=sub(p,this.cam.target);return [this.w/2+dot(v,this.b.right)*this.scale,this.h/2-dot(v,this.b.up)*this.scale,dot(v,this.b.front)];
  }
  drawGlItems(items,pr,depthOnly){
    const g=this.gl;let last=null;
    for(const obj of items){if(!obj.visible||depthOnly&&obj.flat)continue;
      const m=obj.mesh;if(!m.buffer)m.upload(g);
      if(last!==m){g.bindBuffer(g.ARRAY_BUFFER,m.buffer);
        for(const [i,count,offset] of [[0,3,0],[1,3,12],[2,3,24],[3,2,36]]){if(depthOnly&&(i===1||i===2)){g.disableVertexAttribArray(i);continue;}g.enableVertexAttribArray(i);g.vertexAttribPointer(i,count,g.FLOAT,false,44,offset);}
        last=m;
      }
      g.uniform1f(pr.u.clipEdge,obj.clip?1:0);g.uniform4f(pr.u.pose,obj.x,obj.y,obj.z,obj.a);g.drawArrays(g.TRIANGLES,0,m.count);
    }
  }
  render(items,shadowDirty=true){
    if(!this.gl){this.software.render(this,items);return;}
    const g=this.gl,pr=this.scene,cs=this.cast;
    if(this.haveShadow&&shadowDirty){g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,null);g.bindFramebuffer(g.FRAMEBUFFER,this.fb);g.viewport(0,0,this.res,this.res);g.clearColor(1,1,1,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.disable(g.BLEND);g.useProgram(cs.prog);g.uniformMatrix4fv(cs.u.vp,false,this.lightMat);this.drawGlItems(items,cs,true);g.bindFramebuffer(g.FRAMEBUFFER,null);}
    g.viewport(0,0,this.canvas.width,this.canvas.height);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.useProgram(pr.prog);
    g.uniformMatrix4fv(pr.u.vp,false,this.vp);g.uniformMatrix4fv(pr.u.lv,false,this.lightMat);
    g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.atlas);g.uniform1i(pr.u.letters,0);
    g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.shadow);g.uniform1i(pr.u.shadows,1);g.uniform1f(pr.u.texel,1/this.res);g.uniform1f(pr.u.shadowOn,this.haveShadow?1:0);
    g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA);
    this.drawGlItems(items,pr,false);
  }

}
export const instance=(mesh,x=0,y=0,z=0,a=0,opts={})=>({mesh,x,y,z,a,visible:true,...opts});

