import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { type Fechamento, type Motorista, type Local, type Viagem } from "@/lib/store";
import { formatBRL, formatDate } from "@/lib/exportUtils";
import { Edit3, Trash2 } from "lucide-react";
import { expandirViagensFechamento, formatFechamentoViagemLabel } from "@/lib/fechamentoViagem";
import { valorComissaoDeViagemRegistrada } from "@/lib/comissao";

interface DetalheFechamentoProps {
  fechamento: Fechamento | null;
  motoristas: Motorista[];
  locais: Local[];
  viagensCadastradas: Viagem[];
  onClose: () => void;
  onEdit: (f: Fechamento) => void;
  onDelete: (f: Fechamento) => void;
}

export default function DetalheFechamento({
  fechamento,
  motoristas,
  locais,
  viagensCadastradas,
  onClose,
  onEdit,
  onDelete,
}: DetalheFechamentoProps) {
  if (!fechamento) return null;

  const motorista = motoristas.find((m) => m.id === fechamento.motoristaId);
  const viagensExibicao = expandirViagensFechamento(fechamento, viagensCadastradas, locais);
  const valoresCalculados = viagensExibicao.map((viagem) => {
    const local = locais.find((l) => l.id === viagem.localId);
    return local ? valorComissaoDeViagemRegistrada({ motoristaId: fechamento.motoristaId, viagensCadastradas, cidade: local.cidade, uf: local.uf,
      valorLegado: local.valorComissaoLegado ?? local.valorComissao, localCreatedAt: local.createdAt,
      dataViagem: viagem.dataViagem || fechamento.dataFim }) : 0;
  });
  const historicoNaoDetalhavel = Math.abs(valoresCalculados.reduce((s, n) => s + n, 0) - Number(fechamento.valorComissoes)) > 0.005;

  return (
    <Dialog open={Boolean(fechamento)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Detalhes do Holerite</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Motorista info */}
          <div className="rounded-lg border border-border bg-muted/30 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Motorista
            </p>
            <p className="mt-1 text-lg font-bold text-foreground">
              {motorista?.nome || "—"}
            </p>
          </div>

          {/* Período */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-border bg-muted/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Data Início
              </p>
              <p className="mt-1 text-lg font-bold text-foreground">
                {formatDate(fechamento.dataInicio)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Data Fim
              </p>
              <p className="mt-1 text-lg font-bold text-foreground">
                {formatDate(fechamento.dataFim)}
              </p>
            </div>
          </div>

          {/* Viagens */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Viagens
            </p>
            <div className="max-h-64 overflow-y-auto space-y-2">
              {viagensExibicao.map((viagem, index) => {
                const local = locais.find((l) => l.id === viagem.localId);
                const subtotal = valoresCalculados[index];
                return (
                  <div
                    key={index}
                    className="flex items-center justify-between rounded-lg border border-border bg-card p-3"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {formatFechamentoViagemLabel(viagem.dataViagem, local?.cidade || viagem.cidade || "—")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Comissão: {historicoNaoDetalhavel ? "Valor histórico consolidado" : formatBRL(subtotal)}
                      </p>
                    </div>
                    <p className="font-bold text-primary">{historicoNaoDetalhavel ? "—" : formatBRL(subtotal)}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {historicoNaoDetalhavel && <p className="text-xs text-muted-foreground">Holerite histórico: o total armazenado é preservado. Os valores por viagem não foram gravados individualmente e, por isso, não são reconstruídos usando a tabela atual.</p>}
          {/* Resumo financeiro */}
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Salário Fixo</p>
              <p className="mt-1 text-lg font-bold text-foreground">{formatBRL(fechamento.salarioFixo || 0)}</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Comissões</p>
              <p className="mt-1 text-lg font-bold text-foreground">{formatBRL(fechamento.valorComissoes || 0)}</p>
            </div>
            <div className="rounded-lg bg-primary/5 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Total do Holerite</p>
              <p className="mt-1 font-display text-xl font-bold text-primary">{formatBRL(fechamento.valorTotal)}</p>
            </div>
          </div>
        </div>

        <DialogFooter className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => {
              onEdit(fechamento);
              onClose();
            }}
          >
            <Edit3 className="mr-1.5 h-4 w-4" />
            Editar
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onDelete(fechamento);
              onClose();
            }}
          >
            <Trash2 className="mr-1.5 h-4 w-4" />
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
