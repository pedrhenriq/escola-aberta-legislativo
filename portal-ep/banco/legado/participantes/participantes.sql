-- Histórico de participantes da Escola do Parlamento no Supabase (projeto credenciamento-ep, o mesmo do Mutirão)
--
-- Como usar: Supabase → SQL Editor → New query → cole este arquivo inteiro → Run.
-- Pode rodar de novo sem perder dados (só cria o que faltar e refaz regras e visões).
--
-- Quem grava:
--   • O Mac da Escola (programa EP-crm), com a chave secreta: eventos, encontros, pessoas, inscrições, certificados.
--   • O app online (check-in no celular), com o login do Mutirão: presenças.
-- Quem lê: qualquer membro do Mutirão (função public.mutirao_is_member(), já existente no projeto).
--
-- Dados que NÃO sobem para cá: respostas completas dos formulários e endereço. Ficam só no Mac.

-- ---------------------------------------------------------------- tabelas

create table if not exists public.part_eventos (
  id text primary key,
  nome text,
  inicio timestamp,              -- horário de Brasília, sem fuso
  fim timestamp,
  tipo text,
  modalidade text,
  local text,
  temas text[] default '{}',
  publico text,
  programa text,
  imagem text,
  url text,
  freq_minima numeric,           -- % mínima para certificado (vazio = padrão da Escola, 75%)
  cancelado boolean default false,
  atualizado_em timestamptz default now()
);

create table if not exists public.part_encontros (
  id text primary key,
  evento_id text not null references public.part_eventos(id) on delete cascade,
  data date not null,
  titulo text,
  atualizado_em timestamptz default now()
);
create index if not exists part_encontros_evento on public.part_encontros(evento_id);

create table if not exists public.part_pessoas (
  email text primary key,
  nome text,
  nome_busca text,               -- nome sem acento, minúsculo (para buscar)
  telefone text,
  nascimento date,
  outros_emails text[] default '{}',
  segmento text, vinculo text, instituicao text, unidade text, cargo text, atuacao text,
  escolaridade text, formacao text, faixa_etaria text, genero text,
  cidade text, uf text, regiao text, zona text, bairro text,
  comportamento text, estagio text, mailing text, completude text, multiplicador text,
  n_validas int default 0, n_presencas int default 0, taxa numeric, n_certificados int default 0,
  primeira timestamp, ultima timestamp,
  atualizado_em timestamptz default now()
);
create index if not exists part_pessoas_nome on public.part_pessoas(nome_busca);

create table if not exists public.part_inscricoes (
  id text primary key,           -- id do participante no Sympla (ou da inclusão manual)
  evento_id text not null references public.part_eventos(id) on delete cascade,
  email text not null,
  nome text,
  ingresso text,                 -- tipo de ingresso
  numero_ingresso text,          -- código impresso no ingresso (ex.: RMMK-70-PHED)
  codigo_qr text,                -- código do QR, quando o Sympla informa
  codigo_busca text,             -- número do ingresso só com letras e números, em maiúsculas
  status text,
  valida boolean default true,
  checkin_sympla boolean default false,
  checkin_sympla_em timestamp,
  inscrito_em timestamp,
  atualizado_em timestamptz default now()
);
create index if not exists part_inscricoes_evento on public.part_inscricoes(evento_id);
create index if not exists part_inscricoes_email on public.part_inscricoes(email);
create index if not exists part_inscricoes_codigo on public.part_inscricoes(codigo_busca);

create table if not exists public.part_presencas (
  encontro_id text not null,     -- id do encontro, ou 'u-<evento>' para atividade de encontro único
  evento_id text not null,
  email text not null,
  presente boolean not null,
  origem text,                   -- checkin | manual | lista
  registrado_por text,
  registrado_em timestamptz default now(),
  primary key (encontro_id, email)
);
create index if not exists part_presencas_evento on public.part_presencas(evento_id);
create index if not exists part_presencas_data on public.part_presencas(registrado_em);

create table if not exists public.part_certificados (
  evento_id text not null,
  email text not null,
  emitido_em timestamp,
  registrado_por text,
  primary key (evento_id, email)
);

create table if not exists public.part_publicacao (   -- quando o Mac publicou pela última vez
  chave text primary key,
  valor text,
  atualizado_em timestamptz default now()
);

-- ---------------------------------------------------------------- regras de acesso (RLS)
-- Membros do Mutirão leem tudo e registram presenças. O resto só o Mac grava (a chave secreta ignora estas regras).

alter table public.part_eventos      enable row level security;
alter table public.part_encontros    enable row level security;
alter table public.part_pessoas      enable row level security;
alter table public.part_inscricoes   enable row level security;
alter table public.part_presencas    enable row level security;
alter table public.part_certificados enable row level security;
alter table public.part_publicacao   enable row level security;

do $$
declare t text;
begin
  foreach t in array array['part_eventos','part_encontros','part_pessoas','part_inscricoes','part_presencas',
                           'part_certificados','part_publicacao'] loop
    execute format('drop policy if exists "membros leem" on public.%I', t);
    execute format('create policy "membros leem" on public.%I for select to authenticated using (public.mutirao_is_member())', t);
  end loop;
end $$;

drop policy if exists "membros registram presença" on public.part_presencas;
create policy "membros registram presença" on public.part_presencas for insert to authenticated
  with check (public.mutirao_is_member());
drop policy if exists "membros corrigem presença" on public.part_presencas;
create policy "membros corrigem presença" on public.part_presencas for update to authenticated
  using (public.mutirao_is_member()) with check (public.mutirao_is_member());

-- toda gravação de presença sem horário novo ganha o horário do servidor (é por ele que o Mac sabe o que mudou)
create or replace function public.part_presenca_horario() returns trigger language plpgsql as $$
begin
  if new.registrado_em is null or (tg_op = 'UPDATE' and new.registrado_em = old.registrado_em) then
    new.registrado_em := now();
  end if;
  return new;
end $$;
drop trigger if exists part_presenca_horario on public.part_presencas;
create trigger part_presenca_horario before insert or update on public.part_presencas
  for each row execute function public.part_presenca_horario();

-- ninguém do app apaga presença: desmarcar grava presente = false (fica o registro de quem desmarcou)

-- ---------------------------------------------------------------- visões para o app e para o Mutirão

-- Resumo de cada atividade: é daqui que o Mutirão puxa inscritos, presentes e certificados de uma iniciativa.
create or replace view public.part_resumo_evento with (security_invoker = true) as
with validas as (
  select evento_id, email, bool_or(checkin_sympla) as sympla
  from public.part_inscricoes where valida group by evento_id, email
), enc as (
  select e.id as evento_id, greatest(count(n.id), 1) as encontros,
         case when count(n.id) = 0 then (e.inicio::date <= (now() at time zone 'America/Sao_Paulo')::date)::int
              else count(n.id) filter (where n.data <= (now() at time zone 'America/Sao_Paulo')::date) end as realizados
  from public.part_eventos e left join public.part_encontros n on n.evento_id = e.id group by e.id, e.inicio
), pres as (
  select evento_id, email, count(*) filter (where presente) as presencas
  from public.part_presencas group by evento_id, email
)
select e.id as evento_id, e.nome, e.inicio, e.tipo, e.modalidade, e.temas, e.publico, e.programa, e.imagem,
       coalesce(e.freq_minima, 75) as freq_minima, enc.encontros, enc.realizados,
       count(v.email) as inscritos,
       count(v.email) filter (where coalesce(p.presencas, 0) > 0 or v.sympla) as presentes,
       (select count(*) from public.part_certificados c where c.evento_id = e.id) as certificados
from public.part_eventos e
join enc on enc.evento_id = e.id
left join validas v on v.evento_id = e.id
left join pres p on p.evento_id = e.id and p.email = v.email
group by e.id, enc.encontros, enc.realizados;

grant select on public.part_resumo_evento to authenticated;

-- permissões (o Supabase costuma dar sozinho; repetidas aqui por garantia)
grant select on public.part_eventos, public.part_encontros, public.part_pessoas, public.part_inscricoes,
                public.part_presencas, public.part_certificados, public.part_publicacao to authenticated;
grant insert, update on public.part_presencas to authenticated;
