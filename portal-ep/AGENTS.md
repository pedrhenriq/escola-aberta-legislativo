# Portal EP: leia isto primeiro

Instruções para qualquer IA ou pessoa que vá trabalhar neste projeto (Claude em qualquer conta, outras IAs, colegas).
Este arquivo é a porta de entrada. Tudo o que importa está nesta pasta; não dependa de conversas anteriores.

## O que é o projeto

Solução integrada de serviços internos da Escola do Parlamento (Câmara Municipal de São Paulo):
um portal único (Mutirão, participantes, certificados, mailing, Designer, credenciamento, vídeos),
um banco único (Supabase) e uma máquina de serviços (VM da Oracle). Responsável: responsável.

## Ordem de leitura (5 minutos)

1. `ESTADO.md`: em que pé estamos agora e qual é o próximo passo.
2. `TAREFAS.md`: o que falta, quem está fazendo o quê.
3. `ARQUITETURA.md`: como as peças se ligam (atual e alvo).
4. `DECISOES.md`: o que já foi decidido e não deve ser rediscutido sem motivo novo.
5. `DIARIO.md`: só se precisar entender o histórico recente.

## Regras de trabalho

- **Antes de começar uma tarefa**, marque-a em `TAREFAS.md` como `em andamento` com o seu nome (ex.: `Claude conta B`). Se já estiver com outra pessoa ou IA, escolha outra.
- **Ao terminar uma sessão**, atualize: `ESTADO.md` (o que mudou e o próximo passo), `TAREFAS.md` (status), uma entrada nova no topo de `DIARIO.md` e, se houve decisão do responsável, `DECISOES.md`.
- **Decisões são do responsável.** Uma IA propõe; só registra em `DECISOES.md` o que o responsável aprovou, com data.
- **Nunca** grave senhas, tokens ou chaves secretas nestes arquivos nem no repositório. Diga apenas onde ficam (ex.: "no `.env` da VM").
- Escreva em português, frases curtas, datas no formato AAAA-MM-DD.
- As pastas antigas em `escola-legado` são **só leitura** até a etapa de arquivamento: não apague, não mova, não edite.
- Fora do escopo: Diário Explicado, Chatwoot (descartado).

## Onde as coisas estão

| O quê | Onde |
|---|---|
| Esta documentação e todo o código | raiz do repositório privado github.com/escoladoparlamentosp/portal-ep (fonte de verdade). `portal-ep-docs/` nos arquivos do projeto no Claude é só um espelho |
| Código antigo (referência) | `~/escola-legado` no Mac do responsável |
| Mapa detalhado dos sistemas antigos | doc "Mapa dos sistemas da Escola do Parlamento" (claude.ai/artifact/C7wyePdkQRWkfCYKe9Ko5x) |
