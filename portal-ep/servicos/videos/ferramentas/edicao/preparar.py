#!/usr/bin/env python3
"""preparar.py: etapa "Arquivos e som" da edição de vídeo gravado (sem IA de texto).

  python3 preparar.py <projeto> --pasta <pasta com os vídeos brutos> [--atenuacao 18] [--modelo medium]

Para cada vídeo da pasta (.mov, .mp4, .m4v):
  analise/<take>.info.json      arquivo, tamanho de tela (já girado), duração
  som/<take>.bruto.wav          som original (mono 48 kHz)
  som/<take>.voz.wav            som tratado: DeepFilterNet + equalização para voz + chiado + compressão
  som/<take>.amostra.m4a        12 s antes e depois, para o revisor ouvir
  analise/<take>.palavras.json  transcrição palavra a palavra (tempo de origem)
  analise/<take>.transcricao.md transcrição por frase, com tempo e nota de clareza
  analise/<take>.rosto.json     posição do rosto das pessoas (esquerda/direita), quadro a quadro, suavizada
  analise/<take>.contato.jpg    6 quadros do vídeo com os rostos marcados
e, no fim, analise/resumo.json com a nota de cada take e o take recomendado.

Variáveis: EDICAO_DF_PY (python do ambiente com o DeepFilterNet; padrão: este mesmo), WHISPER_MODELO.
"""
import argparse, json, os, re, subprocess, sys, wave
from pathlib import Path
import numpy as np, cv2

AQUI = Path(__file__).resolve().parent
VIDEOS = {".mov", ".mp4", ".m4v"}
CASCATA = AQUI / "modelos" / "haarcascade_frontalface_default.xml"


def sh(cmd, **kw):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if r.returncode:
        raise RuntimeError(f"{Path(str(cmd[0])).name} falhou: {(r.stderr or r.stdout)[-800:]}")
    return r.stdout


def info_video(arq):
    j = json.loads(sh(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", arq]))
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    w, h = int(v["width"]), int(v["height"])
    rot = 0
    for sd in v.get("side_data_list") or []:
        if "rotation" in sd:
            rot = int(float(sd["rotation"]))
    rot = int(v.get("tags", {}).get("rotate", rot) or rot)
    if abs(rot) % 180 == 90:
        w, h = h, w
    audio = [s for s in j["streams"] if s["codec_type"] == "audio" and s.get("codec_name") in ("aac", "pcm_s16le", "mp3", "opus", "alac", "pcm_s24le")]
    return {"arquivo": str(Path(arq).resolve()), "w": w, "h": h, "dur": float(j["format"]["duration"]),
            "audio_stream": int(audio[0]["index"]) if audio else None, "tamanho_mb": round(int(j["format"]["size"]) / 1048576, 1)}


def ler_wav(f):
    with wave.open(str(f)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        return x, w.getframerate()


def niveis(x, sr):
    fr = x[: len(x) // (sr // 100) * (sr // 100)].reshape(-1, sr // 100)
    db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9)
    return float(np.percentile(db, 10)), float(np.percentile(db, 90))


def tratar_som(arq, info, S, take, aten):
    bruto, df, voz = S / f"{take}.bruto.wav", S / f"{take}.df.wav", S / f"{take}.voz.wav"
    mapa = ["-map", f"0:{info['audio_stream']}"] if info["audio_stream"] is not None else []
    sh(["ffmpeg", "-v", "error", "-y", "-i", arq, *mapa, "-vn", "-ac", "1", "-ar", "48000", bruto])
    py = os.environ.get("EDICAO_DF_PY", sys.executable)
    sh([py, AQUI / "df_limpar.py", bruto, df, str(aten)])
    sh(["ffmpeg", "-v", "error", "-y", "-i", df, "-af",
        "highpass=f=90,equalizer=f=250:t=q:w=1.2:g=-2,equalizer=f=3500:t=q:w=1.5:g=2,deesser=i=0.3,"
        "acompressor=threshold=-22dB:ratio=2.5:attack=8:release=140:makeup=3dB", "-ac", "1", "-ar", "48000", "-sample_fmt", "s16", voz])
    df.unlink(missing_ok=True)
    return bruto, voz


def transcrever(voz, modelo, prompt):
    from faster_whisper import WhisperModel
    x, sr = ler_wav(voz)
    x16 = x[:: sr // 16000] if sr % 16000 == 0 else x
    m = WhisperModel(modelo, device="cpu", compute_type="int8")
    segs, _ = m.transcribe(x16, language="pt", word_timestamps=True, initial_prompt=prompt or None, beam_size=5, vad_filter=False)
    palavras, frases = [], []
    for s in segs:
        frases.append({"de": round(s.start, 2), "ate": round(s.end, 2), "texto": s.text.strip(), "clareza": round(float(np.exp(s.avg_logprob)), 2)})
        for w in s.words:
            palavras.append([round(w.start, 2), round(w.end, 2), w.word.strip()])
    return palavras, frases


YUNET = AQUI / "modelos" / "yunet.onnx"


def rostos(arq, info, palavras=None):
    """rostos a 4 quadros/s (YuNet; Haar se o OpenCV não tiver o YuNet), separados em esquerda/direita, interpolados
    a 30 q/s e suavizados. Também mede quanto a boca de cada pessoa se mexe enquanto há fala: quem mais mexe é quem
    dá a entrevista. Caixa do rosto: cx (centro), fy (topo), fw (largura), em pixels do vídeo (já girado)."""
    from scipy.ndimage import gaussian_filter1d, median_filter
    w, h = info["w"], info["h"]
    esc = 960 / max(w, h)
    ww, hh = int(w * esc) // 2 * 2, int(h * esc) // 2 * 2
    yn = None
    if hasattr(cv2, "FaceDetectorYN") and YUNET.exists():
        try:
            yn = cv2.FaceDetectorYN.create(str(YUNET), "", (ww, hh), 0.7, 0.3, 50)
        except Exception:
            yn = None
    det = None if yn else cv2.CascadeClassifier(str(CASCATA))
    if det is not None and det.empty():
        raise RuntimeError(f"falta {CASCATA}")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", arq, "-vf", f"fps=4,scale={ww}:{hh}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                         stdout=subprocess.PIPE)
    pts = {"esquerda": [], "direita": []}; k = 0
    boca = {"esquerda": [], "direita": []}; ant = {}
    mn = int(min(ww, hh) * 0.06)
    while True:
        b = p.stdout.read(ww * hh * 3)
        if len(b) < ww * hh * 3:
            break
        im = np.frombuffer(b, np.uint8).reshape(hh, ww, 3)
        g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        caixas = []
        if yn is not None:
            _, fs = yn.detect(im)
            for f in (fs if fs is not None else []):
                x, y, fw, fh = f[:4]; mx = (f[10] + f[12]) / 2; my = (f[11] + f[13]) / 2
                caixas.append((x, y, fw, fh, mx, my))
        else:
            for (x, y, fw, fh) in det.detectMultiScale(g, 1.1, 5, minSize=(mn, mn)):
                caixas.append((x, y, fw, fh, x + fw / 2, y + fh * 0.8))
        vistos = set()
        for (x, y, fw, fh, mx, my) in sorted(caixas, key=lambda c: -c[2]):
            cx = (x + fw / 2) / esc
            lado = "esquerda" if cx < w / 2 else "direita"
            pts[lado].append((k / 4, cx, y / esc, fw / esc))
            if lado in vistos:
                continue
            vistos.add(lado)
            r = max(6, fw * 0.22)
            bb = g[int(max(0, my - r * 0.6)):int(my + r * 0.6), int(max(0, mx - r)):int(mx + r)]
            if bb.size:
                bb = cv2.resize(bb, (24, 12)).astype(np.float32)
                if lado in ant and ant[lado][0] == k - 1:
                    boca[lado].append((k / 4, float(np.abs(bb - ant[lado][1]).mean())))
                ant[lado] = (k, bb)
        k += 1
    p.wait()
    n = int(info["dur"] * 30) + 1; ts = np.arange(n) / 30
    out = {"fps": 30, "detector": "yunet" if yn is not None else "haar", "pessoas": {}, "presenca": {}}
    for lado, L in pts.items():
        if len(L) < 4:
            continue
        L = np.array(L)
        tip = np.median(L[:, 3])
        por_t = {}
        for r in L:                                          # uma detecção por instante: a de tamanho mais típico
            if r[0] not in por_t or abs(r[3] - tip) < abs(por_t[r[0]][3] - tip):
                por_t[r[0]] = r
        L = np.array([por_t[t] for t in sorted(por_t)])
        L = L[np.abs(L[:, 3] - tip) < tip * 0.35]
        if len(L) < 4:
            continue
        cx = gaussian_filter1d(median_filter(np.interp(ts, L[:, 0], L[:, 1]), 61), 30)
        fy = gaussian_filter1d(median_filter(np.interp(ts, L[:, 0], L[:, 2]), 61), 30)
        fw = gaussian_filter1d(median_filter(np.interp(ts, L[:, 0], L[:, 3]), 61), 30)
        out["pessoas"][lado] = {"cx": np.round(cx, 1).tolist(), "fy": np.round(fy, 1).tolist(), "fw": np.round(fw, 1).tolist()}
        out["presenca"][lado] = round(len(L) / max(1, k), 2)
    if palavras:
        fala = np.zeros(n, bool)
        for a0, b0, _ in palavras:
            fala[int(a0 * 30):int(b0 * 30) + 1] = True
        out["boca"] = {}
        for lado, L in boca.items():
            if len(L) > 8 and lado in out["pessoas"]:
                m = np.array(L); f = fala[np.minimum((m[:, 0] * 30).astype(int), n - 1)]
                if f.any() and (~f).any():
                    out["boca"][lado] = round(float(m[f, 1].mean() - m[~f, 1].mean()), 2)
                elif f.any():
                    out["boca"][lado] = round(float(m[f, 1].mean()) * 0.1, 2)
    return out


def contato(arq, info, rosto, saida):
    ts = np.linspace(info["dur"] * 0.1, info["dur"] * 0.9, 6)
    ims = []
    for t in ts:
        b = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", arq, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
        if len(b) != info["w"] * info["h"] * 3:
            continue
        im = np.frombuffer(b, np.uint8).reshape(info["h"], info["w"], 3).copy()
        for lado, tr in (rosto.get("pessoas") or {}).items():
            f = min(int(t * 30), len(tr["cx"]) - 1); cx, fy, fw = tr["cx"][f], tr["fy"][f], tr["fw"][f]
            cv2.rectangle(im, (int(cx - fw / 2), int(fy)), (int(cx + fw / 2), int(fy + fw)), (82, 96, 238), 6)
            cv2.putText(im, lado, (int(cx - fw / 2), int(fy) - 14), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (82, 96, 238), 4)
        cv2.putText(im, f"{t:.0f}s", (30, 70), cv2.FONT_HERSHEY_SIMPLEX, 2, (255, 255, 255), 5)
        s = 320 / max(info["w"], info["h"])
        ims.append(cv2.resize(im, (int(info["w"] * s), int(info["h"] * s))))
    if ims:
        cv2.imwrite(str(saida), np.hstack(ims), [cv2.IMWRITE_JPEG_QUALITY, 85])


def amostra(bruto, voz, frases, saida):
    """12 s da parte com mais fala: primeiro o original, depois o tratado"""
    if frases:
        melhor = max(frases, key=lambda f: (f["ate"] - f["de"]) * f["clareza"])["de"]
    else:
        melhor = 5
    a = max(0, melhor - 1)
    sh(["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.2f}", "-t", "12", "-i", bruto, "-ss", f"{a:.2f}", "-t", "12", "-i", voz,
        "-filter_complex", "[0:a]loudnorm=I=-16[a0];[1:a]loudnorm=I=-16[a1];anullsrc=r=48000:cl=mono,atrim=0:0.8[s];[a0][s][a1]concat=n=3:v=0:a=1",
        "-c:a", "aac", "-b:a", "128k", saida])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("projeto")
    ap.add_argument("--pasta", required=True)
    ap.add_argument("--atenuacao", default="18")
    ap.add_argument("--modelo", default=os.environ.get("WHISPER_MODELO", "medium"))
    ap.add_argument("--prompt", default="", help="nomes e termos que devem aparecer na transcrição")
    ap.add_argument("--so", default="", help="só estes takes (nomes sem extensão, separados por vírgula)")
    a = ap.parse_args()
    P = Path(a.projeto).resolve(); A = P / "analise"; S = P / "som"; A.mkdir(exist_ok=True); S.mkdir(exist_ok=True)
    pasta = Path(a.pasta)
    arqs = sorted(f for f in pasta.iterdir() if f.suffix.lower() in VIDEOS and not f.name.startswith(".") and "_leve" not in f.stem)
    if a.so:
        arqs = [f for f in arqs if f.stem in a.so.split(",")]
    if not arqs:
        raise SystemExit(f"nenhum vídeo em {pasta} (se a pasta está no SharePoint, confira se já sincronizou neste computador)")
    # mesmo nome com extensões diferentes (IMG_2740.MOV e IMG_2740.mp4): fica o maior (o original)
    por_nome = {}
    for f in arqs:
        if f.stem not in por_nome or f.stat().st_size > por_nome[f.stem].stat().st_size:
            por_nome[f.stem] = f
    resumo = []
    for take, arq in por_nome.items():
        print(f"== {take}", flush=True)
        info = info_video(arq)
        (A / f"{take}.info.json").write_text(json.dumps(info, indent=1, ensure_ascii=False))
        if info["audio_stream"] is None:
            print("   sem áudio; pulado"); continue
        bruto, voz = tratar_som(arq, info, S, take, a.atenuacao)
        palavras, frases = transcrever(voz, a.modelo, a.prompt)
        (A / f"{take}.palavras.json").write_text(json.dumps(palavras, ensure_ascii=False))
        (A / f"{take}.transcricao.md").write_text(f"# {take} ({info['dur']:.0f} s)\n\n" + "\n".join(
            f"- **{f['de']:6.2f}–{f['ate']:6.2f}** {'' if f['clareza'] >= .7 else '⚠ '}{f['texto']}  _(clareza {f['clareza']:.2f})_" for f in frases) + "\n")
        r = rostos(arq, info, palavras); (A / f"{take}.rosto.json").write_text(json.dumps(r))
        contato(arq, info, r, A / f"{take}.contato.jpg")
        amostra(bruto, voz, frases, S / f"{take}.amostra.m4a")
        xb, sr = ler_wav(bruto); xv, _ = ler_wav(voz)
        nb, fb = niveis(xb, sr); nv, fv = niveis(xv, sr)
        fala = sum(f["ate"] - f["de"] for f in frases)
        clareza = float(np.average([f["clareza"] for f in frases], weights=[f["ate"] - f["de"] for f in frases])) if frases else 0
        boa = sum(f["ate"] - f["de"] for f in frases if f["clareza"] >= .7)
        nota = round(10 * (0.6 * clareza + 0.25 * min(1, (fb - nb) / 25) + 0.15 * min(1, boa / 40)), 1)
        pres = r.get("presenca") or {}
        bo = r.get("boca") or {}
        if bo:
            entrevistada = max(bo, key=bo.get)                 # quem mexe a boca quando há fala
        else:
            entrevistada = max(r.get("pessoas") or {"direita": 0}, key=lambda l: pres.get(l, 0) * np.median((r["pessoas"].get(l) or {"fw": [0]})["fw"]))
        resumo.append({"take": take, "arquivo": arq.name, "dur": round(info["dur"], 1), "fala_s": round(fala, 1), "fala_boa_s": round(boa, 1),
                       "clareza": round(clareza, 2), "snr_bruto_db": round(fb - nb, 1), "snr_tratado_db": round(fv - nv, 1),
                       "pessoas": sorted((r.get("pessoas") or {}).keys()), "lado_entrevistado": entrevistada, "nota": nota})
        print(f"   nota {nota} · clareza {clareza:.2f} · fala boa {boa:.0f} s · ruído {fb-nb:.0f}→{fv-nv:.0f} dB", flush=True)
    resumo.sort(key=lambda x: -x["nota"])
    (A / "resumo.json").write_text(json.dumps({"takes": resumo, "recomendado": resumo[0]["take"] if resumo else None,
                                               "atenuacao_db": a.atenuacao}, indent=1, ensure_ascii=False))
    print(json.dumps({"recomendado": resumo[0]["take"] if resumo else None, "takes": len(resumo)}))


if __name__ == "__main__":
    main()
