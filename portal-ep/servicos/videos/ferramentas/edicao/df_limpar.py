#!/usr/bin/env python3
"""df_limpar.py: tira o ruído de fundo de uma fala com o DeepFilterNet 3.

  <python do ambiente do DeepFilterNet> df_limpar.py entrada.wav saida.wav [atenuacao_db]

entrada: WAV mono 48 kHz. atenuacao_db limita quanto o ruído pode ser abaixado (18 é o equilíbrio que funcionou
no piloto: ruído bem menor sem deformar as palavras; sem limite, o fundo some mas a fala começa a "embolar").
"""
import sys
import numpy as np, soundfile as sf, torch
from df.enhance import init_df, enhance

ent, sai = sys.argv[1], sys.argv[2]
lim = float(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] not in ("", "0", "none") else None
x, sr = sf.read(ent, dtype="float32")
if x.ndim > 1:
    x = x.mean(1)
assert sr == 48000, "o DeepFilterNet espera 48 kHz"
modelo, estado, _ = init_df(log_level="ERROR")
y = enhance(modelo, estado, torch.from_numpy(np.ascontiguousarray(x))[None], atten_lim_db=lim)
sf.write(sai, y.squeeze().numpy(), sr)
print("ok")
