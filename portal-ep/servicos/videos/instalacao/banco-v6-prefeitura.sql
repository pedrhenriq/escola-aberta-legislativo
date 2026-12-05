-- Atualização 6 do banco de vídeos: logo da Prefeitura de São Paulo como opção deliberada (nunca por padrão).
-- Pode rodar de novo sem problema. Rodar uma vez no SQL Editor do Supabase de exemplo. Não apaga nada.
-- conteudo.prefeitura: 'nao' (padrão), 'junto' (junto com os parceiros) ou 'no_lugar' (no lugar das secretarias parceiras).
-- Mudado depois da prévia, o vídeo entra em ajuste só na assinatura.

create or replace function public.video_prefeitura(codigo text, pedido uuid, opcao text, quem text default 'equipe')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos; nome text; txt text;
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  if opcao not in ('nao','junto','no_lugar') then raise exception 'opcao deve ser nao, junto ou no_lugar'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.estado = 'rodando' then raise exception 'espere a etapa atual terminar para mudar'; end if;
  if coalesce(p.conteudo->>'prefeitura', 'nao') = opcao then return; end if;
  nome := case opcao when 'nao' then 'sem logo da Prefeitura' when 'junto' then 'logo da Prefeitura junto com os parceiros'
                     else 'só o logo da Prefeitura, no lugar das secretarias parceiras' end;
  if p.etapa in ('previa','final','entregue') and p.estado <> 'enviando' then
    txt := 'A equipe mudou o logo da Prefeitura de São Paulo na assinatura final: ' || nome || '. Refaça só a assinatura, '
        || 'seguindo a seção "Logo da Prefeitura de São Paulo" de pedido.md e comum/MARCAS.md (arquivos assets/pmsp_*.png; '
        || 'em fundo escuro, pmsp_neg.png ou pmsp_h_neg.png). Confira num quadro em tamanho real. Não mude mais nada no vídeo.';
    update video_pedidos set conteudo = p.conteudo || jsonb_build_object('prefeitura', opcao),
           etapa = 'previa', estado = 'ajuste', ajuste_texto = txt, ajustes = p.ajustes + 1, atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Assinatura: ' || nome || ' (o vídeo vai ser ajustado só na assinatura)')
     where id = pedido;
  else
    update video_pedidos set conteudo = p.conteudo || jsonb_build_object('prefeitura', opcao), atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Assinatura: ' || nome)
     where id = pedido;
  end if;
end $$;
grant execute on function public.video_prefeitura(text, uuid, text, text) to anon;
