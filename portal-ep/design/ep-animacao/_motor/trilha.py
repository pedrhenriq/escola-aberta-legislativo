#!/usr/bin/env python3
"""Trilha de fundo gerada localmente, sem download: composição procedural (acordes em pad + arpejo suave),
determinística pela semente = código da campanha. Não é IA generativa; é a opção que roda hoje sem instalar nada.
Para o MusicGen (IA, local no macOS), veja instalar-musicgen-mac.command."""
import json, os, sys, wave, numpy as np
SR=44100
PROG={'institucional':[[0,4,7,11],[5,9,12,16],[2,5,9,12],[7,11,14,17]],   # Imaj7 IVmaj7 ii7 V (relativo)
      'leve':[[0,4,7],[7,11,14],[9,12,16],[5,9,12]],
      'serio':[[0,3,7,10],[8,12,15],[5,8,12],[7,10,14]]}
def nota(semitom,base=220.0): return base*2**(semitom/12)
def env(n,a,r):
    e=np.ones(n);ai=int(a*SR);ri=int(r*SR)
    e[:ai]=np.linspace(0,1,ai);e[n-ri:]=np.linspace(1,0,ri);return e
def pad(freq,dur,gain):
    t=np.arange(int(dur*SR))/SR
    s=sum(np.sin(2*np.pi*freq*k*t+np.sin(2*np.pi*0.3*t)*0.4)/k**1.6 for k in (1,2,3,4))
    return s*env(len(t),0.9,1.2)*gain
def pluck(freq,dur,gain):
    t=np.arange(int(dur*SR))/SR
    return (np.sin(2*np.pi*freq*t)+0.35*np.sin(2*np.pi*freq*2*t))*np.exp(-t*4.5)*gain
def lowpass(x,alpha=0.08):
    y=np.empty_like(x);acc=0.0
    for i in range(len(x)): acc+=alpha*(x[i]-acc);y[i]=acc
    return y
def gera(dur,clima,semente,bpm=78):
    rng=np.random.default_rng(abs(hash(semente))%2**32)
    prog=PROG.get(clima,PROG['institucional']);base=nota(rng.integers(-5,3),220)/2
    beat=60/bpm;compasso=beat*4;n=int(dur*SR)+SR;out=np.zeros(n)
    i=0;t=0.0
    while t<dur+0.5:
        ch=prog[i%len(prog)];d=compasso
        for st in ch:
            s=pad(nota(st,base),d+0.6,0.11);k=int(t*SR);m=min(len(s),n-k)
            if m>0: out[k:k+m]+=s[:m]
        for b in range(8):
            st=ch[rng.integers(0,len(ch))]+12*(rng.integers(0,2))
            if rng.random()<0.65:
                s=pluck(nota(st,base*2),beat*1.5,0.09);k=int((t+b*beat/2)*SR);m=min(len(s),n-k)
                if m>0: out[k:k+m]+=s[:m]
        t+=d;i+=1
    out=lowpass(out[:int(dur*SR)],0.12)
    out*=env(len(out),1.0,2.0);out/=max(1e-6,np.abs(out).max());out*=0.7
    return out
def main(pasta):
    spec=json.load(open(os.path.join(pasta,'spec.json')))
    dur=float(spec.get('duracao',10))+2
    if os.path.exists(os.path.join(pasta,'narracao.json')):
        dur=max(dur,json.load(open(os.path.join(pasta,'narracao.json')))['duracao']+2.5)
    clima=spec.get('audio',{}).get('clima','institucional')
    x=gera(dur,clima,spec.get('codigo','ep'))
    w=wave.open(os.path.join(pasta,'trilha.wav'),'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR)
    w.writeframes((x*32767).astype(np.int16).tobytes());w.close();print(f'trilha.wav: {dur:.1f}s, clima {clima}')
if __name__=='__main__': main(sys.argv[1])
