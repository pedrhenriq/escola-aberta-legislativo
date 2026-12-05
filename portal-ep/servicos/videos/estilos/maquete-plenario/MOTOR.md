# Motor (canvas livre)

- Arquivos na raiz do projeto: `index.html` (dois canvases 1080×1920: `#c` para a imagem e `#ov` para marcas oficiais e legenda) e `fonts/`.
- Não há motor pronto para este estilo: desenhe com Canvas 2D (ou WebGL, se precisar) e use `/core/lib.js` para utilidades (easing, `mulberry` para aleatório com semente, etc.).
- A técnica de cada estilo de origem está em `estilo/lemo/<estilo>/STYLE.md` e no código de `estilo/lemo/<estilo>/exemplo/`. Quando o exemplo for em Python (alguns estilos da biblioteca renderizam assim), use-o só como referência de técnica e reescreva em JavaScript.
- Fontes disponíveis: `Bricolage` (200–800), `Jost` (100–900), `Courier Prime` (400, 700). Carregue com `document.fonts.load(...)` antes de `window.READY = true`.
- 1080×1920, 24 fps; conteúdo parado em 12 fps via `FRAMEKEY` quando fizer sentido.
- Estilos de origem copiados em `estilo/lemo/`: `white-model`, `isometric-picture-book`, `bauhaus-shapes`.
