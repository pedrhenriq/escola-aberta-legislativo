-- Teste do programa no verso (016): emissão do curso completo e de um módulo, com o programa copiado no certificado.
-- Rodar depois de: sh banco/teste/rodar.sh banco/000_*.sql ... banco/016_*.sql banco/090_*.sql
\set ON_ERROR_STOP 1
insert into auth.users(id, email) values ('44444444-4444-4444-4444-444444444444', 'equipe@example.com') on conflict do nothing;
insert into public.mutirao_members(email) values ('equipe@example.com') on conflict do nothing;
insert into public.part_eventos(id, nome) values ('ev1', 'Curso de Políticas Públicas') on conflict do nothing;
insert into public.part_encontros(id, evento_id, data) values ('n1', 'ev1', '2027-04-06'), ('n2', 'ev1', '2027-04-13') on conflict do nothing;
insert into public.mutirao_docs(path, col, id, data) values ('tasks/ap1', 'tasks', 'ap1', '{"approval":{"status":"approved"}}') on conflict (path) do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false),
       set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","email":"equipe@example.com"}', false);
insert into public.cert_modelos(id, nome, texto) values ('00000000-0000-0000-0000-0000000000a1', 'M', 'Certificamos que {nome} ...');
insert into public.cert_cursos(evento_id, modelo_id, titulo, carga_horaria, periodo, verso_tipo, aprovacao_tarefa, extras)
  values ('ev1', '00000000-0000-0000-0000-0000000000a1', 'Políticas Públicas', 60, 'de março a junho de 2027', 'programa', 'ap1', '[{"rotulo":"Ato de autorização","valor":"Parecer CME 12/2026"}]');
insert into public.cert_docentes(id, nome, titulacao) values ('00000000-0000-0000-0000-0000000000d1', 'Ana Souza', 'Doutora em Ciência Política'),
  ('00000000-0000-0000-0000-0000000000d2', 'Bruno Lima', 'Mestre em Direito');
insert into public.cert_disciplinas(id, evento_id, ordem, modulo, nome, carga_horaria) values
  ('00000000-0000-0000-0000-0000000000c1', 'ev1', 1, 'Módulo I', 'Estado e políticas', 30),
  ('00000000-0000-0000-0000-0000000000c2', 'ev1', 2, 'Módulo II', 'Orçamento público', 30);
insert into public.cert_disciplina_docentes values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', 0),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d1', 0), ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d2', 1);
select count(*) as emitidos_curso from public.cert_emitir('ev1', '[{"email":"pessoa@example.com","nome":"Pessoa","frequencia":"100%"}]');
select count(*) as emitidos_modulo from public.cert_emitir('ev1', '[{"email":"pessoa@example.com","nome":"Pessoa","frequencia":"90%"}]', 'Módulo II', 'em maio de 2027');
select count(*) as repetido from public.cert_emitir('ev1', '[{"email":"pessoa@example.com","nome":"Pessoa"}]', 'Módulo II');
reset role;
do $$ declare n int; begin
  select count(*) into n from public.cert_emissoes where evento_id = 'ev1'; if n <> 2 then raise exception 'esperava 2 emissões, veio %', n; end if;
  if (select jsonb_array_length(dados->'programa'->'disciplinas') from public.cert_emissoes where modulo is null) <> 2 then raise exception 'curso completo deveria ter 2 disciplinas'; end if;
  if (select (dados->>'carga_horaria')::numeric from public.cert_emissoes where modulo = 'Módulo II') <> 30 then raise exception 'carga do módulo deveria ser 30'; end if;
  if (select dados->>'curso' from public.cert_emissoes where modulo = 'Módulo II') <> 'Políticas Públicas – Módulo II' then raise exception 'título do módulo errado'; end if;
  if (select jsonb_array_length(dados->'programa'->'disciplinas'->0->'docentes') from public.cert_emissoes where modulo = 'Módulo II') <> 2 then raise exception 'módulo II deveria ter 2 docentes'; end if;
end $$;
set role authenticated;
-- salvar pelo portal: troca o programa inteiro e reaproveita o docente pelo nome
select jsonb_array_length(public.cert_programa_salvar('ev1', '[{"modulo":"Módulo I","nome":"Estado","carga_horaria":"20","docentes":[{"nome":"ana souza","titulacao":"Doutora (USP)"}]},{"nome":"Encerramento","carga_horaria":4,"encontros":["n2","n1"],"docentes":[{"nome":"Carla Dias"}]}]', '[{"rotulo":"Nível","valor":"Extensão"}]', true)->'disciplinas') as disciplinas;
reset role;
do $$ begin
  if (select count(*) from public.cert_docentes) <> 3 then raise exception 'esperava 3 docentes (Ana reaproveitada)'; end if;
  if (select titulacao from public.cert_docentes where nome = 'Ana Souza') <> 'Doutora (USP)' then raise exception 'titulação deveria atualizar'; end if;
  if (public.cert_programa('ev1')->'disciplinas'->1->>'periodo') <> '06/04, 13/04/2027' then raise exception 'data deveria vir dos encontros'; end if;
  if (select count(*) from public.cert_disciplinas where evento_id = 'ev1') <> 2 then raise exception 'programa deveria ter sido trocado'; end if;
  if (select jsonb_array_length(dados->'programa'->'disciplinas') from public.cert_emissoes where modulo is null) <> 2 then raise exception 'emitido não pode mudar'; end if;
end $$;
-- quem não é da equipe não lê o cadastro de docentes
set role anon;
do $$ begin if (select count(*) from public.cert_docentes) <> 0 then raise exception 'anônimo não deveria ler docentes'; end if; end $$;
select 'fumaça do 016 ok' as resultado;
