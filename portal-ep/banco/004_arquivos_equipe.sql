-- 004_arquivos_equipe.sql · espaços de arquivo da equipe (logos de parceiros, prévias de artes)
-- Banco único do Portal EP. Rodar em ordem; pode rodar de novo sem perder dados.
-- Montado em 2026-11-30 a partir de: mutirao/logos.sql mutirao/previas.sql


-- ======================================================================
-- origem: legado/mutirao/logos.sql
-- ======================================================================
-- Logos dos parceiros (20/11/2026)
-- Rode no projeto credenciamento-ep, no SQL Editor. Pode rodar de novo.
--
-- Exceção à regra "o Supabase guarda só texto", no mesmo molde das prévias das peças: o logo de cada parceiro
-- é um arquivo pequeno (SVG ou PNG, até 1,5 MB), só para a equipe, puxado pelo Designer, pelos vídeos e pelo
-- mailing quando a iniciativa tem o parceiro. A ficha do parceiro (parceiros/<id> no Mutirão) guarda só o caminho.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos-parceiros', 'logos-parceiros', false, 1572864, array['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 1572864, allowed_mime_types = array['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "logos: equipe ve" on storage.objects;
drop policy if exists "logos: equipe envia" on storage.objects;
drop policy if exists "logos: equipe troca" on storage.objects;
drop policy if exists "logos: equipe apaga" on storage.objects;

create policy "logos: equipe ve" on storage.objects for select to authenticated
  using (bucket_id = 'logos-parceiros' and (select public.mutirao_is_member()));
create policy "logos: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'logos-parceiros' and (select public.mutirao_is_member()));
create policy "logos: equipe troca" on storage.objects for update to authenticated
  using (bucket_id = 'logos-parceiros' and (select public.mutirao_is_member()))
  with check (bucket_id = 'logos-parceiros' and (select public.mutirao_is_member()));
create policy "logos: equipe apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'logos-parceiros' and (select public.mutirao_is_member()));


-- ======================================================================
-- origem: legado/mutirao/previas.sql
-- ======================================================================
-- Prévias das peças para o visualizador de aprovação (20/11/2026)
-- Rode no projeto credenciamento-ep (Mutirão e participantes), no SQL Editor. Pode rodar de novo.
--
-- EXCEÇÃO aprovada por responsável à regra "o Supabase guarda só texto": aqui ficam prévias leves das artes
-- (JPEG reduzido, até ~1600 px), só para a equipe ver e aprovar, inclusive no celular. Os arquivos finais
-- continuam só no SharePoint. As prévias são apagadas pelo próprio portal 30 dias depois da aprovação.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pecas-previas', 'pecas-previas', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "previas: equipe ve" on storage.objects;
drop policy if exists "previas: equipe envia" on storage.objects;
drop policy if exists "previas: equipe troca" on storage.objects;
drop policy if exists "previas: equipe apaga" on storage.objects;

create policy "previas: equipe ve" on storage.objects for select to authenticated
  using (bucket_id = 'pecas-previas' and (select public.mutirao_is_member()));
create policy "previas: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'pecas-previas' and (select public.mutirao_is_member()));
create policy "previas: equipe troca" on storage.objects for update to authenticated
  using (bucket_id = 'pecas-previas' and (select public.mutirao_is_member()))
  with check (bucket_id = 'pecas-previas' and (select public.mutirao_is_member()));
create policy "previas: equipe apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'pecas-previas' and (select public.mutirao_is_member()));

