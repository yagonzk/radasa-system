import type { Ciot, Motorista, Veiculo } from "@/lib/store";
import { escapeHtml } from "@/lib/escapeHtml";

/** Extrato próprio Radasa. Não se apresenta como documento expedido pela ANTT. */
export type CiotComprovanteContexto = {
  motorista?: Pick<Motorista, "nome" | "cpf"> | null;
  veiculo?: Pick<Veiculo, "placa" | "rntrc"> | null;
};

type ExtraAntt = {
  ambiente?: string;
  camposComplementares?: {
    codigoNaturezaCarga?: string;
    codigoTipoCarga?: string;
    indPagamento?: string;
    tipoPagamento?: string;
    distanciaPercorrida?: string;
    veiculosAdicionais?: Array<{ placa?: string; rntrc?: string }>;
    parcelas?: Array<{ numeroParcela?: number; dataVencimento?: string; valorParcela?: number }>;
  };
};

const statusText: Record<Ciot["status"], string> = {
  RASCUNHO: "Rascunho",
  PRONTO_ENVIO: "Pronto para envio",
  PROCESSANDO: "Processando",
  AUTORIZADO: "Autorizado",
  REJEITADO: "Rejeitado",
  CANCELADO: "Cancelado",
  ENCERRADO: "Encerrado",
};

const loadKinds = [
  "Granel sólido", "Granel líquido", "Frigorificada ou aquecida",
  "Conteinerizada", "Carga geral", "Neogranel", "Perigosa: granel sólido",
  "Perigosa: granel líquido", "Perigosa: refrigerada",
  "Perigosa: conteinerizada", "Perigosa: carga geral", "Granel pressurizada",
];

function texto(value: unknown): string {
  const clean = String(value ?? "").trim();
  return escapeHtml(clean || "—");
}

function dataBR(value: unknown): string {
  if (!value) return "—";
  const date = String(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const brazilian = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(date);
  if (brazilian) return brazilian[0];
  return "—";
}

function moeda(value: unknown): string {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n)
    ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : "—";
}

function documento(value: unknown): string {
  const raw = String(value ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 14) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
  if (digits.length === 11) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  return raw || "—";
}

function campo(rotulo: string, valor: unknown, classe = ""): string {
  return `<div class="campo ${classe}"><div class="rotulo">${escapeHtml(rotulo)}</div><div class="valor">${texto(valor)}</div></div>`;
}

export function criarHtmlComprovanteCiot(item: Ciot, contexto: CiotComprovanteContexto = {}): string {
  const antt = ((item.payloadAntt as { antt?: ExtraAntt } | undefined)?.antt ?? {}) as ExtraAntt;
  const complementares = antt.camposComplementares ?? {};
  const ambiente = antt.ambiente === "producao" ? "producao" : antt.ambiente === "homologacao" ? "homologacao" : "desconhecido";
  const oficial = ambiente === "producao" && ["AUTORIZADO", "ENCERRADO", "CANCELADO"].includes(item.status) && !!item.numeroCiot;
  const apenasTeste = ambiente === "homologacao";
  const parcelas = Array.isArray(complementares.parcelas)
    ? complementares.parcelas.filter(p => p && Number.isFinite(Number(p.valorParcela)))
    : [];
  const somaParcelas = parcelas.length ? parcelas.reduce((acc, p) => acc + Number(p.valorParcela), 0) : null;
  const placas = [contexto.veiculo?.placa, ...(complementares.veiculosAdicionais ?? []).map(v => v.placa)]
    .map(v => String(v ?? "").trim().toUpperCase()).filter(Boolean);
  const placasUnicas = [...new Set(placas)];
  const numerosCte = (item.ctes ?? []).map(c => c.numero).filter(Boolean).join(", ");
  const cargaCodigo = complementares.codigoNaturezaCarga || item.ctes?.[0]?.ncm || "";
  const tipoCodigo = Number(complementares.codigoTipoCarga);
  const tipoCarga = tipoCodigo >= 1 && tipoCodigo <= loadKinds.length ? loadKinds[tipoCodigo - 1] : "—";
  const referencia = `${item.numeroCiot ?? ""}${item.codigoVerificador ?? ""}` || "—";
  const condicaoPagamento = complementares.indPagamento === "1" ? "A prazo" : complementares.indPagamento === "0" ? "À vista" : "Não informada";
  const informacaoParcelas = parcelas.length ? `${parcelas.length} parcela(s)` : "Sem parcelas cadastradas";
  const parcelasHtml = parcelas.length
    ? `<div class="parcelas"><div class="rotulo">PARCELAS DE PAGAMENTO</div>${parcelas.map(p => `<div class="parcela"><span>Parcela ${texto(p.numeroParcela ?? "—")} · Venc. ${dataBR(p.dataVencimento)}</span><strong>${moeda(p.valorParcela)}</strong></div>`).join("")}</div>`
    : "";
  const aviso = apenasTeste
    ? "HOMOLOGAÇÃO — DOCUMENTO DE TESTE, SEM VALIDADE OPERACIONAL"
    : ambiente === "desconhecido"
      ? "AMBIENTE NÃO CONFIRMADO — NÃO UTILIZAR COMO COMPROVANTE OFICIAL"
      : !oficial
        ? "REGISTRO NÃO AUTORIZADO PARA USO COMO COMPROVANTE OFICIAL"
        : "EMITIDO EM PRODUÇÃO — CONSULTE A SITUAÇÃO ATUAL NA ANTT";

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Comprovante CIOT ${escapeHtml(referencia)}</title>
<style>
  :root { --azul:#075181;--azul-escuro:#10314b;--amarelo:#eab308;--cinza:#64748b;--borda:#dbe5ec; }
  * {box-sizing:border-box} html,body{margin:0;padding:0;background:#eef2f6;color:#1b3041;font-family:Arial,Helvetica,sans-serif;font-size:11px}
  .ferramentas{max-width:210mm;margin:18px auto 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
  .ferramentas span{color:#344b62;font-size:12px}.ferramentas button{border:0;border-radius:8px;background:var(--azul);color:#fff;padding:11px 16px;font-size:12px;font-weight:700;cursor:pointer}
  .pagina{background:#fff;width:210mm;min-height:297mm;margin:0 auto 22px;padding:15mm 16mm 13mm;box-shadow:0 8px 28px #0f172a1a;position:relative}
  .topo{display:flex;justify-content:space-between;align-items:center;gap:20px;padding-bottom:17px;border-bottom:4px solid var(--amarelo)}
  .marca{display:flex;align-items:center;gap:11px;min-width:0;min-height:56px}.marca-oficial{display:block;max-width:235px;max-height:70px;object-fit:contain;object-position:left center}
  .marca-fallback{display:flex;gap:10px;align-items:center}.marca-simbolo{height:42px;width:9px;background:var(--amarelo);transform:skew(-13deg);flex:none}
  .marca-texto{font-weight:900;color:var(--azul);font-size:29px;letter-spacing:1.2px;line-height:1}.marca-legenda{font-size:9px;letter-spacing:2px;color:var(--cinza);margin-top:4px}
  .topo-direito{text-align:right;font-size:10px;line-height:1.6;color:var(--cinza)}.topo-direito b{color:var(--azul-escuro)}
  h1{font-size:17px;color:var(--azul-escuro);margin:21px 0 5px;font-weight:800;letter-spacing:.1px}
  .subtitulo{font-size:10px;color:#6b7c8c;margin:0 0 14px}
  .aviso{border:1px solid ${apenasTeste || !oficial ? "#d2a10c" : "#b5d9ed"};border-left:5px solid ${apenasTeste || !oficial ? "#d2a10c" : "#075181"};padding:10px 12px;margin:9px 0 16px;font-weight:800;color:var(--azul-escuro);font-size:10px}
  .faixa{display:flex;justify-content:space-between;gap:12px;background:#edf4f9;border-left:4px solid var(--azul);padding:13px 15px;margin-bottom:15px}
  .faixa .principal{font-size:17px;font-weight:900;color:var(--azul-escuro);margin-top:5px;overflow-wrap:anywhere}.faixa .estado{font-size:15px;font-weight:800;color:var(--azul);margin-top:5px;text-align:right}
  .layout{display:grid;grid-template-columns:1.65fr 1fr;gap:17px}.separador{border-bottom:2px solid var(--azul);padding-bottom:5px;font-size:11px;font-weight:800;color:var(--azul);margin:9px 0 9px}
  .campos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:14px;row-gap:12px}.campo{min-width:0;overflow-wrap:anywhere}.campo.largo{grid-column:1 / -1}
  .rotulo{font-size:8px;text-transform:uppercase;letter-spacing:.5px;color:var(--cinza);font-weight:800;line-height:1.5}.valor{font-size:10.5px;line-height:1.35;color:#243e52;font-weight:700;padding-top:3px;overflow-wrap:anywhere;white-space:pre-wrap}
  .via{padding-left:15px;border-left:1px solid var(--borda)}.via .campos{row-gap:11px}.via .valor{font-size:10px}
  .frete{margin-top:21px;padding-top:9px;border-top:2px solid var(--amarelo)}.frete h2{font-size:12px;color:var(--azul);margin:2px 0 15px}
  .kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.kpi{border:1px solid var(--borda);border-radius:5px;padding:11px 10px;min-height:57px}.kpi strong{display:block;color:var(--azul-escuro);font-size:15px;margin-top:5px}
  .tributos{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:14px}.tributos .valor{font-size:10px}
  .frete-final{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--borda);margin-top:16px;padding-top:13px;color:var(--azul-escuro)}.frete-final .rotulo{color:var(--azul)}.frete-final strong{font-size:20px}
  .parcelas{margin-top:14px;border-top:1px solid var(--borda);padding-top:10px}.parcela{display:flex;justify-content:space-between;gap:8px;padding-top:7px;color:#31495c;font-size:10px}
  .rodape{margin-top:20px;border-top:1px solid var(--borda);padding-top:12px;display:flex;justify-content:space-between;gap:16px;color:#687c8d;font-size:9px;line-height:1.4}
  @page{size:A4;margin:0}
  @media(max-width:825px){.pagina{width:100%;min-height:0;padding:24px 18px}.ferramentas{padding:0 16px}.layout{grid-template-columns:1fr}.via{padding:0;border:0}.kpis{grid-template-columns:1fr 1fr}.marca-oficial{max-width:190px;max-height:60px}.marca-texto{font-size:23px}}
  @media print {html,body{background:#fff!important;color:#1b3041;-webkit-print-color-adjust:exact;print-color-adjust:exact}.pagina{box-shadow:none;margin:0;width:210mm;min-height:297mm;padding:15mm 16mm 13mm}.ferramentas{display:none}.layout{grid-template-columns:1.65fr 1fr}.via{padding-left:15px;border-left:1px solid var(--borda)}.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.campo,.kpi,.parcelas,.rodape{break-inside:avoid}}
</style></head><body>
<div class="ferramentas"><span>Comprovante Radasa · para salvar, selecione <strong>Salvar como PDF</strong> na impressão.</span><button type="button" onclick="window.print()">Imprimir / Salvar PDF</button></div>
<article class="pagina">
<header class="topo"><div class="marca"><img class="marca-oficial" src="/radasa-logo.png" alt="Logo oficial Radasa" onload="this.nextElementSibling.style.display='none'" onerror="this.style.display='none'" /><div class="marca-fallback"><span class="marca-simbolo" aria-hidden="true"></span><div><div class="marca-texto">RADASA</div><div class="marca-legenda">SYSTEM · TRANSPORTES</div></div></div></div><div class="topo-direito"><b>COMPROVANTE DA OPERAÇÃO</b><div>Extrato gerado pelo Radasa System</div><div>Registro interno #${texto(item.idSequencial)}</div></div></header>
<h1>DECLARAÇÃO DE OPERAÇÃO DE TRANSPORTE</h1><p class="subtitulo">Resumo das informações cadastradas no Radasa e do retorno recebido da ANTT.</p>
<div class="aviso">${aviso}</div>
<section class="faixa"><div><div class="rotulo">NÚMERO DO CIOT</div><div class="principal">${texto(referencia)}</div></div><div><div class="rotulo">SITUAÇÃO REGISTRADA NO RADASA</div><div class="estado">${texto(statusText[item.status])}</div></div></section>
<div class="layout"><section><h2 class="separador">INFORMAÇÕES DO CIOT</h2><div class="campos">
${campo("Protocolo ANTT", item.protocolo)}${campo("Data do registro no Radasa", dataBR(item.updatedAt || item.createdAt))}
${campo("CNPJ / CPF do contratante", documento(item.contratanteCnpj))}${campo("RNTRC do contratante", "—")}
${campo("Nome / Razão social do contratante", item.contratanteRazaoSocial || item.contratanteNomeFantasia, "largo")}
${campo("CNPJ / CPF do contratado", documento(item.contratadoCnpj))}${campo("RNTRC do contratado", item.rntrc)}
${campo("Nome / Razão social do contratado", item.contratadoRazaoSocial || item.contratadoNomeFantasia, "largo")}
${campo("Nome do motorista", contexto.motorista?.nome, "largo")}
${campo("CPF do motorista", documento(contexto.motorista?.cpf))}${campo("RNTRC do veículo", contexto.veiculo?.rntrc || item.rntrc)}
${campo("Placa(s) do(s) veículo(s)", placasUnicas.join(" · "), "largo")}
${campo("Código verificador", item.codigoVerificador)}${campo("Identificação interna", item.idSequencial)}
</div></section>
<section class="via"><h2 class="separador">INFORMAÇÕES DA VIAGEM</h2><div class="campos">
${campo("CT-e(s)", numerosCte, "largo")}
${campo("Peso (kg)", Number(item.pesoKg || 0).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }))}
${campo("Natureza / NCM", cargaCodigo || item.naturezaCarga)}
${campo("Tipo de carga", tipoCarga || item.naturezaCarga, "largo")}
${campo("Início previsto", dataBR(item.dataInicio))}${campo("Fim previsto", dataBR(item.dataFim))}
${campo("Origem", `${item.origemCidade || "—"}/${item.origemUf || "—"}`, "largo")}
${campo("Destino", `${item.destinoCidade || "—"}/${item.destinoUf || "—"}`, "largo")}
${campo("Distância informada", complementares.distanciaPercorrida ? `${complementares.distanciaPercorrida} km` : "—", "largo")}
</div></section></div>
<section class="frete"><h2>INFORMAÇÕES DO FRETE</h2>
<div class="kpis"><div class="kpi"><div class="rotulo">ADIANTAMENTO</div><strong>Não informado</strong></div><div class="kpi"><div class="rotulo">PARCELAS</div><strong>${texto(informacaoParcelas)}</strong></div><div class="kpi"><div class="rotulo">VALOR TOTAL DAS PARCELAS</div><strong>${somaParcelas === null ? "—" : moeda(somaParcelas)}</strong></div></div>
<div class="tributos"><div>${campo("Vale-pedágio informado", moeda(item.valorPedagio))}</div><div>${campo("Outros valores", moeda(item.outrosValores))}</div><div>${campo("Descontos", moeda(item.descontos))}</div></div>
<div class="frete-final"><div><div class="rotulo">CONDIÇÃO DE PAGAMENTO</div><div class="valor">${texto(condicaoPagamento)}</div></div><div style="text-align:right"><div class="rotulo">VALOR DO FRETE DECLARADO</div><strong>${moeda(item.valorFrete)}</strong></div></div>
${parcelasHtml}
</section>
<footer class="rodape"><div>Comprovante gerado pelo sistema Radasa. Os valores e demais campos reproduzem as informações registradas, não substituindo consultas à ANTT e os documentos fiscais obrigatórios.</div><div style="text-align:right;white-space:nowrap">CIOT ${texto(referencia)}<br>Ambiente: ${ambiente === "producao" ? "Produção" : ambiente === "homologacao" ? "Homologação" : "Não informado"}</div></footer>
</article></body></html>`;
}

/** Deve ser chamada a partir de um clique para evitar bloqueios do navegador. */
export function abrirComprovanteCiot(item: Ciot, contexto: CiotComprovanteContexto = {}, imprimir = false): boolean {
  const janela = window.open("", "_blank", "width=980,height=850");
  if (!janela) return false;
  preencherJanelaComprovanteCiot(janela, item, contexto, imprimir);
  return true;
}

/** Permite abrir a janela antes de uma solicitação assíncrona à ANTT. */
export function preencherJanelaComprovanteCiot(janela: Window, item: Ciot, contexto: CiotComprovanteContexto = {}, imprimir = false) {
  if (janela.closed) return;
  janela.document.open();
  janela.document.write(criarHtmlComprovanteCiot(item, contexto));
  janela.document.close();
  janela.focus();
  if (imprimir) {
    // Espera a logo ser carregada (ou falhar) antes de abrir o diálogo de impressão.
    // O fallback garante que o documento continue disponível caso a imagem não exista.
    const marca = janela.document.querySelector<HTMLImageElement>(".marca-oficial");
    let iniciado = false;
    const imprimirQuandoPronto = () => {
      if (iniciado || janela.closed) return;
      iniciado = true;
      janela.print();
    };
    if (marca && !marca.complete) {
      marca.addEventListener("load", imprimirQuandoPronto, { once: true });
      marca.addEventListener("error", imprimirQuandoPronto, { once: true });
      janela.setTimeout(imprimirQuandoPronto, 2500);
    } else {
      janela.setTimeout(imprimirQuandoPronto, 350);
    }
  }
}
