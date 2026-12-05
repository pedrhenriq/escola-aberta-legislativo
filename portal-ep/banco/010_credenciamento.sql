-- 010_credenciamento.sql · editais de credenciamento
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: credenciamento/banco.sql


-- ======================================================================
-- origem: legado/credenciamento/banco.sql
-- ======================================================================
-- =====================================================================
-- Credenciamento · Escola do Parlamento — estrutura do banco de dados
-- Rodar UMA vez no SQL Editor do projeto no Supabase. Pode ser rodado
-- de novo sem perder dados (não apaga tabelas nem linhas).
-- =====================================================================

-- 1. Tabelas -----------------------------------------------------------
create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  papel text not null default 'pendente' check (papel in ('pendente','avaliador','cac','coord')),
  criado_em timestamptz not null default now()
);

create table if not exists public.editais (
  id text primary key,
  numero text not null,
  titulo text not null,
  config jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

create table if not exists public.candidaturas (
  id uuid primary key default gen_random_uuid(),
  edital_id text not null references public.editais(id) on delete restrict,
  insc integer not null,
  nome text not null,
  cpf text not null default '',
  email text not null default '',
  respostas jsonb not null default '{}'::jsonb,   -- respostas de texto e múltipla escolha do formulário
  arquivos jsonb not null default '{}'::jsonb,    -- só os links dos arquivos no Google Drive
  estado jsonb not null default '{}'::jsonb,      -- habilitação, mérito, dúvidas, histórico
  lote uuid references public.perfis(id) on delete set null,
  flags text[] not null default '{}',
  versao integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
create index if not exists candidaturas_edital_idx on public.candidaturas (edital_id, insc);

create table if not exists public.historico (
  id bigint generated always as identity primary key,
  candidatura_id uuid references public.candidaturas(id) on delete cascade,
  quem text,
  quem_id uuid default auth.uid(),
  quando timestamptz not null default now(),
  o_que text not null
);
create index if not exists historico_cand_idx on public.historico (candidatura_id);

create table if not exists public.entendimentos (
  id bigint generated always as identity primary key,
  texto text not null,
  origem text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

create table if not exists public.motivos_extra (
  id bigint generated always as identity primary key,
  edital_id text references public.editais(id) on delete cascade,
  doc text not null,
  texto text not null,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

-- 2. Funções de apoio --------------------------------------------------
create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as
$$ select papel from public.perfis where id = auth.uid() $$;

create or replace function public.membro() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select papel in ('avaliador','cac','coord') from public.perfis where id = auth.uid()), false) $$;

-- Todo login novo nasce "pendente": existe, mas não vê nenhum dado
-- até a Coordenação definir o perfil na tela Equipe.
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  insert into public.perfis (id, nome)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'nome',''), split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end
$$;
drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.novo_usuario();

-- Logins criados antes deste script também ganham perfil pendente.
insert into public.perfis (id, nome)
select id, split_part(email,'@',1) from auth.users
on conflict (id) do nothing;

-- Só a Coordenação muda a designação e os dados da inscrição;
-- avaliadores e CAC mudam apenas a avaliação.
create or replace function public.guarda_candidatura() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  if auth.uid() is not null and public.meu_papel() is distinct from 'coord' then
    if new.lote is distinct from old.lote
       or new.edital_id is distinct from old.edital_id
       or new.insc is distinct from old.insc
       or new.nome is distinct from old.nome
       or new.cpf is distinct from old.cpf
       or new.email is distinct from old.email
       or new.respostas is distinct from old.respostas
       or new.arquivos is distinct from old.arquivos then
      raise exception 'Somente a Coordenação pode alterar a designação e os dados da inscrição.';
    end if;
  end if;
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end
$$;
drop trigger if exists antes_de_atualizar on public.candidaturas;
create trigger antes_de_atualizar before update on public.candidaturas
  for each row execute function public.guarda_candidatura();

-- 3. Permissões: nada para visitantes; equipe logada passa pelas regras
revoke all on public.perfis, public.editais, public.candidaturas, public.historico, public.entendimentos, public.motivos_extra from anon;
grant select, update on public.perfis to authenticated;
grant select, insert, update, delete on public.editais, public.candidaturas to authenticated;
grant select, insert on public.historico, public.entendimentos, public.motivos_extra to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke execute on function public.meu_papel(), public.membro() from public, anon;
grant execute on function public.meu_papel(), public.membro() to authenticated;

alter table public.perfis enable row level security;
alter table public.editais enable row level security;
alter table public.candidaturas enable row level security;
alter table public.historico enable row level security;
alter table public.entendimentos enable row level security;
alter table public.motivos_extra enable row level security;

-- 4. Regras de acesso (RLS) --------------------------------------------
drop policy if exists perfis_ver on public.perfis;
create policy perfis_ver on public.perfis for select to authenticated
  using (public.membro() or id = auth.uid());
drop policy if exists perfis_editar on public.perfis;
create policy perfis_editar on public.perfis for update to authenticated
  using (public.meu_papel() = 'coord') with check (public.meu_papel() = 'coord');

drop policy if exists editais_ver on public.editais;
create policy editais_ver on public.editais for select to authenticated using (public.membro());
drop policy if exists editais_criar on public.editais;
create policy editais_criar on public.editais for insert to authenticated with check (public.meu_papel() = 'coord');
drop policy if exists editais_editar on public.editais;
create policy editais_editar on public.editais for update to authenticated
  using (public.meu_papel() = 'coord') with check (public.meu_papel() = 'coord');
drop policy if exists editais_apagar on public.editais;
create policy editais_apagar on public.editais for delete to authenticated using (public.meu_papel() = 'coord');

drop policy if exists cand_ver on public.candidaturas;
create policy cand_ver on public.candidaturas for select to authenticated using (public.membro());
drop policy if exists cand_criar on public.candidaturas;
create policy cand_criar on public.candidaturas for insert to authenticated with check (public.meu_papel() = 'coord');
drop policy if exists cand_editar on public.candidaturas;
create policy cand_editar on public.candidaturas for update to authenticated
  using (public.membro()) with check (public.membro());
drop policy if exists cand_apagar on public.candidaturas;
create policy cand_apagar on public.candidaturas for delete to authenticated using (public.meu_papel() = 'coord');

drop policy if exists hist_ver on public.historico;
create policy hist_ver on public.historico for select to authenticated using (public.membro());
drop policy if exists hist_criar on public.historico;
create policy hist_criar on public.historico for insert to authenticated with check (public.membro());

drop policy if exists ent_ver on public.entendimentos;
create policy ent_ver on public.entendimentos for select to authenticated using (public.membro());
drop policy if exists ent_criar on public.entendimentos;
create policy ent_criar on public.entendimentos for insert to authenticated with check (public.membro());

drop policy if exists mot_ver on public.motivos_extra;
create policy mot_ver on public.motivos_extra for select to authenticated using (public.membro());
drop policy if exists mot_criar on public.motivos_extra;
create policy mot_criar on public.motivos_extra for insert to authenticated with check (public.membro());

-- 5. Depois de criar o SEU login em Authentication > Users, rode esta
--    linha uma única vez, trocando o e-mail, para virar Coordenação:
--
--    update public.perfis set papel = 'coord'
--    where id = (select id from auth.users where email = 'SEU-EMAIL-AQUI');

