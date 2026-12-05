-- Teste do modo enxuto (015): estilo com motor nasce no fluxo "motor"; próxima etapa e voltar ao rascunho.
-- Rodar depois de: sh banco/teste/rodar.sh banco/000_*.sql ... banco/015_*.sql banco/090_*.sql
\set ON_ERROR_STOP 1
insert into auth.users(id, email) values ('33333333-3333-3333-3333-333333333333', 'estagiaria@example.com') on conflict do nothing;
insert into public.mutirao_members(email) values ('estagiaria@example.com') on conflict do nothing;
create temp table r(k text primary key, v text); grant all on r to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false),
       set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","email":"estagiaria@example.com"}', false);
insert into r select 'a', public.video_criar('', '{"titulo":"Motor","briefing":"b","estilo":"riso-dossie"}')::text;
insert into r select 'b', public.video_criar('', '{"titulo":"Antigo","briefing":"b","estilo":"cordel"}')::text;
reset role;
select titulo, fluxo, etapa from video_pedidos order by titulo;
select video_proxima('motor','roteiro'), video_proxima('motor','previa'), video_proxima('motor','voz'), video_proxima('motor','final'), video_proxima('animacao','roteiro');
update video_pedidos set etapa='voz', estado='aprovar', conteudo='{"cenas":[]}' where titulo='Motor';
set role authenticated;
select public.video_voltar('', (select v from r where k='a')::uuid, 'previa');
reset role;
select etapa, estado from video_pedidos where titulo='Motor';
