-- Atualização 5 do banco de vídeos: fundo da assinatura final (régua de logos): claro, escuro ou "o estilo decide".
-- Pode rodar de novo sem problema. Rodar uma vez no SQL Editor do Supabase de exemplo. Não apaga nada.
-- Fica em conteudo.assinatura_fundo. Mudado depois da prévia, o vídeo entra em ajuste só na assinatura.

create or replace function public.video_assinatura(codigo text, pedido uuid, fundo text, quem text default 'equipe')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos; antes text; nome text; txt text;
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  if fundo not in ('claro','escuro','estilo') then raise exception 'fundo deve ser claro, escuro ou estilo'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.estado = 'rodando' then raise exception 'espere a etapa atual terminar para mudar o fundo'; end if;
  antes := coalesce(p.conteudo->>'assinatura_fundo', 'estilo');
  if antes = fundo then return; end if;
  nome := case fundo when 'claro' then 'claro' when 'escuro' then 'escuro' else 'o que o estilo pedir' end;
  if p.etapa in ('previa','final','entregue') and p.estado <> 'enviando' then
    txt := 'A equipe definiu o fundo da assinatura final (a régua de logos) como ' || upper(nome) || '. Refaça só a assinatura, '
        || 'seguindo comum/MARCAS.md e a seção "Fundo da assinatura" de pedido.md: fundo claro usa camara_cor.png, ep_cor.png e o arquivo '
        || '"arquivo" de cada parceiro; fundo escuro usa camara_neg.png, ep_neg.png e "arquivo_fundo_escuro" (caixa clara atrás '
        || 'só do parceiro que não tem versão escura). Confira num quadro em tamanho real. Não mude mais nada no vídeo.';
    update video_pedidos set conteudo = p.conteudo || jsonb_build_object('assinatura_fundo', fundo),
           etapa = 'previa', estado = 'ajuste', ajuste_texto = txt, ajustes = p.ajustes + 1, atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Fundo da assinatura: ' || nome || ' (o vídeo vai ser ajustado só na assinatura)')
     where id = pedido;
  else
    update video_pedidos set conteudo = p.conteudo || jsonb_build_object('assinatura_fundo', fundo), atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Fundo da assinatura: ' || nome)
     where id = pedido;
  end if;
end $$;
grant execute on function public.video_assinatura(text, uuid, text, text) to anon;
