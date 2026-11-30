import { useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { FileText, UploadCloud, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { acceptAnexo } from '@/lib/piscinas-anexo';
import { number } from '@/lib/piscinas-format';
import type { Produto } from './types';

export type PiscinaProdutoForm = { nome: string; categoria: string; unidade: string; precoVenda: string; custo: string; estoqueMinimo: string };
export type PiscinaMovimentoForm = { produtoId: string; quantidade: string; valorUnitario: string; cliente: string; observacao: string };

type ProdutoProps = {
  produtoDialogOpen: boolean;
  setProdutoDialogOpen: (v: boolean) => void;
  editing: string | null;
  p: PiscinaProdutoForm;
  setP: Dispatch<SetStateAction<PiscinaProdutoForm>>;
  saving: boolean;
  submitProduto: (e: FormEvent<HTMLFormElement>) => void;
  resetProdutoForm: () => void;
};

export function PiscinaProdutoDialog({ produtoDialogOpen, setProdutoDialogOpen, editing, p, setP, saving, submitProduto, resetProdutoForm }: ProdutoProps) {
  return (
      <Dialog open={produtoDialogOpen} onOpenChange={(open) => { if (saving) return; setProdutoDialogOpen(open); if (!open) resetProdutoForm(); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar produto' : 'Cadastrar produto'}</DialogTitle>
            <DialogDescription>Cadastro simples para controle de estoque dos produtos de piscina.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submitProduto}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Nome do produto</span>
                <Input required value={p.nome} onChange={(e) => setP((v) => ({ ...v, nome: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Categoria</span>
                <Input value={p.categoria} onChange={(e) => setP((v) => ({ ...v, categoria: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Unidade</span>
                <Input required value={p.unidade} onChange={(e) => setP((v) => ({ ...v, unidade: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Estoque mínimo</span>
                <Input type="number" min="0" step="0.001" value={p.estoqueMinimo} onChange={(e) => setP((v) => ({ ...v, estoqueMinimo: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Preço de venda (R$)</span>
                <Input type="number" min="0" step="0.01" value={p.precoVenda} onChange={(e) => setP((v) => ({ ...v, precoVenda: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Custo unitário (R$)</span>
                <Input type="number" min="0" step="0.01" value={p.custo} onChange={(e) => setP((v) => ({ ...v, custo: e.target.value }))} />
              </label>
            </div>
            <DialogFooter>
              <Button disabled={saving} type="button" variant="outline" onClick={() => { setProdutoDialogOpen(false); resetProdutoForm(); }}>Cancelar</Button>
              <Button disabled={saving} type="submit">{editing ? 'Salvar alterações' : 'Cadastrar produto'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

  );
}

type MovimentoProps = {
  movimentoDialogOpen: boolean;
  setMovimentoDialogOpen: (v: boolean) => void;
  movimentoTipo: 'ENTRADA' | 'VENDA';
  produtos: Produto[];
  m: PiscinaMovimentoForm;
  setM: Dispatch<SetStateAction<PiscinaMovimentoForm>>;
  attachment: File | null;
  setAttachment: (v: File | null) => void;
  saving: boolean;
  submitMovimento: (e: FormEvent<HTMLFormElement>) => void;
  escolherAnexo: (file?: File | null) => void;
};

export function PiscinaMovimentoDialog({ movimentoDialogOpen, setMovimentoDialogOpen, movimentoTipo, produtos, m, setM, attachment, setAttachment, saving, submitMovimento, escolherAnexo }: MovimentoProps) {
  const [dragging, setDragging] = useState(false);
  const anexoInputRef = useRef<HTMLInputElement>(null);
  return (
      <Dialog open={movimentoDialogOpen} onOpenChange={(open) => { if (saving) return; setMovimentoDialogOpen(open); if (!open) { setAttachment(null); setDragging(false); } }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{movimentoTipo === 'ENTRADA' ? 'Registrar entrada' : 'Registrar venda'}</DialogTitle>
            <DialogDescription>
              {movimentoTipo === 'ENTRADA'
                ? 'Registre a entrada do produto e anexe a nota fiscal em PDF.'
                : 'Registre a venda, baixe o estoque e anexe foto ou PDF do documento.'}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submitMovimento}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm md:col-span-2">
                <span className="mb-1 block text-muted-foreground">Produto</span>
                <select
                  className="mt-1 w-full rounded-md border bg-background p-2"
                  value={m.produtoId}
                  required
                  onChange={(e) => setM((v) => ({ ...v, produtoId: e.target.value }))}
                >
                  <option value="">Selecione...</option>
                  {produtos.filter((x) => x.ativo).map((x) => (
                    <option key={x.id} value={x.id}>{x.nome} — saldo {number(x.saldo)} {x.unidade}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Quantidade</span>
                <Input required type="number" min="0.001" step="0.001" value={m.quantidade} onChange={(e) => setM((v) => ({ ...v, quantidade: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Valor unitário (opcional)</span>
                <Input type="number" min="0" step="0.01" value={m.valorUnitario} onChange={(e) => setM((v) => ({ ...v, valorUnitario: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">{movimentoTipo === 'ENTRADA' ? 'Fornecedor' : 'Cliente'}</span>
                <Input value={m.cliente} onChange={(e) => setM((v) => ({ ...v, cliente: e.target.value }))} />
              </label>

              <label className="block text-sm md:col-span-2">
                <span className="mb-1 block text-muted-foreground">Observação</span>
                <Input value={m.observacao} onChange={(e) => setM((v) => ({ ...v, observacao: e.target.value }))} />
              </label>
              <div className="space-y-2 md:col-span-2">
                <p className="text-sm text-muted-foreground">{movimentoTipo === 'ENTRADA' ? 'Nota fiscal (PDF)' : 'Comprovante da venda (foto ou PDF)'}</p>
                <input
                  ref={anexoInputRef}
                  className="sr-only"
                  type="file"
                  accept={acceptAnexo(movimentoTipo)}
                  aria-label="Escolher documento para anexar"
                  onChange={(e) => {
                    escolherAnexo(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
                <div
                  className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${dragging ? 'border-cyan-500 bg-cyan-500/10' : 'border-border/80 bg-muted/20 hover:border-cyan-500/50'}`}
                  onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragOver={(e) => { e.preventDefault(); if (saving) return; e.dataTransfer.dropEffect = 'copy'; setDragging(true); }}
                  onDragLeave={(e) => { e.preventDefault(); if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (saving) return;
                    setDragging(false);
                    escolherAnexo(e.dataTransfer.files?.[0] ?? null);
                  }}
                >
                  <UploadCloud className="mx-auto mb-2 h-8 w-8 text-cyan-500" />
                  <p className="font-medium">Arraste o arquivo aqui para anexar</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {movimentoTipo === 'ENTRADA' ? 'PDF da nota fiscal' : 'PDF, JPG, PNG ou WEBP'} · Até 10 MB
                  </p>
                  <Button type="button" variant="outline" className="mt-3" disabled={saving} onClick={() => anexoInputRef.current?.click()}>
                    Escolher arquivo
                  </Button>
                  {attachment && (
                    <div className="mx-auto mt-4 flex max-w-lg items-center gap-2 rounded-xl border bg-background p-3 text-left">
                      <FileText className="h-5 w-5 shrink-0 text-cyan-500" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium" title={attachment.name}>{attachment.name}</p>
                        <p className="text-xs text-muted-foreground">{(attachment.size / 1024 / 1024).toFixed(2)} MB · pronto para anexar</p>
                      </div>
                      <Button type="button" size="sm" variant="ghost" aria-label="Remover anexo" disabled={saving} onClick={() => setAttachment(null)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button disabled={saving} type="button" variant="outline" onClick={() => { setMovimentoDialogOpen(false); setAttachment(null); }}>Cancelar</Button>
              <Button type="submit" disabled={saving}>{movimentoTipo === 'ENTRADA' ? 'Registrar entrada' : 'Registrar venda'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

  );
}
