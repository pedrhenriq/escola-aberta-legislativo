-- 003_mutirao_push.sql · alertas no celular
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: mutirao/push.sql


-- ======================================================================
-- origem: legado/mutirao/push.sql
-- ======================================================================
-- Alertas do Mutirão no celular e no computador (20/11/2026)
-- Rode no projeto credenciamento-ep, no SQL Editor. Pode rodar de novo sem perder dados.
--
-- O que este script faz:
--   1. mutirao_push      — os aparelhos em que cada pessoa ativou os alertas (só o endereço de entrega e as
--                          chaves do navegador; nenhum dado pessoal além do vínculo com a conta).
--   2. mutirao_push_log  — quais avisos já viraram alerta, para nunca mandar o mesmo duas vezes.
--   3. Um gatilho: quando um aviso novo cai na Caixa de entrada (mutirao_docs, col = 'inbox'), o banco chama
--      a função do Netlify /.netlify/functions/mutirao-push, mandando só o endereço do aviso.
--      A função relê tudo no banco com a chave secreta. Se o Netlify estiver fora do ar, o aviso continua
--      gravado normalmente na Caixa de entrada; só o alerta não sai.

create extension if not exists pg_net with schema extensions;

-- 1. aparelhos
create table if not exists public.mutirao_push (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  aparelho   text,
  criado     timestamptz not null default now(),
  ultimo_ok  timestamptz,
  falhas     int not null default 0
);
create index if not exists mutirao_push_user_idx on public.mutirao_push (user_id);
alter table public.mutirao_push enable row level security;

drop policy if exists "push: vejo os meus" on public.mutirao_push;
drop policy if exists "push: cadastro os meus" on public.mutirao_push;
drop policy if exists "push: troco os meus" on public.mutirao_push;
drop policy if exists "push: apago os meus" on public.mutirao_push;
create policy "push: vejo os meus" on public.mutirao_push for select to authenticated
  using (user_id = (select auth.uid()));
create policy "push: cadastro os meus" on public.mutirao_push for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.mutirao_is_member()));
create policy "push: troco os meus" on public.mutirao_push for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "push: apago os meus" on public.mutirao_push for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.mutirao_push to authenticated;

-- 2. registro dos enviados (só a função do Netlify, com a chave secreta, mexe aqui)
create table if not exists public.mutirao_push_log (
  path    text primary key,
  enviado timestamptz not null default now()
);
alter table public.mutirao_push_log enable row level security;
-- sem políticas: ninguém com login comum lê ou grava; a chave secreta passa por cima do RLS.

-- limpeza: registros com mais de 30 dias não servem para nada
delete from public.mutirao_push_log where enviado < now() - interval '30 days';

-- 3. gatilho
create or replace function public.mutirao_push_avisa() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.col = 'inbox' then
    begin
      perform net.http_post(
        url := 'https://escoladoparlamentosp.netlify.app/.netlify/functions/mutirao-push',
        body := jsonb_build_object('path', new.path),
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 8000);
    exception when others then
      null; -- o aviso nunca deixa de ser gravado por causa do alerta
    end;
  end if;
  return new;
end $$;

drop trigger if exists mutirao_push_avisa on public.mutirao_docs;
create trigger mutirao_push_avisa after insert on public.mutirao_docs
  for each row when (new.col = 'inbox') execute function public.mutirao_push_avisa();

-- Conferência: deve mostrar as duas tabelas e o gatilho.
select 'mutirao_push' as item, count(*)::text as total from public.mutirao_push
union all select 'mutirao_push_log', count(*)::text from public.mutirao_push_log
union all select 'gatilho', count(*)::text from pg_trigger where tgname = 'mutirao_push_avisa';

