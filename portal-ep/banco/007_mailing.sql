-- 007_mailing.sql · mailing e descadastro
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: participantes/mailing.sql


-- ======================================================================
-- origem: legado/participantes/mailing.sql
-- ======================================================================
-- Mailing da Escola do Parlamento (portal de participantes) — 20/11/2026
-- Rode no SQL Editor do Supabase (projeto credenciamento-ep), depois do participantes.sql.
-- Pode rodar de novo sem perder dados.
-- O banco guarda só texto: quem recebeu, quando, o filtro usado e o título da peça. A peça (HTML e imagens) fica no SharePoint.

-- Pedidos de descadastro (página pública /descadastro/). Quem está aqui fica fora de todos os envios.
create table if not exists public.mail_descadastros (
  email text primary key,
  em timestamptz default now(),
  origem text default 'pagina',      -- 'pagina' (a pessoa pediu) ou 'equipe' (incluído pela equipe)
  observacao text
);

-- Cada envio preparado no portal
create table if not exists public.mail_envios (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,              -- título da edição
  assunto text not null,
  campanha text,                     -- código da campanha do gerador (UTM)
  filtro jsonb,                      -- filtros usados para escolher o público
  total int not null,                -- destinatários
  lote int not null,                 -- tamanho do lote (cópia oculta)
  lotes int not null,
  lotes_enviados int[] default '{}', -- lotes marcados como enviados
  tarefa text,                       -- tarefa da peça no Mutirão (aprovação)
  destinatarios text[] not null default '{}',  -- quem recebeu (registro do envio, na ordem dos lotes)
  criado_por text, criado_em timestamptz default now(),
  concluido_em timestamptz
);
alter table public.mail_envios add column if not exists destinatarios text[] not null default '{}';
create index if not exists mail_envios_data on public.mail_envios(criado_em desc);

alter table public.mail_descadastros enable row level security;
alter table public.mail_envios enable row level security;
drop policy if exists mail_desc_ler on public.mail_descadastros;
create policy mail_desc_ler on public.mail_descadastros for select to authenticated using (public.mutirao_is_member());
drop policy if exists mail_desc_escrever on public.mail_descadastros;
create policy mail_desc_escrever on public.mail_descadastros for all to authenticated using (public.mutirao_is_member()) with check (public.mutirao_is_member());
drop policy if exists mail_env_todos on public.mail_envios;
create policy mail_env_todos on public.mail_envios for all to authenticated using (public.mutirao_is_member()) with check (public.mutirao_is_member());
grant select, insert, update, delete on public.mail_descadastros, public.mail_envios to authenticated;

-- Descadastro pela página pública: só grava; não revela se o e-mail estava na base.
create or replace function public.mail_descadastrar(p_email text)
returns boolean language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email));
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 200 then return false; end if;
  insert into public.mail_descadastros(email, origem) values (e, 'pagina') on conflict (email) do nothing;
  return true;
end $$;
revoke all on function public.mail_descadastrar(text) from public;
grant execute on function public.mail_descadastrar(text) to anon, authenticated;

-- Valores existentes de cada campo de perfil, para os filtros do público
create or replace function public.mail_opcoes()
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'segmento',      (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct segmento v from part_pessoas where segmento is not null) x),
    'vinculo',       (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct vinculo v from part_pessoas where vinculo is not null) x),
    'regiao',        (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct regiao v from part_pessoas where regiao is not null) x),
    'zona',          (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct zona v from part_pessoas where zona is not null) x),
    'comportamento', (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct comportamento v from part_pessoas where comportamento is not null) x),
    'estagio',       (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct estagio v from part_pessoas where estagio is not null) x),
    'faixa_etaria',  (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct faixa_etaria v from part_pessoas where faixa_etaria is not null) x),
    'atuacao',       (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct atuacao v from part_pessoas where atuacao is not null) x),
    'cidade',        (select coalesce(jsonb_agg(v order by n desc), '[]') from (select cidade v, count(*) n from part_pessoas where cidade is not null group by 1 order by 2 desc limit 60) x)
  ) where public.mutirao_is_member()
$$;
grant execute on function public.mail_opcoes() to authenticated;

