#!/usr/bin/env python3
"""Trilha por IA, local (MusicGen small). Uso dentro do musicgen-env: python3 trilha-musicgen.py <pasta-da-campanha>
Lê duracao e audio.clima da spec; escreve trilha.wav. Primeira execução baixa o modelo (~1,5 GB)."""
import json, os, sys
from transformers import AutoProcessor, MusicgenForConditionalGeneration
import scipy.io.wavfile as wav
pasta=sys.argv[1];spec=json.load(open(os.path.join(pasta,'spec.json')))
dur=float(spec.get('duracao',10))+2
if os.path.exists(os.path.join(pasta,'narracao.json')): dur=max(dur,json.load(open(os.path.join(pasta,'narracao.json')))['duracao']+2.5)
PROMPTS={'institucional':'calm institutional background music, soft piano and warm pads, slow, no vocals, public service, optimistic',
         'leve':'light upbeat background music, acoustic guitar and gentle percussion, no vocals, friendly',
         'serio':'serious contemplative background music, strings and piano, slow, no vocals'}
p=PROMPTS.get(spec.get('audio',{}).get('clima','institucional'),PROMPTS['institucional'])
proc=AutoProcessor.from_pretrained('facebook/musicgen-small');model=MusicgenForConditionalGeneration.from_pretrained('facebook/musicgen-small')
inp=proc(text=[p],padding=True,return_tensors='pt')
tokens=int(min(dur,30)*50)   # ~50 tokens por segundo
out=model.generate(**inp,max_new_tokens=tokens,do_sample=True,guidance_scale=3)
sr=model.config.audio_encoder.sampling_rate
wav.write(os.path.join(pasta,'trilha.wav'),rate=sr,data=out[0,0].numpy());print('trilha.wav (MusicGen):',dur,'s')
