import { writeFileSync } from 'node:fs';
import { MERCH_PRODUCTS, resolveVariantPrice } from '../src/data/merchProducts';

const q = (value: string) => `'${value.replaceAll("'", "''")}'`;
let sql =
  '-- Catalog snapshot from src/data/merchProducts.ts. Confirm commercial details before launch.\n-- No stock is invented. Admin must enter actual stock before orders can be placed.\nbegin;\n';

for (const p of MERCH_PRODUCTS) {
  sql += `insert into public.products(id,name,variant_label,category,description,image_url,is_active) values(${[
    p.id,
    p.name,
    p.variant,
    p.category,
    p.description,
    p.images[0],
  ]
    .map(q)
    .join(',')},${p.isAvailable}) on conflict(id) do nothing;\n`;
  for (const size of p.options?.sizes || ['']) {
    const sku = `${p.id}-${size || 'default'}`;
    const priceMinor = Math.round(resolveVariantPrice(p, size) * 100);
    const stdPrice = p.variantStandardPrices?.[size];
    if (stdPrice != null) {
      const stdMinor = Math.round(stdPrice * 100);
      sql += `insert into public.product_variants(product_id,sku,size,price_minor,early_bird_price_minor,standard_price_minor) values(${q(p.id)},${q(sku)},${q(size)},${priceMinor},${priceMinor},${stdMinor}) on conflict(sku) do nothing;\n`;
    } else {
      sql += `insert into public.product_variants(product_id,sku,size,price_minor) values(${q(p.id)},${q(sku)},${q(size)},${priceMinor}) on conflict(sku) do nothing;\n`;
    }
  }
}

sql += 'commit;\n';
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), sql);
