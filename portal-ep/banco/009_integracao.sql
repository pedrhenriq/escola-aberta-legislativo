-- 009_integracao.sql · assinaturas ligadas à equipe, arquivo do Designer, perfis de mailing
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: participantes/integracao.sql


-- ======================================================================
-- origem: legado/participantes/integracao.sql
-- ======================================================================
-- Integração de dados entre Mutirão, Designer EP, Gerador de mailing e certificados (20/11/2026)
-- Rode no projeto credenciamento-ep, no SQL Editor, DEPOIS de certificados.sql, mailing.sql e seguranca.sql. Pode rodar de novo.
--
-- 1. Assinaturas dos certificados ligadas ao usuário do Mutirão: o nome e o cargo vêm do Mutirão
--    (nome do perfil; cargo da tela Equipe), nunca digitados. Só a própria pessoa (ou quem administra) troca a imagem
--    da assinatura. Assim não existe assinatura de uma pessoa com o nome de outra.
-- 2. Arquivo de artes do Designer EP: só texto (campos, estilo, versões, quem criou e quando). Imagens ficam no SharePoint.
-- 3. Arquivo de mailings (edições salvas, com o HTML em texto) e perfis de público com nome.
-- A ficha de divulgação e de certificado de cada iniciativa fica no próprio Mutirão (tarefa da iniciativa, campo "ficha").

-- ---------------------------------------------------------------- 1. assinaturas
alter table public.cert_signatarios add column if not exists user_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cert_signatarios_user_id_key') then
    alter table public.cert_signatarios add constraint cert_signatarios_user_id_key unique (user_id);
  end if;
end $$;

/* cargo da pessoa na tela Equipe do Mutirão (meta/ep → equipe[].cargo), pela chave u:<id> ou pelo cadastro de pessoas ligado */
create or replace function public.ep_cargo_de(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select nullif(e->>'cargo', '')
    from public.mutirao_docs d, jsonb_array_elements(coalesce(d.data->'equipe', '[]'::jsonb)) e
   where d.path = 'meta/ep'
     and (e->>'key' = 'u:' || p_user::text
          or e->>'key' in (select 'x:' || p.id from public.mutirao_docs p where p.col = 'people' and p.data->>'linkedUser' = p_user::text))
   limit 1
$$;
create or replace function public.ep_nome_de(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select nullif(name, '') from public.mutirao_profiles where id = p_user
$$;

create or replace function public.cert_sig_do_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null then
    new.nome  := coalesce(public.ep_nome_de(new.user_id), new.nome);
    new.cargo := coalesce(public.ep_cargo_de(new.user_id) || ' da Escola do Parlamento', new.cargo);   -- como sai no certificado
  end if;
  return new;
end $$;
drop trigger if exists cert_sig_do_usuario on public.cert_signatarios;
create trigger cert_sig_do_usuario before insert or update on public.cert_signatarios
  for each row execute function public.cert_sig_do_usuario();

/* gravar: a própria pessoa, ou quem administra o Mutirão. Assinaturas antigas, sem usuário, continuam editáveis pela equipe até serem ligadas. */
drop policy if exists "membros gravam" on public.cert_signatarios;
drop policy if exists "assinatura: cria" on public.cert_signatarios;
drop policy if exists "assinatura: muda" on public.cert_signatarios;
drop policy if exists "assinatura: apaga" on public.cert_signatarios;
create policy "assinatura: cria" on public.cert_signatarios for insert to authenticated
  with check ((select public.mutirao_is_member()) and (user_id is null or user_id = (select auth.uid()) or (select public.mutirao_is_admin())));
create policy "assinatura: muda" on public.cert_signatarios for update to authenticated
  using ((select public.mutirao_is_member()) and (user_id is null or user_id = (select auth.uid()) or (select public.mutirao_is_admin())))
  with check ((select public.mutirao_is_member()) and (user_id is null or user_id = (select auth.uid()) or (select public.mutirao_is_admin())));
create policy "assinatura: apaga" on public.cert_signatarios for delete to authenticated
  using ((select public.mutirao_is_member()) and (user_id is null or user_id = (select auth.uid()) or (select public.mutirao_is_admin())));

-- ---------------------------------------------------------------- 2. arquivo de artes do Designer (só texto)
create table if not exists public.designer_artes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  iniciativa_id text,             -- id da iniciativa no Mutirão (tarefa)
  iniciativa_nome text,
  pasta text,                      -- caminho da pasta no SharePoint, quando a arte foi guardada lá
  criado_por text,                 -- e-mail de quem criou
  criado_em timestamptz default now(),
  atualizado_por text,
  atualizado_em timestamptz default now(),
  versoes int default 0,
  apagada boolean default false
);
create table if not exists public.designer_versoes (
  id bigserial primary key,
  arte_id uuid not null references public.designer_artes(id) on delete cascade,
  n int not null,
  dados jsonb not null,            -- campos do formulário, estilo (st) e código de estilo; sem imagens
  resumo text,                     -- título · subtítulo, para a busca
  por text,
  em timestamptz default now(),
  unique (arte_id, n)
);
create index if not exists designer_versoes_arte on public.designer_versoes(arte_id, n desc);

-- ---------------------------------------------------------------- 3. arquivo de mailings e perfis de público
create table if not exists public.mail_edicoes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo text not null default 'evento' check (tipo in ('evento', 'coletivo')),
  iniciativas text[] default '{}', -- ids das iniciativas do Mutirão divulgadas
  dados jsonb not null,            -- conteúdo do gerador (textos, blocos, links); imagens só por endereço
  html text,                       -- HTML de envio (texto)
  texto text,                      -- versão em texto
  assunto text,
  criado_por text,
  criado_em timestamptz default now(),
  atualizado_por text,
  atualizado_em timestamptz default now(),
  tarefa_id text,                  -- pedido de aprovação no Mutirão
  arquivada boolean default false
);
create table if not exists public.mail_perfis (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  filtros jsonb not null,          -- critérios marcados (múltipla escolha)
  criado_por text,
  criado_em timestamptz default now()
);
alter table public.mail_envios add column if not exists edicao_id uuid;

do $$
declare t text;
begin
  foreach t in array array['designer_artes','designer_versoes','mail_edicoes','mail_perfis'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "equipe" on public.%I', t);
    execute format('create policy "equipe" on public.%I for all to authenticated using ((select public.mutirao_is_member())) with check ((select public.mutirao_is_member()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on sequence public.designer_versoes_id_seq to authenticated;

/* guardar uma versão nova de uma arte (cria a arte na primeira vez); devolve {id, n} */
create or replace function public.designer_guardar(p_id uuid, p_titulo text, p_iniciativa_id text, p_iniciativa_nome text, p_pasta text, p_dados jsonb, p_resumo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid := p_id; v_n int; v_quem text := coalesce((select email from auth.users where id = auth.uid()), '');
begin
  if not public.mutirao_is_member() then raise exception 'sem acesso'; end if;
  if v_id is null or not exists (select 1 from designer_artes where id = v_id) then
    insert into designer_artes(id, titulo, iniciativa_id, iniciativa_nome, pasta, criado_por, atualizado_por)
    values (coalesce(v_id, gen_random_uuid()), p_titulo, p_iniciativa_id, p_iniciativa_nome, p_pasta, v_quem, v_quem) returning id into v_id;
  end if;
  update designer_artes set titulo = p_titulo, iniciativa_id = coalesce(p_iniciativa_id, iniciativa_id), iniciativa_nome = coalesce(p_iniciativa_nome, iniciativa_nome),
         pasta = coalesce(p_pasta, pasta), atualizado_por = v_quem, atualizado_em = now(), versoes = versoes + 1, apagada = false
   where id = v_id returning versoes into v_n;
  insert into designer_versoes(arte_id, n, dados, resumo, por) values (v_id, v_n, p_dados, p_resumo, v_quem);
  return jsonb_build_object('id', v_id, 'n', v_n);
end $$;
revoke all on function public.designer_guardar(uuid, text, text, text, text, jsonb, text) from public, anon;
grant execute on function public.designer_guardar(uuid, text, text, text, text, jsonb, text) to authenticated;

notify pgrst, 'reload schema';

