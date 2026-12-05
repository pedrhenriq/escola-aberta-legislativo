#!/usr/bin/env python3
"""Processo completo: voz → trilha → render. Uso: pipeline.py campanhas/<codigo> [--sem-voz] [--sem-trilha | --manter-trilha]"""
import os, sys, subprocess
AQUI=os.path.dirname(os.path.abspath(__file__));pasta=sys.argv[1];a=sys.argv[2:]
def run(s): print('·',s);subprocess.run([sys.executable,os.path.join(AQUI,s),pasta],check=True)
if '--sem-voz' not in a: run('voz.py')
else: 
    for f in ('narracao.wav','narracao.json'):
        p=os.path.join(pasta,f);os.path.exists(p) and os.remove(p)
if '--manter-trilha' in a: pass            # usa a trilha.wav que já está na pasta (ex.: gerada pelo MusicGen no macOS)
elif '--sem-trilha' in a:
    if os.path.exists(os.path.join(pasta,'trilha.wav')): os.remove(os.path.join(pasta,'trilha.wav'))
else: run('trilha.py')
run('renderizar.py');print('pronto:',os.path.join(pasta,'saida'))
