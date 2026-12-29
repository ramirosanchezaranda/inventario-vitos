-- ==========================================================================
-- Helado Scan: los datos se leen y se cambian solo con la contraseña.
--
-- Antes de correr esto:
--   1. Authentication → Users → Add user: mostrador@heladoscan.invalid, con la
--      contraseña que va a usar el local y "Auto Confirm User" marcado.
--   2. Authentication → Sign In / Providers: desactivar "Allow new users to sign up".
--   3. Publicar la versión de la app que pide la contraseña y entrar una vez.
-- Si se corre antes del paso 3, la app queda sin acceso a los datos.
-- ==========================================================================
begin;

do $$
declare
  t text;
  p record;
begin
  if not exists (select 1 from auth.users where email = 'mostrador@heladoscan.invalid') then
    raise exception 'Falta crear el usuario mostrador@heladoscan.invalid (paso 1)';
  end if;

  foreach t in array array['flavors', 'movements', 'clients', 'client_movements', 'pdf_exports_audit'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Se sacan todas las políticas, también las que se hayan creado a mano.
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy solo_mostrador on public.%I for all to authenticated
         using ((select auth.jwt()) ->> ''email'' = ''mostrador@heladoscan.invalid'')
         with check ((select auth.jwt()) ->> ''email'' = ''mostrador@heladoscan.invalid'')', t);
  end loop;
end $$;

commit;
