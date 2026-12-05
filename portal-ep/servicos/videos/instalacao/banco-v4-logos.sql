-- Atualização 4 do banco de vídeos: trocar (ou acrescentar) o logo de um parceiro em qualquer etapa,
-- inclusive depois de aprovado, com uma versão para fundo claro e outra para fundo escuro.
-- Pode rodar de novo sem problema. Rodar uma vez no SQL Editor do Supabase de exemplo. Não apaga nada.
--
-- novos: lista de {"parceiro": "nome como aparece", "arquivo": "<caminho no balde video-entrada>", "fundo": "claro"|"escuro"}

create or replace function public.video_trocar_logos(codigo text, pedido uuid, novos jsonb, quem text default 'equipe')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos; n jsonb; i int; campo text; ps jsonb; nomes text := '';
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  if jsonb_typeof(novos) <> 'array' or jsonb_array_length(novos) = 0 then raise exception 'envie pelo menos um arquivo'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.estado in ('rodando','enviando') then raise exception 'espere a etapa atual terminar para trocar o logo'; end if;
  ps := coalesce(p.parceiros, '[]'::jsonb);
  for n in select * from jsonb_array_elements(novos) loop
    if coalesce(trim(n->>'parceiro'),'') = '' or coalesce(n->>'arquivo','') = '' then raise exception 'falta o parceiro ou o arquivo'; end if;
    if n->>'arquivo' not like pedido::text || '/%' then raise exception 'arquivo fora da pasta do pedido'; end if;
    campo := case when n->>'fundo' = 'escuro' then 'arquivo_escuro' else 'arquivo' end;
    select k - 1 into i from jsonb_array_elements(ps) with ordinality as e(v, k) where v->>'nome' = trim(n->>'parceiro') limit 1;
    if i is null then
      ps := ps || jsonb_build_array(jsonb_build_object('nome', trim(n->>'parceiro'), campo, n->>'arquivo'));
    else
      ps := jsonb_set(ps, array[i::text], (ps->i) || jsonb_build_object(campo, n->>'arquivo'));
    end if;
    nomes := nomes || case when nomes = '' then '' else ', ' end || trim(n->>'parceiro')
             || case when campo = 'arquivo_escuro' then ' (fundo escuro)' else '' end;
    i := null;
  end loop;
  if p.etapa = 'logos' then
    -- ainda na etapa de logos: só prepara de novo e pede aprovação, como sempre
    update video_pedidos set parceiros = ps, estado = 'fila', ajuste_texto = null, atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Logo enviado de novo: ' || nomes)
     where id = pedido;
  else
    update video_pedidos set parceiros = ps, estado = 'fila', atualizado_em = now(),
           conteudo = p.conteudo || jsonb_build_object('trocar_logos',
             coalesce(p.conteudo->'trocar_logos', jsonb_build_object('etapa', p.etapa, 'estado', p.estado))),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Logo trocado: ' || nomes
             || case when p.etapa in ('previa','final','entregue') then ' (o vídeo vai ser ajustado só nos logos)' else '' end)
     where id = pedido;
  end if;
end $$;
grant execute on function public.video_trocar_logos(text, uuid, jsonb, text) to anon;
