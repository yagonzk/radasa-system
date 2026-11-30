import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const source = fs.readFileSync(path.join(import.meta.dirname, '..', 'client/src/pages/Viagens.tsx'), 'utf8');
const salvar = source.split('const handleSubmit = ')[1]?.split('const ')[0] ?? source.slice(source.indexOf('    setSaving(true);'),source.indexOf('  };\n\n  return (',source.indexOf('    setSaving(true);')));

test('Ao salvar viagem, verificar valor de comissão devolvido pelo servidor', () => {
  assert.match(source, /const viagemAtualizada = await update\(editingViagem\.id, data\)/);
  assert.match(source, /Math\.abs\(Number\(viagemAtualizada\.valorComissao \?\? 0\) - valorComissaoAutomatica\) > 0\.005/);
  assert.match(source, /setEditingViagem\(viagemAtualizada\)/);
});
test('Não anunciar sucesso nem fechar a ficha se persistência divergir', () => {
  assert.match(source, /toast\.error\("O servidor manteve a comissão anterior/);
  assert.match(source, /setEditingViagem\(viagemAtualizada\);[\s\S]*?return;/);
});
test('A listagem deve recarregar dados gravados após salvar', () => {
  assert.match(source, /await loadRange\(columnFilters\.dataInicio, columnFilters\.dataFim\)/);
  assert.match(source, /toast\.warning\("O acerto foi salvo, mas não foi possível atualizar a listagem/);
});
test('Coluna de custos mantém total armazenado, sem mascarar R$ 275 com prévia de R$ 300', () => {
  assert.match(source,/const comissaoPersistida = Number\(viagem\.valorComissao \|\| 0\)/);
  assert.match(source,/const totalCusto = viagemTotalCusto\(v, locais\)/);
});
