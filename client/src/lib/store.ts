import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, getResourceCollection, getResourceRange, invalidateResourceCache, peekResourceCollection } from "./api";

export type StatusMotorista = "ATIVO" | "FERIAS" | "DEMITIDO";
export interface Motorista {
  id: string; nome: string; cpf: string; rg?: string; dataNascimento?: string | null; telefone?: string; email?: string;
  endereco?: string; cidade?: string; uf?: string; cep?: string; salarioBase: number; dataAdmissao?: string | null;
  cnhNumero?: string; cnhRegistro?: string; cnhCategoria?: string; cnhValidade?: string | null; cnhEmissao?: string | null; primeiraHabilitacao?: string | null;
  moppValidade?: string | null; toxicologicoValidade?: string | null; cnhPdfNome?: string; cnhPdfStored?: boolean; toxicologicoPdfNome?: string; toxicologicoPdfStored?: boolean; observacoes?: string; status: StatusMotorista; createdAt: string;
}
export interface Chapa { id: string; nome: string; telefone: string; cpf: string; cidade: string; chavePix: string; valorFixo: number; createdAt: string; }
export interface Cliente { id: string; nomeFantasia: string; razaoSocial: string; codigoInterno: string; cnpj: string; email: string; telefone: string; enderecoFiscal: string; createdAt: string; }
export interface Fornecedor {
  id: string;
  razaoSocial: string;
  nomeFantasia: string;
  documento: string;
  tipos: string[];
  telefone: string;
  email: string;
  endereco: string;
  cidade: string;
  uf: string;
  contato: string;
  observacoes: string;
  ativo: boolean;
  createdAt: string;
  updatedAt?: string;
}
export type StatusDemanda = "BACKLOG" | "A_FAZER" | "EM_ANDAMENTO" | "AGUARDANDO" | "CONCLUIDA";
export type PrioridadeDemanda = "BAIXA" | "MEDIA" | "ALTA" | "URGENTE";
export interface Demanda {
  id: string; titulo: string; descricao: string; status: StatusDemanda; prioridade: PrioridadeDemanda; responsavel: string; etiquetas: string[]; dataPrazo?: string | null; ordem: number; arquivada: boolean; createdAt: string; updatedAt?: string;
}

export interface Empresa {
  id: string;
  razaoSocial: string;
  nomeFantasia?: string;
  cnpj: string;
  inscricaoEstadual?: string;
  rntrc?: string;
  antt?: string;
  email?: string;
  telefone?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  certificadoArquivo?: string;
  certificadoConfigurado?: boolean;
  certificadoValidade?: string;
  ativa: boolean;
  empresaPadrao: boolean;
  createdAt: string;
}

export interface Produto { id: string; nome: string; codigoInterno: string; categoriaEstoque: string; createdAt: string; }
export type CategoriaEstoque = string;
export interface EstoqueTipoProduto { id: string; nome: string; createdAt: string; }
export interface EstoqueSubcategoria { id: string; nome: string; categoria: string; createdAt: string; }
export interface EstoqueProduto { id: string; nome: string; codigoInterno: string; categoria: CategoriaEstoque; subcategoria?: string; ncm?: string; createdAt: string; }
export type TipoMovimentacaoEstoque = "ENTRADA" | "SAIDA";
export interface EstoqueMovimentacao { id:string; produtoId:string; tipo:TipoMovimentacaoEstoque; quantidade:number; valorUnitario:number; valorTotal:number; data:string; observacoes?:string|null; codigoFornecedor?:string; unidade?:string; notaFiscalId?:string|null; chaveNfe?:string; numeroNfe?:string; serieNfe?:string; pdfStored?:boolean; xmlStored?:boolean; fornecedor?:Fornecedor|null; pdfUrl?:string|null; pdfName?:string|null; xmlUrl?:string|null; xmlName?:string|null; produto:EstoqueProduto; createdAt:string; }
export interface EstoqueResumo { produto:EstoqueProduto; entradas:number; saidas:number; estoque:number; valorEstoque:number; }
export interface Local { id: string; cidade: string; uf?: string | null; valorComissao: number; valorComissaoLegado?: number; createdAt: string; }
export interface ViagemFechamento { localId: string; quantidade: number; dataViagem?: string; }
export interface Fechamento { id: string; motoristaId: string; dataInicio: string; dataFim: string; viagens: ViagemFechamento[]; salarioFixo: number; valorComissoes: number; valorTotal: number; createdAt: string; }
export type SubcategoriaVeiculo = "CAMINHAO" | "CARRO" | "MOTO";
export interface Veiculo {
  id: string; placa: string; modelo?: string; marca?: string; renavam?: string; chassi?: string; anoFabricacao?: number | null;
  anoModelo?: number | null; cor?: string; combustivel?: string; proprietario?: string; situacaoOperacional?: "DISPONIVEL"|"EM_VIAGEM"|"MANUTENCAO"|"INATIVO"; subcategoria?: SubcategoriaVeiculo | null;
  motoristaId?: string | null; quantidadePneus?: number; quantidadeEstepes?: number; crlvValidade?: string | null;
  ipvaVencimento?: string | null; ipvaPago?: boolean; ipvaValor?: number; licenciamentoVencimento?: string | null; licenciamentoValor?: number; seguroValidade?: string | null; seguroValor?: number;
  rntrc?: string; crlvPdfNome?: string; crlvPdfStored?: boolean; observacoes?: string; createdAt: string;
}

export interface ViagemDespesaExtrato { id:string; viagemId:string; tipo:"PEDAGIO"|"CHAPA"; data:string; hora:string; valor:number; descricao:string; colaborador:string; origem:string; fingerprint:string; createdAt:string; }
export interface Viagem { id: string; codigo?: string | null; editVersion?: number; status?: "PLANEJADA"|"CARREGANDO"|"EM_TRANSITO"|"ENTREGUE"|"FINALIZADA"|"CANCELADA"; placa: string; motoristaId: string; clienteId?: string | null; valorFrete: number; dataManifesto: string; cidadeOrigem?: string; cidadeEntrega: string; rotas: string[]; distanciaKm: number; kmSaida?: number | null; kmChegada?: number | null; dataSaida?: string | null; previsaoChegada?: string | null; dataChegada?: string | null; valorPedagio: number; valorPedagioManual?: number; valorPedagioImportado?: number; valorDiaria: number; valorAbastecimento: number; abastecimentoId?: string | null; abastecimentoIds?: string[]; abastecimentosVinculados?: Array<{ abastecimentoId: string; valorVinculado: number; abastecimento?: Abastecimento }>; valorComissao?: number; valorChapa: number; valorChapaManual?: number; valorChapaImportado?: number; valorMulta?: number; custoExtraTag?: string; valorCustoExtra?: number; despesasExtrato?: ViagemDespesaExtrato[]; observacoes?: string; createdAt: string; }
export type TipoManifesto = "Bonificação - Lebrinha" | "Acertar c/ Lebrinha" | "Receber c/ Cliente" | "Vasilhame";
export interface ManifestoProduto { id?: string; produtoId: string; clienteId?: string | null; romaneio?: string; notaFiscal?: string; serieNf?: string; instrucaoCobranca?: string; quantidade: number; valorUnitario: number; valorTotal: number; tipoManifesto?: TipoManifesto; pagoCliente?: boolean | null; }
export interface ManifestoMetadata {
  transportadoraCodigo?: string;
  transportadoraNome?: string;
  veiculoCodigo?: string;
  placaVeiculo?: string;
  modeloVeiculo?: string;
  romaneios?: string;
  notasFiscais?: string;
}
export interface Manifesto extends ManifestoMetadata {
  id: string;
  clienteId: string;
  dataManifesto: string;
  produtos: ManifestoProduto[];
  tipoManifesto: TipoManifesto;
  pdfUrl?: string;
  pdfStored?: boolean;
  preFechamentoComissao?: number;
  preFechamentoPedagio?: number;
  preFechamentoAbastecimento?: number;
  preFechamentoComissaoPaga?: boolean;
  preFechamentoPedagioPago?: boolean;
  preFechamentoAbastecimentoPago?: boolean;
  createdAt: string;
}
export type RomaneioItem = ManifestoProduto;
export type Romaneio = Manifesto;
export interface AbastecimentoProduto { produtoId: string; quantidadeLitros: number; valorUnitario: number; valorTotal: number; }
export interface Abastecimento {
  id: string;
  clienteId: string;
  veiculoId: string;
  chaveNfe?: string | null;
  numeroNfe?: string;
  serieNfe?: string;
  emitenteCnpj?: string;
  emitenteRazaoSocial?: string;
  emitenteNomeFantasia?: string;
  emitenteInscricaoEstadual?: string;
  emitenteEndereco?: string;
  emitenteCidade?: string;
  emitenteUf?: string;
  destinatarioCnpjCpf?: string;
  destinatarioRazaoSocial?: string;
  destinatarioEndereco?: string;
  destinatarioCidade?: string;
  destinatarioUf?: string;
  naturezaOperacao?: string;
  placaXml?: string;
  hodometroOrigem?: string;
  valorProdutos?: number;
  valorFrete?: number;
  valorSeguro?: number;
  valorOutros?: number;
  valorIcms?: number;
  valorPis?: number;
  valorCofins?: number;
  informacoesComplementares?: string;
  dataEmissao: string;
  produtos: AbastecimentoProduto[];
  valorDesconto: number;
  valorTotal: number;
  hodometro: number;
  pdfUrl?: string | null;
  xmlUrl?: string | null;
  pdfStored?: boolean;
  xmlStored?: boolean;
  createdAt: string;
}
export type StatusCiot =
  | "RASCUNHO"
  | "PRONTO_ENVIO"
  | "PROCESSANDO"
  | "AUTORIZADO"
  | "REJEITADO"
  | "CANCELADO"
  | "ENCERRADO";

export type TipoOperacaoCiot = "LOTACAO" | "FRACIONADA" | "TAC_AGREGADO";

export interface CiotCte {
  id?: string;
  chave: string;
  numero: string;
  serie: string;
  emitenteCnpj: string;
  emitenteNome: string;
  emitenteNomeFantasia: string;
  emitenteInscricaoEstadual: string;
  emitenteEndereco: string;
  emitenteCidade: string;
  emitenteUf: string;
  remetenteCnpj: string;
  remetenteNome: string;
  destinatarioCnpj: string;
  destinatarioNome: string;
  destinatarioNomeFantasia?: string;
  destinatarioInscricaoEstadual?: string;
  destinatarioEndereco?: string;
  destinatarioCidade?: string;
  destinatarioUf?: string;
  tomadorCnpj: string;
  tomadorNome: string;
  origemCidade: string;
  origemUf: string;
  origemCodigoIbge?: string;
  origemCep?: string;
  destinoCidade: string;
  destinoUf: string;
  destinoCodigoIbge?: string;
  destinoCep?: string;
  produto: string;
  ncm: string;
  pesoKg: number;
  valorMercadoria: number;
  valorFrete: number;
  valorPedagio?: number;
  xmlUrl?: string | null;
}

export interface Ciot {
  id: string;
  idSequencial?: number;
  clienteId?: string | null;
  empresaId?: string | null;
  contratanteRazaoSocial?: string;
  contratanteNomeFantasia?: string;
  contratanteCnpj?: string;
  contratadoRazaoSocial?: string;
  contratadoNomeFantasia?: string;
  contratadoCnpj?: string;
  contratadoInscricaoEstadual?: string;
  contratadoEndereco?: string;
  contratadoCidade?: string;
  contratadoUf?: string;
  motoristaId: string;
  veiculoId: string;
  tipoOperacao: TipoOperacaoCiot;
  status: StatusCiot;
  rntrc: string;
  origemCidade: string;
  origemUf: string;
  destinoCidade: string;
  destinoUf: string;
  dataInicio: string;
  dataFim?: string | null;
  naturezaCarga: string;
  pesoKg: number;
  valorFrete: number;
  valorPedagio: number;
  outrosValores: number;
  descontos: number;
  valorLiquido: number;
  formaPagamento: string;
  favorecidoPix: string;
  payloadAntt?: unknown;
  preparadoEm?: string | null;
  observacoes?: string | null;
  numeroCiot?: string | null;
  codigoVerificador?: string | null;
  protocolo?: string | null;
  mensagemRetorno?: string | null;
  valorMercadoria: number;
  cnpjsCargaFracionada: string;
  ctes?: CiotCte[];
  createdAt: string;
  updatedAt?: string;
}

export type StatusPneu = "ESTOQUE" | "INSTALADO" | "MANUTENCAO" | "RECAPAGEM" | "DESCARTADO";
export type TipoPneu = "DIRECIONAL" | "TRACAO" | "LIVRE";
export type CondicaoPneu = "NOVO" | "USADO" | "RECAPADO" | "AGUARDANDO_RECAPAGEM";
export interface PneuFoto { id: string; url: string; legenda?: string | null; createdAt: string; }
export interface PneuEvento { id: string; tipo: "COMPRA" | "ALTERACAO" | "STATUS" | "FOTO" | "INSTALACAO" | "RETIRADA" | "RODIZIO" | "SULCO" | "CALIBRAGEM" | "RECAPAGEM" | "CONSERTO" | "INSPECAO"; data: string; quilometragem?: number | null; responsavel?: string | null; observacoes?: string | null; dados?: unknown; createdAt: string; }
export interface PneuInstalacao { id: string; pneuId: string; veiculoId: string; carretaId?: string | null; eixo: string; posicao: string; dataInstalacao: string; kmInstalacao: number; responsavel: string; dataRetirada?: string | null; kmRetirada?: number | null; motivoRetirada?: string | null; statusDestino?: StatusPneu | null; ativo: boolean; pneu: Pneu; veiculo: Veiculo; carreta?: Veiculo | null; createdAt: string; }
export interface PneuRodizioMovimento { id: string; pneuId: string; eixoOrigem: string; posicaoOrigem: string; eixoDestino: string; posicaoDestino: string; pneu: Pneu; }
export interface PneuRodizio { id: string; veiculoId: string; carretaId?: string | null; data: string; quilometragem: number; responsavel: string; motivo: string; veiculo: Veiculo; carreta?: Veiculo | null; movimentos: PneuRodizioMovimento[]; createdAt: string; }

export interface PneuMedicaoSulco { id:string; pneuId:string; data:string; quilometragem?:number|null; sulcoInterno:number; sulcoCentral:number; sulcoExterno:number; mediaSulco:number; percentualDesgaste:number; vidaUtilRestante:number; responsavel:string; observacoes?:string|null; createdAt:string; }
export interface PneuCalibragem { id:string; pneuId:string; data:string; pressaoRecomendada:number; pressaoEncontrada:number; pressaoAjustada:number; responsavel:string; observacoes?:string|null; createdAt:string; }
export interface PneuRecapagem { id:string; pneuId:string; empresaRecapadora:string; dataEnvio:string; dataRetorno?:string|null; valor:number; garantiaMeses:number; tipoRecapagem:string; numeroRecapagem:number; observacoes?:string|null; createdAt:string; }
export interface PneuConserto { id:string; pneuId:string; tipo:string; data:string; valor:number; responsavel:string; observacoes?:string|null; fotosAntes?:string[]; fotosDepois?:string[]; createdAt:string; }
export interface PneuInspecao { id:string; pneuId:string; data:string; responsavel:string; pressaoOk:boolean; sulcoOk:boolean; cortes:boolean; bolhas:boolean; trincas:boolean; desgasteIrregular:boolean; lonaAparente:boolean; observacoes?:string|null; fotos?:string[]; createdAt:string; }
export interface PneuManutencao { medicoesSulco:PneuMedicaoSulco[]; calibragens:PneuCalibragem[]; recapagens:PneuRecapagem[]; consertos:PneuConserto[]; inspecoes:PneuInspecao[]; }

export type PneuAlerta = { id:string; severity:"CRITICO"|"ATENCAO"; type:string; title:string; detail:string; pneuId:string };
export type PneuRelatorios = { period:{from:string|null;to:string|null}; summary:{pneus:number;investment:number;averageLifeKm:number}; history:Array<{pneu:string;marca:string;evento:string;data:string;responsavel:string;quilometragem:number|null;observacoes:string}>; costsByVehicle:Array<{vehicle:string;count:number;cost:number}>; rankingBrands:Array<{brand:string;count:number;cost:number;km:number}>; rankingRecappers:Array<{name:string;count:number;cost:number}>; wear:Array<{numeroFogo:string;marca:string;sulcoAtual:number|null;desgaste:number;km:number}>; nearReplacement:Array<{numeroFogo:string;marca:string;sulcoAtual:number|null;desgaste:number;km:number}> };
export interface Pneu { id: string; numeroFogo: string; marca: string; modelo: string; medida: string; aro?: string | null; dot: string; numeroSerie?: string | null; tipo: TipoPneu; valorCompra: number; fornecedor: string; dataCompra: string; maxRecapagens: number; recapagensRealizadas: number; status: StatusPneu; condicao: CondicaoPneu; sulcoInicial?: number | null; sulcoAtual?: number | null; kmAtual: number; proximoRodizioKm?: number | null; observacoes?: string | null; notaFiscalNome?: string | null; notaFiscalStored?: boolean; fotos: PneuFoto[]; eventos: PneuEvento[]; recapagens?: PneuRecapagem[]; consertos?: PneuConserto[]; medicoesSulco?: PneuMedicaoSulco[]; calibragens?: PneuCalibragem[]; inspecoes?: PneuInspecao[]; createdAt: string; }

type Entity = { id: string; createdAt: string };
const eventName = (resource: string) => `radasa-api-change:${resource}`;
const generateId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
type ApiChangeDetail = { source: string };

function notifyApiChange(resource: string, source: string) {
  window.dispatchEvent(
    new CustomEvent<ApiChangeDetail>(eventName(resource), {
      detail: { source },
    }),
  );
}

function requireCollection<T>(data: unknown, entityName: string): T[] {
  if (Array.isArray(data)) return data as T[];
  throw new Error(`Resposta inválida ao carregar ${entityName}: era esperada uma lista.`);
}

function requireEntity<T>(data: unknown, entityName: string): T {
  if (
    data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    "id" in data &&
    typeof data.id === "string" &&
    data.id.trim()
  ) {
    return data as T;
  }
  throw new Error(`Resposta inválida ao salvar ${entityName}.`);
}

function useApiCrud<T extends Entity>(resource: string, entityName: string, options?: { optimistic?: boolean }) {
  const [items, setItems] = useState<T[]>(() => peekResourceCollection<T>(resource) ?? []);
  const sourceId = useRef(generateId()).current;
  const optimistic = options?.optimistic !== false;
  const mutationRevision = useRef(0);
  const rangeRevision = useRef(0);
  const activeRangeRef = useRef<{ from?: string; to?: string } | null>(null);
  const replaceLocalItem = useCallback((item: T) => {
    setItems(current => {
      const index = current.findIndex(currentItem => currentItem.id === item.id);
      if (index === -1) return current;
      const next = [...current];
      next[index] = item;
      return next;
    });
  }, []);

  const load = useCallback(async (force: boolean) => {
    const revisionAtStart = mutationRevision.current;
    try {
      const payload = await getResourceCollection<unknown>(resource, force);
      const collection = requireCollection<T>(payload, entityName);

      // Uma leitura iniciada antes de uma gravação não pode apagar o estado
      // confirmado pela resposta do POST/PUT/DELETE.
      if (revisionAtStart === mutationRevision.current) {
        setItems(collection);
      }
      return collection;
    }
    catch (error) { console.error(`Falha ao carregar ${entityName}.`, error); }
  }, [resource, entityName]);

  const refresh = useCallback(async () => load(true), [load]);

  // Permite que telas históricas busquem outro período no servidor sem voltar
  // a carregar todo o histórico na montagem. Datas vazias significam "todo o período".
  const loadRange = useCallback(async (from?: string, to?: string) => {
    activeRangeRef.current = { from, to };
    const revisionAtStart = mutationRevision.current;
    const rangeAtStart = ++rangeRevision.current;
    try {
      const payload = await getResourceRange<unknown>(resource, from, to);
      const collection = requireCollection<T>(payload, entityName);
      // Se o usuário mudou o período enquanto a consulta anterior ainda estava
      // no banco, somente a resposta mais nova pode substituir a tela.
      if (
        revisionAtStart === mutationRevision.current &&
        rangeAtStart === rangeRevision.current
      ) setItems(collection);
      return collection;
    } catch (error) {
      console.error(`Falha ao carregar período de ${entityName}.`, error);
      throw error;
    }
  }, [resource, entityName]);

  useEffect(() => {
    // A montagem usa cache compartilhado e agrupa recursos do mesmo frame em
    // uma única chamada /api/bootstrap. Navegar entre telas deixa de refazer
    // consultas idênticas enquanto o cache curto estiver válido.
    void load(false);
    const handler = (event: Event) => {
      const source = (event as CustomEvent<ApiChangeDetail>).detail?.source;
      if (source === sourceId) return;
      const activeRange = activeRangeRef.current;
      if (activeRange) void loadRange(activeRange.from, activeRange.to);
      else void load(true);
    };
    window.addEventListener(eventName(resource), handler);
    return () => window.removeEventListener(eventName(resource), handler);
  }, [load, loadRange, resource, sourceId]);

  const create = useCallback(async (data: Omit<T, "id" | "createdAt">): Promise<T> => {
    const newItem = { ...data, id: generateId(), createdAt: new Date().toISOString() } as T;
    mutationRevision.current += 1;
    if (optimistic) setItems(current => [...current, newItem]);

    try {
      const response = await api.post<unknown>(`/${resource}`, newItem);
      const createdItem = requireEntity<T>(response.data, entityName);
      setItems(current => {
        if (!optimistic) return [...current, createdItem];
        return current.map(item => item.id === newItem.id ? createdItem : item);
      });
      invalidateResourceCache(resource);
      notifyApiChange(resource, sourceId);
      return createdItem;
    } catch (error) {
      if (optimistic) setItems(current => current.filter(item => item.id !== newItem.id));
      throw error;
    }
  }, [entityName, optimistic, resource, sourceId]);

  const update = useCallback(async (id: string, data: Partial<Omit<T, "id" | "createdAt">>): Promise<T> => {
    let previous: T | undefined;
    mutationRevision.current += 1;
    if (optimistic) {
      setItems(current => current.map(item => {
        if (item.id !== id) return item;
        previous = item;
        return { ...item, ...data };
      }));
    }

    try {
      const response = await api.put<unknown>(`/${resource}/${id}`, data);
      const updatedItem = requireEntity<T>(response.data, entityName);
      setItems(current => current.map(item => item.id === id ? updatedItem : item));
      invalidateResourceCache(resource);
      notifyApiChange(resource, sourceId);
      return updatedItem;
    } catch (error) {
      if (optimistic && previous) {
        setItems(current => current.map(item => item.id === id ? previous! : item));
      }
      throw error;
    }
  }, [entityName, optimistic, resource, sourceId]);

  const remove = useCallback(async (id: string): Promise<void> => {
    let previous: T | undefined;
    mutationRevision.current += 1;
    setItems(current => {
      previous = current.find(item => item.id === id);
      return current.filter(item => item.id !== id);
    });

    try {
      await api.delete(`/${resource}/${id}`);
      invalidateResourceCache(resource);
      notifyApiChange(resource, sourceId);
    } catch (error) {
      if (previous) setItems(current => [...current, previous!]);
      throw error;
    }
  }, [resource, sourceId]);

  const removeMany = useCallback(async (ids: string[]): Promise<number> => {
    const uniqueIds = Array.from(new Set(ids)).filter(Boolean).slice(0, 500);
    if (!uniqueIds.length) return 0;
    const selected = new Set(uniqueIds);
    let previous: T[] = [];
    mutationRevision.current += 1;
    setItems(current => {
      previous = current.filter(item => selected.has(item.id));
      return current.filter(item => !selected.has(item.id));
    });

    try {
      const response = await api.post<{ deleted?: number }>(`/${resource}/excluir-lote`, { ids: uniqueIds });
      invalidateResourceCache(resource);
      notifyApiChange(resource, sourceId);
      return Number(response.data?.deleted ?? uniqueIds.length);
    } catch (error) {
      if (previous.length) {
        setItems(current => {
          const existing = new Set(current.map(item => item.id));
          return [...current, ...previous.filter(item => !existing.has(item.id))];
        });
      }
      throw error;
    }
  }, [resource, sourceId]);

  const getById = useCallback((id: string) => items.find(item => item.id === id), [items]);
  return { items, create, update, remove, removeMany, getById, entityName, refresh, loadRange, replaceLocalItem };
}

export const useMotoristas = () => useApiCrud<Motorista>("motoristas", "Motorista");
export const useChapas = () => useApiCrud<Chapa>("chapas", "Chapa");
export const useClientes = () => useApiCrud<Cliente>("clientes", "Cliente");
export const useFornecedores = () => useApiCrud<Fornecedor>("fornecedores", "Fornecedor");
export const useEmpresa = () => useApiCrud<Empresa>("empresa", "Empresa");
export const useProdutos = () => useApiCrud<Produto>("produtos", "Produto");
export const useEstoqueTipos = () => useApiCrud<EstoqueTipoProduto>("estoque/tipos", "Tipo de produto do almoxarifado");
export const useEstoqueSubcategorias = () => useApiCrud<EstoqueSubcategoria>("estoque/subcategorias", "Subcategoria do almoxarifado");
export const useEstoqueProdutos = () => useApiCrud<EstoqueProduto>("estoque/produtos", "Produto do almoxarifado");
export const useLocais = () => useApiCrud<Local>("locais", "Local");
export const useVeiculos = () => useApiCrud<Veiculo>("veiculos", "Veículo");

export const useViagens = () => useApiCrud<Viagem>("viagens", "Viagem");
export type DemandaInput = Omit<Demanda, "id" | "createdAt" | "updatedAt" | "ordem" | "arquivada"> & {
  ordem?: number;
  arquivada?: boolean;
};

export const useDemandas = () => {
  const crud = useApiCrud<Demanda>("demandas", "Demanda", { optimistic: false });
  return {
    ...crud,
    create: crud.create as unknown as (data: DemandaInput) => Promise<Demanda>,
    update: crud.update as unknown as (id: string, data: Partial<DemandaInput>) => Promise<Demanda>,
  };
};
export const useAbastecimentos = () => useApiCrud<Abastecimento>("abastecimentos", "Abastecimento");
export const useCiots = () => useApiCrud<Ciot>("ciots", "CIOT");
function normalizePneuEntity(value: Pneu | null | undefined): Pneu | null {
  if (!value || typeof value !== "object" || !value.id) return null;
  return {
    ...value,
    numeroFogo: value.numeroFogo ?? "",
    marca: value.marca ?? "",
    modelo: value.modelo ?? "",
    medida: value.medida ?? "",
    aro: value.aro ?? null,
    dot: value.dot ?? "",
    numeroSerie: value.numeroSerie ?? null,
    tipo: value.tipo ?? "LIVRE",
    valorCompra: Number(value.valorCompra ?? 0),
    fornecedor: value.fornecedor ?? "",
    dataCompra: value.dataCompra ?? "",
    maxRecapagens: Number(value.maxRecapagens ?? 0),
    recapagensRealizadas: Number(value.recapagensRealizadas ?? 0),
    status: value.status ?? "ESTOQUE",
    condicao: value.condicao ?? "NOVO",
    sulcoInicial: value.sulcoInicial == null ? null : Number(value.sulcoInicial),
    sulcoAtual: value.sulcoAtual == null ? null : Number(value.sulcoAtual),
    kmAtual: Number(value.kmAtual ?? 0),
    proximoRodizioKm: value.proximoRodizioKm == null ? null : Number(value.proximoRodizioKm),
    observacoes: value.observacoes ?? null,
    notaFiscalNome: value.notaFiscalNome ?? null,
    notaFiscalStored: Boolean(value.notaFiscalStored),
    fotos: Array.isArray(value.fotos) ? value.fotos : [],
    eventos: Array.isArray(value.eventos) ? value.eventos : [],
    recapagens: Array.isArray(value.recapagens) ? value.recapagens : [],
    consertos: Array.isArray(value.consertos) ? value.consertos : [],
    medicoesSulco: Array.isArray(value.medicoesSulco) ? value.medicoesSulco : [],
    calibragens: Array.isArray(value.calibragens) ? value.calibragens : [],
    inspecoes: Array.isArray(value.inspecoes) ? value.inspecoes : [],
  };
}

export function usePneus() {
  const crud = useApiCrud<Pneu>("pneus", "Pneu", { optimistic: false });
  const items = useMemo(
    () => (Array.isArray(crud.items) ? crud.items : [])
      .map((item) => normalizePneuEntity(item))
      .filter((item): item is Pneu => Boolean(item)),
    [crud.items],
  );
  const getById = useCallback((id: string) => items.find((item) => item.id === id), [items]);
  return { ...crud, items, getById };
}

export function useFechamentos() {
  const crud = useApiCrud<Fechamento>("fechamentos", "Fechamento");
  const create = useCallback((motoristaId: string, dataInicio: string, dataFim: string, viagens: ViagemFechamento[]) => crud.create({ motoristaId, dataInicio, dataFim, viagens, salarioFixo: 0, valorComissoes: 0, valorTotal: 0 }), [crud.create]);
  const update = useCallback((id: string, motoristaId: string, dataInicio: string, dataFim: string, viagens: ViagemFechamento[]) => crud.update(id, { motoristaId, dataInicio, dataFim, viagens }), [crud.update]);
  return { ...crud, create, update };
}

export function useRomaneios() {
  // O backend mantém "manifestos" como rota interna legada e estável.
  // A interface continua usando o nome Romaneios para o usuário.
  const crud = useApiCrud<Manifesto>("manifestos", "Romaneio");
  const create = useCallback((clienteId: string, dataManifesto: string, produtos: ManifestoProduto[], tipoManifesto: TipoManifesto, pdfUrl?: string, metadata: ManifestoMetadata = {}) => crud.create({ clienteId, dataManifesto, produtos, tipoManifesto, pdfUrl, ...metadata }), [crud.create]);
  const update = useCallback((id: string, clienteId: string, dataManifesto: string, produtos: ManifestoProduto[], tipoManifesto: TipoManifesto, pdfUrl?: string, metadata: ManifestoMetadata = {}) => crud.update(id, { clienteId, dataManifesto, produtos, tipoManifesto, pdfUrl, ...metadata }), [crud.update]);
  return { ...crud, create, update };
}

export const useManifestos = useRomaneios;


export function useEstoque() {
  const [movimentacoes, setMovimentacoes] = useState<EstoqueMovimentacao[]>([]);
  const [resumo, setResumo] = useState<EstoqueResumo[]>([]);
  const refresh = useCallback(async () => {
    const [movimentosResponse, resumoResponse] = await Promise.all([api.get<EstoqueMovimentacao[]>("/estoque"), api.get<EstoqueResumo[]>("/estoque/resumo")]);
    setMovimentacoes(movimentosResponse.data); setResumo(resumoResponse.data);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const handler = () => { void refresh(); };
    window.addEventListener(eventName("estoque"), handler);
    return () => window.removeEventListener(eventName("estoque"), handler);
  }, [refresh]);
  const create = useCallback(async (data: Omit<EstoqueMovimentacao,"id"|"produto"|"valorTotal"|"createdAt">) => { const item=(await api.post<EstoqueMovimentacao>("/estoque",data)).data; await refresh(); return item; },[refresh]);
  const update = useCallback(async (id:string, data:{ tipo:TipoMovimentacaoEstoque; quantidade:number; valorUnitario:number; data:string; observacoes?:string }) => { const item=(await api.put<EstoqueMovimentacao>(`/estoque/${id}`,data)).data; await refresh(); return item; },[refresh]);
  const remove = useCallback(async (id:string)=>{ await api.delete(`/estoque/${id}`); await refresh(); },[refresh]);
  return { movimentacoes, resumo, create, update, remove, refresh };
}

export function usePneuOperacoes() {
  const [instalacoes, setInstalacoes] = useState<PneuInstalacao[]>([]);
  const [rodizios, setRodizios] = useState<PneuRodizio[]>([]);
  const refresh = useCallback(async () => {
    const [instalacoesResponse, rodiziosResponse] = await Promise.all([
      api.get<PneuInstalacao[]>("/pneus/instalacoes"),
      api.get<PneuRodizio[]>("/pneus/rodizios"),
    ]);
    setInstalacoes(instalacoesResponse.data);
    setRodizios(rodiziosResponse.data);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const handler = () => { void refresh(); };
    window.addEventListener(eventName("pneus"), handler);
    return () => window.removeEventListener(eventName("pneus"), handler);
  }, [refresh]);
  const instalar = useCallback(async (pneuId: string, data: Omit<PneuInstalacao, "id" | "pneuId" | "pneu" | "veiculo" | "carreta" | "ativo" | "createdAt">) => {
    const item = (await api.post<PneuInstalacao>(`/pneus/${pneuId}/instalar`, data)).data;
    await refresh();
    window.dispatchEvent(new Event(eventName("pneus")));
    return item;
  }, [refresh]);
  const retirar = useCallback(async (pneuId: string, data: { dataRetirada: string; kmRetirada: number; motivoRetirada: string; statusDestino: "ESTOQUE" | "MANUTENCAO" | "RECAPAGEM" }) => {
    const item = (await api.post<PneuInstalacao>(`/pneus/${pneuId}/retirar`, data)).data;
    await refresh();
    window.dispatchEvent(new Event(eventName("pneus")));
    return item;
  }, [refresh]);
  const rodiziar = useCallback(async (data: Omit<PneuRodizio, "id" | "veiculo" | "carreta" | "createdAt" | "movimentos"> & { movimentos: Array<Omit<PneuRodizioMovimento, "id" | "pneu">> }) => {
    const item = (await api.post<PneuRodizio>("/pneus/rodizios", data)).data;
    await refresh();
    window.dispatchEvent(new Event(eventName("pneus")));
    return item;
  }, [refresh]);
  const desfazerRodizio = useCallback(async (id: string) => {
    await api.delete(`/pneus/rodizios/${id}`);
    await refresh();
    window.dispatchEvent(new Event(eventName("pneus")));
  }, [refresh]);
  return { instalacoes, rodizios, instalar, retirar, rodiziar, desfazerRodizio, refresh };
}


export function usePneuManutencao(pneuId?: string) {
  const [data, setData] = useState<PneuManutencao | null>(null);
  const refresh = useCallback(async () => { if (!pneuId) { setData(null); return; } setData((await api.get<PneuManutencao>(`/pneus/${pneuId}/manutencao`)).data); }, [pneuId]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const handler = () => { void refresh(); };
    window.addEventListener(eventName("pneus"), handler);
    return () => window.removeEventListener(eventName("pneus"), handler);
  }, [refresh]);
  const post = useCallback(async (path:string, body:unknown) => { if(!pneuId) throw new Error("Selecione um pneu."); await api.post(`/pneus/${pneuId}/${path}`, body); await refresh(); window.dispatchEvent(new Event(eventName("pneus"))); }, [pneuId, refresh]);
  return { data, refresh, addSulco:(body:unknown)=>post("sulcos",body), addCalibragem:(body:unknown)=>post("calibragens",body), addRecapagem:(body:unknown)=>post("recapagens",body), addConserto:(body:unknown)=>post("consertos",body), addInspecao:(body:unknown)=>post("inspecoes",body) };
}

export function usePneuGestao(){
  const [alerts,setAlerts]=useState<PneuAlerta[]>([]); const [reports,setReports]=useState<PneuRelatorios|null>(null); const [loading,setLoading]=useState(false);
  const loadAlerts=useCallback(async()=>setAlerts((await api.get<PneuAlerta[]>("/pneus/gestao/alertas")).data),[]);
  const loadReports=useCallback(async(from?:string,to?:string)=>{setLoading(true);try{setReports((await api.get<PneuRelatorios>("/pneus/gestao/relatorios",{params:{from:from||undefined,to:to||undefined}})).data)}finally{setLoading(false)}},[]);
  return {alerts,reports,loading,loadAlerts,loadReports};
}
