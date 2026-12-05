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
