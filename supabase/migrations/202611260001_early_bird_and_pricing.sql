begin;

-- 1. Early Bird toggle & 10-day countdown deadline on shop_settings
alter table public.shop_settings
  add column if not exists early_bird_active boolean not null default true,
  add column if not exists early_bird_ends_at timestamptz not null default '2026-12-06T10:00:00Z'::timestamptz;

-- 2. Optional early-bird / standard pricing columns on product_variants (nullable for non-bundle items)
alter table public.product_variants
  add column if not exists early_bird_price_minor integer check (early_bird_price_minor is null or early_bird_price_minor > 0),
  add column if not exists standard_price_minor integer check (standard_price_minor is null or standard_price_minor > 0);

-- 3. Allow 'MERCH PACKS' category in admin_save_product
create or replace function public.admin_save_product(p_product jsonb,p_variants jsonb default null) returns text
language plpgsql security definer set search_path='' as $$
declare pid text; v jsonb; sz text; price integer; stock integer; vid uuid;
begin
 if not private.has_role(array['admin']) then raise exception 'Not authorized'; end if;
 pid:=trim(p_product->>'id');
 if pid is null or pid !~ '^[a-z0-9][a-z0-9-]{0,79}$' then raise exception 'Use a valid product ID'; end if;
 if length(trim(coalesce(p_product->>'name','')))=0 or length(p_product->>'name')>150
 or length(trim(coalesce(p_product->>'variant_label','')))=0
 or length(trim(coalesce(p_product->>'description','')))=0
 or coalesce(p_product->>'category','') not in ('APPAREL','ACCESSORIES','COLLECTIBLES','SPECIAL SERIES','MERCH PACKS')
 or coalesce(p_product->>'image_url','') !~ '^(https://|/assets/)' then raise exception 'Provide a name, label, category, description and HTTPS or local image path'; end if;
 if exists(select 1 from public.products where id=pid) then
  if p_variants is not null then raise exception 'Product ID already exists. Edit the existing product instead'; end if;
  update public.products set name=trim(p_product->>'name'),variant_label=trim(p_product->>'variant_label'),category=p_product->>'category',description=p_product->>'description',image_url=p_product->>'image_url',is_active=coalesce((p_product->>'is_active')::boolean,false) where id=pid;
 else
  if jsonb_typeof(p_variants) is distinct from 'array' or jsonb_array_length(p_variants) not between 1 and 30 then raise exception 'Add 1 to 30 size variants'; end if;
  insert into public.products(id,name,variant_label,category,description,image_url,is_active) values(pid,trim(p_product->>'name'),trim(p_product->>'variant_label'),p_product->>'category',p_product->>'description',p_product->>'image_url',coalesce((p_product->>'is_active')::boolean,false));
  for v in select * from jsonb_array_elements(p_variants) loop
   sz:=trim(coalesce(v->>'size','')); price:=(v->>'price_minor')::integer; stock:=0;
   if length(sz)>30 or price is null or price<=0 then raise exception 'Provide a positive pre-order price'; end if;
   insert into public.product_variants(product_id,sku,size,price_minor,stock_on_hand) values(pid,pid||'-'||case when sz='' then 'default' else sz end,sz,price,stock) returning id into vid;
  end loop;
 end if;
 insert into public.audit_events(actor_user_id,entity_type,entity_id,action) values(auth.uid(),'catalog',gen_random_uuid(),'product_saved:'||pid);
 return pid;
end $$;

-- 4. Effective Early-Bird / Standard bundle price in place_order
create or replace function public.place_order(p_key uuid,p_items jsonb,p_total bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); rid uuid; oid uuid; ref text; item record; v record; total bigint:=0; n integer;
  early_live boolean:=false; unit_minor integer;
begin
  if uid is null then raise exception 'Please sign in first'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select id into rid from public.registrations where user_id=uid and status in ('pending','approved');
  if rid is null then raise exception 'An active delegate registration is required'; end if;
  select id,reference into oid,ref from public.orders where submission_key=p_key and registration_id=rid;
  if found then return jsonb_build_object('id',oid,'reference',ref); end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Choose between 1 and 30 items'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) x where jsonb_typeof(x->'quantity') is distinct from 'number' or (x->>'quantity') !~ '^\d+$' or length(x->>'quantity')>3) then raise exception 'Invalid quantity'; end if;
  select coalesce(early_bird_active and (early_bird_ends_at is null or now()<early_bird_ends_at),false) into early_live from public.shop_settings where id=true;
  insert into public.orders(submission_key,registration_id) values(p_key,rid) returning id,reference into oid,ref;
  for item in select (x->>'variant_id')::uuid variant_id,sum((x->>'quantity')::integer)::integer qty
    from jsonb_array_elements(p_items) x group by (x->>'variant_id')::uuid order by 1 loop
    n:=item.qty;
    if n not between 1 and 100 then raise exception 'Invalid quantity'; end if;
    select pv.*,p.name,p.variant_label,p.is_active into v from public.product_variants pv join public.products p on p.id=pv.product_id
      where pv.id=item.variant_id for update of pv,p;
    if not found or not v.is_active then raise exception 'Product unavailable'; end if;
    unit_minor:=case
      when early_live and v.early_bird_price_minor is not null then v.early_bird_price_minor
      when not early_live and v.standard_price_minor is not null then v.standard_price_minor
      else v.price_minor
    end;
    insert into public.order_items(order_id,product_variant_id,quantity,product_name,variant_label,size,sku,unit_price_minor)
      values(oid,v.id,n,v.name,v.variant_label,v.size,v.sku,unit_minor);
    total:=total+unit_minor::bigint*n;
  end loop;
  if total<=0 then raise exception 'Order total must be greater than zero'; end if;
  if p_total is null or total<>p_total then raise exception 'Prices changed. Close and reopen checkout to review the new total'; end if;
  update public.orders set total_minor=total where id=oid;
  insert into public.audit_events(actor_user_id,entity_type,entity_id,action) values(uid,'order',oid,'preordered');
  return jsonb_build_object('id',oid,'reference',ref);
end $$;

-- 5. Admin RPC to manage Early Bird active toggle and countdown end date
create or replace function public.admin_early_bird_settings(p_active boolean,p_ends_at timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare effective_early boolean;
begin
  if not private.has_role(array['admin']) then raise exception 'Not authorized'; end if;
  if p_active is null or p_ends_at is null then raise exception 'Provide valid early-bird settings'; end if;
  update public.shop_settings
     set early_bird_active = p_active,
         early_bird_ends_at = p_ends_at,
         updated_at = now()
   where id = true;
  effective_early := p_active and now() < p_ends_at;
  update public.product_variants
     set price_minor = case when effective_early then early_bird_price_minor else standard_price_minor end
   where early_bird_price_minor is not null and standard_price_minor is not null;
  insert into public.audit_events(actor_user_id,entity_type,entity_id,action)
    values(auth.uid(),'shop','00000000-0000-0000-0000-000000000000',
           case when p_active then 'early_bird_updated' else 'early_bird_disabled' end);
end $$;

revoke all on function public.admin_early_bird_settings(boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.admin_early_bird_settings(boolean,timestamptz) to authenticated;

-- 6. Sync single-item prices and XS..3XL Regular/Oversized tee variants on live databases
update public.product_variants set price_minor = 120000 where product_id = 'bucket-hat-tokyo';
update public.product_variants set price_minor = 20000  where product_id in ('stickers-bushido','stickers-shinobi');
update public.product_variants set price_minor = 35000  where product_id in ('wristband-beige','wristband-purple');

do $$
declare
  tee_id text;
  sz text;
  sizes text[] := array['XS','S','M','L','XL','2XL','3XL'];
begin
  foreach tee_id in array array['delegate-tee-black','delegate-tee-white'] loop
    if exists(select 1 from public.products where id = tee_id) then
      foreach sz in array sizes loop
        insert into public.product_variants(product_id,sku,size,price_minor)
          values(tee_id,tee_id||'-Regular - '||sz,'Regular - '||sz,210000)
          on conflict(sku) do update set price_minor = 210000;
        insert into public.product_variants(product_id,sku,size,price_minor)
          values(tee_id,tee_id||'-Oversized - '||sz,'Oversized - '||sz,220000)
          on conflict(sku) do update set price_minor = 220000;
      end loop;
      delete from public.product_variants pv
       where pv.product_id = tee_id
         and pv.size in ('S','M','L','XL')
         and not exists(select 1 from public.order_items oi where oi.product_variant_id = pv.id)
         and not exists(select 1 from public.inventory_movements im where im.product_variant_id = pv.id);
    end if;
  end loop;
end $$;

-- 7. Upsert all 4 official Merch Packs and their variants
insert into public.products(id,name,variant_label,category,description,image_url,is_active) values
  ('pack-full','FULL MERCH PACK','COMPLETE KIT','MERCH PACKS','The complete Catalyst 7.0 bundle including the Catalyst 7.0 T-shirt (Regular or Oversized fit), woven wristband, collector sticker pack, and Tokyo Edition bucket hat at bundle savings.','/assets/merch-packs/full-pack-cutout.webp',true),
  ('pack-starter','STARTER MERCH PACK','ESSENTIALS KIT','MERCH PACKS','Everything you need for the seminar in one bundle: the Catalyst 7.0 T-shirt (Regular or Oversized fit), woven wristband, and collector sticker pack.','/assets/merch-packs/starter-pack-cutout.webp',true),
  ('pack-tee-hat','TEE + BUCKET HAT PACK','DUO BUNDLE','MERCH PACKS','Pair the official Catalyst 7.0 T-shirt (Regular or Oversized fit) with the Tokyo Edition canvas bucket hat for an instant event-day fit.','/assets/merch-packs/tee-hat-pack-cutout.webp',true),
  ('pack-mini','MINI MERCH PACK','ACCESSORIES KIT','MERCH PACKS','Accessory trio bundle featuring the Catalyst Tokyo Edition bucket hat, woven delegate wristband, and collector sticker pack.','/assets/merch-packs/mini-pack-cutout.webp',true)
on conflict(id) do update set
  name = excluded.name,
  variant_label = excluded.variant_label,
  category = excluded.category,
  description = excluded.description,
  image_url = excluded.image_url,
  is_active = excluded.is_active;

do $$
declare
  sz text;
  sizes text[] := array['XS','S','M','L','XL','2XL','3XL'];
begin
  foreach sz in array sizes loop
    insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor)
      values('pack-full','pack-full-Regular - '||sz,'Regular - '||sz,349000,349000,365000)
      on conflict(sku) do update set price_minor=349000, early_bird_price_minor=349000, standard_price_minor=365000;
    insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor)
      values('pack-full','pack-full-Oversized - '||sz,'Oversized - '||sz,359000,359000,375000)
      on conflict(sku) do update set price_minor=359000, early_bird_price_minor=359000, standard_price_minor=375000;

    insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor)
      values('pack-starter','pack-starter-Regular - '||sz,'Regular - '||sz,229000,229000,245000)
      on conflict(sku) do update set price_minor=229000, early_bird_price_minor=229000, standard_price_minor=245000;
    insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor)
      values('pack-starter','pack-starter-Oversized - '||sz,'Oversized - '||sz,239000,239000,255000)
      on conflict(sku) do update set price_minor=239000, early_bird_price_minor=239000, standard_price_minor=255000;

    insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor)
      values('pack-tee-hat','pack-tee-hat-Regular - '||sz,'Regular - '||sz,315000,315000,330000)
      on conflict(sku) do update set price_minor=315000, early_bird_price_minor=315000, standard_price_minor=330000;
    insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor)
      values('pack-tee-hat','pack-tee-hat-Oversized - '||sz,'Oversized - '||sz,325000,325000,340000)
      on conflict(sku) do update set price_minor=325000, early_bird_price_minor=325000, standard_price_minor=340000;
  end loop;

  insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor)
    values('pack-mini','pack-mini-ONE SIZE','ONE SIZE',159000,159000,175000)
    on conflict(sku) do update set price_minor=159000, early_bird_price_minor=159000, standard_price_minor=175000;
end $$;

commit;
notify pgrst, 'reload schema';
