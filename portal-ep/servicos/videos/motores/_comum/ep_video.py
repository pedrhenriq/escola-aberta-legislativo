#!/usr/bin/env python3
"""ep_video.py — um comando por etapa, saída curta. Vale para todos os motores (motores/<estilo>/).

  python3 ep_video.py rascunho <projeto> [--motor riso-dossie] [--voz-final]
        voz local (Piper, grátis) + vídeo 360×640 a 12 qps com cena e tempo queimados → out/rascunho.mp4 + out/folha.jpg
        --voz-final: usa voz/cena_<n>.mp3 (ElevenLabs) em vez do Piper, para aprovar a voz sem renderizar em alta
  python3 ep_video.py final <projeto>        voz de voz/cena_<n>.mp3 se houver → out/final.mp4 1080×1920 30 qps
  python3 ep_video.py quadros <projeto> 3 12.5 ...   quadros soltos pequenos (360×640) em out/q_<t>.jpg
  python3 ep_video.py amostra <projeto> bastidores caderno ...   25 s de voz + trilha por sonoridade

O <projeto> tem roteiro.json (e, depois, voz/ e assets/parceiros/). O motor do estilo é ligado na pasta; nada é
programado por vídeo. O motor vem de --motor, da variável MOTOR ou do campo "motor" do roteiro.json.
Identidade comum (assinatura, volumes): _comum/identidade.json.
Variáveis: LIB (biblioteca Lemo-Opuscar, padrão ~/lemo-opuscar), PIPER_VOZ (modelo .onnx).
"""
import hashlib, json, os, subprocess, sys, wave
from pathlib import Path

COMUM = Path(__file__).resolve().parent
MOTORES = COMUM.parent


def achar_motor():
    if '--motor' in sys.argv:
        return MOTORES / sys.argv[sys.argv.index('--motor') + 1]
    if os.environ.get('MOTOR'):
        return Path(os.environ['MOTOR'])
    r = json.loads((Path(sys.argv[2]) / 'roteiro.json').read_text())
    if r.get('motor'):
        return MOTORES / r['motor']
    sys.exit('diga qual motor: --motor <pasta em motores/> ou "motor" no roteiro.json')


MOTOR = achar_motor() if len(sys.argv) >= 3 else MOTORES / 'riso-dossie'
ID = json.loads((COMUM / 'identidade.json').read_text()) if (COMUM / 'identidade.json').exists() else {}
SOM_ID = ID.get('som', {})
LIB = Path(os.environ.get('LIB', Path.home() / 'lemo-opuscar'))
PIPER = os.environ.get('PIPER_VOZ', str(Path.home() / 'piper' / 'pt_BR-faber-medium.onnx'))
# tempos do motor (iguais aos do motor.js): motor.json = {"inicio": [primeira, demais], "respiro": s, "fim": s, "fim_creditos": s}
MJ = json.loads((MOTOR / 'motor.json').read_text()) if (MOTOR / 'motor.json').exists() else {}
INI = MJ.get('inicio', [.4, .7]); RESPIRO = MJ.get('respiro', .7)
inicio = lambda i: INI[1] if i else INI[0]
NAO_LIGAR = {'ep_video.py', 'som.json', 'motor.json', 'MOTOR.md', 'preparar.sh', 'exemplos', '__pycache__', 'sonoridades'}


R_ATUAL = {}


def sh(*a, **k):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True, **k)
    if r.returncode:
        sys.exit(f'falhou: {a[0]} {a[1] if len(a) > 1 else ""}\n' + (r.stderr or r.stdout)[-1500:])
    return r.stdout


def dur_wav(p):
    with wave.open(str(p)) as w: return w.getnframes() / w.getframerate()


def vozes(P, cenas, final):
    """Uma faixa por cena. Cache por texto: só refaz a voz da cena cuja fala mudou."""
    V = P / 'voz'; V.mkdir(exist_ok=True); C = P / '.cache'; C.mkdir(exist_ok=True)
    out = []
    for i, c in enumerate(cenas):
        fala = (c.get('fala_tts') or c.get('fala') or '').strip()
        if not fala: out.append(None); continue
        mp3 = V / f'cena_{i + 1}.mp3'
        if final and mp3.exists():                       # voz da ElevenLabs (voz_cenas.py) ou gravada pela equipe
            wav = C / f'el_{i + 1}.wav'; sh('ffmpeg', '-y', '-loglevel', 'error', '-i', mp3, '-ac', '1', '-ar', '24000', wav)
        else:
            h = hashlib.sha1(fala.encode()).hexdigest()[:10]; wav = C / f'piper_{h}.wav'
            if not wav.exists():
                r = subprocess.run([sys.executable, '-m', 'piper', '-m', PIPER, '-f', str(wav)], input=fala.encode(), capture_output=True)
                if r.returncode: sys.exit('Piper falhou: ' + r.stderr.decode()[-800:])
        out.append(wav)
    return out


def montar_audio(P, cenas, wavs):
    tempos, t, partes = [], 0.0, []
    for i, (c, w) in enumerate(zip(cenas, wavs)):
        d = dur_wav(w) if w else None
        tempos.append(round(d, 3) if d else None)
        if w: partes.append((t + inicio(i), w))
        t += c.get('dur') or (inicio(i) + d + RESPIRO if d else max(3.5, len((c.get('fala') or '').split()) / 2.6 + 1.6))
    (P / 'tempos.json').write_text(json.dumps(tempos))
    t += MJ.get('fim', 0) + (MJ.get('fim_creditos', 0) if R_ATUAL.get('creditos') else 0)
    args, filt = [], []
    for k, (at, w) in enumerate(partes):
        args += ['-i', w]; filt.append(f'[{k}]adelay={int(at * 1000)}|{int(at * 1000)}[a{k}]')
    mix = ''.join(f'[a{k}]' for k in range(len(partes)))
    filt.append(f'{mix}amix=inputs={len(partes)}:normalize=0,apad=whole_dur={t:.3f}[m]')
    sh('ffmpeg', '-y', '-loglevel', 'error', *args, '-filter_complex', ';'.join(filt), '-map', '[m]', '-ar', '48000', P / 'out' / 'voz_linha.wav')
    return t


def ligar_motor(P):
    for f in list(MOTOR.iterdir()) + [COMUM]:
        d = P / f.name
        if f.name in NAO_LIGAR: continue
        if d.is_symlink() and d.resolve() != f.resolve(): d.unlink()     # motor trocado ou pasta movida
        if not d.exists() and not d.is_symlink(): d.symlink_to(f)


def receita(P, nome=None):
    """Receita de trilha: a sonoridade aprovada no roteiro ("musica": {"sonoridade", "ajustes"}), senão o som.json do motor."""
    mus = R_ATUAL.get('musica') or {}
    nome = nome or mus.get('sonoridade')
    if not nome:
        r = json.loads((MOTOR / 'som.json').read_text())
    else:
        for d in (MOTOR / 'sonoridades', MOTORES / 'sonoridades'):
            if (d / f'{nome}.json').exists():
                r = json.loads((d / f'{nome}.json').read_text()); r.update(mus.get('ajustes') or {}); break
        else:
            sys.exit(f'sonoridade "{nome}" não encontrada em sonoridades/')
    # identidade comum: música abaixo da voz e volume dos efeitos valem para todos os estilos
    if 'musica_db_abaixo_da_voz' in SOM_ID and 'musica_db_abaixo_da_voz' not in (mus.get('ajustes') or {}):
        r['musica_db_abaixo_da_voz'] = max(r.get('musica_db_abaixo_da_voz', 13), SOM_ID['musica_db_abaixo_da_voz'])
    k = SOM_ID.get('efeitos_ganho', 1)
    base = {"folha": .55, "marca": 1, "caneta": 1, "carimbo": 1, "digitar": 1, "tique": 1}
    r['efeitos'] = {n: round(v * k, 3) for n, v in dict(base, **(r.get('efeitos') or {})).items()}
    (P / '.som.json').write_text(json.dumps(r)); return P / '.som.json'


def som(P, dur, node, nome=None):
    """Efeitos e trilha locais (trilha.py da escola) a partir dos eventos do motor, com a receita escolhida."""
    node('events.mjs', '--out', P / 'out' / 'ev.json')
    ev = json.loads((P / 'out' / 'ev.json').read_text())
    falas = [e for e in ev['ev'] if e['type'] == 'fala']
    (P / 'eventos.json').write_text(json.dumps({'dur': ev['dur'], 'eventos': [e for e in ev['ev'] if e['type'] != 'fala']}))
    (P / 'cues.json').write_text(json.dumps([{'t0': e['t'], 't1': e['t'] + e['d'], 'txt': e.get('txt', '')} for e in falas]))
    sh('ffmpeg', '-y', '-loglevel', 'error', '-i', P / 'out' / 'voz_linha.wav', '-b:a', '192k', P / 'voz.mp3')
    sh(sys.executable, COMUM / 'trilha.py', P, '--som', receita(P, nome), '--inicio', '0', '--lib', LIB)
    return P / 'out' / 'mix.wav'


def folha(video, dest):
    dur = float(sh('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video))
    sh('ffmpeg', '-y', '-loglevel', 'error', '-i', video, '-vf', f'fps=8/{dur:.2f},scale=180:-2,tile=4x2', '-frames:v', '1', '-q:v', '5', dest)


def main():
    if len(sys.argv) < 3: sys.exit(__doc__)
    modo, P = sys.argv[1], Path(sys.argv[2]).resolve()
    global R_ATUAL
    R = R_ATUAL = json.loads((P / 'roteiro.json').read_text()); cenas = R['cenas']
    (P / 'out').mkdir(exist_ok=True); ligar_motor(P)
    node = lambda tool, *a: sh('node', LIB / 'core/render' / tool, P, *a, cwd=LIB)
    if modo == 'quadros':
        node('still.mjs', *sys.argv[3:], '--size', '360x640', '--q', 'rascunho=1', '--out', P / 'out', '--prefix', 'q_')
        print('quadros em', P / 'out'); return
    if modo == 'amostra':                                   # 25 s de voz + trilha, para aprovar a sonoridade antes do rascunho
        nomes = sys.argv[3:] or [None]
        dur = montar_audio(P, cenas, vozes(P, cenas, False))
        for nome in nomes:
            mix = som(P, dur, node, nome); dest = P / 'out' / f'amostra-{nome or "padrao"}.mp3'
            sh('ffmpeg', '-y', '-loglevel', 'error', '-i', mix, '-t', '25', '-af', 'afade=t=out:st=23:d=2', '-b:a', '160k', dest)
            print('amostra:', dest.name)
        return
    final = modo == 'final'
    dur = montar_audio(P, cenas, vozes(P, cenas, final or '--voz-final' in sys.argv))
    size, fps, q = ('1080x1920', 30, 'x=1') if final else ('360x640', 12, 'rascunho=1')
    bruto = P / 'out' / ('_final_bruto.mp4' if final else '_rascunho_bruto.mp4')
    node('video.mjs', '--size', size, '--fps', fps, '--workers', os.environ.get('WORKERS', '3'), '--q', q, '--out', bruto)
    dest = P / 'out' / ('final.mp4' if final else 'rascunho.mp4')
    crf = '26' if final else '30'                          # 26: ~0,8 MB/s em 1080p com o grão; acima de 45 MB o operador manda uma cópia leve
    audio = P / 'out' / 'voz_linha.wav' if '--sem-trilha' in sys.argv else som(P, dur, node)
    lufs, pico = SOM_ID.get('volume_final_lufs', -14), SOM_ID.get('pico_maximo_db', -1.2)
    sh('ffmpeg', '-y', '-loglevel', 'error', '-i', bruto, '-i', audio, '-map', '0:v', '-map', '1:a', '-af', f'loudnorm=I={lufs}:TP={pico}:LRA=11',
       '-c:v', 'libx264', '-preset', 'medium' if final else 'veryfast', '-crf', crf, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k' if not final else '192k',
       '-ar', '48000', '-movflags', '+faststart', '-shortest', dest)
    bruto.unlink()
    folha(dest, P / 'out' / 'folha.jpg')
    mb = dest.stat().st_size / 1e6
    print(f'{modo}: {dest.name} · {dur:.1f} s · {len(cenas)} cenas · {mb:.1f} MB · folha: out/folha.jpg')


if __name__ == '__main__':
    main()
