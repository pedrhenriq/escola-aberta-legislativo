#!/usr/bin/env python3
"""voz_cenas.py: voz da ElevenLabs por cena, para os motores (voz/cena_<n>.mp3).

  export ELEVENLABS_API_KEY="..."
  python3 voz_cenas.py <projeto>            # gera só as cenas cuja fala mudou (as outras não cobram de novo)
  python3 voz_cenas.py <projeto> --estimar  # só conta os caracteres que seriam cobrados

Texto de cada cena: "fala_tts" se houver, senão "fala". Tom opcional por cena em "voz_tom", uma das marcações
aceitas pela ElevenLabs (ex.: "[warmly]"). Voz e modelo: --voz (padrão Mariana) e --modelo (padrão eleven_v4).
Roda só depois que o rascunho foi aprovado: os créditos são gastos uma vez.
"""
import argparse, hashlib, json, os, sys, urllib.error, urllib.request
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("projeto")
ap.add_argument("--voz", default="tZ2oxQJXfOrGrN7iKnta", help="padrão: Mariana")
ap.add_argument("--modelo", default="eleven_v4")
ap.add_argument("--estimar", action="store_true")
a = ap.parse_args()

PERMITIDAS = {"[measured]", "[lower, thoughtful]", "[Quiet, measured narration]", "[quietly curious]", "[Gradually building energy]",
              "[short pause]", "[long pause]", "[Brief pause]", "[thoughtful]", "[warmly]", "[curious]", "[impressed]",
              "[dramatically]", "[surprised]", "[sad]", "[excited]", "[delighted]", "[Softening, reflective]",
              "[Low, steady voice, restrained urgency]", "[Voice rising into firm resolve]", "[Warm, conversational tone, faint amusement]"}
P = Path(a.projeto).resolve()
cenas = json.loads((P / "roteiro.json").read_text())["cenas"]
V = P / "voz"; V.mkdir(exist_ok=True)
gerar, total = [], 0
for i, c in enumerate(cenas, 1):
    fala = (c.get("fala_tts") or c.get("fala") or "").strip()
    if not fala:
        continue
    tom = (c.get("voz_tom") or "").strip()
    if tom and tom not in PERMITIDAS:
        sys.exit(f"cena {i}: voz_tom {tom!r} não é uma marcação aceita (a voz poderia lê-la em voz alta)")
    texto = (tom + " " if tom else "") + fala + " [short pause]"
    assin = hashlib.sha256(f"{a.voz}|{a.modelo}|{texto}".encode()).hexdigest()
    mp3, marca = V / f"cena_{i}.mp3", V / f".cena_{i}.assinatura"
    if mp3.exists() and marca.exists() and marca.read_text().strip() == assin:
        continue
    gerar.append((i, texto, mp3, marca, assin)); total += len(texto)
# apaga a voz de cenas que não existem mais (roteiro encurtado)
for f in V.glob("cena_*.mp3"):
    n = int(f.stem.split("_")[1])
    if n > len(cenas):
        f.unlink(); (V / f".cena_{n}.assinatura").unlink(missing_ok=True)
if a.estimar or not gerar:
    print(f"voz: {len(gerar)} cena(s) a gerar · {total} caracteres" + ("" if gerar else " · nada a cobrar"))
    sys.exit(0)
chave = os.environ.get("ELEVENLABS_API_KEY", "")
if not chave:
    sys.exit("falta ELEVENLABS_API_KEY no operador.env")
for i, texto, mp3, marca, assin in gerar:
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{a.voz}?output_format=mp3_44100_128",
                                 data=json.dumps({"text": texto, "model_id": a.modelo, "language_code": "pt"}).encode(),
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
        sys.exit(f"ElevenLabs recusou a cena {i} (HTTP {e.code}{', ' + st if st else ''}): {msg[:300]}")
    marca.write_text(assin)
print(f"voz: {len(gerar)} cena(s) geradas na ElevenLabs · {total} caracteres")
