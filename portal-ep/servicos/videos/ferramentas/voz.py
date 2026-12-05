#!/usr/bin/env python3
"""voz.py: gera a locução na ElevenLabs (Eleven v3, com as marcações [ ]) e escreve cues.json.

Fluxo (o mesmo do vídeo de 1936):
  1. locucao.txt já passou pela direção de voz (prompt-direcao-voz.md): uma legenda por linha,
     com marcações entre colchetes, por exemplo: [sério] Em novembro do ano seguinte,
  2. A ElevenLabs gera tudo numa tomada só (o ritmo e a entonação fluem entre as frases).
  3. O Whisper, rodando no próprio Mac e de graça, escuta o áudio, confere se a fala bate com o texto
     e dá o tempo de cada palavra. Daí saem as legendas, já sem os colchetes.

Uso:
  export ELEVENLABS_API_KEY="..."
  python3 voz.py locucao.txt              # gera voz.mp3 (cobra créditos) + cues.json
  python3 voz.py locucao.txt --so-tempos  # refaz só cues.json a partir do voz.mp3 existente (grátis)
Opções: --voz <voice_id> (padrão: Mariana) · --modelo eleven_v3 · --whisper small · --inicio 0.35
Precisa: ffmpeg e faster-whisper (sh ~/lemo-opuscar/plugin/skills/lemo-opuscar/scripts/setup.sh deps voice).
"""
import argparse, difflib, json, os, re, sys, unicodedata, urllib.request, urllib.error
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("locucao")
ap.add_argument("--voz", default="tZ2oxQJXfOrGrN7iKnta", help="padrão: Mariana")
ap.add_argument("--modelo", default="eleven_v4", help="eleven_v4 (padrão, recomendado pela ElevenLabs) ou eleven_v3; só os dois entendem as marcações [ ]")
ap.add_argument("--whisper", default="small")
ap.add_argument("--so-tempos", action="store_true")
ap.add_argument("--inicio", type=float, default=0.35, help="segundo do filme em que a voz entra (a mixagem usa o mesmo valor)")
a = ap.parse_args()

pasta = Path(a.locucao).resolve().parent
linhas = [l.strip() for l in Path(a.locucao).read_text(encoding="utf-8").splitlines() if l.strip()]
TAG = re.compile(r"\[[^\]]*\]")
PERMITIDAS = ["[measured]", "[lower, thoughtful]", "[Quiet, measured narration]", "[quietly curious]",
              "[Gradually building energy]",
              "[short pause]", "[long pause]", "[Brief pause]", "[thoughtful]", "[warmly]", "[curious]",
              "[impressed]", "[dramatically]", "[surprised]", "[sad]", "[excited]", "[delighted]",
              "[Softening, reflective]", "[Low, steady voice, restrained urgency]",
              "[Voice rising into firm resolve]", "[Warm, conversational tone, faint amusement]", "[inhales deeply]"]
fora = sorted({t for l in linhas for t in TAG.findall(l) if t not in PERMITIDAS})
if fora:
    sys.exit("Marcações fora da lista da ElevenLabs (a voz poderia lê-las em voz alta): " + ", ".join(fora)
             + "\nUse só as de prompt-direcao-voz.md, escritas exatamente igual.")
# "texto na tela || como a voz deve falar" (ex.: "às 14h || às quatorze horas"); sem "||", as duas coisas são iguais
tela = [l.split("||")[0].strip() for l in linhas]
fala = [(l.split("||", 1)[1] if "||" in l else l).strip() for l in linhas]
limpa = lambda t: re.sub(r"\s+", " ", TAG.sub("", t)).strip()
legendas = [limpa(t) for t in tela]
faladas = [limpa(re.sub(r"/[^/]+/", "x", t)) for t in fala]   # IPA entre barras conta como uma palavra
texto = "\n".join(fala)
FECHO = " [long pause]"          # só vai para a ElevenLabs: evita que o áudio termine cortando a última palavra
usadas = sorted({t for l in fala for t in TAG.findall(l)})
mp3 = pasta / "voz.mp3"
print(f"{len(linhas)} linhas · {len(texto)} caracteres com marcações (estimativa de créditos) · modelo {a.modelo}")

try:                                            # confere antes de gastar créditos na ElevenLabs
    from faster_whisper import WhisperModel
except ImportError:
    sys.exit(f"Falta o faster-whisper no Python {sys.executable}. Instale: {sys.executable} -m pip install faster-whisper")

# 1. voz (se o mesmo texto já foi gerado com a mesma voz e modelo, reaproveita o voz.mp3: não cobra de novo)
import hashlib
assinatura = hashlib.sha256(f"{a.voz}|{a.modelo}|{texto}{FECHO}".encode()).hexdigest()
marca = pasta / "voz.assinatura"
if not a.so_tempos and mp3.exists() and marca.exists() and marca.read_text().strip() == assinatura:
    print("  ✓ voz.mp3 já existe para este texto: reaproveitado (sem custo)")
    a.so_tempos = True
if not a.so_tempos:
    chave = os.environ.get("ELEVENLABS_API_KEY", "")
    if not chave:
        sys.exit('Defina a chave antes: export ELEVENLABS_API_KEY="..."')
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{a.voz}?output_format=mp3_44100_128",
        data=json.dumps({"text": texto + FECHO, "model_id": a.modelo, "language_code": "pt"}).encode(),
        headers={"xi-api-key": chave, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            mp3.write_bytes(r.read())
    except urllib.error.HTTPError as e:
        corpo = e.read().decode("utf-8", "replace")
        try:
            det = json.loads(corpo).get("detail", corpo)
        except Exception:
            det = corpo
        st = det.get("status", "") if isinstance(det, dict) else ""
        msg = det.get("message", "") if isinstance(det, dict) else str(det)
        dica = {"quota_exceeded": "os créditos do plano acabaram (ou a chave tem um limite de créditos que foi atingido)",
                "invalid_api_key": "a chave da ElevenLabs está errada ou foi apagada; gere outra e troque no operador.env",
                "missing_permissions": "a chave não tem permissão de Text to Speech; edite a chave na ElevenLabs e libere essa permissão",
                "detected_unusual_activity": "a ElevenLabs bloqueou a conta por atividade incomum; veja o painel da ElevenLabs"}.get(st, "")
        sys.exit(f"ElevenLabs recusou o pedido (HTTP {e.code}{', ' + st if st else ''}). {dica or msg[:300]}")
    marca.write_text(assinatura)
    print(f"  ✓ voz.mp3 gerado ({a.modelo})")

# 2. tempos por palavra (Whisper local)
modelo = WhisperModel(a.whisper, device="cpu", compute_type="int8")
# O áudio é decodificado pelo ffmpeg (16 kHz, mono) e entregue ao Whisper já pronto: assim não depende
# da versão do PyAV, que mudou a API e quebrou o decode_audio do faster-whisper.
import subprocess, numpy as np
pcm = subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-i", str(mp3), "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                     capture_output=True, check=True).stdout
audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0
cauda = audio[-4800:]                           # últimos 0,3 s
cortado = cauda.size and float(np.sqrt(np.mean(cauda ** 2))) > 0.01
segs, _ = modelo.transcribe(audio, language="pt", word_timestamps=True,
                            initial_prompt=" ".join(faladas)[:800])
ouvidas = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words if w.word.strip()]
json.dump([{"w": w, "a": round(s, 2), "b": round(e, 2)} for w, s, e in ouvidas],
          open(pasta / "words.json", "w"), ensure_ascii=False)


def norm(p):
    p = unicodedata.normalize("NFD", p.lower())
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in p if unicodedata.category(c) != "Mn"))


# 3. alinha as palavras do texto com as ouvidas (tolera "20"/"vinte", "14h"/"14 horas")
def alinhar(legendas, ouvidas):
    esp = [(k, norm(w)) for k, leg in enumerate(legendas) for w in leg.split()]
    ouv = [norm(w) for w, _, _ in ouvidas]
    mapa = {}
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, [w for _, w in esp], ouv, autojunk=False).get_opcodes():
        for x in range(a1, a2):
            if b2 > b1:
                mapa[x] = min(b2 - 1, b1 + (x - a1) * (b2 - b1) // max(1, a2 - a1))
    cues, avisos, x = [], [], 0
    for k, leg in enumerate(legendas):
        idx = [mapa[y] for y in range(x, x + len(leg.split())) if y in mapa]
        x += len(leg.split())
        if not idx:
            avisos.append(f"não achei no áudio: «{leg}»"); continue
        ouvido = " ".join(ouvidas[q][0] for q in range(min(idx), max(idx) + 1))
        if norm(ouvido) != norm(leg):
            avisos.append(f"confira: «{leg}» / ouvido: «{ouvido}»")
        cues.append({"t0": round(a.inicio + ouvidas[min(idx)][1], 2), "t1": round(a.inicio + ouvidas[max(idx)][2], 2), "text": leg, "k": k})
    return cues, avisos


cues, avisos = alinhar(faladas, ouvidas)
for c in cues:                                  # a legenda mostra o texto da tela, não o da fala
    c["text"] = legendas[c.pop("k")]
(pasta / "cues.json").write_text(json.dumps(cues, indent=1, ensure_ascii=False))
print(f"cues.json: {len(cues)} legendas · fim da fala em {cues[-1]['t1'] if cues else 0:.2f} s")
palavras_tag = {norm(w) for t in usadas for w in t.strip("[]").replace(",", " ").split() if len(w) > 3}
lidas = sorted({w for w, _, _ in ouvidas if norm(w) in palavras_tag})
if lidas:
    avisos.insert(0, "ATENÇÃO: a voz parece ter lido marcação em voz alta (" + ", ".join(lidas) + "). Ouça antes de usar.")
if cortado:
    avisos.insert(0, "ATENÇÃO: o áudio termina ainda com voz, sem silêncio no fim: a última palavra pode ter sido cortada. Ouça e, se for o caso, apague voz.assinatura e gere de novo.")
for x in avisos:
    print("  ⚠", x)
if avisos:
    print("  Diferenças de grafia (números, siglas) são normais; erro de pronúncia: corrija o texto e gere de novo.")
