import { createHash } from 'node:crypto';

export type TipoComprovantePiscina = 'ENTRADA' | 'VENDA';
export type ComprovantePiscina = { buffer: Buffer; mimetype: string; originalname: string };

export class PiscinaValidationError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'PiscinaValidationError';
  }
}

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export function assertPiscinaWriteRole(role: string): void {
  if (!['ADMIN', 'GERENTE', 'USER'].includes(role)) {
    throw new PiscinaValidationError(403, 'Permissão insuficiente para cadastrar, editar ou movimentar produtos.');
  }
}

export function validarChaveIdempotencia(chave: unknown): string {
  if (typeof chave !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{15,127}$/.test(chave)) {
    throw new PiscinaValidationError(400, 'Informe um identificador de operação válido (Idempotency-Key).');
  }
  return chave;
}

export function verificarReenvio(hashAnterior: string, hashNovo: string): void {
  if (hashAnterior !== hashNovo) {
    throw new PiscinaValidationError(409, 'Chave de operação reutilizada com dados diferentes. Reabra o formulário.');
  }
}

function isPdf(buffer: Buffer) { return buffer.subarray(0, 5).equals(Buffer.from('%PDF-')); }
function isJpeg(buffer: Buffer) { return buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff; }
function isPng(buffer: Buffer) { return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])); }
function isWebp(buffer: Buffer) { return buffer.length >= 12 && buffer.toString('ascii',0,4) === 'RIFF' && buffer.toString('ascii',8,12) === 'WEBP'; }

export function validarComprovante(file: ComprovantePiscina | undefined, tipo: TipoComprovantePiscina) {
  if (!file) throw new PiscinaValidationError(400, 'É obrigatório anexar um documento à entrada ou venda.');
  if (file.buffer.length === 0 || file.buffer.length > MAX_DOCUMENT_BYTES) {
    throw new PiscinaValidationError(file.buffer.length > MAX_DOCUMENT_BYTES ? 413 : 400, 'O anexo deve ter entre 1 byte e 10 MB.');
  }
  const mime = String(file.mimetype || '').toLowerCase();
  const nome = String(file.originalname || '').replace(/[\\/\r\n\0]/g, '_').slice(0, 180).trim();
  const ext = nome.split('.').at(-1)?.toLowerCase() ?? '';
  const allowed = (isPdf(file.buffer) && mime === 'application/pdf' && ext === 'pdf') ? 'application/pdf'
    : tipo === 'VENDA' && isPng(file.buffer) && mime === 'image/png' && ext === 'png' ? 'image/png'
    : tipo === 'VENDA' && isJpeg(file.buffer) && mime === 'image/jpeg' && ['jpg','jpeg'].includes(ext) ? 'image/jpeg'
    : tipo === 'VENDA' && isWebp(file.buffer) && mime === 'image/webp' && ext === 'webp' ? 'image/webp'
    : undefined;
  if (!allowed) throw new PiscinaValidationError(400, tipo === 'ENTRADA'
    ? 'Formato inválido: anexe uma nota fiscal PDF verdadeira.'
    : 'Formato inválido: anexe PDF ou imagem JPG, PNG ou WEBP verdadeira.');
  return { nome, mime: allowed, conteudo: Buffer.from(file.buffer), sha256: createHash('sha256').update(file.buffer).digest('hex') };
}

export function hashOperacao(payload: Record<string, unknown>, fileSha256: string) {
  return createHash('sha256').update(JSON.stringify([payload, fileSha256])).digest('hex');
}
