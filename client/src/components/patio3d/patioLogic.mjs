export const DEMO_CYCLE = 60;
const lerp=(a,b,t)=>a+(b-a)*Math.max(0,Math.min(1,t));
const phaseTime=(t,i)=>((t+i*7)%DEMO_CYCLE+DEMO_CYCLE)%DEMO_CYCLE;
export function truckPose(t,i){
 const p=phaseTime(t,i),x=(i-1)*5.5;
 if(p<14)return {x,z:lerp(11,0,p/14),phase:'ENTRADA'};
 if(p<42)return {x,z:0,phase:'CARREGANDO'};
 if(p<56)return {x,z:lerp(0,11,(p-42)/14),phase:'SAIDA'};
 return {x,z:11,phase:'AGUARDANDO'};
}
export function loadingPercent(t,i){const p=phaseTime(t,i);return Math.round(Math.max(0,Math.min(1,(p-14)/26))*100);}
export function createDemoTrucks(){return ['Sinop','Sorriso','Cuiabá'].map((destino,i)=>({id:`demo-${i+1}`,placa:`DEMO 0${i+1}`,destino,capacidade:1200+i*120}));}
export function normalizeTrips(rows){return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==='string').map(r=>({id:r.id,placa:String(r.placa||'—'),status:String(r.status||'—'),destino:String(r.destino||'—'),codigo:String(r.codigo||'—')})):[];}
