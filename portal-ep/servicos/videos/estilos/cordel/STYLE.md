# Cordel da Democracia (OUSADA 01) — regras do estilo

> Xilogravura de cordel: preto sobre papel pardo, uma cor só (ocre) para o que arde. A história avança em quadros entalhados e cartelas de intertítulo, como um folheto lido em voz alta.
> Mistura de dois estilos da biblioteca Lemo (leia os originais em `estilo/lemo/`): **Xilogravura** (base: a matriz de madeira que se entalha sozinha) e **Cinema mudo** (intertítulos como cartelas entre os quadros).

## Por que cabe na Escola
A xilogravura de cordel é patrimônio popular brasileiro, sem dono partidário. Preto e ocre não remetem a nenhuma sigla, e o texto de lei vem direto da fonte oficial.

## 1. Essência
- **Cada quadro é uma matriz entalhada**: tinta preta = madeira que ficou; papel = o que a faca tirou. A imagem aparece sendo entalhada, corte a corte (siga `estilo/lemo/woodcut-STYLE.md`, seções 1, 2 e 5).
- **O folheto**: os quadros ficam numa folha de papel pardo, com margem; a margem nunca se mexe. A capa do folheto tem o título entalhado num retângulo de papel sobre a madeira.
- **Cartelas de intertítulo** (cinema mudo): fundo tinta, moldura dupla fina em papel com quatro pontos ocre nos cantos, texto em IM Fell English itálico, um filete ocre com losango embaixo. Servem para a pergunta, a virada ou "SEGUNDA PARTE".
- **Uma cor só, ocre**, e só para o que importa: o sol nascendo, a faixa com o texto da lei, um selo. Nunca decoração.
- **Figuras**: silhuetas entalhadas, gente em fila de braços erguidos, hemiciclo de blocos brancos, raios de sol. Rosto sem traços. Sem foto, sem pessoa real, sem caricatura regional.
- **Texto de lei como faixa** ocre segurada pelas figuras ou estendida no quadro: até cerca de 14 palavras, grafia da fonte.

## 2. Roteiro e narração
- A narração soa como um cordel lido em voz alta: **de preferência em versos** (sextilhas: seis versos de sete sílabas, rima nos versos pares). Se o pedido não comporta verso, prosa curta e cadenciada.
- **A rima nunca muda um fato.** Se o fato não couber no verso, o verso fica sem rima. Nada de inventar para rimar.
- Datas, horários, locais e links entram em cartela de intertítulo, não em verso.
- A legenda mostra o verso inteiro como foi dito (uma linha por verso).

## 3. Cores
Tinta `#1B1714`, papel pardo `#E6DAC4`, ocre `#C98A2E`. Sem outras cores.

## 4. Tipografia e legendas
- Títulos entalhados: IM Fell English SC (ou letras desenhadas como cortes).
- Intertítulos: IM Fell English itálico, 64–80 px; rótulos pequenos em versalete espaçado.
- Legenda da narração: tira de tinta na margem inferior do folheto, Jost 700 40–44 px em papel. Nunca cobre a gravura.

## 5. Movimento
- Entalhe progressivo: cada corte com início e velocidade próprios (0,08–0,35 s); grosso primeiro, fino depois.
- Corte seco entre quadros = nova impressão: dois quadros de desalinhamento.
- Cartela de intertítulo entra por corte, fica pelo menos 2,5 s, com uma leve trepidação de projetor.
- Figuras "em dois" (12 fps); câmera, faíscas e lascas em 24 fps.

## 6. Som (eventos `window.EV`, ver `comum/SOM.md`)
- `caneta`: a faca entalhando (use durante o entalhe de cada quadro).
- `folha`: a folha do folheto virando ou a prensa trazendo o papel.
- `carimbo`: a impressão sendo puxada (o momento em que a imagem fica pronta) ou um selo.
- `tique`: lascas de madeira; cada item pequeno.
- `marca` não é usado neste estilo.
- `fim`: a assinatura. A trilha é viola dedilhada com triângulo (receita em `som.json`).

## 7. Assinatura
Última página de papel pardo claro, sem gravura por trás, com as marcas oficiais em versão `_cor` (`comum/MARCAS.md`). As marcas nunca são entalhadas nem impressas pelo shader: vão no `#ov`.
