import { requireSupabase } from './supabase';
import { requestOrderEmailResult } from './order-email';
import { requestAcceptanceEmailResult } from './acceptance-email';
import type { CartItem } from '../context/MerchContext';

export async function submitRegistration(key: string, answers: Record<string, string>, file: File | null) {
  const db = requireSupabase();
  const { data: { user: existing } } = await db.auth.getUser();
  let user = existing;
  if (!user?.is_anonymous) {
    const { data, error } = await db.auth.signInAnonymously();
    if (error || !data.user) throw new Error(error?.message || 'Could not start registration. Please try again.');
    user = data.user;
  }
  let storageKey: string | null = null;
  if (file) {
    storageKey = `${user.id}/${key}/cv`;
    const { data: files, error: listError } = await db.storage.from('delegate-cvs').list(`${user.id}/${key}`);
    if (listError) throw listError;
    if (!files?.some(f => f.name === 'cv')) {
      const { error } = await db.storage.from('delegate-cvs').upload(storageKey, file, { contentType: file.type, upsert: false });
      if (error) throw error;
    }
  }
  const p_file = file && storageKey ? { storage_key: storageKey, original_name: file.name } : null;
  const { data, error } = await db.rpc('submit_unverified_registration', {
    p_user_id: user.id, p_key: key, p_answers: { ...answers, clan: 'SLIIT', 'clan-sp': null }, p_file,
  });
  if (error) throw error;
  const registration = data as { id: string; reference: string };
  // The database queues the acknowledgement atomically with registration.
  // A mail failure must never turn a saved registration into a failed form.
  const emailPromise = requestAcceptanceEmailResult(registration.id);
  return { ...registration, emailPromise };
}

export type OrderQuote = { items: { variant_id: string; quantity: number; color?: string }[]; totalMinor: number };
export async function quoteOrder(cart: CartItem[]): Promise<OrderQuote> {
  if (!cart.length) throw new Error('Your bag is empty.');
  const db = requireSupabase();
  const shop = await db.from('shop_settings').select('*').eq('id', true).single();
  if (shop.error) throw shop.error;
  const settings = shop.data as Record<string, any>;
  if (settings.coming_soon) throw new Error('Merchandise is coming soon. Pre-orders are temporarily paused.');
  const endMs = settings.early_bird_ends_at ? Date.parse(settings.early_bird_ends_at) : NaN;
  // Must match public.place_order: Christmas charges the early-bird bundle prices
  const offerLive =
    Boolean(settings.christmas_active) ||
    ((settings.early_bird_active ?? true) && (!Number.isFinite(endMs) || Date.now() < endMs));
  const { data, error } = await db
    .from('product_variants')
    .select('*,products!inner(is_active)')
    .in('product_id', cart.map(i => i.productId));
  if (error) throw error;
  let totalMinor = 0;
  const items = cart.map(item => {
    const productVariants = data.filter(
      v => v.product_id === item.productId && (v as Record<string, any>).products?.is_active !== false
    ) as (Record<string, any> & {
      id: string;
      size: string;
      price_minor: number;
      early_bird_price_minor?: number | null;
      standard_price_minor?: number | null;
    })[];
    const wantedSize = item.size || '';
    const wantedColor = (item.customColor || '').trim();
    const normalizedWanted = wantedSize.trim().toLowerCase();
    const variant =
      (wantedColor && productVariants.find(v => v.size === wantedSize && (v.color || '').trim() === wantedColor)) ||
      productVariants.find(v => v.size === wantedSize) ||
      productVariants.find(v => (v.size || '').trim().toLowerCase() === normalizedWanted) ||
      (productVariants.length === 1 && (!wantedSize || wantedSize === 'ONE SIZE') && (!productVariants[0].size || productVariants[0].size.trim().toUpperCase().startsWith('ONE SIZE'))
        ? productVariants[0]
        : undefined);
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
      throw new Error(`${item.name}: enter a quantity between 1 and 100.`);
    }
    if (!productVariants.length) {
      throw new Error(`${item.name} is not active in the live store catalog yet. Run supabase/migrations/202612010003_sync_live_shop_and_checkout.sql in Supabase SQL Editor or enable it in Admin.`);
    }
    if (!variant) {
      throw new Error(`${item.name} (${wantedSize || 'selected option'}): this size is unavailable. Remove and re-add it from the shop.`);
    }
    const unitMinor =
      offerLive && variant.early_bird_price_minor != null
        ? variant.early_bird_price_minor
        : !offerLive && variant.standard_price_minor != null
          ? variant.standard_price_minor
          : variant.price_minor;
    totalMinor += unitMinor * item.quantity;
    return {
      variant_id: variant.id,
      quantity: item.quantity,
      ...(wantedColor ? { color: wantedColor } : {}),
    };
  });
  return { items, totalMinor };
}
export type OrderCustomer = {
  name: string;
  email: string;
  phone: string;
  delegateReference?: string;
};

export async function placePreorder(key: string, quote: OrderQuote, file: File, customer: OrderCustomer) {
  const db = requireSupabase();
  const { data: { user: existingUser } } = await db.auth.getUser();
  let user = existingUser;
  if (!user) {
    const { data, error } = await db.auth.signInAnonymously();
    if (error || !data.user) throw new Error(error?.message || 'Could not start checkout session. Please try again.');
    user = data.user;
  }
  if (!['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type) || file.size < 1 || file.size > 5242880) throw new Error('Use a PDF, JPEG, PNG or WebP receipt up to 5 MB.');
  const previous = await db.from('orders').select('id,reference').eq('submission_key', key).maybeSingle();
  if (previous.error) throw previous.error;
  if (previous.data) {
    const emailPromise = requestOrderEmailResult(previous.data.id, 'received');
    return { ...previous.data, emailPromise };
  }
  const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  const fileKey=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  const storageKey = `${user.id}/${key}/${fileKey}`;
  const existing = await db.storage.from('payment-receipts').list(`${user.id}/${key}`);
  if (existing.error) throw existing.error;
  if (!existing.data.some(f => f.name === fileKey)) {
    const upload = await db.storage.from('payment-receipts').upload(storageKey, file, {contentType:file.type, upsert:false});
    if (upload.error) {
      if (/row-level security|bucket not found/i.test(upload.error.message || '')) {
        throw new Error(
          `Database checkout update required: run supabase/migrations/202612010003_sync_live_shop_and_checkout.sql in your Supabase SQL Editor, then try placing your order again. (${upload.error.message})`
        );
      }
      throw upload.error;
    }
  }
  const {data,error} = await db.rpc('place_preorder', {
    p_key:key,
    p_items:quote.items,
    p_total:quote.totalMinor,
    p_receipt:{storage_key:storageKey,original_name:file.name},
    p_customer:{
      name: customer.name.trim(),
      email: customer.email.trim(),
      phone: customer.phone.trim(),
      delegate_reference: customer.delegateReference?.trim() || null,
    },
  });
  if (error) {
    if (/schema cache|Could not find the function|column "color"|p_customer/i.test(error.message || '')) {
      throw new Error(
        `Database checkout update required: run supabase/migrations/202612010003_sync_live_shop_and_checkout.sql in your Supabase SQL Editor, then refresh. (${error.message})`
      );
    }
    throw error;
  }
  const order = data as {id:string;reference:string};
  const emailPromise = requestOrderEmailResult(order.id, 'received');
  return { ...order, emailPromise };
}
