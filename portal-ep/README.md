# Portal de Serviços da Escola do Parlamento

Solução integrada de serviços internos da Escola do Parlamento (Câmara Municipal de São Paulo).
**Antes de qualquer coisa, leia [`AGENTS.md`](AGENTS.md).**

| Pasta | Módulo |
|---|---|
| `portal/` | Site estático (Netlify): Mutirão, participantes, certificados, mailing, Designer, credenciamento, vídeos |
| `banco/` | Banco único (Supabase). `legado/` guarda os SQL antigos até virarem migrações numeradas |
| `servicos/participantes/` | Ponte Sympla → banco (roda na VM da Oracle) |
| `servicos/videos/` | Motor único de vídeos e operador |
| `servicos/diario-oficial/` | Rotina do Diário Oficial da Câmara |
| `design/` | Ferramentas de design (EP-animacao: peças curtas sem IA) |
| `infra/` | Ferramentas de instalação, backup e manutenção |

Documentação viva: `ESTADO.md`, `TAREFAS.md`, `ARQUITETURA.md`, `DECISOES.md`, `DIARIO.md`.
