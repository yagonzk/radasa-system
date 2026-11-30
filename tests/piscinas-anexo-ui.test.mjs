import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptAnexo, verificarAnexo, LIMITE_ANEXO_BYTES } from '../client/src/lib/piscinas-anexo.ts';

test('entrada aceita apenas nota fiscal em PDF', () => {
  assert.equal(acceptAnexo('ENTRADA'), '.pdf,application/pdf');
  assert.equal(verificarAnexo({name:'nota.pdf',type:'application/pdf',size:1024}, 'ENTRADA'), null);
  assert.match(verificarAnexo({name:'foto.png',type:'image/png',size:100}, 'ENTRADA'), /PDF/);
});

test('venda aceita PDF ou foto JPG PNG WEBP', () => {
  assert.equal(verificarAnexo({name:'comprovante.jpg',type:'image/jpeg',size:500}, 'VENDA'), null);
  assert.equal(verificarAnexo({name:'comprovante.webp',type:'image/webp',size:500}, 'VENDA'), null);
  assert.equal(verificarAnexo({name:'recibo.pdf',type:'application/pdf',size:200}, 'VENDA'), null);
  assert.match(verificarAnexo({name:'malware.svg',type:'image/svg+xml',size:100}, 'VENDA'), /PDF|JPG/);
});

test('rejeita arquivo vazio ou maior que 10MB', () => {
  assert.match(verificarAnexo({name:'nota.pdf',type:'application/pdf',size:0}, 'ENTRADA'), /vazio/);
  assert.match(verificarAnexo({name:'nota.pdf',type:'application/pdf',size:LIMITE_ANEXO_BYTES+1}, 'ENTRADA'), /10 MB/);
});
