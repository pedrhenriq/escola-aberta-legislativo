# O que saiu deste snapshot antes de ele ir para um repositório público

Fonte: `escoladoparlamentosp/portal-ep`, ramo `main`, commit `da523ca6778c54d42757c205ae9a8d5c958eb2ba`. Nenhum valor secreto e nenhum dado pessoal original estão escritos aqui. Só o tipo do dado e o arquivo.

Varredura com gitleaks 8.24 no snapshot, sem achar vazamento. Não havia `.env` com valor, chave privada, token de API real, dump de banco nem `node_modules` no git de origem.

## Arquivos que não entraram

| Caminho | Motivo |
|---|---|
| `servicos/videos/agentes/imagem/AGENTS.md.bak` | cópia de backup |
| `servicos/videos/ferramentas/rodar_agente.py.bak` | cópia de backup |
| `servicos/videos/ferramentas/voz.py.bak` | cópia de backup |
| `servicos/videos/ferramentas/montar_projeto.py.bak` | cópia de backup |
| `servicos/videos/ferramentas/operador.py.bak` | cópia de backup |
| `design/ep-animacao/_motor/teste-vozes/saida/log.txt` | log de uma execução local, com caminho de pasta pessoal |

Segredos que a documentação cita e que nunca estiveram no git (chave secreta do Supabase, senha do banco, Brevo, ElevenLabs, Sympla, token do Netlify, chave privada VAPID) continuam fora.

## Segredos que estavam no git e foram trocados por variável

Eram chaves **públicas** do ambiente real, não a chave secreta.

| Arquivo | Tipo | Nome no lugar |
|---|---|---|
| `portal/site/mutirao/config.js` | chave publishable do Supabase | `SUPABASE_ANON_KEY` |
| `portal/site/credenciamento/config.js` | a mesma chave | `SUPABASE_ANON_KEY` |
| `portal/netlify/edge-functions/guarda.ts` | a mesma chave e a URL do projeto | `Deno.env.get("SUPABASE_URL")` e `Deno.env.get("SUPABASE_ANON_KEY")` |
| `portal/site/mutirao/push-config.js` | chave pública VAPID | `VAPID_PUBLIC` |

`.env.example` na raiz só tem placeholders.

## Dados pessoais

Listas de equipe, e-mails pessoais, registros funcionais, contatos de emergência, aniversários, ramal e escalas foram trocados por dados fictícios (`Maria Exemplo`, `@example.com`, `Pessoa Exemplo`, telefones `(11) 90000-…`).

Numa segunda leitura, ainda havia nome e sobrenome em contatos do calendário de salas, o prenome de quem opera o sistema nos diários, um usuário de GitHub, um apelido numa ata de teste e o caminho de uma pasta no computador dessa pessoa. Foram trocados por `Pessoa Exemplo`, `responsável`, `conta-exemplo` e `~/escola-legado`. Os telefones do arquivo de exemplo da ponte Sympla, que pareciam números reais apesar do aviso de dados fictícios, viraram a série `90000`.

## Hosts internos

URL do projeto Supabase virou `https://project-ref.supabase.co`. IPs das VMs viraram `203.0.113.10` e `203.0.113.11`. SharePoint e a intranet da garagem viraram `internal.example.test`.

## O que ficou de propósito

E-mails de papel da instituição (`escoladoparlamento@`, `atendimento.ep@`, `certificadosep@`), o telefone de PABX das páginas públicas, o CNPJ da Câmara no texto legal do certificado, os nomes das salas do prédio e as marcas em `servicos/videos/marcas/`. São fatos públicos ou conteúdo da referência, não credencial. A confirmação de publicá-los é de quem mantém o projeto. E-mails de copyright de bibliotecas dentro do Designer também ficaram.
