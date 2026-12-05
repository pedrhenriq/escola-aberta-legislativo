# Missão: Cidadania (OUSADA 04) — regras do estilo

> Um RPG em pixel em que a missão é levar uma ideia da rua até virar lei. Cada etapa da tramitação é uma fase; o menu oferece PROPOR, DEBATER, VOTAR; a barra de progresso é a maioria no plenário.

## De onde vem
Mistura de estilos da biblioteca Lemo-Opuscar. Leia o STYLE.md de cada um em `estilo/lemo/<estilo>/STYLE.md`; o código de exemplo de cada um está em `estilo/lemo/<estilo>/exemplo/` (é referência de técnica; não copie a história nem os textos).

1. **RPG em pixel 16-bit** (`pixel-rpg`): base: RPG de console dos anos 90, com caixas de texto e menus. Parece, soa e se comporta como um RPG de console dos anos 90: 320×180 pixels, caixas de texto, menus, save, música chip.
2. **Frenesi de microgames** (`microgame`): desafios de poucos segundos. Filme de jogo de festa: um comando, poucos segundos, uma ação; cada microgame num estilo diferente, cada vez mais rápido.
3. **Programa de ritmo** (`game-show`): acertos cravados na batida. Show de jogo rítmico em vetor: mascotes de contorno grosso, listras e explosões coloridas, tudo cravado na batida, chamada e resposta.

## Para quê
Parlamento Jovem, ensino médio, redes. Pode render uma série de fases curtas.

## Por que cabe na Escola
O jogo ensina regra de verdade (28 de 55 é a maioria absoluta) e põe o estudante como protagonista. Não há vilão nem adversário: o desafio é o processo.

## O que não muda nem nas ousadas
- Nenhuma cor, símbolo ou gesto associado a partido; nenhum rosto de político.
- Texto de lei e número sempre com fonte, conferidos antes de ir para a tela.
- O hemiciclo aparece ao menos uma vez.
- A mesma assinatura final: Escola e Câmara na mesma linha.

## Quadros de referência
Em `estilo/referencia/` estão os três quadros-chave da proposta (são desenhos do painel de estilos, não quadros de um vídeo pronto):
- `quadro-0.jpg`: Tela de título
- `quadro-1.jpg`: A caixa de diálogo e o menu
- `quadro-2.jpg`: Fase completa: maioria absoluta

## Regras comuns
- Formato 1080×1920, legenda da narração numa tira legível que nunca cobre a informação principal.
- Sem foto de pessoas, sem rosto de político, sem nome de pessoa real na voz.
- Texto de lei e número sempre com fonte (FACTS.md), trecho de lei até cerca de 14 palavras.
- Sons pelos eventos de `comum/SOM.md` (`folha`, `marca`, `caneta`, `carimbo`, `digitar`, `tique`, `fim`): escolha em cada cena o evento que mais se parece com o gesto da imagem.
- Assinatura final conforme `comum/MARCAS.md`, com as marcas oficiais no canvas `#ov`, sem efeito de impressão por cima.

## Estilo novo
Este estilo ainda não rendeu um vídeo. Comece pelos quadros de referência: reproduza a composição, a paleta e a tipografia deles antes de inventar cenas novas, e confira com `sh quadros.sh` cedo e com frequência.
