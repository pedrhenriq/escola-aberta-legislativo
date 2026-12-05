# Motor do Zine do PJ (o que só vale para este estilo)

- Mesmo motor do Riso-Dossiê: `index.html`, `riso.js`, `draw.js`, `fonts/` na raiz do projeto. Leia `riso.js` e `draw.js` antes de escrever.
- Dois canvases: `#c` (a saída impressa) e `#ov` (sobreposição sem efeito de impressão). Logos e marcas oficiais vão no `#ov`, depois da impressão.
- Importar só de `./riso.js`, `./draw.js` e `/core/lib.js`.
- Cada canal RGB da chapa é uma tinta (R = azul, G = amarelo, B = coral; ver `ink()`). Retícula com os ajudantes de meio-tom de `draw.js`.
- Linhas de velocidade: desenhe como feixes de segmentos finos que convergem para um ponto, gerados com semente fixa (`mulberry` de `/core/lib.js`), para não "ferver" entre quadros.
- Fontes: `Bricolage` (200–800), `Jost` (100–900), `Courier Prime` (400, 700).
- 1080×1920, 24 fps; conteúdo parado em 12 fps via `FRAMEKEY`.
- Quadros de referência do estilo: `estilo/referencia/` (são do painel de estilos; não copie os textos).
