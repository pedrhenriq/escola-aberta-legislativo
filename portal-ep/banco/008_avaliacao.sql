-- 008_avaliacao.sql · formulário de avaliação
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: participantes/avaliacao.sql


-- ======================================================================
-- origem: legado/participantes/avaliacao.sql
-- ======================================================================
-- Avaliação das atividades da Escola do Parlamento (portal de participantes) — 20/11/2026
-- Rode no SQL Editor do Supabase (projeto credenciamento-ep), depois do participantes.sql. Pode rodar de novo sem perder dados.
-- Formulário padronizado, aberto por um link próprio de cada atividade (/avaliacao/?f=CÓDIGO), sem login.
-- As respostas são anônimas; o e-mail é opcional. O banco guarda só texto.

create table if not exists public.aval_formularios (
  evento_id text primary key references public.part_eventos(id) on delete cascade,
  codigo text unique not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  titulo text,                         -- nome da atividade como aparece no formulário
  modelo text not null default 'padrao-2026',
  extras jsonb not null default '[]',  -- até 3 perguntas próprias: [{"k":"x1","texto":"...","tipo":"escala"|"texto"}]
  aberto boolean not null default true,
  fecha_em date,                       -- vazio = fica aberto até alguém fechar
  criado_por text, criado_em timestamptz default now(), atualizado_em timestamptz default now()
);

create table if not exists public.aval_respostas (
  id uuid primary key default gen_random_uuid(),
  evento_id text not null references public.aval_formularios(evento_id) on delete cascade,
  respostas jsonb not null,
  email text,
  em timestamptz default now()
);
create index if not exists aval_respostas_evento on public.aval_respostas(evento_id);

alter table public.aval_formularios enable row level security;
alter table public.aval_respostas enable row level security;
drop policy if exists aval_form_membros on public.aval_formularios;
create policy aval_form_membros on public.aval_formularios for all to authenticated using (public.mutirao_is_member()) with check (public.mutirao_is_member());
drop policy if exists aval_resp_ler on public.aval_respostas;
create policy aval_resp_ler on public.aval_respostas for select to authenticated using (public.mutirao_is_member());
grant select, insert, update, delete on public.aval_formularios to authenticated;
grant select on public.aval_respostas to authenticated;

-- Página pública: dados do formulário (só se estiver aberto)
create or replace function public.aval_formulario(p_codigo text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('titulo', coalesce(f.titulo, e.nome), 'data', e.inicio, 'modelo', f.modelo, 'extras', f.extras,
         'aberto', f.aberto and (f.fecha_em is null or f.fecha_em >= (now() at time zone 'America/Sao_Paulo')::date))
  from public.aval_formularios f join public.part_eventos e on e.id = f.evento_id
  where f.codigo = upper(trim(p_codigo))
$$;

-- Página pública: grava uma resposta
create or replace function public.aval_responder(p_codigo text, p_respostas jsonb, p_email text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare f public.aval_formularios; e text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  select * into f from public.aval_formularios where codigo = upper(trim(p_codigo));
  if not found or not f.aberto or (f.fecha_em is not null and f.fecha_em < (now() at time zone 'America/Sao_Paulo')::date) then return false; end if;
  if jsonb_typeof(p_respostas) <> 'object' or length(p_respostas::text) > 8000 then return false; end if;
  if e is not null and (e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 200) then e := null; end if;
  insert into public.aval_respostas(evento_id, respostas, email) values (f.evento_id, p_respostas, e);
  return true;
end $$;
revoke all on function public.aval_formulario(text) from public;
revoke all on function public.aval_responder(text, jsonb, text) from public;
grant execute on function public.aval_formulario(text) to anon, authenticated;
grant execute on function public.aval_responder(text, jsonb, text) to anon, authenticated;

