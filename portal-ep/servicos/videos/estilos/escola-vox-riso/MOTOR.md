# Escola-Vox Riso · motor de edição e formato do `edl.json`

Este estilo não tem `film.js`: quem desenha é `motor.html` (na raiz do projeto), a partir do **roteiro de edição** `edl.json`. O vídeo gravado é recortado e posto por baixo pelo `render_edicao.py`. Tudo o que pode variar de um vídeo para outro está no `edl.json`; nada é escrito em código.

Tempos: **`de`, `ate`, `apos` e `t` são sempre segundos do vídeo original** (os mesmos de `analise/<take>.palavras.json`). O motor converte para o tempo do vídeo editado.

## Estrutura

```json
{
  "versao": 1,
  "pessoa": {"take": "IMG_2741", "lado": "direita"},
  "selo": "SISTEMA CENTRAL DE DIREITOS HUMANOS",
  "correcoes": {"ganqueudo": "conteúdo"},
  "blocos": [ … ],
  "cenas": { "<id>": { … } },
  "adesivos": [ … ],
  "fora": [{"de": 0, "ate": 25.0, "motivo": "apresentações"}],
  "enquadramento": { … }
}
```

- `pessoa`: de quem é o rosto que o recorte acompanha (`lado`: `esquerda` ou `direita`, como no `contato.jpg`).
- `selo` (opcional): etiqueta azul fixa no alto da tela cheia, com o assunto (até ~38 caracteres, maiúsculas).
- `correcoes`: palavra que a transcrição errou → palavra certa (vale para a legenda).
- `fora`: trechos da gravação deixados de fora e por quê (aparece no roteiro que o revisor aprova).
- `enquadramento` (opcional, só quando os quadros mostram problema): `{"<take>": {"cheia": {"x0":520,"y0":360,"l":560}, "dividida": {"l":560}}}`, em pixels do vídeo original. Sem isto, o motor enquadra pelo rosto.

## Blocos (na ordem em que aparecem)

**Trecho** da gravação:
```json
{"tipo": "trecho", "take": "IMG_2741", "de": 29.50, "ate": 32.98, "tela": "dividida", "cena": "antes"}
```
- `tela`: `cheia` (a pessoa na tela inteira) ou `dividida` (painel com a cena em cima, a pessoa embaixo).
- `cena`: obrigatória na tela dividida; vários blocos seguidos podem usar a mesma cena (ela continua de um bloco para o outro).
- Só no primeiro trecho, normalmente: `"gancho": {"rotulo": "Emendas parlamentares · Direitos Humanos", "linha1": "Do e-mail à", "destaque": "plataforma"}` (some em 4,4 s; `ate` muda isso) e `"letreiro": {"nome": "…", "cargo": "…"}` (entra em 0,7 s e sai em 4,3 s).

Gancho em **palavras grandes** (alternativa ao gancho de cartão; só na tela cheia): até 3 palavras enormes, cada uma aparecendo no instante em que a pessoa a diz, sem pulo, e todas somem juntas.
```json
"gancho": {"modelo": "palavras", "palavras": [
  {"texto": "Você", "em": {"palavra": "voce", "apos": 0}},
  {"texto": "vota", "em": {"palavra": "vota", "apos": 0}, "destaque": true},
  {"texto": "aos 16?", "em": {"palavra": "dezesseis", "apos": 0}}]}
```
Até ~12 letras por palavra (mais que isso a fonte encolhe). `destaque` põe uma delas no marca-texto. Some 1,6 s depois da última palavra (`ate`, em segundos do vídeo, muda isso). O `letreiro` só deve entrar depois: o `conferir` avisa e sugere o `de`.

**Cartão** de tela inteira (fundo azul, sem a gravação; o som fica em silêncio com um efeito de papel):
- `{"tipo": "cartao", "modelo": "pergunta", "dur": 2.8, "rotulo": "Pergunta da Alícia · Escola do Parlamento", "texto": "Por que …?", "destaque": "na Câmara,"}`
- `{"tipo": "cartao", "modelo": "titulo", "dur": 2.5, "texto": "…", "destaque": "…"}` (intertítulo)
- `{"tipo": "cartao", "modelo": "fim", "dur": 4, "rotulo": "Seminário · 17/11/2026", "titulo": "…", "creditos": ["…", "…"], "logos": ["ep_neg"]}`
  - `logos`: nomes dos arquivos de `assets/` sem `.png` (`ep_neg` = Escola em branco; `cmsp_neg` = Câmara em branco). Padrão: só a Escola.

`destaque` é um trecho exato do texto que ganha o marca-texto amarelo.

## Âncoras (quando cada coisa aparece)
`{"palavra": "troca", "apos": 30.0}` = na primeira palavra que começa com "troca" depois de 30,0 s (sem acento e sem maiúsculas na comparação). Acrescente `"atraso": 0.5` para meio segundo depois. `{"t": 31.2}` = num tempo exato. A palavra precisa estar dentro de um trecho usado.

## Cenas (painel de cima da tela dividida)
Todas têm `modelo`, `rotulo` (linha pequena), `titulo` (até ~34 caracteres; mais que isso a fonte encolhe), `destaque` (parte do título com marca-texto), `destaque_em` (âncora; padrão: logo no começo) e `fundo` (`coral`, `azul`, `amarelo`, `papel`; padrão: alterna). Algumas aceitam `carimbo: {"texto": "…", "em": {…}}` (etiqueta que bate na hora certa; até ~26 caracteres).

| modelo | para quê | campos |
|---|---|---|
| `cartoes` | 2 a 4 problemas, características ou exemplos, cada um com ícone | `itens: [{icone, linha1 (pequena), linha2 (grande, até ~14 caracteres), alerta (vermelho), em}]`, `carimbo` |
| `janela` | várias coisas que passam a ficar "num lugar só" (sistema, plataforma, cadastro) | `janela` (título da janela), `itens: [{icone, texto}]` (até 4; voam para dentro a partir de `em`), `carimbo` |
| `checklist` | etapas ou tarefas feitas uma a uma | `janela`, `itens: [{texto, em}]` (até 5, até ~32 caracteres), `carimbo` |
| `fluxo` | quem passa para quem, de onde para onde (2 ou 3 nós) | `nos: [{icone, nome, sub, destaque, destaque_em, em}]`, `carimbo`; a seta até o nó seguinte começa 0,4 s antes do `em` dele |
| `numero` | um número que importa | `valor` ("55", "R$ 2 mi"), `legenda`, `em` |
| `documento` | **prova na tela**: a página real que a pessoa cita (lei, Diário Oficial, notícia, foto do evento) | `arquivo` (imagem do projeto, ex.: `anexos/lei.png`; PDF vira PNG antes), `fonte` (de onde é; sai em letra de máquina no pé do painel), `recorte: [x, y, larg, alt]` (frações de 0 a 1: só o trecho que importa, em tamanho legível), `marca: [x, y, larg, alt]` (frações do recorte) + `marca_em` (marca-texto na palavra dita), `em`; até 2 por vídeo |
| `citacao` | uma frase dela que vale destacar | `texto` (até ~20 palavras), `destaque`, `em` |

Ícones: `email, telefone, documento, dados, grupo, pessoa, atores, check, calendario, predio, conversa, relogio, computador, dinheiro, lupa, alerta, escola, lei`.

## Adesivos (tela cheia)
`{"modelo": "balao", "texto": "feedback", "em": {"palavra": "feedbacks", "apos": 82}, "icone": "check"}`: balão que pula na altura do peito (`x`, `y` mudam a posição). Bom para uma palavra-chave numa fala longa sem cena. Um por bloco, no máximo.

## Geometria (não muda)
- **Zona segura do Instagram (Reels):** nada essencial nos 250 px de cima, nos 380 px de baixo nem nos 120 px de cada lado (ali ficam nome do perfil, legenda do post e botões). O gancho em palavras começa em y = 290.
- Tela 1080×1920. Painel da tela dividida: 0–860; a pessoa: 860–1920, com o alto da cabeça logo abaixo da legenda.
- Legenda: tira de papel no meio (y = 860 na dividida; y = 1440 na cheia). Os modelos não põem nada importante entre 775 e 910.
- Desenho "em dois" (15 quadros por segundo), com tremor de 1 px, campos chapados, sombra deslocada, falha de tinta e registro desalinhado (passe riso no `render_edicao.py`).

## Comandos (na pasta do projeto)
- `sh conferir.sh` → `CONFERENCIA-EDL.md` (erros impedem a prévia).
- `sh quadros.sh auto` (ou `sh quadros.sh 3.5,12,30`, em segundos do vídeo editado) → `stills/q_*.jpg` e `stills/folha.jpg`.
