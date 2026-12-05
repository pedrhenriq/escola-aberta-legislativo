# Migrações do banco único

Situação em 2026-12-04: 001–013 e 090 rodadas no ERP EP; o 000 entrou depois, aplicado lá com `utilitarios/reaplicar-permissoes-api.sql` (permissões conferidas iguais às do teste). Para testar o modelo novo do Supabase, tire as linhas `alter default privileges` de `teste/supabase-simulado.sql`.

Situação em 2026-11-30: **001 a 012 e 090 escritas e testadas** num Postgres com simulação do Supabase (`teste/`). Rodam do zero, rodam duas vezes seguidas sem erro, e o teste de fumaça confirma que só a equipe lê os dados. Nenhuma foi rodada no Supabase ainda.

## Princípios

1. **Nomes mantidos** (`mutirao_*`, `part_*`, `cert_*`, `mail_*`, `aval_*`, `designer_*`, `video_*`): o site não precisa ser reescrito.
2. **"É da equipe?"** tem um nome único para o que vier: `ep_e_equipe()` / `ep_e_admin()` (001). `mutirao_is_member()` continua, como apelido histórico.
3. **Um arquivo numerado por módulo**, reexecutável, rodado em ordem. Os `v2…v7` dos vídeos e as correções acumuladas já estão juntos no arquivo do módulo. Cada arquivo diz de quais SQL antigos veio (`legado/`).
4. **Login único para tudo** (vídeos entraram em 013, 30/11/2026).
5. Scripts de manutenção (criar usuários, trocar senha) ficam em `utilitarios/`, fora da sequência.

## Sequência

| Nº | Arquivo | Conteúdo | Situação |
|---|---|---|---|
| 000 | `000_permissoes_api.sql` | devolve o acesso da API às tabelas novas (Supabase de 2026 não dá mais por padrão). Rodar antes de tudo | pronta, testada 04/12 |
| 001 | `001_nucleo_equipe.sql` | membros, perfis, documentos do Mutirão, `ep_e_equipe()` | pronta |
| 002 | `002_mutirao_seguranca.sql` | lixeira 90 dias, versões, autoria, regras por tipo | pronta |
| 003 | `003_mutirao_push.sql` | alertas no celular (usa `pg_net`) | pronta |
| 004 | `004_arquivos_equipe.sql` | espaços de arquivo: logos de parceiros, prévias de artes | pronta |
| 005 | `005_participantes.sql` | participantes, inscrições, presenças, fila de edições, importações | pronta |
| 006 | `006_certificados.sql` | certificados, fundos, validação pública | pronta |
| 007 | `007_mailing.sql` | envios e descadastro | pronta |
| 008 | `008_avaliacao.sql` | formulário público de avaliação | pronta |
| 009 | `009_integracao.sql` | assinaturas ligadas à equipe, arquivo do Designer, perfis de mailing | pronta |
| 010 | `010_credenciamento.sql` | editais, candidaturas, CAC | pronta |
| 011 | `011_videos.sql` | serviço de vídeos (versão com código de acesso; 013 troca pelo login) | pronta |
| 012 | `012_mutirao_ia.sql` | registro do assistente de IA (opcional) | pronta |
| 013 | `013_videos_login_e_autorizacao.sql` | vídeos pelo login único; pedido com IA espera a autorização do responsável no Mutirão antes de o operador pegar | pronta e testada (`teste/fumaca-videos.sql`); site e operador já ajustados |
| 014 | `014_rh_permissoes.sql` | escala, férias e trocas protegidas no banco | a escrever (tarefa 2.3) |
| 015 | `015_videos_motor.sql` | modo enxuto dos vídeos: estilo com motor entra no fluxo `motor` (roteiro → previa/rascunho → voz → final) | pronta e testada localmente 04/12 |
| 016 | `016_cert_programa.sql` | programa completo no verso do certificado: docentes (cadastro único), disciplinas por módulo, campos extras do conselho, certificado de módulo parcial | pronta e testada (`teste/fumaca-cert-programa.sql`); rodada no ERP EP em 04/12 |
| 017 | `017_cert_envio.sql` | envio dos certificados por e-mail: fila `cert_envios` alimentada ao emitir, lote com limite de 24 h para a ep-micro (Brevo gratuito) | pronta e testada localmente 04/12 (`teste/fumaca-cert-envio.sql`); **falta rodar no ERP EP** |
| 018 | `018_videos_envio_bruto.sql` | envio dos vídeos brutos pela página de Vídeos: `video_envios` com limites (3 GB por arquivo, 20 GB por dia na equipe, 30 arquivos por pessoa por dia, em `video_config`) | pronta e testada (`teste/fumaca-videos-envio.sql`); rodada no ERP EP em 04/12 |
| 090 | `090_desempenho.sql` | regras calculadas uma vez por consulta | pronta. **Sempre por último**, e de novo depois de qualquer migração que crie regras |

## Antes de rodar no Supabase

- Em 001, o administrador inicial é `admin.exemplo@example.com`. Trocar se for outro.
- 016 troca a função `cert_emitir` (ganha módulo e período). Se o 006 for reexecutado, rode o 016 de novo.
- Em 011, `TROQUE-ESTE-CODIGO` é apagado pela 013. Sempre rode 013 depois de 011 (se 011 for reexecutada, rode 013 de novo).
- 013: o autorizador é o e-mail em `video_config` (chave `autorizador`), hoje admin.exemplo@example.com. Ele precisa ter entrado no portal ao menos uma vez antes do primeiro pedido.
- Teste: `sh banco/teste/rodar.sh banco/0*.sql banco/teste/fumaca.sql banco/teste/fumaca-videos.sql`.
- No Supabase: Database › Extensions, ligar `pg_net` (alertas) antes da 003.

## Como testar aqui

```
sh banco/teste/rodar.sh banco/0*.sql banco/teste/fumaca.sql
```
Precisa de um Postgres 16 local. `teste/supabase-simulado.sql` imita o mínimo do Supabase (auth, storage, papéis, `pg_net`).
