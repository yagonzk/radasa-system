export const DEMO_CYCLE: number;
export type Phase='ENTRADA'|'CARREGANDO'|'SAIDA'|'AGUARDANDO';
export function truckPose(t:number,i:number):{x:number;z:number;phase:Phase};
export function loadingPercent(t:number,i:number):number;
export function createDemoTrucks():{id:string;placa:string;destino:string;capacidade:number}[];
export function normalizeTrips(rows:unknown):{id:string;placa:string;status:string;destino:string;codigo:string}[];
