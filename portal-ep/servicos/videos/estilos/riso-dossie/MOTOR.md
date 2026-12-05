# Motor do estilo Riso-Dossiê (o que só vale para este estilo)

- Arquivos do motor, copiados para a raiz do projeto: `index.html`, `riso.js`, `draw.js`, `fonts/`. Leia `riso.js` e `draw.js` antes de escrever.
- Dois canvases: `#c` (a saída impressa) e `#ov` (sobreposição sem efeito de impressão). Logos e qualquer marca oficial vão no `#ov`, depois da impressão.
- Importar só de `./riso.js`, `./draw.js` e `/core/lib.js`.
- Desenhar na chapa com os ajudantes de `draw.js`: cada canal RGB da chapa é uma tinta (R = azul, G = amarelo, B = coral; ver `ink()`). Depois, chamar uma vez por quadro a função de impressão que `makeRiso(out, W, H)` devolve.
- Fontes: `Bricolage` (200–800), `Jost` (100–900), `Courier Prime` (400, 700).
- Tamanho 1080×1920, 24 fps; conteúdo parado em 12 fps via `FRAMEKEY`, câmera em 24.
- Faixa da legenda: sobre a mesa, abaixo da folha; nenhuma folha cobre a legenda.
- Assinatura: sobre uma folha de papel (fundo claro), com as versões `_cor` das marcas.
- Exemplo completo de tratamento, fatos e quadros: `referencia/` (vídeo de 1936). Não copie a história, as folhas nem os tempos dele.
