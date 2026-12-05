-- Atualização 2 do banco de vídeos: links com prazo de 24 h e pedido de "gerar o link de novo".
-- Rodar uma vez no SQL Editor do Supabase de exemplo, depois do banco.sql. Não apaga nada.

alter table public.video_pedidos add column if not exists republicar boolean not null default false;

-- O site pede que o operador publique de novo os arquivos que já foram retirados do servidor.
create or replace function public.video_pedir_links(codigo text, pedido uuid, quem text default 'equipe')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos;
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.republicar then return; end if;
  update video_pedidos set republicar = true, atualizado_em = now(),
         historico = video_hist(p.historico, coalesce(quem,'equipe'), 'Pediu os links dos arquivos de novo')
   where id = pedido;
end $$;
grant execute on function public.video_pedir_links(text, uuid, text) to anon;

-- Pedidos já feitos antes desta atualização: passam a contar o prazo de 24 h a partir da última mudança.
update public.video_pedidos
   set conteudo = conteudo || jsonb_build_object('links', jsonb_build_object(
         'ok', true,
         'publicado_em', to_char(atualizado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"'),
         'expira_em',    to_char((atualizado_em + interval '24 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"')))
 where not (conteudo ? 'links') and conteudo::text like '%/video-saida/%';
