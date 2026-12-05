# Contrato da página (vale para todo estilo; o que muda por estilo está em `estilo/MOTOR.md`)

- O `index.html` do estilo carrega o `film.js` como módulo ES. Importar só do que o `estilo/MOTOR.md` permite e de `/core/lib.js`. Sem rede, sem outras bibliotecas.
- `window.DUR` = duração em segundos (a do `cues.json` + a assinatura). `window.render = t => {...}` desenha o quadro do segundo t. `window.READY = true` depois de carregar fontes e imagens (`await document.fonts.load(...)`).
- `render(t)` é função pura de t: sem `Date`, sem `Math.random` (usar `mulberry` ou `hash` de `/core/lib.js` com semente fixa), sem estado guardado entre quadros. Os quadros são renderizados fora de ordem, por vários processos.
- `window.EV`: os momentos com som, só com os tipos de `SOM.md`.
- `window.FRAMEKEY = t => texto` (opcional): quadros com a mesma chave reaproveitam a imagem anterior (animar em 12 quadros por segundo nos trechos parados).
- Legendas: exatamente nos tempos e com o texto de `cues.json`.
- Assinatura final: `MARCAS.md`.
- Nada na tela fora do `FACTS.md`.
