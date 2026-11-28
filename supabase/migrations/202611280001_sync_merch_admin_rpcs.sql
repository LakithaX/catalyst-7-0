begin;

-- Self-contained catch-up migration so all Merch Admin controls work on any live DB and reload PostgREST schema cache.
alter table public.shop_settings
  add column if not exists merch_packs_active boolean not null default true,
  add column if not exists early_bird_active boolean not null default true,
  add column if not exists early_bird_ends_at timestamptz not null default '2026-12-06T10:00:00Z'::timestamptz;

alter table public.product_variants
  add column if not exists early_bird_price_minor integer check (early_bird_price_minor is null or early_bird_price_minor > 0),
  add column if not exists standard_price_minor integer check (standard_price_minor is null or standard_price_minor > 0);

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
         updated_at = now()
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

create or replace function public.admin_early_bird_settings(p_active boolean, p_ends_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  effective_early boolean;
begin
  if not private.has_role(array['admin']) then
    raise exception 'Not authorized';
  end if;
  if p_active is null or p_ends_at is null then
    raise exception 'Provide valid early-bird settings';
  end if;
  update public.shop_settings
     set early_bird_active = p_active,
         early_bird_ends_at = p_ends_at,
         updated_at = now()
   where id = true;
  effective_early := p_active and now() < p_ends_at;
  update public.product_variants
     set price_minor = case when effective_early then early_bird_price_minor else standard_price_minor end
   where early_bird_price_minor is not null and standard_price_minor is not null;
  insert into public.audit_events(actor_user_id, entity_type, entity_id, action)
  values (
    auth.uid(),
    'shop',
    '00000000-0000-0000-0000-000000000000',
    case when p_active then 'early_bird_updated' else 'early_bird_disabled' end
  );
end $$;

revoke all on function public.admin_early_bird_settings(boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_early_bird_settings(boolean, timestamptz) to authenticated;

create or replace function public.admin_save_product(p_product jsonb, p_variants jsonb default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid text;
  v jsonb;
  sz text;
  price integer;
  stock integer;
  vid uuid;
begin
  if not private.has_role(array['admin']) then raise exception 'Not authorized'; end if;
  pid := trim(p_product->>'id');
  if pid is null or pid !~ '^[a-z0-9][a-z0-9-]{0,79}$' then raise exception 'Use a valid product ID'; end if;
  if length(trim(coalesce(p_product->>'name', ''))) = 0 or length(p_product->>'name') > 150
     or length(trim(coalesce(p_product->>'variant_label', ''))) = 0
     or length(trim(coalesce(p_product->>'description', ''))) = 0
     or coalesce(p_product->>'category', '') not in ('APPAREL', 'ACCESSORIES', 'COLLECTIBLES', 'SPECIAL SERIES', 'MERCH PACKS')
     or coalesce(p_product->>'image_url', '') !~ '^(https://|/assets/)' then
    raise exception 'Provide a name, label, category, description and HTTPS or local image path';
  end if;
  if exists(select 1 from public.products where id = pid) then
    if p_variants is not null then raise exception 'Product ID already exists. Edit the existing product instead'; end if;
    update public.products
       set name = trim(p_product->>'name'),
           variant_label = trim(p_product->>'variant_label'),
           category = p_product->>'category',
           description = p_product->>'description',
           image_url = p_product->>'image_url',
           is_active = coalesce((p_product->>'is_active')::boolean, false)
     where id = pid;
  else
    if jsonb_typeof(p_variants) is distinct from 'array' or jsonb_array_length(p_variants) not between 1 and 30 then
      raise exception 'Add 1 to 30 size variants';
    end if;
    insert into public.products(id, name, variant_label, category, description, image_url, is_active)
    values (
      pid,
      trim(p_product->>'name'),
      trim(p_product->>'variant_label'),
      p_product->>'category',
      p_product->>'description',
      p_product->>'image_url',
      coalesce((p_product->>'is_active')::boolean, false)
    );
    for v in select * from jsonb_array_elements(p_variants) loop
      sz := trim(coalesce(v->>'size', ''));
      price := (v->>'price_minor')::integer;
      stock := 0;
      if length(sz) > 30 or price is null or price <= 0 then
        raise exception 'Provide a positive pre-order price';
      end if;
      insert into public.product_variants(product_id, sku, size, price_minor, stock_on_hand)
      values (pid, pid || '-' || case when sz = '' then 'default' else sz end, sz, price, stock)
      returning id into vid;
    end loop;
  end if;
  insert into public.audit_events(actor_user_id, entity_type, entity_id, action)
  values (auth.uid(), 'catalog', gen_random_uuid(), 'product_saved:' || pid);
  return pid;
end $$;

revoke all on function public.admin_save_product(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_product(jsonb, jsonb) to authenticated;

commit;
notify pgrst, 'reload schema';
