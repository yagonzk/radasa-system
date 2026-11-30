import { useEffect, useMemo, useRef, useState } from 'react';
import { Redirect } from 'wouter';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { hasModuleAccess } from '@/lib/module-access';
import { useViagens, useVeiculos, useMotoristas, type Viagem, type Veiculo, type Motorista } from '@/lib/store';
import { dashboardTemplate } from './dashboard3d-template';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RouteMap } from '@/components/dashboard3d/RouteMap';

type VehicleInfo = { placa: string; modelo: string; marca: string; ano: string; motorista: string };
type LoadingInfo = VehicleInfo;
type TripInfo = VehicleInfo & { id: string; cidade: string; origem: string; rotas: string[]; distanciaKm: number; dataManifesto: string };
type PatioData = { carregando: LoadingInfo[]; emViagem: TripInfo[] };
type DashboardInstance = { update: (data: PatioData) => void; dispose: () => void };
const plateKey = (value?: string) => (value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function latestByPlate(viagens: Viagem[], veiculos: Veiculo[], motoristas: Motorista[]): PatioData {
  const latest = new Map<string, Viagem>();
  for (const viagem of viagens) {
    const plate = plateKey(viagem.placa);
    if (!plate) continue;
    const previous = latest.get(plate);
    if (!previous || (viagem.dataManifesto || '').localeCompare(previous.dataManifesto || '') > 0 ||
      (viagem.dataManifesto || '') === (previous.dataManifesto || '') &&
      ((viagem.createdAt || '').localeCompare(previous.createdAt || '') > 0 ||
      viagem.createdAt === previous.createdAt && viagem.id.localeCompare(previous.id) > 0)) latest.set(plate, viagem);
  }
  const vehiclesByPlate = new Map(veiculos.map(v => [plateKey(v.placa), v]));
  const driversById = new Map(motoristas.map(m => [m.id, m.nome]));
  const sorted = [...latest.values()].sort((a, b) =>
    (b.dataManifesto || '').localeCompare(a.dataManifesto || '') ||
    (b.createdAt || '').localeCompare(a.createdAt || '') || b.id.localeCompare(a.id));
  const vehicleInfo = (v: Viagem): VehicleInfo => {
    const vehicle = vehiclesByPlate.get(plateKey(v.placa));
    return { placa: v.placa, modelo: vehicle?.modelo || '', marca: vehicle?.marca || '',
      ano: String(vehicle?.anoModelo || vehicle?.anoFabricacao || ''),
      motorista: driversById.get(v.motoristaId) || '' };
  };
  return {
    carregando: sorted.filter(v => ['CONCLUIDA', 'FINALIZADA', 'ENTREGUE', 'CARREGANDO'].includes(v.status || ''))
      .map(v => vehicleInfo(v)),
    emViagem: sorted.filter(v => v.status === 'EM_TRANSITO').map(v => ({
      ...vehicleInfo(v), id: v.id, cidade: v.cidadeEntrega || '',
      origem: v.cidadeOrigem || 'Ipiranga do Norte, MT', rotas: v.rotas || [],
      distanciaKm: Number(v.distanciaKm) || 0, dataManifesto: v.dataManifesto || '',
    })),
  };
}

function Dashboard3D() {
  const [selected, setSelected] = useState<{ info: VehicleInfo | TripInfo; traveling: boolean } | null>(null);
  const { items: viagens } = useViagens();
  const { items: veiculos } = useVeiculos();
  const { items: motoristas } = useMotoristas();
  const data = useMemo(() => latestByPlate(viagens, veiculos, motoristas), [viagens, veiculos, motoristas]);
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<DashboardInstance | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const root = element.shadowRoot ?? element.attachShadow({ mode: 'open' });
    root.innerHTML = '<link rel="stylesheet" href="/dashboard-3d/ui.css?v=20261130-popup-1">' + dashboardTemplate;
    let cancelled = false;
    const moduleUrl = '/dashboard-3d/app.js?v=20261130-popup-1';
    void import(/* @vite-ignore */ moduleUrl).then(async module => {
      const mounted: DashboardInstance = await module.mountDashboard(root, (info: VehicleInfo | TripInfo, traveling: boolean) => setSelected({ info, traveling }));
      if (cancelled) mounted.dispose();
      else { instance.current = mounted; mounted.update(dataRef.current); }
    }).catch((error: unknown) => {
      console.error('Falha ao iniciar Dashboard 3D', error);
      const status = root.getElementById('data-status');
      if (status) status.textContent = 'Não foi possível iniciar o Dashboard 3D.';
    });
    return () => { cancelled = true; instance.current?.dispose(); instance.current = null; };
  }, []);
  useEffect(() => { instance.current?.update(data); }, [data]);
  const info = selected?.info;
  const trip = selected?.traveling ? info as TripInfo : null;
  return <>
    <div ref={host} className="block w-full min-w-0" />
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}>
      <DialogContent className="max-h-[90vh] max-w-[980px] overflow-y-auto p-0 sm:p-0">
        {info && <div className="p-5 sm:p-7 space-y-5 text-slate-800">
          <DialogHeader className="pr-10"><div className="text-xs font-bold tracking-widest text-blue-700">RADASA · ACOMPANHAMENTO</div><DialogTitle className="text-2xl">Situação da carga</DialogTitle></DialogHeader>
          <section className="relative overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-slate-50 to-blue-100 px-5 pt-5">
            <div className="flex items-center justify-between gap-3"><span className="rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-700">{trip ? 'Em viagem' : 'Carregando'}</span><strong className="text-lg text-blue-950">{info.placa}</strong></div>
            <img src="/dashboard-3d/iveco-tector-hero.png" alt="Caminhão baú ilustrativo" className="mx-auto h-44 w-full object-contain sm:h-64" />
            <div className="border-t border-blue-200 py-3 text-sm font-semibold text-blue-900">{[info.marca, info.modelo].filter(Boolean).join(' ') || 'Veículo cadastrado'} <span className="float-right text-xs font-normal text-slate-500">Imagem ilustrativa</span></div>
          </section>
          <section className="rounded-2xl border bg-white p-5"><h3 className="mb-4 text-lg font-bold">Veículo</h3><div className="grid grid-cols-2 gap-4 text-sm">{[['Placa',info.placa],['Marca e modelo',[info.marca,info.modelo].filter(Boolean).join(' ')],['Ano',info.ano],['Motorista',info.motorista]].map(([label,value]) => <div key={label} className="border-t pt-2"><div className="text-slate-500">{label}</div><strong>{value || 'Não informado'}</strong></div>)}</div></section>
          {trip && <section className="rounded-2xl border bg-white p-5"><h3 className="text-lg font-bold">Rota cadastrada</h3><p className="mb-4 text-xs text-slate-500">Trajeto rodoviário estimado · sem rastreamento em tempo real</p><div className="mb-4 grid grid-cols-2 gap-3 text-sm"><div><span className="text-slate-500">Data do manifesto</span><div className="font-semibold">{trip.dataManifesto ? new Date(trip.dataManifesto + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}</div></div><div><span className="text-slate-500">Distância cadastrada</span><div className="font-semibold">{trip.distanciaKm.toLocaleString('pt-BR')} km</div></div></div><RouteMap key={trip.id} points={[trip.origem, ...trip.rotas, trip.cidade].filter(Boolean)} /><div className="mt-4 flex flex-wrap gap-2 text-xs">{[trip.origem,...trip.rotas,trip.cidade].filter(Boolean).map((place,index) => <span key={index} className="rounded-full bg-slate-100 px-3 py-1">{index === 0 ? 'Origem: ' : index === trip.rotas.length + 1 ? 'Destino: ' : 'Parada: '}{place}</span>)}</div></section>}
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}

export default function Teste3D() {
  const { user } = useAuth();
  const configured = Boolean(user?.permissoes && Object.keys(user.permissoes).length > 0);
  const allowed = user && hasModuleAccess(user, 'TRANSPORTES') &&
    (user.role === 'ADMIN' || !configured || user.permissoes?.dashboard === true);
  return allowed ? <Layout><Dashboard3D /></Layout> : <Redirect to="/" replace />;
}
