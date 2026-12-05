# Estado atual

**Atualizado em:** 2026-12-04, por Claude (projeto "Portal de Serviços EP")

## Em uma frase

O repositório da Escola está no ar (github.com/escoladoparlamentosp/portal-ep, privado), com código, documentação e as migrações 001–013 e 090 do banco único testadas. Vídeos já usam o login único e esperam a autorização do responsável no Mutirão.

## Onde estamos

- Etapa 1 concluída: código e documentação no repositório da Escola (ver `README.md`).
- Etapa 2: banco novo **ERP EP** criado na conta Supabase da Escola (ref `project-ref`) com 001–013 e 090 rodadas e conferidas em 04/12. Começa vazio, sem usuários. Falta 014 (RH).
- Vídeos (2.2): site em `portal/site/videos/` usa o login do Mutirão; cada pedido vira tarefa de autorização para o responsável; operador só roda autorizados.
- O código de acesso antigo dos vídeos esteve no histórico do repositório privado: considerado queimado (some no banco novo).
- O portal no ar (1.0) é homologação: dados descartáveis. O `credenciamento-ep` (conta pessoal do responsável) segue no ar até a virada; nada mais grava nele: ponte e rotinas da ep-micro já usam o ERP EP.
- Oracle (ver `infra/ORACLE.md`): duas máquinas gratuitas. A ep-micro (1 GB) roda a ponte, backups diários, Diário Oficial (tudo no ERP EP), calendário e boletim. A ep-servidor (ARM, 4 OCPU, 24 GB) está vazia. Entrada pelo Cloud Shell, não pelo Mac.

## Onde está o repositório

- github.com/escoladoparlamentosp/portal-ep (privado, ramo `main`). responsável (`conta-exemplo`) é colaborador; o app do Claude está instalado.

## Próximo passo

1. Portal 2.0 no ar desde 2026-12-04 em escoladoparlamentosp.netlify.app, ligado ao ERP EP e ao GitHub (publica a cada push no `main`); responsável já entrou como admin. Ponte do Sympla gravando no ERP EP desde 2026-12-04 (3.2). Rotinas da ep-micro (Diário Oficial, calendário, boletim e o dump diário) também no ERP EP desde 2026-12-04. Falta conferir módulo a módulo (4.2) e trocar no Outlook o link do calendário.
1. Novos usuários: o admin libera o e-mail no Mutirão e cria o usuário em Supabase › Authentication › Add user (sem cadastro aberto no site).
1. Trazer para o repositório as rotinas que já rodam na ep-micro (`~/ep/rotinas`, `~/ep/diario`), sem segredos.
2. ep-servidor: ferramentas instaladas e EP-animacao funcionando (03/12). Operador de vídeos ligado como serviço desde 04/12, com voz ElevenLabs; edição de vídeo gravado em montagem (3.5): envio dos brutos pela página de Vídeos já funciona (04/12), falta o primeiro vídeo real.
3. Tarefa 2.3: permissões do RH (014).
3. Tarefa 1.5: notas por módulo em `ARQUITETURA.md`.

- Certificados por e-mail (4.6) ligados desde 2026-12-04: cada certificado emitido sai por e-mail em até 15 min (Brevo, remetente certificados@example.com, até 290/dia).

## Bloqueios

- Nenhum no momento.
