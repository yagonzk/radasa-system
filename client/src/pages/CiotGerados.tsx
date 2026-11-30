import { api } from "@/lib/api";
import { toast } from "sonner";
import { abrirComprovanteCiot } from "@/lib/ciot-comprovante";
import { useMemo, useState } from "react";
import { Ban, CircleCheck, Download, Eye, Printer, RefreshCw, Search } from "lucide-react";
import Layout from "@/components/Layout";
import CiotSubtabs from "@/components/ciot/CiotSubtabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type Ciot,
  type StatusCiot,
  useCiots,
  useMotoristas,
  useVeiculos,
} from "@/lib/store";

const generatedStatuses: StatusCiot[] = [
  "AUTORIZADO",
  "CANCELADO",
  "ENCERRADO",
];

const labels: Record<StatusCiot, string> = {
  RASCUNHO: "Rascunho",
  PRONTO_ENVIO: "Pronto para envio",
  PROCESSANDO: "Processando",
  AUTORIZADO: "Autorizado",
  REJEITADO: "Rejeitado",
  CANCELADO: "Cancelado",
  ENCERRADO: "Encerrado",
};

function formatMoney(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function CiotGeradosPage() {
  const { items, refresh } = useCiots();
  const [busy, setBusy] = useState<string | null>(null);
  const action = async (
    item: Ciot,
    operation: "consultar" | "cancelar" | "encerrar",
  ) => {
    let motivo = "";
    if (operation === "cancelar") {
      motivo =
        window.prompt("Informe o motivo do cancelamento do CIOT:")?.trim() ||
        "";
      if (!motivo) return;
    }
    if (
      operation === "encerrar" &&
      !window.confirm(
        "Encerrar oficialmente esta operação de transporte na ANTT? Confirme que a viagem foi concluída.",
      )
    )
      return;
    setBusy(item.id);
    try {
      const response = await api.post(
        `/ciots/${item.id}/antt/${operation}`,
        { motivo },
        { timeout: 120000 },
      );
      if (response.data.success === false)
        toast.error(
          response.data.item?.mensagemRetorno ||
            "A ANTT não confirmou a operação.",
        );
      else
        toast.success(
          operation === "consultar"
            ? "Consulta realizada. Confira o retorno da ANTT."
            : "Operação confirmada pela ANTT.",
        );
      await refresh();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          "Não foi possível confirmar a operação na ANTT.",
      );
    } finally {
      setBusy(null);
    }
  };
  const { items: motoristas } = useMotoristas();
  const { items: veiculos } = useVeiculos();
  const [query, setQuery] = useState("");

  const motoristaMap = useMemo(
    () => new Map(motoristas.map((item) => [item.id, item])),
    [motoristas],
  );
  const veiculoMap = useMemo(
    () => new Map(veiculos.map((item) => [item.id, item])),
    [veiculos],
  );

  const generated = useMemo(() => {
    const normalized = query
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR")
      .trim();

    return items.filter((item) => {
      if (!generatedStatuses.includes(item.status)) return false;

      const motorista = motoristaMap.get(item.motoristaId);
      const veiculo = veiculoMap.get(item.veiculoId);

      const haystack = [
        String(item.idSequencial),
        item.numeroCiot,
        item.codigoVerificador,
        item.protocolo,
        item.contratanteRazaoSocial,
        item.contratanteNomeFantasia,
        item.contratanteCnpj,
        item.contratadoRazaoSocial,
        item.contratadoNomeFantasia,
        item.contratadoCnpj,
        motorista?.nome,
        motorista?.cpf,
        veiculo?.placa,
        item.origemCidade,
        item.destinoCidade,
        labels[item.status],
      ]
        .filter(Boolean)
        .join(" ")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("pt-BR");

      return !normalized || haystack.includes(normalized);
    });
  }, [items, motoristaMap, query, veiculoMap]);

  return (
    <Layout>
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6">
        <CiotSubtabs />
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            CIOTs gerados
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Consulte, baixe e imprima CIOTs emitidos anteriormente.
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <div className="relative max-w-2xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Pesquisar por CIOT, contratante, contratado, motorista, placa, protocolo ou rota..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="overflow-x-auto">
            <table data-radasa-native-table className="w-full min-w-[1020px] table-fixed text-xs">
              {/* RADASA_CIOT_LISTA_COMPACTA_E_IMPRESSAO_AUTOMATICA_V1 */}
              <colgroup>
                <col className="w-[14%]" />
                <col className="w-[17%]" />
                <col className="w-[14%]" />
                <col className="w-[17%]" />
                <col className="w-[10%]" />
                <col className="w-[8%]" />
                <col className="w-[20%]" />
              </colgroup>
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="px-2.5 py-2 text-left">ID / CIOT</th>
                  <th className="px-2.5 py-2 text-left">Contratado</th>
                  <th className="px-2.5 py-2 text-left">Motorista / veículo</th>
                  <th className="px-2.5 py-2 text-left">Rota</th>
                  <th className="px-2.5 py-2 text-left">Frete</th>
                  <th className="px-2.5 py-2 text-left">Status</th>
                  <th className="px-2.5 py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {generated.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-muted-foreground"
                    >
                      Nenhum CIOT emitido foi encontrado.
                    </td>
                  </tr>
                ) : (
                  generated.map((item) => {
                    const motorista = motoristaMap.get(item.motoristaId);
                    const veiculo = veiculoMap.get(item.veiculoId);

                    return (
                      <tr key={item.id} className="border-b last:border-0">
                        <td className="px-2.5 py-2 align-middle">
                          <p className="font-semibold tabular-nums">
                            #{item.idSequencial}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.numeroCiot
                              ? `CIOT ANTT ${item.numeroCiot}${item.codigoVerificador ?? ""}`
                              : "CIOT ANTT sem número"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.protocolo
                              ? `Protocolo ${item.protocolo}`
                              : "Protocolo não informado"}
                          </p>
                        </td>
                        <td className="px-2.5 py-2 align-middle">
                          <p className="font-medium">
                            {item.contratadoRazaoSocial ||
                              item.contratadoNomeFantasia ||
                              "Contratado não informado"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.contratadoCnpj || "CNPJ não informado"}
                          </p>
                        </td>
                        <td className="px-2.5 py-2 align-middle">
                          <p>{motorista?.nome ?? "Motorista não encontrado"}</p>
                          <p className="text-xs text-muted-foreground">
                            {veiculo?.placa ?? "Placa não encontrada"}
                          </p>
                        </td>
                        <td className="px-2.5 py-2 align-middle">
                          {item.origemCidade}/{item.origemUf} →{" "}
                          {item.destinoCidade}/{item.destinoUf}
                        </td>
                        <td className="px-2.5 py-2 align-middle font-medium">
                          {formatMoney(item.valorFrete)}
                        </td>
                        <td className="px-2.5 py-2 align-middle">
                          {labels[item.status]}
                          <p className="text-xs text-muted-foreground">
                            {(item.payloadAntt as any)?.antt?.ambiente ===
                            "homologacao"
                              ? "Homologação · sem validade"
                              : (item.payloadAntt as any)?.antt?.ambiente ===
                                  "producao"
                                ? "Produção"
                                : "Ambiente não informado"}
                          </p>
                        </td>
                        <td className="px-2.5 py-2 align-middle">
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 shrink-0"
                                  title="Consultar ANTT"
                                  aria-label="Consultar ANTT"
                                  disabled={busy !== null}
                                  onClick={() => void action(item, "consultar")}
                                >
                                  <RefreshCw className="h-4 w-4" />
                                </Button>
                            {item.status === "AUTORIZADO" && (
                              <>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 shrink-0"
                                  title="Encerrar CIOT"
                                  aria-label="Encerrar CIOT"
                                  disabled={busy !== null}
                                  onClick={() => void action(item, "encerrar")}
                                >
                                  <CircleCheck className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 shrink-0"
                                  title="Cancelar CIOT"
                                  aria-label="Cancelar CIOT"
                                  disabled={busy !== null}
                                  onClick={() => void action(item, "cancelar")}
                                >
                                  <Ban className="h-4 w-4 text-destructive" />
                                </Button>
                              </>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 shrink-0"
                              title="Visualizar"
                              aria-label="Visualizar"
                              onClick={() => {
                                if (!abrirComprovanteCiot(item, { motorista, veiculo })) toast.error("Permita a abertura da janela de comprovante no navegador.");
                              }}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 shrink-0"
                              title="Salvar comprovante PDF"
                              aria-label="Salvar comprovante PDF"
                              onClick={() => {
                                if (!abrirComprovanteCiot(item, { motorista, veiculo }, true)) toast.error("Permita a abertura da janela de comprovante no navegador.");
                              }}
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 shrink-0"
                              title="Imprimir"
                              aria-label="Imprimir"
                              onClick={() => {
                                if (!abrirComprovanteCiot(item, { motorista, veiculo }, true)) toast.error("Permita a abertura da janela de comprovante no navegador.");
                              }}
                            >
                              <Printer className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 text-sm text-muted-foreground">
          Os comprovantes são extratos Radasa em formato A4, disponíveis para impressão ou para salvar como PDF.
          Registros de homologação recebem marcação de teste e não têm validade operacional.
        </div>
      </div>
    </Layout>
  );
}
