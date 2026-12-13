-- 006: endurecimiento de funciones (aplicada en producción).
-- procesar_recurrentes pasa a security invoker: los miembros ya pueden insertar gastos y
-- splits y actualizar plantillas por RLS, así que no hace falta saltarse permisos.
alter function public.procesar_recurrentes(uuid) security invoker;
revoke execute on function public.procesar_recurrentes(uuid) from public, anon;
grant execute on function public.procesar_recurrentes(uuid) to authenticated;

-- registrar_actividad es un trigger: nadie tiene que llamarla por RPC.
revoke execute on function public.registrar_actividad() from public, anon, authenticated;
