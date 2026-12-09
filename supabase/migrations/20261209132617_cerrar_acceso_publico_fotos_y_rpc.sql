update storage.buckets
set public = false
where id = 'fotos';

revoke execute on function public.srv_confirmar_pago(text, text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.srv_confirmar_pago(text, text, text, text, numeric) to service_role;

revoke execute on function public.srv_consumir_cupo(text, text, integer, integer) from public, anon;
revoke execute on function public.srv_es_admin(text, text) from public, anon;
revoke execute on function public.srv_pedido_verificacion(text, text, jsonb, boolean, text) from public, anon;

grant execute on function public.srv_consumir_cupo(text, text, integer, integer) to authenticated, service_role;
grant execute on function public.srv_es_admin(text, text) to authenticated, service_role;
grant execute on function public.srv_pedido_verificacion(text, text, jsonb, boolean, text) to authenticated, service_role;
