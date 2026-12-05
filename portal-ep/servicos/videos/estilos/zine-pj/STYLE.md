# Zine do Parlamento Jovem (MIX 05) — regras do estilo

> Um zine em quadrinhos impresso em risografia. Os estudantes são os protagonistas: a tribuna tem linhas de velocidade, as onomatopeias são em coral e a informação prática entra como legenda de notícia, em blocos grandes, com a palavra-chave em amarelo.
> Mistura de três estilos da biblioteca Lemo (leia os originais em `estilo/lemo/`): **Painéis de mangá** (base: quadros que abrem na batida, linhas de velocidade), **Legendas de notícia** (legendas gigantes que funcionam sem som) e **Risografia** (as tintas do dossiê no lugar do preto do mangá).

## 1. Essência
- **Cada ideia é uma página de zine** (1080×1920) com 1 a 3 quadros. Quadros com moldura azul grossa (10–14 px) e calha de papel entre eles. Quadro abre "na batida": entra com um pequeno tranco de registro.
- **O azul faz o papel do preto do mangá.** Figuras em silhueta azul chapada; luz com retícula amarela; nada de preto puro.
- **Linhas de velocidade e explosões radiais** em azul fino, saindo do ponto de ação (a tribuna, um braço levantado, o hemiciclo).
- **Onomatopeias em coral** ("FALA!", "VOTA!", "SIM!"), inclinadas, em Bricolage 800, com contorno de papel. Uma por página, no máximo.
- **Informação prática em blocos de legenda de notícia**: faixas de papel ou de amarelo, texto azul em Jost 800, uma palavra-chave por bloco em fundo amarelo. Precisa ser legível sem som.
- **Parentesco com o Riso-Dossiê**: "PJ 2027 · FL. 0X" em Courier Prime no canto do quadro, carimbo coral, hemiciclo como cenário.
- Não é anime brilhante nem mangá preto-e-branco: é impressão em três tintas, com retícula e desalinhamento.

## 2. Pessoas
- Estudantes como **silhuetas** (cabeça redonda, corpo em bloco), sem rosto, sem foto, sem nome real. Um braço levantado, uma mão na tribuna, uma fila de cabeças.
- Nunca personagem conhecido de mangá ou anime.

## 3. Cores
Azul `#2E4884` (traço, silhueta, texto), Amarelo `#F7BE28` (retícula de luz, destaque da palavra-chave), Coral `#EE6052` (onomatopeia, carimbo, um detalhe), Papel `#F6F0E4`. Fundo atrás das páginas: azul chapado com grade fina, como a mesa do dossiê.

## 4. Tipografia e legendas
- Onomatopeia e palavra grande: Bricolage Grotesque 800.
- Balões e blocos de informação: Jost 700–800, 56–80 px, no máximo 4 palavras por linha.
- Registro (FL., fonte, datas): Courier Prime 700, 26–30 px.
- Legenda da narração: tira de papel abaixo dos quadros, Jost 600 46–48 px. Nunca cobre um quadro.

## 5. Movimento
- Conteúdo em "dois" (12 fps); linhas de velocidade e câmera em 24 fps.
- Quadro novo: entra em 0,2 s com tranco; onomatopeia dá um "pop" de escala (0,8 → 1,08 → 1) em 0,25 s.
- Entre páginas: virada rápida (0,4 s) ou a câmera desce de uma página à seguinte.
- Ritmo mais rápido que o Riso-Dossiê: uma ideia a cada 3–5 s.

## 6. Som (eventos `window.EV`, ver `comum/SOM.md`)
- `folha`: um quadro ou página nova entra.
- `caneta`: linhas de velocidade surgindo; contorno sendo desenhado.
- `carimbo`: onomatopeia batendo ou o carimbo "PJ".
- `tique`: cada bloco de informação que aparece.
- `fim`: a assinatura.

## 7. Assinatura
Uma última página de papel com as marcas oficiais (`comum/MARCAS.md`), versões `_cor`. Nada de onomatopeia ou linha de velocidade sobre as marcas.
