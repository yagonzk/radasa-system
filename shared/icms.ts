/** DAR/MT: um registro por código de barras, independentemente do número de vias. */
export function normalizeBarcode(value: string): string {
  if (!/^[\d\s.-]+$/.test(value)) return "";
  const digits = value.replace(/\D/g, "");
  const code = digits.length === 48 ? [0, 12, 24, 36].map(i => digits.slice(i, i + 11)).join("") : digits;
  return /^8\d{43}$/.test(code) ? code : "";
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function moneyToCents(value: string): number | null {
  const cleaned = value.trim().replace(/^R\$\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(cleaned)) return null;
  const cents = Number(cleaned.replace(/[.,]/g, ""));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 2147483647 ? cents : null;
}

export function paymentChange(pago: boolean, userId: string, date = new Date()) {
  return { pago, pagoEm: pago ? date : null, pagoPor: pago ? userId : null };
}

export function parseIcms(source: string) {
  const text = source.replace(/\r/g, "").normalize("NFC");
  const match = (rx: RegExp) => text.match(rx)?.[1]?.trim() ?? "";
  const codeMatches = [
    ...Array.from(text.matchAll(/\b8\d{43}\b/g), x => x[0]),
    ...Array.from(text.matchAll(/\b8\d{10}[- .]?\d(?:[ \t\n]+\d{11}[- .]?\d){3}\b/g), x => x[0]),
  ];
  const codes = [...new Set(codeMatches.map(normalizeBarcode).filter(Boolean))];
  if (codes.length > 1) throw new Error("O PDF contém mais de uma guia diferente. Anexe um PDF por guia.");
  const codigoBarras = codes[0] ?? "";
  let valor = match(/TOTAL\s+A\s+RECOLHER[ \t]*(?:31\s*-\s*VALOR)?\s*([\d.]+,\d{2})\b/i);
  if (!valor && codigoBarras && /^[68]$/.test(codigoBarras[2])) {
    const cents = Number(codigoBarras.slice(4, 15));
    if (cents > 0 && cents <= 2147483647) valor = (cents / 100).toFixed(2).replace(".", ",");
  }
  const data = match(/DATA\s+VENCTO\.?\s*(\d{2}\/\d{2}\/\d{4})/i) || match(/\b(\d{2}\/\d{2}\/\d{4})\b/);
  const iso = data.split("/").reverse().join("-");
  const documentos = [...new Set((match(/NFE\s+ou\s+CTE\s*:\s*([\d, .\t\n]+)/i).match(/\d{1,44}/g) ?? []))].join(", ");
  return {
    contribuinte: match(/NOME\s+DO\s+CONTRIBUINTE[ \t]*\n\s*([^\n]+?)(?=\s{3,}|\n|$)/i),
    destinatario: match(/Nome\s+Destinat[áa]rio\s*:\s*([^\n]+?)(?=\s{3,}|\n|$)/i),
    referencia: match(/INF\.\s*COMPLEMENTARES\s*([\d./-]+)/i) || match(/\b(\d{3}\/\d{2}\.\d{3}\.\d{3}-\d{2})\b/),
    periodo: match(/PER[ÍI]ODO\s+REF\.?\s*(\d{2}\/\d{4})/i) || match(/(?<![\d/])((?:0[1-9]|1[0-2])\/\d{4})\b/),
    vencimento: validDate(iso) ? iso : "",
    codigoReceita: match(/25\s*-\s*C[ÓO]DIGO\s*(\d{4})\b/i),
    documentos,
    codigoBarras,
    valor,
  };
}
