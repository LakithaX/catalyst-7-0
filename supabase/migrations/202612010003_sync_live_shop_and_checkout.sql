begin;

-- ============================================================================
-- Unified, idempotent catch-up migration for live Supabase databases.
-- Brings storage buckets/policies, guest merch checkout, pack color selections,
-- early-bird pricing, admin merch RPCs, and the 4 merch packs catalog in sync.
-- ============================================================================

-- 1. Storage buckets & idempotent RLS policies
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('partner-logos', 'partner-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict(id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists partner_logo_upload on storage.objects;
create policy partner_logo_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'partner-logos'
    and private.has_role(array['admin'])
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists partner_logo_read on storage.objects;
create policy partner_logo_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'partner-logos');

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('merch-images', 'merch-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict(id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists merch_image_upload on storage.objects;
create policy merch_image_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'merch-images'
    and private.has_role(array['admin'])
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists merch_image_read on storage.objects;
create policy merch_image_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'merch-images');

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict(id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Allow any signed-in checkout session (registered delegates, guest buyers, and admins testing) to upload into their own UID folder.
drop policy if exists receipt_upload on storage.objects;
create policy receipt_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists receipt_read on storage.objects;
create policy receipt_read on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (private.has_role(array['admin']) and exists(select 1 from public.order_receipts where storage_key = name))
    )
  );

-- 2. Shop settings & pricing columns
alter table public.shop_settings
  add column if not exists merch_packs_active boolean not null default true,
  add column if not exists early_bird_active boolean not null default true,
  add column if not exists early_bird_ends_at timestamptz not null default '2026-12-06T10:00:00Z'::timestamptz;

alter table public.product_variants
  add column if not exists early_bird_price_minor integer check (early_bird_price_minor is null or early_bird_price_minor > 0),
  add column if not exists standard_price_minor integer check (standard_price_minor is null or standard_price_minor > 0);

-- 3. Guest merch orders & pack color selections
alter table public.orders
  alter column registration_id drop not null,
  add column if not exists user_id uuid references auth.users(id),
  add column if not exists customer_name text not null default '',
  add column if not exists customer_email text not null default '',
  add column if not exists customer_phone text not null default '',
  add column if not exists delegate_reference text;

create index if not exists orders_user on public.orders(user_id);

update public.orders o
   set user_id = coalesce(o.user_id, r.user_id),
       customer_name = case when length(trim(o.customer_name)) = 0 then r.full_name else o.customer_name end,
       customer_email = case when length(trim(o.customer_email)) = 0 then r.personal_email else o.customer_email end,
       customer_phone = case when length(trim(o.customer_phone)) = 0 then r.phone else o.customer_phone end,
       delegate_reference = coalesce(o.delegate_reference, r.reference)
  from public.registrations r
 where r.id = o.registration_id;

drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (
    private.can_view_admin()
    or user_id = auth.uid()
    or (registration_id is not null and exists(select 1 from public.registrations r where r.id = registration_id and r.user_id = auth.uid()))
  );

alter table public.order_items
  add column if not exists color text not null default '';

alter table public.order_items
  drop constraint if exists order_items_order_id_product_variant_id_key;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.order_items'::regclass
       and conname = 'order_items_order_variant_color_key'
  ) then
    alter table public.order_items
      add constraint order_items_order_variant_color_key unique (order_id, product_variant_id, color);
  end if;
end $$;

create or replace function private.queue_order_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare oid uuid; email_kind text;
begin
  if tg_table_name = 'order_receipts' then
    oid := new.order_id;
    email_kind := 'received';
  else
    if new.payment_status <> 'paid' or old.payment_status = 'paid' then return new; end if;
    oid := new.id;
    email_kind := 'confirmed';
    update public.order_emails set status = 'skipped'
     where order_id = oid and kind = 'received' and status in ('pending', 'failed');
  end if;
  insert into public.order_emails(order_id, kind, recipient, full_name, reference, total_minor, items, pickup_location)
  select
    o.id,
    email_kind,
    coalesce(nullif(trim(o.customer_email), ''), r.personal_email),
    coalesce(nullif(trim(o.customer_name), ''), r.full_name),
    o.reference,
    o.total_minor,
    (select coalesce(jsonb_agg(jsonb_build_object(
      'name', i.product_name,
      'variant', i.variant_label,
      'size', i.size,
      'quantity', i.quantity,
      'unit_price_minor', i.unit_price_minor
    ) order by i.sku), '[]'::jsonb) from public.order_items i where i.order_id = o.id),
    o.pickup_location
  from public.orders o
  left join public.registrations r on r.id = o.registration_id
  where o.id = oid
    and coalesce(nullif(trim(o.customer_email), ''), r.personal_email) is not null
  on conflict(order_id, kind) do nothing;
  return new;
end $$;

drop function if exists public.place_preorder(uuid, jsonb, bigint, jsonb);
drop function if exists public.place_preorder(uuid, jsonb, bigint, jsonb, jsonb);
drop function if exists private.place_preorder(uuid, jsonb, bigint, jsonb);
drop function if exists public.place_order(uuid, jsonb, bigint);
drop function if exists public.place_order(uuid, jsonb, bigint, jsonb);

create function public.place_order(p_key uuid, p_items jsonb, p_total bigint, p_customer jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  reg record;
  rid uuid;
  oid uuid;
  ref text;
  cname text;
  cemail text;
  cphone text;
  cref text;
  item record;
  v record;
  total bigint := 0;
  n integer;
  early_live boolean := false;
  unit_minor integer;
  effective_label text;
begin
  if uid is null then raise exception 'Start a checkout session before ordering'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  select id, reference into oid, ref
    from public.orders
   where submission_key = p_key
     and (user_id = uid or (registration_id is not null and registration_id in (select id from public.registrations where user_id = uid)));
  if found then return jsonb_build_object('id', oid, 'reference', ref); end if;

  if p_customer is not null and jsonb_typeof(p_customer) is distinct from 'object' then
    raise exception 'Invalid buyer details';
  end if;

  select id, full_name, personal_email, phone, reference
    into reg
    from public.registrations
   where user_id = uid and status in ('pending', 'approved');
  rid := reg.id;

  cname := trim(coalesce(nullif(p_customer->>'name', ''), reg.full_name, ''));
  cemail := lower(trim(coalesce(nullif(p_customer->>'email', ''), reg.personal_email, '')));
  cphone := regexp_replace(coalesce(nullif(p_customer->>'phone', ''), reg.phone, ''), '[\s-]+', '', 'g');
  cref := nullif(trim(coalesce(p_customer->>'delegate_reference', reg.reference, '')), '');

  if length(cname) < 2 or length(cname) > 200 then
    raise exception 'Enter your full name before ordering';
  end if;
  if length(cemail) > 320 or cemail !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'Enter a valid email address before ordering';
  end if;
  if cphone !~ '^\+?\d{9,13}$' then
    raise exception 'Enter a valid phone number before ordering';
  end if;
  if cref is not null and length(cref) > 80 then
    raise exception 'Delegate reference is too long';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 items';
  end if;
  if exists(select 1 from jsonb_array_elements(p_items) x where jsonb_typeof(x->'quantity') is distinct from 'number' or (x->>'quantity') !~ '^\d+$' or length(x->>'quantity') > 3) then
    raise exception 'Invalid quantity';
  end if;

  select coalesce(early_bird_active and (early_bird_ends_at is null or now() < early_bird_ends_at), false)
    into early_live
    from public.shop_settings
   where id = true;

  insert into public.orders(submission_key, registration_id, user_id, customer_name, customer_email, customer_phone, delegate_reference)
  values(p_key, rid, uid, cname, cemail, cphone, cref)
  returning id, reference into oid, ref;

  for item in
    select
      (x->>'variant_id')::uuid variant_id,
      left(trim(coalesce(x->>'color', '')), 120) color,
      sum((x->>'quantity')::integer)::integer qty
      from jsonb_array_elements(p_items) x
     group by (x->>'variant_id')::uuid, left(trim(coalesce(x->>'color', '')), 120)
     order by 1, 2
  loop
    n := item.qty;
    if n not between 1 and 100 then raise exception 'Invalid quantity'; end if;
    select pv.*, p.name, p.variant_label, p.is_active
      into v
      from public.product_variants pv
      join public.products p on p.id = pv.product_id
     where pv.id = item.variant_id
       for update of pv, p;
    if not found or not v.is_active then raise exception 'Product unavailable'; end if;
    unit_minor := case
      when early_live and v.early_bird_price_minor is not null then v.early_bird_price_minor
      when not early_live and v.standard_price_minor is not null then v.standard_price_minor
      else v.price_minor
    end;
    effective_label := case
      when length(item.color) > 0 then v.variant_label || ' · ' || item.color
      else v.variant_label
    end;
    insert into public.order_items(order_id, product_variant_id, quantity, product_name, variant_label, size, color, sku, unit_price_minor)
    values(oid, v.id, n, v.name, effective_label, v.size, item.color, v.sku, unit_minor);
    total := total + unit_minor::bigint * n;
  end loop;

  if total <= 0 then raise exception 'Order total must be greater than zero'; end if;
  if p_total is null or total <> p_total then
    raise exception 'Prices changed. Close and reopen checkout to review the new total';
  end if;

  update public.orders set total_minor = total where id = oid;
  insert into public.audit_events(actor_user_id, entity_type, entity_id, action)
  values(uid, 'order', oid, 'preordered');
  return jsonb_build_object('id', oid, 'reference', ref);
end $$;

create function public.place_preorder(p_key uuid, p_items jsonb, p_total bigint, p_receipt jsonb, p_customer jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  result jsonb;
  obj storage.objects;
  existing record;
begin
  if uid is null then raise exception 'Start a checkout session before ordering'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  select o.id, o.reference into existing
    from public.orders o
   where o.submission_key = p_key
     and (o.user_id = uid or (o.registration_id is not null and o.registration_id in (select id from public.registrations r where r.user_id = uid)));
  if found then return jsonb_build_object('id', existing.id, 'reference', existing.reference); end if;

  if not exists(select 1 from public.shop_settings where id = true and length(trim(bank_name)) > 0 and length(trim(account_name)) > 0 and length(trim(account_number)) > 0) then
    raise exception 'Bank transfer details are not configured yet. Please check back later.';
  end if;

  select * into obj
    from storage.objects
   where bucket_id = 'payment-receipts'
     and name = p_receipt->>'storage_key'
     and split_part(name, '/', 1) = uid::text;
  if not found or (obj.metadata->>'size')::bigint not between 1 and 5242880 or obj.metadata->>'mimetype' not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then
    raise exception 'Upload a PDF or image receipt up to 5 MB';
  end if;
  if length(trim(coalesce(p_receipt->>'original_name', ''))) = 0 then
    raise exception 'Receipt filename required';
  end if;

  result := public.place_order(p_key, p_items, p_total, p_customer);
  insert into public.order_receipts(order_id, transfer_reference, storage_key, original_name, mime_type, size_bytes)
  values((result->>'id')::uuid, 'CAT7-PAY-' || upper(p_key::text), obj.name, left(p_receipt->>'original_name', 255), obj.metadata->>'mimetype', (obj.metadata->>'size')::integer);
  return result;
end $$;

revoke all on function public.place_order(uuid, jsonb, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.place_preorder(uuid, jsonb, bigint, jsonb, jsonb) from public, anon;
grant execute on function public.place_preorder(uuid, jsonb, bigint, jsonb, jsonb) to authenticated;

-- 4. Admin merch management RPCs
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

create or replace function public.admin_delete_product(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id text := trim(coalesce(p_id, ''));
  product_row public.products;
begin
  if not private.has_role(array['admin']) then
    raise exception 'Not authorized';
  end if;
  if length(target_id) = 0 then
    raise exception 'Choose a product to remove';
  end if;

  select * into product_row from public.products where id = target_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  if exists(
    select 1
      from public.order_items oi
      join public.product_variants pv on pv.id = oi.product_variant_id
     where pv.product_id = target_id
  ) then
    raise exception 'This item already has pre-orders, so it cannot be deleted permanently. Hide it instead.';
  end if;

  delete from public.inventory_movements
   where product_variant_id in (
     select id from public.product_variants where product_id = target_id
   );

  delete from public.product_variants where product_id = target_id;
  delete from public.products where id = target_id;

  insert into public.audit_events(actor_user_id, entity_type, entity_id, action)
  values (auth.uid(), 'catalog', gen_random_uuid(), 'product_deleted:' || target_id);
end $$;

revoke all on function public.admin_delete_product(text) from public, anon, authenticated;
grant execute on function public.admin_delete_product(text) to authenticated;

-- 5. Sync live catalog with the 4 merch packs, Regular/Oversized tee sizes, and current prices
update public.product_variants set price_minor = 120000 where product_id = 'bucket-hat-tokyo';
update public.product_variants set price_minor = 20000  where product_id in ('stickers-bushido', 'stickers-shinobi');
update public.product_variants set price_minor = 35000  where product_id in ('wristband-beige', 'wristband-purple');

insert into public.products(id, name, variant_label, category, description, image_url, is_active) values
  ('pack-full', 'FULL MERCH PACK', 'COMPLETE KIT', 'MERCH PACKS', 'The complete Catalyst 7.0 bundle including the Catalyst 7.0 T-shirt (Regular or Oversized fit), woven wristband, collector sticker pack, and Tokyo Edition bucket hat at bundle savings.', '/assets/merch-packs/full-pack-cutout.webp', true),
  ('pack-starter', 'STARTER MERCH PACK', 'ESSENTIALS KIT', 'MERCH PACKS', 'Everything you need for the seminar in one bundle: the Catalyst 7.0 T-shirt (Regular or Oversized fit), woven wristband, and collector sticker pack.', '/assets/merch-packs/starter-pack-cutout.webp', true),
  ('pack-tee-hat', 'TEE + BUCKET HAT PACK', 'DUO BUNDLE', 'MERCH PACKS', 'Pair the official Catalyst 7.0 T-shirt (Regular or Oversized fit) with the Tokyo Edition canvas bucket hat for an instant event-day fit.', '/assets/merch-packs/tee-hat-pack-cutout.webp', true),
  ('pack-mini', 'MINI MERCH PACK', 'ACCESSORIES KIT', 'MERCH PACKS', 'Accessory trio bundle featuring the Catalyst Tokyo Edition bucket hat, woven delegate wristband, and collector sticker pack.', '/assets/merch-packs/mini-pack-cutout.webp', true)
on conflict(id) do update set
  name = excluded.name,
  variant_label = excluded.variant_label,
  category = excluded.category,
  description = excluded.description,
  image_url = excluded.image_url,
  is_active = excluded.is_active;

do $$
declare
  tee_id text;
  sz text;
  sizes text[] := array['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
  rec record;
begin
  create temp table _variant_sync (
    product_id text,
    sku text,
    size text,
    price_minor integer,
    early_bird_price_minor integer,
    standard_price_minor integer
  ) on commit drop;

  foreach tee_id in array array['delegate-tee-black', 'delegate-tee-white'] loop
    if exists(select 1 from public.products where id = tee_id) then
      foreach sz in array sizes loop
        insert into _variant_sync values
          (tee_id, tee_id || '-Regular - ' || sz,   'Regular - ' || sz,   210000, null, null),
          (tee_id, tee_id || '-Oversized - ' || sz, 'Oversized - ' || sz, 220000, null, null);
      end loop;
    end if;
  end loop;

  foreach sz in array sizes loop
    insert into _variant_sync values
      ('pack-full',    'pack-full-Regular - ' || sz,    'Regular - ' || sz,    349000, 349000, 365000),
      ('pack-full',    'pack-full-Oversized - ' || sz,  'Oversized - ' || sz,  359000, 359000, 375000),
      ('pack-starter', 'pack-starter-Regular - ' || sz, 'Regular - ' || sz,    229000, 229000, 245000),
      ('pack-starter', 'pack-starter-Oversized - ' || sz,'Oversized - ' || sz, 239000, 239000, 255000),
      ('pack-tee-hat', 'pack-tee-hat-Regular - ' || sz, 'Regular - ' || sz,    315000, 315000, 330000),
      ('pack-tee-hat', 'pack-tee-hat-Oversized - ' || sz,'Oversized - ' || sz, 325000, 325000, 340000);
  end loop;

  insert into _variant_sync values
    ('pack-mini', 'pack-mini-ONE SIZE', 'ONE SIZE', 159000, 159000, 175000);

  for rec in select * from _variant_sync loop
    if exists(select 1 from public.product_variants where product_id = rec.product_id and size = rec.size and color = '') then
      update public.product_variants
         set price_minor = rec.price_minor,
             early_bird_price_minor = rec.early_bird_price_minor,
             standard_price_minor = rec.standard_price_minor
       where product_id = rec.product_id and size = rec.size and color = '';
    else
      insert into public.product_variants(product_id, sku, size, price_minor, early_bird_price_minor, standard_price_minor)
      values (rec.product_id, rec.sku, rec.size, rec.price_minor, rec.early_bird_price_minor, rec.standard_price_minor)
      on conflict(sku) do update set
        size = excluded.size,
        price_minor = excluded.price_minor,
        early_bird_price_minor = excluded.early_bird_price_minor,
        standard_price_minor = excluded.standard_price_minor;
    end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
