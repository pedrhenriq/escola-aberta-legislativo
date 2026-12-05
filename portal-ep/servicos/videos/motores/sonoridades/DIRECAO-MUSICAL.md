# Direção musical dos vídeos da Escola (etapa com aprovação)

A música diz ao público **como olhar** para o tema antes de qualquer palavra. A abordagem da Escola não é de indignação nem de estranhamento da política. É de **abertura**: mostrar bastidores, gerar curiosidade, deixar transparente como as coisas funcionam e mostrar o valor da democracia. A trilha precisa soar assim.

## Onde a etapa entra
Roteiro aprovado → **direção musical (esta etapa)** → rascunho → ajustes → final.
O operador não escolhe a trilha sozinho: propõe, gera amostras e espera a aprovação.

## O que o operador entrega
1. `MUSICA.md` no projeto, com no máximo uma página:
   - **Leitura do texto**: do que o vídeo trata, qual é a intenção (explicar, convidar, prestar contas, celebrar), e o arco em três momentos (abertura, desenvolvimento, fecho), citando as cenas.
   - **Proposta**: uma sonoridade da paleta abaixo e os ajustes, se houver (andamento, colchão, percussão), com o que acontece nos momentos-chave (a virada, os carimbos, o fecho).
   - **Por que combina** com a abordagem (abertura, transparência, valor), em duas ou três frases.
   - **Alternativa**: uma segunda sonoridade e quando ela seria melhor.
2. Duas amostras de 25 s, com a voz do rascunho por cima: `python3 ep_video.py amostra <projeto> <proposta> <alternativa>`. Custo zero: tudo é sintetizado no computador.
3. A pergunta de aprovação: "Fica a proposta, a alternativa ou outro ajuste?"

Aprovada, a escolha vai para o `roteiro.json`:
```json
"musica": { "sonoridade": "caderno", "ajustes": { "bpm": 88 } }
```

## Paleta (`sonoridades/`)
| Sonoridade | Quando usar |
|---|---|
| `bastidores` | Mostrar como algo funciona por dentro; curiosidade. Padrão da série. |
| `caderno` | Explicações com contas e passos; espaço para o raciocínio. |
| `praca-aberta` | Participação, encontro, convite à comunidade. |
| `valor` | Fechos, balanços, lançamentos: o que a instituição entrega. |
| `investigacao` | Uso restrito: só quando o tema é apurar ou desvendar. |

## Regras de tom
- **Tons maiores** ou modais luminosos. Menor só com motivo escrito no `MUSICA.md`.
- **Pulso constante e acolhedor**. Nada de tremolo, nota grave sustentada de suspense, "stinger" no carimbo ou silêncio dramático antes de uma revelação.
- O **carimbo** é um dado que se afirma, não um veredito: a música segue por baixo (`silencio_no_carimbo: false`).
- O **fecho resolve**, no acorde inicial, e convida ao próximo passo.
- A **voz manda**: a música fica 12–13 dB abaixo dela e abaixa enquanto ela fala.
- **Sem letra, sem amostras de terceiros, sem IA paga**: tudo vem do `trilha.py`.

## Ajustes possíveis numa receita
`bpm`, `acordes` (baixo + quatro notas MIDI por acorde), `instrumento` (`marimba`, `viola`), `pad` (0–0,4: colchão sustentado), `percussao` (`shaker`, `triangulo`, `nenhuma`), `padrao` (arpejo; `null` = pausa), `compassos_por_acorde`, `baixo_tempos`, `silencio_no_carimbo`, `musica_sob_a_voz`, `musica_db_abaixo_da_voz`, `efeitos` (ganho de cada efeito).
