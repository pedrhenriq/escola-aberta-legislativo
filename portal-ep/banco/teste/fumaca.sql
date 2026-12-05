-- Teste rápido das regras de acesso: um membro grava e lê; um estranho não lê nada.
\set ON_ERROR_STOP 1
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111', 'admin.exemplo@example.com'),
                                         ('22222222-2222-2222-2222-222222222222', 'estranho@exemplo.com') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false),
       set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","email":"admin.exemplo@example.com","role":"authenticated"}', false);
insert into public.mutirao_docs(path, col, id, data) values ('tasks/t1', 'tasks', 't1', '{"title":"teste"}') on conflict (path) do nothing;
do $$ begin
  if not public.ep_e_equipe() then raise exception 'membro deveria ser da equipe'; end if;
  if (select count(*) from public.mutirao_docs where path = 'tasks/t1') <> 1 then raise exception 'membro deveria ler a tarefa'; end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false),
       set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","email":"estranho@exemplo.com","role":"authenticated"}', false);
do $$ begin
  if public.ep_e_equipe() then raise exception 'estranho não deveria ser da equipe'; end if;
  if (select count(*) from public.mutirao_docs) <> 0 then raise exception 'estranho não deveria ler nada do Mutirão'; end if;
  if (select count(*) from public.part_pessoas) <> 0 then raise exception 'estranho não deveria ler participantes'; end if;
end $$;
reset role;
select 'fumaça ok';
