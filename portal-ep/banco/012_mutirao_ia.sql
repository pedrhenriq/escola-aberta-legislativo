-- 012_mutirao_ia.sql · registro do assistente de IA (opcional)
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: mutirao/ia/ia-tabela.sql


-- ======================================================================
-- origem: legado/mutirao/ia/ia-tabela.sql
-- ======================================================================
-- Mutirão · registro de uso da IA dentro do Mutirão
-- Rode uma vez no SQL Editor do projeto credenciamento-ep.
-- A tabela fica fechada: ninguém lê nem grava pela página; só a função mutirao-ia (no servidor).
create table if not exists public.mutirao_ia_log (
  id      bigserial primary key,
  user_id uuid not null,
  email   text,
  at      timestamptz not null default now(),
  in_tok  integer default 0,
  out_tok integer default 0,
  ok      boolean default true,
  modelo  text
);
alter table public.mutirao_ia_log enable row level security;
create index if not exists mutirao_ia_log_user_at on public.mutirao_ia_log (user_id, at desc);
create index if not exists mutirao_ia_log_at on public.mutirao_ia_log (at desc);

