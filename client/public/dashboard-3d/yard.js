import {Mesh,instance,clamp} from "./engine.js";
import {trucks} from "./simulation.js";

const white="#f4f7fb",steel="#536880",ink="#26384d",navy="#1e3c7b",blue="#225dd3",yellow="#ffbd39";
const pi=Math.PI;
const frontSign=(m,key,x,y,z,w,h,col)=>m.sign(key,[[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],col,[0,0,1]);
const topSign=(m,key,x,y,z,w,d,col)=>m.sign(key,[[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2]],col,[0,1,0]);
function sideSign(m,key,side,x,y,z,w,h,col){
  const l=z+side*w/2,r=z-side*w/2;
  m.sign(key,[[x,y-h/2,l],[x,y-h/2,r],[x,y+h/2,r],[x,y+h/2,l]],col,[side,0,0]);
}
function strip(m,x1,z1,x2,z2,w,col,y=.033){
  const dx=x2-x1,dz=z2-z1,l=Math.hypot(dx,dz);if(!l)return;
  const px=-dz*w/(2*l),pz=dx*w/(2*l);
  m.face([[x1+px,y,z1+pz],[x2+px,y,z2+pz],[x2-px,y,z2-pz],[x1-px,y,z1-pz]],col,[0,1,0]);
}
function arrow(m,x,z,a,col){
  m.at(x,.061,z,a,()=>{strip(m,0,-.95,0,.55,.15,col,0);m.face([[-.48,0,.32],[.48,0,.32],[0,0,1.06]],col,[0,1,0]);});
}
function cone(m,x,z){
  m.block(x,.03,z,.38,.07,.38,"#444f60",.045,.02);
  m.tube([x,.095,z],[x,.60,z],.145,"#ed7829",8,.027);
  m.tube([x,.30,z],[x,.40,z],.105,white,8,.079);
}
function bollard(m,x,z){
  m.tube([x,.08,z],[x,1.04,z],.104,yellow,9);m.tube([x,.60,z],[x,.76,z],.109,ink,9);
  m.box(x,.055,z,.32,.09,.32,steel);
}
function palletBase(m,x,y,z,w=1.42,d=1.18){
  for(const sx of [-.36,0,.36])m.box(x+sx*w,y+.11,z,.16,.17,d,"#aa7850");
  for(let i=0;i<5;i++)m.box(x,y+.225,z-d*.40+d*i*.2,w,.09,d*.16,i%2?"#cd9e6e":"#d7ac79");
}
// Rotational profile of the 20 L jug. The last two rings turn inwards
// to form the lip and leave the mouth recessed.
const jugProfile=[
  [0,.32],[.035,.43],[.09,.50],[.135,.50],[.16,.466],
  [.207,.467],[.23,.499],[.273,.50],[.30,.461],
  [.48,.461],[.504,.497],[.55,.501],[.575,.466],
  [.638,.469],[.663,.502],[.718,.503],[.76,.467],
  [.795,.42],[.832,.31],[.863,.166],[.888,.104],
  [.958,.104],[.979,.119],[1,.117],[1,.084],[.952,.084]
];
const jugSides=12;
const jugCircle=Array.from({length:jugSides},(_,i)=>{
  const angle=i*2*pi/jugSides;
  return [Math.cos(angle),Math.sin(angle)];
});
function waterJug(m,x,y,z,diameter,height){
  const rings=jugProfile.map(([h,r])=>jugCircle.map(([cx,cz])=>
    [x+cx*r*diameter,y+h*height,z+cz*r*diameter]));
  for(let i=1;i<rings.length;i++){
    const [h0,r0]=jugProfile[i-1],[h1,r1]=jugProfile[i];
    const dy=(h1-h0)*height,dr=(r1-r0)*diameter,len=Math.hypot(dy,dr);
    for(let k=0;k<jugSides;k++){
      const next=(k+1)%jugSides,angle=(k+.5)*2*pi/jugSides;
      const normal=[Math.cos(angle)*dy/len,-dr/len,Math.sin(angle)*dy/len];
      // Layered blue tones suggest molded plastic at thumbnail size.
      const gleam=k===3||k===4||k===8;
      const color=h0>=.98?"#8cddff":h0>=.863?(gleam?"#489fe4":"#2372c7"):
        gleam?"#8cdbfa":r1>.49?"#54b9ee":"#5bc1f1";
      m.face([rings[i-1][k],rings[i][k],rings[i][next],rings[i-1][next]],color,normal);
    }
  }
  m.face(rings[0],"#3088cd",[0,-1,0]);
  m.face(rings.at(-1),"#1c639e",[0,1,0]);
}
function jugPallet(m,x,y,z,rows=2,w=1.42,d=1.18,seed=0){
  palletBase(m,x,y,z,w,d);
  const columns=w>=1.2?3:2;
  const diameter=Math.min(w/columns,d/rows)*.89;
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    m.at(x+((col+.5)/columns-.5)*w,y+.27,z+((row+.5)/rows-.5)*d,
      ((seed+col+row)%4)*.15,()=>waterJug(m,0,0,0,diameter,diameter*1.89));
  }
}
function warehouse(m){
  const x=-.3,z=-7.25,w=40.5,d=11.3,l=x-w/2,r=x+w/2,front=z+d/2,back=z-d/2;
  m.block(x,.01,z,w+.48,.58,d+.36,"#b9c9d8",.24,.08);
  m.box(x,3.13,z,w,5.20,d,"#d7e4ef");
  m.box(x,.72,front+.015,w,.38,.07,"#9fb2c3");
  // Indigo side walls and raised standing seams read from every camera angle.
  for(const side of [-1,1]){
    const ex=x+side*(w/2+.045);
    m.box(ex,3.04,z,.11,4.92,d,side>0?"#406bc2":"#4e78ce");
    for(let i=0;i<27;i++)m.box(ex+side*.064,3.06,back+.18+i*.426,.065,4.87,.055,"#5b86da");
    m.box(ex+side*.10,1.06,z,.07,.13,d,"#7f9bd2");
  }
  for(let i=0;i<94;i++)m.box(l+.19+i*.431,3.04,front+.032,.037,4.75,.037,"#b9ccde");
  m.box(x,5.43,front+.055,w+.12,.92,.18,"#2252b2");
  m.box(x,5.01,front+.15,w+.17,.1,.17,"#9fbeed");
  m.box(x,5.46,back-.04,w,.78,.18,blue);
  for(const ex of [l+.09,r-.09])m.box(ex,2.99,front+.10,.24,4.9,.25,navy);
  const eave=5.91,ridge=6.94,roofDepth=d/2+.5,roofL=l-.47,roofR=r+.47;
  for(const side of [-1,1]){
    const q=z+side*roofDepth,n=[0,.984,side*.177];
    m.face([[roofL,ridge,z],[roofR,ridge,z],[roofR,eave,q],[roofL,eave,q]],side===1?"#306ce4":"#3f7bec",n);
    m.box(x,eave-.10,q,roofR-roofL,.22,.15,"#214eac");
    for(let i=0;i<=45;i++){
      const xx=roofL+.13+i*(roofR-roofL-.27)/45;
      m.face([[xx-.026,ridge+.032,z],[xx+.028,ridge+.032,z],[xx+.028,eave+.032,q],[xx-.026,eave+.032,q]],"#5b8cf1",n);
    }
    for(const xx of [roofL,roofR])m.tube([xx,ridge,z],[xx,eave,q],.10,"#275ac1",6);
  }
  for(const [ex,side] of [[l,-1],[r,1]])m.face([[ex,5.69,back],[ex,5.69,front],[ex,6.9,z]],"#3566c5",[side,0,0]);
  m.box(x,ridge+.035,z,roofR-roofL+.14,.12,.22,"#75a1fa");
  // Brand printed on the front roof plane, matching its pitch.
  const za=z+1.20,zb=z+4.24,xl=.6,xr=14.3;
  for(const [key,color,elevation] of [["brand","#ffffff",.067],["brandGold","#ffbf2c",.071]]){
    const roofY=zz=>ridge-(zz-z)*(ridge-eave)/roofDepth+elevation;
    m.sign(key,[[xl,roofY(zb),zb],[xr,roofY(zb),zb],[xr,roofY(za),za],[xl,roofY(za),za]],color,[0,.984,.177]);
  }
  for(const roofX of [-18.2,-13.3]){
    const zz=z+2.46,ww=3.64,dd=1.49;
    const rz=zz=>ridge-(zz-z)*(ridge-eave)/roofDepth+.067;
    m.face([[roofX-ww/2,rz(zz+dd/2),zz+dd/2],[roofX+ww/2,rz(zz+dd/2),zz+dd/2],[roofX+ww/2,rz(zz-dd/2),zz-dd/2],[roofX-ww/2,rz(zz-dd/2),zz-dd/2]],"#a4c6ee",[0,.98,.18]);
    for(let i=0;i<4;i++){const xx=roofX-ww/2+.15+i*.87;
      m.face([[xx,rz(zz+.60)+.019,zz+.60],[xx+.73,rz(zz+.60)+.019,zz+.60],[xx+.73,rz(zz-.60)+.019,zz-.60],[xx,rz(zz-.60)+.019,zz-.60]],i%2?"#779ccb":"#819fce",[0,.98,.18]);}
  }
  for(const v of trucks){
    const dx=v.x;
    m.box(dx,2.37,front+.10,4.42,3.90,.30,navy);
    m.box(dx,2.29,front+.275,3.91,3.51,.09,"#374b66");
    m.box(dx,2.25,front+.34,3.55,3.27,.09,v.bay===5?"#adc2d2":"#657786");
    const shutterBottom=v.bay===5?.68:2.96;
    m.box(dx,(3.93+shutterBottom)/2,front+.415,3.55,3.93-shutterBottom,.11,v.bay===5?"#c6d6e3":"#acbfce");
    for(let yy=shutterBottom+.17;yy<=3.93;yy+=.225)m.box(dx,yy,front+.474,3.5,.032,.03,"#95aabe");
    for(const sign of [-1,1]){m.box(dx+sign*2.03,2.32,front+.40,.30,3.77,.42,"#284b80");m.box(dx+sign*1.72,.55,front+.63,.31,.52,.23,"#384557");bollard(m,dx+sign*2.34,front+.72);}
    m.block(dx,.10,front+.43,3.91,.36,.93,"#98aab9",.10,.045);
    m.box(dx,4.30,front+.54,4.75,.19,1.18,"#4578cb");m.box(dx,4.23,front+1.10,4.77,.13,.1,"#234f92");
    m.box(dx,5.43,front+.166,1.08,.63,.08,"#e7f1ff");
    frontSign(m,"d"+v.bay,dx,5.43,front+.218,.85,.58,"#234b99");
    m.box(dx+2.42,2.7,front+.22,.24,.64,.19,ink);
    for(let j=0;j<2;j++)m.tube([dx+2.42,2.55+j*.28,front+.324],[dx+2.42,2.55+j*.28,front+.365],.08,j||v.bay===5?"#63d098":"#f19369",8);
  }
  frontSign(m,"zone",l+2.04,5.43,front+.158,3.5,.52,"#f0f6ff");
  // Annex, glazing, roof parapet and ventilation equipment.
  const ax=-25.4,az=-7.15;
  m.block(ax,.02,az,5.93,.40,7.8,"#c4d1da",.18,.07);
  m.box(ax,1.98,az,5.7,3.23,7.53,"#eef1f2");
  m.block(ax,3.53,az,6.03,.30,7.9,"#3271cc",.16,.04);
  m.block(ax,3.82,az,5.70,.10,7.56,"#d7e3eb",.12,.03);
  const fz=az+3.78;
  m.box(ax,2.0,fz+.03,5.20,1.51,.09,"#274c70");
  for(let i=0;i<5;i++)m.box(ax-2.06+i*1.04,2.05,fz+.09,.91,1.23,.045,i%2?"#80acc7":"#91b9cd");
  m.box(ax,1.28,fz+.13,5.3,.12,.14,white);
  for(let i=0;i<2;i++){
    const xx=ax-1.42+i*2.58;
    m.block(xx,3.93,az-.7,1.86,.6,2.36,"#a4b5c5",.1,.05);
    m.tube([xx,4.53,az-.7],[xx,4.61,az-.7],.65,"#61778e",14);
    for(let j=0;j<5;j++)m.box(xx,4.62,az-1.18+j*.23,.84,.03,.043,"#aab9c7");
  }
  m.box(ax+1.71,2.06,fz+.14,.92,2.65,.12,"#39658b");m.box(ax+1.71,2.33,fz+.21,.70,1.58,.035,"#a9cbdd");
}
function container(m,x,z,rot,col){
  m.at(x,0,z,rot,()=>{
    m.block(0,.09,0,5.85,2.29,2.40,col,.08,.05);
    for(let i=0;i<27;i++)for(const side of [-1,1])m.box(-2.79+i*.214,1.27,side*1.213,.062,2.04,.04,"#75a9bf");
    for(const side of [-1,1]){m.box(0,.23,side*1.23,5.86,.12,.095,"#507f98");m.box(0,2.29,side*1.23,5.86,.12,.095,"#79aabd");}
    for(const xx of [-2.93,2.93])for(const zz of [-.81,-.23,.23,.81])m.box(xx,1.25,zz,.05,2.08,.047,"#b9c9d2");
  });
}
function rack(m,x,z){
  for(const xx of [-2.88,0,2.88])for(const zz of [-.84,.84])m.box(x+xx,2.08,z+zz,.12,4.12,.14,"#335f9d");
  for(const yy of [.30,2.21]){
    m.box(x,yy,z,5.88,.105,1.88,"#b5c1cd");
    for(const zz of [-.87,.87])m.box(x,yy+.06,z+zz,5.98,.16,.13,"#e29b45");
    for(let i=0;i<3;i++)jugPallet(m,x-2+i*1.94,yy+.12,z,i===1&&yy<1?1:2,1.44,1.24,i);
  }
  for(const xx of [-2.88,2.88])for(let i=0;i<2;i++)m.tube([x+xx,.44+i*1.75,z-.79],[x+xx,2.06+i*1.75,z+.79],.045,"#6f91ad",5);
}
function leafy(m,x,y,z,rx,ry,rz,seed,color){
  const sides=9,rings=[],N=5;const rand=i=>Math.sin((seed+i)*16.753)*.5+.5;
  for(let j=0;j<=N;j++){
    const lat=-pi/2+j*pi/N,ring=[];
    for(let i=0;i<sides;i++){const az=i*2*pi/sides+(j%2)*.26,scale=.92+.14*rand(j*17+i);
      ring.push([x+Math.cos(az)*Math.cos(lat)*rx*scale,y+Math.sin(lat)*ry*(.97+.045*rand(i+j)),z+Math.sin(az)*Math.cos(lat)*rz*scale]);}rings.push(ring);
  }
  for(let j=0;j<N;j++)for(let i=0;i<sides;i++){const k=(i+1)%sides,q=[rings[j][i],rings[j+1][i],rings[j+1][k],rings[j][k]];
    const no=[(q[0][0]+q[2][0]-2*x)/(rx*rx),(q[0][1]+q[2][1]-2*y)/(ry*ry),(q[0][2]+q[2][2]-2*z)/(rz*rz)],len=Math.hypot(...no)||1;
    m.face(q,color,no.map(n=>n/len));}
}
function tree(m,x,z,size,seed,kind=0){
  const col=["#6aab92","#78b79b","#72a98e","#8ab99b"][seed%4];
  m.tube([x,.12,z],[x+.065*size,1.84*size,z],.135*size,"#8a8c79",8,.09*size);
  if(kind){leafy(m,x,2.28*size,z,.83*size,1.53*size,.84*size,seed,col);}
  else{
    leafy(m,x+.1*size,2.36*size,z,1.12*size,1.20*size,1.04*size,seed,col);
    leafy(m,x-.58*size,1.98*size,z+.16*size,.73*size,.81*size,.71*size,seed+9,col);
  }
}
function planter(m,x,z,w,d){
  m.block(x,.015,z,w,.19,d,"#bbcbd0",.39,.055);m.block(x,.193,z,w-.19,.07,d-.19,"#a3c6ac",.31,.04);
}
function lightPost(m,x,z,turn){
  m.at(x,0,z,turn,()=>{
    m.block(0,0,0,.47,.18,.47,"#b3c1c9",.07,.03);
    m.tube([0,.18,0],[0,4.60,0],.083,"#8395a7",8,.058);
    m.tube([0,4.55,0],[.64,4.77,0],.057,"#7890a6",7);
    m.block(.84,4.64,0,.76,.14,.32,"#657e94",.07,.025);m.box(.87,4.63,0,.48,.022,.23,"#f7f5dc");
  });
}
function barrier(m,x,z){
  m.block(x,.08,z,.63,.89,.58,"#e0ab58",.10,.04);m.box(x,1.12,z,.74,.44,.6,"#e5eaf0");
  m.tube([x,1.19,z],[x+.33,3.00,z],.065,"#f2f3ef",8);
  for(let j=0;j<3;j++)m.tube([x+.06+j*.087,1.50+j*.47,z],[x+.09+j*.087,1.67+j*.47,z],.069,"#e17259",8);
}
function grounds(m){
  m.layer=-6;
  m.block(0,-.78,0,67.8,.64,34.5,"#b8cbdc",.98,.13);
  m.block(0,-.16,0,67.97,.16,34.62,"#e6edf2",1.02,.035);
  m.layer=-5;
  m.block(0,-.02,0,67.83,.045,34.48,"#e3e8ec",1,.018);
  m.layer=-4;
  m.block(0,.026,13.68,67.64,.029,5.94,"#a7b7c9",.29,.008);
  m.block(0,.032,16.95,66,.12,.48,"#d3dedf",.16,.03);
  m.layer=-3;
  for(let x=-31;x<=32;x+=4.25)strip(m,x,13.5,x+2.19,13.5,.126,"#f4f6f5",.065);
  for(const z of [10.93,16.42])strip(m,-33.2,z,33.2,z,.073,"#e0e9ec",.062);
  // Access apron, bay guidance lines and the marked pedestrian path.
  for(const v of trucks){
    for(const s of [-1,1]){
      strip(m,v.x+s*2.07,-.31,v.x+s*2.07,7.57,.118,"#e8b54f",.052);
      strip(m,v.x+s*2.07,7.57,v.x+s*1.44,7.57,.118,"#e8b54f",.052);
    }
    for(let j=0;j<4;j++)strip(m,v.x+2.47,-.04+j*.85,v.x+3.17,.61+j*.85,.16,"#e9c471",.048);
  }
  for(let j=0;j<9;j++)strip(m,-20.9,10.95+j*.64,-18.65,10.95+j*.64,.30,"#f1f4f1",.070);
  for(let j=0;j<15;j++)strip(m,-24.30+j*3.45,9.90,-22.45+j*3.45,9.9,.086,"#f4f5ee",.054);
  for(const x of [-11.6,9.5]){arrow(m,x,15.25,-pi/2,white);arrow(m,x+2.9,11.70,-pi/2,white);}
  topSign(m,"stop",21,.073,15.09,2.18,.78,"#e9eff1");
  for(const z of [-15.5,8.9])strip(m,-32.60,z,32.60,z,.07,"#cad5dc",.029);
  m.layer=0;
  planter(m,-.75,-15.03,61.7,2.67);
  for(let i=0;i<11;i++)tree(m,-29+i*5.36,-14.85+(i%2)*.28,.88+(i%3)*.14,11+i,i%3===0);
  planter(m,-31.25,-2.57,2.70,18.79);
  for(let i=0;i<4;i++)tree(m,-31.2,-9.93+i*4.69,.89+(i%2)*.23,i+2,i%2);
  planter(m,31.27,-4.44,2.46,17.85);
  for(let i=0;i<4;i++)tree(m,31.23,-11.73+i*4.60,.84+(i%3)*.11,18+i,i%2);
  // Guard house and pedestrian entry.
  const gx=29,gz=7.07;
  m.block(gx,.025,gz,4.45,.20,3.9,"#c4cfd9",.34,.065);
  m.block(gx,.215,gz,2.83,2.27,2.60,"#e7edf0",.12,.04);
  m.box(gx,1.69,gz+1.31,2.52,.90,.06,"#668da9");
  for(const sx of [-.43,.43])m.box(gx+sx,1.69,gz+1.35,.065,.89,.05,"#dde4e9");
  m.box(gx+1.43,1.66,gz,.06,.91,2.24,"#79a7c0");
  m.block(gx,2.47,gz,3.33,.25,3.09,blue,.18,.06);
  frontSign(m,"gate",gx,.76,gz+1.34,1.59,.36,"#506c84");
  barrier(m,31.40,9.10);
  for(const x of [-25,25.2])lightPost(m,x,10.12,pi);
  lightPost(m,28,-10.5,0);lightPost(m,-28.6,-.5,0);
  for(let i=0;i<12;i++){m.box(-30+i*5.4,.79,-16.65,.09,1.48,.09,"#8dabbc");if(i<11)for(const y of [.66,1.28])m.box(-27.30+i*5.4,y,-16.65,5.39,.065,.07,"#abc1c9");}
  for(const [x,z] of [[15.5,4.1],[16.4,4.1],[-15.2,7.1],[-14.36,7.1]])cone(m,x,z);
}
export function makeTruck(v){
  const m=new Mesh(),col=v.color;
  m.block(0,.43,-.12,2.09,.34,7.38,"#3a4958",.12,.035);
  m.box(0,.87,-1.15,2.57,.29,5.78,"#c6d0d8");
  m.block(0,1.02,-1.18,2.64,2.18,5.67,"#eff4f7",.105,.064);
  m.block(0,3.17,-1.18,2.71,.12,5.77,"#f9fbfc",.07,.025);
  for(const side of [-1,1]){
    const xx=side*1.327;
    m.box(xx,1.17,-1.18,.044,.22,5.61,col);
    for(let i=0;i<20;i++)m.box(xx,2.13,-3.86+i*.277,.027,1.64,.022,"#dce6eb");
    // White side panel masks the ribs inside the printed livery.
    m.box(xx+side*.025,2.14,-1.36,.029,.84,3.46,"#0c518a");
    sideSign(m,"brand",side,xx+side*.05,2.14,-1.36,3.22,.773,"#ffffff");
    sideSign(m,"brandGold",side,xx+side*.054,2.14,-1.36,3.22,.773,"#ffbf2c");
    sideSign(m,"log",side,xx+side*.055,1.68,-1.48,1.80,.22,"#657b93");
    for(let j=0;j<7;j++)m.box(xx+side*.026,1.15,-3.62+j*.83,.035,.072,.26,"#f5d593");
    m.block(side*1.05,.51,.81,.40,.38,1.07,"#71879a",.055,.025);
  }
  // Rear doors, latches, lamps and bumper.
  m.box(0,2.15,-4.035,2.47,1.97,.06,"#d7e2e9");
  for(const xx of [-.88,-.24,.24,.88])m.box(xx,2.14,-4.076,.035,1.74,.04,"#8da1b1");
  m.box(0,.62,-4.04,2.52,.19,.17,steel);
  for(const side of [-1,1])m.box(side*.94,.79,-4.05,.38,.14,.09,"#e76757");
  // Cab front rises into a slanted windshield. The side profile is extruded.
  const sideProfile=[[1.71,.80],[3.72,.80],[3.86,1.39],[3.75,1.93],[3.38,2.70],[3.13,2.86],[1.89,2.86],[1.67,2.61]];
  for(const s of [-1,1])m.face(sideProfile.map(([z,y])=>[s*1.17,y,z]),col,[s,0,0]);
  for(let i=0;i<sideProfile.length;i++){
    const [z1,y1]=sideProfile[i],[z2,y2]=sideProfile[(i+1)%sideProfile.length];
    m.face([[-1.17,y1,z1],[1.17,y1,z1],[1.17,y2,z2],[-1.17,y2,z2]],col);
  }
  m.block(0,2.79,2.45,2.37,.18,1.57,col,.17,.07);
  m.face([[-1.04,1.96,3.755],[1.04,1.96,3.755],[1.00,2.64,3.429],[-1,2.64,3.429]],"#304e68",[0,.42,.91]);
  m.face([[-1.00,2.50,3.503],[1.00,2.50,3.503],[1.00,2.64,3.437],[-1,2.64,3.437]],"#637f98",[0,.42,.91]);
  for(const s of [-1,1]){
    m.face([[s*1.181,1.96,2.00],[s*1.181,1.96,3.54],[s*1.181,2.61,3.25],[s*1.181,2.61,2.04]],"#395b75",[s,0,0]);
    m.box(s*1.194,2.27,2.31,.033,.68,.055,ink);
    m.box(s*1.187,1.68,2.08,.048,.06,.26,"#233f5c");
    m.box(s*1.24,2.17,3.27,.27,.06,.06,ink);
    m.block(s*1.39,2.04,3.27,.145,.36,.20,"#344b62",.04,.023);
    m.block(s*1.12,.65,2.04,.33,.12,.88,"#a4b2bd",.055,.019);
  }
  m.block(0,.77,3.75,2.37,.32,.34,"#344b63",.08,.035);
  m.box(0,1.42,3.854,1.19,.48,.07,"#304359");
  for(let j=0;j<3;j++)m.box(0,1.26+j*.139,3.901,1.17,.034,.028,"#9fadb9");
  for(const s of [-1,1]){m.box(s*.88,1.40,3.857,.42,.227,.066,"#fbf1c7");m.box(s*1.08,1.39,3.85,.08,.20,.068,"#f4b750");}
  m.box(0,.94,3.934,.52,.12,.018,"#e6eef5");
  m.box(0,2.96,2.63,1.51,.045,.74,"#eff5fa");
  for(const zz of [-2.91,-1.70,2.91]){
    for(const s of [-1,1]){
      m.tube([s*1.03,.49,zz],[s*1.35,.49,zz],.478,"#303d4c",14);
      m.tube([s*1.35,.49,zz],[s*1.385,.49,zz],.305,"#aab8c2",14);
      m.tube([s*1.386,.49,zz],[s*1.408,.49,zz],.187,"#667d91",12);
      m.tube([s*1.409,.49,zz],[s*1.426,.49,zz],.086,"#d3dce2",10);
    }
  }
  return m;
}
function forklift(){
  const m=new Mesh();
  m.block(0,.19,-.16,1.03,.48,1.73,"#e8a313",.14,.06);
  m.block(0,.61,-.63,1.04,.46,.83,"#f5b527",.13,.06);
  m.box(0,.57,.26,1.02,.14,.67,ink);m.block(0,.65,-.09,.64,.16,.56,"#465363",.08,.04);m.block(0,.80,-.31,.62,.44,.14,"#3d4e5e",.06,.02);
  for(const xx of [-.45,.45])for(const zz of [-.53,.49])m.box(xx,1.29,zz,.073,1.22,.074,"#35485a");
  m.block(0,1.86,-.03,1.13,.14,1.31,"#374e63",.07,.03);
  m.box(0,2.025,-.33,.18,.19,.17,"#f3a127");
  for(const s of [-1,1]){m.box(s*.32,1.13,.90,.105,2.0,.134,ink);m.box(s*.32,.98,.985,.045,1.62,.05,"#b2c0c9");}
  m.box(0,2.12,.91,.78,.12,.14,ink);
  for(const zz of [-.65,.65])for(const s of [-1,1]){
    const rr=zz>0?.30:.24;
    m.tube([s*.417,rr,zz],[s*.60,rr,zz],rr,"#34404b",12);
    m.tube([s*.60,rr,zz],[s*.622,rr,zz],rr*.51,"#92a3b1",9);
  }
  m.box(0,1.04,.03,.36,.52,.32,"#f9a832");m.tube([0,1.32,.04],[0,1.54,.04],.146,"#c5997b",8);m.tube([0,1.51,.04],[0,1.63,.04],.172,"#edc24c",8,.13);
  return m;
}
function carriage(){
  const m=new Mesh();m.box(0,.48,1.01,.77,.49,.10,steel);
  for(const s of [-1,1])m.box(s*.29,.255,1.50,.107,.071,1.02,"#687b8d");
  return m;
}
export function makeYard(){
  const m=new Mesh();grounds(m);warehouse(m);container(m,25.65,-11.72,0,"#6a9fb7");
  rack(m,25.76,-6.91);rack(m,25.76,-3.70);
  for(const [i,x,z,h] of [[0,23.40,.07,2],[1,25.11,.12,3],[2,26.81,.12,1],[3,25.08,1.71,1],[4,-26.36,1.52,2],[3,-24.64,1.52,3],[0,-26.34,3.09,1],[1,-24.62,3.09,2],[2,10.68,6.40,1],[0,-7.14,7.74,1],[3,1.54,7.75,1]])jugPallet(m,x,.04,z,Math.max(2,h),1.44,1.25,i);
  const staticObj=instance(m,0,0,0,0,{fixed:true});
  const shade=new Mesh();shade.layer=-2;
  shade.spot(-.3,.045,-7,47.4,15.9);shade.spot(-25.5,.05,-6.7,8.4,10.8);
  for(const v of trucks)shade.spot(v.x,.042,0,6.1,5.5);
  for(const [x,z,w,d] of [[25.8,-5.3,10,9],[-25.1,2.3,6.8,4.7],[25.4,1.0,6.6,4.2],[29,7.1,5.6,5.5]])shade.spot(x,.049,z,w,d);
  const platformShadow=new Mesh();platformShadow.layer=-8;platformShadow.spot(.4,-.82,.6,86,48);
  const items=[instance(platformShadow,0,0,0,0,{fixed:true,flat:true}),staticObj,instance(shade,0,0,0,0,{fixed:true,flat:true})];
  const bodies=trucks.map(v=>instance(makeTruck(v),0,0,0,0,{clip:true})),contact=new Mesh();contact.layer=-1;contact.spot(.05,.087,-.08,4.45,10.01);
  const truckShadows=trucks.map(()=>instance(contact,0,0,0,0,{flat:true,clip:true}));
  items.push(...truckShadows,...bodies);
  const fork=forklift(),carrier=carriage(),load=new Mesh();jugPallet(load,0,.294,1.52,1,.94,.79,2);
  const lifts=trucks.map(()=>({body:instance(fork),fork:instance(carrier),load:instance(load)}));
  for(const l of lifts)items.push(l.body,l.fork,l.load);
  function update(time,states){
    trucks.forEach((v,i)=>{
      const s=states[i],pose={x:s.x,z:s.z,a:s.a,visible:s.visible};
      Object.assign(bodies[i],pose);Object.assign(truckShadows[i],pose);
      const l=lifts[i],active=s.stage===3;
      // Pick up a pallet, reverse down the aisle, lower it, then return empty.
      const phase=active?(time/9.5)%1:0;
      const smooth=n=>n*n*(3-2*n);
      const run=phase<.16?0:phase<.53?smooth((phase-.16)/.37):phase<.68?1:1-smooth((phase-.68)/.32);
      const height=active?(phase<.16?clamp(phase/.16,0,1):phase<.53?1:phase<.68?1-(phase-.53)/.15:0)*.59:0;
      const pos={x:v.x+2.91,z:5.91-run*6.55,a:0};
      Object.assign(l.body,pos);Object.assign(l.fork,pos,{y:height});Object.assign(l.load,pos,{y:height,visible:active&&phase>.035&&phase<.65});
    });
  }
  return {items,bodies,update};
}

