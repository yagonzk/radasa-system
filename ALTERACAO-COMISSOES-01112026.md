# Radasa System — comissão por cidade com vigência em 01/11/2026

Integração direta na aplicação existente (sem migração SQL e sem modificar a produção).

| Localidade | Até 31/10/2026 | Desde 01/11/2026 |
| --- | ---: | ---: |
| Colniza (MT) | R$ 350,00 | R$ 400,00 |
| Municípios do Pará (UF PA) | R$ 300,00 | R$ 350,00 |
| Outros | R$ 275,00 até 30/09; R$ 300,00 desde 01/10 | R$ 300,00 |

## Arquivos alterados

- `server/utils/comissao.ts`: regra de vigência aplicada no servidor.
- `client/src/lib/comissao.ts`: mesma regra na interface, cálculos e documentos.
- `client/src/components/cadastros/LocaisTab.tsx`: texto explicativo das vigências.
- `client/src/pages/Viagens.tsx`: mensagem dinâmica do valor da comissão escolhida.
- `tests/comissao-vigencia-0111.test.mjs`: testes de fronteiras e preservação dos valores persistidos.

## Preservação histórica

- Nenhuma viagem, holerite, fechamento ou valor cadastrado no banco foi alterado por este pacote.
- Novas viagens usam a data do manifesto para selecionar o valor correto.
- Valores gravados em viagens/holerites permanecem prioritários; uma edição sem mudança de destino/data não altera a comissão de forma silenciosa.
- O cadastro de locais mostra o valor atual, mas `valorComissaoLegado` continua preservado para os cálculos históricos.
- Locais antigos do PA sem UF ainda são reconhecidos quando o valor legado e a data de criação identificam esse caso; nos cadastros normais, o critério é `uf = PA`.

## Instalação

Este ZIP contém o projeto completo. Substitua a versão local pelos arquivos do ZIP, configure o ambiente como no fluxo normal do Radasa e execute `pnpm run check` e `pnpm run deploy:cloudflare` após validar a branch e o destino do deploy. Não rode migrações SQL para este ajuste. **O ZIP não foi publicado automaticamente.**

## Verificações realizadas no pacote

- Teste novo: `node --experimental-strip-types --test tests/comissao-vigencia-0111.test.mjs` — passou.
- Testes anteriores de comissão: `node --experimental-strip-types --test tests/comissao-vigencia-0110-fontes-atuais.test.mjs tests/comissao-acerto-0110.test.mjs` — passaram.
- Suíte `tests/*.test.mjs` — 132 passaram, 2 falharam em `tests/ciot-b119-payload-final.test.mjs` (CIOT, fora do escopo da alteração e sem modificações no respectivo código). Não foi realizado `pnpm run check` nem build/deploy: dependências npm não estavam instaladas no ambiente de preparação.

## Acompanhamento

É necessário conferir após o deploy uma viagem Colniza datada 31/10/2026 e 01/11/2026, uma cidade do Pará nas mesmas datas, um destino em MT fora de Colniza e um holerite já fechado. O sistema de produção só muda quando a nova versão for publicada.

## Correção 04/11/2026 — Tela Cadastros > Locais
- A coluna "Comissão vigente" agora calcula o valor pelo destino/UF com a regra de 01/11/2026 em vez de exibir `locais.valorComissao` (valor legado).
- A busca numérica também usa o valor vigente.
- Nenhum `UPDATE` em `locais`, `viagens` ou `fechamentos` é necessário; o histórico permanece armazenado e continua sendo resolvido pela data da operação.
- Regressão: `node --experimental-strip-types --test tests/cadastro-locais-comissao-vigente-0111.test.mjs tests/comissao-vigencia-0111.test.mjs`.

## Correção de dependência faltante nos ZIPs anteriores (pedágios)
- Foi identificado que o ZIP original enviado e os ZIPs anteriores omitiam os arquivos `server/data/pedagios-brasil.ts` e `server/data/pedagios-nacional.generated.ts`.
- Foi incluído `server/data/pedagios-brasil.ts` com tipos e importação explícita do snapshot nacional.
- **Não foi incluído um snapshot inventado/vazio**: ele deve ser baixado de ANTT/OSM pelo gerador já presente no sistema antes do check e deploy.
- No PowerShell, após `pnpm install --frozen-lockfile`, execute `./PREPARAR-E-VALIDAR-ANTES-PUBLICAR.ps1`; o script exige a geração de um snapshot não vazio, executa check e testes e bloqueia publicação diante de erro.
- A geração requer acesso à Internet e pode depender da disponibilidade das fontes oficiais. Nenhum dado da produção foi alterado.
