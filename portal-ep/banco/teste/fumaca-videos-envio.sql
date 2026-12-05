-- Teste do envio de brutos (018): limites, link só para quem pediu, aviso de enviado.
-- Rodar depois de: sh banco/teste/rodar.sh banco/000_*.sql ... banco/018_*.sql banco/090_*.sql
\set ON_ERROR_STOP 1
insert into auth.users(id, email) values ('33333333-3333-3333-3333-333333333333', 'estagiaria@example.com') on conflict do nothing;
insert into public.mutirao_members(email) values ('estagiaria@example.com') on conflict do nothing;
create temp table r(k text primary key, v text); grant all on r to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false),
       set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","email":"estagiaria@example.com"}', false);
insert into r select 'a', public.video_envio_pedir('', '2026-12-04 seminário', 'IMG_0001.MOV', 500000000, 'Alícia')::text;
do $$ begin perform public.video_envio_pedir('', 'x', 'grande.mp4', 4000000000); raise exception 'deveria recusar grande';
exception when others then if sqlerrm like 'deveria%' then raise; end if; raise notice 'ok, recusou: %', sqlerrm; end $$;
do $$ begin perform public.video_envio_pedir('', '../etc', 'a.mp4', 10); raise exception 'deveria recusar pasta';
exception when others then if sqlerrm like 'deveria%' then raise; end if; raise notice 'ok, recusou: %', sqlerrm; end $$;
do $$ begin perform public.video_envio_pedir('', 'x', 'a.exe', 10); raise exception 'deveria recusar extensão';
exception when others then if sqlerrm like 'deveria%' then raise; end if; raise notice 'ok, recusou: %', sqlerrm; end $$;
do $$ begin perform public.video_envio_pedir('', 'x', 'b.mp4', 3000000000); perform public.video_envio_pedir('', 'x', 'c.mp4', 3000000000);
  perform public.video_envio_pedir('', 'x', 'd.mp4', 3000000000); perform public.video_envio_pedir('', 'x', 'e.mp4', 3000000000);
  perform public.video_envio_pedir('', 'x', 'f.mp4', 3000000000); perform public.video_envio_pedir('', 'x', 'g.mp4', 3000000000);
  perform public.video_envio_pedir('', 'x', 'h.mp4', 3000000000); raise exception 'deveria recusar o total do dia';
exception when others then if sqlerrm like 'deveria%' then raise; end if; raise notice 'ok, recusou: %', sqlerrm; end $$;
select public.video_envio_ver('', (select v from r where k='a')::uuid) ->> 'estado' as estado_inicial;
reset role;
update video_envios set estado='liberado', url='https://exemplo/p/x' where id=(select v from r where k='a')::uuid;
set role authenticated;
select public.video_envio_ver('', (select v from r where k='a')::uuid) ->> 'url' as url_para_quem_pediu;
select public.video_envio_enviado('', (select v from r where k='a')::uuid);
select public.video_envio_ver('', (select v from r where k='a')::uuid) ->> 'estado' as depois_de_enviar;
select jsonb_array_length(public.video_envio_listar('')) as listados;
reset role;
set role anon;
do $$ begin perform public.video_envio_pedir('', 'x', 'a.mp4', 10); raise exception 'anon não deveria';
exception when insufficient_privilege then raise notice 'ok, anon sem acesso'; end $$;
reset role;
