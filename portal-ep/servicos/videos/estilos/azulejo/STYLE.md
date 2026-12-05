# Azulejo Cívico (OUSADA 02) — regras do estilo

> Um painel de azulejos modernistas, daqueles de prédio público: módulos iguais de um quarto de círculo que giram na batida até formar a figura. Sem personagens, sem texto corrido; só ritmo, padrão e uma palavra.

## De onde vem
Mistura de estilos da biblioteca Lemo-Opuscar. Leia o STYLE.md de cada um em `estilo/lemo/<estilo>/STYLE.md`; o código de exemplo de cada um está em `estilo/lemo/<estilo>/exemplo/` (é referência de técnica; não copie a história nem os textos).

1. **Pictogramas em movimento** (`pictogram-motion`): base: um grid de módulos que deslizam e giram na batida. Filme na batida feito de três coisas: um grid de círculos e meios-discos que deslizam, pictogramas geométricos e tipografia.
2. **Formas Bauhaus** (`bauhaus-shapes`): formas simples em escala. Explicação só com círculos, quadrados, triângulos e linhas em cor opaca sobre papel fosco. Cada forma é uma quantidade em escala: a área é o valor.
3. **Cartaz em serigrafia** (`silkscreen-poster`): cor chapada, sem degradê. Tintas chapadas puxadas cor por cor: 4 a 6 cores, faixas em degrau no lugar de degradê, frestas brancas onde o registro escorrega.

## Para quê
Vinhetas, aberturas, identidade de série, telões de evento, fundo para letreiros.

## Por que cabe na Escola
O azulejo modular é a linguagem visual dos edifícios públicos brasileiros. A imagem diz por si: peças iguais, que só fazem sentido juntas.

## O que não muda nem nas ousadas
- Nenhuma cor, símbolo ou gesto associado a partido; nenhum rosto de político.
- Texto de lei e número sempre com fonte, conferidos antes de ir para a tela.
- O hemiciclo aparece ao menos uma vez.
- A mesma assinatura final: Escola e Câmara na mesma linha.

## Quadros de referência
Em `estilo/referencia/` estão os três quadros-chave da proposta (são desenhos do painel de estilos, não quadros de um vídeo pronto):
- `quadro-0.jpg`: Módulos soltos
- `quadro-1.jpg`: Os giros formam o padrão
- `quadro-2.jpg`: O painel vira plenário

## Regras comuns
- Formato 1080×1920, legenda da narração numa tira legível que nunca cobre a informação principal.
- Sem foto de pessoas, sem rosto de político, sem nome de pessoa real na voz.
- Texto de lei e número sempre com fonte (FACTS.md), trecho de lei até cerca de 14 palavras.
- Sons pelos eventos de `comum/SOM.md` (`folha`, `marca`, `caneta`, `carimbo`, `digitar`, `tique`, `fim`): escolha em cada cena o evento que mais se parece com o gesto da imagem.
- Assinatura final conforme `comum/MARCAS.md`, com as marcas oficiais no canvas `#ov`, sem efeito de impressão por cima.

## Estilo novo
Este estilo ainda não rendeu um vídeo. Comece pelos quadros de referência: reproduza a composição, a paleta e a tipografia deles antes de inventar cenas novas, e confira com `sh quadros.sh` cedo e com frequência.
