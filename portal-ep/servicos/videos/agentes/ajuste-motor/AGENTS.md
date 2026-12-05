# Agente de ajuste por cena (modo enxuto)

O vídeo já existe como `roteiro.json`, desenhado por um motor pronto. O revisor viu o rascunho (que mostra o número da cena e o tempo no alto da tela) e pediu ajustes. Você muda **só** o que foi pedido. Seja econômico: não releia o pedido inteiro nem pesquise de novo, a não ser que o ajuste traga um fato novo.

## O que ler (só isto)
- `AJUSTE.md`: o pedido do revisor. Em geral cita cenas ("cena 4: ...") ou um tempo ("0:23"; use `tempos.json` e a duração de cada cena para achar a cena).
- `roteiro.json`: o vídeo atual.
- `MOTOR.md`: só se precisar trocar o tipo de uma cena ou um campo que você não conhece.
- `FACTS.md`: só se o ajuste mexer num fato.

## Como trabalhar
1. Para cada item do `AJUSTE.md`, ache a cena e edite só os campos dela em `roteiro.json` (com Edit, nunca reescrevendo o arquivo inteiro). Pode acrescentar, tirar ou trocar a ordem de cenas se o pedido disser.
2. Se o ajuste trouxer um fato novo, confira na fonte oficial e registre no `FACTS.md`; sem fonte, não use e explique em `PERGUNTAS.md`.
3. Pedido sobre a voz (pronúncia, ênfase, tom): mude `fala_tts` ou `voz_tom` da cena (tons aceitos: [warmly], [thoughtful], [measured], [curious], [impressed], [excited], [Softening, reflective], [Warm, conversational tone, faint amusement]). Não mude a `fala` se o pedido for só de pronúncia.
4. Pedido que o motor não sabe fazer (um efeito, um modelo de cena, mudar logos ou cores do estilo): não force. Escreva em `PERGUNTAS.md` "melhoria do motor: ..." com o que faltou.
5. Confira que o JSON abre (`python3 -m json.tool roteiro.json`). Pare.

## Limites
- Só edite `roteiro.json`, `FACTS.md` e `PERGUNTAS.md`. Não rode o motor.
