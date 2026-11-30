export type TipoMovimentoPiscina = 'ENTRADA' | 'VENDA';

export const LIMITE_ANEXO_BYTES = 10 * 1024 * 1024;

export function acceptAnexo(tipo: TipoMovimentoPiscina): string {
  return tipo === 'ENTRADA'
    ? '.pdf,application/pdf'
    : '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';
}

export function verificarAnexo(
  file: Pick<File, 'name' | 'type' | 'size'>,
  tipo: TipoMovimentoPiscina,
): string | null {
  if (file.size === 0) return 'O arquivo selecionado está vazio.';
  if (file.size > LIMITE_ANEXO_BYTES) return 'O arquivo deve ter no máximo 10 MB.';

  const mime = file.type.toLowerCase();
  const nome = file.name.toLowerCase();
  const pdf = mime === 'application/pdf' && nome.endsWith('.pdf');
  if (tipo === 'ENTRADA') {
    return pdf ? null : 'Para entrada, selecione uma nota fiscal em PDF.';
  }
  const foto = (
    (mime === 'image/jpeg' && /\.jpe?g$/.test(nome)) ||
    (mime === 'image/png' && nome.endsWith('.png')) ||
    (mime === 'image/webp' && nome.endsWith('.webp'))
  );
  return pdf || foto ? null : 'Para venda, escolha PDF ou foto (JPG, PNG ou WEBP).';
}
