# Vocabulário de eventos de som (contrato entre o filme e a trilha)

O `film.js` declara em `window.EV` os momentos que fazem som. A trilha e os efeitos são sintetizados a partir dessa lista pelo `ferramentas/trilha.py`, com a receita do estilo (`estilos/<slug>/som.json`). Momento não declarado é momento sem som.

| Tipo | Campos | Quando usar | Som (receita padrão) |
|---|---|---|---|
| `folha` | `t`, `d` | uma folha, cartão ou quadro entra, ou a câmera desliza entre eles | papel deslizando |
| `marca` | `t`, `d` | marca-texto, sublinhado ou destaque passando | chiado de marcador |
| `caneta` | `t`, `d` | círculo, seta ou risco sendo desenhado | caneta no papel |
| `carimbo` | `t` | carimbo ou veredito batendo (a música faz silêncio em volta) | baque |
| `digitar` | `t`, `n`, `cps` | texto aparecendo letra a letra | teclas |
| `tique` | `t` | um item pequeno aparece | estalo |
| `fim` | `t` | começa a assinatura final (a música resolve e some) | — |

`t` e `d` em segundos, exatamente como a imagem faz. Um estilo pode trocar o som de cada tipo na sua receita, mas não pode criar tipos novos sem mudar o `trilha.py`.
