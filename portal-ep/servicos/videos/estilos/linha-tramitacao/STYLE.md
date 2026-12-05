# Linha de Tramitação (MIX 02) — regras do estilo

> O projeto de lei viaja por uma linha de metrô impressa numa folha do dossiê: comissões são estações, as duas votações em plenário são uma baldeação, o veto é um ramal tracejado em coral que volta para a Câmara. O carimbo decide o fim da linha.

## De onde vem
Mistura de estilos da biblioteca Lemo-Opuscar. Leia o STYLE.md de cada um em `estilo/lemo/<estilo>/STYLE.md`; o código de exemplo de cada um está em `estilo/lemo/<estilo>/exemplo/` (é referência de técnica; não copie a história nem os textos).

1. **Mapa de metrô** (`transit-map`): base: o caminho do projeto como linha de metrô. Esquema de metrô impresso numa folha: linhas em oito direções, estações brancas, conexões em cápsula, desenhado por pontas de caneta luminosas.
2. **Riso-Dossiê** (`riso-dossie`): folha, tintas e carimbo do Riso-Dossiê.
3. **Manual de instruções** (`instruction-manual`): etapas numeradas e sinais de passo. O filme é um manual de montagem impresso: linha preta em isométrico, pessoas sem rosto em proporção real, números de passo e sinais do manual.

## Para quê
“Como nasce uma lei”, tramitação de um projeto real, visitas monitoradas, Parlamento Jovem.

## O que mantém o DNA
Mesma folha numerada sobre a mesa azul, Courier nos nomes das estações, amarelo só no que importa, coral para a mão que comenta.

## DNA da Escola (vale para toda a família)
Paleta: azul `#2E4884` (domina), amarelo `#F7BE28` (marca o que importa), coral `#EE6052` (a mão que comenta), papel `#F6F0E4`. Nunca cores de partido.

- **Paleta de três tintas + papel**: Azul institucional #2E4884 domina; amarelo #F7BE28 marca o que importa; coral #EE6052 é a mão que comenta. Papel creme #F6F0E4. Nunca cores de partido.
- **Folha numerada**: Cabeçalho datilografado com o nome do caso e “FL. 0X” no canto. Cada ideia é uma folha, mesmo quando o estilo é outro.
- **O marca-texto**: O gesto que se repete em todos: a regra, o conceito ou o dado central ganha uma faixa amarela antes de ser lido.
- **Carimbo e caneta**: Veredito em carimbo (SANCIONADA, NÃO, PJ 2027) e círculos de caneta coral. Nunca cobrem nomes.
- **Hemiciclo**: O pequeno plenário em blocos aparece como ícone, cenário ou assinatura de página.
- **Fonte visível**: Todo número ou trecho de lei leva “FONTE:” em Courier e entra no FACTS.md antes de ir para a tela.
- **Tipografia**: Bricolage Grotesque 800 para a palavra grande; Courier Prime para registros; Jost 600 para legendas em tira de papel.
- **Som e voz**: Voz Mariana; som seco de papel, marca-texto e carimbo; trilha esparsa (marimba, baixo abafado).
- **Assinatura**: Fecho em azul chapado: parceiros em cima, Escola e Câmara na mesma linha, como no manual da marca.

## Quadros de referência
Em `estilo/referencia/` estão os três quadros-chave da proposta (são desenhos do painel de estilos, não quadros de um vídeo pronto):
- `quadro-0.jpg`: FL. 01 — título e a linha inteira em miniatura
- `quadro-1.jpg`: FL. 02 — o mapa, com a CCJ circulada
- `quadro-2.jpg`: FL. 03 — sanção ou veto, com o ramal de volta

## Regras comuns
- Formato 1080×1920, legenda da narração numa tira legível que nunca cobre a informação principal.
- Sem foto de pessoas, sem rosto de político, sem nome de pessoa real na voz.
- Texto de lei e número sempre com fonte (FACTS.md), trecho de lei até cerca de 14 palavras.
- Sons pelos eventos de `comum/SOM.md` (`folha`, `marca`, `caneta`, `carimbo`, `digitar`, `tique`, `fim`): escolha em cada cena o evento que mais se parece com o gesto da imagem.
- Assinatura final conforme `comum/MARCAS.md`, com as marcas oficiais no canvas `#ov`, sem efeito de impressão por cima.

## Estilo novo
Este estilo ainda não rendeu um vídeo. Comece pelos quadros de referência: reproduza a composição, a paleta e a tipografia deles antes de inventar cenas novas, e confira com `sh quadros.sh` cedo e com frequência.
