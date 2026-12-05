-- Teste do envio por e-mail (017). Rodar depois de fumaca-cert-programa.sql (usa as emissões dele).
\set ON_ERROR_STOP 1
do $$ declare n int; begin
  -- emissões do teste anterior foram feitas depois do 017? então já estão na fila
  select count(*) into n from public.cert_envios where estado = 'pendente'; if n <> 2 then raise exception 'esperava 2 na fila, veio %', n; end if;
end $$;
set role service_role;
select count(*) as lote from public.cert_envio_lote(290, 50);
select public.cert_envio_marcar(emissao_id, true, null, 'msg1') from public.cert_envio_lote(290, 1);
do $$ declare n int; begin
  select count(*) into n from public.cert_envio_lote(1, 50); if n <> 0 then raise exception 'limite diário de 1 deveria zerar o lote, veio %', n; end if;
  select count(*) into n from public.cert_envio_lote(290, 50); if n <> 1 then raise exception 'esperava 1 pendente, veio %', n; end if;
end $$;
-- três falhas viram 'erro'
select public.cert_envio_marcar(emissao_id, false, '400 email inválido') from public.cert_envio_lote(290, 1);
select public.cert_envio_marcar(emissao_id, false, '400 email inválido') from public.cert_envio_lote(290, 1);
select public.cert_envio_marcar(emissao_id, false, '400 email inválido') from public.cert_envio_lote(290, 1);
reset role;
do $$ begin if (select count(*) from public.cert_envios where estado = 'erro') <> 1 then raise exception 'esperava 1 com erro'; end if; end $$;
-- equipe reenvia; revogar cancela
set role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false),
       set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","email":"equipe@example.com"}', false);
select public.cert_envio_reenviar(array(select emissao_id from public.cert_envios where estado = 'erro'));
update public.cert_emissoes set revogado = true where id = (select emissao_id from public.cert_envios where estado = 'pendente');
reset role;
do $$ begin
  if (select count(*) from public.cert_envios where estado = 'cancelado') <> 1 then raise exception 'revogar deveria cancelar o envio'; end if;
  if (select count(*) from public.cert_envios where estado = 'enviado') <> 1 then raise exception 'esperava 1 enviado'; end if;
end $$;
-- anon e equipe não pegam lote
set role anon;
do $$ begin perform public.cert_envio_lote(); raise exception 'anon não deveria pegar lote'; exception when insufficient_privilege then null; end $$;
reset role;
select 'envio ok' as resultado;
