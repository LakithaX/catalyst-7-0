import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCatalog } from '../../context/CatalogContext';
import {
  PACKS,
  ITEM_PRICES,
  EARLY_BIRD_ACTIVE,
  itemLabel,
  lkr,
  packPrice,
  packSaving,
  separateTotal,
  type ItemKey,
  type MerchPack,
  type Size,
} from '../../data/merchPacks';

// ============================================================================
// MERCH PACK SECTION (home page). Prices live in src/data/merchPacks.ts.
// Light on purpose: no GSAP, no looping animation. One fade-in per card.
// Full-viewport layout: section fills 100svh, cards scale to fit.
// ============================================================================

const INK = '#252321';
const RED = '#C9362B';
const RED_DARK = '#B51E23';
const DISPLAY = 'var(--font-display)';
const BRUSH = 'var(--font-accent)';
const LABEL = 'var(--font-label)';
const BODY = 'var(--font-body)';

const SEIGAIHA =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='20' viewBox='0 0 40 20'%3E%3Cg fill='none' stroke='%23C9362B' stroke-width='1.4'%3E%3Ccircle cx='20' cy='20' r='18'/%3E%3Ccircle cx='20' cy='20' r='12'/%3E%3Ccircle cx='20' cy='20' r='6'/%3E%3Ccircle cx='0' cy='10' r='18'/%3E%3Ccircle cx='0' cy='10' r='12'/%3E%3Ccircle cx='0' cy='10' r='6'/%3E%3Ccircle cx='40' cy='10' r='18'/%3E%3Ccircle cx='40' cy='10' r='12'/%3E%3Ccircle cx='40' cy='10' r='6'/%3E%3C/g%3E%3C/svg%3E\")";

const ITEM_KANJI: Record<ItemKey, string> = { tee: '衣', wristband: '輪', stickers: '印', hat: '帽' };
const ITEM_MATCH: Record<ItemKey, RegExp> = {
  tee: /t-?shirt|\btee\b/i,
  wristband: /wrist/i,
  stickers: /sticker/i,
  hat: /bucket|\bhat\b/i,
};

/** Look in the live catalog for a photo of this item (falls back to a kanji stamp if none is found) */
function findImage(products: { name: string; variant?: string; images?: string[] }[], key: ItemKey, size: Size): string | undefined {
  let list = products.filter((p) => ITEM_MATCH[key].test(p.name));
  if (key === 'tee' && list.length) {
    const isOver = (p: { name: string; variant?: string }) => /oversized/i.test(`${p.name} ${p.variant ?? ''}`);
    const over = list.filter(isOver);
    const reg = list.filter((p) => !isOver(p));
    list = size === 'oversized' ? (over.length ? over : list) : reg.length ? reg : list;
  }
  return list[0]?.images?.[0];
}

function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

const Hanko = ({ char, size = 36 }: { char: string; size?: number }) => (
  <span
    aria-hidden="true"
    className="grid shrink-0 place-items-center rounded-[4px] text-white"
    style={{ width: size, height: size, background: RED, fontSize: size * 0.56, fontFamily: BRUSH }}
  >
    {char}
  </span>
);

function ItemTile({ k, size, products }: { k: ItemKey; size: Size; products: { name: string; variant?: string; images?: string[] }[] }) {
  const src = findImage(products, k, size);
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return (
    <li className="flex items-center gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF6EE] p-2">
      <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#E5DDD0] bg-white">
        {src && !bad ? (
          <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} className="h-full w-full object-contain" />
        ) : (
          <Hanko char={ITEM_KANJI[k]} size={24} />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-bold" style={{ fontFamily: LABEL, color: INK }}>
          {itemLabel(k, size)}
        </span>
        <span className="block text-[11px] text-[#736B63]">{lkr(ITEM_PRICES[k][size])}</span>
      </span>
    </li>
  );
}

function PackCard({
  pack,
  size,
  products,
  index,
}: {
  pack: MerchPack;
  size: Size;
  products: { name: string; variant?: string; images?: string[] }[];
  index: number;
}) {
  const [ref, seen] = useReveal<HTMLElement>();
  const price = packPrice(pack, size);
  const standard = pack.price[size].standard;
  const save = packSaving(pack, size);

  return (
    <article
      ref={ref}
      aria-label={pack.name}
      className={`relative flex flex-col rounded-2xl bg-white transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${
        seen ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'
      }`}
      style={{
        border: `2px solid ${INK}`,
        boxShadow: `6px 6px 0 ${INK}`,
        transitionDelay: `${index * 120}ms`,
        padding: 'clamp(14px, 2.2vw, 24px)',
      }}
    >
      {pack.featured && (
        <span
          className="absolute left-3 top-3 z-10 rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white sm:left-4"
          style={{ background: RED, fontFamily: LABEL, border: `2px solid ${INK}` }}
        >
          Best value
        </span>
      )}

      {/* pack photo */}
      <div
        className="relative overflow-hidden rounded-t-xl bg-black"
        style={{
          borderBottom: `2px solid ${INK}`,
          margin: 'calc(-1 * clamp(14px, 2.2vw, 24px)) calc(-1 * clamp(14px, 2.2vw, 24px)) 0',
          height: 'clamp(140px, 20vh, 240px)',
        }}
      >
        <img
          src={pack.image}
          alt={`${pack.name}: ${pack.items.map((k) => itemLabel(k, size)).join(', ')}`}
          width={843}
          height={670}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="block h-full w-full object-contain object-center"
        />
      </div>

      {/* card body — flex column so CTA pins to bottom */}
      <div className="mt-3 flex flex-1 flex-col">
        <h3 style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(1.4rem, 2.6vw, 1.9rem)', letterSpacing: '0.03em', lineHeight: 1.1, margin: 0 }}>
          {pack.name}
        </h3>
        <p className="mt-0.5 text-xs text-[#3D3833]">{pack.tagline}</p>

        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {pack.items.map((k) => (
            <ItemTile key={k} k={k} size={size} products={products} />
          ))}
        </ul>

        <div className="mt-auto border-t border-dashed border-[#252321]/25 pt-3">
          {EARLY_BIRD_ACTIVE && (
            <span
              className="mb-1.5 inline-block rounded-[4px] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white"
              style={{ background: RED_DARK, fontFamily: LABEL }}
            >
              Early bird
            </span>
          )}
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(1.6rem, 3.5vw, 2.3rem)', letterSpacing: '0.02em', lineHeight: 1.05 }}>
              {lkr(price)}
            </span>
            {EARLY_BIRD_ACTIVE && <s className="text-sm text-[#75665C]">{lkr(standard)}</s>}
          </div>
          <p className="mt-1 text-xs text-[#3D3833]">
            Worth {lkr(separateTotal(pack, size))} bought separately.{' '}
            <strong style={{ color: RED_DARK }}>You save {lkr(save)}.</strong>
          </p>

          <Link
            to="/merch"
            className={`group mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-6 text-xs font-bold uppercase tracking-[0.16em] transition-transform duration-300 hover:-translate-y-0.5 sm:w-auto ${
              pack.featured ? 'text-white' : 'bg-white text-[#252321] hover:bg-[#252321] hover:text-[#F8F3E9]'
            }`}
            style={
              pack.featured
                ? { background: RED_DARK, fontFamily: LABEL, boxShadow: '0 4px 14px rgba(181,30,35,0.30)' }
                : { fontFamily: LABEL, border: `2px solid ${INK}` }
            }
          >
            Get the {pack.name}
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function MerchPackSection() {
  const { products } = useCatalog();
  const [size, setSize] = useState<Size>('regular');
  const [headRef, headSeen] = useReveal<HTMLElement>();

  const sizes: { id: Size; label: string }[] = [
    { id: 'regular', label: 'Regular T' },
    { id: 'oversized', label: 'Oversized T' },
  ];

  return (
    <section
      id="merch-packs"
      aria-labelledby="merch-packs-title"
      className="relative flex w-full flex-col overflow-hidden select-none"
      style={{
        background: 'linear-gradient(180deg, #F8F3E9 0%, #F3ECE0 100%)',
        color: INK,
        fontFamily: BODY,
        minHeight: 'max(100svh, 680px)',
        paddingTop: 20,
        paddingBottom: 20,
      }}
    >
      {/* static wave band */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-5" style={{ backgroundImage: SEIGAIHA, backgroundRepeat: 'repeat-x', backgroundSize: '40px 20px' }} />

      {/* giant faint kanji: "goods" */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-[2%] top-[6%] select-none text-[34vw] font-black leading-none text-[#252321]/[0.03] lg:text-[24vw]"
        style={{ fontFamily: BRUSH }}
      >
        品
      </span>

      {/* inner layout: fills flex column parent */}
      <div className="relative mx-auto flex h-full w-full max-w-7xl flex-1 flex-col px-4 sm:px-8">
        {/* header */}
        <header
          ref={headRef}
          className={`flex flex-col items-center text-center transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none mb-5 sm:mb-6 ${
            headSeen ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
          }`}
        >
          <div className="mb-2 flex items-center gap-3">
            <Hanko char="品" />
            <span style={{ fontFamily: BRUSH, fontSize: 20, letterSpacing: '0.16em' }}>第五章</span>
          </div>
          <h2
            id="merch-packs-title"
            className="brush-heading"
            style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(2rem, 5.5vw, 3.6rem)', letterSpacing: '0.03em', lineHeight: 1.05, margin: 0 }}
          >
            OFFICIAL MERCH PACKS
          </h2>
          <svg viewBox="0 0 420 28" fill="none" aria-hidden="true" className="mt-1 h-3.5 w-44 sm:w-56">
            <path d="M6 16 C45 10, 95 8, 150 9 C220 10, 290 8, 350 12 C385 14, 405 16, 416 13 C405 20, 370 21, 320 20 C240 18, 160 21, 90 20 C50 19, 20 20, 6 16 Z" fill={RED} />
          </svg>
          <p style={{ fontSize: 14, lineHeight: 1.6, color: '#3D3833', marginTop: 8, maxWidth: '46ch' }}>
            Gear up for Catalyst 7.0. Bundle your tee, wristband and stickers and pay less than buying them one by one.
          </p>

          {/* early-bird badge + size toggle on one row */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
            {EARLY_BIRD_ACTIVE && (
              <span
                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em]"
                style={{ border: `2px solid ${INK}`, fontFamily: LABEL, color: RED_DARK }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: RED }} aria-hidden="true" />
                Early-bird prices on now
              </span>
            )}

            {/* fit toggle */}
            <div role="group" aria-label="T-shirt fit" className="inline-flex rounded-full bg-white p-1" style={{ border: `2px solid ${INK}` }}>
              {sizes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={size === s.id}
                  onClick={() => setSize(s.id)}
                  className={`min-h-[40px] cursor-pointer rounded-full px-5 text-xs font-bold uppercase tracking-[0.16em] transition-colors duration-200 ${
                    size === s.id ? 'text-white' : 'text-[#252321] hover:bg-[#252321]/5'
                  }`}
                  style={{ fontFamily: LABEL, background: size === s.id ? RED : 'transparent' }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* cards grid — flex-1 so it fills remaining height */}
        <div className="grid flex-1 gap-5 lg:grid-cols-2 lg:gap-6 lg:items-stretch">
          {PACKS.map((pack, i) => (
            <PackCard key={pack.id} pack={pack} size={size} products={products} index={i} />
          ))}
        </div>

        <p className="mt-4 text-center text-xs text-[#75665C]">
          The bucket hat comes with the Full Pack only. Single items are also in the{' '}
          <Link to="/merch" className="font-semibold underline underline-offset-4" style={{ color: RED_DARK }}>
            official store
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
