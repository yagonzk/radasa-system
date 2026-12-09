export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
/** Verificação de extensão, tamanho e assinatura; não substitui análise completa do PDF. */
export function isReceiptPdf(name: string, bytes: Uint8Array): boolean {
  return name.trim().length <= 255 && /\.pdf$/i.test(name.trim()) &&
    bytes.length >= 5 && bytes.length <= MAX_RECEIPT_BYTES &&
    [37,80,68,70,45].every((value,index)=>bytes[index]===value);
}
