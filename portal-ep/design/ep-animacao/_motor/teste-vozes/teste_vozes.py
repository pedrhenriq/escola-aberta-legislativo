# -*- coding: utf-8 -*-
"""Teste de vozes off-line para o EP-animacao.

Gera as mesmas frases em modelos de voz que rodam no próprio Mac (Apple Silicon),
para a equipe comparar de ouvido com a voz atual (Piper).
Não altera nada do processo de animação: só grava arquivos .wav em ./saida/.

Uso: dois cliques em testar-vozes.command (ele prepara o ambiente e chama este script).
"""
import sys, time, traceback
from pathlib import Path

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI / "saida"
SAIDA.mkdir(exist_ok=True)

FRASES = {
    "divulgacao": (
        "A Escola do Parlamento abre inscrições para o curso Como funciona o orçamento da cidade. "
        "São quatro encontros, às terças-feiras, das dezenove às vinte e uma horas, no Palácio Anchieta. "
        "A participação é gratuita e dá direito a certificado."
    ),
    "numeros": (
        "As inscrições vão até 30 de novembro de 2026. São 40 vagas, e o curso tem 8 horas de duração."
    ),
}

RELATORIO = []


def gravar(nome, resultados):
    """Junta os trechos gerados e grava um .wav de 16 bits."""
    import numpy as np
    from scipy.io import wavfile

    partes, sr = [], None
    for r in resultados:
        partes.append(np.array(r.audio, dtype=np.float32).reshape(-1))
        sr = r.sample_rate
    if not partes:
        raise RuntimeError("o modelo não devolveu áudio")
    audio = np.concatenate(partes)
    pico = float(np.max(np.abs(audio))) or 1.0
    audio = audio / max(pico, 1.0)
    destino = SAIDA / f"{nome}.wav"
    wavfile.write(str(destino), int(sr), (audio * 32767).astype("int16"))
    return destino, len(audio) / float(sr)


def rodar(rotulo, repo, gerar):
    """Carrega um modelo e gera todas as frases; um erro aqui não derruba os outros testes."""
    print(f"\n=== {rotulo} ({repo}) ===", flush=True)
    try:
        from mlx_audio.tts.utils import load_model

        t0 = time.time()
        modelo = load_model(repo)
        print(f"modelo carregado em {time.time() - t0:.0f} s", flush=True)
        for chave, texto in FRASES.items():
            for sufixo, kwargs in gerar(modelo):
                nome = f"{rotulo}{sufixo}_{chave}"
                if (SAIDA / f"{nome}.wav").exists():
                    RELATORIO.append(f"JÁ    {nome}.wav (gerado em rodada anterior)")
                    continue
                t1 = time.time()
                destino, dur = gravar(nome, list(kwargs["fn"](texto)))
                seg = time.time() - t1
                RELATORIO.append(f"OK    {destino.name}: {dur:.1f} s de áudio em {seg:.0f} s")
                print(RELATORIO[-1], flush=True)
        del modelo
    except Exception as e:  # noqa: BLE001
        RELATORIO.append(f"ERRO  {rotulo}: {type(e).__name__}: {e}")
        print(RELATORIO[-1], flush=True)
        traceback.print_exc()


REF_PUBLICA = "https://raw.githubusercontent.com/OHF-Voice/voice-datasets/master/pt_BR/cadu/0000000001.mp3"


def referencia_publica():
    """Amostra de voz em português do Brasil, de domínio público (CC0), usada só para o teste."""
    import urllib.request

    destino = Path.home() / ".ep-vozes" / "ref-cadu.mp3"
    if not destino.exists():
        destino.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(REF_PUBLICA, destino)
    return destino


def chatterbox(modelo):
    # O Chatterbox multilíngue não traz voz padrão: sempre parte de uma amostra de referência.
    from mlx_audio.utils import load_audio

    refs = {"-voz-cadu": referencia_publica()}
    propria = AQUI / "referencia.wav"  # opcional: 10 a 20 s de fala limpa de quem autorizou o uso da voz
    if propria.exists():
        refs["-voz-clonada"] = propria
    for sufixo, arq in refs.items():
        amostra = load_audio(str(arq), sample_rate=modelo.sample_rate)
        yield sufixo, {
            "fn": lambda t, a=amostra: modelo.generate(
                text=t, lang_code="pt", audio_prompt=a, audio_prompt_sr=modelo.sample_rate, verbose=False
            )
        }


def qwen_predefinidas(modelo):
    for falante in ("Serena", "Ryan"):
        yield f"-{falante.lower()}", {
            "fn": lambda t, f=falante: modelo.generate_custom_voice(
                text=t, speaker=f, language="Portuguese",
                instruct="Calm, clear and friendly narration, like a public radio announcer.",
            )
        }


def qwen_desenhadas(modelo):
    vozes = {
        "-mulher": "A warm adult female voice, Brazilian Portuguese, calm and clear, medium pitch, natural pace, like a public radio narrator.",
        "-homem": "A calm adult male voice, Brazilian Portuguese, friendly and clear, medium-low pitch, natural pace, like a documentary narrator.",
    }
    for sufixo, desc in vozes.items():
        yield sufixo, {
            "fn": lambda t, d=desc: modelo.generate_voice_design(text=t, language="Portuguese", instruct=d)
        }


if __name__ == "__main__":
    so = set(sys.argv[1:])  # opcional: chatterbox, qwen-pequeno, qwen-grande
    if not so or "chatterbox" in so:
        rodar("chatterbox", "mlx-community/chatterbox-multilingual-v3", chatterbox)
    if not so or "qwen-pequeno" in so:
        rodar("qwen3-0.6b", "mlx-community/Qwen3-TTS-12Hz-0.6B-CustomVoice-bf16", qwen_predefinidas)
    if not so or "qwen-grande" in so:
        rodar("qwen3-1.7b-desenhada", "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16", qwen_desenhadas)
    (SAIDA / "resultado.txt").write_text("\n".join(RELATORIO) + "\n", encoding="utf-8")
    print("\n--- resumo ---")
    print("\n".join(RELATORIO))
    print(f"\nArquivos em: {SAIDA}")
