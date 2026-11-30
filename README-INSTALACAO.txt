RADASA - Resiliencia na vinculacao de NF-e aos romaneios (v1)

OBJETIVO
- Evitar rajadas de pedidos pesados contra o Neon em cada isolate do Worker.
- Separar as importacoes de NF-e com fila pequena e limite de uma por vez por isolate.
- Processar arquivos em lotes de cinco, sequencialmente, sem retry automatico de escrita.
- Priorizar login/perfil fora do limite global da API (o limitador exclusivo de login permanece).
- Rejeitar excesso momentaneo com HTTP 503 e Retry-After, em vez de acumular pedidos ilimitados.

ATENCAO
- Esta correcao nao prova nem garante a causa ou a recuperacao da indisponibilidade atual.
- A fila e local ao isolate: multiplos isolates necessitam pooling no Neon/Hyperdrive e limites no Cloudflare.
- A compilacao final deve ser executada na versao local do Radasa; o instalador reverte erros.
- Nao modifica DB, Prisma schema, XML, o modulo CIOT ou a impressao.
- Com timeout durante uma importacao, confira as NF-e vinculadas antes de reenviar o lote.

PASSOS
1) Extraia este ZIP na pasta raiz do seu projeto Radasa.
2) Execute: node .\INSTALAR-RADASA-RESILIENCIA-NFE.mjs
3) Se aparecer RADASA_NFE_RESILIENCIA=INSTALADA_VERIFICADA, faca o deploy normalmente.
4) Se aparecer RADASA_NFE_NAO_INSTALADO ou RADASA_NFE_RESILIENCIA=REVERTIDA, nao publique.

DIAGNOSTICO DA QUEDA
Antes do deploy, analise Workers > Logs > Issues e Neon > Monitoring.
Por seguranca, nao envie DATABASE_URL, tokens ou arquivos .env.
