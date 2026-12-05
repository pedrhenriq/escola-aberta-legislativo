-- Portal de participantes online com as telas do computador da Escola (20/11/2026)
-- Rode no projeto credenciamento-ep (Mutirão e participantes), no SQL Editor, DEPOIS de participantes.sql.
-- Pode rodar de novo sem problema; não apaga dados.
--
-- O que muda:
--   • part_pessoas e part_eventos ganham colunas que o Mac já calcula (temas, tipos, anos, modalidade, contagens…),
--     para o portal filtrar e agrupar como o localhost:3100.
--   • part_painel: os números do Painel que o Mac publica (sem e-mails nem nomes; só categorias e contagens).
--   • part_notas: notas da equipe sobre cada pessoa (decisão de responsável: as notas sobem; respostas completas
--     dos formulários e endereço continuam só no Mac).
--   • part_edicoes: fila de mudanças feitas no portal (encontros, frequência mínima, tipo, temas, notas, nova
--     atividade, certificados registrados, pedido de sincronização…). O Mac lê a fila, aplica e publica de novo.
--   • part_listas: listas de participantes salvas no portal.
--   • Funções de consulta rápida (lista, resumo e categorias) que conferem uma vez só se a pessoa é da equipe.

-- ---------------------------------------------------------------- colunas novas
alter table public.part_pessoas add column if not exists modalidade text;
alter table public.part_pessoas add column if not exists canal text;
alter table public.part_pessoas add column if not exists eixos jsonb default '{}';      -- {"Tema": nº de inscrições}
alter table public.part_pessoas add column if not exists tipos jsonb default '{}';      -- {"Curso livre": 2}
alter table public.part_pessoas add column if not exists anos jsonb default '[]';       -- ["2025","2026"]
alter table public.part_pessoas add column if not exists programas jsonb default '[]';
alter table public.part_pessoas add column if not exists n_com_dado int default 0;
alter table public.part_pessoas add column if not exists faltas_seguidas int default 0;
alter table public.part_pessoas add column if not exists n_campos int;
alter table public.part_pessoas add column if not exists busca text;                    -- nome, e-mails, instituição, cidade, cargo, bairro (sem respostas)

alter table public.part_eventos add column if not exists origem text;
alter table public.part_eventos add column if not exists temas_marcados boolean default false;
alter table public.part_eventos add column if not exists inscritos int default 0;
alter table public.part_eventos add column if not exists validas int default 0;
alter table public.part_eventos add column if not exists com_registro int default 0;
alter table public.part_eventos add column if not exists presentes_n int default 0;
alter table public.part_eventos add column if not exists certificados_n int default 0;

-- ---------------------------------------------------------------- tabelas novas
create table if not exists public.part_painel (
  chave text primary key,        -- 'base', 'filtros', 'estado_mac'
  dados jsonb,
  atualizado_em timestamptz default now()
);

create table if not exists public.part_notas (
  id text primary key,           -- id da nota no Mac
  email text not null,
  texto text not null,
  autor text,
  criado_em timestamp
);
create index if not exists part_notas_email on public.part_notas(email);

create table if not exists public.part_edicoes (
  id bigserial primary key,
  rota text not null,
  corpo jsonb not null default '{}',
  por text,                      -- e-mail de quem pediu (gravado pelo banco)
  criado_em timestamptz not null default now(),
  aplicado_em timestamptz,       -- quando o Mac aplicou
  resultado jsonb,
  erro text
);
create index if not exists part_edicoes_pendentes on public.part_edicoes(id) where aplicado_em is null;

-- só estas mudanças podem entrar na fila (as mesmas ações das telas do Mac)
alter table public.part_edicoes drop constraint if exists part_edicoes_rota_ok;
alter table public.part_edicoes add constraint part_edicoes_rota_ok check (rota in (
  '/api/notas', '/api/notas/apagar', '/api/atividade/criar', '/api/atividade/marcacoes', '/api/atividade/temas',
  '/api/atividade/tipo', '/api/atividade/freq', '/api/atividade/imagem', '/api/atividade/certificados',
  '/api/encontros/criar', '/api/encontros/gerar', '/api/encontros/apagar', '/api/participante/adicionar',
  '/api/sincronizar', '/api/nuvem/sincronizar'));

create or replace function public.part_edicao_autor() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.por := coalesce(public.mutirao_my_email(), new.por);
  new.criado_em := now(); new.aplicado_em := null; new.resultado := null; new.erro := null;
  new.corpo := jsonb_set(coalesce(new.corpo, '{}'), '{autor}', to_jsonb(coalesce(new.corpo->>'autor', new.por)));
  return new;
end $$;
drop trigger if exists part_edicao_autor on public.part_edicoes;
create trigger part_edicao_autor before insert on public.part_edicoes for each row execute function public.part_edicao_autor();

create table if not exists public.part_listas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  filtros jsonb not null default '{}',
  criado_por text,
  criado_em timestamptz default now()
);

-- ---------------------------------------------------------------- regras de acesso
alter table public.part_painel  enable row level security;
alter table public.part_notas   enable row level security;
alter table public.part_edicoes enable row level security;
alter table public.part_listas  enable row level security;

drop policy if exists "membros leem" on public.part_painel;
create policy "membros leem" on public.part_painel for select to authenticated using ((select public.mutirao_is_member()));
drop policy if exists "membros leem" on public.part_notas;
create policy "membros leem" on public.part_notas for select to authenticated using ((select public.mutirao_is_member()));
drop policy if exists "membros leem" on public.part_edicoes;
create policy "membros leem" on public.part_edicoes for select to authenticated using ((select public.mutirao_is_member()));
drop policy if exists "membros pedem" on public.part_edicoes;
create policy "membros pedem" on public.part_edicoes for insert to authenticated with check ((select public.mutirao_is_member()));
drop policy if exists "membros usam listas" on public.part_listas;
create policy "membros usam listas" on public.part_listas for all to authenticated
  using ((select public.mutirao_is_member())) with check ((select public.mutirao_is_member()));

grant select on public.part_painel, public.part_notas, public.part_edicoes to authenticated;
grant insert on public.part_edicoes to authenticated;
grant usage, select on sequence public.part_edicoes_id_seq to authenticated;
grant select, insert, update, delete on public.part_listas to authenticated;

-- ---------------------------------------------------------------- filtros de pessoas (os mesmos do Mac)
drop function if exists public.part_passa(public.part_pessoas, jsonb);
-- f: objeto com os filtros da tela (segmento, regiao, comportamento, estagio, modalidade, vinculo, atuacao, escolaridade,
-- formacao, faixa_etaria, cidade, cargo, uf, zona, bairro, unidade, completude, canal, genero, instituicao, mailing,
-- completo, presenca, certificado, min, programa, multiplicador, eixo, tipo, ano, q)
create or replace function public.part_sem_acento(s text) returns text language sql immutable as $$
  select translate(coalesce(s,''), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')
$$;

-- monta o "onde" da consulta só com os filtros preenchidos (rápido mesmo com 40 mil pessoas)
create or replace function public.part_onde(f jsonb) returns text
language plpgsql immutable as $$
declare w text[] := array['true']; c text; t text; v text;
begin
  f := coalesce(f, '{}');
  foreach c in array array['segmento','regiao','comportamento','estagio','modalidade','vinculo','atuacao','escolaridade','formacao',
                           'faixa_etaria','cidade','cargo','uf','zona','bairro','unidade','completude','canal','genero','instituicao'] loop
    v := f->>c;
    if coalesce(v,'') <> '' then w := w || format('%I = %L', c, v); end if;
  end loop;
  w := w || case f->>'mailing' when 'aceita' then $x$mailing = 'aceita'$x$ when 'recusa' then $x$mailing = 'recusa'$x$
              when 'sem' then 'mailing is null' when 'pode' then $x$(mailing is null or mailing = 'aceita')$x$ else 'true' end;
  w := w || case f->>'completo' when 'sim' then $x$completude = 'Completo'$x$ when 'nao' then $x$completude <> 'Completo'$x$ else 'true' end;
  w := w || case f->>'presenca' when 'sim' then 'n_presencas > 0' when 'nao' then 'n_presencas = 0 and n_com_dado > 0' else 'true' end;
  w := w || case f->>'certificado' when 'sim' then 'n_certificados > 0' when 'nao' then 'coalesce(n_certificados,0) = 0' else 'true' end;
  w := w || format('coalesce(n_validas,0) >= %s', coalesce(nullif(regexp_replace(coalesce(f->>'min',''), '\D', '', 'g'), '')::int, 1));
  if coalesce(f->>'programa','') <> '' then w := w || format('coalesce(programas, %L) ? %L', '[]', f->>'programa'); end if;
  if coalesce(f->>'multiplicador','') = 'sim' then
    w := w || $x$multiplicador in ('Já atua como multiplicador(a)', 'Quer começar', 'Tem interesse')$x$;
  elsif coalesce(f->>'multiplicador','') <> '' then w := w || format('multiplicador = %L', f->>'multiplicador'); end if;
  if coalesce(f->>'eixo','') <> '' then w := w || format('coalesce(eixos, %L) ? %L', '{}', f->>'eixo'); end if;
  if coalesce(f->>'tipo','') <> '' then w := w || format('coalesce(tipos, %L) ? %L', '{}', f->>'tipo'); end if;
  if coalesce(f->>'ano','') <> '' then w := w || format('coalesce(anos, %L) ? %L', '[]', regexp_replace(f->>'ano', '\D', '', 'g')); end if;
  foreach t in array regexp_split_to_array(lower(public.part_sem_acento(coalesce(f->>'q',''))), '\s+') loop
    if t <> '' then w := w || format('coalesce(busca, lower(public.part_sem_acento(coalesce(nome,%L) || %L || email))) like %L', '', ' ', '%' || t || '%'); end if;
  end loop;
  return array_to_string(w, ' and ');
end $$;

-- lista paginada, como /api/pessoas do Mac
create or replace function public.part_lista(f jsonb, pagina int default 1, por_pagina int default 50)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare col text; sentido text; total int; itens jsonb; pp int := least(greatest(coalesce(por_pagina,50),1), 2000);
begin
  if not public.mutirao_is_member() then return null; end if;
  col := case coalesce(f->>'ordem','ultima')
    when 'nome' then 'nome_busca' when 'atividades' then 'n_validas' when 'presencas' then 'n_presencas' when 'taxa' then 'taxa'
    when 'primeira' then 'primeira' when 'faltas' then 'faltas_seguidas' when 'instituicao' then 'instituicao'
    when 'segmento' then 'segmento' when 'comportamento' then 'comportamento' when 'estagio' then 'estagio'
    when 'cidade' then 'cidade' when 'zona' then 'zona' when 'bairro' then 'bairro' when 'certificados' then 'n_certificados'
    when 'completude' then 'n_campos' else 'ultima' end;
  sentido := case when coalesce(f->>'dir','') = 'asc' then 'asc' when coalesce(f->>'dir','') = 'desc' then 'desc'
                  when col in ('nome_busca','instituicao','segmento','cidade','zona','bairro') then 'asc' else 'desc' end;
  execute 'select count(*) from part_pessoas where ' || part_onde(f) into total;
  execute format($q$select coalesce(jsonb_agg(to_jsonb(x) - 'busca' - 'nome_busca'), '[]') from (
      select * from part_pessoas where %3$s
      order by (%1$I is null), %1$I %2$s, nome_busca limit $1 offset $2) x$q$, col, sentido, part_onde(f))
    into itens using pp, (greatest(coalesce(pagina,1),1) - 1) * pp;
  return jsonb_build_object('total', total, 'pagina', greatest(coalesce(pagina,1),1), 'por_pagina', pp, 'itens', itens);
end $$;

-- totais do recorte, como /api/pessoas/resumo
create or replace function public.part_lista_resumo(f jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.mutirao_is_member() then return null; end if;
  execute 'select jsonb_build_object(''pessoas'', count(*), ''inscricoes'', coalesce(sum(n_validas),0),
      ''presenca_pct'', case when sum(n_com_dado) > 0 then round(100.0 * sum(n_presencas) / sum(n_com_dado), 1) end,
      ''aceita_mailing'', count(*) filter (where mailing = ''aceita''), ''recusa_mailing'', count(*) filter (where mailing = ''recusa''),
      ''vieram'', count(*) filter (where n_presencas > 0), ''com_certificado'', count(*) filter (where n_certificados > 0),
      ''completos'', count(*) filter (where completude = ''Completo''))
    from part_pessoas where ' || part_onde(f) into out;
  return out;
end $$;

-- totais por categoria, como /api/grupos
create or replace function public.part_grupos(f jsonb, por text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.mutirao_is_member() then return null; end if;
  if por not in ('instituicao','vinculo','cidade','cargo','segmento','comportamento','estagio','regiao','formacao','atuacao',
                 'escolaridade','faixa_etaria','modalidade','mailing','multiplicador','uf','zona','bairro','unidade','completude',
                 'canal','genero') then por := 'instituicao'; end if;
  execute format($q$select coalesce(jsonb_agg(x order by x.pessoas desc, x.inscricoes desc), '[]') from (
      select %1$I as valor, count(*) as pessoas, coalesce(sum(n_validas),0) as inscricoes,
             case when sum(n_com_dado) > 0 then round(100.0 * sum(n_presencas) / sum(n_com_dado), 1) end as presenca_pct,
             count(*) filter (where n_validas >= 2) as recorrentes,
             count(*) filter (where estagio in ('Novo(a)','Ativo(a)')) as ativos, max(ultima) as ultima
      from part_pessoas where %2$s and coalesce(%1$I, '') <> '' group by 1
      order by 2 desc, 3 desc limit 300) x$q$, por, part_onde(f)) into out;
  return out;
end $$;

revoke execute on function public.part_lista(jsonb,int,int), public.part_lista_resumo(jsonb), public.part_grupos(jsonb,text) from public, anon;
grant execute on function public.part_lista(jsonb,int,int), public.part_lista_resumo(jsonb), public.part_grupos(jsonb,text) to authenticated;
