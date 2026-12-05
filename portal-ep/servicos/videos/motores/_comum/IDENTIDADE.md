# Identidade e melhoria contínua dos motores

Tudo o que vale para todo vídeo fica aqui, num lugar só. Uma correção feita aqui vale para todos os vídeos seguintes, sem gastar IA. Nunca se corrige identidade dentro de um vídeo.

## Onde fica cada coisa
| O quê | Arquivo |
|---|---|
| Tamanho e espaçamento dos logos, parceiros na assinatura | `identidade.json` (`assinatura`) e `assinatura.js` |
| Volume da trilha e dos efeitos, volume final | `identidade.json` (`som`) |
| Marcas oficiais tratadas | `marcas/` (Câmara horizontal e Escola, positivo e negativo) |
| Regras de marca por escrito | `../../comum/MARCAS.md` |
| Desenho de cada estilo e os tipos de cena | `../<estilo>/motor.js` e `../<estilo>/MOTOR.md` |
| Comandos (rascunho, voz, final) | `ep_video.py`, `voz_cenas.py` |

## Como uma observação vira melhoria
1. Alguém vê um problema num rascunho ou num vídeo final (ex.: "o logo da Câmara ficou muito maior que o da Escola").
2. Se é regra de todos os vídeos: muda `identidade.json` ou `assinatura.js`. Se é de um estilo: muda o `motor.js` dele e sobe a versão no `MOTOR.md`.
3. Registra abaixo, com data e quem pediu.
4. Confere num rascunho (`ep_video.py rascunho`), que custa segundos e nenhuma IA.

Quando a IA não consegue atender um ajuste (falta um tipo de cena, um efeito), ela escreve "melhoria do motor: …" nas perguntas. Isso entra aqui como pendência.

## Registro
| Data | Mudança | Pedido por |
|---|---|---|
| 04/12/2026 | Assinatura comum a todos os motores: Escola e Câmara (horizontal) na mesma linha; parceiros acima, cada um com 70% da largura da Câmara (sem passar de 70% da altura); nome por extenso para parceiro sem logo | responsável |
| 04/12/2026 | Trilha 4 dB mais baixa sob a voz (mínimo de 17 dB abaixo) e efeitos 30% mais baixos; volume final -14 LUFS com pico -1,2 dB | responsável ("sonoplastia um pouco alta") |

## Pendências dos motores
- Logo da Prefeitura na assinatura (o pedido pode marcar; o motor ainda não desenha).
- Fundo escuro da assinatura (hoje a assinatura sai sempre sobre papel claro).
- Riso-Dossiê: cartão de foto, mapa.
