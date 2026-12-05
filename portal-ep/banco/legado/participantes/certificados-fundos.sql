-- Certificados com frente e verso a partir de imagem de fundo (20/11/2026)
-- Rode no projeto credenciamento-ep, no SQL Editor, depois do certificados.sql. Pode rodar de novo.
--
-- Modelo: imagem de fundo da frente e do verso (a arte do certificado, já com moldura e marcas, se quiserem),
-- e se a moldura desenhada pelo portal continua por cima.
-- Atividade: o verso pode ser o texto da programação (como hoje), uma tabela colada do Excel ou uma imagem.
-- As imagens ficam no bucket público "cert-fundos": o certificado é aberto sem login por quem o recebeu,
-- então o fundo precisa ser público. São só a arte do documento, sem dados de ninguém.

alter table public.cert_modelos add column if not exists fundo_frente text;
alter table public.cert_modelos add column if not exists fundo_verso text;
alter table public.cert_modelos add column if not exists moldura boolean default true;
alter table public.cert_cursos add column if not exists verso_tipo text default 'texto';   -- texto | tabela | imagem
alter table public.cert_cursos add column if not exists verso_imagem text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cert-fundos', 'cert-fundos', true, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 6291456, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "cert-fundos: equipe envia" on storage.objects;
drop policy if exists "cert-fundos: equipe troca" on storage.objects;
drop policy if exists "cert-fundos: equipe apaga" on storage.objects;
create policy "cert-fundos: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()));
create policy "cert-fundos: equipe troca" on storage.objects for update to authenticated
  using (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()))
  with check (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()));
create policy "cert-fundos: equipe apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'cert-fundos' and (select public.mutirao_is_member()));

-- a emissão passa a guardar os fundos e o tipo de verso junto com o certificado (igual ao resto: o documento emitido não muda depois)
create or replace function public.cert_emitir(p_evento text, p_pessoas jsonb)
returns setof public.cert_emissoes language plpgsql security definer set search_path = public as $$
declare c record; m record; ass jsonb; p jsonb; ano text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY'); r public.cert_emissoes;
begin
  if not public.mutirao_is_member() then raise exception 'sem permissão'; end if;
  select * into c from public.cert_cursos where evento_id = p_evento;
  if not found then raise exception 'configure o certificado desta atividade antes de emitir'; end if;
  select * into m from public.cert_modelos where id = c.modelo_id;
  if not found then raise exception 'escolha o modelo do certificado'; end if;
  if c.aprovacao_tarefa is null or coalesce((select d.data->'approval'->>'status' from public.mutirao_docs d where d.path = 'tasks/' || c.aprovacao_tarefa), '') <> 'approved' then
    raise exception 'a configuração do certificado ainda não foi aprovada no Mutirão';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('nome', s.nome, 'cargo', s.cargo, 'assinatura', s.assinatura) order by array_position(c.signatarios, s.id)), '[]')
    into ass from public.cert_signatarios s where s.id = any(c.signatarios);
  for p in select * from jsonb_array_elements(p_pessoas) loop
    if exists (select 1 from public.cert_emissoes e where e.evento_id = p_evento and e.email = lower(p->>'email')) then continue; end if;
    insert into public.cert_emissoes (numero, codigo, evento_id, email, nome, dados, emitido_por)
    values ('EP-' || ano || '-' || lpad(nextval('public.cert_numero_seq')::text, 6, '0'),
            upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
            p_evento, lower(p->>'email'), p->>'nome',
            jsonb_build_object('curso', c.titulo, 'tipo_atividade', c.tipo_atividade, 'carga_horaria', c.carga_horaria, 'periodo', c.periodo,
              'modalidade', c.modalidade, 'programacao', c.programacao, 'frequencia', p->'frequencia', 'presencas', p->'presencas', 'encontros', p->'encontros',
              'verso_tipo', coalesce(c.verso_tipo, 'texto'), 'verso_imagem', c.verso_imagem,
              'modelo', jsonb_build_object('titulo', m.titulo, 'tipo', m.tipo, 'texto', m.texto, 'verso', m.verso,
                'fundo_frente', m.fundo_frente, 'fundo_verso', m.fundo_verso, 'moldura', coalesce(m.moldura, true)), 'assinaturas', ass),
            coalesce((select email from auth.users where id = auth.uid()), ''))
    returning * into r;
    return next r;
  end loop;
end $$;
revoke all on function public.cert_emitir(text, jsonb) from public, anon;
grant execute on function public.cert_emitir(text, jsonb) to authenticated;
