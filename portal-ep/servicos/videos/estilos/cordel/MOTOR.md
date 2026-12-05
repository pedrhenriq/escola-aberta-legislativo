# Motor do Cordel (o que só vale para este estilo)

- Arquivos do motor, copiados para a raiz do projeto: `index.html`, `engine/` (motor de xilogravura da biblioteca Lemo) e `fonts/`.
- Leia `engine/index.js` (API pública) e o exemplo `estilo/lemo/woodcut-demo-main.js` antes de escrever.
  - `makePrinter(1080, 1920)`: crie uma vez. `render(mascara, placaDeCor, {mode:'print', paper:'#E6DAC4', ink:'#1B1714', plate:'#C98A2E', seed})` devolve um canvas com a impressão.
  - Máscara: canvas 1080×1920 preenchido de preto (madeira); o que é branco é corte. Desenhe cortes com `shape`, `cutAlong`, `hatch`, `rays`, `flecks`, `drawStrokes(g, cortes, {t})` (o `t` controla o entalhe progressivo).
  - Placa de cor: canvas com alfa onde o ocre deve aparecer; só sobre áreas cortadas.
- O motor foi feito em 1920×1080: passe sempre `1080, 1920` em `makePrinter` e em `canvas(...)`.
- Dois canvases na página: `#c` recebe a impressão (`drawImage` do canvas devolvido por `render`); `#ov` recebe marcas oficiais e a tira de legenda, sem shader.
- Cartelas de intertítulo podem ser desenhadas direto no `#c` (fundo tinta, texto papel) ou passar pelo `render` como máscara, para ganhar a textura de impressão.
- Importar só de `./engine/index.js` e `/core/lib.js`.
- Fontes: `IM Fell English` (normal e itálico), `IM Fell English SC`, `Jost` (100–900). Carregue as fontes explicitamente antes de `window.READY = true` (`await Promise.all([document.fonts.load('700 44px Jost'), document.fonts.load('italic 72px "IM Fell English"'), document.fonts.load('64px "IM Fell English SC"')])`); só `document.fonts.ready` não basta, porque a fonte só é pedida quando é usada.
- 1080×1920, 24 fps; figuras em 12 fps via `FRAMEKEY`.
- Quadros de referência do estilo: `estilo/referencia/` (do painel de estilos; não copie o texto deles).
