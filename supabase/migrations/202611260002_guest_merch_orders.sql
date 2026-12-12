begin;

-- 1. Allow orders without a Catalyst delegate registration and snapshot buyer contact details on orders.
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

-- 2. Allow order owners (registered or guest sessions) to view their own orders and upload receipts under their UID folder.
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (
    private.can_view_admin()
    or user_id = auth.uid()
    or (registration_id is not null and exists(select 1 from public.registrations r where r.id = registration_id and r.user_id = auth.uid()))
  );

drop policy if exists receipt_upload on storage.objects;
create policy receipt_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-receipts' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3. Support non-delegate buyers in order confirmation email queuing.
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
    -- Never send an outdated awaiting-verification notice after approval.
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

-- 4. Replace place_order & place_preorder so both guest buyers and registered delegates can pre-order merch.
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
    select (x->>'variant_id')::uuid variant_id, sum((x->>'quantity')::integer)::integer qty
      from jsonb_array_elements(p_items) x
     group by (x->>'variant_id')::uuid
     order by 1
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
    insert into public.order_items(order_id, product_variant_id, quantity, product_name, variant_label, size, sku, unit_price_minor)
    values(oid, v.id, n, v.name, v.variant_label, v.size, v.sku, unit_minor);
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

commit;
notify pgrst, 'reload schema';
