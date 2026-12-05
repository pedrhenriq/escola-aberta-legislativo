# EP-crm — Chatwoot + histórico do Sympla

Primeira implantação (piloto, no seu Mac) de uma central de atendimento da Escola do Parlamento:

```
 E-mail ─┐                       ┌──────────────────────────────┐
 Instagram ─┼──►  CHATWOOT  ◄─────┤ Painel "Histórico na Escola" │  (aparece ao lado
 Facebook ─┘   (caixa única)      │  inscrições, presenças,      │   de cada conversa)
                    ▲             │  respostas do formulário     │
                    │ contatos +  └──────────────▲───────────────┘
                    │ atributos                  │
                 ┌──┴────────────────────────────┴──┐
                 │  PONTE (ponte/)  — base SQLite    │ ◄── API do Sympla (só leitura,
                 │  junta tudo por pessoa (e-mail)   │     a cada 60 min)
                 └───────────────────────────────────┘
```

- **Chatwoot** (código aberto) junta as mensagens de e-mail, Instagram e Facebook numa caixa só.
- **A ponte** lê o Sympla pela API (eventos, participantes, pedidos e check-ins), guarda tudo numa base local por pessoa e:
  - cria ou atualiza o contato no Chatwoot com 4 campos: *inscrições, presenças, última atividade, tipos de atividade*;
  - serve o **painel** que o Chatwoot mostra ao lado da conversa, com a linha do tempo completa da pessoa.
- **Associação demanda ↔ pessoa**: a ponte procura nesta ordem: (1) vínculo feito à mão, (2) e-mail do contato, (3) telefone (últimos 8 dígitos). Mensagens do Instagram/Facebook chegam sem e-mail; nesse caso o painel abre uma busca e a pessoa é **vinculada com um clique**. O vínculo fica guardado.

## 1. Pré-requisito: Docker
Instale o **Docker Desktop** (docker.com) ou o **OrbStack** (orbstack.dev, mais leve no Mac) e deixe-o aberto.

## 2. Subir tudo
No Terminal:
```bash
cd ~/escola-legado/EP-crm
./iniciar.sh
```
Na primeira vez ele cria o `.env` com senhas internas novas, baixa as imagens (alguns minutos) e prepara o banco.
Depois: **http://localhost:3000** → crie o usuário administrador da Escola.

> Tudo fica restrito a este computador (portas ligadas só a `127.0.0.1`). Os dados do banco ficam em volumes do Docker, **fora do Dropbox**. A pasta no Dropbox guarda só o código e o `.env`.

## 3. Ligar a ponte ao Chatwoot
1. No Chatwoot: clique no seu avatar → **Configurações do perfil** → copie o **Token de acesso**.
2. Abra o arquivo `.env` (no Finder, ⌘⇧. mostra arquivos ocultos) e cole em `CHATWOOT_API_TOKEN=`.
3. Confira `CHATWOOT_CONTA_ID` (o número que aparece na URL: `/app/accounts/1/...`).
4. Rode `./iniciar.sh` de novo.

A ponte começa com **dados fictícios de exemplo** (10 pessoas, 8 atividades) para você ver tudo funcionando.
Acompanhe em **http://localhost:3100/?chave=…** (o endereço completo aparece no fim do `./iniciar.sh`).

## 4. Pôr o painel dentro do Chatwoot
Chatwoot → **Configurações → Integrações → Dashboard Apps → Adicionar**
- Nome: `Histórico na Escola`
- URL: `http://painel.localhost:3100/painel?chave=…` (a mesma impressa pelo `./iniciar.sh`; o Chatwoot recusa "localhost" puro nesse campo)

Ao abrir uma conversa aparece a aba **Histórico na Escola**.

## 5. Ligar o Sympla de verdade
1. No Sympla, com a conta da Escola: **Minha conta → Integrações → Gerar token** (precisa ser administrador da conta).
2. No `.env`: cole o token em `SYMPLA_TOKEN=`, mude `SYMPLA_EXEMPLO=0` e ajuste `SYMPLA_DESDE=` (data inicial).
3. Para apagar os dados de exemplo antes da carga real:
   `docker compose stop ponte && docker volume rm ep-crm_ponte_dados && ./iniciar.sh`
   Os contatos fictícios criados no Chatwoot (e-mails `@exemplo.com`) podem ser apagados em Contatos.
4. A ponte sincroniza a cada `SYNC_INTERVALO_MIN` minutos; para forçar: `./iniciar.sh sincronizar`.

**Tipos de atividade** (Curso livre, Palestra, Parlamento Jovem…) saem do nome do evento, pelas regras de `config/tipos.json`. Edite as palavras-chave conforme a nomenclatura da Escola.

## 6. Canais
| Canal | Funciona neste piloto local? | O que precisa |
|---|---|---|
| **E-mail** | Sim, via IMAP/SMTP | Caixa de entrada → E-mail → usar IMAP da conta da Escola (usuário/senha ou senha de app, configurados por você no Chatwoot). Para *enviar* respostas, preencha os campos `SMTP_` no `.env`. |
| **Facebook / Instagram** | **Não**, só em servidor | A Meta exige um endereço público com HTTPS para entregar as mensagens (webhook) e um app Meta com as permissões de Messenger/Instagram. É o passo da implantação definitiva. |
| Chat no site, WhatsApp | Depois | O chat do site também pede servidor público; o WhatsApp oficial pede conta na API do WhatsApp Business. |

## 7. Para virar serviço da Escola (próximos passos)
- **Servidor da Câmara** (ou nuvem contratada) com domínio e HTTPS, por exemplo `atendimento.escoladoparlamento…`: o mesmo `docker-compose.yml` serve, mudando `FRONTEND_URL` e a URL do painel.
- **TI da CMSP**: hospedagem, cópia de segurança do Postgres e do volume `ponte_dados`, contas dos atendentes.
- **LGPD**: base legal (execução de políticas públicas / atendimento ao cidadão), aviso no formulário do Sympla de que os dados alimentam o atendimento da Escola, acesso só para a equipe, prazo de guarda. O painel exige a chave; a ponte não registra acessos com dados pessoais em log.
- **Meta**: app Meta da Escola ligado às páginas oficiais (Facebook/Instagram) para os canais sociais.

## Histórico de participantes (http://localhost:3100/?chave=…)
A página principal da ponte é o **histórico de cada participante**, independente do Chatwoot:
- **Participantes**: lista com busca (nome, e-mail ou qualquer resposta de inscrição), filtros por tipo, ano e nº de atividades.
- **Ficha**: trajetória completa (atividades, encontros, frequência, aptidão a certificado), dados declarados na última inscrição e notas da equipe.
- **Atividades**: cada evento do Sympla (ou atividade criada aqui) pode ter vários **encontros**; a presença é marcada por encontro (clique na célula ou cole uma lista de e-mails). O check-in do Sympla vale para o encontro da mesma data; registros feitos aqui prevalecem.
- Frequência mínima para certificado: 75% (mude com `FREQ_MINIMA=` no `.env`).

## Comandos úteis
```bash
./iniciar.sh                # sobe / atualiza
./iniciar.sh parar          # desliga (não apaga nada)
./iniciar.sh sincronizar    # puxa o Sympla agora
docker compose logs -f ponte   # ver a sincronização acontecendo
```

## Arquivos
- `docker-compose.yml`: Chatwoot (rails, sidekiq, postgres, redis) + ponte
- `.env.example`: modelo de configuração (o `.env` real, com tokens, nunca deve ser compartilhado)
- `ponte/sympla.py`: leitura da API do Sympla · `ponte/base.py`: base local · `ponte/chatwoot.py`: API do Chatwoot
- `ponte/sincronizar.py`: a sincronização · `ponte/servidor.py`: painel e API local · `ponte/web/`: páginas
- `ponte/dados_exemplo/`: dados fictícios · `config/tipos.json`: classificação das atividades

*Testado com dados de exemplo e um Chatwoot simulado: sincronização, criação de contatos sem duplicar, atributos, busca, vínculo manual, busca por telefone e painel. A primeira carga com o Sympla real e o Chatwoot real ainda precisa ser feita no seu Mac: os nomes de campos da API do Sympla foram tratados de forma tolerante, mas convém conferir o resultado da primeira sincronização.*
