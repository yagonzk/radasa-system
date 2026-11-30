import { useLayoutEffect, useMemo, useRef } from 'react';
import type { ThreeElements } from '@react-three/fiber';
import { InstancedMesh, Matrix4, Vector2 } from 'three';
import { jugProfile, JUG_HEIGHT, JUG_RADIUS, palletPositions } from './cargaGeometry.mjs';

type Position = [number, number, number];
type GroupProps = ThreeElements['group'];
const origin: Position[] = [[0,0,0]];

/** Um único draw call para os corpos e outro para as tampas, por conjunto. */
function Garrafoes({ positions, cheio = true }: { positions: Position[]; cheio?: boolean }) {
  const body = useRef<InstancedMesh>(null);
  const cap = useRef<InstancedMesh>(null);
  const profile = useMemo(() => jugProfile.map(([r,y]) => new Vector2(r,y)), []);
  useLayoutEffect(() => {
    const matrix = new Matrix4();
    positions.forEach(([x,y,z],i) => {
      body.current?.setMatrixAt(i,matrix.makeTranslation(x,y,z));
      cap.current?.setMatrixAt(i,matrix.makeTranslation(x,y+JUG_HEIGHT+.004,z));
    });
    for(const mesh of [body.current,cap.current]) if(mesh){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  },[positions,cheio]);
  if (!positions.length) return null;
  return <>
    <instancedMesh key={`body-${positions.length}`} ref={body} args={[undefined,undefined,positions.length]} castShadow receiveShadow>
      <latheGeometry args={[profile,32]} />
      <meshPhysicalMaterial color={cheio?'#49a9e6':'#72bdec'} roughness={.23} metalness={.02} clearcoat={.8} clearcoatRoughness={.16} transparent opacity={cheio ? .91 : .73} />
    </instancedMesh>
    {cheio && <instancedMesh key={`cap-${positions.length}`} ref={cap} args={[undefined,undefined,positions.length]} castShadow>
      <cylinderGeometry args={[.041,.041,.018,16]} />
      <meshStandardMaterial color="#194f9f" roughness={.48} />
    </instancedMesh>}
  </>;
}

export function Garrafao20L({cheio=true,...props}: GroupProps & {cheio?:boolean}) {
  return <group {...props}><Garrafoes positions={origin} cheio={cheio}/></group>;
}

/** Quantidade ilustrada, não equivale à capacidade de carga real. */
export function PalletGarrafao20L({quantidade=9,colunas=3,linhas=3,cheio=true,...props}: GroupProps & {quantidade?:number;colunas?:number;linhas?:number;cheio?:boolean}) {
  const positions=useMemo(()=>palletPositions(quantidade,colunas,linhas),[quantidade,colunas,linhas]);
  const width=(Number.isInteger(colunas)&&colunas>=1&&colunas<=20?colunas:3)*(JUG_RADIUS*2+.025)+.035;
  const depth=(Number.isInteger(linhas)&&linhas>=1&&linhas<=20?linhas:3)*(JUG_RADIUS*2+.025)+.035;
  return <group {...props}>
    {[-.32,0,.32].map(x=><mesh key={`base-${x}`} position={[x*width,.027,0]} castShadow receiveShadow><boxGeometry args={[width*.16,.054,depth]}/><meshStandardMaterial color="#785331" roughness={.92}/></mesh>)}
    {Array.from({length:5},(_,i)=><mesh key={`deck-${i}`} position={[0,.074,(i-2)*depth/5]} castShadow receiveShadow><boxGeometry args={[width,.042,depth*.185]}/><meshStandardMaterial color="#b28a58" roughness={.85}/></mesh>)}
    <Garrafoes positions={positions} cheio={cheio}/>
  </group>;
}
