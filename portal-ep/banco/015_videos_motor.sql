-- 015_videos_motor.sql · modo enxuto dos vídeos (decisão do responsável, 04/12/2026)
-- Estilos que têm motor pronto (servicos/videos/motores/) seguem um caminho mais barato:
--   logos → roteiro (cenas) → previa (rascunho 360p com voz local, ajuste por cena) → voz (ElevenLabs, só depois do
--   rascunho aprovado) → final (1080p, só com tudo aprovado) → entregue.
-- A IA só escreve o roteiro em dados (roteiro.json); quem desenha é o motor. Nada de "imagem" com IA.
-- Re-executável. Rodar depois de 013 e antes de 090.

-- 1. Quais estilos têm motor (o operador só usa o modo enxuto para estes) ------------------------------
insert into public.video_config (chave, valor) values ('estilos_motor', '["riso-dossie","riso-vozes"]')
on conflict (chave) do nothing;
-- Para mudar: update public.video_config set valor = '["riso-dossie","riso-vozes","outro"]' where chave = 'estilos_motor';

-- 2. Pedido de animação num estilo com motor nasce no fluxo "motor" --------------------------------------------
create or replace function public.video_fluxo_motor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.fluxo, 'animacao') = 'animacao' and exists (
       select 1 from video_config c, jsonb_array_elements_text(c.valor::jsonb) e
        where c.chave = 'estilos_motor' and e = new.estilo) then
    new.fluxo := 'motor';
  end if;
  return new;
end $$;
revoke all on function public.video_fluxo_motor() from public, anon, authenticated;
drop trigger if exists video_fluxo_motor on public.video_pedidos;
create trigger video_fluxo_motor before insert on public.video_pedidos
  for each row execute function public.video_fluxo_motor();

-- 3. Próxima etapa de cada fluxo ------------------------------------------------------------------------------
create or replace function public.video_proxima(fluxo text, etapa text) returns text
language sql immutable as $$
  select case when fluxo = 'edicao' then
           case etapa when 'arquivos' then 'montagem' when 'montagem' then 'previa' when 'previa' then 'final' else 'entregue' end
         when fluxo = 'motor' then
           case etapa when 'logos' then 'roteiro' when 'roteiro' then 'previa' when 'previa' then 'voz'
                      when 'voz' then 'final' else 'entregue' end
         else video_proxima(etapa) end;
$$;

-- 4. Voltar a uma etapa anterior, agora também no fluxo "motor" (ao roteiro ou ao rascunho) ----------------------
create or replace function public.video_voltar(codigo text, pedido uuid, destino text, quem text default 'equipe')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos; ordem text[]; oa text[] := array['logos','roteiro','direcao','voz','imagem','previa','final','entregue'];
        oe text[] := array['arquivos','montagem','previa','final','entregue'];
        om text[] := array['logos','roteiro','previa','voz','final','entregue'];
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.estado = 'rodando' then raise exception 'espere a etapa atual terminar para voltar'; end if;
  if p.fluxo = 'motor' then
    if destino not in ('roteiro','previa') then raise exception 'neste tipo de pedido so da para voltar ao roteiro ou ao rascunho'; end if;
    if array_position(om, p.etapa) <= array_position(om, destino) then raise exception 'o pedido ainda nao passou dessa etapa'; end if;
    if destino = 'roteiro' and not (p.conteudo ? 'cenas') then raise exception 'nao ha roteiro salvo neste pedido'; end if;
    update video_pedidos set etapa = destino, estado = 'aprovar', ajuste_texto = null, atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Voltou de ' || p.etapa || ' para '
             || case destino when 'roteiro' then 'o roteiro' else 'o rascunho' end || ' (as etapas seguintes serão refeitas)')
     where id = pedido;
    return;
  end if;
  if p.fluxo = 'edicao' then
    if destino not in ('arquivos','montagem') then raise exception 'na edicao so da para voltar aos arquivos ou ao roteiro de edicao'; end if;
    if array_position(oe, p.etapa) <= array_position(oe, destino) then raise exception 'o pedido ainda nao passou dessa etapa'; end if;
    update video_pedidos set etapa = destino, estado = case destino when 'arquivos' then 'fila' else 'aprovar' end, ajuste_texto = null,
           atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Voltou de ' || p.etapa || ' para '
             || case destino when 'arquivos' then 'os arquivos e o som' else 'o roteiro de edição' end || ' (as etapas seguintes serão refeitas)')
     where id = pedido;
    return;
  end if;
  ordem := oa;
  if destino not in ('roteiro','direcao','imagem') then raise exception 'so da para voltar ao roteiro, a direcao de voz ou a imagem'; end if;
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
revoke all on function public.video_voltar(text, uuid, text, text) from public, anon;
grant execute on function public.video_voltar(text, uuid, text, text) to authenticated;
