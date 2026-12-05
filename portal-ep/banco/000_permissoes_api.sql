-- 000_permissoes_api.sql · permissões da API do Supabase (rodar ANTES de 001)
-- Projetos Supabase criados a partir do fim de 2026 não dão mais acesso automático da API
-- (anon, authenticated, service_role) às tabelas novas do esquema public. As migrações 001–090 foram
-- escritas e testadas no modelo antigo: tudo liberado por padrão, fechado pelas regras (RLS) e pelos
-- "revoke" de cada migração. Este arquivo devolve o modelo antigo. Re-executável.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
