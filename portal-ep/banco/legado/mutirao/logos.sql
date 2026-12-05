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
