import { memo, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Group, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PalletGarrafao20L } from './Garrafao20L';
import { truckPose, loadingPercent } from './patioLogic.mjs';

type Vec=[number,number,number];
type Clock={current:number};
const colors=['#e7eef5','#1076ae','#d5dde7'];
const lanes=[-5.5,0,5.5];
function Block({p,s,c,metal=0,rough=.7}:{p:Vec;s:Vec;c:string;metal?:number;rough?:number}){return <mesh position={p} castShadow receiveShadow><boxGeometry args={s}/><meshStandardMaterial color={c} metalness={metal} roughness={rough}/></mesh>}
function Wheel({p,r=.43}:{p:Vec;r?:number}){return <group position={p} rotation={[0,0,Math.PI/2]}><mesh castShadow><cylinderGeometry args={[r,r,.27,20]}/><meshStandardMaterial color="#17232b" roughness={.9}/></mesh><mesh position={[0,.15,0]}><cylinderGeometry args={[r*.55,r*.55,.035,16]}/><meshStandardMaterial color="#a1adba" metalness={.65} roughness={.3}/></mesh></group>}
function Truck({i,clock,selected,onSelect}:{i:number;clock:Clock;selected:boolean;onSelect:()=>void}){
 const ref=useRef<Group>(null), cargo=useRef<Group>(null);
 useFrame(()=>{if(ref.current){const pose=truckPose(clock.current,i);ref.current.position.set(pose.x,.13,pose.z);if(cargo.current){const percent=loadingPercent(clock.current,i);cargo.current.children.forEach((item,n)=>{item.visible=percent>n*25;});}}});
 return <group ref={ref} position={[lanes[i],.13,11]} onClick={e=>{e.stopPropagation();onSelect();}}>
  <Block p={[0,.68,0]} s={[2.25,.27,5.9]} c="#374655"/>
  <Block p={[0,1.37,2.12]} s={[2.17,1.5,1.7]} c={colors[i]} rough={.31}/>
  <Block p={[0,2.19,2.05]} s={[2.02,.19,1.48]} c={colors[i]}/>
  <Block p={[0,1.79,3]} s={[1.89,.57,.035]} c="#17384b" metal={.25} rough={.15}/>
  {[-1,1].map(side=><group key={side}><Block p={[side*1.094,1.79,2.29]} s={[.04,.57,.85]} c="#204459" rough={.18}/><Block p={[side*1.23,1.75,2.87]} s={[.23,.24,.11]} c="#243746"/><Block p={[side*.77,.88,3.02]} s={[.33,.18,.06]} c="#f8eac3"/><Block p={[side*.99,.9,-3.04]} s={[.16,.2,.07]} c="#c33135"/></group>)}
  <Block p={[0,1.18,3.015]} s={[1.15,.35,.04]} c="#253443"/>
  {Array.from({length:4},(_,n)=><Block key={n} p={[0,1.07+n*.075,3.045]} s={[1.05,.026,.02]} c="#9caebb"/>)}
  <Block p={[0,.65,3]} s={[2.19,.22,.18]} c="#c2c9d1"/>
  <Block p={[0,.88,-.86]} s={[2.3,.16,4.2]} c="#a2aab3"/>
  {[-1,1].map(side=><group key={side}><Block p={[side*1.12,1.24,-.86]} s={[.09,.63,4.2]} c="#748a9e"/><Block p={[side*1.12,1.58,-.86]} s={[.12,.09,4.2]} c="#ced7e1"/></group>)}
  <Block p={[0,1.24,1.21]} s={[2.25,.63,.1]} c="#748a9e"/>
  <group ref={cargo}>{[-.5,.5].flatMap((x,k)=>[-2,-.9].map((z,j)=><PalletGarrafao20L key={`${k}-${j}`} position={[x,.96,z]} quantidade={9}/>))}</group>
  {[-1,1].flatMap(side=>[2.05,-1.65,-2.5].map(z=><Wheel key={`${side}-${z}`} p={[side*1.09,.43,z]}/>))}
  {selected&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.02,0]}><ringGeometry args={[3.15,3.23,64]}/><meshBasicMaterial color="#3cc6ff" transparent opacity={.8}/></mesh>}
 </group>
}
function Forklift({i,clock}:{i:number;clock:Clock}){const ref=useRef<Group>(null);const pallet=useRef<Group>(null);useFrame(()=>{const t=((clock.current+i*4)%12)/12;const u=t<.5?t*2:(1-t)*2;const moving=truckPose(clock.current,i).phase==='CARREGANDO';if(ref.current){ref.current.position.set(lanes[i]+2.05,.13,moving? -3.2+u*2.8:-3.2);ref.current.rotation.y=t<.5?0:Math.PI;}if(pallet.current)pallet.current.position.y=.17+(moving?Math.sin(u*Math.PI)*.18:0);});return <group ref={ref} position={[lanes[i]+2.05,.13,-3.2]}>
 <Block p={[0,.43,0]} s={[.9,.63,1.22]} c="#e7a52b"/><Block p={[0,.84,-.16]} s={[.73,.24,.6]} c="#202d37"/>
 {[-.39,.39].flatMap(x=>[-.45,.45].map(z=><Block key={`${x}-${z}`} p={[x,1.13,z]} s={[.065,1.1,.065]} c="#263846"/>))}
 <Block p={[0,1.72,0]} s={[.91,.1,1.02]} c="#263846"/>
 {[-.33,.33].map(x=><Block key={x} p={[x,.86,.74]} s={[.075,1.55,.085]} c="#263846"/>)}
 {[-1,1].flatMap(x=>[-.42,.43].map(z=><Wheel key={`${x}-${z}`} p={[x*.46,.23,z]} r={.23}/>))}
 <group ref={pallet} position={[0,.17,0]}><Block p={[-.25,.03,1.08]} s={[.11,.06,.82]} c="#516372"/><Block p={[.25,.03,1.08]} s={[.11,.06,.82]} c="#516372"/><PalletGarrafao20L position={[0,.07,1.12]} quantidade={6} colunas={3} linhas={2}/></group>
 </group>}
function Warehouse(){return <group>
 <Block p={[0,.18,-7.6]} s={[21,.36,7.5]} c="#bcc8d2"/>
 <Block p={[0,2.7,-11.2]} s={[21,5.2,.28]} c="#b0becb"/>
 {[-10.45,10.45].map(x=><Block key={x} p={[x,2.7,-7.5]} s={[.25,5.2,7.4]} c="#b0becb"/>)}
 <Block p={[0,5.36,-8.2]} s={[21.55,.25,6.6]} c="#607b91" metal={.2}/>
 {Array.from({length:15},(_,i)=><Block key={i} p={[(i-7)*1.43,5.52,-8.2]} s={[.045,.065,6.55]} c="#9badbf"/>)}
 <Block p={[0,4.65,-4.1]} s={[21,.98,.27]} c="#d7e2ed"/>
 <Block p={[0,4.65,-3.93]} s={[7.8,.53,.045]} c="#176897"/>
 {[-10.3,-8.25,-2.75,2.75,8.25,10.3].map(x=><Block key={x} p={[x,2.25,-4.1]} s={[.32,4.5,.36]} c="#8ba0b3"/>)}
 {lanes.map((x,i)=><group key={x}>
  <Block p={[x,2.06,-4.02]} s={[3.45,3.85,.20]} c="#314b61"/>
  <Block p={[x,2.04,-3.89]} s={[3.04,3.57,.14]} c="#102c40"/>
  <Block p={[x,3.91,-3.78]} s={[3.62,.26,.35]} c="#47677e"/>
  <mesh position={[x,4.22,-3.91]}><boxGeometry args={[.46,.13,.11]}/><meshStandardMaterial color="#55e5a4" emissive="#25a86c" emissiveIntensity={.8}/></mesh>
  {[-1.9,1.9].map(dx=><group key={dx}><Block p={[x+dx,.5,-3.55]} s={[.19,1,.19]} c="#e7af36"/><Block p={[x+dx,.72,-3.55]} s={[.2,.15,.2]} c="#273848"/></group>)}
  <Block p={[x,.14,-3.45]} s={[3.6,.28,.78]} c="#7d96a9"/>
  <PalletGarrafao20L position={[x-2,.36,-5.5]} quantidade={9}/><PalletGarrafao20L position={[x+2,.36,-6.7]} quantidade={9}/>
  </group>)}
 </group>}
function Yard(){return <group>
 <Block p={[0,-.19,1.5]} s={[25,.38,30]} c="#7d91a2"/>
 <Block p={[0,.015,3.5]} s={[22,.03,16.2]} c="#aab8c3"/>
 <gridHelper args={[24,24,'#879bac','#9caebc']} position={[0,.035,2]}/>
 {lanes.map(x=><group key={x}>{[-1.88,1.88].map(dx=><Block key={dx} p={[x+dx,.05,3.8]} s={[.065,.025,13.8]} c="#eec65a"/>)}{[2,5,8,11].map(z=><Block key={z} p={[x,.055,z]} s={[.075,.02,1.1]} c="#edf4fa"/>)}</group>)}
 {Array.from({length:7},(_,i)=><Block key={i} p={[-9.4+i*.52,.05,12.3]} s={[.25,.025,1.55]} c="#e5ecf3"/>)}
 {[-11.2,11.2].map(x=><group key={x}><Block p={[x,.12,4]} s={[.25,.24,17]} c="#e3eaf0"/>{[-.7,3,6.7,10.4].map(z=><group key={z} position={[x>0?10:-10,.13,z]}><PalletGarrafao20L quantidade={9} cheio={x<0}/><PalletGarrafao20L position={[0,0,1.04]} quantidade={9} cheio={x<0}/></group>)}</group>)}
 <Warehouse/>
 </group>}
function CameraRig({selected,focus,reset,clock}:{selected:number;focus:boolean;reset:number;clock:Clock}){const {camera,gl}=useThree();const controls=useRef<OrbitControls|null>(null);const target=useMemo(()=>new Vector3(),[]);const desired=useMemo(()=>new Vector3(),[]);const delta=useMemo(()=>new Vector3(),[]);
 useEffect(()=>{const c=new OrbitControls(camera,gl.domElement);c.target.set(0,0,1);c.enableDamping=true;c.dampingFactor=.08;c.minDistance=8;c.maxDistance=70;c.maxPolarAngle=Math.PI/2.1;c.update();controls.current=c;return()=>{c.dispose();controls.current=null;};},[camera,gl]);
 useEffect(()=>{if(!controls.current)return;camera.position.set(28,24,30);controls.current.target.set(0,0,1);controls.current.update();},[reset,camera]);
 useFrame((_,dt)=>{const c=controls.current;if(!c)return;if(focus){const pose=truckPose(clock.current,selected);desired.set(pose.x,1,pose.z);target.copy(c.target).lerp(desired,1-Math.exp(-dt*4));delta.copy(target).sub(c.target);camera.position.add(delta);c.target.copy(target);}c.update();});return null;}
function PatioScene({clock,selected,onSelect,focus,reset}:{clock:Clock;selected:number;onSelect:(i:number)=>void;focus:boolean;reset:number}){return <Canvas shadows dpr={[1,1.5]} camera={{position:[28,24,30],fov:38,near:.1,far:140}} gl={{antialias:true,alpha:false,powerPreference:'high-performance'}} fallback={<div className="grid h-full place-items-center p-6 text-center text-slate-200">WebGL indisponível. Use os controles e a lista de operações abaixo.</div>}>
 <color attach="background" args={['#dce6ef']}/><fog attach="fog" args={['#dce6ef',55,110]}/><ambientLight intensity={1.35}/><hemisphereLight args={['#e9f4ff','#718493',1.5]}/><directionalLight position={[-15,24,12]} intensity={2.6} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={20} shadow-camera-bottom={-20} shadow-bias={-.0005}/><Yard/>{lanes.map((_,i)=><Truck key={i} i={i} clock={clock} selected={selected===i} onSelect={()=>onSelect(i)}/>)}{lanes.map((_,i)=><Forklift key={i} i={i} clock={clock}/>)}<CameraRig selected={selected} focus={focus} reset={reset} clock={clock}/>
 </Canvas>}

export default memo(PatioScene);
