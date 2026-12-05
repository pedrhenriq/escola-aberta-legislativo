-- 011_videos.sql · serviço de vídeos (ainda com código de acesso; ver tarefa 2.2)
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: videos/banco.sql videos/banco-v2-links.sql videos/banco-v3-voltar.sql videos/banco-v4-logos.sql videos/banco-v5-assinatura.sql videos/banco-v6-prefeitura.sql videos/banco-v7-edicao.sql


-- ======================================================================
-- origem: legado/videos/banco.sql
-- ======================================================================
-- Fila do serviço de vídeos da Escola Exemplo (projeto Supabase de exemplo)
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


-- ======================================================================
-- origem: legado/videos/banco-v2-links.sql
-- ======================================================================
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


-- ======================================================================
-- origem: legado/videos/banco-v3-voltar.sql
-- ======================================================================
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


-- ======================================================================
-- origem: legado/videos/banco-v4-logos.sql
-- ======================================================================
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


-- ======================================================================
-- origem: legado/videos/banco-v5-assinatura.sql
-- ======================================================================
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


-- ======================================================================
-- origem: legado/videos/banco-v6-prefeitura.sql
-- ======================================================================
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


-- ======================================================================
-- origem: legado/videos/banco-v7-edicao.sql
-- ======================================================================
-- Atualização 7 do banco de vídeos: EDIÇÃO DE VÍDEO GRAVADO (entrevistas e falas filmadas pela equipe).
-- Pode rodar de novo sem problema. Rodar uma vez no SQL Editor do Supabase de exemplo, depois das anteriores. Não apaga nada.
--
-- O pedido de edição não sobe vídeo nenhum para o Supabase: os brutos ficam numa pasta do SharePoint, que já
-- sincroniza com o computador do operador. O operador publica a lista dessas pastas (video_pastas) e o portal
-- mostra a lista para o estagiário escolher. Etapas: arquivos → montagem → previa → final → entregue.

alter table public.video_pedidos add column if not exists fluxo text not null default 'animacao';   -- animacao | edicao
alter table public.video_pedidos add column if not exists pasta jsonb;                               -- {"nome": "...", "link": "...", "arquivos": [...]}

create table if not exists public.video_pastas (
  nome          text primary key,          -- nome da pasta dentro de <SharePoint>/brutos/
  arquivos      jsonb not null default '[]',  -- [{"nome": "IMG_2741.MOV", "mb": 304, "dur": 106.2, "sincronizado": true}]
  atualizado_em timestamptz not null default now()
);
alter table public.video_pastas enable row level security;
revoke all on public.video_pastas from anon, authenticated;

-- próxima etapa conforme o tipo de pedido
create or replace function public.video_proxima(fluxo text, etapa text) returns text
language sql immutable as $$
  select case when fluxo = 'edicao' then
           case etapa when 'arquivos' then 'montagem' when 'montagem' then 'previa' when 'previa' then 'final' else 'entregue' end
         else video_proxima(etapa) end;
$$;

-- pastas de vídeos brutos que o operador está vendo (sincronizadas do SharePoint)
create or replace function public.video_listar_pastas(codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  return coalesce((select jsonb_agg(to_jsonb(p) order by p.atualizado_em desc) from video_pastas p), '[]');
end $$;
grant execute on function public.video_listar_pastas(text) to anon;

-- cria um pedido (animação: igual a antes; edição: já entra na fila, na etapa de arquivos)
create or replace function public.video_criar(codigo text, dados jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare novo uuid; fl text := coalesce(nullif(dados->>'fluxo',''), 'animacao');
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  if coalesce(trim(dados->>'titulo'),'') = '' or coalesce(trim(dados->>'briefing'),'') = '' then
    raise exception 'titulo e briefing sao obrigatorios'; end if;
  if fl not in ('animacao','edicao') then raise exception 'fluxo deve ser animacao ou edicao'; end if;
  if fl = 'edicao' and coalesce(dados->'pasta'->>'nome','') = '' then raise exception 'escolha a pasta com os videos'; end if;
  insert into video_pedidos (titulo, tipo, estilo, duracao, briefing, fontes, voz, prazo, solicitante, parceiros, estado, etapa,
                             historico, fluxo, pasta, conteudo)
  values (dados->>'titulo', dados->>'tipo', coalesce(dados->>'estilo', case fl when 'edicao' then 'escola-vox-riso' else 'riso-dossie' end),
          coalesce((dados->>'duracao')::int, 40), dados->>'briefing', dados->>'fontes', dados->>'voz', nullif(dados->>'prazo','')::date,
          dados->>'solicitante', coalesce(dados->'parceiros','[]'),
          case fl when 'edicao' then 'fila' else 'enviando' end,
          case when fl = 'edicao' then 'arquivos'
               when jsonb_array_length(coalesce(dados->'parceiros','[]')) = 0 then 'roteiro' else 'logos' end,
          video_hist('[]', coalesce(nullif(dados->>'solicitante',''),'estagiário'), 'Pedido enviado'),
          fl, case fl when 'edicao' then dados->'pasta' else null end,
          case fl when 'edicao' then jsonb_build_object('edicao', coalesce(dados->'edicao','{}'::jsonb)) else '{}'::jsonb end)
  returning id into novo;
  return novo;
end $$;

-- aprova a etapa ou pede ajuste (agora com a próxima etapa de cada tipo de pedido)
create or replace function public.video_decidir(codigo text, pedido uuid, etapa_atual text, acao text,
                                                texto text default null, edicao jsonb default null, quem text default 'revisor')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos; prox text;
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.etapa <> etapa_atual or p.estado not in ('aprovar','erro') then
    raise exception 'esta etapa nao esta esperando decisao (etapa %, estado %)', p.etapa, p.estado; end if;
  if edicao is not null then p.conteudo := p.conteudo || edicao; end if;
  prox := video_proxima(p.fluxo, p.etapa);
  if acao = 'aprovar' then
    update video_pedidos set conteudo = p.conteudo, etapa = prox,
           estado = case when prox = 'entregue' then 'feito' else 'fila' end,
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

-- voltar a uma etapa anterior: na edição, ao roteiro de edição (montagem) ou aos arquivos (refazer som e transcrição)
create or replace function public.video_voltar(codigo text, pedido uuid, destino text, quem text default 'equipe')
returns void language plpgsql security definer set search_path = public as $$
declare p video_pedidos; ordem text[]; oa text[] := array['logos','roteiro','direcao','voz','imagem','previa','final','entregue'];
        oe text[] := array['arquivos','montagem','previa','final','entregue'];
begin
  if not video_codigo_ok(codigo) then raise exception 'codigo invalido'; end if;
  select * into p from video_pedidos where id = pedido for update;
  if p.id is null then raise exception 'pedido nao encontrado'; end if;
  if p.estado = 'rodando' then raise exception 'espere a etapa atual terminar para voltar'; end if;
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
grant execute on function public.video_voltar(text, uuid, text, text) to anon;

