import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import {
  ArrowLeft,
  Droplets,
  History,
  PackagePlus,
  Pencil,
  RefreshCw,
  Search,
  ShoppingCart,
  Warehouse,
  Plus,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { verificarAnexo } from '@/lib/piscinas-anexo';
import { money, number } from '@/lib/piscinas-format';
import type { Produto, Movimento, HistoricoPagina } from '@/components/piscinas/types';
import { PiscinaProdutoDialog, PiscinaMovimentoDialog } from '@/components/piscinas/PiscinasDialogs';
import { PiscinasHistorico } from '@/components/piscinas/PiscinasHistorico';

const blankProduct = {
  nome: '',
  categoria: 'Produtos químicos',
  unidade: 'UN',
  precoVenda: '0',
  custo: '0',
  estoqueMinimo: '0',
};

const blankMove = {
  produtoId: '',
  quantidade: '1',
  valorUnitario: '',
  cliente: '',
  observacao: '',
};

export default function PiscinasHome() {
  const { user, logout } = useAuth();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [historico, setHistorico] = useState<Movimento[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const productKeyRef = useRef('');
  const operationKeyRef = useRef('');
  const [histPage, setHistPage] = useState(1);
  const [histTotal, setHistTotal] = useState(0);
  const [histPages, setHistPages] = useState(0);
  const podeEditar = !!user && ['ADMIN', 'GERENTE', 'USER'].includes(user.role);
  const [tab, setTab] = useState<'estoque' | 'historico'>('estoque');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<string | null>(null);

  const [produtoDialogOpen, setProdutoDialogOpen] = useState(false);
  const [movimentoDialogOpen, setMovimentoDialogOpen] = useState(false);
  const [movimentoTipo, setMovimentoTipo] = useState<'ENTRADA' | 'VENDA'>('ENTRADA');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ url: string; nome: string; mime: string } | null>(null);
  useEffect(() => () => { if (preview) window.URL.revokeObjectURL(preview.url); }, [preview]);


  const [p, setP] = useState({ ...blankProduct });
  const [m, setM] = useState({ ...blankMove });

  const carregar = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const [a, b] = await Promise.all([api.get<Produto[]>('/piscinas/produtos'), api.get<HistoricoPagina>('/piscinas/movimentacoes', { params: { page, limit: 40 } })]);
      setProdutos(a.data);
      setHistorico(b.data.items);
      setHistTotal(b.data.total);
      setHistPages(b.data.totalPages);
    } catch {
      toast.error('Não foi possível carregar os dados de Piscinas. Confira a migração do banco e a licença.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void carregar(histPage);
  }, [carregar, histPage]);

  const saldoTotal = produtos.reduce((a, x) => a + Number(x.saldo), 0);
  const estoqueValor = produtos.reduce((a, x) => a + Number(x.saldo) * Number(x.custo), 0);
  const estoqueBaixo = produtos.filter((x) => x.ativo && Number(x.saldo) <= Number(x.estoqueMinimo)).length;
  const filtered = useMemo(
    () => produtos.filter((x) => `${x.nome} ${x.categoria}`.toLowerCase().includes(search.toLowerCase())),
    [produtos, search],
  );

  const resetProdutoForm = () => {
    setP({ ...blankProduct });
    setEditing(null);
  };

  const openProdutoDialog = (produto?: Produto) => {
    if (produto) {
      setEditing(produto.id);
      setP({
        nome: produto.nome,
        categoria: produto.categoria,
        unidade: produto.unidade,
        precoVenda: String(produto.precoVenda),
        custo: String(produto.custo),
        estoqueMinimo: String(produto.estoqueMinimo),
      });
    } else {
      resetProdutoForm();
    }
    productKeyRef.current = crypto.randomUUID();
    setProdutoDialogOpen(true);
  };

  const openMovimentoDialog = (tipo: 'ENTRADA' | 'VENDA') => {
    setMovimentoTipo(tipo);
    setM({ ...blankMove, produtoId: produtos[0]?.id ?? '' });
    setAttachment(null);
    operationKeyRef.current = crypto.randomUUID();
    setMovimentoDialogOpen(true);
  };

  const submitProduto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current || !podeEditar) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const data = {
        ...p,
        precoVenda: Number(p.precoVenda),
        custo: Number(p.custo),
        estoqueMinimo: Number(p.estoqueMinimo),
      };
      if (editing) await api.put(`/piscinas/produtos/${editing}`, data);
      else await api.post('/piscinas/produtos', data, { headers: { 'Idempotency-Key': productKeyRef.current } });
      toast.success(editing ? 'Produto atualizado.' : 'Produto cadastrado.');
      setProdutoDialogOpen(false);
      resetProdutoForm();
      await carregar(histPage);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Erro ao salvar produto.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const submitMovimento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current || !podeEditar) return;
    if (!m.produtoId) {
      toast.error('Selecione um produto.');
      return;
    }
    if (movimentoTipo === 'ENTRADA' && !attachment) {
      toast.error('Anexe a nota fiscal em PDF da entrada.');
      return;
    }
    if (movimentoTipo === 'VENDA' && !attachment) {
      toast.error('Anexe o documento da venda (foto ou PDF).');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('produtoId', m.produtoId);
      formData.append('tipo', movimentoTipo);
      formData.append('quantidade', m.quantidade);
      if (m.valorUnitario !== '') formData.append('valorUnitario', m.valorUnitario);
      formData.append('cliente', m.cliente);
      formData.append('observacao', m.observacao);
      if (attachment) formData.append('arquivo', attachment);

      await api.post('/piscinas/movimentacoes', formData, {
        headers: { 'Content-Type': 'multipart/form-data', 'Idempotency-Key': operationKeyRef.current },
      });

      toast.success(movimentoTipo === 'VENDA' ? 'Venda registrada e estoque baixado.' : 'Entrada registrada com sucesso.');
      setMovimentoDialogOpen(false);
      setM({ ...blankMove });
      setAttachment(null);
      setHistPage(1);
      await carregar(1);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Erro ao registrar movimentação.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const escolherAnexo = (file?: File | null) => {
    if (savingRef.current) return;
    setAttachment(null); // Nunca manter o arquivo anterior após uma seleção inválida.
    if (!file) return;
    const erro = verificarAnexo(file, movimentoTipo);
    if (erro) { toast.error(erro); return; }
    setAttachment(file);
  };

  const obterAnexo = async (id: string, mime?: string | null) => {
    const response = await api.get<Blob>(`/piscinas/movimentacoes/${id}/anexo`, { responseType: 'blob' });
    return new Blob([response.data], { type: mime || response.data.type || 'application/pdf' });
  };

  const visualizarAnexo = async (movimento: Movimento) => {
    try {
      const blob = await obterAnexo(movimento.id, movimento.anexoMime);
      const url = window.URL.createObjectURL(blob);
      setPreview({ url, mime: blob.type, nome: movimento.anexoNome || 'Comprovante' });
    } catch {
      toast.error('Não foi possível visualizar o anexo.');
    }
  };

  const baixarAnexo = async (id: string, nome?: string | null, mime?: string | null) => {
    try {
      const blob = await obterAnexo(id, mime);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = nome || 'comprovante';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 30_000);
    } catch {
      toast.error('Não foi possível baixar o anexo.');
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card px-4 py-4 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/modulos" className="rounded-lg border p-2" aria-label="Voltar aos módulos">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600">
              <Droplets />
            </span>
            <div>
              <h1 className="text-xl font-bold">Radasa Piscinas</h1>
              <p className="text-xs text-muted-foreground">Controle simples de estoque, entradas, vendas e histórico</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden sm:inline text-muted-foreground">{user?.name}</span>
            <Button variant="outline" size="sm" onClick={() => void carregar(histPage)}>
              <RefreshCw className="mr-2 h-4 w-4" />Atualizar
            </Button>
            <Button variant="ghost" size="sm" onClick={logout}>Sair</Button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:px-8">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Produtos cadastrados', value: produtos.length, icon: Warehouse },
            { label: 'Unidades em estoque', value: number(saldoTotal), icon: PackagePlus },
            { label: 'Valor de custo em estoque', value: money(estoqueValor), icon: ShoppingCart },
          ].map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="flex items-center gap-3 p-5">
                <Icon className="h-6 w-6 text-cyan-600" />
                <div>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <strong className="text-xl">{value}</strong>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {estoqueBaixo > 0 && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
            Atenção: {estoqueBaixo} produto(s) no estoque mínimo ou abaixo dele.
          </div>
        )}

        <nav className="flex flex-wrap gap-2">
          <Button variant={tab === 'estoque' ? 'default' : 'outline'} onClick={() => setTab('estoque')}>
            <Warehouse className="mr-2 h-4 w-4" />Estoque
          </Button>
          <Button variant={tab === 'historico' ? 'default' : 'outline'} onClick={() => setTab('historico')}>
            <History className="mr-2 h-4 w-4" />Histórico
          </Button>
        </nav>

        {tab === 'estoque' && (
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="font-semibold">Estoque atual</h2>
                  <p className="text-sm text-muted-foreground">Acompanhe os produtos e registre entradas e vendas quando necessário.</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input className="w-full pl-9 sm:w-64" placeholder="Buscar produto..." value={search} onChange={(e) => setSearch(e.target.value)} />
                  </div>
                  {podeEditar && <Button variant="outline" onClick={() => openMovimentoDialog('ENTRADA')}>
                    <PackagePlus className="mr-2 h-4 w-4" />Registrar entrada
                  </Button>}
                  {podeEditar && <Button variant="outline" onClick={() => openMovimentoDialog('VENDA')}>
                    <ShoppingCart className="mr-2 h-4 w-4" />Registrar venda
                  </Button>}
                  {podeEditar && <Button onClick={() => openProdutoDialog()}>
                    <Plus className="mr-2 h-4 w-4" />Cadastrar produto
                  </Button>}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="p-3">Produto</th>
                      <th className="p-3">Categoria</th>
                      <th className="p-3">Saldo</th>
                      <th className="p-3">Preço de venda</th>
                      <th className="p-3">Custo</th>
                      <th className="p-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((x) => (
                      <tr key={x.id} className="border-b last:border-b-0">
                        <td className="p-3 font-medium">{x.nome}</td>
                        <td className="p-3">{x.categoria}</td>
                        <td className={`p-3 font-semibold ${Number(x.saldo) <= Number(x.estoqueMinimo) ? 'text-amber-600' : ''}`}>
                          {number(x.saldo)} {x.unidade}
                        </td>
                        <td className="p-3">{money(x.precoVenda)}</td>
                        <td className="p-3">{money(x.custo)}</td>
                        <td className="p-3 text-right">
                          {podeEditar && <Button size="sm" variant="outline" onClick={() => openProdutoDialog(x)}>
                            <Pencil className="mr-2 h-4 w-4" />Editar
                          </Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!filtered.length && <p className="p-8 text-center text-muted-foreground">Nenhum produto encontrado.</p>}
              </div>
            </CardContent>
          </Card>
        )}

        {!podeEditar && <p className="text-sm text-muted-foreground">Modo somente leitura. Você pode consultar o estoque e os comprovantes, mas não alterá-los.</p>}

        {tab === 'historico' && <PiscinasHistorico
          historico={historico} histTotal={histTotal} histPage={histPage} histPages={histPages}
          loading={loading} setHistPage={setHistPage} visualizarAnexo={visualizarAnexo} baixarAnexo={baixarAnexo}
        />}

        {loading && <p className="text-sm text-muted-foreground">Atualizando dados...</p>}
      </section>

      <PiscinaProdutoDialog
        produtoDialogOpen={produtoDialogOpen}
        setProdutoDialogOpen={setProdutoDialogOpen}
        editing={editing}
        p={p}
        setP={setP}
        saving={saving}
        submitProduto={submitProduto}
        resetProdutoForm={resetProdutoForm}
      />
      <PiscinaMovimentoDialog
        movimentoDialogOpen={movimentoDialogOpen}
        setMovimentoDialogOpen={setMovimentoDialogOpen}
        movimentoTipo={movimentoTipo}
        produtos={produtos}
        m={m}
        setM={setM}
        attachment={attachment}
        setAttachment={setAttachment}
        saving={saving}
        submitMovimento={submitMovimento}
        escolherAnexo={escolherAnexo}
      />
      <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Visualizar comprovante</DialogTitle>
            <DialogDescription>{preview?.nome}</DialogDescription>
          </DialogHeader>
          {preview?.mime.startsWith('image/') ? (
            <img src={preview.url} alt={preview.nome} className="max-h-[68vh] w-full rounded-lg object-contain" />
          ) : preview?.mime === 'application/pdf' ? (
            <iframe title={preview.nome} src={preview.url} className="h-[68vh] w-full rounded-lg border" />
          ) : (
            <p className="py-6 text-center text-muted-foreground">Este arquivo não possui pré-visualização disponível. Use o botão Baixar.</p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreview(null)}>Fechar</Button>
            {preview && (
              <Button type="button" onClick={() => {
                const link = document.createElement('a');
                link.href = preview.url;
                link.download = preview.nome;
                document.body.appendChild(link);
                link.click();
                link.remove();
              }}>
                <Download className="mr-2 h-4 w-4" />Baixar
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
