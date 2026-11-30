import {Renderer,prepareLettering,clamp} from "./engine.js";
import {makeYard} from "./yard.js";
import {trucks,dockName} from "./simulation.js";
import {icon} from "./icons.js";

let scope;
const $=id=>scope.getElementById(id);
const home={yaw:.54,pitch:.56,zoom:1,target:[0,.54,0]};
const tau=Math.PI*2;
const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));
export class YardView {
  constructor(brandArt,onSelect,onTourSelect,root){
    scope=root;
    prepareLettering(brandArt);
    this.r=new Renderer($("world"));this.scene=makeYard();this.canvas=this.r.canvas;
    this.cam={...home,target:[...home.target]};this.goal={...home,target:[...home.target]};
    this.onSelect=onSelect;this.onTourSelect=onTourSelect;this.selected=0;this.follow=null;this.mode="iso";this.touring=false;
    this.showLabels=true;this.tourAge=0;this.lastShadow=-Infinity;
    this.width=0;this.height=0;this.points=new Map();this.lastRendered=-1;this.force=true;this.hitAreas=[];
    this.pins=trucks.map((v,i)=>{const b=document.createElement("button");b.className="map-pin";b.innerHTML=icon("truck");b.append(document.createTextNode(""));b.addEventListener("click",()=>onSelect(i,"vehicle"));$("pins").appendChild(b);return b;});
    if(matchMedia("(pointer:coarse)").matches)$("map-help").textContent="Arraste para girar · Use dois dedos para ampliar";
    this.bind();
    this.ro=new ResizeObserver(entries=>{const rect=entries[0].contentRect;if(rect.width>0&&rect.height>0){this.resize(rect.width,rect.height);}});this.ro.observe($("stage"));
    const rect=$("stage").getBoundingClientRect();if(rect.width>0)this.resize(rect.width,rect.height);
  }
  dispose(){this.ro.disconnect();document.removeEventListener("click",this.onDocumentClick);document.removeEventListener("keydown",this.onDocumentKey);scope.host.classList.remove("map-expanded");}
  resize(w,h){this.width=w;this.height=h;this.r.resize(w,h);this.force=true;}
  setMode(mode,reset=false){
    this.stopTour();this.mode=mode;this.follow=null;
    this.goal.pitch=mode==="plan"?Math.PI/2-.001:home.pitch;this.goal.yaw=mode==="plan"?0:home.yaw;
    if(reset||mode==="plan"){this.goal.zoom=1;this.goal.target=[...home.target];}
    this.syncButtons();
  }
  home(){this.setMode("iso",true);}
  focus(index,type="vehicle"){
    this.stopTour();this.selected=index;this.follow={index,type};this.mode="iso";
    this.goal.yaw=.38;this.goal.pitch=.48;this.goal.zoom=this.width<600?2.0:1.65;this.syncButtons();
  }
  setZoom(factor){
    this.stopTour();this.goal.zoom=clamp(this.goal.zoom*factor,.67,3.1);this.syncButtons();
  }
  syncButtons(){
    for(const id of ["iso","plan"]){const active=this.mode===id;$(id).classList.toggle("active",active);$(id).setAttribute("aria-pressed",""+active);}
    $("plus").disabled=this.goal.zoom>=3.095;$("minus").disabled=this.goal.zoom<=.671;
    $("tour").setAttribute("aria-pressed",""+this.touring);
    $("tour").querySelector("span").textContent=this.touring?"Encerrar visita":"Visita guiada";
    this.force=true;
  }
  stopTour(){if(this.touring){this.touring=false;this.follow=null;this.syncButtons();}}
  toggleTour(){
    if(this.touring){this.home();return;}
    this.touring=true;this.tourAge=3.5;this.tourStart=this.selected;this.mode="iso";this.follow=null;this.syncButtons();
  }
  expanded(value){
    $("map-card").classList.toggle("expanded",value);scope.host.classList.toggle("map-expanded",value);
    $("expand").innerHTML=icon(value?"shrink":"expand");$("expand").title=value?"Reduzir mapa":"Ampliar mapa";$("expand").setAttribute("aria-label",$("expand").title);$("expand").setAttribute("aria-expanded",""+value);
    if(!value)$("expand").focus({preventScroll:true});
  }
  bind(){
    $("tour").onclick=()=>this.toggleTour();$("home-camera").onclick=()=>this.home();
    $("iso").onclick=()=>this.setMode("iso",true);$("plan").onclick=()=>this.setMode("plan",true);
    $("plus").onclick=()=>this.setZoom(1.2);$("minus").onclick=()=>this.setZoom(1/1.2);
    $("expand").onclick=()=>this.expanded(!$("map-card").classList.contains("expanded"));
    $("layer-button").onclick=()=>{const open=$("layer-menu").hidden;$("layer-menu").hidden=!open;$("layer-button").setAttribute("aria-expanded",""+open);};
    const closeLayers=()=>{$("layer-menu").hidden=true;$("layer-button").setAttribute("aria-expanded","false");};
    this.onDocumentClick=e=>{if(!e.target.closest(".layer-wrap"))closeLayers();};document.addEventListener("click",this.onDocumentClick);
    this.onDocumentKey=e=>{if(e.key==="Escape"&&scope.host.isConnected){if(!$("layer-menu").hidden){closeLayers();$("layer-button").focus();}else if($("map-card").classList.contains("expanded"))this.expanded(false);}};document.addEventListener("keydown",this.onDocumentKey);
    $("labels").onchange=e=>{this.showLabels=e.target.checked;this.force=true;};
    const cv=this.canvas;
    cv.addEventListener("wheel",e=>{e.preventDefault();this.setZoom(Math.exp(-clamp(e.deltaY,-100,100)*.0022));},{passive:false});
    const separation=()=>{const p=[...this.points.values()];return Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y);};
    cv.addEventListener("pointerdown",e=>{
      if(e.button!==0&&e.pointerType==="mouse")return;
      cv.setPointerCapture(e.pointerId);this.points.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY});
      if(this.points.size===1)this.gestureMoved=false;else if(this.points.size===2){this.pinch=separation();this.gestureMoved=true;}
    });
    cv.addEventListener("pointermove",e=>{
      const p=this.points.get(e.pointerId);if(!p)return;
      const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
      if(this.points.size===2){const gap=separation();if(this.pinch>3)this.setZoom(gap/this.pinch);this.pinch=gap;return;}
      if(!this.gestureMoved&&Math.hypot(p.x-p.sx,p.y-p.sy)<4)return;
      this.gestureMoved=true;cv.classList.add("dragging");this.rotate(dx*.008,dy*.006);
    });
    const up=(e,cancel)=>{
      if(!this.points.has(e.pointerId))return;
      if(!cancel&&!this.gestureMoved&&this.points.size===1){
        const rect=cv.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
        const hit=this.hitAreas.find(q=>within(x,y,q.hull));if(hit)this.onSelect(hit.i,hit.kind);
      }
      this.points.delete(e.pointerId);if(cv.hasPointerCapture(e.pointerId))cv.releasePointerCapture(e.pointerId);
      if(!this.points.size)cv.classList.remove("dragging");
    };
    cv.addEventListener("pointerup",e=>up(e,false));cv.addEventListener("pointercancel",e=>up(e,true));
    cv.addEventListener("keydown",e=>{
      const key=e.key;let used=true;
      if(key==="ArrowRight")this.rotate(-.14,0);else if(key==="ArrowLeft")this.rotate(.14,0);
      else if(key==="ArrowUp")this.rotate(0,.1);else if(key==="ArrowDown")this.rotate(0,-.1);
      else if(key==="+"||key==="=")this.setZoom(1.2);else if(key==="-")this.setZoom(1/1.2);
      else if(key==="Home")this.home();else used=false;
      if(used)e.preventDefault();
    });
    cv.addEventListener("webglcontextlost",e=>{e.preventDefault();this.contextLost=true;});
    cv.addEventListener("webglcontextrestored",()=>{
      for(const o of this.scene.items)o.mesh.buffer=null;this.r.initGL();this.contextLost=false;this.lastShadow=-Infinity;this.force=true;
    });
  }
  rotate(x,y){
    this.stopTour();this.mode="iso";this.goal.yaw=(this.goal.yaw+x)%tau;this.goal.pitch=clamp(this.goal.pitch+y,.22,1.46);this.syncButtons();
  }
  advanceCamera(dt,states){
    if(this.touring){
      this.tourAge+=dt;const t=this.tourAge%38;
      if(t<4||t>=32){this.goal.target=[0,.62,0];this.goal.yaw=.52+.15*Math.sin(t*.22);this.goal.pitch=.57;this.goal.zoom=1.03;}
      else{
        const idx=(this.tourStart+Math.floor(this.tourAge/38)*2+(t<18?0:1))%trucks.length,s=states[idx],v=trucks[idx];
        if(idx!==this.selected){this.selected=idx;this.onTourSelect(idx);}
        this.goal.target=s.visible?[s.x*.84,1.35,s.z*.85]:[v.x,.9,1.5];
        this.goal.yaw=t<20?.33+.20*Math.sin(t*.20):-.34+.22*Math.sin(t*.19);this.goal.pitch=t<20?.43:.57;this.goal.zoom=this.width<600?1.85:1.62;
      }
    }else if(this.follow){
      const {index,type}=this.follow,s=states[index],v=trucks[index];
      this.goal.target=type==="vehicle"&&s.visible?[clamp(s.x,-23,23),1.38,s.z]:[v.x,1.1,1.35];
    }
    const k=Math.min(1,1-Math.exp(-dt*(this.touring?2.0:7.8)));
    let change=false;
    for(const key of ["yaw","pitch","zoom"]){const d=key==="yaw"?shortest(this.goal[key]-this.cam[key]):this.goal[key]-this.cam[key];if(Math.abs(d)>.0002){this.cam[key]+=d*k;change=true;}else this.cam[key]=this.goal[key];}
    this.cam.target=this.cam.target.map((n,i)=>{const d=this.goal.target[i]-n;if(Math.abs(d)<.001)return this.goal.target[i];change=true;return n+d*k;});
    return change;
  }
  draw(now,dt,time,states){
    if(this.contextLost||!this.width||!this.height)return;
    const cameraMoving=this.advanceCamera(dt,states);
    const frameLimit=this.r.gl?1/34:1/21;
    if(!this.force&&now-this.lastRendered<frameLimit)return;
    if(!this.force&&!cameraMoving&&this.prevTime===time&&!this.touring)return;
    this.prevTime=time;this.lastRendered=now;
    const small=this.width<550,vert=.5-Math.cos(this.cam.pitch)*.5;
    const fullW=79.5,fullH=30.9+9.5*vert;
    const scale=this.cam.zoom*Math.min((this.width-(small?12:33))/fullW,(this.height-(small?28:31))/fullH);
    this.r.setCamera(this.cam,scale);
    this.scene.update(time,states);
    const shadowDirty=this.force||now-this.lastShadow>.095;
    this.r.render(this.scene.items,shadowDirty);if(shadowDirty)this.lastShadow=now;
    this.updateLabels(states);
    const zoom=Math.round(this.cam.zoom*100)+"%";if($("zoom").textContent!==zoom)$("zoom").textContent=zoom;
    $("needle").style.transform="rotate("+(-this.cam.yaw*180/Math.PI)+"deg)";
    this.force=false;
  }
  updateLabels(states){
    this.hitAreas=[];
    for(let i=0;i<trucks.length;i++){
      const s=states[i],v=trucks[i],pin=this.pins[i];
      const [x,y,depth]=this.r.project([s.x,3.52,s.z-.42]);
      const facingFront=Math.cos(this.cam.yaw)>.12||this.cam.pitch>1.05;
      const behind=s.z<5&&!facingFront&&this.cam.pitch<.85;
      const label=s.plate||"";
      if(pin.lastChild.textContent!==label){
        pin.lastChild.textContent=label;
        pin.setAttribute("aria-label","Acompanhar "+label);
      }
      pin.hidden=!this.showLabels||!s.visible||Math.abs(s.x)>33.5||behind||x<22||x>this.width-22||y<22||y>this.height-16;
      pin.classList.toggle("selected",this.selected===i);
      if(!pin.hidden)pin.style.transform="translate("+x.toFixed(1)+"px,"+(y-8).toFixed(1)+"px) translate(-50%,-100%)";
      if(s.visible&&!behind){
        const pts=[],cos=Math.cos(s.a),sin=Math.sin(s.a);
        for(const xx of [-1.5,1.5])for(const zz of [-4.12,3.95])for(const yy of [.01,3.2])pts.push(this.r.project([s.x+cos*xx+sin*zz,yy,s.z-sin*xx+cos*zz]));
        this.hitAreas.push({i,kind:"vehicle",depth,hull:hull(pts)});
      }
      if(facingFront){const d=[];for(const xx of [-2.15,2.15])for(const yy of [.16,4.5])d.push(this.r.project([v.x+xx,yy,-.91]));this.hitAreas.push({i,kind:"dock",depth:this.r.project([v.x,2.2,-.91])[2],hull:hull(d)});}
    }
    this.hitAreas.sort((a,b)=>b.depth-a.depth);
  }
}
function hull(points){
  const sorted=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const half=ps=>{const out=[];for(const p of ps){while(out.length>=2&&turn(out[out.length-2],out[out.length-1],p)<=0)out.pop();out.push(p);}return out.slice(0,-1);};
  return half(sorted).concat(half(sorted.reverse()));
}
function within(x,y,p){
  let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;
}

