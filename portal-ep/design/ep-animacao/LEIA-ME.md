# EP-animacao — processo de animação da Escola do Parlamento

Tudo roda no computador da Escola, sem serviço pago. O Claude executa o processo a partir da spec que o
**Gerador de Animação** produz; a equipe só preenche o gerador e aprova.

## Como usar (equipe)

1. Abra o Gerador de Animação, preencha conteúdo, estilo e áudio, e copie a **Especificação** (JSON).
2. Crie a pasta `campanhas/<codigo>/` e salve o JSON como `spec.json` (ou cole o JSON no chat do Claude e peça para ele salvar).
3. No chat do projeto da Escola, peça: "renderiza a campanha `<codigo>`". O Claude roda o pipeline e devolve os .mp4 e as folhas de contato em `campanhas/<codigo>/saida/`.
4. Aprove pela folha de contato; para ajustar, edite a spec e peça para renderizar de novo.

Para rodar sem o Claude: `python3 _motor/pipeline.py campanhas/<codigo>`.

## O que cada peça faz (`_motor/`)

- `voz.py` — narração com **Piper** (TTS local). Sintetiza frase a frase, mede cada uma e grava `narracao.wav` + `narracao.json` (tempos). É isso que alinha legenda e voz. Vozes em `voz/`: `pt-br-edresson-low` (instalada) e `pt_BR-faber-medium` (melhor; instale com `instalar-voz-melhor.command`, dois cliques no Finder, precisa de internet livre).
- `trilha.py` — trilha de fundo **gerada por composição procedural** (pad + arpejo, determinística pelo código da campanha). Não é IA; é a opção que roda hoje sem baixar nada e sem questão de licença.
- `trilha-musicgen.py` — trilha por **IA local (MusicGen small, Meta)**. Instalação única com `instalar-musicgen-mac.command` (~2 GB); gera com `trilha-musicgen.command <pasta da campanha>` e depois `pipeline.py ... --manter-trilha`. Pesos sob CC-BY-NC 4.0 [VERIFICAR adequação ao uso institucional]. Não testado neste computador ainda.
- `renderizar.py` — desenha os quadros (Pillow, fonte Archivo, 30 fps), queima as legendas, mistura áudio (trilha −18 dB com fades, voz −3 dB) e grava um .mp4 H.264 por formato + folha de contato. Movimentos: `tarja`, `linhas`, `barras`. Story respeita zonas seguras (270 px topo, 320 px rodapé).
- `pipeline.py` — encadeia voz → trilha → render. Opções: `--sem-voz`, `--sem-trilha`, `--manter-trilha`.

## Regras fixas
Duração 6–15 s (com narração, a voz manda); legenda sempre queimada, 2 linhas, ≥ 36 px; cores e fontes vêm da spec (tokens do Gerador de Peças); sem música com letra; saída H.264 yuv420p + AAC 128 kbps.

## Estrutura
```
EP-animacao/
  LEIA-ME.md
  _motor/            scripts, fontes (Archivo, OFL) e vozes
  campanhas/<codigo>/ spec.json, narracao.wav, narracao.json, trilha.wav, saida/
```
