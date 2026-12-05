-- Atualização 3 do banco de vídeos: voltar a uma etapa anterior (roteiro, direção de voz ou
-- refazer o vídeo do zero) depois de ter avançado. Pode rodar de novo sem problema. Rodar uma vez no SQL Editor do Supabase de exemplo. Não apaga nada.

create or replace function public.video_voltar(codigo text, pedido uuid, destino text, quem text default 'equipe')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos; ordem text[] := array['logos','roteiro','direcao','voz','imagem','previa','final','entregue'];
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  if destino not in ('roteiro','direcao','imagem') then raise exception 'so da para voltar ao roteiro, a direcao de voz ou a imagem'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.estado = 'rodando' then raise exception 'espere a etapa atual terminar para voltar'; end if;
  if array_position(ordem, p.etapa) <= array_position(ordem, destino) then raise exception 'o pedido ainda nao passou dessa etapa'; end if;
  if destino = 'roteiro' and not (p.conteudo ? 'locucao') then raise exception 'nao ha roteiro salvo neste pedido'; end if;
  if destino = 'direcao' and not (p.conteudo ? 'direcao') then raise exception 'nao ha direcao de voz salva neste pedido'; end if;
  if destino = 'imagem' then
    if not (p.conteudo ? 'voz') then raise exception 'a voz ainda nao foi gerada'; end if;
    update video_pedidos set etapa = 'imagem', estado = 'fila', ajuste_texto = null, atualizado_em = now(),
           conteudo = p.conteudo || '{"refazer_imagem": true}'::jsonb,
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Pediu para refazer o vídeo do zero (a partir da voz aprovada)')
     where id = pedido;
    return;
  end if;
  update video_pedidos set etapa = destino, estado = 'aprovar', ajuste_texto = null, atualizado_em = now(),
         historico = video_hist(p.historico, coalesce(quem,'equipe'),
           'Voltou de ' || p.etapa || ' para ' || case destino when 'roteiro' then 'o roteiro' else 'a direção de voz' end || ' (as etapas seguintes serão refeitas)')
   where id = pedido;
end $$;
grant execute on function public.video_voltar(text, uuid, text, text) to anon;
