begin;

-- 1. Registration open toggle & optional scheduled close timestamp on public.shop_settings
alter table public.shop_settings
  add column if not exists registration_open boolean not null default true,
  add column if not exists registration_closes_at timestamptz null;

-- 2. Enforce registration window at the database level on every new registration insert
create or replace function private.enforce_registration_open()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_open boolean;
  closes_at timestamptz;
begin
  select registration_open, registration_closes_at
    into is_open, closes_at
    from public.shop_settings
   where id = true;

  if not coalesce(is_open, true) or (closes_at is not null and now() >= closes_at) then
    raise exception 'Registrations are currently closed.';
  end if;

  return new;
end $$;

drop trigger if exists registrations_enforce_open on public.registrations;
create trigger registrations_enforce_open
  before insert on public.registrations
  for each row
  execute function private.enforce_registration_open();

-- 3. Admin-only RPC to toggle registration open/closed or set/clear a scheduled close time
create or replace function public.admin_registration_settings(
  p_open boolean,
  p_closes_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role(array['admin']) then
    raise exception 'Not authorized';
  end if;
  if p_open is null then
    raise exception 'Choose a registration status';
  end if;

  update public.shop_settings
     set registration_open = p_open,
         registration_closes_at = p_closes_at,
         updated_at = now()
   where id = true;

  insert into public.audit_events (actor_user_id, entity_type, entity_id, action)
  values (
    auth.uid(),
    'registration',
    '00000000-0000-0000-0000-000000000000',
    case
      when not p_open then 'registration_closed'
      when p_closes_at is not null then 'registration_scheduled'
      else 'registration_opened'
    end
  );
end $$;

revoke all on function public.admin_registration_settings(boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_registration_settings(boolean, timestamptz) to authenticated;

commit;
