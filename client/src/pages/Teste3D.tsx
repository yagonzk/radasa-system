import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Redirect } from 'wouter';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { hasModuleAccess } from '@/lib/module-access';
import { useViagens, useVeiculos, useMotoristas, type Viagem, type Veiculo, type Motorista } from '@/lib/store';
import { dashboardTemplate } from './dashboard3d-template';
import { mountDashboard } from '@/components/dashboard3d/app.js';
import dashboardCss from '@/components/dashboard3d/ui.css?inline';
import fontUrl from '@/components/dashboard3d/fonts/inter.woff2?url';
import truckUrl from '@/components/dashboard3d/iveco-tector-hero.png';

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

const dashboardMarkup = dashboardTemplate.replace('/dashboard-3d/iveco-tector-hero.png', truckUrl);
const localDashboardCss = dashboardCss.replace('__RADASA_FONT_URL__', fontUrl);

function DashboardContent({ root, data }: { root: ShadowRoot; data: PatioData }) {
  const instance = useRef<DashboardInstance | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  useEffect(() => {
    let cancelled = false;
    void mountDashboard(root).then((mounted: DashboardInstance) => {
      if (cancelled) mounted.dispose();
      else { instance.current = mounted; mounted.update(dataRef.current); }
    }).catch((error: unknown) => {
      console.error('Falha ao iniciar Dashboard 3D', error);
      const status = root.getElementById('data-status');
      if (status) status.textContent = 'Não foi possível iniciar o Dashboard 3D.';
    });
    return () => { cancelled = true; instance.current?.dispose(); instance.current = null; };
  }, [root]);
  useEffect(() => { instance.current?.update(data); }, [data]);
  return <><style>{localDashboardCss}</style><div dangerouslySetInnerHTML={{ __html: dashboardMarkup }} /></>;
}

function Dashboard3D() {
  const { items: viagens } = useViagens();
  const { items: veiculos } = useVeiculos();
  const { items: motoristas } = useMotoristas();
  const data = useMemo(() => latestByPlate(viagens, veiculos, motoristas), [viagens, veiculos, motoristas]);
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  useLayoutEffect(() => {
    if (host.current) setRoot(host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' }));
  }, []);
  return <div ref={host} className="block w-full min-w-0">{root && createPortal(<DashboardContent root={root} data={data} />, root)}</div>;
}

export default function Teste3D() {
  const { user } = useAuth();
  const configured = Boolean(user?.permissoes && Object.keys(user.permissoes).length > 0);
  const allowed = user && hasModuleAccess(user, 'TRANSPORTES') &&
    (user.role === 'ADMIN' || !configured || user.permissoes?.dashboard === true);
  return allowed ? <Layout><Dashboard3D /></Layout> : <Redirect to="/" replace />;
}
