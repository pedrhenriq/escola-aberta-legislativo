#!/usr/bin/env python3
"""Narração local com Piper. Gera uma frase por vez, mede a duração de cada uma e devolve
narracao.wav (22.05 kHz mono) + narracao.json com os tempos [inicio, fim, texto] de cada frase."""
import json, os, subprocess, sys, wave, io
AQUI=os.path.dirname(os.path.abspath(__file__))
PAUSA=0.55  # segundos entre frases
# Vozes em ordem de preferência: o script usa a melhor que estiver na pasta voz/
VOZES=[('pt_BR-faber-medium.onnx','pt_BR-faber-medium.onnx.json'),('pt-br-edresson-low.onnx','pt-br-edresson-low.onnx.json')]

def voz_disponivel():
    for m,c in VOZES:
        mp,cp=os.path.join(AQUI,'voz',m),os.path.join(AQUI,'voz',c)
        if os.path.exists(mp) and os.path.exists(cp): return mp,cp,m
    sys.exit('Nenhuma voz encontrada em _motor/voz/. Veja LEIA-ME.md.')

def sintetiza(frase,modelo,cfg,velocidade=1.0):
    r=subprocess.run([sys.executable,'-m','piper','-m',modelo,'-c',cfg,'--length-scale',str(1/velocidade),'-f','-'],input=frase.encode(),capture_output=True)
    if r.returncode!=0: sys.exit(r.stderr.decode()[-800:])
    return r.stdout

def main(pasta):
    spec=json.load(open(os.path.join(pasta,'spec.json')))
    frases=[f for f in spec.get('audio',{}).get('narracao',[]) if f.strip()]
    if not frases: print('Sem narração na spec; nada a fazer.'); return
    modelo,cfg,nome=voz_disponivel()
    vel={'calmo':0.92,'normal':1.0,'rapido':1.08}.get(spec.get('ritmo','normal'),1.0)
    partes=[];tempos=[];t=0.0;params=None
    for f in frases:
        w=wave.open(io.BytesIO(sintetiza(f,modelo,cfg,vel)))
        params=w.getparams();fr=w.readframes(w.getnframes());d=w.getnframes()/w.getframerate()
        partes.append(fr);tempos.append([round(t,2),round(t+d,2),f]);t+=d
        partes.append(b'\x00'*int(PAUSA*w.getframerate())*w.getsampwidth()*w.getnchannels());t+=PAUSA
    out=wave.open(os.path.join(pasta,'narracao.wav'),'wb');out.setparams(params)
    for p in partes: out.writeframes(p)
    out.close()
    json.dump({'voz':nome,'duracao':round(t,2),'frases':tempos},open(os.path.join(pasta,'narracao.json'),'w'),ensure_ascii=False,indent=1)
    print(f'narracao.wav: {t:.1f}s, voz {nome}, {len(frases)} frases')

if __name__=='__main__': main(sys.argv[1])
