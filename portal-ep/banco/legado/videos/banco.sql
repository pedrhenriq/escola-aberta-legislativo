-- Fila do serviço de vídeos da Escola do Parlamento (projeto Supabase da EP)
-- Rodar uma vez no SQL Editor do Supabase. Não mexe em nenhuma tabela existente:
-- tudo aqui começa com "video_".
--
-- Segurança: as tabelas ficam fechadas para o site (RLS sem regras). O site só usa
-- as funções abaixo, e cada uma confere o código de acesso da equipe. O operador
-- (o Mac) usa a chave secreta, que nunca vai para o site.

create extension if not exists pgcrypto with schema extensions;

-- 1. Tabelas -----------------------------------------------------------------
create table if not exists public.video_pedidos (
  id            uuid primary key default gen_random_uuid(),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  titulo        text not null,
  tipo          text,
  estilo        text not null,
  duracao       int  not null default 40,
  briefing      text not null,
  fontes        text,
  voz           text,
  prazo         date,
  solicitante   text,
  parceiros     jsonb not null default '[]',   -- [{"nome":"...", "arquivo":"<id>/parceiros/x.png"}]
  anexos        jsonb not null default '[]',   -- [{"nome":"convite.pdf", "arquivo":"<id>/anexos/convite.pdf"}]
  etapa         text not null default 'logos', -- logos | roteiro | direcao | voz | imagem | previa | final | entregue
  estado        text not null default 'fila',  -- fila | rodando | aprovar | ajuste | erro | feito
  ajuste_texto  text,
  ajustes       int  not null default 0,
  conteudo      jsonb not null default '{}',   -- o que o operador devolve (fatos, locução, links dos arquivos…)
  historico     jsonb not null default '[]'    -- [{"em":"…","quem":"…","texto":"…"}]
);

create table if not exists public.video_config (
  chave text primary key,
  valor text not null
);

create table if not exists public.video_operador (
  id       text primary key,
  visto_em timestamptz not null default now(),
  motor    text,
  tarefa   text
);

alter table public.video_pedidos  enable row level security;
alter table public.video_config   enable row level security;
alter table public.video_operador enable row level security;
revoke all on public.video_pedidos, public.video_config, public.video_operador from anon, authenticated;

-- 2. Código de acesso da equipe (troque a palavra abaixo antes de rodar) -------------
insert into public.video_config (chave, valor)
values ('codigo', extensions.crypt('TROQUE-ESTE-CODIGO', extensions.gen_salt('bf')))
on conflict (chave) do update set valor = excluded.valor;
-- Para trocar depois, rode só o insert acima com o novo código.

-- 3. Funções que o site chama -------------------------------------------------
create or replace function public.video_codigo_ok(codigo text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from video_config where chave = 'codigo' and valor = crypt(codigo, valor));
$$;

create or replace function public.video_hist(h jsonb, quem text, texto text) returns jsonb
language sql immutable as $$
  select h || jsonb_build_array(jsonb_build_object('em', to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'), 'quem', quem, 'texto', texto));
$$;

create or replace function public.video_proxima(etapa text) returns text
language sql immutable as $$
  select case etapa when 'logos' then 'roteiro' when 'roteiro' then 'direcao' when 'direcao' then 'voz'
                    when 'voz' then 'imagem' when 'imagem' then 'previa' when 'previa' then 'final'
                    when 'final' then 'entregue' else 'entregue' end;
$$;

-- confere o código (o site chama ao entrar)
create or replace function public.video_entrar(codigo text) returns boolean
language sql stable security definer set search_path = public as $$ select video_codigo_ok(codigo); $$;

-- lista os pedidos e o estado do operador
create or replace function public.video_listar(codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  return jsonb_build_object(
    'pedidos', coalesce((select jsonb_agg(to_jsonb(p) order by p.criado_em desc) from video_pedidos p), '[]'),
    'operador', (select to_jsonb(o) from video_operador o order by visto_em desc limit 1));
end $$;

-- cria um pedido (devolve o id; os arquivos sobem depois para video-entrada/<id>/...)
create or replace function public.video_criar(codigo text, dados jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare novo uuid;
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  if coalesce(trim(dados->>'titulo'),'') = '' or coalesce(trim(dados->>'briefing'),'') = '' then
    raise exception 'titulo e briefing sao obrigatorios'; end if;
  insert into video_pedidos (titulo, tipo, estilo, duracao, briefing, fontes, voz, prazo, solicitante, parceiros, estado, etapa, historico)
  values (dados->>'titulo', dados->>'tipo', coalesce(dados->>'estilo','riso-dossie'), coalesce((dados->>'duracao')::int, 40),
          dados->>'briefing', dados->>'fontes', dados->>'voz', nullif(dados->>'prazo','')::date, dados->>'solicitante',
          coalesce(dados->'parceiros','[]'),
          'enviando', -- vira 'fila' quando os arquivos terminarem de subir (video_anexos)
          case when jsonb_array_length(coalesce(dados->'parceiros','[]')) = 0 then 'roteiro' else 'logos' end,
          video_hist('[]', coalesce(nullif(dados->>'solicitante',''),'estagiário'), 'Pedido enviado'))
  returning id into novo;
  return novo;
end $$;

-- registra os arquivos enviados e libera o pedido para o operador
create or replace function public.video_anexos(codigo text, pedido uuid, parceiros jsonb, anexos jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  update video_pedidos set parceiros = coalesce(video_anexos.parceiros, video_pedidos.parceiros),
         anexos = coalesce(video_anexos.anexos, '[]'), estado = 'fila', atualizado_em = now()
   where id = pedido and estado = 'enviando';
end $$;

-- aprova a etapa ou pede ajuste; "edicao" guarda o texto corrigido pelo revisor (locução, direção)
create or replace function public.video_decidir(codigo text, pedido uuid, etapa_atual text, acao text,
                                                texto text default null, edicao jsonb default null, quem text default 'revisor')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos;
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.etapa <> etapa_atual or p.estado not in ('aprovar','erro') then
    raise exception 'esta etapa nao esta esperando decisao (etapa %, estado %)', p.etapa, p.estado; end if;
  if edicao is not null then p.conteudo := p.conteudo || edicao; end if;
  if acao = 'aprovar' then
    update video_pedidos set conteudo = p.conteudo, etapa = video_proxima(p.etapa),
           estado = case when video_proxima(p.etapa) = 'entregue' then 'feito' else 'fila' end,
           ajuste_texto = null, atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'revisor'), 'Aprovado: ' || p.etapa)
     where id = pedido;
  elsif acao = 'ajuste' then
    if coalesce(trim(texto),'') = '' then raise exception 'escreva o que precisa mudar'; end if;
    update video_pedidos set conteudo = p.conteudo, estado = 'ajuste', ajuste_texto = texto, ajustes = p.ajustes + 1,
           atualizado_em = now(), historico = video_hist(p.historico, coalesce(quem,'revisor'), 'Ajuste pedido em ' || p.etapa || ': ' || texto)
     where id = pedido;
  elsif acao = 'cancelar' then
    update video_pedidos set estado = 'feito', etapa = 'entregue', atualizado_em = now(),
           historico = video_hist(p.historico, coalesce(quem,'revisor'), 'Pedido cancelado') where id = pedido;
  else raise exception 'acao desconhecida: %', acao; end if;
end $$;

revoke all on function public.video_codigo_ok(text) from public, anon, authenticated;
grant execute on function public.video_entrar(text), public.video_listar(text), public.video_criar(text, jsonb),
  public.video_anexos(text, uuid, jsonb, jsonb), public.video_decidir(text, uuid, text, text, text, jsonb, text) to anon;

-- 4. Arquivos -------------------------------------------------------------------
-- video-entrada: privado; o site só pode ENVIAR (logos e anexos), não listar nem baixar.
-- video-saida:   público para leitura (prévias, provas de logo, vídeo final), em pastas com o id
--                aleatório do pedido. Só o operador escreve.
insert into storage.buckets (id, name, public, file_size_limit)
values ('video-entrada', 'video-entrada', false, 20971520), ('video-saida', 'video-saida', true, 209715200)
on conflict (id) do nothing;

drop policy if exists "video entrada: site envia" on storage.objects;
create policy "video entrada: site envia" on storage.objects for insert to anon
  with check (bucket_id = 'video-entrada');
