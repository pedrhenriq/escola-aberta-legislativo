-- 002_mutirao_seguranca.sql · lixeira, versões, autoria e regras por tipo
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: mutirao/seguranca.sql


-- ======================================================================
-- origem: legado/mutirao/seguranca.sql
-- ======================================================================
-- Mutirão: regras de acesso por tipo de registro, lixeira e histórico (20/11/2026).
-- Rode no SQL Editor do Supabase (projeto credenciamento-ep), depois do banco.sql. Pode rodar de novo sem perder dados.
--
-- O que muda:
--   1. Lixeira: tudo o que for apagado no Mutirão fica guardado 90 dias e pode ser devolvido pelo administrador
--      (menu do espaço de trabalho › Lixeira).
--   2. Histórico: as versões anteriores das configurações (meta), projetos, equipes e modelos ficam guardadas
--      (as 20 últimas de cada um), para desfazer uma alteração errada.
--   3. Autoria: quem gravou cada registro passa a ser anotado pelo próprio banco (não dá para gravar em nome de outro).
--   4. Regras por tipo de registro:
--      • avisos da caixa de entrada: só quem recebeu (ou quem mandou) vê; só quem recebeu marca como lido ou arquiva;
--      • comentários: só quem escreveu edita; apagar, só quem escreveu, o administrador ou ao excluir a tarefa;
--      • histórico das tarefas (activity): ninguém edita; apaga só o administrador ou a exclusão da tarefa;
--      • o resto (tarefas, projetos, salas, atas, agenda…) continua aberto a toda a equipe, como hoje, com a lixeira
--        e o histórico como rede de segurança.

-- ---------------------------------------------------------------- 1. lixeira
create table if not exists public.mutirao_lixeira (
  n bigserial primary key,
  path text not null, col text not null, id text not null, data jsonb not null,
  updated_at timestamptz, updated_by uuid,
  apagado_em timestamptz not null default now(),
  apagado_por uuid default auth.uid()
);
create index if not exists mutirao_lixeira_path on public.mutirao_lixeira(path, apagado_em desc);
create index if not exists mutirao_lixeira_quando on public.mutirao_lixeira(apagado_em desc);

create or replace function public.mutirao_guarda_apagado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.mutirao_lixeira(path, col, id, data, updated_at, updated_by, apagado_por)
  values (old.path, old.col, old.id, old.data, old.updated_at, old.updated_by, auth.uid());
  if random() < 0.02 then delete from public.mutirao_lixeira where apagado_em < now() - interval '90 days'; end if;
  return old;
end $$;
drop trigger if exists mutirao_docs_lixeira on public.mutirao_docs;
create trigger mutirao_docs_lixeira after delete on public.mutirao_docs for each row execute function public.mutirao_guarda_apagado();

-- ---------------------------------------------------------------- 2. histórico das configurações
create table if not exists public.mutirao_versoes (
  n bigserial primary key,
  path text not null, data jsonb not null,
  updated_at timestamptz, updated_by uuid,
  substituido_em timestamptz not null default now(),
  substituido_por uuid default auth.uid()
);
create index if not exists mutirao_versoes_path on public.mutirao_versoes(path, n desc);

create or replace function public.mutirao_guarda_versao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.col in ('meta', 'projects', 'teams', 'templates') and old.data is distinct from new.data then
    insert into public.mutirao_versoes(path, data, updated_at, updated_by, substituido_por) values (old.path, old.data, old.updated_at, old.updated_by, auth.uid());
    delete from public.mutirao_versoes where path = old.path and n not in (select n from public.mutirao_versoes where path = old.path order by n desc limit 20);
  end if;
  return new;
end $$;
drop trigger if exists mutirao_docs_versoes on public.mutirao_docs;
create trigger mutirao_docs_versoes after update on public.mutirao_docs for each row execute function public.mutirao_guarda_versao();

alter table public.mutirao_lixeira enable row level security;
alter table public.mutirao_versoes enable row level security;
drop policy if exists mutirao_lixeira_admin on public.mutirao_lixeira;
create policy mutirao_lixeira_admin on public.mutirao_lixeira for select to authenticated using (public.mutirao_is_admin());
drop policy if exists mutirao_versoes_admin on public.mutirao_versoes;
create policy mutirao_versoes_admin on public.mutirao_versoes for select to authenticated using (public.mutirao_is_admin());
grant select on public.mutirao_lixeira, public.mutirao_versoes to authenticated;

-- devolve um item apagado (a versão apagada mais recente daquele endereço); só o administrador
create or replace function public.mutirao_restaurar(p_n bigint) returns text
language plpgsql security definer set search_path = public as $$
declare r public.mutirao_lixeira;
begin
  if not public.mutirao_is_admin() then raise exception 'só o administrador restaura'; end if;
  select * into r from public.mutirao_lixeira where n = p_n; if not found then raise exception 'item não encontrado na lixeira'; end if;
  insert into public.mutirao_docs(path, col, id, data, updated_at, updated_by) values (r.path, r.col, r.id, r.data, now(), auth.uid())
    on conflict (path) do update set data = excluded.data, updated_at = now(), updated_by = auth.uid();
  delete from public.mutirao_lixeira where n = p_n;
  return r.path;
end $$;
-- volta uma configuração (meta, projeto, equipe, modelo) para uma versão anterior; só o administrador
create or replace function public.mutirao_voltar_versao(p_n bigint) returns text
language plpgsql security definer set search_path = public as $$
declare v public.mutirao_versoes;
begin
  if not public.mutirao_is_admin() then raise exception 'só o administrador volta versões'; end if;
  select * into v from public.mutirao_versoes where n = p_n; if not found then raise exception 'versão não encontrada'; end if;
  update public.mutirao_docs set data = v.data, updated_at = now(), updated_by = auth.uid() where path = v.path;
  if not found then raise exception 'o registro não existe mais (veja a lixeira)'; end if;
  return v.path;
end $$;
revoke all on function public.mutirao_restaurar(bigint), public.mutirao_voltar_versao(bigint) from public;
grant execute on function public.mutirao_restaurar(bigint), public.mutirao_voltar_versao(bigint) to authenticated;

-- ---------------------------------------------------------------- 3. autoria anotada pelo banco
create or replace function public.mutirao_carimbo() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then new.updated_by := auth.uid(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mutirao_docs_carimbo on public.mutirao_docs;
create trigger mutirao_docs_carimbo before insert or update on public.mutirao_docs for each row execute function public.mutirao_carimbo();

-- ---------------------------------------------------------------- 4. regras por tipo de registro
create or replace function public.mutirao_eu() returns text language sql stable as $$ select 'u:' || auth.uid()::text $$;

create or replace function public.mutirao_pode_ver(p_col text, p_data jsonb) returns boolean
language sql stable as $$
  select public.mutirao_can_touch(p_col) and (
    p_col <> 'inbox' or p_data->>'to' = public.mutirao_eu() or p_data->>'by' = public.mutirao_eu() or public.mutirao_is_admin())
$$;
create or replace function public.mutirao_pode_mudar(p_col text, p_data jsonb) returns boolean
language sql stable as $$
  select public.mutirao_can_touch(p_col) and case p_col
    when 'inbox' then p_data->>'to' = public.mutirao_eu() or public.mutirao_is_admin()
    when 'comments' then p_data->>'by' = public.mutirao_eu() or public.mutirao_is_admin()
    when 'activity' then public.mutirao_is_admin()
    else true end
$$;
-- apagar comentário ou histórico também vale quando a tarefa deles já foi excluída (limpeza feita pelo próprio Mutirão)
create or replace function public.mutirao_pode_apagar(p_col text, p_data jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mutirao_pode_mudar(p_col, p_data) or (
    public.mutirao_can_touch(p_col) and p_col in ('comments', 'activity')
    and not exists (select 1 from public.mutirao_docs t where t.path = 'tasks/' || (p_data->>'taskId')))
$$;

drop policy if exists mutirao_docs_select on public.mutirao_docs;
drop policy if exists mutirao_docs_insert on public.mutirao_docs;
drop policy if exists mutirao_docs_update on public.mutirao_docs;
drop policy if exists mutirao_docs_delete on public.mutirao_docs;
create policy mutirao_docs_select on public.mutirao_docs for select to authenticated using (public.mutirao_pode_ver(col, data));
create policy mutirao_docs_insert on public.mutirao_docs for insert to authenticated with check (public.mutirao_can_touch(col));
create policy mutirao_docs_update on public.mutirao_docs for update to authenticated using (public.mutirao_pode_mudar(col, data)) with check (public.mutirao_pode_mudar(col, data));
create policy mutirao_docs_delete on public.mutirao_docs for delete to authenticated using (public.mutirao_pode_apagar(col, data));

