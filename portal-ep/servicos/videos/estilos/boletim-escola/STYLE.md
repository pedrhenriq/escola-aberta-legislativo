# Boletim da Escola (MIX 09) — regras do estilo

> O telejornal mensal da Escola: uma vinheta em que o hemiciclo vira o selo do canal, a escalada das notícias do mês em grid suíço e uma tarja que identifica quem fala. Tudo em azul, papel e amarelo.

## De onde vem
Mistura de estilos da biblioteca Lemo-Opuscar. Leia o STYLE.md de cada um em `estilo/lemo/<estilo>/STYLE.md`; o código de exemplo de cada um está em `estilo/lemo/<estilo>/exemplo/` (é referência de técnica; não copie a história nem os textos).

1. **Reportagem de telejornal** (`news-package`): base: vinheta, escalada e tarja de telejornal. Matéria de telejornal feita em código: vinheta que vira selo do canal, escalada das notícias do dia, tarja inferior fixa.
2. **Motion gráfico suíço** (`swiss-motion`): grid rigoroso e uma cor de sinal. Estilo tipográfico internacional em movimento: grid modular, uma fonte, uma cor de sinal e movimento preciso como uma prensa.
3. **Legendas de notícia** (`caption-news`): palavra-chave em bloco amarelo, legível sem som. Notícia de rede social que se entende sem som: imagem real ao fundo, legendas enormes batidas em blocos, uma palavra-chave em fundo amarelo, cortes secos.

## Para quê
Agenda do mês, balanço de eventos, chamadas de cursos, recortes para Stories. É o formato mais fácil de repetir toda semana.

## O que mantém o DNA
O selo do canal é o hemiciclo; a tarja usa o amarelo do marca-texto; as pessoas aparecem como silhueta, como nas fichas do dossiê.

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
- `quadro-0.jpg`: FL. 01 — a vinheta
- `quadro-1.jpg`: FL. 02 — a escalada do mês
- `quadro-2.jpg`: FL. 03 — a tarja de quem fala

## Regras comuns
- Formato 1080×1920, legenda da narração numa tira legível que nunca cobre a informação principal.
- Sem foto de pessoas, sem rosto de político, sem nome de pessoa real na voz.
- Texto de lei e número sempre com fonte (FACTS.md), trecho de lei até cerca de 14 palavras.
- Sons pelos eventos de `comum/SOM.md` (`folha`, `marca`, `caneta`, `carimbo`, `digitar`, `tique`, `fim`): escolha em cada cena o evento que mais se parece com o gesto da imagem.
- Assinatura final conforme `comum/MARCAS.md`, com as marcas oficiais no canvas `#ov`, sem efeito de impressão por cima.

## Estilo novo
Este estilo ainda não rendeu um vídeo. Comece pelos quadros de referência: reproduza a composição, a paleta e a tipografia deles antes de inventar cenas novas, e confira com `sh quadros.sh` cedo e com frequência.
