create policy "lectura publica de imagenes del catalogo"
on storage.objects
for select
to anon
using (
  bucket_id = 'fotos'
  and (storage.foldername(name))[2] = 'productos'
  and storage.allow_any_operation(array['object.get_authenticated_info', 'object.get_authenticated'])
);
