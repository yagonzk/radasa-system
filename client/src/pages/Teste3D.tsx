import { useEffect, useMemo, useRef } from 'react';
import { Redirect } from 'wouter';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { hasModuleAccess } from '@/lib/module-access';
import { useViagens, type Viagem } from '@/lib/store';
import { dashboardTemplate } from './dashboard3d-template';

type PatioData = { carregando: { placa: string }[]; emViagem: { placa: string; cidade: string }[] };
type DashboardInstance = { update: (data: PatioData) => void; dispose: () => void };

function latestByPlate(viagens: Viagem[]): PatioData {
  const latest = new Map<string, Viagem>();
  for (const viagem of viagens) {
    const plate = viagem.placa?.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!plate) continue;
    const previous = latest.get(plate);
    if (!previous || (viagem.dataManifesto || '').localeCompare(previous.dataManifesto || '') > 0 ||
      (viagem.dataManifesto || '') === (previous.dataManifesto || '') &&
      ((viagem.createdAt || '').localeCompare(previous.createdAt || '') > 0 ||
      viagem.createdAt === previous.createdAt && viagem.id.localeCompare(previous.id) > 0)) latest.set(plate, viagem);
  }
  const sorted = [...latest.values()].sort((a, b) =>
    (b.dataManifesto || '').localeCompare(a.dataManifesto || '') ||
    (b.createdAt || '').localeCompare(a.createdAt || '') || b.id.localeCompare(a.id));
  return {
    carregando: sorted.filter(v => v.status === 'FINALIZADA' || v.status === 'ENTREGUE').map(v => ({ placa: v.placa })),
    emViagem: sorted.filter(v => v.status === 'EM_TRANSITO').map(v => ({ placa: v.placa, cidade: v.cidadeEntrega || '' })),
  };
}

function Dashboard3D() {
  const { items: viagens } = useViagens();
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<DashboardInstance | null>(null);
  const data = useMemo(() => latestByPlate(viagens), [viagens]);
  const dataRef = useRef(data);
  dataRef.current = data;
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const root = element.shadowRoot ?? element.attachShadow({ mode: 'open' });
    root.innerHTML = '<link rel="stylesheet" href="/dashboard-3d/ui.css">' + dashboardTemplate;
    let cancelled = false;
    const moduleUrl = '/dashboard-3d/app.js';
    void import(/* @vite-ignore */ moduleUrl).then(async module => {
      const mounted: DashboardInstance = await module.mountDashboard(root);
      if (cancelled) mounted.dispose();
      else { instance.current = mounted; mounted.update(dataRef.current); }
    }).catch(error => {
      console.error('Falha ao carregar Dashboard 3D', error);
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
