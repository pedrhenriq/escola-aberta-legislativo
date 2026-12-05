# Tarefas

Status: `a fazer` · `em andamento (quem)` · `bloqueada (motivo)` · `feita AAAA-MM-DD`.
Marque `em andamento` com seu nome ANTES de começar. **(responsável)** = só o responsável pode fazer.

## Etapa 1 · Repositório e documentação única
| # | Tarefa | Status |
|---|---|---|
| 1.1 | **(responsável)** Criar conta GitHub da Escola; criar o repositório privado vazio `portal-ep`, convidar `conta-exemplo` como colaborador e instalar o app do Claude nele | feita 2026-11-30 |
| 1.2 | Criar repositório privado único (monorepo): `portal/`, `banco/`, `servicos/participantes/`, `servicos/videos/`, `servicos/diario-oficial/`, `infra/` | feita 2026-11-30: github.com/escoladoparlamentosp/portal-ep (privado) |
| 1.3 | Mover esta pasta de documentação para a raiz do repositório | feita 2026-11-30 |
| 1.4 | Importar a versão mais nova de cada código, sem chaves | feita 2026-11-30 (portal 2.0 + participantes da 1.0 de 24/11; SQL em `banco/legado/`; ponte do EP-crm ainda com Chatwoot; `videos-ep/` original; `doc_camara.py`). Fora por ora: EP-animacao e motion-film-pipeline |
| 1.5 | Escrever `ARQUITETURA.md` por módulo (como operar, dependências) | a fazer |
| 1.6 | **(responsável)** Decidir EP-animacao | feita 2026-11-30: mantido em `design/ep-animacao/` |

## Etapa 2 · Banco único
| # | Tarefa | Status |
|---|---|---|
| 2.1 | Esquema único com migrações numeradas (`banco/001_*.sql`…), reexecutáveis, e uma função única "é da equipe?" | 001–013 e 090 feitas e testadas 2026-11-30 (Postgres local com simulação do Supabase); 014 segue na tarefa 2.3 |
| 2.2 | Vídeos no login único: tabelas `video_*` no mesmo banco, fim do código de acesso, pedido ligado a iniciativa do Mutirão | feito 2026-11-30 (013 + site + operador; teste `banco/teste/fumaca-videos.sql`). Cada pedido gera uma tarefa "Autorizar vídeo com IA" no Mutirão para o responsável; o operador só pega autorizados. Falta: escolher a iniciativa do Mutirão no formulário do pedido (hoje a tarefa fica avulsa) |
| 2.3 | Permissões do RH no banco (escala, férias, trocas), testadas com duas contas | a fazer (sem urgência) |
| 2.4 | Banco novo do portal 2.0 (limite de 2 projetos por conta no gratuito) | feita 2026-12-04: responsável criou conta Supabase da Escola (e-mail institucional), org "Escola do Parlamento Paulistano", projeto **ERP EP** (ref `project-ref`, sa-east-1). Migrações 001–013 e 090 rodadas pelo SQL Editor e conferidas (42 tabelas, todas com RLS; 65 regras; 6 baldes). Começa vazio (decisão do responsável). O `credenciamento-ep` antigo (conta pessoal) segue no ar até a virada, com ponte e rotinas reativadas; cópia final em `~/ep/backups/` (md5 a30958f6…) |

## Etapa 3 · VM da Oracle
| # | Tarefa | Status |
|---|---|---|
| 3.1 | Levantar a VM: processador, memória, disco, sistema | feito 2026-12-03 pelo Cloud Shell (são duas máquinas: ep-micro e ep-servidor). Ver `infra/ORACLE.md` |
| 3.2 | Ponte de participantes sem Chatwoot, apontando para o banco novo | feita 2026-12-04: `~/ep/crm/crm.env` na ep-micro recebeu `SUPABASE_URL` e `SUPABASE_SECRET_KEY` do ERP EP (copiadas da ep-servidor pelo Cloud Shell, sem passar pelo chat); `nuvem_hash`/`nuvem_estado` zerados para reenvio completo. Cópias do antes: `crm.env.antigo-2026-12-04` e `dados/ep-crm.antes-erp-2026-12-04.sqlite`. Chatwoot fica desligado (sem token); retirar o código dele é limpeza pendente |
| 3.3 | Diário Oficial: `doc_camara.py` agendado todo dia, gravando direto no banco do Mutirão | roda na ep-micro (seg a sex 10:15) e grava no Mutirão do ERP EP desde 2026-12-04. Falta trazer `diario.py` para o repositório |
| 3.4 | Operador de vídeos na VM com Claude Code logado na assinatura do responsável, com autorização do responsável no Mutirão antes de cada pedido rodar (confirmar termos de uso) | feito 2026-12-04: serviço `ep-operador` na ep-servidor, voz ElevenLabs, teste de ponta a ponta. Falta a edição de vídeo gravado (3.5) |
| 3.8 | Modo enxuto dos vídeos (responsável, 04/12): motores com identidade comum, fluxo `motor` no banco (015), operador e portal com roteiro por cenas, rascunho 360p, ajuste por cena, voz e final só aprovados | feita 2026-12-04: 015 no ERP EP, teste completo na ep-servidor aprovado pelo responsável, conserto da legenda .srt instalado (4d2efd8) |
| 3.5 | Edição de vídeo gravado na ep-servidor | em andamento (Claude): decisão do responsável 04/12: sem SharePoint (sincronização instável); os estagiários mandam os brutos pela página de Vídeos, direto para a Oracle por link de envio (018 + serviço `ep-envios`, ligado e testado 04/12). Motor de edição instalado em `~/ep/edicao` e etapa "arquivos e som" testada com um vídeo sintético. Falta: publicar a página (PR #8) e o primeiro vídeo real de ponta a ponta |
| 3.6 | Peças curtas (EP-animacao) na VM, sem IA (baixar vozes Piper na VM) | feito 2026-12-03 na ep-servidor (teste em 18 s). Falta: entregar os .mp4 para a equipe sem passar pelo Cloud Shell (SharePoint via rclone ou Supabase storage) |
| 3.7 | Backup diário do banco feito pela VM, guardado no disco da VM e em armazenamento gratuito (Oracle ou SharePoint) | em boa parte pronto na ep-micro (dump diário 03:30, cópia semanal `backup_fora.sh`). O dump diário (`backup_supabase.sh`, pg_dump) passou a copiar o ERP EP em 2026-12-04. Falta: conferir o destino da cópia semanal, trazer as rotinas para o repositório |

## Etapa 4 · Portal 2.0 no ar
| # | Tarefa | Status |
|---|---|---|
| 4.1 | Núcleo comum `ep-core.js` (login, menu, listas únicas) — etapa E1 antiga | a fazer |
| 4.2 | Ligar as páginas ao banco novo; testar módulo a módulo | em andamento (Claude): páginas já apontam para o ERP EP; falta conferir módulo a módulo no ar, a começar por vídeos |
| 4.3 | Site Netlify novo ligado ao repositório, com a guarda de login | feita 2026-12-04: o mesmo site `escoladoparlamentosp.netlify.app` (decisão do responsável) ligado ao GitHub (`main`, base `portal`, publica `portal/site`); variáveis `SUPABASE_URL` e `SUPABASE_SECRET_KEY` do ERP EP; responsável entrou como admin. Publica sozinho a cada push no `main` |
| 4.4 | Cargas iniciais: Asana, Sympla (ponte), salas, escala, base de conhecimento | a fazer |
| 4.5 | Certificados pelo portal, com o programa completo no verso (disciplinas, docentes, datas, carga horária, campos do conselho) e certificado de módulo parcial | pronto no ar (PR #5; migração 016 rodada no ERP EP em 2026-12-04, botão "Montar programa" conferido por responsável). **A fazer (responsável deixou para depois):** montar o programa de um curso real, conferir a prévia, pedir aprovação e emitir; depois decidir o envio (comunicado do Sympla com o link; e-mail automático gratuito) |
| 4.6 | Envio automático dos certificados por e-mail (Brevo gratuito, fila na ep-micro) | feita 2026-12-04: 017 rodada no ERP EP; `enviar.py` na ep-micro a cada 15 min; remetente `certificadosep@saopaulo.sp.leg.br` (conta Brevo do responsável, chave de API em `~/ep/.env`); e-mail de teste aceito pelo Brevo. Entrega conferida: Gmail cai na caixa de entrada; caixas @saopaulo.sp.leg.br caem no spam (filtro da Câmara). A TI não autentica o domínio; plano B, se piorar: conta Gmail da Escola só para certificados |
| 4.7 | Reformular a interface do Designer EP (prévia fixa ao lado dos controles, formatos em faixa, painel enxuto, setas para trocar fonte e textura) | em andamento (Claude): primeira rodada no PR do ramo `claude/project-thread-jmr5a3`; esperando o responsável testar |

## Etapa 5 · Desligar e arquivar
| # | Tarefa | Status |
|---|---|---|
| 5.1 | **(responsável)** Aprovar apagamento do Supabase e do site da 1.0, após última cópia | a fazer |
| 5.2 | Mover para `CEE/_Arquivo/` com data: `portal EP/`, `portal EP 2.0/`, `videos-ep-operador/`, cópias do kit, parte Chatwoot do EP-crm | a fazer |
| 5.3 | Refazer kit de vídeos e pacote do operador a partir do repositório | a fazer |
