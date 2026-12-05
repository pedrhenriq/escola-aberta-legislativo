# Assistente de IA do Mutirão

O botão **Pedir à IA** aparece no canto de todas as telas. A pessoa escreve o que quer ("adia o seminário para 3/12 e cria uma subtarefa para eu avisar os palestrantes"), pode colar uma ata ou um e-mail, e o Mutirão monta o pedido já com a lista do que existe hoje. A resposta da IA cai sempre na tela **Conferir atualizações**: nada é gravado sem confirmação.

A administração escolhe o modo em **Atualizações por IA › Configuração do assistente** (ou no menu do espaço de trabalho › *Assistente de IA*):

| Modo | Como funciona | Custo |
|---|---|---|
| Claude de cada pessoa (padrão) | "Copiar pedido" → colar numa conversa do Claude → colar a resposta de volta | conta de cada pessoa |
| IA dentro do Mutirão | "Enviar à IA" → a resposta volta sozinha | conta única da Escola, cobrada como API |
| As duas opções | a pessoa escolhe em cada pedido | — |
| Desligado | o botão some; o caminho com arquivos continua | — |

## Modo 1 — Claude de cada pessoa

Já funciona, sem instalar nada. Opcional: cada pessoa instala a skill (`mutirao-ep.zip`, também em "baixar a skill" no assistente) no próprio Claude, na área de Skills das configurações (enviar o arquivo .zip). Com a skill instalada, marque "Já instalei a skill" e o pedido copiado fica mais curto.

## Modo 2 — IA dentro do Mutirão (sessão conjunta)

**Atenção sobre a assinatura:** a assinatura do Claude (Pro, Max, Team) serve para o chat e não inclui a API. O modo 2 usa a API, cobrada à parte no Console da Claude (platform.claude.com), com créditos pré-pagos. Os planos Max, Ultra e Team trazem créditos mensais de API, que podem ser ligados a uma organização do Console. Uma conta do Console com uma chave atende a equipe toda.

Passos:

1. **Console da Claude** (conta da Escola): Settings › Billing › Buy credits (ou ligar os créditos mensais do plano). Depois, API keys › Create key, com o nome "mutirao". Copie a chave e não cole em chat nem na página.
2. **Supabase › credenciamento-ep › SQL Editor:** rodar `ia-tabela.sql`.
3. **Supabase › Edge Functions › Deploy a new function › Via editor:** nome **mutirao-ia** (exatamente assim), colar o conteúdo de `mutirao-ia/index.ts`, Deploy. Deixe ligada a opção de exigir JWT ("Verify JWT").
4. **Supabase › Edge Functions › Secrets:** criar `ANTHROPIC_API_KEY` com a chave do passo 1. Opcional: `IA_MODELO` para trocar o modelo (o padrão é `claude-sonnet-5-5`).
5. No Mutirão, como administrador: Atualizações por IA › Configuração do assistente › "IA dentro do Mutirão" ou "As duas opções". Ajuste o limite por pessoa (padrão: 30 pedidos a cada 24 horas).
6. Teste: Pedir à IA › "o que vence esta semana para mim?" → deve responder em texto. Depois, um pedido de mudança → deve abrir a tela de conferência.

Proteções: a função só atende quem está logado e liberado em `mutirao_members`; recusa se o modo estiver desligado; respeita o limite diário; registra cada pedido (pessoa, tokens) em `mutirao_ia_log`, que só a função lê. O uso do mês aparece para a administração no botão "Ver o uso deste mês". O valor em reais está no Console, em Billing. Se o Console permitir, defina também um teto de gasto mensal.

Para desligar de vez: apagar o segredo `ANTHROPIC_API_KEY` ou voltar o modo para "Claude de cada pessoa".
