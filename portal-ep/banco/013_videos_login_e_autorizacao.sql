-- 013_videos_login_e_autorizacao.sql · tarefa 2.2 (decisão do responsável, 30/11/2026)
-- Vídeos passam a usar o login único do portal (a conta do Mutirão) e cada pedido só roda
-- depois que o autorizador (responsável) aprova a tarefa de autorização no Mutirão.
-- Re-executável. Rodar depois de 011 e antes de 090.
--
-- Como fica:
--  1. O código de acesso compartilhado acaba. video_codigo_ok(codigo) agora ignora o código e responde
--     "esta pessoa logada é da equipe?" (ep_e_equipe()). Assim as funções do site continuam com a
--     mesma assinatura; o site passa codigo = '' e usa a sessão do login único.
--  2. As funções saem do anon e vão para authenticated. O envio de arquivos também exige login.
--  3. Todo pedido nasce com autorizacao = 'pendente' e gera uma tarefa de aprovação no Mutirão,
--     atribuída ao autorizador (e-mail em video_config, chave 'autorizador').
--  4. Quando o autorizador aprova a tarefa no Mutirão, o pedido vira 'autorizado'. Se rejeitar, 'recusado'.
--     Ninguém mais consegue aprovar essa tarefa (o banco recusa).
--  5. O operador só pega pedidos autorizados, e o banco impede que um pedido não autorizado passe para
--     'rodando', mesmo com a chave secreta.

-- 1. Autorizador -----------------------------------------------------------------
insert into public.video_config (chave, valor) values ('autorizador', 'admin.exemplo@example.com')
on conflict (chave) do nothing;
-- Para trocar: update public.video_config set valor = 'outro@...' where chave = 'autorizador';

-- o código antigo deixa de valer
delete from public.video_config where chave = 'codigo';

-- 2. Colunas novas ---------------------------------------------------------------------
alter table public.video_pedidos add column if not exists solicitante_id     uuid default auth.uid();
alter table public.video_pedidos add column if not exists autorizacao        text not null default 'pendente';
alter table public.video_pedidos add column if not exists autorizado_em      timestamptz;
alter table public.video_pedidos add column if not exists autorizado_por     uuid;
alter table public.video_pedidos add column if not exists autorizacao_tarefa text;
alter table public.video_pedidos drop constraint if exists video_pedidos_autorizacao_ck;
alter table public.video_pedidos add constraint video_pedidos_autorizacao_ck
  check (autorizacao in ('pendente', 'autorizado', 'recusado'));

-- 3. Login no lugar do código -------------------------------------------------------------
create or replace function public.video_codigo_ok(codigo text) returns boolean
language sql stable security definer set search_path = public as $$ select public.ep_e_equipe() $$;

do $$
declare f text;
begin
  foreach f in array array[
    'video_entrar(text)', 'video_listar(text)', 'video_criar(text, jsonb)', 'video_anexos(text, uuid, jsonb, jsonb)',
    'video_decidir(text, uuid, text, text, text, jsonb, text)', 'video_pedir_links(text, uuid, text)',
    'video_voltar(text, uuid, text, text)', 'video_trocar_logos(text, uuid, jsonb, text)',
    'video_assinatura(text, uuid, text, text)', 'video_prefeitura(text, uuid, text, text)', 'video_listar_pastas(text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.video_codigo_ok(text) from public, anon, authenticated;

drop policy if exists "video entrada: site envia" on storage.objects;
drop policy if exists "video entrada: equipe envia" on storage.objects;
create policy "video entrada: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'video-entrada' and public.ep_e_equipe());

-- 4. Quem é o autorizador ---------------------------------------------------------------------
create or replace function public.video_autorizador_id() returns uuid
language sql stable security definer set search_path = public as $$
  select u.id from auth.users u
   where lower(u.email) = (select lower(valor) from public.video_config where chave = 'autorizador') limit 1
$$;
revoke all on function public.video_autorizador_id() from public, anon, authenticated;

-- 5. Cada pedido novo vira uma tarefa de aprovação no Mutirão -------------------------------------
create or replace function public.video_pedido_autorizacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare aut uuid := public.video_autorizador_id(); tid text; quem text; agora timestamptz := now(); txt text;
begin
  if new.autorizacao <> 'pendente' or new.autorizacao_tarefa is not null then return null; end if;
  if aut is null then
    update video_pedidos set historico = video_hist(historico, 'sistema',
      'Autorizador sem conta no portal: o pedido fica parado até ele entrar uma vez e o pedido ser reenviado.') where id = new.id;
    return null;
  end if;
  tid := 'vid' || replace(new.id::text, '-', '');
  quem := case when new.solicitante_id is not null then 'u:' || new.solicitante_id else 'u:' || aut end;
  txt := 'Pedido de vídeo com IA: “' || new.titulo || '”.' || chr(10) ||
         'Quem pediu: ' || coalesce(nullif(new.solicitante, ''), 'equipe') || ' · Tipo: ' || coalesce(new.fluxo, 'animacao') ||
         ' · Estilo: ' || new.estilo || ' · Duração: ' || new.duracao || ' s' ||
         coalesce(' · Prazo: ' || to_char(new.prazo, 'DD/MM/YYYY'), '') || chr(10) || chr(10) ||
         'Briefing:' || chr(10) || new.briefing || chr(10) || chr(10) ||
         'Aprovar aqui libera o operador para rodar este pedido (roteiro, direção, imagem e ajustes) com a assinatura pessoal do autorizador. ' ||
         'Rejeitar encerra o pedido sem usar IA.' || chr(10) || 'Acompanhar: /videos/#pedidos';
  insert into mutirao_docs (path, col, id, data, updated_at, updated_by) values ('tasks/' || tid, 'tasks', tid, jsonb_build_object(
    'name', 'Autorizar vídeo com IA: ' || new.titulo, 'notes', txt, 'projectId', null, 'sectionId', null, 'parentId', null,
    'assigneeKey', 'u:' || aut, 'due', to_char(agora + interval '2 days', 'YYYY-MM-DD'), 'start', null,
    'completed', false, 'completedAt', null, 'followers', jsonb_build_array('u:' || aut, quem),
    'createdAt', agora, 'createdBy', quem, 'order', (extract(epoch from agora) * 1000)::bigint, 'attachments', '[]'::jsonb,
    'kind', 'approval', 'approval', jsonb_build_object('status', 'pending', 'by', null, 'at', null),
    'videoPedido', new.id), agora, new.solicitante_id)
  on conflict (path) do nothing;
  insert into mutirao_docs (path, col, id, data, updated_at, updated_by) values ('inbox/' || tid, 'inbox', tid, jsonb_build_object(
    'to', 'u:' || aut, 'kind', 'approval_request', 'taskId', tid, 'taskName', 'Autorizar vídeo com IA: ' || new.titulo,
    'projectId', null, 'by', quem, 'at', agora, 'read', false, 'archived', false), agora, new.solicitante_id)
  on conflict (path) do nothing;
  update video_pedidos set autorizacao_tarefa = tid,
    historico = video_hist(historico, 'sistema', 'Aguardando a autorização no Mutirão') where id = new.id;
  return null;
end $$;
revoke all on function public.video_pedido_autorizacao() from public, anon, authenticated;
drop trigger if exists video_pedido_autorizacao on public.video_pedidos;
create trigger video_pedido_autorizacao after insert on public.video_pedidos
  for each row execute function public.video_pedido_autorizacao();

-- 6. A decisão no Mutirão chega ao pedido ----------------------------------------------------------
create or replace function public.video_decisao_mutirao() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text := new.data->'approval'->>'status'; antes text; ped uuid := nullif(new.data->>'videoPedido', '')::uuid; novo text;
begin
  if tg_op = 'UPDATE' then antes := old.data->'approval'->>'status'; end if;
  if coalesce(st, 'pending') = coalesce(antes, 'pending') then return new; end if;
  novo := case st when 'approved' then 'autorizado' when 'rejected' then 'recusado' else 'pendente' end;
  if novo <> 'pendente' and auth.uid() is distinct from public.video_autorizador_id() then
    raise exception 'Só o autorizador dos vídeos com IA pode decidir esta tarefa.';
  end if;
  update video_pedidos set autorizacao = novo,
         autorizado_em  = case when novo = 'autorizado' then now() end,
         autorizado_por = case when novo <> 'pendente' then auth.uid() end,
         estado = case when novo = 'recusado' and estado not in ('feito') then 'erro' else estado end,
         atualizado_em = now(),
         historico = video_hist(historico, 'autorizador', case novo when 'autorizado' then 'Autorizado no Mutirão'
                       when 'recusado' then 'Recusado no Mutirão: o pedido não vai rodar' else 'Autorização reaberta no Mutirão' end)
   where id = ped;
  return new;
end $$;
revoke all on function public.video_decisao_mutirao() from public, anon, authenticated;
drop trigger if exists video_decisao_mutirao on public.mutirao_docs;
create trigger video_decisao_mutirao before insert or update on public.mutirao_docs
  for each row when (new.col = 'tasks' and new.data ? 'videoPedido')
  execute function public.video_decisao_mutirao();

-- 7. Trava: sem autorização, o pedido não roda ---------------------------------------------------
create or replace function public.video_trava_autorizacao() returns trigger
language plpgsql as $$
begin
  if new.estado = 'rodando' and old.estado is distinct from 'rodando' and new.autorizacao <> 'autorizado' then
    raise exception 'pedido % sem autorizacao: aprove a tarefa no Mutirao', new.id;
  end if;
  return new;
end $$;
drop trigger if exists video_trava_autorizacao on public.video_pedidos;
create trigger video_trava_autorizacao before update on public.video_pedidos
  for each row execute function public.video_trava_autorizacao();
