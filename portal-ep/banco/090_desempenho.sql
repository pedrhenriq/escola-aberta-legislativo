-- 090_desempenho.sql · regras de acesso calculadas uma vez por consulta. Rodar SEMPRE por último, e de novo depois de qualquer migração nova que crie regras
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: participantes/desempenho.sql


-- ======================================================================
-- origem: legado/participantes/desempenho.sql
-- ======================================================================
-- Desempenho das consultas da equipe (20/11/2026)
-- Rode no projeto credenciamento-ep (Mutirão e participantes), no SQL Editor. Pode rodar de novo sem problema; não apaga dados.
--
-- O problema: as regras de acesso (RLS) perguntavam "esta pessoa é da equipe?" uma vez para CADA linha lida.
-- Com 40 mil participantes, a lista de opções do Mailing passava do limite de tempo do Supabase
-- ("canceling statement due to statement timeout"). Aqui a pergunta passa a ser feita uma vez por consulta,
-- como o próprio Supabase recomenda. O que cada pessoa pode ver ou mudar continua exatamente igual.

-- 1. Em todas as regras do banco que usam mutirao_is_member() ou mutirao_is_admin(), a chamada vira (select ...),
--    que o Postgres calcula uma vez só por consulta.
do $$
declare r record; q text; c text; n int := 0;
  pat constant text := '(?<!SELECT )(?<!SELECT public\.)(public\.)?(mutirao_is_member|mutirao_is_admin)\(\)';
  rep constant text := '(SELECT public.\2())';
begin
  for r in select schemaname, tablename, policyname, qual, with_check from pg_policies
           where schemaname = 'public'
             and (coalesce(qual, '') ~ pat or coalesce(with_check, '') ~ pat) loop
    q := case when r.qual is null then null else regexp_replace(r.qual, pat, rep, 'g') end;
    c := case when r.with_check is null then null else regexp_replace(r.with_check, pat, rep, 'g') end;
    if q is not null then execute format('alter policy %I on %I.%I using (%s)', r.policyname, r.schemaname, r.tablename, q); end if;
    if c is not null then execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, c); end if;
    n := n + 1;
  end loop;
  raise notice 'regras de acesso ajustadas: %', n;
end $$;

-- 2. Opções dos filtros do Mailing: confere uma vez se a pessoa é da equipe e lê a tabela direto,
--    sem passar pela regra linha a linha (quem não é da equipe continua recebendo vazio).
create or replace function public.mail_opcoes()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.mutirao_is_member() then null else jsonb_build_object(
    'segmento',      (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct segmento v from part_pessoas where segmento is not null) x),
    'vinculo',       (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct vinculo v from part_pessoas where vinculo is not null) x),
    'regiao',        (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct regiao v from part_pessoas where regiao is not null) x),
    'zona',          (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct zona v from part_pessoas where zona is not null) x),
    'comportamento', (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct comportamento v from part_pessoas where comportamento is not null) x),
    'estagio',       (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct estagio v from part_pessoas where estagio is not null) x),
    'faixa_etaria',  (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct faixa_etaria v from part_pessoas where faixa_etaria is not null) x),
    'atuacao',       (select coalesce(jsonb_agg(v order by v), '[]') from (select distinct atuacao v from part_pessoas where atuacao is not null) x),
    'cidade',        (select coalesce(jsonb_agg(v order by n desc), '[]') from (select cidade v, count(*) n from part_pessoas where cidade is not null group by 1 order by 2 desc limit 60) x)
  ) end
$$;
revoke execute on function public.mail_opcoes() from public, anon;
grant execute on function public.mail_opcoes() to authenticated;

-- 3. Conferência: deve mostrar as regras com "SELECT public.mutirao_is_member()".
select tablename, policyname, qual from pg_policies
 where schemaname = 'public' and (qual ilike '%mutirao_is_%' or with_check ilike '%mutirao_is_%')
 order by tablename, policyname;

