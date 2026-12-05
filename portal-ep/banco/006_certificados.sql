-- 006_certificados.sql · certificados próprios da Escola
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: participantes/certificados.sql participantes/certificados-fundos.sql


-- ======================================================================
-- origem: legado/participantes/certificados.sql
-- ======================================================================
-- Certificados próprios da Escola do Parlamento (fora do Sympla), no portal de participantes.
-- Projeto credenciamento-ep no Supabase (o mesmo do Mutirão e do histórico de participantes).
--
-- Como usar: Supabase → SQL Editor → New query → cole este arquivo inteiro → Run.
-- Pode rodar de novo sem perder dados. Rode depois do participantes.sql.
--
-- O que cria:
--   cert_signatarios  quem assina (nome, cargo e imagem da assinatura)
--   cert_modelos      texto do certificado, com campos como {nome}, {curso} e {carga_horaria}
--   cert_cursos       a configuração do certificado de cada atividade: título, carga horária, período, programação, assinaturas
--   cert_emissoes     cada certificado emitido, com número de emissão e código de validação
--   cert_acessos      registro de quem abriu ou validou cada certificado
--
-- Quem grava: membros do Mutirão, pelo portal de participantes.
-- Quem lê sem login: só pelas funções cert_documento e cert_validar, que exigem o código do certificado
-- (12 letras e números sorteados, de 0 a 9 e de A a F). Ninguém de fora lista certificados nem vê e-mails.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tabelas

create table if not exists public.cert_signatarios (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cargo text not null,
  assinatura text,                -- imagem da assinatura em texto (data:image/png;base64,...), até ~300 KB
  ordem int default 0,
  ativo boolean default true,
  atualizado_em timestamptz default now(),
  atualizado_por text
);

create table if not exists public.cert_modelos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  tipo text not null default 'certificado',     -- certificado | declaracao | diploma
  titulo text not null default 'Certificado',   -- o que aparece no alto do documento
  texto text not null,                           -- frente, com campos {nome} {curso} {tipo_atividade} {periodo} {modalidade} {carga_horaria} {frequencia} {data_emissao}
  verso boolean default true,                    -- imprime o verso com a programação
  ativo boolean default true,
  atualizado_em timestamptz default now(),
  atualizado_por text
);

create table if not exists public.cert_cursos (
  evento_id text primary key references public.part_eventos(id) on delete cascade,
  modelo_id uuid references public.cert_modelos(id),
  titulo text,                    -- nome da atividade no certificado (padrão: nome do Sympla)
  tipo_atividade text,            -- curso, seminário, oficina…
  carga_horaria numeric,
  periodo text,                   -- "de 3 a 24 de novembro de 2026"
  modalidade text,
  programacao text,               -- conteúdo programático, docentes, encontros (vai no verso)
  freq_minima numeric,            -- se vazio, usa a da atividade (padrão 75%)
  signatarios uuid[] default '{}',
  aprovacao_tarefa text,          -- id da tarefa de aprovação no Mutirão
  aprovacao_versao text,          -- marca da configuração que foi para aprovação (se mudar, precisa aprovar de novo)
  observacoes text,
  atualizado_em timestamptz default now(),
  atualizado_por text
);

alter table public.cert_cursos add column if not exists aprovacao_versao text;

create sequence if not exists public.cert_numero_seq;

create table if not exists public.cert_emissoes (
  id uuid primary key default gen_random_uuid(),
  numero text unique not null,    -- número de emissão: EP-2026-000123
  codigo text unique not null,    -- código de validação (vai no link e no QR)
  evento_id text not null,
  email text not null,
  nome text not null,             -- como está no certificado (pode ser corrigido antes de emitir)
  dados jsonb not null,           -- tudo o que foi impresso: curso, carga, período, programação, frequência, modelo, assinaturas
  emitido_em timestamptz default now(),
  emitido_por text,
  vias int default 0,             -- quantas vezes o certificado foi aberto pelo link
  revogado boolean default false,
  revogado_motivo text,
  revogado_em timestamptz,
  unique (evento_id, email)
);
create index if not exists cert_emissoes_evento on public.cert_emissoes(evento_id);
create index if not exists cert_emissoes_email on public.cert_emissoes(email);

create table if not exists public.cert_acessos (
  id bigserial primary key,
  emissao_id uuid references public.cert_emissoes(id) on delete cascade,
  tipo text not null,             -- documento | validacao
  em timestamptz default now(),
  agente text
);
create index if not exists cert_acessos_emissao on public.cert_acessos(emissao_id);

-- ---------------------------------------------------------------- regras de acesso

alter table public.cert_signatarios enable row level security;
alter table public.cert_modelos     enable row level security;
alter table public.cert_cursos      enable row level security;
alter table public.cert_emissoes    enable row level security;
alter table public.cert_acessos     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['cert_signatarios','cert_modelos','cert_cursos','cert_emissoes','cert_acessos'] loop
    execute format('drop policy if exists "membros leem" on public.%I', t);
    execute format('create policy "membros leem" on public.%I for select to authenticated using (public.mutirao_is_member())', t);
  end loop;
  foreach t in array array['cert_signatarios','cert_modelos','cert_cursos'] loop
    execute format('drop policy if exists "membros gravam" on public.%I', t);
    execute format('create policy "membros gravam" on public.%I for all to authenticated using (public.mutirao_is_member()) with check (public.mutirao_is_member())', t);
  end loop;
end $$;
-- emissões: só pelas funções abaixo (número e código saem do banco, ninguém escolhe)
drop policy if exists "membros revogam" on public.cert_emissoes;
create policy "membros revogam" on public.cert_emissoes for update to authenticated
  using (public.mutirao_is_member()) with check (public.mutirao_is_member());

grant select, insert, update, delete on public.cert_signatarios, public.cert_modelos, public.cert_cursos to authenticated;
grant select, update on public.cert_emissoes to authenticated;
grant select on public.cert_acessos to authenticated;

-- ---------------------------------------------------------------- emitir (membros)
-- Recebe a atividade e a lista de pessoas [{email, nome, frequencia, presencas, encontros}] e grava uma emissão para cada uma
-- que ainda não tem. O "dados" de cada emissão é a fotografia do que foi impresso, com as assinaturas da época.
create or replace function public.cert_emitir(p_evento text, p_pessoas jsonb)
returns setof public.cert_emissoes language plpgsql security definer set search_path = public as $$
declare c record; m record; ass jsonb; p jsonb; ano text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY'); r public.cert_emissoes;
begin
  if not public.mutirao_is_member() then raise exception 'sem permissão'; end if;
  select * into c from public.cert_cursos where evento_id = p_evento;
  if not found then raise exception 'configure o certificado desta atividade antes de emitir'; end if;
  select * into m from public.cert_modelos where id = c.modelo_id;
  if not found then raise exception 'escolha o modelo do certificado'; end if;
  if c.aprovacao_tarefa is null or coalesce((select d.data->'approval'->>'status' from public.mutirao_docs d where d.path = 'tasks/' || c.aprovacao_tarefa), '') <> 'approved' then
    raise exception 'a configuração do certificado ainda não foi aprovada no Mutirão';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('nome', s.nome, 'cargo', s.cargo, 'assinatura', s.assinatura) order by array_position(c.signatarios, s.id)), '[]')
    into ass from public.cert_signatarios s where s.id = any(c.signatarios);
  for p in select * from jsonb_array_elements(p_pessoas) loop
    if exists (select 1 from public.cert_emissoes e where e.evento_id = p_evento and e.email = lower(p->>'email')) then continue; end if;
    insert into public.cert_emissoes (numero, codigo, evento_id, email, nome, dados, emitido_por)
    values ('EP-' || ano || '-' || lpad(nextval('public.cert_numero_seq')::text, 6, '0'),
            upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
            p_evento, lower(p->>'email'), p->>'nome',
            jsonb_build_object('curso', c.titulo, 'tipo_atividade', c.tipo_atividade, 'carga_horaria', c.carga_horaria, 'periodo', c.periodo,
              'modalidade', c.modalidade, 'programacao', c.programacao, 'frequencia', p->'frequencia', 'presencas', p->'presencas', 'encontros', p->'encontros',
              'modelo', jsonb_build_object('titulo', m.titulo, 'tipo', m.tipo, 'texto', m.texto, 'verso', m.verso), 'assinaturas', ass),
            coalesce((select email from auth.users where id = auth.uid()), ''))
    returning * into r;
    return next r;
  end loop;
end $$;
revoke all on function public.cert_emitir(text, jsonb) from public, anon;
grant execute on function public.cert_emitir(text, jsonb) to authenticated;

-- ---------------------------------------------------------------- ver e validar (qualquer pessoa, com o código)
create or replace function public.cert_documento(p_codigo text, p_agente text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e public.cert_emissoes;
begin
  select * into e from public.cert_emissoes where codigo = upper(trim(p_codigo));
  if not found then return null; end if;
  insert into public.cert_acessos (emissao_id, tipo, agente) values (e.id, 'documento', left(p_agente, 200));
  update public.cert_emissoes set vias = vias + 1 where id = e.id;
  return jsonb_build_object('numero', e.numero, 'codigo', e.codigo, 'nome', e.nome, 'emitido_em', e.emitido_em, 'revogado', e.revogado,
                            'revogado_motivo', e.revogado_motivo, 'dados', e.dados);
end $$;

create or replace function public.cert_validar(p_numero text, p_codigo text, p_agente text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e public.cert_emissoes;
begin
  select * into e from public.cert_emissoes where codigo = upper(trim(p_codigo)) and (p_numero is null or p_numero = '' or numero = upper(trim(p_numero)));
  if not found then return jsonb_build_object('valido', false); end if;
  insert into public.cert_acessos (emissao_id, tipo, agente) values (e.id, 'validacao', left(p_agente, 200));
  return jsonb_build_object('valido', not e.revogado, 'revogado', e.revogado, 'numero', e.numero, 'nome', e.nome, 'emitido_em', e.emitido_em,
    'curso', e.dados->>'curso', 'tipo_atividade', e.dados->>'tipo_atividade', 'carga_horaria', e.dados->>'carga_horaria', 'periodo', e.dados->>'periodo');
end $$;
revoke all on function public.cert_documento(text, text) from public;
revoke all on function public.cert_validar(text, text, text) from public;
grant execute on function public.cert_documento(text, text) to anon, authenticated;
grant execute on function public.cert_validar(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------- o Mutirão continua contando certificados pela visão de resumo
-- Agora conta os do Sympla (part_certificados) e os emitidos aqui (cert_emissoes, sem os revogados), sem repetir pessoa.
create or replace view public.part_resumo_evento with (security_invoker = true) as
with validas as (
  select evento_id, email, bool_or(checkin_sympla) as sympla
  from public.part_inscricoes where valida group by evento_id, email
), enc as (
  select e.id as evento_id, greatest(count(n.id), 1) as encontros,
         case when count(n.id) = 0 then (e.inicio::date <= (now() at time zone 'America/Sao_Paulo')::date)::int
              else count(n.id) filter (where n.data <= (now() at time zone 'America/Sao_Paulo')::date) end as realizados
  from public.part_eventos e left join public.part_encontros n on n.evento_id = e.id group by e.id, e.inicio
), pres as (
  select evento_id, email, count(*) filter (where presente) as presencas
  from public.part_presencas group by evento_id, email
), certs as (
  select evento_id, email from public.part_certificados
  union select evento_id, email from public.cert_emissoes where not revogado
)
select e.id as evento_id, e.nome, e.inicio, e.tipo, e.modalidade, e.temas, e.publico, e.programa, e.imagem,
       coalesce(e.freq_minima, 75) as freq_minima, enc.encontros, enc.realizados,
       count(v.email) as inscritos,
       count(v.email) filter (where coalesce(p.presencas, 0) > 0 or v.sympla) as presentes,
       (select count(*) from certs c where c.evento_id = e.id) as certificados
from public.part_eventos e
join enc on enc.evento_id = e.id
left join validas v on v.evento_id = e.id
left join pres p on p.evento_id = e.id and p.email = v.email
group by e.id, enc.encontros, enc.realizados;
grant select on public.part_resumo_evento to authenticated;

-- ---------------------------------------------------------------- ponto de partida (só se ainda não houver nada)
insert into public.cert_modelos (nome, tipo, titulo, texto, verso)
select 'Certificado de participação', 'certificado', 'Certificado',
  'Certificamos que {nome} participou do(a) {tipo_atividade} “{curso}”, promovido(a) pela Escola do Parlamento da Câmara Municipal de São Paulo, realizado(a) {periodo}, na modalidade {modalidade}, com carga horária de {carga_horaria} horas e frequência de {frequencia}.',
  true
where not exists (select 1 from public.cert_modelos);

insert into public.cert_signatarios (nome, cargo, ordem)
select 'Maria Exemplo', 'Diretora-Presidente da Escola do Parlamento', 1
where not exists (select 1 from public.cert_signatarios);


-- ======================================================================
-- origem: legado/participantes/certificados-fundos.sql
-- ======================================================================
-- Certificados com frente e verso a partir de imagem de fundo (20/11/2026)
-- Rode no projeto credenciamento-ep, no SQL Editor, depois do certificados.sql. Pode rodar de novo.
--
-- Modelo: imagem de fundo da frente e do verso (a arte do certificado, já com moldura e marcas, se quiserem),
-- e se a moldura desenhada pelo portal continua por cima.
-- Atividade: o verso pode ser o texto da programação (como hoje), uma tabela colada do Excel ou uma imagem.
-- As imagens ficam no bucket público "cert-fundos": o certificado é aberto sem login por quem o recebeu,
-- então o fundo precisa ser público. São só a arte do documento, sem dados de ninguém.

alter table public.cert_modelos add column if not exists fundo_frente text;
alter table public.cert_modelos add column if not exists fundo_verso text;
alter table public.cert_modelos add column if not exists moldura boolean default true;
alter table public.cert_cursos add column if not exists verso_tipo text default 'texto';   -- texto | tabela | imagem
alter table public.cert_cursos add column if not exists verso_imagem text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cert-fundos', 'cert-fundos', true, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 6291456, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "cert-fundos: equipe envia" on storage.objects;
drop policy if exists "cert-fundos: equipe troca" on storage.objects;
drop policy if exists "cert-fundos: equipe apaga" on storage.objects;
create policy "cert-fundos: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()));
create policy "cert-fundos: equipe troca" on storage.objects for update to authenticated
  using (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()))
  with check (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()));
create policy "cert-fundos: equipe apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()));

-- a emissão passa a guardar os fundos e o tipo de verso junto com o certificado (igual ao resto: o documento emitido não muda depois)
create or replace function public.cert_emitir(p_evento text, p_pessoas jsonb)
returns setof public.cert_emissoes language plpgsql security definer set search_path = public as $$
declare c record; m record; ass jsonb; p jsonb; ano text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY'); r public.cert_emissoes;
begin
  if not public.mutirao_is_member() then raise exception 'sem permissão'; end if;
  select * into c from public.cert_cursos where evento_id = p_evento;
  if not found then raise exception 'configure o certificado desta atividade antes de emitir'; end if;
  select * into m from public.cert_modelos where id = c.modelo_id;
  if not found then raise exception 'escolha o modelo do certificado'; end if;
  if c.aprovacao_tarefa is null or coalesce((select d.data->'approval'->>'status' from public.mutirao_docs d where d.path = 'tasks/' || c.aprovacao_tarefa), '') <> 'approved' then
    raise exception 'a configuração do certificado ainda não foi aprovada no Mutirão';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('nome', s.nome, 'cargo', s.cargo, 'assinatura', s.assinatura) order by array_position(c.signatarios, s.id)), '[]')
    into ass from public.cert_signatarios s where s.id = any(c.signatarios);
  for p in select * from jsonb_array_elements(p_pessoas) loop
    if exists (select 1 from public.cert_emissoes e where e.evento_id = p_evento and e.email = lower(p->>'email')) then continue; end if;
    insert into public.cert_emissoes (numero, codigo, evento_id, email, nome, dados, emitido_por)
    values ('EP-' || ano || '-' || lpad(nextval('public.cert_numero_seq')::text, 6, '0'),
            upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
            p_evento, lower(p->>'email'), p->>'nome',
            jsonb_build_object('curso', c.titulo, 'tipo_atividade', c.tipo_atividade, 'carga_horaria', c.carga_horaria, 'periodo', c.periodo,
              'modalidade', c.modalidade, 'programacao', c.programacao, 'frequencia', p->'frequencia', 'presencas', p->'presencas', 'encontros', p->'encontros',
              'verso_tipo', coalesce(c.verso_tipo, 'texto'), 'verso_imagem', c.verso_imagem,
              'modelo', jsonb_build_object('titulo', m.titulo, 'tipo', m.tipo, 'texto', m.texto, 'verso', m.verso,
                'fundo_frente', m.fundo_frente, 'fundo_verso', m.fundo_verso, 'moldura', coalesce(m.moldura, true)), 'assinaturas', ass),
            coalesce((select email from auth.users where id = auth.uid()), ''))
    returning * into r;
    return next r;
  end loop;
end $$;
revoke all on function public.cert_emitir(text, jsonb) from public, anon;
grant execute on function public.cert_emitir(text, jsonb) to authenticated;

