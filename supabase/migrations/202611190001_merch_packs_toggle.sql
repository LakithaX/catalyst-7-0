begin;

alter table public.shop_settings
  add column if not exists merch_packs_active boolean not null default true;

create or replace function public.admin_toggle_merch_packs(p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role(array['admin']) then
    raise exception 'Not authorized';
  end if;
  if p_active is null then
    raise exception 'Choose a status';
  end if;
  update public.shop_settings
     set merch_packs_active = p_active,
         updated_at         = now()
   where id = true;
  insert into public.audit_events (actor_user_id, entity_type, entity_id, action)
  values (
    auth.uid(),
    'shop',
    '00000000-0000-0000-0000-000000000000',
    case when p_active then 'merch_packs_enabled' else 'merch_packs_disabled' end
  );
end $$;

revoke all on function public.admin_toggle_merch_packs(boolean) from public, anon, authenticated;
grant execute on function public.admin_toggle_merch_packs(boolean) to authenticated;

commit;
