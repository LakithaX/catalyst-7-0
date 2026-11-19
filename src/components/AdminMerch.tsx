import React, { useEffect, useState } from 'react';
import { Plus, Package, ArrowLeft, Save } from 'lucide-react';
import { supabase, requireSupabase, errorMessage } from '../lib/supabase';
import AdminBankSettings from './AdminBankSettings';
import { useCatalog } from '../context/CatalogContext';

type Variant = { id: string; size: string; sku: string; price_minor: number };
type Product = { id: string; name: string; variant_label: string; category: string; description: string; image_url: string; is_active: boolean; product_variants: Variant[] };
const empty = { id: '', name: '', variant_label: '', category: 'APPAREL', description: '', image_url: '', is_active: false };
const categories = ['APPAREL', 'ACCESSORIES', 'COLLECTIBLES', 'SPECIAL SERIES'];

export default function AdminMerch({ onChanged, readOnly = true }: { onChanged?: () => void; readOnly?: boolean }) {
  const { refresh } = useCatalog();
  const [products, setProducts] = useState<Product[]>([]);
  const [comingSoon, setComingSoon] = useState(false);
  const [merchPacksActive, setMerchPacksActive] = useState(true);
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
        supabase.from('shop_settings').select('coming_soon,merch_packs_active').eq('id', true).single(),
      ]);
      if (p.error) throw p.error;
      if (s.error) throw s.error;
      setProducts(p.data);
      setComingSoon(s.data.coming_soon);
      setMerchPacksActive(s.data.merch_packs_active ?? true);
      setReady(true);
    } catch (e) { setError(errorMessage(e)); }
  }

  useEffect(() => { void load(); }, []);

  async function run(action: () => Promise<void>) {
    if (readOnly) return;
    setBusy(true); setError(''); setMessage('');
    try { await action(); await load(); await refresh(); onChanged?.(); }
    catch (e) { setError(errorMessage(e)); }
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

  function edit(p?: Product) {
    setImageFile(null);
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

  const selected = products.find(p => p.id === form.id);

  return (
    <section className="admin-merch">
      {/* PUBLIC SHOP STATUS toggle */}
      <div className="admin-shop-control">
        <div>
          <span className="admin-eyebrow">PUBLIC SHOP STATUS</span>
          <h2>{comingSoon ? 'Coming soon is on' : 'Merchandise shop is open'}</h2>
          <p>{comingSoon
            ? 'The shop page and the merchandise box on the home page show Coming soon, and new orders are paused.'
            : 'Published products are visible on the shop page and the home page, and are available to pre-order.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={comingSoon} aria-label="Temporarily show Coming soon"
          className={`admin-shop-switch ${comingSoon ? 'on' : ''}`}
          disabled={readOnly || !ready || busy}
          onClick={() => void toggleShop()}>
          <span />
        </button>
      </div>

      {/* MERCH PACKS SECTION toggle */}
      <div className="admin-shop-control">
        <div>
          <span className="admin-eyebrow">MERCH PACKS SECTION</span>
          <h2>{merchPacksActive ? 'Merch Packs section is live' : 'Merch Packs section is hidden'}</h2>
          <p>{merchPacksActive
            ? 'The Official Merch Packs section and its early-bird popup are visible on the home page.'
            : 'The Merch Packs section and popup are hidden from the home page.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={!merchPacksActive} aria-label="Show or hide the Merch Packs section"
          className={`admin-shop-switch ${!merchPacksActive ? 'on' : ''}`}
          disabled={readOnly || !ready || busy}
          onClick={() => void toggleMerchPacks()}>
          <span />
        </button>
      </div>

      {error && <div className="admin-error" role="alert">{error}{!ready && <button onClick={() => void load()}>Retry</button>}</div>}
      {message && <p className="admin-merch-message" role="status">{message}</p>}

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
          <div className="admin-product-grid">
            {products.filter(p => `${p.name} ${p.variant_label}`.toLowerCase().includes(search.toLowerCase())).map(p => (
              <article className="admin-product-card" key={p.id}>
                <div className="admin-product-image">
                  <img src={p.image_url} alt={p.name} />
                  <span className={`admin-status ${p.is_active ? 'approved' : 'pending'}`}>{p.is_active ? 'Published' : 'Hidden'}</span>
                </div>
                <div className="admin-product-content">
                  <p className="admin-eyebrow">{p.category}</p>
                  <h3>{p.name}</h3>
                  <p>{p.variant_label}</p>
                  <small>{p.product_variants.length} variants · Pre-order</small>
                  <div>
                    <button disabled={busy} onClick={() => edit(p)}>{readOnly ? 'View product' : 'Edit product'}</button>
                    {!readOnly && <button disabled={busy} onClick={() => void visibility(p)}>{p.is_active ? 'Hide' : 'Publish'}</button>}
                  </div>
                </div>
              </article>
            ))}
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
            <fieldset disabled={readOnly || busy} style={{ border: 0, padding: 0, margin: 0 }}>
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
            {!readOnly && <button type="submit" className="admin-merch-primary" disabled={busy}><Save size={15} />{busy ? 'Saving…' : 'Save product'}</button>}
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
