import { useEffect, useMemo, useRef } from 'react';
import { Redirect } from 'wouter';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { hasModuleAccess } from '@/lib/module-access';
import { useViagens, useVeiculos, useMotoristas, type Viagem, type Veiculo, type Motorista } from '@/lib/store';
import { dashboardTemplate } from './dashboard3d-template';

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
    carregando: sorted.filter(v => v.status === 'CONCLUIDA' || v.status === 'ENTREGUE' || v.status === 'CARREGANDO')
      .map(v => vehicleInfo(v)),
    emViagem: sorted.filter(v => v.status === 'EM_TRANSITO').map(v => ({
      ...vehicleInfo(v), id: v.id, cidade: v.cidadeEntrega || '',
      origem: v.cidadeOrigem || 'Ipiranga do Norte, MT', rotas: v.rotas || [],
      distanciaKm: Number(v.distanciaKm) || 0, dataManifesto: v.dataManifesto || '',
    })),
  };
}

function Dashboard3D() {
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
    root.innerHTML = '<link rel="stylesheet" href="/dashboard-3d/ui.css?v=20261130-inline-2">' + dashboardTemplate;
    let cancelled = false;
    const moduleUrl = '/dashboard-3d/app.js?v=20261130-inline-2';
    void import(/* @vite-ignore */ moduleUrl).then(async module => {
      const mounted: DashboardInstance = await module.mountDashboard(root);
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
  return <div ref={host} className="block w-full min-w-0" />;
}

export default function Teste3D() {
  const { user } = useAuth();
  const configured = Boolean(user?.permissoes && Object.keys(user.permissoes).length > 0);
  const allowed = user && hasModuleAccess(user, 'TRANSPORTES') &&
    (user.role === 'ADMIN' || !configured || user.permissoes?.dashboard === true);
  return allowed ? <Layout><Dashboard3D /></Layout> : <Redirect to="/" replace />;
}
