#!/usr/bin/env python3
"""trilha.py: trilha e efeitos sonoros sintetizados no computador (sem IA, sem custo, sem amostras de terceiros).

Uso (com o Python da biblioteca):
  ~/lemo-opuscar/.venv/bin/python trilha.py <pasta do projeto> [--som <receita som.json do estilo>]

Lê:
  eventos.json   gerado por eventos.mjs a partir do window.EV do film.js (o que acontece na tela e quando)
  cues.json      tempos das legendas (para abaixar a música enquanto a voz fala)
  voz.mp3        a locução (entra no segundo --inicio, igual ao voz.py)
Escreve: out/mix.wav (voz + trilha + efeitos), pronto para o mux.sh do projeto (que acerta o volume final).

Vocabulário de eventos (o agente de vídeo precisa usar estes tipos em window.EV):
  folha    {t, d}      troca ou deslizar de folha / movimento de câmera entre folhas
  marca    {t, d}      marca-texto passando
  caneta   {t, d}      círculo, seta ou risco de caneta
  carimbo  {t}         carimbo batendo (a música faz silêncio em volta)
  digitar  {t, n, cps} texto aparecendo letra a letra (n caracteres, cps por segundo)
  tique    {t}         pequeno estalo (um item que aparece, uma cadeira, um ícone)
  fim      {t}         começo da assinatura final: a música resolve e some
"""
import argparse, json, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf

LIB = Path.home() / "lemo-opuscar"
ap = argparse.ArgumentParser()
ap.add_argument("projeto")
ap.add_argument("--som", default=None, help="receita do estilo (padrão: <projeto>/estilo/som.json)")
ap.add_argument("--inicio", type=float, default=0.35)
ap.add_argument("--lib", default=str(LIB))
a = ap.parse_args()
sys.path.insert(0, str(Path(a.lib) / "core" / "audio"))
from sfx import SR, t_, env_exp, bp, lp, hp, noise, norm, compress, limit, add, thump  # noqa: E402

P = Path(a.projeto).resolve()
ev = json.loads((P / "eventos.json").read_text())
DUR = float(ev["dur"]); EV = sorted(ev["eventos"], key=lambda e: e["t"])
cues = json.loads((P / "cues.json").read_text())
N = int(DUR * SR) + SR
mus, fx, vo = np.zeros((N, 2)), np.zeros((N, 2)), np.zeros((N, 2))
rng = np.random.default_rng(3)

# ---------- voz ----------
wav = P / "out" / "voz.wav"; wav.parent.mkdir(exist_ok=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(P / "voz.mp3"), "-ac", "1", "-ar", str(SR), str(wav)], check=True)
x, _ = sf.read(wav); x = hp(x.astype(float), 80); x = compress(x / np.abs(x).max() * .8, thr=.25, ratio=2.5)
add(vo, x, a.inicio, 1.0, 0.0)
falas = [(c["t0"], c["t1"]) for c in cues]

# ---------- receita do estilo (estilos/<slug>/som.json) ----------
PADRAO = dict(instrumento="marimba", bpm=92, acordes=[[57, [57, 60, 64, 69]], [53, [57, 60, 65, 69]], [50, [57, 62, 65, 69]], [52, [56, 59, 64, 68]]],
              baixo=True, shaker_depois_do_carimbo=True, musica_sob_a_voz=0.4, musica_db_abaixo_da_voz=13,
              efeitos={}, ar_de_sala=0.012,
              pad=0.0, silencio_no_carimbo=True, padrao=[0, 2, 1, 3, 2, 1, 3, 2], baixo_tempos=[0, 3, 6], oitava=12, contraponto=True,
              ganho_antes=.55, ganho_depois=.62, compassos_por_acorde=1, resolucao=True)
arq = Path(a.som) if a.som else P / "estilo" / "som.json"
E = dict(PADRAO, **(json.loads(arq.read_text()) if arq.exists() else {}))
GAN = dict({"folha": .55, "marca": 1, "caneta": 1, "carimbo": 1, "digitar": 1, "tique": 1}, **E["efeitos"])
BEAT = 60 / E["bpm"]
mtof = lambda m: 440 * 2 ** ((m - 69) / 12)


def marimba(m, v=1., d=.9):
    tt = t_(d); f = mtof(m)
    y = np.sin(2 * np.pi * f * tt) * env_exp(d, .32) + .35 * np.sin(2 * np.pi * f * 3.93 * tt) * env_exp(d, .05) + .12 * np.sin(2 * np.pi * f * 9.2 * tt) * env_exp(d, .012)
    y[:48] *= np.linspace(0, 1, 48); return y * v


def baixo(m, v=1., d=.55):
    tt = t_(d); f = mtof(m)
    y = np.sin(2 * np.pi * f * tt) + .45 * np.sin(4 * np.pi * f * tt) + .2 * np.sin(6 * np.pi * f * tt)
    return lp(y * np.minimum(1, tt / .008) * np.exp(-tt / .16), 900) * v


_VIOLA = {}


def viola(m, v=1., d=1.4):
    k = (m, round(v, 2), d)
    if k not in _VIOLA: _VIOLA[k] = _viola(m, v, d)
    return _VIOLA[k]


def _viola(m, v=1., d=1.4):
    """corda dedilhada (Karplus-Strong), som de viola caipira/nordestina, para estilos como o Cordel"""
    f = mtof(m); n = int(round(d * SR)); per = max(2, int(round(SR / f)))
    r = np.random.default_rng(int(m * 101 + v * 1000)); buf = r.uniform(-1, 1, per); y = np.zeros(n)
    for i in range(n):
        y[i] = buf[i % per]; buf[i % per] = .5 * (buf[i % per] + buf[(i + 1) % per]) * .996
    y += .5 * np.roll(y, int(SR * .004)) * (m % 2)        # leve "corda dupla"
    y[:32] *= np.linspace(0, 1, 32); return lp(y, 5200) * v * .8


def triangulo(v=1.):
    d = .35; tt = t_(d); return (np.sin(2 * np.pi * 4100 * tt) + .6 * np.sin(2 * np.pi * 6150 * tt)) * env_exp(d, .09) * np.minimum(1, tt / .002) * v * .5


INSTR = {"marimba": marimba, "viola": viola}
instr = INSTR.get(E["instrumento"], marimba)


def shaker(v=1.):
    d = .07; return hp(noise(d), 5000) * env_exp(d, .018) * np.minimum(1, t_(d) / .006) * v


carimbos = [e["t"] for e in EV if e["type"] == "carimbo"]
fim = next((e["t"] for e in EV if e["type"] == "fim"), DUR - 3)
virada = carimbos[0] if carimbos else DUR * .3          # depois da virada a música ganha o shaker
off = (carimbos[0] % BEAT) if carimbos else 0
pat = E["padrao"]; NP = len(pat); OIT = E["oitava"]; k = 0; tb = off
NA = len(E["acordes"]); PASSOS = 8 * E["compassos_por_acorde"]


def pad(notas, d, v=1.):
    """acorde sustentado e macio (senoides com leve desafinação, ataque e soltura lentos): dá sensação de espaço aberto"""
    tt = t_(d); y = np.zeros_like(tt)
    for m in notas:
        f = mtof(m)
        for dt in (-.0025, .0025): y += np.sin(2 * np.pi * f * (1 + dt) * tt) + .25 * np.sin(4 * np.pi * f * (1 + dt) * tt)
    env = np.minimum(1, tt / .9) * np.minimum(1, (d - tt) / 1.2).clip(0)
    return lp(y / (len(notas) * 2.5), 2400) * env * v


while tb < fim - BEAT * .5:
    silencio = E["silencio_no_carimbo"] and any(c - .75 <= tb < c + .55 for c in carimbos)
    ch = E["acordes"][(k // PASSOS) % NA]; sub = k % 8
    if E["pad"] and k % PASSOS == 0:
        add(mus, pad([n for n in ch[1]], BEAT * PASSOS + 1.0, E["pad"]), tb, 1, 0)
    if not silencio:
        g = E["ganho_antes"] if tb < virada else E["ganho_depois"]
        if pat[sub % NP] is not None:
            add(mus, instr(ch[1][pat[sub % NP]] + OIT, g * (1 if sub % 2 == 0 else .7)), tb, 1, -.25 + .5 * (sub % 2))
        if E["contraponto"]: add(mus, instr(ch[1][pat[(sub + 3) % NP] or 0] + OIT, g * .45), tb + BEAT / 2, 1, .3)
        if E["baixo"] and sub in E["baixo_tempos"]: add(mus, baixo(ch[0] - 12, .9), tb, 1, 0)
        if E["shaker_depois_do_carimbo"] and tb > virada + .9:
            if E.get("percussao", "shaker") == "nenhuma": pass
            elif E.get("percussao", "shaker") == "triangulo":
                for h in range(2): add(mus, triangulo(.14 if h == 1 else .07), tb + h * BEAT / 2, 1, .4)
            else:
                for h in range(2): add(mus, shaker(.16 if h == 0 else .1), tb + h * BEAT / 2, 1, .35)
    k += 1; tb += BEAT
raiz = E["acordes"][0][1]                                 # resolução no acorde inicial
if E["resolucao"]:
    for q, mm in enumerate(raiz): add(mus, instr(mm + OIT + (12 if q == 3 else 0), .5, 2.2), tb + q * .05, 1, (q - 1.5) / 4)
    add(mus, baixo(E["acordes"][0][0] - 12, .9, 1.6), tb, 1, 0)
    if E["pad"]: add(mus, pad(raiz, 3.0, E["pad"]), tb, 1, 0)
mf = np.ones(N); i0, i1 = int(tb * SR), int((tb + 2.0) * SR); mf[i0:i1] = np.linspace(1, 0, i1 - i0) ** 1.5; mf[i1:] = 0
mus *= mf[:, None]

# ---------- efeitos ----------
def folha(d):
    return norm(bp(noise(d), 700, 5200) * np.sin(np.pi * np.linspace(0, 1, int(round(d * SR)))) ** 1.5) * .5
def marca(d):
    y = bp(noise(d), 2500, 9000) * (0.7 + .3 * np.sin(np.linspace(0, 40, int(round(d * SR)))))
    return norm(y * np.minimum(1, t_(d) / .03) * np.minimum(1, (d - t_(d)) / .05)) * .3
def caneta(d):
    y = bp(noise(d), 1200, 6000) * (0.6 + .4 * np.abs(np.sin(np.linspace(0, 18, int(round(d * SR))))))
    return norm(y * np.minimum(1, t_(d) / .02) * np.minimum(1, (d - t_(d)) / .08)) * .22
def tique(v=1.):
    d = .03; tt = t_(d); return norm(hp(noise(d), 1800) * env_exp(d, .002) + .6 * np.sin(2 * np.pi * 2400 * tt) * env_exp(d, .004)) * v
def carimbo():
    y = np.zeros(int(.5 * SR)); b = thump(1.0, 62); s = hp(noise(.12), 600) * env_exp(.12, .02)
    y[:len(b)] += b[:len(y)] * .9; y[:len(s)] += s * .7; return norm(y)

for i, e in enumerate(EV):
    t, tp, pan = e["t"], e["type"], ((i * 37) % 9 - 4) / 10
    if tp == "folha": add(fx, folha(max(.2, e.get("d", .7))), t, GAN["folha"], pan)
    elif tp == "marca": add(fx, marca(max(.2, e.get("d", .5))), t, GAN["marca"], .15)
    elif tp == "caneta": add(fx, caneta(max(.2, e.get("d", .6))), t, GAN["caneta"], .2)
    elif tp == "carimbo": add(fx, carimbo(), t, GAN["carimbo"], 0)
    elif tp == "tique": add(fx, tique(.3 * GAN["tique"]), t, 1, pan)
    elif tp == "digitar":
        n, cps = int(e.get("n", 10)), float(e.get("cps", 18))
        for j in range(0, n, 2): add(fx, tique(.2 * (0.8 + .4 * rng.random())), t + j / cps, 1, rng.uniform(-.3, .3))
add(fx, norm(lp(noise(DUR), 400)) * E["ar_de_sala"], 0, 1, 0)       # ar de sala, bem baixo

# ---------- mixagem: música abaixa sob a voz ----------
from scipy.ndimage import uniform_filter1d
duck = np.ones(N)
for t0, t1 in falas:
    duck[max(0, int((t0 - .12) * SR)):int((t1 + .2) * SR)] = E["musica_sob_a_voz"]
mus *= uniform_filter1d(duck, int(.12 * SR))[:, None]
fade = np.ones(N); fe = int(DUR * SR); fade[fe - int(1.2 * SR):fe] = np.linspace(1, 0, int(1.2 * SR)); fade[fe:] = 0
rms = lambda y: np.sqrt((y ** 2).mean() + 1e-12)
mus *= (rms(vo[vo[:, 0] != 0]) / rms(mus[mus[:, 0] != 0])) * 10 ** (-E["musica_db_abaixo_da_voz"] / 20)
m = (vo + mus + fx * .55) * fade[:, None]
m = np.stack([limit(c / np.abs(m).max() * .9, .95) for c in m.T], 1)
sf.write(P / "out" / "mix.wav", m[:int(DUR * SR)].astype(np.float32), SR)
cont = {}
for e in EV: cont[e["type"]] = cont.get(e["type"], 0) + 1
print(f"out/mix.wav · {DUR:.1f} s · eventos: " + ", ".join(f"{k} {v}" for k, v in sorted(cont.items())))
