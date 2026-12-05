# Arquitetura

Duas partes: **alvo** (para onde vamos) e **atual** (o que existe nas pastas antigas, só como referência).
Detalhe completo da parte atual: doc "Mapa dos sistemas da Escola do Parlamento" (claude.ai/artifact/C7wyePdkQRWkfCYKe9Ko5x).

## Alvo

```
GitHub da Escola (repositório privado: código, banco, docs)
   │ publica                         │ instala
   ▼                                 ▼
Portal 2.0 (Netlify gratuito) ◄──► Supabase único ◄──► VM da Oracle (gratuita)
 Mutirão, Participantes,          login único,          ponte de participantes (Sympla)
 Certificados, Mailing/Designer,  migrações numeradas   Diário Oficial (agendado, diário)
 Credenciamento, Pedidos de vídeo                       operador de vídeos (Claude Code)
                                                        backup diário do banco
                                          Mac do responsável: só o que não couber na VM
Externos: Sympla, SharePoint/OneDrive, ElevenLabs, Asana (só carga inicial)
```

Princípios:
- Um módulo = uma pasta do repositório, com o seu próprio LEIA-ME. Módulos podem virar forks para parceiros.
- O **Mutirão é o centro**: os outros módulos pedem aprovação e gravam histórico nas iniciativas dele.
- Um banco, um login. Nenhum módulo tem banco ou código de acesso próprio.
- Trabalho de fundo roda na VM, não em computador pessoal.
- Só planos gratuitos. Chaves secretas só no `.env` da VM e no painel do Netlify/Supabase.
- Páginas do portal são HTML/JS estáticos, sem etapa de build.

### Módulos

| Módulo | Pasta no repositório | Função |
|---|---|---|
| Portal | `portal/` | Páginas do site (uma subpasta por serviço) e núcleo comum `ep-core.js` |
| Banco | `banco/` | Migrações SQL numeradas e reexecutáveis |
| Participantes | `servicos/participantes/` | Ponte Sympla → banco, limpeza, perfis, fila de edições do portal |
| Vídeos | `servicos/videos/` | Motor único: estilos, agentes, ferramentas, operador, peças curtas |
| Diário Oficial | `servicos/diario-oficial/` | Rotina que separa o que a Câmara publicou e grava no Mutirão |
| Design | `design/` | Ferramentas de design: EP-animacao (peças curtas); evolui junto com o Designer EP |
| Infra | `infra/oracle/` | Serviços agendados (systemd/cron), backup, instalação da VM |

## Atual (referência, pastas em `CEE/`)

| Pasta | O que é | Destino |
|---|---|---|
| `portal EP/` | Portal 1.0 no ar (homologação) | arquivar após 2.0 no ar |
| `portal EP 2.0/` | Cópia dev do portal unificado | base do `portal/` |
| `EP-crm/` | Ponte Sympla + Chatwoot | ponte vai para `servicos/participantes/`; Chatwoot arquivado |
| `videos-ep/` | Motor de vídeos (versão mais nova) | base do `servicos/videos/` |
| `videos-ep-operador/`, `kit-videos-claude/` | Cópias do motor (divergentes) | arquivar; refazer a partir do repositório |
| `EP-animacao/` | Peças curtas sem IA | mantido: `design/ep-animacao/` |
| `motion-film-pipeline/` | Complementos 3D/ritmo/legendas | avaliar junto com vídeos |
| `portal EP/diario-camara/` | Rotina do Diário Oficial | base do `servicos/diario-oficial/` |
| `Wiki/` | Conhecimento institucional (Obsidian) | continua; a parte técnica passa a apontar para cá |

Bancos atuais (ambos gratuitos, serão substituídos): `credenciamento-ep` (legacy-project, Mutirão e demais) e "projeto da EP" (legacy-videos-project, vídeos e debriefing do PJ).
