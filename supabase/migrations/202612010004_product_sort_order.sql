begin;

-- 1. Add explicit display order for products so Admin can arrange /merch order.
alter table public.products
  add column if not exists sort_order integer;

with ranked as (
  select
    id,
    row_number() over (
      order by
        case id
          when 'pack-full' then 1
          when 'pack-starter' then 2
          when 'pack-tee-hat' then 3
          when 'pack-mini' then 4
          when 'delegate-tee-black' then 5
          when 'delegate-tee-white' then 6
          when 'bucket-hat-tokyo' then 7
          when 'wristband-purple' then 8
          when 'wristband-beige' then 9
          when 'stickers-bushido' then 10
          when 'stickers-shinobi' then 11
          when 'special-series-1' then 12
          when 'special-series-2' then 13
          else 100
        end,
        name asc,
        id asc
    ) as rn
  from public.products
)
update public.products p
   set sort_order = r.rn
  from ranked r
 where p.id = r.id
   and p.sort_order is null;

alter table public.products
  alter column sort_order set default 1000,
  alter column sort_order set not null;

-- 2. RPC to save admin-chosen product display order atomically.
create or replace function public.admin_reorder_products(p_ids text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid text;
  pos integer := 0;
begin
  if not private.has_role(array['admin']) then
    raise exception 'Not authorized';
  end if;
  if p_ids is null or coalesce(array_length(p_ids, 1), 0) = 0 then
    raise exception 'No products supplied for ordering';
  end if;

  foreach pid in array p_ids loop
    pos := pos + 1;
    update public.products
       set sort_order = pos
     where id = pid;
  end loop;

  insert into public.audit_events(actor_user_id, entity_type, entity_id, action)
  values (auth.uid(), 'catalog', gen_random_uuid(), 'products_reordered');
end $$;

revoke all on function public.admin_reorder_products(text[]) from public, anon, authenticated;
grant execute on function public.admin_reorder_products(text[]) to authenticated;

-- 3. Assign sequential sort_order when admin creates a new product.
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
  next_order integer;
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
    select coalesce(max(sort_order), 0) + 1 into next_order from public.products;
    insert into public.products(id, name, variant_label, category, description, image_url, is_active, sort_order)
    values (
      pid,
      trim(p_product->>'name'),
      trim(p_product->>'variant_label'),
      p_product->>'category',
      p_product->>'description',
      p_product->>'image_url',
      coalesce((p_product->>'is_active')::boolean, false),
      next_order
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
