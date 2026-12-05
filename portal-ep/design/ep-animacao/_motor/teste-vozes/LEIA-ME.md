# Teste de vozes off-line

Compara vozes que rodam no próprio Mac com a voz atual do processo (Piper). Não muda nada na animação.

## Como rodar
1. Dois cliques em `testar-vozes.command`. Se o macOS bloquear, clique com o botão direito, **Abrir**, e confirme.
2. Espere terminar. A primeira vez baixa os modelos (alguns GB) e precisa de internet sem bloqueio ao huggingface.co.
3. A pasta `saida/` abre sozinha, com os .wav, o `resultado.txt` e o `log.txt`.

## O que é gerado
Duas frases (uma de divulgação, uma com números) em cada voz:
- `chatterbox-voz-cadu_*` — Chatterbox Multilingual v3 imitando uma voz de referência pública (locutor "cadu", pt-BR, domínio público/CC0, baixada na primeira execução). O modelo não tem voz própria: sempre precisa de uma referência.
- `chatterbox-voz-clonada_*` — só aparece se houver nesta pasta um `referencia.wav` (10 a 20 s de fala limpa, de alguém que autorizou o uso da voz).
- `qwen3-0.6b-serena_*` e `qwen3-0.6b-ryan_*` — Qwen3-TTS pequeno, vozes prontas.
- `qwen3-1.7b-desenhada-mulher_*` e `-homem_*` — Qwen3-TTS grande, voz criada por descrição. É o mais pesado; em Mac com 8 GB pode não rodar.

Para rodar só um: no Terminal, `./testar-vozes.command chatterbox` (ou `qwen-pequeno`, `qwen-grande`).

## Onde fica o que foi instalado
Ambiente Python em `~/.ep-vozes/venv` e modelos em `~/.cache/huggingface` (fora do Dropbox). Para remover tudo, apague essas duas pastas.

Este roteiro foi escrito sem poder ser executado antes; se algo falhar, mande o `saida/log.txt`.
