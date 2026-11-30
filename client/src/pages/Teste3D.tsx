import { Component, lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Box, Truck, Warehouse, RefreshCw, ArrowUpRight } from 'lucide-react';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { useViagens, type Viagem } from '@/lib/store';
import { Link, Redirect } from 'wouter';

const PatioScene = lazy(() => import('@/components/patio3d/PatioScene'));
type Slot = { placa: string; status: string; destino: string; viagem?: Viagem };
const DOCKS = 5;
function latestByPlate(viagens: Viagem[]): Slot[] {
  const latest = new Map<string, Viagem>();
  for (const viagem of viagens) {
    const placa = viagem.placa?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!placa) continue;
    const previous = latest.get(placa);
    if (!previous || (viagem.dataManifesto || '').localeCompare(previous.dataManifesto || '') > 0 ||
      (viagem.dataManifesto || '') === (previous.dataManifesto || '') &&
      (viagem.createdAt || '').localeCompare(previous.createdAt || '') > 0) latest.set(placa, viagem);
  }
  return [...latest.values()]
    .sort((a, b) => (b.dataManifesto || '').localeCompare(a.dataManifesto || '') ||
      (b.createdAt || '').localeCompare(a.createdAt || '') || a.placa.localeCompare(b.placa))
    .slice(0, DOCKS)
    .map(viagem => ({ placa: viagem.placa, viagem,
      status: viagem.status === 'EM_TRANSITO' ? 'Em viagem' :
        viagem.status === 'FINALIZADA' || viagem.status === 'ENTREGUE' || viagem.status === 'CARREGANDO' ? 'Carregando' :
        viagem.status === 'CANCELADA' ? 'Cancelada' : 'Aguardando',
      destino: viagem.cidadeEntrega || 'Destino não informado' }));
}
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="grid h-full place-items-center p-6 text-center">Visualização 3D indisponível. Consulte as docas ao lado.</div> : this.props.children; }
}
export default function Teste3D() {
  const { user } = useAuth();
  const configured = !!user?.permissoes && Object.keys(user.permissoes).length > 0;
  const allowed = !!user && (user.role === 'ADMIN' || !configured || user.permissoes?.dashboard === true);
  return allowed ? <Layout><Dashboard3D /></Layout> : <Redirect to="/" replace />;
}
function Dashboard3D() {
  const { items: viagens, refresh } = useViagens();
  const slots = useMemo(() => latestByPlate(viagens), [viagens]);
  const [selected, setSelected] = useState(0);
  const [updating, setUpdating] = useState(false);
  const current = slots[selected];
  const update = async () => { setUpdating(true); try { await refresh(); } finally { setUpdating(false); } };
  return <div className="mx-auto w-full max-w-[1700px] space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-primary"><Box className="size-4" /> Operação</div><h1 className="mt-1 text-2xl font-bold sm:text-3xl">Dashboard 3D</h1><p className="mt-1 text-sm text-muted-foreground">Pátio com cinco docas e o acerto mais recente de cada placa.</p></div><button type="button" disabled={updating} onClick={() => void update()} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className={`size-4 ${updating ? 'animate-spin' : ''}`} />Atualizar</button></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{([["Docas", DOCKS, Warehouse], ["Placas exibidas", slots.length, Truck], ["Carregando", slots.filter(s => s.status === 'Carregando').length, Box]] as const).map(([label, value, Icon]) => <div key={String(label)} className="rounded-xl border bg-card p-4"><div className="flex items-center justify-between text-xs text-muted-foreground">{String(label)}<Icon className="size-4" /></div><strong className="mt-2 block text-2xl">{String(value).padStart(2, '0')}</strong></div>)}</div>
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#142536] text-white shadow-xl"><div className="grid lg:grid-cols-[minmax(0,1fr)_290px]"><div className="relative h-[440px] min-w-0 bg-[#dce6ef] sm:h-[580px] xl:h-[630px]"><SceneBoundary><Suspense fallback={<div className="grid h-full place-items-center text-slate-700">Carregando cenário 3D…</div>}><PatioScene slots={slots} selected={selected} onSelect={setSelected} /></Suspense></SceneBoundary><div className="pointer-events-none absolute left-3 top-3 rounded-xl bg-white/85 px-3 py-2 text-xs text-slate-800 shadow-sm"><strong className="block">RADASA · PÁTIO 01</strong>5 docas · representação visual</div></div><aside className="space-y-4 p-4"><div className="text-xs font-bold uppercase tracking-widest text-sky-300">Docas</div><div className="space-y-2">{Array.from({ length: DOCKS }, (_, i) => { const slot = slots[i]; return <button type="button" key={i} onClick={() => setSelected(i)} aria-pressed={selected === i} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${selected === i ? 'border-sky-400 bg-sky-400/10' : 'border-slate-700'}`}><Truck className="size-5 shrink-0 text-sky-300" /><span className="min-w-0 flex-1"><strong className="block text-xs">{slot?.placa || 'Doca livre'}</strong><span className="block truncate text-[11px] text-slate-400">{slot?.status || 'Sem acerto'}</span></span><span className="text-xs">{String(i + 1).padStart(2, '0')}</span></button>; })}</div><div className="rounded-xl border border-slate-700 bg-slate-900/35 p-4 text-sm"><div className="text-xs text-slate-400">DOCA {String(selected + 1).padStart(2, '0')}</div><strong className="mt-1 block text-lg">{current?.placa || 'Doca livre'}</strong><div className="text-sky-300">{current?.status || 'Sem acerto'}</div>{current && <div className="mt-3 text-xs">Destino: {current.destino}</div>}</div><p className="text-xs leading-relaxed text-slate-400">Posições e cargas do cenário são ilustrativas. O status e o destino vêm dos acertos cadastrados.</p></aside></div></section>
    <Link href="/viagens" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Abrir acertos de viagem <ArrowUpRight className="size-4" /></Link>
  </div>;
}
