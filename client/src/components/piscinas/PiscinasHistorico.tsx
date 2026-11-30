import { Eye, Download } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { number, money, date } from '@/lib/piscinas-format';
import type { Movimento } from './types';

type Props = {
  historico: Movimento[];
  histTotal: number;
  histPage: number;
  histPages: number;
  loading: boolean;
  setHistPage: (fn: (p: number) => number) => void;
  visualizarAnexo: (m: Movimento) => void;
  baixarAnexo: (id: string, name?: string | null, mime?: string | null) => void;
};

export function PiscinasHistorico({ historico, histTotal, histPage, histPages, loading, setHistPage, visualizarAnexo, baixarAnexo }: Props) {
  return (
          <Card>
            <CardContent className="space-y-4 p-5">
              <div>
                <h2 className="font-semibold">Histórico de movimentações</h2>
                <p className="text-sm text-muted-foreground">Consulte entradas e vendas com os respectivos documentos anexados.</p>
              </div>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="p-3">Data</th>
                      <th className="p-3">Tipo</th>
                      <th className="p-3">Produto</th>
                      <th className="p-3">Quantidade</th>
                      <th className="p-3">Valor</th>
                      <th className="p-3">Saldo após</th>
                      <th className="p-3">Cliente / fornecedor</th>
                      <th className="p-3">Comprovante</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historico.map((x) => (
                      <tr className="border-b last:border-b-0" key={x.id}>
                        <td className="p-3 whitespace-nowrap">{date(x.data)}</td>
                        <td className="p-3">{x.tipo === 'ENTRADA' ? 'Entrada' : x.tipo === 'VENDA' ? 'Venda' : x.tipo.replaceAll('_', ' ')}</td>
                        <td className="p-3 font-medium">{x.produto.nome}</td>
                        <td className="p-3">{number(x.quantidade)} {x.produto.unidade}</td>
                        <td className="p-3">{money(x.valorTotal)}</td>
                        <td className="p-3">{number(x.saldoPosterior)}</td>
                        <td className="p-3">{x.cliente || '—'}</td>
                        <td className="p-3">
                          {x.possuiAnexo ? (
                            <div className="flex min-w-[180px] flex-col gap-2">
                              <span className="max-w-[220px] truncate text-xs text-muted-foreground" title={x.anexoNome ?? ''}>{x.anexoNome || 'Comprovante anexado'}</span>
                              <div className="flex flex-wrap gap-1.5">
                                <Button type="button" size="sm" variant="outline" onClick={() => void visualizarAnexo(x)}>
                                  <Eye className="mr-1.5 h-3.5 w-3.5" />Visualizar
                                </Button>
                                <Button type="button" size="sm" variant="outline" onClick={() => void baixarAnexo(x.id, x.anexoNome, x.anexoMime)}>
                                  <Download className="mr-1.5 h-3.5 w-3.5" />Baixar
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Sem anexo</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!historico.length && <p className="p-8 text-center text-muted-foreground">Nenhuma movimentação registrada.</p>}
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>{histTotal} movimentações · página {histPage} de {Math.max(histPages, 1)}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={histPage <= 1 || loading} onClick={() => setHistPage(v => Math.max(1, v - 1))}>Anterior</Button>
                  <Button variant="outline" size="sm" disabled={histPage >= histPages || loading} onClick={() => setHistPage(v => v + 1)}>Próxima</Button>
                </div>
              </div>
            </CardContent>
          </Card>
  );
}
