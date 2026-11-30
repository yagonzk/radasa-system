import { memo, useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PalletGarrafao20L } from './Garrafao20L';


type Vec=[number,number,number];
const colors=['#e7eef5','#1076ae','#d5dde7','#e7eef5','#1076ae'];
const lanes=[-11,-5.5,0,5.5,11];
type Slot={placa:string;status:string;destino:string};
function Block({p,s,c,metal=0,rough=.7}:{p:Vec;s:Vec;c:string;metal?:number;rough?:number}){return <mesh position={p} castShadow receiveShadow><boxGeometry args={s}/><meshStandardMaterial color={c} metalness={metal} roughness={rough}/></mesh>}
function Wheel({p,r=.43}:{p:Vec;r?:number}){return <group position={p} rotation={[0,0,Math.PI/2]}><mesh castShadow><cylinderGeometry args={[r,r,.27,20]}/><meshStandardMaterial color="#17232b" roughness={.9}/></mesh><mesh position={[0,.15,0]}><cylinderGeometry args={[r*.55,r*.55,.035,16]}/><meshStandardMaterial color="#a1adba" metalness={.65} roughness={.3}/></mesh></group>}
function Truck({i,slot,selected,onSelect}:{i:number;slot:Slot;selected:boolean;onSelect:()=>void}){
 return <group position={[lanes[i],.13,slot.status==='Carregando'?0:11]} onClick={e=>{e.stopPropagation();onSelect();}}>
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
  <group>{[-.5,.5].flatMap((x,k)=>[-2,-.9].map((z,j)=><PalletGarrafao20L key={`${k}-${j}`} position={[x,.96,z]} quantidade={9}/>))}</group>
  {[-1,1].flatMap(side=>[2.05,-1.65,-2.5].map(z=><Wheel key={`${side}-${z}`} p={[side*1.09,.43,z]}/>))}
  {selected&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.02,0]}><ringGeometry args={[3.15,3.23,64]}/><meshBasicMaterial color="#3cc6ff" transparent opacity={.8}/></mesh>}
 </group>
}
function Warehouse(){return <group>
 <Block p={[0,.18,-7.6]} s={[32,.36,7.5]} c="#bcc8d2"/>
 <Block p={[0,2.7,-11.2]} s={[32,5.2,.28]} c="#b0becb"/>
 {[-16,16].map(x=><Block key={x} p={[x,2.7,-7.5]} s={[.25,5.2,7.4]} c="#b0becb"/>)}
 <Block p={[0,5.36,-8.2]} s={[32.55,.25,6.6]} c="#607b91" metal={.2}/>
 {Array.from({length:23},(_,i)=><Block key={i} p={[(i-11)*1.43,5.52,-8.2]} s={[.045,.065,6.55]} c="#9badbf"/>)}
 <Block p={[0,4.65,-4.1]} s={[32,.98,.27]} c="#d7e2ed"/>
 <Block p={[0,4.65,-3.93]} s={[12,.53,.045]} c="#176897"/>
 {[-15.8,-13.75,-8.25,-2.75,2.75,8.25,13.75,15.8].map(x=><Block key={x} p={[x,2.25,-4.1]} s={[.32,4.5,.36]} c="#8ba0b3"/>)}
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
 <Block p={[0,-.19,1.5]} s={[36,.38,30]} c="#7d91a2"/>
 <Block p={[0,.015,3.5]} s={[33,.03,16.2]} c="#aab8c3"/>
 <gridHelper args={[35,35,'#879bac','#9caebc']} position={[0,.035,2]}/>
 {lanes.map(x=><group key={x}>{[-1.88,1.88].map(dx=><Block key={dx} p={[x+dx,.05,3.8]} s={[.065,.025,13.8]} c="#eec65a"/>)}{[2,5,8,11].map(z=><Block key={z} p={[x,.055,z]} s={[.075,.02,1.1]} c="#edf4fa"/>)}</group>)}
 {Array.from({length:7},(_,i)=><Block key={i} p={[-9.4+i*.52,.05,12.3]} s={[.25,.025,1.55]} c="#e5ecf3"/>)}
 {[-16.7,16.7].map(x=><group key={x}><Block p={[x,.12,4]} s={[.25,.24,17]} c="#e3eaf0"/>{[-.7,3,6.7,10.4].map(z=><group key={z} position={[x>0?15:-15,.13,z]}><PalletGarrafao20L quantidade={9} cheio={x<0}/><PalletGarrafao20L position={[0,0,1.04]} quantidade={9} cheio={x<0}/></group>)}</group>)}
 <Warehouse/>
 </group>}
function CameraRig(){const {camera,gl}=useThree();useEffect(()=>{const c=new OrbitControls(camera,gl.domElement);c.target.set(0,0,1);c.enableDamping=true;c.minDistance=8;c.maxDistance=85;c.maxPolarAngle=Math.PI/2.1;c.update();return()=>c.dispose();},[camera,gl]);return null;}
function PatioScene({slots,selected,onSelect}:{slots:Slot[];selected:number;onSelect:(i:number)=>void}){return <Canvas shadows dpr={[1,1.5]} camera={{position:[37,29,39],fov:42,near:.1,far:140}} gl={{antialias:true,alpha:false,powerPreference:'high-performance'}} fallback={<div className="grid h-full place-items-center text-slate-700">WebGL indisponível. Consulte as docas ao lado.</div>}>
 <color attach="background" args={['#dce6ef']}/><fog attach="fog" args={['#dce6ef',65,120]}/><ambientLight intensity={1.35}/><hemisphereLight args={['#e9f4ff','#718493',1.5]}/><directionalLight position={[-15,24,12]} intensity={2.6} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={22} shadow-camera-bottom={-22} shadow-bias={-.0005}/><Yard/>{slots.map((slot,i)=><Truck key={slot.placa} i={i} slot={slot} selected={selected===i} onSelect={()=>onSelect(i)}/>)}<CameraRig/>
 </Canvas>}
export default memo(PatioScene);
