# Banco único

- `legado/`: os SQL que montaram os dois bancos antigos, como estavam em 2026-11-30 (`mutirao/`, `participantes/`, `credenciamento/`, `videos/`). Só referência.
- Migrações novas: `NNN_descricao.sql`, numeradas, reexecutáveis sem perder dados, rodadas em ordem. Ver `PLANO-MIGRACOES.md` (sequência, situação e como testar).
- `teste/`: simulação do Supabase e teste de fumaça para rodar as migrações num Postgres local.
- `utilitarios/`: criar usuários e trocar senha (fora da sequência).
