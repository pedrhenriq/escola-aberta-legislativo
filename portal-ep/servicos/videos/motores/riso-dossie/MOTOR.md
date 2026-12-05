# Motor Riso-Dossiê — cartão de uso (v0.2, 27/11/2026)

Este é o único arquivo que o Claude precisa ler para fazer um vídeo neste estilo. Não abra `motor.js` para escrever um vídeo; abra só para mudar o motor.

## Como um vídeo é descrito
Um projeto = uma pasta com `roteiro.json`. O motor desenha tudo a partir dele (1080×1920, vertical).

```json
{ "cabecalho": "ESCOLA DO PARLAMENTO · DOSSIÊ",
  "cenas": [ { "tipo": "...", "fala": "texto da locução", ... } ] }
```

Campos de toda cena: `tipo`, `fala` (locução e legenda), opcionais `fala_tts` (grafia para a voz: "pê-ésse-dê"), `dur` (força a duração em s), `folha` ("FL. 07"), `carimbo` (`{"texto": "NÃO", "em": 2.0}`, em s depois do deslize).
Sem `dur`, a cena dura o tempo da voz + respiro. Cada folha abre com deslize de 1 s.

| tipo | campos | uso |
|---|---|---|
| `abertura` | `titulo`, `sub` | primeira folha, uma pergunta ou título grande |
| `lei` | `ref`, `trecho` (≤ 15 palavras, conferido no texto oficial), `destaque` (palavras a marcar) | mostrar a regra; o marca-texto chega antes da leitura |
| `lista` | `titulo`, `itens` (≤ 7), `marcar` (índice circulado), `ritmo` (s entre itens, padrão 0,55) | etapas, requisitos |
| `numero` | `valor`, `rotulo`, `nota`, `plenario` (nº de cadeiras em semicírculo), `destacar` (quantas em coral) | um dado; plenário da Câmara |
| `comparacao` | `titulo`, `a` e `b` (`rotulo`, `valor`) | antes e depois, dois casos |
| `conta` | `titulo` (passo), `linhas` (a conta, datilografada), `resultado` (grande, com marca-texto), `rotulo`, opcional `plenario` | cálculos em passos |
| `plenario` | `titulo`, `nota`, `grupos` (`[{n, tinta, rotulo}]`), `sobras` (acendem uma a uma), `sobras_em`, `passo`, `acender_em` | composição da Câmara: 55 quadrados em semicírculo |
| `barra` | `titulo`, `valor`, `linha` (referência tracejada), `rotulo_linha`, `rotulo`, `excedente` | um valor contra um limite; o que passa fica em coral |
| `divisao` | `titulo`, `item` (ex.: "1 VOTO"), `partes` (dois rótulos) | uma coisa que vale por duas |
| `encerramento` | `titulo`, `creditos` (linhas) | última folha, créditos; a régua oficial de logos (Escola + Câmara) entra sozinha |

`plenario` também pode ir dentro de `numero` e `conta`: `"plenario": 55` (todos acesos) ou o mesmo objeto de grupos.
Tintas: `azul`, `amarelo`, `coral`. **Nunca cores de partido; partidos reais só em texto, e de preferência genéricos (Partido A, B).**

## Regras do estilo que o roteiro precisa respeitar
- Uma ideia por folha. Fala de 8 a 25 palavras por cena (legenda em blocos de até 7).
- Trecho de lei curto e verdadeiro; o resto vira texto ilegível. Fonte no `FACTS.md`.
- Carimbo nunca sobre nome ou rosto. Siglas da voz em `fala_tts`.
- Neutralidade: mesmo tratamento para todas as pessoas de uma lista.

## Comandos (um por etapa; cada um imprime uma linha)
```
python3 ep_video.py amostra <projeto> caderno bastidores   # direção musical: 25 s de voz + trilha por sonoridade
python3 ep_video.py rascunho <projeto>   # 360×640, 12 qps, voz local, cena e tempo queimados (~15–25 s)
python3 ep_video.py quadros <projeto> 4 12.5   # quadros pequenos soltos
python3 ep_video.py final <projeto>      # 1080×1920, 30 qps, voz de voz/cena_<n>.mp3 se houver (~2 min)
```
Saídas em `<projeto>/out/`: `rascunho.mp4` (~3 MB), `final.mp4`, `folha.jpg` (8 quadros, 720×640).

## Som
A trilha segue `"musica": {"sonoridade": "...", "ajustes": {...}}` no roteiro, escolhida e aprovada na etapa de direção musical (`../sonoridades/DIRECAO-MUSICAL.md`). Sem esse campo, vale o `som.json` do motor.
Efeitos e trilha saem sozinhos dos eventos do motor (vocabulário de `comum/SOM.md`), sintetizados no computador por `trilha.py` com a receita `som.json`. A música abaixa sob a voz. `--sem-trilha` no comando tira música e efeitos.

## Ainda falta no motor
Cartão de foto (retrato oficial em retícula azul), mapa, parceiros e Prefeitura na régua, `TEXTS(t)` para o readcheck.
