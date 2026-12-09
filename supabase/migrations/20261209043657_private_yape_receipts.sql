begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "comprobantes subir propios"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'comprobantes'
    and name ~ '^[a-f0-9-]+/[a-f0-9-]+\.(jpg|png|webp)$'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "comprobantes leer propios o admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'comprobantes'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.es_admin()))
  );

commit;
