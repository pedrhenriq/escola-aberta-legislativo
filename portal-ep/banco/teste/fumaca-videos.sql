-- Teste dos vídeos no login único (013): membro pede, só o autorizador libera, operador só roda autorizado.
\set ON_ERROR_STOP 1
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111', 'admin.exemplo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'estranho@exemplo.com'),
  ('33333333-3333-3333-3333-333333333333', 'estagiaria@example.com') on conflict do nothing;
insert into public.mutirao_members(email) values ('estagiaria@example.com') on conflict do nothing;
create temp table r(k text primary key, v text); grant all on r to authenticated;

-- estranho não usa
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false),
       set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","email":"estranho@exemplo.com"}', false);
do $$ begin
  begin perform public.video_listar(''); raise exception 'estranho listou'; exception when others then
    if sqlerrm not like '%codigo invalido%' then raise; end if; end;
end $$;
reset role;
-- anon não executa mais
set role anon;
do $$ begin begin perform public.video_listar(''); raise exception 'anon listou'; exception when insufficient_privilege then null; end; end $$;
reset role;

-- estagiária pede (sem código)
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false),
       set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","email":"estagiaria@example.com"}', false);
insert into r select 'id', public.video_criar('', '{"fluxo":"edicao","titulo":"Teste","briefing":"b","pasta":{"nome":"p1"},"solicitante":"Ana"}')::text;
reset role;
do $$ declare p record; t record; begin
  select * into p from public.video_pedidos where id = (select v from r where k='id')::uuid;
  if p.autorizacao <> 'pendente' or p.autorizacao_tarefa is null then raise exception 'pedido deveria esperar autorização: %', p.autorizacao; end if;
  if p.solicitante_id <> '33333333-3333-3333-3333-333333333333' then raise exception 'solicitante_id errado'; end if;
  select * into t from public.mutirao_docs where path = 'tasks/' || p.autorizacao_tarefa;
  if t.data->>'assigneeKey' <> 'u:11111111-1111-1111-1111-111111111111' or t.data->>'kind' <> 'approval' then raise exception 'tarefa errada: %', t.data; end if;
  if not exists (select 1 from public.mutirao_docs where col='inbox' and data->>'taskId' = p.autorizacao_tarefa) then raise exception 'sem aviso'; end if;
  insert into r values ('tarefa', p.autorizacao_tarefa);
end $$;

-- operador (chave secreta) não consegue rodar sem autorização
do $$ begin
  begin update public.video_pedidos set estado = 'rodando' where id = (select v from r where k='id')::uuid; raise exception 'rodou sem autorização';
  exception when others then if sqlerrm not like '%sem autorizacao%' then raise; end if; end;
end $$;

-- estagiária tenta aprovar no Mutirão: o banco recusa
set role authenticated;
do $$ begin
  begin perform public.mutirao_merge_doc('tasks/' || (select v from r where k='tarefa'), '{"approval":{"status":"approved"}}');
    raise exception 'estagiária aprovou';
  exception when others then if sqlerrm not like '%Só o autorizador%' then raise; end if; end;
end $$;
-- responsável aprova
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false),
       set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","email":"admin.exemplo@example.com"}', false);
select public.mutirao_merge_doc('tasks/' || (select v from r where k='tarefa'), '{"approval":{"status":"approved","by":"u:1"},"completed":true}');
reset role;
do $$ begin
  if (select autorizacao from public.video_pedidos where id = (select v from r where k='id')::uuid) <> 'autorizado' then raise exception 'não autorizou'; end if;
  update public.video_pedidos set estado = 'rodando' where id = (select v from r where k='id')::uuid;   -- agora pode
end $$;
select 'fumaça vídeos ok';
