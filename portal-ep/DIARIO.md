# Diário de trabalho

Uma entrada por sessão, mais nova no topo: data, quem (pessoa ou IA e conta), o que foi feito, o que ficou pendente.

## 2026-12-04 (noite, 19h) · Claude (projeto "Portal de Serviços EP", thread "Reformular a interface do Designer EP")
- responsável achou ruim a usabilidade do Designer EP: espaços em branco e idas e vindas de rolagem para ver o efeito de fonte, layout, cor e textura.
- Rodada 3 de interface (só CSS e um script pequeno, nenhuma função tirada): na etapa Ajuste, a prévia fica fixa à esquerda e os controles rolam por dentro da coluna da direita; os formatos viraram uma faixa de miniaturas sob a prévia (o ativo fica marcado); combinações, círculos de cor e botões de fundo ficaram menores; setas ‹ › ao lado de "Fonte do título", "Fonte do texto" e "Textura" para passar opção por opção vendo a prévia. No celular continua empilhado.
- Imagem antes/depois: `designer-ep/antes-depois-ajuste.png` nos arquivos do projeto.
- Pendente: responsável testar no PR e dizer o que mais incomoda (ex.: etapa 2 de composições, formulário à esquerda).

## 2026-12-04 (noite, 18h) · Claude (projeto "Portal de Serviços EP", thread "Editar vídeo gravado na Oracle")
- Decisão do responsável: os brutos vêm dos estagiários por um link de envio dentro da página de Vídeos, com limite de tamanho; nada de SharePoint (a sincronização no Mac é instável) nem de credencial da Câmara na VM.
- Migração 018 (`video_envios`, limites em `video_config`) testada local e rodada no ERP EP. Serviço `ep-envios` ligado na ep-servidor. Página de Vídeos com caixa de envio no pedido de edição. CORS do link de envio da Oracle conferido no navegador; teste de ponta a ponta (pedido → link → envio pelo navegador → recebido na máquina) ok.
- `instalar-edicao.sh`: o DeepFilterNet não tem pacote ARM para Python 3.12; o script instala Rust (rustup) para compilar.
- Motor instalado (`~/ep/edicao`); etapa "arquivos e som" (DeepFilterNet + Whisper medium + rostos) rodou na ep-servidor com um vídeo sintético. A ep-servidor ficou no ramo do PR #8 até o merge (voltar com `git checkout main && git pull`).
- Pendente: merge do PR #8 (publica a página) e o primeiro vídeo real.

## 2026-12-04 (noite, 17h30) · Claude (projeto "Portal de Serviços EP", thread "Enviar certificados por e-mail")
- Certificados por e-mail (4.6): migração `017_cert_envio.sql` (fila `cert_envios` alimentada ao emitir; revogar cancela; lote limitado a 290 por 24 h), testada no Postgres local (`teste/fumaca-cert-envio.sql`).
- `servicos/certificados/enviar.py` (só biblioteca padrão) manda pelo Brevo, roda na ep-micro a cada 15 min. Portal mostra a situação do e-mail de cada certificado e tem "Enviar por e-mail"/"reenviar".
- Limites conferidos em 04/12: Brevo gratuito 300/dia; Resend gratuito 100/dia. Escolhido Brevo.
- Ligado no mesmo dia: responsável criou a conta Brevo (remetente `certificados@example.com`) e colou a chave de API no Cloud Shell; 017 rodada no ERP EP; `~/ep/certificados/enviar.py` no cron da ep-micro (15 min); teste aceito pelo Brevo (201).
- Dica: o Cloud Shell não recebe digitação do navegador do Claude; colar por evento `paste` no `.xterm-helper-textarea` do iframe funciona.
- Entrega: Gmail na caixa de entrada; caixa da Câmara (certificados@example.com) no spam. responsável: a TI da Câmara não atende; seguimos com Brevo. Plano B: Gmail da Escola só para certificados.

## 2026-12-04 (noite, 17h) · Claude (projeto "Portal de Serviços EP", thread "Criar certificados no portal")
- Certificados (4.5): programa completo do curso no verso. Migração `016_cert_programa.sql` (docentes, disciplinas por módulo com encontros, campos extras do conselho, certificado de módulo parcial), testada no Postgres local.
- Participantes › Certificados: verso "Programa do curso", editor do programa (colar do Excel), botão "Emitir certificado de módulo". Verso ajusta a letra e, se não couber, continua em outra folha.
- Pendente: rodar a 016 no ERP EP e conferir com um curso real.

## 2026-12-04 (noite, 16h30) · Claude (projeto "Portal de Serviços EP")
- Rotinas da ep-micro no ERP EP: responsável gerou a senha do banco no Supabase e colou no Cloud Shell; o script conferiu e gravou `SUPABASE_DB_URL` e `SUPABASE_SERVICE_KEY` em `~/ep/.env` (cópia do antes guardada).
- Rodadas de teste: boletim ok; calendário ok depois de trocar o endereço fixo do projeto no código e mandar a chave nova só como `apikey` (0 eventos, Mutirão vazio); Diário Oficial ok ("a última rodada já cobre até hoje"; as 16 publicações de hoje ficaram só no banco antigo). pg_dump do ERP EP conferido.
- Pendente: link novo do calendário no Outlook; trazer as rotinas para o repositório.

## 2026-12-04 (noite) · Claude (projeto "Portal de Serviços EP")
- Ponte do Sympla (ep-micro) passou a gravar no ERP EP: chaves copiadas da ep-servidor direto para `~/ep/crm/crm.env` pelo Cloud Shell, marcas de envio zeradas e serviço reiniciado. Esquema `part_*` do ERP EP conferido igual ao antigo antes da troca.
- Envio completo conferido às 16:18 (SP) em 92 s: 198 eventos, 5 encontros, 40.008 pessoas, 72.546 inscrições, 2 presenças, painel. A primeira volta deu "database is locked" (leitura do Sympla e envio ao mesmo tempo) e a seguinte passou sozinha.
- Pendente: rotinas da ep-micro (Diário Oficial, calendário, boletim) ainda no banco antigo; retirar o código do Chatwoot da ponte.

## 2026-12-04 (fim da tarde) · Claude (projeto "Portal de Serviços EP")
- Portal 2.0 no ar no mesmo endereço da 1.0: responsável criou o usuário dele no ERP EP, pôs `SUPABASE_URL` e a chave secreta do ERP EP no Netlify e ligou o site ao repositório (base `portal`, publica `portal/site`). Entrou e logou.
- A 1.0 foi substituída no endereço; dá para voltar em Deploys › Publish deploy. Participantes ficam vazios até a ponte mudar de banco (3.2).

## 2026-12-04 (tarde) · Claude (projeto "Portal de Serviços EP")
- Primeiro vídeo de teste inteiro na Oracle (18 s). responsável aprovou o funcionamento e pediu: editor que melhore aos poucos e custe pouco; logos a 70% da Câmara; sonoplastia mais baixa.
- Modo enxuto ligado ao operador: `motores/_comum/` (ep_video.py, voz_cenas.py, assinatura.js, identidade.json), agentes `roteiro-motor` e `ajuste-motor`, migração 015 (fluxo `motor`), página de vídeos com roteiro por cenas e ajuste por cena. Testado localmente: rascunho em ~9 s sem IA, final com -14 LUFS, assinatura com parceiros.
- Pendente: rodar 015 no ERP EP, atualizar a ep-servidor (piper no Python da biblioteca) e fazer um pedido de teste no modo enxuto.
- 015 rodada no ERP EP e ep-servidor atualizada. Pedido de teste no modo enxuto (be4c4b09) passou por todas as etapas na Oracle: roteiro por IA (4 cenas, 0,8 min), rascunho 360p com voz local em ~1 min, ajuste da cena 2 pela IA em 12 s, voz ElevenLabs em 22 s (419 caracteres, só as 4 cenas), final 1080p em ~2 min (28 s, -14,7 LUFS, 19 MB).
- Achado no teste: a legenda .srt pareava blocos de legenda com cenas e saía curta. Corrigido: cada bloco leva o texto que aparece na tela (motores e `ep_video.py`), e o `.srt` sai um por bloco. Falta atualizar a ep-servidor com esse conserto (Cloud Shell pede login do responsável).

## 2026-12-04 · Claude (projeto "Portal de Serviços EP")
- responsável criou a conta Supabase da Escola e o projeto ERP EP. Migrações 001–013 e 090 rodadas pelo SQL Editor (texto conferido por hash antes de cada execução). Conferência: 42 tabelas com RLS, 59 funções, 65 regras, 12 gatilhos, 6 baldes, 0 usuários.
- Ponte e rotinas da ep-micro reativadas no banco antigo até a virada. Cópia final do antigo guardada nas duas máquinas.
- Pendente: chaves do ERP EP na VM; apontar portal, ponte, operador e backup; responsável entrar e virar admin; 003 ainda aponta para o endereço antigo do Netlify.
- Supabase novo não dá mais acesso da API às tabelas criadas pelo SQL (a chave secreta recebia 403). Criada a migração 000 e o conserto `utilitarios/reaplicar-permissoes-api.sql`, testados localmente simulando o modelo novo e aplicados no ERP EP; permissões conferidas idênticas às do modelo antigo (955 linhas, mesmo hash).
- Chave pública e endereço do ERP EP no site 2.0 e na guarda. Chave secreta em `~/ep/erp-ep.env` na ep-servidor (600), colada pelo responsável.
- Backup diário do ERP EP na ep-servidor (cron 00:30 SP), primeiro rodado: 43 tabelas, cópia no bucket. Operador de vídeos adaptado à ep-servidor e ligado como serviço `ep-operador` (Node 22, ffmpeg 7, lemo-opuscar, voz ElevenLabs com chave colada pelo responsável). Pedido de teste rodou todas as etapas até o final na máquina.
- Pendente: edição de vídeo gravado (3.5); apagar o pedido de teste quando o responsável tiver visto.

## 2026-12-03 (tarde) · Claude (projeto "Portal de Serviços EP")
- ep-servidor preparada (`infra/ep-servidor/instalar.sh`): ffmpeg, Node, sqlite, rclone, Piper com voz pt_BR. responsável cadastrou a chave só leitura no GitHub; repositório clonado em `~/ep/portal-ep`.
- EP-animacao rodou na ep-servidor: exemplo de orçamento em feed e story, 18 s.
- Pendente: Claude Code na ep-servidor com o login do responsável (operador de vídeos), destino dos arquivos gerados, mover rotinas da ep-micro para o repositório.

## 2026-12-03 · Claude (projeto "Portal de Serviços EP")
- Levantamento só de leitura das máquinas da Oracle pelo Cloud Shell (responsável logou no navegador). Resultado em `infra/ORACLE.md`.
- Descobertas: a chave `ep_oracle` do Mac nunca existiu (entrada é pelo Cloud Shell, chave `ep_vps`); há uma segunda máquina, ep-servidor (ARM, 4 OCPU, 24 GB), vazia; a ep-micro já faz backup diário do Supabase e da ponte e roda Diário Oficial, calendário e boletim.
- Pendente: trazer `~/ep/rotinas` e `~/ep/diario` para o repositório; usar a ep-servidor antes que a Oracle a recolha por ociosidade.

## 2026-11-30 (noite, 21h) · Claude (projeto "Portal de Serviços EP")
- Tarefa 2.2 feita: migração 013 (vídeos pelo login único; cada pedido gera tarefa "Autorizar vídeo com IA" no Mutirão para o responsável; só ele decide; banco trava "rodando" sem autorização). Site de vídeos e operador ajustados. Teste `banco/teste/fumaca-videos.sql` passa, com 001–013 e 090 rodando do zero e em dobro.
- O código de acesso real dos vídeos estava em 011 e no legado; trocado por `TROQUE-ESTE-CODIGO`. Fica no histórico do repositório privado: tratar como queimado.
- Pendente: levantar a VM da Oracle quando o Mac do responsável estiver ligado; escolher iniciativa no formulário de vídeo.

## 2026-11-30 (noite, 20h) · Claude (projeto "Portal de Serviços EP")
- responsável criou o repositório `escoladoparlamentosp/portal-ep`, convidou `conta-exemplo` e instalou o app do Claude.
- Todo o histórico (8 commits) enviado ao ramo `main`. O repositório passa a ser a fonte de verdade; o bundle nos arquivos do projeto fica como cópia antiga.

## 2026-11-30 (noite) · Claude (projeto "Portal de Serviços EP")
- responsável criou a conta GitHub `escoladoparlamentosp` e decidiu manter o EP-animacao.
- EP-animacao trazido para `design/ep-animacao/` (sem vozes .onnx, áudios nem saídas).
- Migrações 001–012 e 090 montadas a partir do `legado/`, com `ep_e_equipe()` novo; testadas do zero, em dobro e com teste de fumaça (`banco/teste/`).
- Pendente: responsável criar o repositório vazio, convidar `conta-exemplo` e instalar o app do Claude; depois, subir.

## 2026-11-30 (tarde) · Claude (projeto "Portal de Serviços EP")
- Montou o repositório provisório `portal-ep/`: portal 2.0 com `participantes/` da 1.0 (mais nova, de 24/11), SQL legados, ponte de participantes, motor de vídeos (só código, estilos e marcas; sem projetos e brutos), rotina do Diário Oficial.
- Esvaziou endereços e chaves de banco no código (guarda, credenciamento, função de push).
- Comparou 1.0 e 2.0: idênticos fora `participantes/` e os `config.js`; SQL idênticos (a 2.0 não tinha `importacoes.sql`).
- Propôs a ordem das migrações em `banco/PLANO-MIGRACOES.md`.
- Pendente: subir no GitHub (responsável), escrever as migrações.


## 2026-11-30 · Claude (projeto "Portal de Serviços EP")
- Mapeou todas as pastas de `CEE` (só leitura) e escreveu o doc "Mapa dos sistemas da Escola do Parlamento".
- responsável decidiu a direção (ver `DECISOES.md` de 2026-11-30).
- Criou esta documentação inicial (`AGENTS.md`, `ESTADO.md`, `TAREFAS.md`, `ARQUITETURA.md`, `DECISOES.md`, `DIARIO.md`).
- Pendente: conta GitHub (responsável), decisão sobre EP-animacao (responsável).
