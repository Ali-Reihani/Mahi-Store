-- Replace the placeholder with the UUID of the first Auth user, then run as the
-- project owner in the Supabase SQL Editor. Never expose a service-role key.
update public.user_roles
set role = 'admin'
where user_id = '<AUTH_USER_UUID>'::uuid;
