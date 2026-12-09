import test from 'node:test';
import assert from 'node:assert/strict';
import { isReceiptPdf, MAX_RECEIPT_BYTES } from '../shared/icms-comprovante.ts';
import { paymentChange } from '../shared/icms.ts';
const bytes = new TextEncoder().encode('%PDF-1.7\nexample');
test('aceita comprovante PDF com nome válido',()=>assert.equal(isReceiptPdf('comprovante.PDF',bytes),true));
test('rejeita extensão inválida ou conteúdo sem assinatura PDF',()=>{assert.equal(isReceiptPdf('comprovante.txt',bytes),false);assert.equal(isReceiptPdf('comprovante.pdf',new TextEncoder().encode('texto')),false);});
test('rejeita comprovante vazio ou maior que 5 MiB',()=>{assert.equal(isReceiptPdf('vazio.pdf',new Uint8Array()),false);const large=new Uint8Array(MAX_RECEIPT_BYTES+1);large.set(bytes);assert.equal(isReceiptPdf('grande.pdf',large),false);});
test('alternar pagamento preserva o comprovante independente da situação',()=>{const initial={pago:true,comprovanteNome:'recibo.pdf',comprovantePdfUrl:'pdf'};const result={...initial,...paymentChange(false,'u1')};assert.equal(result.pago,false);assert.equal(result.comprovanteNome,'recibo.pdf');assert.equal(result.comprovantePdfUrl,'pdf');});
