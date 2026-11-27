begin;

-- Ensure Early Bird & Merch Pack catalog columns and products exist cleanly in any live database state.
alter table public.shop_settings
  add column if not exists merch_packs_active boolean not null default true,
  add column if not exists early_bird_active boolean not null default true,
  add column if not exists early_bird_ends_at timestamptz not null default '2026-12-06T10:00:00Z'::timestamptz;

alter table public.product_variants
  add column if not exists early_bird_price_minor integer check (early_bird_price_minor is null or early_bird_price_minor > 0),
  add column if not exists standard_price_minor integer check (standard_price_minor is null or standard_price_minor > 0);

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
