-- 001_nucleo_equipe.sql · equipe, login e documentos do Mutirão
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: mutirao/banco.sql


-- ======================================================================
-- origem: legado/mutirao/banco.sql
-- ======================================================================
-- Mutirão: estrutura do banco.
-- Rode uma vez no Supabase: menu SQL Editor > New query > cole tudo > Run.
-- Pode rodar num projeto que já tem outras coisas (por exemplo, o do credenciamento):
-- todas as tabelas e funções do Mutirão começam com "mutirao_" e não mexem no resto.
-- Só entra no Mutirão quem estiver na lista mutirao_members.

-- O administrador é admin.exemplo@example.com (passo 1). Para pôr outro administrador,
-- libere o e-mail no app e depois rode: update public.mutirao_members set is_admin = true where email = '...';

-- 1. Quem pode usar o Mutirão
create table if not exists public.mutirao_members (
  email text primary key,
  name text,
  is_admin boolean not null default false,
  added_at timestamptz not null default now()
);
insert into public.mutirao_members (email, is_admin)
  values (lower('admin.exemplo@example.com'), true)
  on conflict (email) do update set is_admin = true;

create or replace function public.mutirao_my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.mutirao_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mutirao_members where email = public.mutirao_my_email())
$$;
create or replace function public.mutirao_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mutirao_members where email = public.mutirao_my_email() and is_admin)
$$;

alter table public.mutirao_members enable row level security;
drop policy if exists mutirao_members_select on public.mutirao_members;
drop policy if exists mutirao_members_admin on public.mutirao_members;
create policy mutirao_members_select on public.mutirao_members for select to authenticated using (public.mutirao_is_member());
create policy mutirao_members_admin on public.mutirao_members for all to authenticated using (public.mutirao_is_admin()) with check (public.mutirao_is_admin());

-- 2. Tabela única de dados (projetos, tarefas, comentários, avisos, atas, salas...)
create table if not exists public.mutirao_docs (
  path text primary key,
  col text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
create index if not exists mutirao_docs_col_idx      on public.mutirao_docs (col);
create index if not exists mutirao_docs_project_idx  on public.mutirao_docs (col, (data->>'projectId'));
create index if not exists mutirao_docs_parent_idx   on public.mutirao_docs (col, (data->>'parentId'));
create index if not exists mutirao_docs_assignee_idx on public.mutirao_docs (col, (data->>'assigneeKey'));
create index if not exists mutirao_docs_task_idx     on public.mutirao_docs (col, (data->>'taskId'));
create index if not exists mutirao_docs_to_idx       on public.mutirao_docs (col, (data->>'to'));
create index if not exists mutirao_docs_created_idx  on public.mutirao_docs (col, (data->>'createdAt'));
alter table public.mutirao_docs replica identity full;
alter table public.mutirao_docs enable row level security;

-- Só quem está na lista lê e escreve. As preferências de cada pessoa (data/users/<id>) são só dela.
create or replace function public.mutirao_can_touch(p_col text) returns boolean
language sql stable as $$
  select auth.uid() is not null
     and public.mutirao_is_member()
     and (p_col not like 'data/users/%' or p_col = 'data/users/' || auth.uid()::text)
$$;
drop policy if exists mutirao_docs_select on public.mutirao_docs;
drop policy if exists mutirao_docs_insert on public.mutirao_docs;
drop policy if exists mutirao_docs_update on public.mutirao_docs;
drop policy if exists mutirao_docs_delete on public.mutirao_docs;
create policy mutirao_docs_select on public.mutirao_docs for select to authenticated using (public.mutirao_can_touch(col));
create policy mutirao_docs_insert on public.mutirao_docs for insert to authenticated with check (public.mutirao_can_touch(col));
create policy mutirao_docs_update on public.mutirao_docs for update to authenticated using (public.mutirao_can_touch(col)) with check (public.mutirao_can_touch(col));
create policy mutirao_docs_delete on public.mutirao_docs for delete to authenticated using (public.mutirao_can_touch(col));

-- Atualiza só os campos enviados, sem apagar os outros
create or replace function public.mutirao_merge_doc(p_path text, p_patch jsonb) returns boolean
language plpgsql as $$
begin
  update public.mutirao_docs
     set data = data || p_patch, updated_at = now(), updated_by = auth.uid()
   where path = p_path;
  return found;
end $$;

-- 3. Pessoas da equipe (o perfil é criado no primeiro login de quem está na lista)
create table if not exists public.mutirao_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text,
  color text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.mutirao_profiles enable row level security;
drop policy if exists mutirao_profiles_select on public.mutirao_profiles;
drop policy if exists mutirao_profiles_insert_own on public.mutirao_profiles;
drop policy if exists mutirao_profiles_update_own on public.mutirao_profiles;
create policy mutirao_profiles_select on public.mutirao_profiles for select to authenticated using (public.mutirao_is_member());
create policy mutirao_profiles_insert_own on public.mutirao_profiles for insert to authenticated with check (id = auth.uid() and public.mutirao_is_member());
create policy mutirao_profiles_update_own on public.mutirao_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Quem é administrador vem sempre da lista de membros
create or replace function public.mutirao_profile_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := lower((select u.email from auth.users u where u.id = new.id));
  new.is_admin := exists (select 1 from public.mutirao_members m where m.email = new.email and m.is_admin);
  return new;
end $$;
drop trigger if exists mutirao_profiles_admin on public.mutirao_profiles;
create trigger mutirao_profiles_admin before insert or update on public.mutirao_profiles
  for each row execute function public.mutirao_profile_admin();

-- 4. Atualização em tempo real entre as pessoas
do $$ begin
  alter publication supabase_realtime add table public.mutirao_docs;
exception when duplicate_object then null; end $$;


-- ======================================================================
-- novo (2026-11-30): nome único da pergunta "é da equipe?" para todos os módulos.
-- mutirao_is_member() continua existindo, porque o site e as regras antigas usam esse nome.
-- ======================================================================
create or replace function public.ep_e_equipe() returns boolean
language sql stable security definer set search_path = public as $$ select public.mutirao_is_member() $$;
create or replace function public.ep_e_admin() returns boolean
language sql stable security definer set search_path = public as $$ select public.mutirao_is_admin() $$;
