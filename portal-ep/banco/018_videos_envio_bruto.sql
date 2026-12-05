-- 018_videos_envio_bruto.sql · envio dos vídeos brutos pela página de Vídeos (pedido do responsável, 2026-12-04)
-- Re-executável. Rodar depois de 015.
--
-- Como funciona:
--   1. Quem é da equipe (os estagiários) escolhe uma pasta e os arquivos na página de Vídeos.
--      Para cada arquivo, o site chama video_envio_pedir(pasta, arquivo, bytes). O banco confere os limites
--      (tamanho por arquivo, total do dia para toda a equipe e número de arquivos por pessoa) e cria o pedido.
--   2. O serviço ep-envios, na ep-servidor (servicos/videos/ferramentas/envios.py), vê o pedido e cria na Oracle
--      um link de envio que só grava aquele arquivo, no bucket ep-videos, e vence em 6 h.
--   3. O navegador manda o arquivo direto para a Oracle por esse link (não passa pelo Supabase nem pelo Netlify)
--      e avisa com video_envio_enviado.
--   4. O serviço confere o tamanho de verdade (maior que o declarado ou que o limite = apagado e recusado),
--      baixa para a pasta de brutos da ep-servidor, apaga do bucket e marca 'recebido'. A pasta aparece no
--      pedido de edição (video_pastas), como antes com o SharePoint.
--
-- Limites (video_config, em texto; mudar com um update):
--   envio_max_mb        tamanho máximo de cada arquivo        padrão 3072 (3 GB)
--   envio_dia_gb        soma de tudo pedido em 24 h, equipe   padrão 20
--   envio_dia_arquivos  arquivos por pessoa em 24 h           padrão 30

insert into public.video_config (chave, valor) values
  ('envio_max_mb', '3072'), ('envio_dia_gb', '20'), ('envio_dia_arquivos', '30')
on conflict (chave) do nothing;
-- Ex.: update public.video_config set valor = '4096' where chave = 'envio_max_mb';

create table if not exists public.video_envios (
  id             uuid primary key default gen_random_uuid(),
  pasta          text not null,
  arquivo        text not null,
  bytes          bigint not null check (bytes > 0),
  estado         text not null default 'pedido'
                 check (estado in ('pedido','liberado','enviado','recebido','recusado','expirado')),
  url            text,          -- link de envio (só quem pediu vê); apagado depois de usado
  par_id         text,          -- id do link na Oracle, para revogar
  objeto         text,          -- caminho no bucket
  erro           text,
  solicitante_id uuid default auth.uid(),
  solicitante    text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create index if not exists video_envios_fila on public.video_envios (estado, criado_em);
create index if not exists video_envios_quem on public.video_envios (solicitante_id, criado_em);
alter table public.video_envios enable row level security;
revoke all on public.video_envios from anon, authenticated;

create or replace function public.video_envio_limite(chave_ text, padrao numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(valor, '')::numeric from video_config where chave = chave_), padrao)
$$;
revoke all on function public.video_envio_limite(text, numeric) from public, anon, authenticated;

-- pede um link de envio; devolve o id do envio
create or replace function public.video_envio_pedir(codigo text, pasta text, arquivo text, bytes bigint, quem text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  p text := btrim(regexp_replace(coalesce(pasta, ''), '\s+', ' ', 'g'));
  a text := btrim(coalesce(arquivo, ''));
  ext text := lower(substring(a from '\.([A-Za-z0-9]+)$'));
  max_b bigint := (public.video_envio_limite('envio_max_mb', 3072) * 1048576)::bigint;
  dia_b bigint := (public.video_envio_limite('envio_dia_gb', 20) * 1073741824)::bigint;
  dia_n int := public.video_envio_limite('envio_dia_arquivos', 30)::int;
  usado bigint; n int; novo uuid;
begin
  if not public.ep_e_equipe() then raise exception 'Entre com a conta da equipe para enviar vídeos.'; end if;
  if p = '' or length(p) > 60 or p !~ '^[[:alnum:]À-ÿ][[:alnum:]À-ÿ _.-]*$' then
    raise exception 'Nome de pasta inválido: use letras, números, espaço, ponto, hífen ou sublinhado (até 60).';
  end if;
  a := regexp_replace(a, '[^[:alnum:]À-ÿ _.()-]', '_', 'g');
  if a = '' or length(a) > 120 or a like '.%' then raise exception 'Nome de arquivo inválido.'; end if;
  if ext is null or ext not in ('mp4', 'mov', 'm4v') then raise exception 'Só vídeos .mp4, .mov ou .m4v.'; end if;
  if bytes is null or bytes <= 0 then raise exception 'Arquivo vazio.'; end if;
  if bytes > max_b then
    raise exception 'O arquivo % tem % MB; o limite é % MB por arquivo.', a, round(bytes / 1048576.0), max_b / 1048576;
  end if;
  perform pg_advisory_xact_lock(hashtext('video_envio_pedir'));
  select coalesce(sum(e.bytes), 0) into usado from video_envios e
   where e.criado_em > now() - interval '24 hours' and e.estado not in ('recusado', 'expirado');
  if usado + bytes > dia_b then
    raise exception 'A equipe já enviou % GB nas últimas 24 h; o limite é % GB. Tente amanhã ou fale com o responsável.',
      round(usado / 1073741824.0, 1), dia_b / 1073741824;
  end if;
  select count(*) into n from video_envios e where e.solicitante_id = auth.uid() and e.criado_em > now() - interval '24 hours';
  if n >= dia_n then raise exception 'Você já pediu % envios nas últimas 24 h (limite).', n; end if;
  insert into video_envios (pasta, arquivo, bytes, solicitante, solicitante_id)
  values (p, a, bytes, nullif(btrim(coalesce(quem, '')), ''), auth.uid()) returning id into novo;
  return novo;
end $$;

-- estado do envio; o link só aparece para quem pediu
create or replace function public.video_envio_ver(codigo text, envio uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e video_envios;
begin
  if not public.ep_e_equipe() then raise exception 'sem acesso'; end if;
  select * into e from video_envios where id = envio;
  if not found then return null; end if;
  return jsonb_build_object('id', e.id, 'estado', e.estado, 'erro', e.erro, 'pasta', e.pasta, 'arquivo', e.arquivo,
    'url', case when e.solicitante_id = auth.uid() and e.estado = 'liberado' then e.url end);
end $$;

-- o navegador avisa que terminou de mandar
create or replace function public.video_envio_enviado(codigo text, envio uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.ep_e_equipe() then raise exception 'sem acesso'; end if;
  update video_envios set estado = 'enviado', atualizado_em = now()
   where id = envio and estado = 'liberado' and solicitante_id = auth.uid();
end $$;

-- envios recentes (para a página mostrar o andamento)
create or replace function public.video_envio_listar(codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.ep_e_equipe() then raise exception 'sem acesso'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'pasta', pasta, 'arquivo', arquivo, 'mb', round(bytes / 1048576.0),
      'estado', estado, 'erro', erro, 'quem', solicitante, 'em', criado_em) order by criado_em desc)
    from (select * from video_envios where criado_em > now() - interval '3 days' order by criado_em desc limit 60) x), '[]');
end $$;

do $$
declare f text;
begin
  foreach f in array array['video_envio_pedir(text, text, text, bigint, text)', 'video_envio_ver(text, uuid)',
                           'video_envio_enviado(text, uuid)', 'video_envio_listar(text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
