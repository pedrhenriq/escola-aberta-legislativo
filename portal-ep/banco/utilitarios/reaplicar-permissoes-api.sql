-- reaplicar-permissoes-api.sql · conserto único do ERP EP (04/12/2026), que recebeu 001–090 antes do 000.
-- Libera a API como no Supabase antigo e reaplica todos os revoke das migrações. Re-executável.

-- 000_permissoes_api.sql · permissões da API do Supabase (rodar ANTES de 001)
-- Projetos Supabase criados a partir do fim de 2026 não dão mais acesso automático da API
-- (anon, authenticated, service_role) às tabelas novas do esquema public. As migrações 001–090 foram
-- escritas e testadas no modelo antigo: tudo liberado por padrão, fechado pelas regras (RLS) e pelos
-- "revoke" de cada migração. Este arquivo devolve o modelo antigo. Re-executável.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

grant all on all tables    in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;

-- revoke de cada migração, na ordem
revoke all on function public.mutirao_restaurar(bigint), public.mutirao_voltar_versao(bigint) from public;
revoke execute on function public.part_lista(jsonb,int,int), public.part_lista_resumo(jsonb), public.part_grupos(jsonb,text) from public, anon;
revoke all on function public.cert_emitir(text, jsonb) from public, anon;
revoke all on function public.cert_documento(text, text) from public;
revoke all on function public.cert_validar(text, text, text) from public;
revoke all on function public.cert_emitir(text, jsonb) from public, anon;
revoke all on function public.mail_descadastrar(text) from public;
revoke all on function public.aval_formulario(text) from public;
revoke all on function public.aval_responder(text, jsonb, text) from public;
revoke all on function public.designer_guardar(uuid, text, text, text, text, jsonb, text) from public, anon;
revoke all on public.perfis, public.editais, public.candidaturas, public.historico, public.entendimentos, public.motivos_extra from anon;
revoke execute on function public.meu_papel(), public.membro() from public, anon;
revoke all on public.video_pedidos, public.video_config, public.video_operador from anon, authenticated;
revoke all on function public.video_codigo_ok(text) from public, anon, authenticated;
revoke all on public.video_pastas from anon, authenticated;
revoke all on function public.video_codigo_ok(text) from public, anon, authenticated;
revoke all on function public.video_autorizador_id() from public, anon, authenticated;
revoke all on function public.video_pedido_autorizacao() from public, anon, authenticated;
revoke all on function public.video_decisao_mutirao() from public, anon, authenticated;
revoke execute on function public.mail_opcoes() from public, anon;
do $$
declare f text;
begin
  foreach f in array array[
    'video_entrar(text)', 'video_listar(text)', 'video_criar(text, jsonb)', 'video_anexos(text, uuid, jsonb, jsonb)',
    'video_decidir(text, uuid, text, text, text, jsonb, text)', 'video_pedir_links(text, uuid, text)',
    'video_voltar(text, uuid, text, text)', 'video_trocar_logos(text, uuid, jsonb, text)',
    'video_assinatura(text, uuid, text, text)', 'video_prefeitura(text, uuid, text, text)', 'video_listar_pastas(text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
