# Radasa Piscinas — anexos e comprovantes

## Alterações

- Removido o campo **Documento / referência** dos formulários de entrada e venda.
- Seleção de arquivo com clique ou arrastar e soltar; mostra o arquivo escolhido e permite substituí-lo ou removê-lo.
- **Entrada:** nota fiscal em PDF. **Venda:** PDF ou foto JPG, PNG, WEBP. Limite de 10 MB por arquivo.
- Histórico exibe nome do anexo e dois botões: **Visualizar** (prévia de imagem ou PDF dentro do aplicativo) e **Baixar** (download autenticado).
- Preservados dados, anexos, saldos, rotas, banco de dados, licenças e módulos existentes. A coluna antiga `documento` continua no banco apenas por compatibilidade com registros passados.
- Esta alteração de interface **não exige migração do banco**. O banco precisa apenas estar na versão anterior do módulo Piscinas, que já inclui `anexoNome`, `anexoMime` e `anexoConteudo`.

## Instalação e publicação (PowerShell)

Extraia o ZIP numa pasta nova e, dentro dela, execute:

```powershell
.\PUBLICAR-PISCINAS-ANEXOS.ps1
```

Somente depois de todas as verificações passarem:

```powershell
.\PUBLICAR-PISCINAS-ANEXOS.ps1 -Publicar
```

Nenhum dos scripts aplica migrações. O `precheck`/`prebuild:cloudflare` existente gera o catálogo real de pedágios, caso esteja faltando.
