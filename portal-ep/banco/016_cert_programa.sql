-- 016_cert_programa.sql · programa completo do curso no verso do certificado (pedido do responsável, 2026-12-04)
-- Re-executável. Rodar depois de 006 (e antes de 090).
--
-- O que cria:
--   cert_docentes             cadastro único de docentes (nome, titulação, instituição), reaproveitado entre cursos
--   cert_disciplinas          as disciplinas de cada curso: módulo, nome, ementa, carga horária, período e encontros
--   cert_disciplina_docentes  quem dá cada disciplina (um ou mais docentes)
--   cert_cursos.extras        campos pedidos por conselhos de educação, livres: [{"rotulo": "...", "valor": "..."}]
--   cert_cursos.verso_ementa  se a ementa de cada disciplina sai no verso
--   cert_emissoes.modulo      certificado de um módulo só (curso feito em parte). Vazio = curso completo.
--
-- Verso novo: cert_cursos.verso_tipo = 'programa'. Na emissão, o programa é copiado para dentro do certificado
-- (dados.programa): mudar o curso depois não muda os certificados já emitidos.
-- Curso longo = um evento do Sympla com vários encontros. Módulo parcial (raro) = certificado próprio do módulo,
-- com só as disciplinas dele e a carga horária delas.

-- ---------------------------------------------------------------- tabelas
create table if not exists public.cert_docentes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  titulacao text,                 -- "Doutora em Ciência Política (USP)"
  instituicao text,
  ativo boolean default true,
  atualizado_em timestamptz default now(),
  atualizado_por text
);
create unique index if not exists cert_docentes_nome on public.cert_docentes (lower(nome));

create table if not exists public.cert_disciplinas (
  id uuid primary key default gen_random_uuid(),
  evento_id text not null references public.cert_cursos(evento_id) on delete cascade,
  ordem int not null default 0,
  modulo text,                    -- módulo ou eixo; vazio = sem módulo
  nome text not null,
  ementa text,
  carga_horaria numeric,
  periodo text,                   -- opcional: "3 e 10/03/2027"
  encontros text[] default '{}',  -- part_encontros.id desta disciplina (para a frequência do módulo parcial)
  atualizado_em timestamptz default now(),
  atualizado_por text
);
create index if not exists cert_disciplinas_evento on public.cert_disciplinas(evento_id, ordem);

create table if not exists public.cert_disciplina_docentes (
  disciplina_id uuid not null references public.cert_disciplinas(id) on delete cascade,
  docente_id uuid not null references public.cert_docentes(id),
  ordem int not null default 0,
  primary key (disciplina_id, docente_id)
);
create index if not exists cert_disciplina_docentes_docente on public.cert_disciplina_docentes(docente_id);

alter table public.cert_cursos add column if not exists extras jsonb default '[]';
alter table public.cert_cursos add column if not exists verso_ementa boolean default false;

-- uma pessoa pode ter o certificado do curso e, raramente, o de um módulo
alter table public.cert_emissoes add column if not exists modulo text;
alter table public.cert_emissoes drop constraint if exists cert_emissoes_evento_id_email_key;
create unique index if not exists cert_emissoes_pessoa on public.cert_emissoes (evento_id, email, coalesce(modulo, ''));

-- ---------------------------------------------------------------- regras de acesso (iguais às do 006)
alter table public.cert_docentes            enable row level security;
alter table public.cert_disciplinas         enable row level security;
alter table public.cert_disciplina_docentes enable row level security;
do $$
declare t text;
begin
  foreach t in array array['cert_docentes','cert_disciplinas','cert_disciplina_docentes'] loop
    execute format('drop policy if exists "membros leem" on public.%I', t);
    execute format('create policy "membros leem" on public.%I for select to authenticated using (public.mutirao_is_member())', t);
    execute format('drop policy if exists "membros gravam" on public.%I', t);
    execute format('create policy "membros gravam" on public.%I for all to authenticated using (public.mutirao_is_member()) with check (public.mutirao_is_member())', t);
  end loop;
end $$;
grant select, insert, update, delete on public.cert_docentes, public.cert_disciplinas, public.cert_disciplina_docentes to authenticated;

-- ---------------------------------------------------------------- o programa como sai no certificado
-- p_modulo vazio = curso completo. Devolve {disciplinas:[...], extras:[...], ementa:bool, carga_total}.
create or replace function public.cert_programa(p_evento text, p_modulo text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'disciplinas', coalesce(jsonb_agg(jsonb_build_object('modulo', d.modulo, 'nome', d.nome, 'ementa', d.ementa, 'carga_horaria', d.carga_horaria,
        -- data: o que foi digitado; se vazio, as datas dos encontros marcados na disciplina (06/04, 13/04/2027)
        'periodo', coalesce(d.periodo, (select string_agg(to_char(e.data, 'DD/MM'), ', ' order by e.data) || to_char(max(e.data), '/YYYY')
                                        from public.part_encontros e where e.id = any(d.encontros))),
        'docentes', (select coalesce(jsonb_agg(jsonb_build_object('nome', o.nome, 'titulacao', o.titulacao, 'instituicao', o.instituicao) order by dd.ordem, o.nome), '[]')
                     from public.cert_disciplina_docentes dd join public.cert_docentes o on o.id = dd.docente_id where dd.disciplina_id = d.id))
      order by d.ordem, d.nome) filter (where d.id is not null), '[]'),
    'carga_total', coalesce(sum(d.carga_horaria), 0),
    'extras', coalesce((select c.extras from public.cert_cursos c where c.evento_id = p_evento), '[]'),
    'ementa', coalesce((select c.verso_ementa from public.cert_cursos c where c.evento_id = p_evento), false))
  from public.cert_disciplinas d
  where d.evento_id = p_evento and (nullif(p_modulo, '') is null or coalesce(d.modulo, '') = p_modulo);
$$;
revoke all on function public.cert_programa(text, text) from public, anon;
grant execute on function public.cert_programa(text, text) to authenticated;

-- ---------------------------------------------------------------- emitir (substitui a do 006)
-- p_modulo: certificado só de um módulo (título "Curso – Módulo", só as disciplinas dele, carga = soma delas).
-- p_periodo: período do módulo, se for diferente do curso.
drop function if exists public.cert_emitir(text, jsonb);
create or replace function public.cert_emitir(p_evento text, p_pessoas jsonb, p_modulo text default null, p_periodo text default null)
returns setof public.cert_emissoes language plpgsql security definer set search_path = public as $$
declare c record; m record; ass jsonb; p jsonb; prog jsonb; carga numeric; curso text; per text; md text := nullif(trim(coalesce(p_modulo, '')), '');
        ano text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY'); r public.cert_emissoes;
begin
  if not public.mutirao_is_member() then raise exception 'sem permissão'; end if;
  select * into c from public.cert_cursos where evento_id = p_evento;
  if not found then raise exception 'configure o certificado desta atividade antes de emitir'; end if;
  select * into m from public.cert_modelos where id = c.modelo_id;
  if not found then raise exception 'escolha o modelo do certificado'; end if;
  if c.aprovacao_tarefa is null or coalesce((select d.data->'approval'->>'status' from public.mutirao_docs d where d.path = 'tasks/' || c.aprovacao_tarefa), '') <> 'approved' then
    raise exception 'a configuração do certificado ainda não foi aprovada no Mutirão';
  end if;
  prog := public.cert_programa(p_evento, md);
  if md is not null and jsonb_array_length(prog->'disciplinas') = 0 then raise exception 'o módulo "%" não tem disciplinas', md; end if;
  carga := case when md is not null then (prog->>'carga_total')::numeric else c.carga_horaria end;
  curso := case when md is not null then c.titulo || ' – ' || md else c.titulo end;
  per := coalesce(nullif(trim(coalesce(p_periodo, '')), ''), c.periodo);
  select coalesce(jsonb_agg(jsonb_build_object('nome', s.nome, 'cargo', s.cargo, 'assinatura', s.assinatura) order by array_position(c.signatarios, s.id)), '[]')
    into ass from public.cert_signatarios s where s.id = any(c.signatarios);
  for p in select * from jsonb_array_elements(p_pessoas) loop
    if exists (select 1 from public.cert_emissoes e where e.evento_id = p_evento and e.email = lower(p->>'email') and coalesce(e.modulo, '') = coalesce(md, '')) then continue; end if;
    insert into public.cert_emissoes (numero, codigo, evento_id, email, nome, modulo, dados, emitido_por)
    values ('EP-' || ano || '-' || lpad(nextval('public.cert_numero_seq')::text, 6, '0'),
            upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
            p_evento, lower(p->>'email'), p->>'nome', md,
            jsonb_build_object('curso', curso, 'modulo', md, 'tipo_atividade', c.tipo_atividade, 'carga_horaria', carga, 'periodo', per,
              'modalidade', c.modalidade, 'programacao', c.programacao, 'frequencia', p->'frequencia', 'presencas', p->'presencas', 'encontros', p->'encontros',
              'verso_tipo', coalesce(c.verso_tipo, 'texto'), 'verso_imagem', c.verso_imagem,
              'programa', case when coalesce(c.verso_tipo, 'texto') = 'programa' or md is not null then prog end,
              'modelo', jsonb_build_object('titulo', m.titulo, 'tipo', m.tipo, 'texto', m.texto, 'verso', m.verso,
                'fundo_frente', m.fundo_frente, 'fundo_verso', m.fundo_verso, 'moldura', coalesce(m.moldura, true)), 'assinaturas', ass),
            coalesce((select email from auth.users where id = auth.uid()), ''))
    returning * into r;
    return next r;
  end loop;
end $$;
revoke all on function public.cert_emitir(text, jsonb, text, text) from public, anon;
grant execute on function public.cert_emitir(text, jsonb, text, text) to authenticated;

-- ---------------------------------------------------------------- salvar o programa de uma vez (portal de participantes)
-- p_disciplinas: [{modulo, nome, ementa, carga_horaria, periodo, encontros:[ids], docentes:[{nome, titulacao, instituicao}]}], na ordem.
-- Docente com o mesmo nome (sem diferença de maiúsculas) é o mesmo cadastro; titulação e instituição preenchidas atualizam o cadastro.
-- Tudo numa transação: ou salva o programa inteiro, ou nada.
create or replace function public.cert_programa_salvar(p_evento text, p_disciplinas jsonb, p_extras jsonb default '[]', p_ementa boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; o jsonb; i int := 0; k int; did uuid; oid uuid; quem text := coalesce((select email from auth.users where id = auth.uid()), '');
begin
  if not public.mutirao_is_member() then raise exception 'sem permissão'; end if;
  if not exists (select 1 from public.cert_cursos where evento_id = p_evento) then raise exception 'salve os dados do certificado antes do programa'; end if;
  update public.cert_cursos set extras = coalesce(p_extras, '[]'), verso_ementa = coalesce(p_ementa, false), atualizado_em = now(), atualizado_por = quem
   where evento_id = p_evento;
  delete from public.cert_disciplinas where evento_id = p_evento;
  for x in select * from jsonb_array_elements(coalesce(p_disciplinas, '[]')) loop
    if nullif(trim(coalesce(x->>'nome', '')), '') is null then continue; end if;
    i := i + 1;
    insert into public.cert_disciplinas (evento_id, ordem, modulo, nome, ementa, carga_horaria, periodo, encontros, atualizado_por)
    values (p_evento, i, nullif(trim(coalesce(x->>'modulo', '')), ''), trim(x->>'nome'), nullif(trim(coalesce(x->>'ementa', '')), ''),
            nullif(replace(coalesce(x->>'carga_horaria', ''), ',', '.'), '')::numeric, nullif(trim(coalesce(x->>'periodo', '')), ''),
            coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(x->'encontros', '[]')) v), '{}'), quem)
    returning id into did;
    k := 0;
    for o in select * from jsonb_array_elements(coalesce(x->'docentes', '[]')) loop
      if nullif(trim(coalesce(o->>'nome', '')), '') is null then continue; end if;
      insert into public.cert_docentes (nome, titulacao, instituicao, atualizado_por)
      values (trim(o->>'nome'), nullif(trim(coalesce(o->>'titulacao', '')), ''), nullif(trim(coalesce(o->>'instituicao', '')), ''), quem)
      on conflict (lower(nome)) do update set
        titulacao = coalesce(excluded.titulacao, cert_docentes.titulacao), instituicao = coalesce(excluded.instituicao, cert_docentes.instituicao),
        atualizado_em = now(), atualizado_por = quem
      returning id into oid;
      insert into public.cert_disciplina_docentes (disciplina_id, docente_id, ordem) values (did, oid, k) on conflict do nothing;
      k := k + 1;
    end loop;
  end loop;
  return public.cert_programa(p_evento, null);
end $$;
revoke all on function public.cert_programa_salvar(text, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.cert_programa_salvar(text, jsonb, jsonb, boolean) to authenticated;
