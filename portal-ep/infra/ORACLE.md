# Máquinas na Oracle Cloud

Levantamento só de leitura feito em 2026-12-03 pelo Claude, pelo Cloud Shell da conta `conta-exemplo` (região Brazil East, São Paulo). Nada foi alterado.

## Como entrar

- Pelo **Cloud Shell** do console da Oracle (ícone `>_`, menu de ferramentas de desenvolvedor). A chave fica lá: `~/.ssh/ep_vps`.
- `ssh -i ~/.ssh/ep_vps ubuntu@<ip>`.
- A chave `ep_oracle` citada no atalho "Abrir EP-crm (Oracle).command" do Mac **nunca existiu**; o atalho está sem uso.
- No Cloud Shell há scripts antigos de criação das máquinas (`criar_micro.sh`, `criar_vps.sh`, `passo2.sh`, `loop.log`). Nenhum está rodando.
- Atenção: a conta está no plano "Pay As You Go" (com cartão). Só usar formatos "Always Free" (E2.1.Micro e até 4 OCPU / 24 GB de A1.Flex no total).
- Alerta de gasto: orçamento `ep-limite-1-dolar` (1 unidade da moeda da conta por mês, criado pelo responsável em 2026-11-21). Regras de aviso por e-mail ao responsável: `gasto-qualquer` (real, 1% = qualquer centavo, criada 2026-12-03), `gasto-previsto` (previsão de passar de 100%, criada 2026-12-03) e a original (real, 100%).

## ep-micro (203.0.113.10)

- VM.Standard.E2.1.Micro, x86_64, 2 vCPU, **1 GB de RAM** (≈380 MB livres), disco 48 GB (11% usado), Ubuntu 24.04. Ligada desde 2026-11-22.
- Ferramentas: Python 3.12, pip, git. **Não tem** node, ffmpeg, rclone, Claude Code, Piper, sqlite3, docker.
- Serviço `ep-crm.service` ativo (porta 3100): ponte Sympla → SQLite (`~/ep/crm/dados/ep-crm.sqlite`, ~160 MB) → Supabase **ERP EP** (desde 2026-12-04). Código em `~/ep/crm/app/ponte` (igual ao do repositório, salvo comentários), `python3 -u servidor.py`, env `~/ep/crm/crm.env`. Ver o andamento: `sudo journalctl -u ep-crm -n 30 --no-pager -o cat`.
- Pastas: `~/ep/crm` (ponte), `~/ep/rotinas` (rodar.py e scripts), `~/ep/diario` (doc_camara.py, diario.py), `~/ep/boletins`, `~/ep/backups`, `~/ep/logs`. Segredos em `~/ep/.env` e `~/ep/crm/crm.env` (não lidos).
- Rotinas no cron (todas via `~/ep/rotinas/rodar.py`, com log em `~/ep/logs/`):

| Quando | Rotina | Estado em 2026-12-03 |
|---|---|---|
| todo dia 03:00 | `backup_crm.sh`: cópia do SQLite da ponte | ok (27 MB .gz por dia) |
| todo dia 03:30 | `backup_supabase.sh`: dump (pg_dump) do ERP EP desde 2026-12-04 (antes, `credenciamento-ep`) | conferido |
| domingo 04:00 | `backup_fora.sh`: cópia para fora da VM | roda; destino a conferir |
| seg a sex 10:15 | Diário Oficial (`diario.py desde`): grava o json e importa no Mutirão | ok (18 publicações em 03/12) |
| a cada 30 min | `calendario.py`: publica eventos | ok (20 eventos) |
| a cada 15 min | `~/ep/certificados/enviar.py` (direto no cron, log `~/ep/logs/certificados.log`): envia por e-mail os certificados da fila (Brevo, até 290 por 24 h). Chave `BREVO_API_KEY` e `CERT_REMETENTE` em `~/ep/.env` | ligado 2026-12-04, teste ok |
| seg a sex 18:40 | `boletim.py` | roda; último aviso "R6: 17 pessoas com o mesmo ponto" |

- Desde 2026-12-04 as rotinas usam o ERP EP: em `~/ep/.env`, `SUPABASE_DB_URL` (pooler de sessão, senha do banco gerada pelo responsável e colada no Cloud Shell) e `SUPABASE_SERVICE_KEY` (chave secreta, copiada da ep-servidor). Cópias do antes: `~/ep/.env.antigo-2026-12-04` e `rotinas/calendario.py.antigo-2026-12-04` (o endereço do projeto estava fixo no código; a chave nova vai só no cabeçalho `apikey`).
- O calendário ganhou link novo (`~/ep/calendario_url.txt`, assinado por 2 anos; o antigo ficou em `calendario_url.antigo-2026-12-04.txt`). Quem assinava o link antigo no Outlook precisa trocar.
- Nada de Chatwoot na máquina.
- Limite: 1 GB de RAM não comporta vídeo, Claude Code nem EP-animacao.

## ep-servidor (203.0.113.11)

- VM.Standard.A1.Flex, **ARM (aarch64), 4 OCPU, 24 GB de RAM**, disco 145 GB (3% usado), Ubuntu 24.04. Criada em 2026-11-30.
- Preparada em 2026-12-03 com `infra/ep-servidor/instalar.sh`: ffmpeg 6.1, Node 18, npm, sqlite3, rclone, venv `~/ep/venv` com Piper, Pillow, numpy e requests; voz `pt_BR-faber-medium` em `~/ep/voz/`.
- Repositório em `~/ep/portal-ep`, atualizado com `git pull` usando a chave de implantação **só leitura** `~/.ssh/github_ro` (cadastrada no GitHub como "ep-servidor (Oracle) leitura"; apagar lá para revogar).
- EP-animacao testado: a spec de exemplo gera feed e story (2 × 13 s) em 18 s. Campanhas em `~/ep/campanhas/<codigo>/`, saída em `saida/`. Comando: `~/ep/venv/bin/python ~/ep/portal-ep/design/ep-animacao/_motor/pipeline.py ~/ep/campanhas/<codigo>`.
- Claude Code 2.1 instalado em `~/.local/bin/claude` (2026-12-03), logado na assinatura do responsável.
- Chaves do banco ERP EP em `~/ep/erp-ep.env` (600; colado pelo responsável, nunca pelo chat).
- cron: `infra/ep-servidor/backup-erp.sh` às 03:30 UTC (00:30 em SP). Tabelas pela API, Storage e contas de login; 14 dias em `~/ep/backups/erp-ep/` e cópia em `backups/` no bucket ep-videos (vai para o Mac na cópia semanal). Sem pg_dump: falta a senha do banco.
- Operador de vídeos ligado (04/12) como serviço `ep-operador` (systemd, `infra/ep-servidor/ep-operador.service`, reinicia sozinho). Ferramentas por `infra/ep-servidor/instalar-videos.sh`: Node 22, ffmpeg 7 estático em `~/ep/bin`, biblioteca lemo-opuscar em `~/lemo-opuscar` (deps core, voice e music). Voz pela ElevenLabs, chave em `~/ep/operador.env` (600, colada pelo responsável). Claude Code logado na assinatura do responsável.
- Teste de ponta a ponta em 04/12 com `infra/ep-servidor/pedido-teste.py` (cria pedido autorizado; `--aprovar <id>` avança; `--apagar <id>` remove): roteiro, direção de voz, voz (14,6 s), imagem (8,5 min), prévia e final (5 min; 18 s, -14 LUFS, 10 MB) rodaram na máquina.
- Ver o andamento: `sudo journalctl -u ep-operador -n 20 --no-pager -o cat`.
- Edição de vídeo gravado (3.5, 04/12): os brutos chegam pela página de Vídeos, sem SharePoint. Serviço `ep-envios` (`infra/ep-servidor/ep-envios.service`, `servicos/videos/ferramentas/envios.py`): para cada arquivo pedido (banco 018) cria um link que só grava `bruto/<id>/<arquivo>` no ep-videos (6 h), confere o tamanho, baixa para `~/ep/videos-brutos/brutos/<pasta>/` e apaga do bucket. Recusa se o disco tiver menos de 30 GB livres; apaga pastas de brutos sem uso há 45 dias. Limites no banco (`video_config`: `envio_max_mb`, `envio_dia_gb`, `envio_dia_arquivos`). Ver: `sudo journalctl -u ep-envios -n 30 --no-pager -o cat`.
- Motor de edição em `~/ep/edicao` (`infra/ep-servidor/instalar-edicao.sh`: Whisper, OpenCV, Playwright; DeepFilterNet compilado com Rust, pois não há pacote ARM pronto). O original da versão final ganha link de 14 dias no bucket (`editados/`).

## Arquivos gerados (bucket ep-videos)

- Bucket `ep-videos` (privado) no Object Storage, região São Paulo. Regra `apaga-14-dias` apaga objetos com mais de 14 dias.
- A ep-servidor grava sem chave, pela própria identidade da máquina: grupo dinâmico `ep-servidor` + política `ep-videos` (só esse bucket; inclui a política do serviço de Object Storage para o ciclo de vida).
- `infra/ep-servidor/publicar.sh <arquivo> [nome]` envia e devolve um link de download válido por 14 dias. Testado com o vídeo de exemplo do EP-animacao.
- Cópia semanal para o Mac do responsável: `infra/mac/copiar-videos.sh` com o LaunchAgent `br.leg.ep.copia-videos` (roda ao ligar o Mac e a cada 6 h, copia de fato uma vez a cada 6 dias). Destino `~/EP-backup/videos/` (fora do Dropbox), log em `~/EP-backup/copia-videos.log`, aviso na tela quando copia ou falha.
- O Mac lê o bucket por um link só de leitura com listagem (pre-authenticated request `copia-mac`, AnyObjectRead + ListObjects), que **vence em 01/12/2027**. Para renovar: criar outro no Cloud Shell (`oci os preauth-request create --bucket-name ep-videos --name copia-mac --access-type AnyObjectRead --bucket-listing-action ListObjects --time-expires <data>`) e gravar a URL completa em `~/.ep/videos-par` no Mac. O link não fica no repositório.
- É a máquina certa para vídeos (3.4), edição (3.5), EP-animacao (3.6) e transcrição.
- Risco: a Oracle pode recolher máquinas gratuitas ociosas (CPU baixa por 7 dias). Colocar trabalho nela logo, ou uma rotina leve.
- ARM: conferir se Piper, ffmpeg e Claude Code têm versão aarch64 (ffmpeg e Node têm; Piper tem binário aarch64).

## Plano combinado com o responsável (2026-12-03)

- Operador de vídeos roda o tempo todo na ep-servidor. O Claude Code de lá é logado uma vez na assinatura do responsável (login dele, pode ser pelo celular). Cada pedido só roda depois que o responsável aprova a tarefa "Autorizar vídeo com IA" no Mutirão (migração 013). Nenhuma página nossa pede senha do Claude.
- Arquivos gerados: Object Storage da Oracle (20 GB gratuitos), link de download com prazo de 14 dias no pedido, regra que apaga o que tiver mais de 14 dias, e cópia semanal para o Mac do responsável.
