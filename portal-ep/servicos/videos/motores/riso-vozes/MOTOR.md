# Motor Riso-Vozes — cartão de uso (v0.1, 27/11/2026)

Colagem explicativa à la Vox, impressa em risografia de três tintas (o estilo da Lauda ep. 1). Este é o único arquivo que o operador lê para fazer um vídeo. `motor.js` só se abre para mudar o motor.

## Como um vídeo é descrito
Pasta do projeto: `roteiro.json` e, se houver fotos, `imagens/`. Formato vertical, 1080×1920.

```json
{ "cenas": [ { "fundo": "azul", "fala": "texto da locução", "elementos": [ { "tipo": "tira", "texto": "4 ANOS", "em": "quatro" } ] } ],
  "creditos": ["*Imagens", "Retratos: Câmara Municipal de São Paulo"],
  "musica": { "sonoridade": "bastidores" } }
```

- **`fala`**: locução e legenda (legenda em tira de papel, y≈1440). `fala_tts`: a grafia para a voz (números por extenso, siglas soletradas).
- **`fundo`**: `papel`, `azul`, `amarelo`, `coral-claro`, `azul-claro`. Sobre `azul`, números e traços saem em papel.
- **`em`**: quando o elemento cai. Uma **palavra da fala** (cai quando ela é dita) ou segundos desde o início da cena. Sem `em`, os elementos caem em sequência.
- **`x`, `y`**: centro do elemento (padrão x 540). Conteúdo entre y 230 e 1300; nada importante abaixo de 1350 (legenda e interface do Instagram).
- Troca de cena: tira amarela rasgada, automática. Stop-motion a 12 qps, paralaxe por camada: automáticos.
- `creditos`: cartão de créditos antes da assinatura; linha que começa com `*` sai em negrito. A régua oficial (Escola + Câmara, `comum/MARCAS.md`) entra sozinha no fim.

## Elementos
| tipo | campos | uso |
|---|---|---|
| `tira` | `texto` (texto ou lista de linhas), `tam` (`grande`, `medio`, `pequeno`, `mono`), `fundo`, `cor`, `rot` | títulos e rótulos em papel rasgado; o corpo diminui sozinho se não couber |
| `carimbo` | `texto`, `tam` (padrão 58), `rot` | o dado que se afirma (NÃO FICA VAZIA, 2027) |
| `numero` | `valor`, `tam` (padrão 380), `cor` | número grande que cai |
| `foto` | `arquivo` (em `imagens/`), `largura` (230 nas listas), `rotulo` (linhas: nome, partido) | retrato recortado (PNG com transparência) ou foto comum, que vira impressão em retícula azul com borda rasgada |
| `lei` | `ref`, `linhas` (`{"t": "...", "hl": true}` ou `{"greek": n}`), `largura` | recorte de lei com marca-texto; trecho legível ≤ 14 palavras, conferido no texto oficial |
| `plenario` | `y`, `escala`, `grupos` (`[{n, cor}]`), `tracejadas` (índices 0–54), `circulo` (índice) | as 55 cadeiras: quadrados em cinco fileiras; vaga = tracejada; em questão = círculo coral |
| `regua` | `de`, `ate`, `rotulo`, `x0`, `x1`, `y` | intervalo de tempo com colchete |
| `calendario` | `mes`, `dia`, `ano` | data com marca-texto |
| `seta` | `de` [x, y], `ate` [x, y], `curva`, `cor` | ligação entre dois elementos |
| `faixa` | `cor`, `x`, `y`, `largura`, `altura` | bloco de tinta rasgado no fundo (camada mais funda) |

Cores: `azul`, `amarelo`, `coral`, `papel`, `coral-claro`, `azul-claro`. **Nunca cores de partido.**

## Pessoas e imagens
Mesma fonte para todos da mesma lista (de preferência o retrato oficial), mesma `largura`, nenhum carimbo sobre rosto. Nome e partido no `rotulo`, em texto. Crédito do fotógrafo em `creditos` sempre que se souber. Retratos com fundo removido (PNG com transparência) ficam melhores. Foto sem transparência vira impressão rasgada, sem trabalho extra.

## Comandos
```
python3 ep_video.py amostra <projeto> caderno bastidores   # direção musical: 25 s de voz + trilha por sonoridade
python3 ep_video.py rascunho <projeto>                     # 360×640, voz local, cena e tempo no topo
python3 ep_video.py quadros <projeto> 4 12.5               # quadros soltos pequenos
python3 ep_video.py final <projeto>                        # 1080×1920; voz de voz/cena_<n>.mp3 se houver
```
A música segue `"musica"` do roteiro, escolhida na etapa de direção musical (`sonoridades/DIRECAO-MUSICAL.md`).

## Ainda falta
Tira de recorte de prédio com recorte automático (rembg), dois retratos lado a lado com veredito como elemento próprio, "?" com anel de retratos, `TEXTS(t)` para o readcheck.
