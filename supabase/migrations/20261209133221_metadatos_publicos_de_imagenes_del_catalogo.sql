alter policy "lectura publica de imagenes del catalogo"
on storage.objects
using (
  bucket_id = 'fotos'
  and (storage.foldername(name))[2] = 'productos'
  and storage.allow_any_operation(array[
    'object.get_authenticated',
    'object.get_authenticated_info',
    'object.head_authenticated_info'
  ])
);
