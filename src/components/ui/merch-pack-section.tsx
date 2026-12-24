import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCatalog } from '../../context/CatalogContext';
import { EarlyBirdCountdown } from '../merch/EarlyBirdCountdown';
import { useMerchOffer } from '../merch/useMerchOffer';
import {
  HOME_PACKS,
  ITEM_PRICES,
  EARLY_BIRD_BG,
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
//
// FITS THE SCREEN: on laptops and desktops (1024px wide and up) the section is
// exactly one screen tall (100svh, never shorter than 640px) and everything
// scales to fit: the product picture takes whatever height is left over. On
// tablets and phones the cards stack and the section simply grows with its
// content. Light on purpose: no GSAP, no looping animation.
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

type CatalogProduct = { name: string; variant?: string; images?: string[] };

/** Look in the live catalog for a photo of this item (falls back to a kanji stamp if none is found) */
function findImage(products: CatalogProduct[], key: ItemKey, size: Size): string | undefined {
  let list = products.filter((p) => ITEM_MATCH[key].test(p.name));
  if (key === 'tee' && list.length) {
    const isOver = (p: CatalogProduct) => /oversized/i.test(`${p.name} ${p.variant ?? ''}`);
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

function ItemTile({ k, size, products }: { k: ItemKey; size: Size; products: CatalogProduct[] }) {
  const src = findImage(products, k, size);
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return (
    <li className="inline-flex items-center gap-2 rounded-lg border border-[#E5DDD0] bg-[#FAF6EE] py-1 pl-1 pr-2.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-md border border-[#E5DDD0] bg-white">
        {src && !bad ? (
          <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} className="h-full w-full object-contain" />
        ) : (
          <Hanko char={ITEM_KANJI[k]} size={20} />
        )}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block whitespace-nowrap text-[11px] font-bold" style={{ fontFamily: LABEL, color: INK }}>
          {itemLabel(k, size)}
        </span>
        <span className="block text-[10.5px] text-[#736B63]">{lkr(ITEM_PRICES[k][size])}</span>
      </span>
    </li>
  );
}

function PackCard({
  pack,
  size,
  products,
  index,
  earlyBirdLive,
  offerLabel,
}: {
  pack: MerchPack;
  size: Size;
  products: CatalogProduct[];
  index: number;
  earlyBirdLive: boolean;
  offerLabel: string;
}) {
  const [ref, seen] = useReveal<HTMLElement>();
  const [imgBad, setImgBad] = useState(false);
  const price = packPrice(pack, size, earlyBirdLive);
  const standard = pack.price[size].standard;
  const save = packSaving(pack, size, earlyBirdLive);

  return (
    <article
      ref={ref}
      aria-label={pack.name}
      className={`mp-card relative flex min-h-0 flex-col rounded-2xl bg-white transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${
        seen ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'
      }`}
      style={{
        border: `2px solid ${INK}`,
        boxShadow: `6px 6px 0 ${INK}`,
        transitionDelay: `${index * 120}ms`,
        padding: 'clamp(12px, 1.6vw, 22px)',
      }}
    >
      <span className="xmas-ice-edge" aria-hidden="true" />
      {pack.featured && (
        <span
          className="absolute left-3 top-3 z-10 rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white sm:left-4 sm:top-4"
          style={{ background: RED, fontFamily: LABEL, border: `2px solid ${INK}` }}
        >
          Best value
        </span>
      )}

      {/* product picture: transparent cut-out that floats on a soft sun glow; takes all the spare height */}
      <div
        className="mp-img relative flex min-h-0 items-center justify-center"
        style={{ background: 'radial-gradient(ellipse 60% 62% at 50% 58%, rgba(217,74,56,0.16) 0%, rgba(217,74,56,0) 70%)' }}
      >
        {!imgBad && (
          <img
            src={pack.cutout}
            alt={`${pack.name}: ${pack.items.map((k) => itemLabel(k, size)).join(', ')}`}
            width={800}
            height={600}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setImgBad(true)}
            className="block h-full w-full object-contain object-center"
            style={{ filter: 'drop-shadow(0 12px 14px rgba(70,14,24,0.22))' }}
          />
        )}
      </div>

      {/* name + what's inside */}
      <div className="mt-2 shrink-0">
        <h3 style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(1.35rem, min(2.4vw, 3.6vh), 1.9rem)', letterSpacing: '0.03em', lineHeight: 1.1, margin: 0 }}>
          {pack.name}
        </h3>
        <p className="mt-0.5 text-xs text-[#3D3833]">{pack.tagline}</p>
        <ul className="mp-tiles mt-2 flex flex-wrap content-start gap-1.5">
          {pack.items.map((k) => (
            <ItemTile key={k} k={k} size={size} products={products} />
          ))}
        </ul>
      </div>

      {/* price + button */}
      <div className="mt-3 shrink-0 border-t border-dashed border-[#252321]/25 pt-3">
        {earlyBirdLive && (
          <span
            className="mb-2 inline-block rounded-[5px] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-[0.14em] text-white"
            style={{ background: EARLY_BIRD_BG, fontFamily: LABEL, textShadow: '0 1px 0 rgba(120,0,0,0.3)' }}
          >
            {offerLabel}
          </span>
        )}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(1.6rem, min(3.4vw, 4.4vh), 2.4rem)', letterSpacing: '0.02em', lineHeight: 1.05 }}>
                {lkr(price)}
              </span>
              {earlyBirdLive && <s className="text-sm text-[#75665C]">{lkr(standard)}</s>}
            </div>
            <p className="mt-1 text-xs text-[#3D3833]">
              Worth {lkr(separateTotal(pack, size))} separately. <strong style={{ color: RED_DARK }}>You save {lkr(save)}.</strong>
            </p>
          </div>

          <Link
            to={`/merch/${pack.productId}`}
            className={`group inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 text-xs font-bold uppercase tracking-[0.16em] transition-transform duration-300 hover:-translate-y-0.5 sm:w-auto ${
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
  const offer = useMerchOffer();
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
      className="relative flex w-full scroll-mt-20 select-none flex-col overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #F8F3E9 0%, #F3ECE0 100%)', color: INK, fontFamily: BODY }}
    >
      {/* Layout rules. 1024px+: the section is exactly one screen tall and the picture soaks up the spare height.
          Under 1024px: cards stack and the section grows. On short screens the intro line is hidden to save room. */}
      <style>{`
        #merch-packs{min-height:100svh}
        #merch-packs .mp-img{aspect-ratio:800/600;width:100%}
        #merch-packs .mp-intro{display:none}
        @media (min-width:1024px){
          #merch-packs{height:max(100svh,640px);min-height:0}
          #merch-packs .mp-grid{grid-template-rows:minmax(0,1fr)}
          #merch-packs .mp-img{flex:1 1 0;aspect-ratio:auto;width:auto}
        }
        @media (min-width:1024px) and (max-width:1199px){#merch-packs .mp-tiles{min-height:82px}}
        @media (min-height:800px){#merch-packs .mp-intro{display:block}}
        @media (max-width:1023px){#merch-packs .mp-intro{display:block}}
      `}</style>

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

      <div className="relative mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-4 pb-4 pt-8 sm:px-8 lg:pb-5 lg:pt-7">
        {/* header */}
        <header
          ref={headRef}
          className={`mb-4 flex shrink-0 flex-col items-center text-center transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none lg:mb-3 ${
            headSeen ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
          }`}
        >
          <div className="mb-1.5 flex items-center gap-3">
            <Hanko char="品" size={30} />
            <span style={{ fontFamily: BRUSH, fontSize: 19, letterSpacing: '0.16em' }}>第五章</span>
          </div>
          <h2
            id="merch-packs-title"
            className="brush-heading"
            style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(1.9rem, min(5.4vw, 7.2vh), 3.6rem)', letterSpacing: '0.03em', lineHeight: 1.05, margin: 0 }}
          >
            OFFICIAL MERCH PACKS
          </h2>
          <svg viewBox="0 0 420 28" fill="none" aria-hidden="true" className="mt-0.5 h-3 w-40 sm:w-52">
            <path d="M6 16 C45 10, 95 8, 150 9 C220 10, 290 8, 350 12 C385 14, 405 16, 416 13 C405 20, 370 21, 320 20 C240 18, 160 21, 90 20 C50 19, 20 20, 6 16 Z" fill={RED} />
          </svg>
          <p className="mp-intro" style={{ fontSize: 14, lineHeight: 1.55, color: '#3D3833', marginTop: 6, maxWidth: '52ch' }}>
            Gear up for Catalyst 7.0. Bundle your tee, wristband and stickers and pay less than buying them one by one.
          </p>

          {/* early-bird countdown + size toggle on one row */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3">
            <EarlyBirdCountdown endsAt={offer.endsAt} active={offer.showCountdown} variant="pill" />
            <div role="group" aria-label="T-shirt fit" className="inline-flex rounded-full bg-white p-0.5" style={{ border: `2px solid ${INK}` }}>
              {sizes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={size === s.id}
                  onClick={() => setSize(s.id)}
                  className={`min-h-[38px] cursor-pointer rounded-full px-5 text-xs font-bold uppercase tracking-[0.16em] transition-colors duration-200 ${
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

        {/* the two featured packs (fills the remaining height on 1024px+) */}
        <div className="mp-grid grid min-h-0 flex-1 gap-6 lg:grid-cols-2 lg:gap-7">
          {HOME_PACKS.map((pack, i) => (
            <PackCard key={pack.id} pack={pack} size={size} products={products} index={i} earlyBirdLive={offer.live} offerLabel={offer.label} />
          ))}
        </div>

        <p className="mt-3 shrink-0 text-center text-xs text-[#75665C]">
          All 4 bundles (including Tee + Hat &amp; Mini Pack) and single items are in the{' '}
          <Link to="/merch#merch-packs" className="font-semibold underline underline-offset-4" style={{ color: RED_DARK }}>
            official store
          </Link>
          .
        </p>
      </div>
    </section>
  );
}