# videos-ep: produção de vídeos da Escola do Parlamento

Estrutura que o "operador" (o computador que roda os vídeos) usa para atender os pedidos do portal.

```
videos-ep/
  comum/        regras que valem para todos os estilos (editorial, marcas, som, contrato da página)
  estilos/      um estilo por pasta (ver estilos/README.md); o portal lista os aprovados
  agentes/      instruções de cada etapa de IA: roteiro/, direcao-voz/, imagem/ (cada uma com AGENTS.md)
  marcas/       marcas oficiais já tratadas (Câmara, Escola, Rede Câmara, TV Câmara…)
  ferramentas/  scripts sem IA: montar_projeto, rodar_agente, preparar_logos, voz, eventos, trilha,
                capturar, previa, final, quadros, mux, listar_estilos
  projetos/     um vídeo por pasta (criada pelo portal ou à mão)
```

## Caminho de um vídeo

| # | Etapa | Comando | Aprovação |
|---|---|---|---|
| 1 | Pedido chega (briefing, estilo, parceiros, logos) | portal cria `projetos/<id>/pedido.md` | — |
| 2 | Logos de parceiros | `python3 ferramentas/preparar_logos.py projetos/<id>` | revisor aprova `parceiros/prova.jpg` |
| 3 | Roteiro e checagem de fatos (IA) | `montar_projeto.py … --etapa roteiro` e depois `rodar_agente.py …` | revisor aprova `FACTS.md` e `locucao.md` |
| 4 | Direção de voz (IA) | `--etapa direcao-voz` | revisor aprova `locucao.txt` |
| 5 | Voz (ElevenLabs, créditos do plano) | `~/lemo-opuscar/.venv/bin/python ferramentas/voz.py projetos/<id>` | revisor ouve e aprova `voz.mp3` |
| 6 | Imagem (IA) | `--etapa imagem` | — |
| 7 | Prévia com som | `sh ferramentas/previa.sh projetos/<id>` | revisor aprova ou pede ajuste (`rodar_agente.py … --ajuste "…"`) |
| 8 | Versão final | `sh ferramentas/final.sh projetos/<id> <nome>` | conferência automática em `entrega/conferencia.txt` |

## Modo enxuto (desde 04/12/2026): estilos com motor pronto

Estilos que têm motor em `motores/` (hoje Riso-Dossiê e Riso-Vozes; lista em `video_config.estilos_motor`) seguem um caminho barato. A IA escreve só dados (`roteiro.json`), nunca código; quem desenha é o motor.

| # | Etapa | Quem | Custo |
|---|---|---|---|
| 1 | Roteiro por cenas + FACTS | agente `roteiro-motor` (Sonnet) | uma rodada curta |
| 2 | Rascunho 360×640 com voz local (Piper), cena e tempo no alto | `motores/_comum/ep_video.py rascunho` | sem IA, segundos |
| 2a | Ajuste: falas editadas entram direto; pedido em texto vai para o agente `ajuste-motor`, que mexe só nas cenas citadas | Sonnet, sessão curta | |
| 3 | Voz ElevenLabs por cena + rascunho com essa voz | `voz_cenas.py` (só cenas novas ou mudadas cobram) | créditos uma vez |
| 4 | Final 1080×1920, .srt, capa, conferência | `ep_video.py final` | sem IA |

Identidade comum (logos, volumes) e o registro de melhorias: `motores/_comum/IDENTIDADE.md`.

## Motores de IA (a mesma etapa roda em qualquer um)

```
python3 ferramentas/rodar_agente.py projetos/<id> --motor opencode --modelo openai/gpt-6.1 --teto 1.10   # OpenRouter, paga por uso
python3 ferramentas/rodar_agente.py projetos/<id> --motor claude --modelo sonnet                          # assinatura Claude (Claude Code)
python3 ferramentas/rodar_agente.py projetos/<id> --motor codex                                           # assinatura ChatGPT (Codex CLI)
```

Os caminhos `claude` e `codex` ainda não foram testados.

## Edição de vídeo gravado (desde 19/11/2026)

Segundo tipo de pedido do portal: a equipe grava entrevistas ou falas e o sistema edita. Os brutos **não** sobem para o Supabase: ficam numa pasta do SharePoint (`brutos/<nome do projeto>/`), que sincroniza com o computador do operador. O vídeo final volta para o SharePoint, em `entregas/<nome do projeto>/`.

| # | Etapa | Quem | Aprovação |
|---|---|---|---|
| 1 | Pedido: pasta, estilo, enfoque, nome e cargo de quem fala | portal | — |
| 2 | Arquivos e som: limpeza do som (DeepFilterNet), transcrição palavra a palavra, rostos, nota de cada take | `ferramentas/edicao/preparar.py` | revisor escolhe o take, a pessoa e a intensidade do som |
| 3 | Roteiro de edição (IA): trechos, cenas, cartões e letreiros em `edl.json`, conferido e com quadros de controle | agente `agentes/montagem/` + `conferir_edl.py` | revisor aprova a tabela do roteiro |
| 4 | Prévia 540×960 com som | `render_edicao.py --previa` | revisor aprova ou pede ajuste (a IA muda o `edl.json`) |
| 5 | Versão final 1080×1920 + .srt + capa, copiada para o SharePoint | `render_edicao.py --final` | — |

Estilo de edição: `estilos/escola-vox-riso/` (o `MOTOR.md` dele descreve o `edl.json`; `motor.html` desenha). Nada é programado por vídeo: o agente só preenche o roteiro de edição com os modelos de cena do estilo.

Comandos à mão, num projeto (`projetos/<id>/`):
```
$EDICAO_PY ferramentas/edicao/preparar.py projetos/<id> --pasta "<SharePoint>/brutos/<projeto>"
$EDICAO_PY ferramentas/edicao/conferir_edl.py projetos/<id>
$EDICAO_PY ferramentas/edicao/render_edicao.py projetos/<id> --quadros auto | --previa | --final <nome>
```
