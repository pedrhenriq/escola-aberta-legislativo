# Maquete do Plenário (MIX 04) — regras do estilo

> O plenário vira uma maquete branca num pedestal, numa sala escura; um projetor pinta as 55 cadeiras com as tintas do dossiê, uma camada de dado por vez. No fim, a câmera desce da maquete para uma folha onde cada forma tem o tamanho do número.

## De onde vem
Mistura de estilos da biblioteca Lemo-Opuscar. Leia o STYLE.md de cada um em `estilo/lemo/<estilo>/STYLE.md`; o código de exemplo de cada um está em `estilo/lemo/<estilo>/exemplo/` (é referência de técnica; não copie a história nem os textos).

1. **Maquete branca com projeção** (`white-model`): base: maquete branca com dados projetados como luz. Maquete branca de um lugar real num pedestal, e um projetor pinta dados sobre ela como luz, uma camada por vez.
2. **Cena isométrica com pessoas** (`isometric-picture-book`): vista isométrica, calma, de um lugar real. Explicação calma de uma regra do cotidiano num lugar real em isométrico: pessoinhas sem rosto fazem as coisas em ordem e o texto pousa no chão.
3. **Formas Bauhaus** (`bauhaus-shapes`): a área é o número: formas proporcionais. Explicação só com círculos, quadrados, triângulos e linhas em cor opaca sobre papel fosco. Cada forma é uma quantidade em escala: a área é o valor.

## Para quê
Composição da Câmara, quociente eleitoral, perfil da legislatura, dados de participação. Ponte natural para os testes em Blender.

## O que mantém o DNA
A luz projetada usa só azul e amarelo do dossiê; cada dado leva “FONTE:” em Courier; a última folha volta ao papel creme e ao círculo de caneta.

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
- `quadro-0.jpg`: FL. 01 — a maquete limpa, o número grande
- `quadro-1.jpg`: FL. 02 — o projetor pinta as cadeiras
- `quadro-2.jpg`: FL. 03 — da maquete para a folha

## Regras comuns
- Formato 1080×1920, legenda da narração numa tira legível que nunca cobre a informação principal.
- Sem foto de pessoas, sem rosto de político, sem nome de pessoa real na voz.
- Texto de lei e número sempre com fonte (FACTS.md), trecho de lei até cerca de 14 palavras.
- Sons pelos eventos de `comum/SOM.md` (`folha`, `marca`, `caneta`, `carimbo`, `digitar`, `tique`, `fim`): escolha em cada cena o evento que mais se parece com o gesto da imagem.
- Assinatura final conforme `comum/MARCAS.md`, com as marcas oficiais no canvas `#ov`, sem efeito de impressão por cima.

## Estilo novo
Este estilo ainda não rendeu um vídeo. Comece pelos quadros de referência: reproduza a composição, a paleta e a tipografia deles antes de inventar cenas novas, e confira com `sh quadros.sh` cedo e com frequência.
