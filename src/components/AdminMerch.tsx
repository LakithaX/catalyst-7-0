import React, { useEffect, useState } from 'react';
import { Plus, Package, ArrowLeft, Save, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { supabase, requireSupabase, errorMessage } from '../lib/supabase';
import AdminBankSettings from './AdminBankSettings';
import { useCatalog } from '../context/CatalogContext';
import { DEFAULT_EARLY_BIRD_END } from '../data/merchPacks';
import { sortProductsByOrder } from '../data/merchProducts';

type Variant = { id: string; size: string; sku: string; price_minor: number };
type Product = { id: string; name: string; variant_label: string; category: string; description: string; image_url: string; is_active: boolean; sort_order?: number | null; product_variants: Variant[] };
const empty = { id: '', name: '', variant_label: '', category: 'APPAREL', description: '', image_url: '', is_active: false };
const categories = ['MERCH PACKS', 'APPAREL', 'ACCESSORIES', 'COLLECTIBLES', 'SPECIAL SERIES'];

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminMerch({ onChanged, readOnly = true }: { onChanged?: () => void; readOnly?: boolean }) {
  const { refresh } = useCatalog();
  const [products, setProducts] = useState<Product[]>([]);
  const [comingSoon, setComingSoon] = useState(false);
  const [merchPacksActive, setMerchPacksActive] = useState(true);
  const [earlyBirdActive, setEarlyBirdActive] = useState(true);
  const [earlyBirdEndInput, setEarlyBirdEndInput] = useState(() => toDatetimeLocalValue(DEFAULT_EARLY_BIRD_END));
  const [christmasActive, setChristmasActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(true);
  const [form, setForm] = useState(empty);
  const [sizes, setSizes] = useState('');
  const [price, setPrice] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [variantEdits, setVariantEdits] = useState<Record<string, { price: string }>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [orderDirty, setOrderDirty] = useState(false);

  useEffect(() => {
    if (!imageFile) { setImagePreview(''); return; }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  function chooseImage(file: File | undefined) {
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) {
      setError('Choose a PNG, JPEG or WebP image up to 5 MB.');
      return;
    }
    setImageFile(file);
  }

  async function load() {
    if (!supabase) { setError('Connect Supabase to manage merchandise.'); return; }
    try {
      const [p, s] = await Promise.all([
        supabase.from('products').select('*,product_variants(*)').order('name'),
        supabase.from('shop_settings').select('*').eq('id', true).single(),
      ]);
      if (p.error) throw p.error;
      if (s.error) throw s.error;
      const settings = s.data as Record<string, any>;
      setProducts(sortProductsByOrder((p.data || []) as Product[]));
      setOrderDirty(false);
      setComingSoon(Boolean(settings.coming_soon));
      setMerchPacksActive(settings.merch_packs_active ?? true);
      setEarlyBirdActive(settings.early_bird_active ?? true);
      setEarlyBirdEndInput(toDatetimeLocalValue(settings.early_bird_ends_at || DEFAULT_EARLY_BIRD_END));
      setChristmasActive(Boolean(settings.christmas_active));
      setReady(true);
    } catch (e) { setError(errorMessage(e)); }
  }

  useEffect(() => { void load(); }, []);

  function formatMerchError(err: unknown): string {
    const raw = errorMessage(err);
    if (/admin_reorder_products|sort_order/i.test(raw)) {
      return `Database update required: run supabase/migrations/202612010004_product_sort_order.sql in your Supabase SQL Editor, then refresh. (${raw})`;
    }
    if (/christmas/i.test(raw)) {
      return `Database update required: run supabase/migrations/202612240001_christmas_offer.sql in your Supabase SQL Editor, then refresh. (${raw})`;
    }
    if (/schema cache|Could not find the function public\.admin_|row-level security|bucket not found/i.test(raw)) {
      return `Database update required: run supabase/migrations/202612010003_sync_live_shop_and_checkout.sql in your Supabase SQL Editor, then refresh. (${raw})`;
    }
    return raw;
  }

  function moveProduct(id: string, toIndex: number) {
    if (toIndex < 0 || toIndex >= products.length) return;
    const fromIndex = products.findIndex(item => item.id === id);
    if (fromIndex < 0 || fromIndex === toIndex) return;
    const next = [...products];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setProducts(next);
    setOrderDirty(true);
    setError('');
    setMessage('');
  }

  async function saveOrder() {
    await run(async () => {
      const { error } = await requireSupabase().rpc('admin_reorder_products', {
        p_ids: products.map(p => p.id),
      });
      if (error) throw error;
      setOrderDirty(false);
      setMessage('Merchandise display order updated.');
    });
  }

  async function run(action: () => Promise<void>) {
    if (readOnly) return;
    setBusy(true); setError(''); setMessage('');
    try { await action(); await load(); await refresh(); onChanged?.(); }
    catch (e) { setError(formatMerchError(e)); }
    finally { setBusy(false); }
  }

  async function toggleShop() {
    await run(async () => {
      const { error } = await requireSupabase().rpc('admin_shop_settings', { p_coming_soon: !comingSoon });
      if (error) throw error;
      setMessage(comingSoon
        ? 'The shop is now open. The website updates within about 10 seconds.'
        : 'The shop and the home page now display Coming soon. New orders are paused. The website updates within about 10 seconds.');
    });
  }

  async function toggleMerchPacks() {
    await run(async () => {
      const { error } = await requireSupabase().rpc('admin_toggle_merch_packs', { p_active: !merchPacksActive });
      if (error) throw error;
      setMessage(!merchPacksActive
        ? 'Merch Packs section is now visible on the home page.'
        : 'Merch Packs section is now hidden from the home page.');
    });
  }

  async function toggleChristmas() {
    await run(async () => {
      const { error } = await requireSupabase().rpc('admin_christmas_settings', { p_active: !christmasActive });
      if (error) throw error;
      setMessage(!christmasActive
        ? 'Christmas is on. The offer prices and theme appear on the website within about 10 seconds.'
        : 'Christmas is off. The theme and Christmas offer are removed from the website within about 10 seconds.');
    });
  }

  async function saveEarlyBird(nextActive: boolean, localDateStr: string) {
    await run(async () => {
      const parsed = !nextActive && !localDateStr.trim()
        ? new Date(DEFAULT_EARLY_BIRD_END)
        : new Date(localDateStr);
      if (Number.isNaN(parsed.getTime())) throw new Error('Choose a valid early-bird end date and time.');
      const { error } = await requireSupabase().rpc('admin_early_bird_settings', {
        p_active: nextActive,
        p_ends_at: parsed.toISOString(),
      });
      if (error) throw error;
      setMessage(nextActive
        ? 'Early-bird offer and pack pricing updated.'
        : 'Early-bird offer turned off. Standard pack pricing is now active.');
    });
  }

  function edit(p?: Product) {
    setImageFile(null);
    setConfirmDeleteId(null);
    setForm(p ? { id: p.id, name: p.name, variant_label: p.variant_label, category: p.category, description: p.description, image_url: p.image_url, is_active: p.is_active } : empty);
    setCreating(!p); setSizes(''); setPrice(''); setEditing(true); setError(''); setMessage('');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      const sizeList = sizes.split(',').map(s => s.trim()).filter(Boolean);
      if (new Set(sizeList).size !== sizeList.length) throw new Error('Remove duplicate sizes.');
      const amount = Math.round(Number(price) * 100);
      if (creating && (!Number.isFinite(amount) || amount <= 0)) throw new Error('Enter a positive pre-order price.');
      const db = requireSupabase();
      let imageUrl = form.image_url;
      if (imageFile) {
        try { const bitmap = await createImageBitmap(imageFile); bitmap.close(); } catch { throw new Error('This image could not be opened. Choose a valid PNG, JPEG or WebP image.'); }
        const { data: auth, error: authError } = await db.auth.getUser();
        if (authError || !auth.user) throw new Error('Sign in before uploading an image.');
        const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
        const key = `${auth.user.id}/${crypto.randomUUID()}.${extensions[imageFile.type]}`;
        const { error: uploadError } = await db.storage.from('merch-images').upload(key, imageFile, { contentType: imageFile.type, upsert: false });
        if (uploadError) throw uploadError;
        imageUrl = db.storage.from('merch-images').getPublicUrl(key).data.publicUrl;
        setForm(current => ({ ...current, image_url: imageUrl })); setImageFile(null);
      }
      if (!imageUrl) throw new Error('Upload a product image.');
      const { error } = await db.rpc('admin_save_product', {
        p_product: { ...form, image_url: imageUrl },
        p_variants: creating ? (sizeList.length ? sizeList : ['']).map(size => ({ size, price_minor: amount })) : null,
      });
      if (error) throw error;
      setEditing(false); setMessage(creating ? 'Product created.' : 'Product updated.');
    });
  }

  async function visibility(p: Product) {
    await run(async () => {
      const { product_variants, ...product } = p;
      const { error } = await requireSupabase().rpc('admin_save_product', { p_product: { ...product, is_active: !p.is_active }, p_variants: null });
      if (error) throw error;
      setMessage(p.is_active ? 'Product hidden from the shop.' : 'Product published.');
    });
  }

  async function removeProduct(p: Product) {
    await run(async () => {
      const { error } = await requireSupabase().rpc('admin_delete_product', { p_id: p.id });
      if (error) throw error;
      setConfirmDeleteId(null);
      if (form.id === p.id) setEditing(false);
      setMessage(`Removed ${p.name}${p.variant_label ? ` (${p.variant_label})` : ''} from the catalog.`);
    });
  }

  const selected = products.find(p => p.id === form.id);
  const shopOpen = !comingSoon;

  return (
    <section className="admin-merch">
      {error && <div className="admin-error" role="alert">{error}{!ready && <button onClick={() => void load()}>Retry</button>}</div>}
      {message && <p className="admin-merch-message" role="status">{message}</p>}

      {/* PUBLIC SHOP STATUS toggle (ON = shop open, OFF = Coming soon / paused) */}
      <div className="admin-shop-control">
        <div className="min-w-0 flex-1">
          <span className="admin-eyebrow">PUBLIC SHOP STATUS</span>
          <h2>{shopOpen ? 'Merchandise shop is open' : 'Merchandise shop is paused (Coming soon)'}</h2>
          <p>{shopOpen
            ? 'Published products are visible on the shop page and the home page, and are available to pre-order.'
            : 'The shop page and the merchandise box on the home page show Coming soon, and new orders are paused.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={shopOpen} aria-label="Open or pause the merchandise shop"
          className={`admin-shop-switch ${shopOpen ? 'on' : ''}`}
          disabled={readOnly || !ready || busy}
          onClick={() => void toggleShop()}>
          <span />
        </button>
      </div>

      {/* MERCH PACKS SECTION toggle (ON = live on home page, OFF = hidden) */}
      <div className="admin-shop-control">
        <div className="min-w-0 flex-1">
          <span className="admin-eyebrow">MERCH PACKS SECTION</span>
          <h2>{merchPacksActive ? 'Merch Packs section is live' : 'Merch Packs section is hidden'}</h2>
          <p>{merchPacksActive
            ? 'The Official Merch Packs section and its early-bird popup are visible on the home page.'
            : 'The Merch Packs section and popup are hidden from the home page.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={merchPacksActive} aria-label="Show or hide the Merch Packs section"
          className={`admin-shop-switch ${merchPacksActive ? 'on' : ''}`}
          disabled={readOnly || !ready || busy}
          onClick={() => void toggleMerchPacks()}>
          <span />
        </button>
      </div>

      {/* CHRISTMAS toggle (ON = offer prices + site theme) */}
      <div className="admin-shop-control">
        <div className="min-w-0 flex-1">
          <span className="admin-eyebrow">CHRISTMAS OFFER &amp; THEME</span>
          <h2>{christmasActive ? 'Christmas offer and theme are on' : 'Christmas offer and theme are off'}</h2>
          <p>{christmasActive
            ? 'Merch packs are sold at the early-bird prices as a Christmas Offer, and the website shows the Christmas lights, frost and frozen petals. This stays on until you turn it off.'
            : 'Turn this on to sell merch packs at the early-bird prices as a Christmas Offer and add Christmas lights, frost and frozen petals to the website.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={christmasActive} aria-label="Turn the Christmas offer and theme on or off"
          className={`admin-shop-switch ${christmasActive ? 'on' : ''}`}
          disabled={readOnly || !ready || busy}
          onClick={() => void toggleChristmas()}>
          <span />
        </button>
      </div>

      {/* EARLY BIRD OFFER & COUNTDOWN */}
      <div className="admin-shop-control admin-merch-early-bird">
        <div className="min-w-0">
          <span className="admin-eyebrow">EARLY BIRD OFFER &amp; COUNTDOWN</span>
          <h2>{earlyBirdActive ? 'Early-bird bundle prices are active' : 'Early-bird offer is off'}</h2>
          <p>{earlyBirdActive
            ? 'The 10-day countdown and discounted Early Bird pack prices apply across the home popup, home section, and /merch store until the end date.'
            : christmasActive
              ? 'The countdown is hidden. Packs still use the discounted prices because the Christmas offer is on.'
              : 'Standard pack prices are shown everywhere and the countdown is hidden.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={earlyBirdActive} aria-label="Toggle Early Bird offer"
          className={`admin-shop-switch ${earlyBirdActive ? 'on' : ''}`}
          disabled={readOnly || !ready || busy}
          onClick={() => void saveEarlyBird(!earlyBirdActive, earlyBirdEndInput)}>
          <span />
        </button>
        <div className="admin-merch-early-bird-controls">
          <label className="admin-merch-early-bird-date" style={{ fontSize: 12, fontWeight: 600 }}>
            Ends at
            <input
              type="datetime-local"
              readOnly={readOnly}
              disabled={readOnly || !ready || busy}
              value={earlyBirdEndInput}
              onChange={e => setEarlyBirdEndInput(e.target.value)}
              style={{ minHeight: 44, background: '#fff' }}
            />
          </label>
          {!readOnly && (
            <div className="admin-merch-early-bird-actions">
              <button type="button" disabled={!ready || busy} onClick={() => void saveEarlyBird(earlyBirdActive, earlyBirdEndInput)}
                style={{ border: '1px solid #252321', background: '#fff', color: '#252321' }}>
                Save end date
              </button>
              <button type="button" disabled={!ready || busy} onClick={() => {
                const tenDays = toDatetimeLocalValue(new Date(Date.now() + 10 * 86400 * 1000).toISOString());
                setEarlyBirdEndInput(tenDays);
                void saveEarlyBird(true, tenDays);
              }}
                style={{ border: 'none', background: '#B51E23', color: '#fff' }}>
                Reset to +10 days
              </button>
            </div>
          )}
        </div>
      </div>

      {!editing ? (
        <>
          <div className="admin-section-heading">
            <div>
              <h2>Merchandise catalogue</h2>
              <p>Manage what delegates see and take home.</p>
            </div>
            {!readOnly && <button className="admin-merch-primary" disabled={!ready || busy} onClick={() => edit()}><Plus size={16} />New product</button>}
          </div>
          <label className="admin-search"><input aria-label="Search merchandise" placeholder="Search merchandise…" value={search} onChange={e => setSearch(e.target.value)} /></label>
          {orderDirty && !readOnly && (
            <div className="admin-order-banner" role="region" aria-label="Unsaved display order">
              <div className="admin-order-banner-copy">
                <strong>Unsaved merchandise order</strong>
                <span>Changes only go live on /merch after you click Save order.</span>
              </div>
              <div className="admin-order-banner-actions">
                <button type="button" className="admin-merch-secondary" disabled={busy} onClick={() => void load()}>
                  Reset
                </button>
                <button type="button" className="admin-merch-primary" disabled={busy} onClick={() => void saveOrder()}>
                  <Save size={15} />
                  Save order
                </button>
              </div>
            </div>
          )}
          <div className="admin-product-grid">
            {products
              .filter(p => `${p.name} ${p.variant_label}`.toLowerCase().includes(search.toLowerCase()))
              .map(p => {
                const fullIndex = products.findIndex(item => item.id === p.id);
                return (
              <article className="admin-product-card" key={p.id}>
                <div className="admin-product-image">
                  <img src={p.image_url} alt={p.name} />
                  <span className="admin-order-badge" aria-label={`Display position ${fullIndex + 1}`}>#{fullIndex + 1}</span>
                  <span className={`admin-status ${p.is_active ? 'approved' : 'pending'}`}>{p.is_active ? 'Published' : 'Hidden'}</span>
                </div>
                <div className="admin-product-content">
                  <p className="admin-eyebrow">{p.category}</p>
                  <h3>{p.name}</h3>
                  <p>{p.variant_label}</p>
                  <small>{p.product_variants.length} variants · Pre-order</small>
                  {!readOnly && products.length > 1 && (
                    <div className="admin-product-order-bar">
                      <span className="admin-product-order-label">Display order</span>
                      <div className="admin-product-order-controls">
                        <select
                          aria-label={`Display position for ${p.name}`}
                          className="admin-product-order-select"
                          disabled={busy}
                          value={fullIndex}
                          onChange={e => moveProduct(p.id, Number(e.target.value))}
                        >
                          {products.map((_, idx) => (
                            <option key={idx} value={idx}>#{idx + 1}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="admin-product-order-step"
                          aria-label={`Move ${p.name} earlier`}
                          title="Move up"
                          disabled={busy || fullIndex <= 0}
                          onClick={() => moveProduct(p.id, fullIndex - 1)}
                        >
                          <ArrowUp size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="admin-product-order-step"
                          aria-label={`Move ${p.name} later`}
                          title="Move down"
                          disabled={busy || fullIndex >= products.length - 1}
                          onClick={() => moveProduct(p.id, fullIndex + 1)}
                        >
                          <ArrowDown size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                  <div>
                    {confirmDeleteId === p.id && !readOnly ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void removeProduct(p)}
                          style={{ background: '#b51e23', borderColor: '#b51e23', color: '#fffaf1' }}
                        >
                          Confirm remove
                        </button>
                        <button type="button" disabled={busy} onClick={() => setConfirmDeleteId(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" disabled={busy} onClick={() => edit(p)}>{readOnly ? 'View product' : 'Edit product'}</button>
                        {!readOnly && <button type="button" disabled={busy} onClick={() => void visibility(p)}>{p.is_active ? 'Hide' : 'Publish'}</button>}
                        {!readOnly && (
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Remove ${p.name}`}
                            onClick={() => { setError(''); setMessage(''); setConfirmDeleteId(p.id); }}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            <Trash2 size={12} aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {confirmDeleteId === p.id && error && (
                    <p role="alert" style={{ marginTop: 10, color: '#9e2722', fontSize: 12, lineHeight: 1.5 }}>
                      {error}
                    </p>
                  )}
                </div>
              </article>
                );
              })}
          </div>
          {ready && !products.length && (
            <div className="admin-merch-empty">
              <Package size={30} />
              <h3>Your catalogue is empty</h3>
              <p>Run the existing catalogue seed or create your first product above.</p>
            </div>
          )}
        </>
      ) : (
        <>
          <button className="admin-text-button" disabled={busy} onClick={() => setEditing(false)}><ArrowLeft size={15} />Back to catalogue</button>
          <form className="admin-product-form" onSubmit={submit}>
            <h2>{readOnly ? 'View merchandise' : creating ? 'Create merchandise' : 'Edit merchandise'}</h2>
            <fieldset disabled={readOnly || busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, width: '100%' }}>
              <div className="admin-form-grid">
                <label>Product name<input required maxLength={150} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
                <label>Product ID<input required disabled={!creating} pattern="[a-z0-9][a-z0-9-]{0,79}" placeholder="catalyst-tote" value={form.id} onChange={e => setForm({ ...form, id: e.target.value })} /><small>Unique lowercase ID with hyphens.</small></label>
                <label>Edition / colour label<input required placeholder="Natural canvas" value={form.variant_label} onChange={e => setForm({ ...form, variant_label: e.target.value })} /></label>
                <label>Category<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
                <label className="wide">Description<textarea required rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
                <div className="wide admin-merch-image-upload">
                  {(imagePreview || form.image_url) && <img src={imagePreview || form.image_url} alt="Product image preview" />}
                  {!readOnly && (
                    <label>{form.image_url ? 'Replace product image' : 'Product image'}
                      <input type="file" accept="image/png,image/jpeg,image/webp" required={!form.image_url && !imageFile} onChange={e => { chooseImage(e.target.files?.[0]); e.target.value = ''; }} />
                      <small>PNG, JPEG or WebP, up to 5 MB. The image uploads when you save the product.</small>
                      {imageFile && <small>Selected: {imageFile.name}</small>}
                    </label>
                  )}
                </div>
                {creating && (
                  <>
                    <label>Sizes, separated by commas<input placeholder="S, M, L, XL" value={sizes} onChange={e => setSizes(e.target.value)} /><small>Leave blank for one size.</small></label>
                    <label>Price per variant (LKR)<input type="number" min="0.01" step="0.01" required value={price} onChange={e => setPrice(e.target.value)} /></label>
                  </>
                )}
              </div>
              <label className="admin-check"><input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />Publish in the shop</label>
            </fieldset>
            {!readOnly && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <button type="submit" className="admin-merch-primary" disabled={busy}><Save size={15} />{busy ? 'Saving…' : 'Save product'}</button>
                {!creating && selected && (
                  confirmDeleteId === selected.id ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void removeProduct(selected)}
                        style={{ minHeight: 44, borderRadius: 100, padding: '12px 18px', border: '1px solid #b51e23', background: '#b51e23', color: '#fffaf1', fontSize: 11, fontWeight: 600 }}
                      >
                        Confirm remove
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                        style={{ minHeight: 44, borderRadius: 100, padding: '12px 18px', border: '1px solid #dfd0ba', background: '#f5ebdc', color: '#796751', fontSize: 11, fontWeight: 600 }}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { setError(''); setMessage(''); setConfirmDeleteId(selected.id); }}
                      style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 100, padding: '12px 18px', border: '1px solid #dfd0ba', background: '#f5ebdc', color: '#a03227', fontSize: 11, fontWeight: 600 }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Remove product</span>
                    </button>
                  )
                )}
              </div>
            )}
            {error && (
              <p role="alert" style={{ marginTop: 10, color: '#9e2722', fontSize: 12, lineHeight: 1.5 }}>
                {error}
              </p>
            )}
          </form>
          {!creating && selected && (
            <section className="admin-variant-editor">
              <h2>Size & pre-order price</h2>
              <p>Pre-orders have no stock limits. Update the price for each size.</p>
              {selected.product_variants.map(v => {
                const values = variantEdits[v.id] || { price: String(v.price_minor / 100) };
                return (
                  <form key={v.id} className="admin-variant-form" onSubmit={e => {
                    e.preventDefault();
                    void run(async () => {
                      const { error } = await requireSupabase().rpc('admin_variant_price', { p_id: v.id, p_price: Math.round(Number(values.price) * 100) });
                      if (error) throw error;
                      setMessage('Variant updated.');
                      setVariantEdits(prev => { const next = { ...prev }; delete next[v.id]; return next; });
                    });
                  }}>
                    <strong>{v.size || 'One size'}<small>Pre-order</small></strong>
                    <label>Price (LKR)<input readOnly={readOnly} required type="number" min="0.01" step="0.01" value={values.price} onChange={e => setVariantEdits({ ...variantEdits, [v.id]: { ...values, price: e.target.value } })} /></label>
                    {!readOnly && <button disabled={busy} type="submit">Save</button>}
                  </form>
                );
              })}
            </section>
          )}
        </>
      )}
      <AdminBankSettings readOnly={readOnly} onSaved={() => { void load(); void refresh(); }} />
    </section>
  );
}
