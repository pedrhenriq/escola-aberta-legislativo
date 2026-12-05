#!/usr/bin/env python3
"""render_edicao.py: monta o vídeo editado a partir do roteiro de edição (edl.json) de um projeto.

  python3 render_edicao.py <projeto> --previa              → out/previa.mp4 (540×960, rápido)
  python3 render_edicao.py <projeto> --final <nome>        → entrega/<nome>.mp4 (1080×1920) + .srt + capa.jpg
  python3 render_edicao.py <projeto> --quadros 3.5,12,30   → stills/q_<t>.jpg + stills/folha.jpg
  python3 render_edicao.py <projeto> --quadros auto        → um quadro no meio de cada bloco e de cada cena

O vídeo gravado (brutos) é recortado e posto por baixo; a camada gráfica vem de motor.html (canvas, Chromium
via Playwright); o som vem de som/<take>.voz.wav (já tratado na etapa de arquivos) + efeitos.
"""
import argparse, base64, io, json, math, subprocess, sys, wave
from pathlib import Path
import numpy as np, cv2
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from edl import Projeto, FPS, ErroEDL

W, H = 1080, 1920
PAPEL = np.array([246, 240, 228], np.float32)


# ---------------------------------------------------------------- vídeo de origem
def quadros_origem(arquivo, a, n):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{a:.3f}", "-i", str(arquivo), "-frames:v", str(n), "-vf", f"fps={FPS}",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    return p


class Fonte:
    def __init__(self, prj, take):
        info = prj.takes[take]["info"]
        self.arq, self.w, self.h = info["arquivo"], info["w"], info["h"]
        self.cheia, self.dividida = prj.enquadramento(take)

    def ler(self, a, n):
        p = quadros_origem(self.arq, a, n); sz = self.w * self.h * 3; ult = None
        for _ in range(n):
            b = p.stdout.read(sz)
            if len(b) == sz:
                ult = np.frombuffer(b, np.uint8).reshape(self.h, self.w, 3)
            yield ult
        p.stdout.close(); p.wait()


def nitidez(img):
    bl = cv2.GaussianBlur(img, (0, 0), 1.2)
    return cv2.addWeighted(img, 1.35, bl, -0.35, 0)


def base_trecho(fonte, fr, tela, ts, S):
    w, h = int(W * S), int(H * S)
    img = np.zeros((h, w, 3), np.uint8)
    if fr is None:
        return img
    if tela == "cheia":
        c = fonte.cheia; roi = fr[c["y0"]:c["y0"] + c["h"], c["x0"]:c["x0"] + c["l"]]
        img[:] = nitidez(cv2.resize(roi, (w, h), interpolation=cv2.INTER_LANCZOS4))
    else:
        x0, y0, l, hh = fonte.dividida(ts); roi = fr[y0:y0 + hh, x0:x0 + l]
        y = int(860 * S); img[y:] = nitidez(cv2.resize(roi, (w, h - y), interpolation=cv2.INTER_LANCZOS4))
    return img


# ---------------------------------------------------------------- passe riso na camada gráfica
class Riso:
    def __init__(self, S, ligado=True):
        self.on = ligado; r = np.random.default_rng(11); h, w = int(H * S), int(W * S)
        self.ruido = [cv2.GaussianBlur(r.normal(0, 1, (h, w)).astype(np.float32), (0, 0), 0.8) for _ in range(6)]
        self.k = 0; self.d = max(1, int(round(3 * S)))

    def __call__(self, ov):
        if not self.on:
            return ov
        rgb = ov[..., :3].astype(np.float32); k = (self.k // 2) % 6; self.k += 1
        n = np.clip(self.ruido[k] * 0.22 + 0.05, 0, 0.45)[..., None]
        tinta = np.clip(np.abs(rgb - PAPEL).sum(2, keepdims=True) / 200, 0, 1)
        rgb = rgb + (PAPEL - rgb) * n * tinta                        # tinta falhada no chapado
        r0 = rgb[..., 0].copy(); d = self.d; rgb[d:, d:, 0] = r0[:-d, :-d]   # placa fora de registro
        rgb = rgb + (self.ruido[(k + 3) % 6] * 4)[..., None] * (1 - tinta)    # fibra do papel
        ov[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
        return ov


def compor(base, png, riso):
    ov = np.array(Image.open(io.BytesIO(base64.b64decode(png.split(",")[1]))).convert("RGBA"))
    ov = riso(ov); a = ov[..., 3:4].astype(np.float32) / 255
    return (base * (1 - a) + ov[..., :3] * a).astype(np.uint8)


# ---------------------------------------------------------------- som
def som(prj, saida):
    sr = 48000; partes = []; f = int(0.012 * sr); vozes = {}
    for b in prj.blocos:
        n = int(round(b["n"] / FPS * sr))
        if b["tipo"] == "trecho":
            if b["take"] not in vozes:
                with wave.open(str(prj.P / "som" / f"{b['take']}.voz.wav")) as w:
                    assert w.getframerate() == sr and w.getnchannels() == 1
                    vozes[b["take"]] = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
            v = vozes[b["take"]]; s = v[int(b["de"] * sr): int(b["de"] * sr) + n].copy(); s = np.pad(s, (0, n - len(s)))
            r = np.linspace(0, 1, f); s[:f] *= r; s[-f:] *= r[::-1]
        else:
            s = np.zeros(n, np.float32)
        partes.append(s)
    mix = np.concatenate(partes)
    rng = np.random.default_rng(3); tt = np.arange(int(0.22 * sr)) / sr
    fx = {"carimbo": (np.sin(2 * np.pi * 70 * tt) * np.exp(-tt * 28) * .5 + rng.normal(0, 1, len(tt)) * np.exp(-tt * 90) * .18).astype(np.float32),
          "tique": (rng.normal(0, 1, 600) * np.exp(-np.arange(600) / 60) * .2).astype(np.float32)}
    nz = rng.normal(0, 1, int(0.3 * sr)).astype(np.float32); fx["papel"] = (np.convolve(nz, np.ones(12) / 12, "same") * np.hanning(len(nz)) * .15).astype(np.float32)
    for k, t in prj.eventos_som():
        i = int(max(0, t) * sr); sig = fx[k] * 0.55; mix[i:i + len(sig)] += sig[:max(0, len(mix) - i)]
    with wave.open(str(saida), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())


def srt(prj, arq):
    def ts(x):
        ms = int(round(x * 1000)); return f"{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}"
    linhas = []
    for i, c in enumerate(prj.caps):
        linhas.append(f"{i+1}\n{ts(c[0][0])} --> {ts(c[-1])}\n{' '.join(w[2] for w in c[:-1])}\n")
    arq.write_text("\n".join(linhas))


# ---------------------------------------------------------------- página
class Pagina:
    def __init__(self, prj, S):
        from playwright.sync_api import sync_playwright
        self.pw = sync_playwright().start()
        self.b = self.pw.chromium.launch(args=["--allow-file-access-from-files"])
        self.pg = self.b.new_page(viewport=dict(width=int(W * S) + 2, height=int(H * S) + 2))
        self.pg.goto((prj.P / "motor.html").as_uri())
        self.pg.evaluate("d=>iniciar(d)", prj.dados_pagina(S))
        for bi, b in enumerate(prj.blocos):                   # aquecimento: fontes e imagens prontas antes do 1º quadro
            self.pg.evaluate(f"quadro({b['t0'] + .5},{bi},.5)")

    def quadro(self, t, bi, lt):
        return self.pg.evaluate(f"quadro({t:.4f},{bi},{lt:.4f})")

    def fechar(self):
        self.b.close(); self.pw.stop()


def estilo_riso(prj):
    try:
        return json.loads((prj.P / "estilo" / "estilo.json").read_text()).get("motor", {}).get("riso", True)
    except Exception:
        return True


def renderizar(prj, S, saida, crf, preset):
    som(prj, prj.P / "out" / "mix.wav")
    pg = Pagina(prj, S); riso = Riso(S, estilo_riso(prj)); w, h = int(W * S), int(H * S)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
                            "-i", str(prj.P / "out" / "mix.wav"), "-af", "loudnorm=I=-14:TP=-1.5:LRA=9", "-c:v", "libx264", "-preset", preset,
                            "-crf", str(crf), "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart",
                            "-shortest", str(saida)], stdin=subprocess.PIPE)
    fontes = {}; feito = 0; total = sum(b["n"] for b in prj.blocos)
    vazio = np.zeros((h, w, 3), np.uint8)
    for bi, b in enumerate(prj.blocos):
        if b["tipo"] == "trecho":
            fo = fontes.setdefault(b["take"], Fonte(prj, b["take"]))
            for i, fr in enumerate(fo.ler(b["de"], b["n"])):
                base = base_trecho(fo, fr, b["tela"], b["de"] + i / FPS, S)
                enc.stdin.write(compor(base, pg.quadro(b["t0"] + i / FPS, bi, i / FPS), riso).tobytes())
        else:
            for i in range(b["n"]):
                enc.stdin.write(compor(vazio, pg.quadro(b["t0"] + i / FPS, bi, i / FPS), riso).tobytes())
        feito += b["n"]; print(f"{feito}/{total} quadros", flush=True)
    enc.stdin.close(); enc.wait(); pg.fechar()
    if enc.returncode:
        raise SystemExit("ffmpeg falhou ao gravar o vídeo")


def quadros(prj, tempos, S=0.5):
    pg = Pagina(prj, S); riso = Riso(S, estilo_riso(prj)); fontes = {}; out = []
    (prj.P / "stills").mkdir(exist_ok=True)
    for t in tempos:
        bi = next((k for k, b in enumerate(prj.blocos) if b["t0"] <= t < b["t0"] + b["n"] / FPS), len(prj.blocos) - 1)
        b = prj.blocos[bi]; lt = t - b["t0"]
        if b["tipo"] == "trecho":
            fo = fontes.setdefault(b["take"], Fonte(prj, b["take"]))
            fr = next(fo.ler(b["de"] + lt, 1)); base = base_trecho(fo, fr, b["tela"], b["de"] + lt, S)
        else:
            base = np.zeros((int(H * S), int(W * S), 3), np.uint8)
        img = compor(base, pg.quadro(t, bi, lt), riso)
        f = prj.P / "stills" / f"q_{t:06.2f}.jpg"; Image.fromarray(img).save(f, quality=86); out.append(f)
    pg.fechar()
    ims = [Image.open(f).resize((270, 480)) for f in out]
    cols = min(6, len(ims)); rows = math.ceil(len(ims) / cols)
    folha = Image.new("RGB", (270 * cols, 480 * rows), (30, 30, 30))
    for k, im in enumerate(ims):
        folha.paste(im, ((k % cols) * 270, (k // cols) * 480))
    folha.save(prj.P / "stills" / "folha.jpg", quality=85)
    return out


def tempos_auto(prj):
    ts = []
    for b in prj.blocos:
        ts.append(b["t0"] + min(b["n"] / FPS - 0.1, max(0.6, b["n"] / FPS * 0.6)))
    for c in prj.cenas.values():
        ts.append(c["t1"] - 0.3)
    return sorted(set(round(t, 2) for t in ts))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("projeto")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--previa", action="store_true")
    g.add_argument("--final", metavar="NOME")
    g.add_argument("--quadros", metavar="T1,T2|auto")
    a = ap.parse_args()
    prj = Projeto(a.projeto)
    if prj.erros:
        print("O roteiro de edição tem erros:\n- " + "\n- ".join(prj.erros)); sys.exit(2)
    (prj.P / "out").mkdir(exist_ok=True)
    if a.quadros:
        ts = tempos_auto(prj) if a.quadros == "auto" else [float(x) for x in a.quadros.split(",")]
        fs = quadros(prj, ts); print(json.dumps({"quadros": [str(f.relative_to(prj.P)) for f in fs], "folha": "stills/folha.jpg"}))
    elif a.previa:
        renderizar(prj, 0.5, prj.P / "out" / "previa.mp4", 24, "veryfast"); print(json.dumps({"previa": "out/previa.mp4", "dur": round(prj.total, 2)}))
    else:
        E = prj.P / "entrega"; E.mkdir(exist_ok=True)
        nome, v = a.final, 1                      # nunca sobrescreve uma entrega: nome-v2, nome-v3…
        while (E / f"{nome}.mp4").exists():
            v += 1; nome = f"{a.final}-v{v}"
        renderizar(prj, 1.0, E / f"{nome}.mp4", 23, "medium"); srt(prj, E / f"{nome}.srt")
        quadros(prj, [min(1.5, prj.total / 2)], S=1.0)[0].replace(E / f"capa{'' if v == 1 else f'-v{v}'}.jpg")
        print(json.dumps({"final": f"entrega/{nome}.mp4", "dur": round(prj.total, 2)}))


if __name__ == "__main__":
    main()
