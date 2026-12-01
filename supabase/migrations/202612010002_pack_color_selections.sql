begin;

-- Store chosen pack item colours (tee colour / wristband colour) per ordered line item
-- and allow ordering multiple colour combinations of the same pack size in one checkout.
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

create or replace function public.place_order(p_key uuid, p_items jsonb, p_total bigint, p_customer jsonb default null) returns jsonb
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

revoke all on function public.place_order(uuid, jsonb, bigint, jsonb) from public, anon, authenticated;

commit;
notify pgrst, 'reload schema';
