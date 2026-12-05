# Motor (risografia)

- Arquivos na raiz do projeto: `index.html`, `riso.js`, `draw.js`, `fonts/`. Leia `riso.js` e `draw.js` antes de escrever.
- Dois canvases: `#c` (saída impressa) e `#ov` (sem efeito; marcas oficiais e legenda podem ir aqui).
- Cada canal RGB da chapa é uma tinta. Padrão: R = azul, G = amarelo, B = coral. Para outras tintas, passe `inks` à função de impressão de `makeRiso` (veja `riso.js`, linha `o.inks`), em RGB 0–255.
- Importar só de `./riso.js`, `./draw.js` e `/core/lib.js`.
- Fontes disponíveis: `Bricolage` (200–800), `Jost` (100–900), `Courier Prime` (400, 700). Carregue com `document.fonts.load(...)` antes de `window.READY = true`.
- 1080×1920, 24 fps; conteúdo parado em 12 fps via `FRAMEKEY` quando fizer sentido.
- Estilos de origem copiados em `estilo/lemo/`: `dataviz`, `data-physical`, `halftone-dossier`.
