import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ShoppingBag, Sparkles } from 'lucide-react';
import { useCatalog } from '../../context/CatalogContext';
import { useMerch } from '../../context/MerchContext';
import {
  ITEM_PRICES,
  PACKS,
  itemLabel,
  lkr,
  packPrice,
  type ItemKey,
  type MerchPack,
} from '../../data/merchPacks';
import { PACK_PRODUCTS } from '../../data/merchProducts';
import { EarlyBirdCountdown } from './EarlyBirdCountdown';
import { useMerchOffer } from './useMerchOffer';
// Fonts used by this component (see docs/fonts.md)
import '@fontsource/cinzel/700.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/700.css';
import '@fontsource/noto-sans-jp/700.css';
import '@fontsource/montserrat/500.css';
import '@fontsource/montserrat/800.css';

const ITEM_KANJI: Record<ItemKey, string> = { tee: '衣', wristband: '輪', stickers: '印', hat: '帽' };

const EARLY_BIRD_RED = '#E5131B';

// "Early bird" lettering: bright red Jansina with a white inner outline and a dark outer outline
// (a sticker look that matches the hard-edged cards). Offsets are in em, so it scales with the font size.
const EB_FONT = "'Jansina', 'Bison', sans-serif";
const EB_RED = '#E5131B';
const ebRing = (r: number, color: string) =>
  [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
    .map(([x, y]) => `${(x * r).toFixed(3)}em ${(y * r).toFixed(3)}em 0 ${color}`)
    .join(',');
const EB_TEXT_SHADOW = `${ebRing(0.03, '#fff')},${ebRing(0.07, '#252321')},0.09em 0.11em 0 #252321`;

function PackBundleCard({
  pack,
  offer,
  liveProduct,
}: {
  pack: MerchPack;
  offer: ReturnType<typeof useMerchOffer>;
  liveProduct?: (typeof PACK_PRODUCTS)[number];
}) {
  const { addToCart, openCart } = useMerch();
  const earlyBirdLive = offer.live;
  const [justAdded, setJustAdded] = useState(false);

  const price = packPrice(pack, 'regular', earlyBirdLive);
  const standard = pack.price.regular.standard;

  const handleAddPack = () => {
    const targetProduct = liveProduct || PACK_PRODUCTS.find((p) => p.id === pack.productId);
    if (!targetProduct) return;

    const fixedSize = !pack.hasFit ? (liveProduct?.options?.sizes?.[0] || 'ONE SIZE') : undefined;
    addToCart(targetProduct, fixedSize, 1);
    setJustAdded(true);
    window.setTimeout(() => {
      setJustAdded(false);
      openCart();
    }, 350);
  };

  return (
    <article
      aria-label={pack.name}
      className={`relative flex flex-col justify-between rounded-2xl border-2 border-[#252321] bg-white p-5 shadow-[6px_6px_0_#252321] transition-all duration-300 sm:p-6 ${
        pack.featured ? 'ring-2 ring-[#C9362B]/20' : ''
      }`}
    >
      {/* Big early-bird tag: hangs half outside the card frame */}
      {earlyBirdLive && (
        <span
          className="pointer-events-none absolute -top-6 right-3 z-20 whitespace-nowrap uppercase leading-none sm:right-5"
          style={{ fontFamily: EB_FONT, color: EB_RED, fontSize: 'clamp(1.7rem, 6.4vw, 2.4rem)', letterSpacing: '0.05em', textShadow: EB_TEXT_SHADOW, transform: 'rotate(-3deg)' }}
        >
          <span className="xmas-frost" data-text={offer.label}>{offer.label}</span>
        </span>
      )}

      {/* Top row: best value */}
      {pack.featured && (
        <div className="mb-3 flex items-center">
          <span className="rounded-full border-2 border-[#252321] bg-[#C9362B] px-3 py-0.5 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-[0.16em] text-white">
            Best Value
          </span>
        </div>
      )}

      {/* Pack Image Stage */}
      <Link
        to={`/merch/${pack.productId}`}
        className="group relative flex h-[190px] w-full items-center justify-center overflow-hidden rounded-xl border border-[#E5DDD0] bg-gradient-to-b from-[#FAF8F4] to-[#F3ECE0] p-2 sm:h-[250px]"
      >
        <span className="xmas-ice-edge" aria-hidden="true" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(ellipse 65% 65% at 50% 55%, rgba(201,54,43,0.13) 0%, transparent 72%)' }}
        />
        <img
          src={pack.cutout}
          alt={`${pack.name}: ${pack.items.map((k) => itemLabel(k, 'regular')).join(', ')}`}
          loading="lazy"
          decoding="async"
          className="relative z-10 h-full w-full object-contain drop-shadow-[0_14px_18px_rgba(60,12,16,0.22)] transition-transform duration-500 group-hover:scale-105"
        />
      </Link>

      {/* Title & Included Items Breakdown */}
      <div className="mt-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-['Cinzel','Noto_Serif_JP',serif] text-xl font-bold uppercase tracking-wide text-[#252321] sm:text-2xl">
              {pack.name}
            </h3>
            <p className="mt-0.5 text-xs text-[#59524C]">{pack.tagline}</p>
          </div>
          <Link
            to={`/merch/${pack.productId}`}
            className="inline-flex min-h-[44px] shrink-0 items-center font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#C9362B] underline underline-offset-4 hover:text-[#8C1418]"
          >
            Details
          </Link>
        </div>

        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {pack.items.map((k) => (
            <li
              key={k}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DDD0] bg-[#FAF6EE] py-1 pl-1 pr-3"
            >
              <span
                aria-hidden="true"
                className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#C9362B] text-[11px] font-bold text-white"
              >
                {ITEM_KANJI[k]}
              </span>
              <span className="inline-flex items-center whitespace-nowrap font-['Montserrat',sans-serif] text-[11px] font-bold leading-none text-[#252321]">
                {k === 'tee' && pack.hasFit ? 'T-shirt (Reg / Oversized)' : itemLabel(k, 'regular')}
                <span className="ml-1.5 hidden font-medium text-[#736B63] sm:inline">{lkr(ITEM_PRICES[k].regular)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Price & Add to Cart */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-dashed border-[#252321]/20 pt-3.5">
        <div className="min-w-0">
          {earlyBirdLive && (
            <span
              className="mb-1 block uppercase leading-none"
              style={{ fontFamily: EB_FONT, color: EB_RED, fontSize: 'clamp(1.35rem, 4.6vw, 1.75rem)', letterSpacing: '0.05em', textShadow: EB_TEXT_SHADOW }}
            >
              {offer.priceLabel}
            </span>
          )}
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span
              className="font-['Oswald',sans-serif] text-3xl font-bold tracking-tight sm:text-4xl"
              style={{ color: earlyBirdLive ? EARLY_BIRD_RED : '#252321' }}
            >
              {lkr(price)}
            </span>
            {earlyBirdLive && standard > price && (
              <s className="font-['Oswald',sans-serif] text-base font-medium text-[#75665C]">
                {lkr(standard)}
              </s>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddPack}
          className={`inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 font-['Montserrat',sans-serif] text-xs font-bold uppercase tracking-[0.16em] text-white transition-all hover:-translate-y-0.5 sm:w-auto ${
            justAdded
              ? 'bg-[#252321]'
              : 'bg-[#B51E23] shadow-[0_6px_16px_rgba(181,30,35,0.28)] hover:bg-[#9E171C]'
          }`}
        >
          {justAdded ? (
            <>
              <Check size={15} aria-hidden="true" />
              Added to Cart
            </>
          ) : (
            <>
              <ShoppingBag size={15} aria-hidden="true" />
              Add Pack
              <ArrowRight size={14} aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </article>
  );
}

export const MerchPacksShowcase: React.FC = () => {
  const { products, merchPacksActive } = useCatalog();
  const offer = useMerchOffer();
  const earlyBirdLive = offer.live;

  if (!merchPacksActive) return null;

  const liveById = new Map(products.map((p) => [p.id, p]));
  const productRank = new Map(products.map((p, idx) => [p.id, idx]));
  const orderedPacks = [...PACKS].sort((a, b) => {
    const ra = productRank.get(a.productId) ?? 999 + PACKS.indexOf(a);
    const rb = productRank.get(b.productId) ?? 999 + PACKS.indexOf(b);
    return ra - rb;
  });

  return (
    <section
      id="merch-packs"
      aria-labelledby="merch-page-packs-title"
      className="relative w-full scroll-mt-20 border-b border-[#252321]/10 bg-gradient-to-b from-[#F8F3E9] to-[#F3ECE0] px-4 py-12 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        {/* Header + Early Bird Countdown */}
        <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-12">
          {/* only when the offer is NOT live: a small, quiet label (when it is live, the giant EARLY BIRD below does the talking) */}
          {!earlyBirdLive && (
            <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-[#C9362B]/30 bg-[#C9362B]/5 px-3 py-1">
              <Sparkles size={12} className="text-[#C9362B]" aria-hidden="true" />
              <span className="font-['Noto_Sans_JP','Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-[0.25em] text-[#C9362B]">
                Official Merch Bundles · All 4 Packs
              </span>
            </div>
          )}

          <h2
            id="merch-page-packs-title"
            className="brush-heading font-['Jansina','Bison',sans-serif] uppercase text-[#252321]"
          >
            {earlyBirdLive && (
              <span
                className="mx-auto block w-fit max-w-full whitespace-nowrap leading-[0.95]"
                style={{
                  color: EARLY_BIRD_RED,
                  fontSize: offer.christmas ? 'clamp(2rem, 10vw, 6rem)' : 'clamp(2.6rem, 12.5vw, 6.5rem)',
                  letterSpacing: '0.03em',
                  textShadow: '0 3px 0 rgba(120,0,0,0.16), 0 12px 32px rgba(229,19,27,0.28)',
                }}
              >
                <span className="xmas-frost" data-text={offer.label}>{offer.label}</span>
                <svg viewBox="0 0 420 28" fill={EARLY_BIRD_RED} aria-hidden="true" preserveAspectRatio="none" className="mt-1 block h-3 w-full sm:h-5">
                  <path d="M6 16 C45 10, 95 8, 150 9 C220 10, 290 8, 350 12 C385 14, 405 16, 416 13 C405 20, 370 21, 320 20 C240 18, 160 21, 90 20 C50 19, 20 20, 6 16 Z" />
                </svg>
              </span>
            )}
            <span className="mt-2 block text-3xl tracking-wide sm:mt-3 sm:text-6xl">Official Merch Packs</span>
          </h2>

          {earlyBirdLive && (
            <p className="mt-3 font-['Montserrat',sans-serif] text-[12px] font-extrabold uppercase tracking-[0.24em] sm:text-sm sm:tracking-[0.3em]" style={{ color: EARLY_BIRD_RED }}>
              Bundles · All 4 Packs
            </p>
          )}

          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#4A4540] sm:text-base">
            Save more when you bundle your Catalyst 7.0 T-shirt, bucket hat, woven wristband, and sticker pack. Select your fit, size, and colours at checkout.
          </p>

          {/* 10-Day Early Bird Countdown Timer */}
          <div className="mt-6 flex w-full justify-center">
            <EarlyBirdCountdown endsAt={offer.endsAt} active={offer.showCountdown} variant="banner" />
          </div>
        </div>

        {/* All 4 Pack Cards Grid (extra top gap so the hanging EARLY BIRD tags never touch what is above) */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-9 pt-3 lg:grid-cols-2 lg:gap-x-8 lg:gap-y-10">
          {orderedPacks.map((pack) => (
            <PackBundleCard
              key={pack.id}
              pack={pack}
              offer={offer}
              liveProduct={liveById.get(pack.productId)}
            />
          ))}
        </div>
      </div>
    </section>
  );
};