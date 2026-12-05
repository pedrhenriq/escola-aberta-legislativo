-- 017_cert_envio.sql · envio automático dos certificados por e-mail (pedido do responsável, 2026-12-04)
-- Re-executável. Rodar depois de 016 (e antes de 090).
--
-- Como funciona:
--   cada certificado emitido (cert_emissoes) entra sozinho na fila cert_envios como 'pendente'.
--   A ep-micro (servicos/certificados/enviar.py, a cada 15 min) pega a fila pela função cert_envio_lote,
--   manda um e-mail com o link do certificado pelo Brevo (plano gratuito: 300 por dia) e marca 'enviado' ou 'erro'.
--   O que passar do limite do dia fica pendente e sai nos dias seguintes.
--   Revogou antes de sair? O envio vira 'cancelado'.
-- Certificados emitidos antes desta migração não entram na fila (use "enviar por e-mail" no portal, se quiser).

create table if not exists public.cert_envios (
  emissao_id uuid primary key references public.cert_emissoes(id) on delete cascade,
  evento_id text not null,
  email text not null,
  estado text not null default 'pendente' check (estado in ('pendente','enviado','erro','cancelado')),
  tentativas int not null default 0,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz,
  erro text,
  provedor_id text                -- id da mensagem no Brevo, para rastrear
);
create index if not exists cert_envios_fila on public.cert_envios (estado, criado_em);
create index if not exists cert_envios_evento on public.cert_envios (evento_id);
create index if not exists cert_envios_enviado on public.cert_envios (enviado_em);

alter table public.cert_envios enable row level security;
drop policy if exists "membros leem" on public.cert_envios;
create policy "membros leem" on public.cert_envios for select to authenticated using ((select public.mutirao_is_member()));
grant select on public.cert_envios to authenticated;

-- ---------------------------------------------------------------- entra na fila ao emitir; sai ao revogar
create or replace function public.cert_envio_enfileirar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.cert_envios (emissao_id, evento_id, email) values (new.id, new.evento_id, new.email)
    on conflict (emissao_id) do nothing;
  elsif new.revogado and not old.revogado then
    update public.cert_envios set estado = 'cancelado' where emissao_id = new.id and estado in ('pendente','erro');
  end if;
  return new;
end $$;
drop trigger if exists cert_envio_fila on public.cert_emissoes;
create trigger cert_envio_fila after insert or update of revogado on public.cert_emissoes
  for each row execute function public.cert_envio_enfileirar();

-- ---------------------------------------------------------------- equipe: (re)enviar pelo portal
-- Põe na fila de novo (ou pela primeira vez, para os emitidos antes do 017). Não vale para revogados.
create or replace function public.cert_envio_reenviar(p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.mutirao_is_member() then raise exception 'sem permissão'; end if;
  insert into public.cert_envios (emissao_id, evento_id, email)
  select e.id, e.evento_id, e.email from public.cert_emissoes e where e.id = any(p_ids) and not e.revogado
  on conflict (emissao_id) do update set estado = 'pendente', tentativas = 0, erro = null, criado_em = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.cert_envio_reenviar(uuid[]) from public, anon;
grant execute on function public.cert_envio_reenviar(uuid[]) to authenticated;

-- ---------------------------------------------------------------- máquina (chave secreta): pegar o próximo lote
-- Devolve até p_limite pendentes, descontando o que já saiu nas últimas 24 h (o limite do Brevo é por dia).
create or replace function public.cert_envio_lote(p_limite int default 290, p_tam int default 50)
returns table (emissao_id uuid, email text, nome text, numero text, codigo text, curso text, tipo_atividade text, tentativas int)
language sql security definer set search_path = public as $$
  with feitos as (select count(*) n from public.cert_envios where enviado_em > now() - interval '24 hours')
  select v.emissao_id, e.email, e.nome, e.numero, e.codigo, e.dados->>'curso', e.dados->>'tipo_atividade', v.tentativas
  from public.cert_envios v join public.cert_emissoes e on e.id = v.emissao_id, feitos
  where v.estado = 'pendente' and not e.revogado
  order by v.criado_em, e.numero
  limit greatest(0, least(p_tam, p_limite - (select n from feitos)))
$$;
revoke all on function public.cert_envio_lote(int, int) from public, anon, authenticated;
grant execute on function public.cert_envio_lote(int, int) to service_role;

-- Marca o resultado. Erro: volta para pendente até 3 tentativas; depois fica 'erro' (a equipe vê e reenvia).
create or replace function public.cert_envio_marcar(p_id uuid, p_ok boolean, p_erro text default null, p_provedor_id text default null)
returns void language sql security definer set search_path = public as $$
  update public.cert_envios set
    tentativas = tentativas + 1,
    estado = case when p_ok then 'enviado' when tentativas + 1 >= 3 then 'erro' else 'pendente' end,
    enviado_em = case when p_ok then now() else enviado_em end,
    erro = case when p_ok then null else left(p_erro, 500) end,
    provedor_id = coalesce(p_provedor_id, provedor_id)
  where emissao_id = p_id
$$;
revoke all on function public.cert_envio_marcar(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.cert_envio_marcar(uuid, boolean, text, text) to service_role;
