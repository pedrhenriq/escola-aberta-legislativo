# Histórico de participantes na internet (Supabase + Netlify)

O Mac da Escola continua sendo o motor: sincroniza o Sympla, importa planilhas, limpa os dados e calcula os perfis. A cada 2 minutos ele publica no Supabase (projeto **credenciamento-ep**, o mesmo do Mutirão) o que o app online precisa e traz de volta as presenças marcadas no celular.

| Vai para a internet | Fica só no Mac |
| --- | --- |
| Atividades, encontros, frequência mínima | Respostas completas dos formulários |
| Pessoas com perfil já limpo (nome, e-mail, telefone, nascimento, instituição, categorias, contagens) | Endereço completo |
| Inscrições (tipo e número do ingresso, situação, check-in do Sympla) | Notas da equipe |
| Presenças por encontro e certificados | Limpeza, uniões e fila de duplicatas |

## Instalação (uma vez)

1. **Tabelas no Supabase.** Supabase → projeto credenciamento-ep → SQL Editor → New query → cole `participantes.sql` → Run. Pode rodar de novo sem perder dados.
2. **Chave no Mac.** Supabase → Project Settings → API Keys → copie a chave **secreta** (`sb_secret_…`). No arquivo `.env` do EP-crm, acrescente:
   ```
   SUPABASE_URL=https://legacy-project.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_...
   ```
   A chave secreta fica só no Mac. Nunca vai para o site nem para o `config.js`.
3. **Reiniciar o EP-crm:** `bash iniciar.sh`. Na tela Importar aparece "Publicação na internet · ligada". A primeira publicação leva alguns minutos (cerca de 40 mil pessoas e 70 mil inscrições, uns 55 MB no banco).
4. **Site.** Copie a pasta `participantes/` para dentro de `site-ep-netlify/` e substitua o `index.html` da raiz (ganhou o cartão "Participantes e check-in"). Suba no Netlify como de costume.

Endereço: `escoladoparlamentosp.netlify.app/participantes/`. O login é o do Mutirão; qualquer membro do Mutirão entra.

## Check-in pelo celular

- Abra a atividade em "Hoje", toque em **Ler QR code** e aponte para o ingresso. A câmera funciona porque o site é https.
- No iPhone, o navegador pede permissão da câmera na primeira vez. No Android, o Chrome lê o QR sem baixar nada.
- Vários celulares podem fazer check-in ao mesmo tempo; a lista se atualiza a cada 10 segundos.
- Encontros, frequência mínima e inclusão de participante continuam sendo feitos no Mac. Os certificados próprios da Escola são emitidos aqui no portal (veja abaixo). Chegam ao celular em até 2 minutos.

## Integração com o Mutirão

Os dados já estão no mesmo banco do Mutirão. A visão `part_resumo_evento` dá, para cada atividade do Sympla: nome, data, tipo, modalidade, temas, público, programa, imagem, nº de encontros, inscritos válidos, presentes (pessoas que vieram ao menos uma vez) e certificados.

No Mutirão (versão de 19/11/2026), cada iniciativa tem a linha **Sympla** no painel da tarefa:

1. **Vincular atividade do Sympla** abre uma busca por nome (já sugere palavras do nome da iniciativa). Uma iniciativa pode ter várias atividades vinculadas (por exemplo, as turmas de um curso).
2. Com o vínculo, os campos Inscritos e Participantes passam a vir do histórico, somando as atividades vinculadas, e se atualizam sozinhos (a cada 5 minutos ou ao reabrir). Isso vale para o aviso de comparecimento, os indicadores, a revisão e as telas de parceiros.
3. A linha mostra também encontros e certificados e tem o atalho para o check-in.
4. Sem vínculo, os números digitados à mão continuam valendo.

O vínculo fica guardado no campo `cf.sympla` da iniciativa; nenhuma tabela do Mutirão mudou.

## Certificados próprios da Escola (versão de 19/11/2026)

O certificado sai pelo portal de participantes, não pelo Sympla nem pelo Mutirão. Cada certificado tem número de emissão (EP-2026-000001), código de validação, assinaturas, verso com a programação e registro de cada abertura.

**Instalação (uma vez):** SQL Editor → cole `certificados.sql` → Run. Precisa do `participantes.sql` já rodado. Pode rodar de novo sem perder dados. Ele cria as tabelas `cert_*`, as funções de emitir, abrir e validar, e atualiza a visão `part_resumo_evento` para contar também os certificados emitidos aqui.

**No portal (`/participantes/`, aba Certificados):**

1. **Assinaturas e modelos.** Cadastre quem assina (nome, cargo e imagem da assinatura; o fundo branco da foto sai sozinho). A Diretora-Presidente já vem cadastrada, sem imagem. Os modelos de texto usam campos como {nome}, {curso}, {carga_horaria}, {periodo}, {frequencia}.
2. **Configurar a atividade.** Nome no certificado, tipo, carga horária, período (já sugerido pelos encontros), modalidade, programação para o verso (já vem com o programa e os encontros), frequência mínima, modelo e quem assina. "Ver prévia" mostra frente e verso com um participante real.
3. **Aprovação no Mutirão.** "Pedir aprovação" cria uma tarefa de aprovação dentro da iniciativa que tem a atividade vinculada no Sympla, para a pessoa escolhida da diretoria ou coordenação. Quando ela aprova no Mutirão, a emissão abre aqui. Se a configuração mudar depois do pedido, é preciso pedir de novo. O banco também confere: sem aprovação, não emite.
4. **Emitir.** A lista mostra presenças, frequência e quem está apto. Antes de emitir dá para corrigir a grafia dos nomes. Depois: abrir, copiar o link, revogar (com motivo) e baixar o CSV com nome, e-mail, número e link, para o envio por e-mail.
5. A emissão entra no histórico da iniciativa no Mutirão, e o número de certificados aparece na Memória.

**Página pública:** `/certificado/?c=CÓDIGO` abre o certificado para imprimir ou salvar em PDF. `/certificado/` valida pelo código. Essa página não pede login (a guarda do Netlify a libera).

## Mailing (versão de 20/11/2026)

O mailing sai pelo portal de participantes, com a base de pessoas daqui. Envio pelo Outlook, em lotes com cópia oculta (plano B enquanto o Mailchimp com a DCE não se resolve).

**Instalação (uma vez):** SQL Editor → cole `mailing.sql` → Run. Precisa do `participantes.sql`. Pode rodar de novo sem perder dados. Ele cria `mail_envios` (registro de cada envio: título, filtro, destinatários, lotes enviados), `mail_descadastros` e as funções `mail_descadastrar` (página pública) e `mail_opcoes` (valores dos filtros).

**Passo a passo:**

1. **Gerador de mailing** (`/mailing/`), aba “HTML de envio”: “Salvar na pasta da equipe” (SharePoint), “Enviar para aprovação no Mutirão” e, depois de aprovado, “Enviar pelo portal de participantes”. Para as imagens irem embutidas no e-mail, carregue todas no gerador; senão, elas precisam estar publicadas no endereço-base.
2. **Portal de participantes, aba Mailing:** a edição aparece com o status da aprovação. Sem aprovação no Mutirão, não prepara o envio (sem pedido ligado, é preciso confirmar que o texto foi aprovado).
3. **Público:** filtros por segmento, vínculo, região, zona, comportamento, estágio, faixa etária, atuação, cidade, data da última participação e inscritos ou presentes de uma atividade. Ficam fora sempre: quem recusou o mailing, quem pediu descadastro e e-mails inválidos.
4. **Envio:** o “Para” é o e-mail da Escola; os destinatários vão em cópia oculta, em lotes (300 por padrão). Cada lote vira um arquivo .eml com o HTML, as imagens e a versão em texto. No Outlook do Windows abre como rascunho pronto; no Mac, se abrir só para leitura, use “Copiar endereços” num e-mail novo. Depois de mandar cada lote, “Marcar como enviado”.
5. **Mutirão:** a preparação e a conclusão do envio entram no histórico da tarefa da peça e da iniciativa dela.

**Descadastro:** a página pública `/descadastro/` (sem login) grava o pedido. O aviso de rodapé do Gerador de mailing já aponta para ela. A equipe também pode incluir alguém na aba Mailing › Descadastros. Os pedidos ficam só no Supabase: o Mac ainda não os traz de volta para o EP-crm.

## Avaliação e avisos (versão de 20/11/2026)

**Instalação (uma vez):** SQL Editor → cole `avaliacao.sql` → Run. Precisa do `participantes.sql`. Pode rodar de novo sem perder dados. Ele cria `aval_formularios` (um por atividade), `aval_respostas` e as funções da página pública (`aval_formulario`, `aval_responder`).

**Avaliação** (portal de participantes › Avaliação e avisos › atividade):

1. “Criar o formulário”: usa as perguntas padronizadas da Escola (`/avaliacao/modelo.js`): nota geral, conteúdo, condução, organização, uso do que foi visto (de “Muito ruim” a “Muito bom”), recomendação de 0 a 10, como soube da atividade e três perguntas abertas. Dá para acrescentar até 3 perguntas próprias da atividade.
2. O link (`/avaliacao/?f=CÓDIGO`) abre sem login; as respostas são anônimas e o e-mail é opcional. Há QR code para projetar no fim do encontro. O formulário pode ter data para fechar, ou ser fechado e reaberto à mão.
3. Resultados: médias, distribuição, índice de recomendação, como souberam, comentários e CSV. “Levar para a Memória do Mutirão” grava o resumo na iniciativa ligada à atividade do Sympla (linha “Avaliação” no painel).
4. Para mudar as perguntas padronizadas, crie um modelo novo no `modelo.js` (por exemplo, `padrao-2027`), para os resultados antigos continuarem comparáveis.

**Avisos:** lembrete, link do encontro on-line, convite para a avaliação ou mensagem livre, para todos os inscritos, só os presentes ou só os ausentes. Mesmo leiaute para todos, com botão. Saem como e-mails para o Outlook (.eml), do e-mail da Escola, com os participantes em cópia oculta e em lotes (o “Para” e o tamanho do lote são os da aba Mailing). Aviso de atividade vai a todos os inscritos, mesmo a quem pediu para não receber a divulgação. O preparo do aviso entra no histórico da iniciativa no Mutirão.


## Desempenho (20/11/2026)

**Instalação (uma vez):** SQL Editor → cole `desempenho.sql` → Run. Pode rodar de novo. As regras de acesso passam a conferir "é da equipe?" uma vez por consulta, e não uma vez por linha; com 40 mil participantes isso evitava o erro "canceling statement due to statement timeout" (por exemplo, nas opções de filtro do Mailing). Ninguém ganha nem perde acesso. Rode de novo se, no futuro, algum SQL novo criar regras com `mutirao_is_member()`.

## Portal de participantes completo, etapa 1 (20/11/2026)

**Instalação (uma vez):** SQL Editor do credenciamento-ep → cole `portal-completo.sql` → Run. Pode rodar de novo. **Rode antes de reiniciar o EP-crm**: o Mac novo publica colunas e tabelas que só existem depois desse SQL.

O portal online ganha as telas do localhost:3100: Painel, Participantes (com filtros, listas salvas e CSV), Categorias, Atividades (com encontros, frequência, temas, certificados) e Sincronização.

- **Consultas** leem o que o Mac publica: colunas novas em `part_pessoas` e `part_eventos`, e o resumo do Painel em `part_painel` (sem e-mails).
- **Presença** marcada no portal vai direto para `part_presencas`, como no check-in.
- **As outras mudanças** (notas, encontros, frequência mínima, tipo, temas, público e programa, imagem, certificados registrados, nova atividade, incluir participante, sincronizar com o Sympla) entram na fila `part_edicoes`. O Mac confere a fila a cada 20 s, aplica com o mesmo código das telas locais (`ponte/acoes.py`), publica e marca como aplicada. Com o Mac desligado, a mudança espera na fila; a aba Sincronização mostra o que está pendente e os erros.
- **Proteção de dados:** sobem as notas da equipe. As respostas completas dos formulários e o endereço continuam só no Mac.
- **Etapa 2 (depois):** Limpeza dos dados e Importar. Por enquanto as abas do portal apontam para o localhost:3100.
