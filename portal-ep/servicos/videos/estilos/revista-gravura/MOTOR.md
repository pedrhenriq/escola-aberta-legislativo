# Motor (gravura)

- Arquivos na raiz do projeto: `index.html`, `engine/` (motor de gravura da biblioteca Lemo) e `fonts/`.
- Leia `engine/` e o exemplo em `estilo/lemo/engraving/exemplo/` antes de escrever. O motor foi feito em 1920×1080: use sempre 1080×1920.
- Dois canvases: `#c` e `#ov` (marcas oficiais e legenda sem efeito).
- Importar só de `./engine/…` e `/core/lib.js`.
- Fontes disponíveis: `Bricolage` (200–800), `Jost` (100–900), `Courier Prime` (400, 700). Carregue com `document.fonts.load(...)` antes de `window.READY = true`.
- 1080×1920, 24 fps; conteúdo parado em 12 fps via `FRAMEKEY` quando fizer sentido.
- Estilos de origem copiados em `estilo/lemo/`: `engraving`, `swiss-motion`, `silkscreen-poster`.
