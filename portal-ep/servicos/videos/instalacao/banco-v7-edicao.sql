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
