import { useEffect, useMemo, useRef, useState } from "react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { extrairTextoPdf } from "@/lib/pdfText";
import { formatBRL } from "@/lib/exportUtils";
import { parseIcms, moneyToCents, normalizeBarcode, validDate } from "@shared/icms";
import { Check, Download, Eye, FileText, LoaderCircle, Upload, Undo2 } from "lucide-react";
import { toast } from "sonner";

type Campos = ReturnType<typeof parseIcms>;
type Guia = Omit<Campos,"valor"> & { id:string; valorCentavos:number; arquivoNome:string; pago:boolean; pagoEm:string|null; pagoPor:string|null; createdAt:string; updatedAt:string };
type Lista = { items:Guia[]; total:number; page:number; pageSize:number; pagoCentavos:number; pendenteCentavos:number; totalCentavos:number };
const empty: Lista = {items:[],total:0,page:1,pageSize:25,pagoCentavos:0,pendenteCentavos:0,totalCentavos:0};
const toDate = (v:string) => v.slice(0,10).split("-").reverse().join("/");
const errorText = (e:unknown) => (e as {response?:{data?:{message?:string}}})?.response?.data?.message || (e instanceof Error ? e.message : "Não foi possível concluir a operação.");
const fields: { key:keyof Campos; label:string; type?:string }[] = [
  {key:"contribuinte",label:"Contribuinte"},{key:"destinatario",label:"Destinatário"},{key:"referencia",label:"Referência da guia"},{key:"periodo",label:"Período (MM/AAAA)"},{key:"vencimento",label:"Vencimento",type:"date"},{key:"codigoReceita",label:"Código da receita"},{key:"valor",label:"Valor total (R$)"},{key:"codigoBarras",label:"Código de barras / linha digitável"},{key:"documentos",label:"NF-e / CT-e"},
];
function readPdf(file:File):Promise<string> {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error("Falha ao ler PDF."));reader.onload=()=>resolve(String(reader.result).replace(/^data:[^;]*;base64,/,"data:application/pdf;base64,"));reader.readAsDataURL(file);});
}
function pdfBlob(data:string) {
  const binary=atob(data.split(",")[1]); const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  return new Blob([bytes],{type:"application/pdf"});
}

export default function ICMS() {
  const {user}=useAuth(); const canWrite=!!user && user.role!=="VISUALIZACAO";
  const input=useRef<HTMLInputElement>(null); const sequence=useRef(0);
  const [list,setList]=useState<Lista>(empty), [loading,setLoading]=useState(true), [loadError,setLoadError]=useState("");
  const [search,setSearch]=useState(""), [status,setStatus]=useState("todos"), [page,setPage]=useState(1), [revision,setRevision]=useState(0);
  const [importing,setImporting]=useState(false), [saving,setSaving]=useState(false), [draft,setDraft]=useState<{file:File;campos:Campos}|null>(null);
  const [busy,setBusy]=useState(false), [preview,setPreview]=useState<{guia:Guia;url:string}|null>(null);
  const [pdfLoading,setPdfLoading]=useState(false), [target,setTarget]=useState<Guia|null>(null);
  const totals=useMemo(()=>[
    {label:"Guias",value:String(list.total),className:"text-foreground"},
    {label:"Valor total",value:formatBRL(list.totalCentavos/100),className:"text-blue-500"},
    {label:"Pago",value:formatBRL(list.pagoCentavos/100),className:"text-emerald-500"},
    {label:"Falta pagar",value:formatBRL(list.pendenteCentavos/100),className:"text-amber-500"},
  ],[list]);
  useEffect(()=>{
    const id=++sequence.current; const controller=new AbortController();setLoading(true);setLoadError("");
    const timer=setTimeout(()=>{api.get<Lista>("/icms",{params:{q:search,status,page,pageSize:25},signal:controller.signal}).then(({data})=>{if(id!==sequence.current||controller.signal.aborted)return;setList(data);if(page>1 && data.total<=(page-1)*data.pageSize)setPage(Math.max(1,Math.ceil(data.total/data.pageSize)));}).catch(e=>{if(!controller.signal.aborted&&id===sequence.current)setLoadError(errorText(e));}).finally(()=>{if(!controller.signal.aborted&&id===sequence.current)setLoading(false);});},200);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[search,status,page,revision]);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url);},[preview]);

  async function importFile(file?:File) {
    if(!file || !canWrite)return;
    if(!/\.pdf$/i.test(file.name)||file.size>5*1024*1024){toast.error("Selecione um PDF de até 5 MB.");return;}
    setImporting(true);
    try {
      const text=await extrairTextoPdf(file);
      const campos=parseIcms(text);
      if(!campos.codigoBarras)toast.warning("Confira os campos: código de barras não identificado automaticamente.");
      setDraft({file,campos});
    } catch(e) {toast.error(errorText(e));} finally {setImporting(false);}
  }
  async function save() {
    if(!draft||saving)return;const {campos,file}=draft;
    const {valor,...rest}=campos;const valorCentavos=moneyToCents(valor);const codigoBarras=normalizeBarcode(campos.codigoBarras);
    if(!campos.contribuinte.trim()||!codigoBarras||!validDate(campos.vencimento)||!valorCentavos){toast.error("Confira contribuinte, código de barras, vencimento e valor (ex.: 880,59).");return;}
    setSaving(true);
    try {await api.post("/icms",{...rest,codigoBarras,valorCentavos,arquivoNome:file.name,pdfUrl:await readPdf(file)});setDraft(null);setPage(1);setRevision(r=>r+1);toast.success("Guia importada como Não pago.");}
    catch(e){toast.error((e as {response?:{status?:number}})?.response?.status===409?"Esta guia já está cadastrada.":errorText(e));}
    finally{setSaving(false);}
  }
  async function changePayment(){
    if(!target||busy)return;setBusy(true);
    try{const {data}=await api.patch<Guia>(`/icms/${target.id}/pagamento`,{pago:!target.pago});setTarget(null);setRevision(r=>r+1);toast.success(data.pago?"Guia marcada como paga.":"Guia marcada como não paga.");}
    catch(e){toast.error(errorText(e));}finally{setBusy(false);}
  }
  async function openPdf(guia:Guia){
    setPdfLoading(true);try{const {data}=await api.get<{pdfUrl:string}>(`/icms/${guia.id}/pdf`);setPreview({guia,url:URL.createObjectURL(pdfBlob(data.pdfUrl))});}catch(e){toast.error(errorText(e));}finally{setPdfLoading(false);}
  }
  return <Layout><div className="w-full min-w-0 max-w-none">
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="font-display text-2xl font-bold">ICMS</h1><p className="mt-1 text-sm text-muted-foreground">Importe guias de ICMS e acompanhe os pagamentos.</p></div>
      <input ref={input} type="file" accept=".pdf,application/pdf" className="hidden" onChange={e=>{const file=e.target.files?.[0];e.target.value="";void importFile(file);}}/>
      {canWrite&&<Button disabled={importing||saving} onClick={()=>input.current?.click()}>{importing?<LoaderCircle className="mr-2 h-4 w-4 animate-spin"/>:<Upload className="mr-2 h-4 w-4"/>}{importing?"Lendo guia...":"Importar guia"}</Button>}
    </div>
    <div className="mb-2 text-xs text-muted-foreground">Indicadores conforme os filtros ativos.</div>
    <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{totals.map(t=><div key={t.label} className="radasa-kpi-card rounded-xl border border-border/80 bg-card/90 p-4 shadow-sm"><div className="text-xs font-medium uppercase text-muted-foreground">{t.label}</div><div className={`mt-2 text-xl font-bold tabular-nums ${t.className}`}>{loading||loadError?"—":t.value}</div></div>)}</div>
    <div className="mb-4 flex flex-col gap-3 sm:flex-row"><Input className="flex-1" placeholder="Pesquisar contribuinte, destinatário, guia ou NF..." value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/><select aria-label="Filtrar situação" className="h-9 rounded-md border bg-background px-3 text-sm" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="todos">Todas as situações</option><option value="pago">Pago</option><option value="nao_pago">Não pago</option></select></div>
    {loadError?<div role="alert" className="rounded-xl border p-6 text-sm"><p className="text-destructive">{loadError}</p><Button className="mt-3" variant="outline" onClick={()=>setRevision(r=>r+1)}>Tentar novamente</Button></div>:<div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full min-w-[860px] text-left text-sm"><thead className="bg-muted/30 text-xs uppercase text-muted-foreground"><tr>{["Guia / período","Contribuinte / destinatário","Vencimento","Valor total","Situação","Ações"].map(h=><th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody>
      {loading?<tr><td colSpan={6} className="p-8 text-center text-muted-foreground">Carregando guias...</td></tr>:list.items.length===0?<tr><td colSpan={6} className="p-8 text-center text-muted-foreground">Nenhuma guia encontrada.</td></tr>:list.items.map(g=><tr key={g.id} className="border-t hover:bg-muted/20"><td className="px-4 py-3"><div className="font-semibold">{g.referencia||g.arquivoNome}</div><div className="text-xs text-muted-foreground">{g.periodo||"—"}</div></td><td className="px-4 py-3"><div className="font-medium">{g.contribuinte}</div><div className="text-xs text-muted-foreground">{g.destinatario||"—"}</div></td><td className="whitespace-nowrap px-4 py-3">{toDate(g.vencimento)}</td><td className="whitespace-nowrap px-4 py-3 font-semibold">{formatBRL(g.valorCentavos/100)}</td><td className="px-4 py-3"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${g.pago?"bg-emerald-500/10 text-emerald-600 dark:text-emerald-400":"bg-amber-500/10 text-amber-600 dark:text-amber-400"}`}>{g.pago?"Pago":"Não pago"}</span></td><td className="px-4 py-3"><div className="flex items-center gap-2"><Button variant="ghost" size="icon" title="Visualizar guia" aria-label="Visualizar guia" disabled={pdfLoading} onClick={()=>void openPdf(g)}><Eye className="h-4 w-4"/></Button>{canWrite&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>setTarget(g)}>{g.pago?<Undo2 className="mr-1.5 h-4 w-4"/>:<Check className="mr-1.5 h-4 w-4"/>}{g.pago?"Marcar não pago":"Marcar pago"}</Button>}</div></td></tr>)}
    </tbody></table><div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground"><span>{list.total} guia(s)</span><div className="flex items-center gap-3"><Button size="sm" variant="outline" disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>Página {page} de {Math.max(1,Math.ceil(list.total/list.pageSize))}</span><Button size="sm" variant="outline" disabled={page*list.pageSize>=list.total||loading} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div></div></div>}
    <Dialog open={!!draft} onOpenChange={v=>{if(!v&&!saving)setDraft(null);}}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Conferir guia de ICMS</DialogTitle></DialogHeader>{draft&&<><div className="flex items-center gap-2 text-sm text-muted-foreground"><FileText className="h-4 w-4"/>{draft.file.name}</div><p className="text-sm text-muted-foreground">Confira os dados extraídos antes de salvar. A situação inicial será Não pago.</p><div className="grid gap-3 sm:grid-cols-2">{fields.map(f=><div className={`space-y-1.5 ${["codigoBarras","documentos"].includes(f.key)?"sm:col-span-2":""}`} key={f.key}><Label htmlFor={`icms-${f.key}`}>{f.label}</Label><Input id={`icms-${f.key}`} type={f.type||"text"} value={draft.campos[f.key]} disabled={saving} onChange={e=>{const value=e.target.value;setDraft(d=>d?{...d,campos:{...d.campos,[f.key]:value}}:null);}}/></div>)}</div><div className="flex justify-end gap-2"><Button variant="outline" disabled={saving} onClick={()=>setDraft(null)}>Cancelar</Button><Button disabled={saving} onClick={()=>void save()}>{saving?"Salvando...":"Salvar guia"}</Button></div></>}</DialogContent></Dialog>
    <Dialog open={!!target} onOpenChange={v=>{if(!v&&!busy)setTarget(null);}}><DialogContent><DialogHeader><DialogTitle>{target?.pago?"Marcar como não pago?":"Confirmar pagamento?"}</DialogTitle></DialogHeader>{target&&<><p className="text-sm text-muted-foreground">Guia {target.referencia||target.arquivoNome} · {formatBRL(target.valorCentavos/100)}. Esta alteração é um controle interno, não uma confirmação bancária ou da SEFAZ.</p><div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>setTarget(null)}>Cancelar</Button><Button disabled={busy} onClick={()=>void changePayment()}>{busy?"Salvando...":"Confirmar"}</Button></div></>}</DialogContent></Dialog>
    <Dialog open={!!preview} onOpenChange={v=>{if(!v)setPreview(null);}}><DialogContent className="sm:max-w-5xl"><DialogHeader><DialogTitle>{preview?.guia.arquivoNome}</DialogTitle></DialogHeader>{preview&&<><div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{preview.guia.pago?"Pago":"Não pago"}{preview.guia.pagoEm?` · ${new Date(preview.guia.pagoEm).toLocaleString("pt-BR")}`:""}</span><Button variant="outline" asChild><a href={preview.url} download={preview.guia.arquivoNome}><Download className="mr-2 h-4 w-4"/>Baixar PDF</a></Button></div><div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2"><div><span className="text-xs text-muted-foreground">Contribuinte</span><p>{preview.guia.contribuinte}</p></div><div><span className="text-xs text-muted-foreground">Destinatário</span><p>{preview.guia.destinatario||"—"}</p></div><div><span className="text-xs text-muted-foreground">Vencimento</span><p>{toDate(preview.guia.vencimento)}</p></div><div><span className="text-xs text-muted-foreground">Valor</span><p>{formatBRL(preview.guia.valorCentavos/100)}</p></div><div className="sm:col-span-2 break-words"><span className="text-xs text-muted-foreground">NF-e / CT-e</span><p>{preview.guia.documentos||"—"}</p></div></div><Button variant="outline" asChild><a href={preview.url} target="_blank" rel="noopener noreferrer">Abrir PDF original</a></Button></>}</DialogContent></Dialog>
  </div></Layout>;
}
