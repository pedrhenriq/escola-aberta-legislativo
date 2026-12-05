# ep-motores — motores de vídeo da Escola do Parlamento (CMSP)

Cada estilo visual é um **motor**: um código feito uma vez, que desenha qualquer vídeo a partir de um `roteiro.json` com cenas de modelos prontos. O Claude escreve só o roteiro (dados), não o código: é isso que deixa o processo barato no plano Pro.

| Pasta | O que é |
|---|---|
| `_comum/` | O que vale para todos os motores: `ep_video.py` (rascunho, final), `voz_cenas.py` (ElevenLabs por cena), `assinatura.js` e `identidade.json` (logos, volumes), `marcas/`. Ver `_comum/IDENTIDADE.md`. |
| `riso-dossie/` | Riso-Dossiê (v0.2). Leia o `MOTOR.md`. |
| `riso-vozes/` | Riso-Vozes (v0.1). Leia o `MOTOR.md`. |
| `exemplos/` | Roteiros aprovados, para servir de modelo. |

## Uso
Os motores estão nesta pasta. O repositório separado de onde eles vieram não entra neste snapshot.
```sh
cd servicos/videos/motores/riso-dossie
eval "$(sh preparar.sh)"                     # instala o que falta, imprime as variáveis
python3 ep_video.py rascunho <projeto>       # 360×640, voz local, cena e tempo no topo
python3 ep_video.py final <projeto>          # 1080×1920; voz de voz/cena_<n>.mp3 se houver
```

## Regras
- Nenhum vídeo é programado à mão. Faltou um modelo de cena? Ele entra no motor, com versão e uma linha no `MOTOR.md`.
- Fontes: Bricolage Grotesque, Courier Prime e Jost (SIL OFL). Trilha e efeitos: `trilha.py`, sintetizados, sem amostras.
- `_comum/marcas/`: marcas oficiais da Câmara e da Escola, tratadas para uso nos vídeos institucionais. Seguir `comum/MARCAS.md` do videos-ep.
- Identidade (tamanho dos logos, volumes): um lugar só, `_comum/identidade.json`. Mudou lá, muda em todo vídeo.
- No portal, todo pedido num estilo com motor segue o modo enxuto (banco 015): roteiro por cenas → rascunho 360p → voz ElevenLabs → final 1080p.
- Repositório privado: contém marcas institucionais.
