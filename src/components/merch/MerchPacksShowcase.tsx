import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Ruler, ShoppingBag, Sparkles } from 'lucide-react';
import { useCatalog } from '../../context/CatalogContext';
import { useMerch } from '../../context/MerchContext';
import {
  ITEM_PRICES,
  PACKS,
  itemLabel,
  lkr,
  packPrice,
  packSaving,
  separateTotal,
  type ItemKey,
  type MerchPack,
  type Size,
} from '../../data/merchPacks';
import { PACK_PRODUCTS } from '../../data/merchProducts';
import { TEE_SIZES, makeFitSizeVariant, type TeeSizeCode } from '../../data/sizeCharts';
import { EarlyBirdCountdown, useEarlyBirdCountdown } from './EarlyBirdCountdown';
import { SizeChartPanel } from './SizeChartPanel';

const ITEM_KANJI: Record<ItemKey, string> = { tee: '衣', wristband: '輪', stickers: '印', hat: '帽' };

function PackBundleCard({
  pack,
  fit,
  earlyBirdLive,
  liveProduct,
  onOpenSizeChart,
}: {
  pack: MerchPack;
  fit: Size;
  earlyBirdLive: boolean;
  liveProduct?: (typeof PACK_PRODUCTS)[number];
  onOpenSizeChart: (fit: Size) => void;
}) {
  const { addToCart, openCart } = useMerch();
  const [cardFit, setCardFit] = useState<Size>(fit);
  const [selectedSize, setSelectedSize] = useState<TeeSizeCode | undefined>(undefined);
  const [sizeError, setSizeError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  // Sync card fit when user toggles the global header fit selector
  React.useEffect(() => {
    setCardFit(fit);
  }, [fit]);

  const effectiveFit: Size = pack.hasFit ? cardFit : 'regular';
  const price = packPrice(pack, effectiveFit, earlyBirdLive);
  const standard = pack.price[effectiveFit].standard;
  const sep = separateTotal(pack, effectiveFit);
  const save = packSaving(pack, effectiveFit, earlyBirdLive);

  const handleAddPack = () => {
    const targetProduct = liveProduct || PACK_PRODUCTS.find((p) => p.id === pack.productId);
    if (!targetProduct) return;

    if (pack.hasFit && !selectedSize) {
      setSizeError(true);
      return;
    }
    setSizeError(false);
    const variantSize = pack.hasFit && selectedSize ? makeFitSizeVariant(effectiveFit, selectedSize) : (liveProduct?.options?.sizes?.[0] || 'ONE SIZE');
    addToCart(targetProduct, variantSize, 1);
    setJustAdded(true);
    window.setTimeout(() => {
      setJustAdded(false);
      openCart();
    }, 350);
  };

  return (
    <article
      aria-label={pack.name}
      className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[#252321] bg-white p-5 shadow-[6px_6px_0_#252321] transition-all duration-300 sm:p-6 ${
        pack.featured ? 'ring-2 ring-[#C9362B]/20' : ''
      }`}
    >
      {/* Top Badges */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {pack.featured && (
            <span className="rounded-full border-2 border-[#252321] bg-[#C9362B] px-3 py-0.5 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-[0.16em] text-white">
              Best Value
            </span>
          )}
          {earlyBirdLive && (
            <span className="rounded-full bg-gradient-to-r from-[#E5131B] to-[#FF6A1A] px-3 py-0.5 font-['Montserrat',sans-serif] text-[10px] font-extrabold uppercase tracking-[0.16em] text-white shadow-xs">
              Early Bird Special
            </span>
          )}
        </div>
        <span className="font-mono text-[11px] font-bold text-[#B51E23]">
          Save {lkr(save)}
        </span>
      </div>

      {/* Pack Image Stage */}
      <Link
        to={`/merch/${pack.productId}`}
        className="group relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl border border-[#E5DDD0] bg-gradient-to-b from-[#FAF8F4] to-[#F3ECE0] p-4"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(ellipse 65% 65% at 50% 55%, rgba(201,54,43,0.13) 0%, transparent 72%)' }}
        />
        <img
          src={pack.cutout}
          alt={`${pack.name}: ${pack.items.map((k) => itemLabel(k, effectiveFit)).join(', ')}`}
          loading="lazy"
          decoding="async"
          className="relative z-10 h-full max-h-[210px] w-full object-contain drop-shadow-[0_14px_18px_rgba(60,12,16,0.22)] transition-transform duration-500 group-hover:scale-105"
        />
      </Link>

      {/* Title & Included Items Breakdown */}
      <div className="mt-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-['Cinzel','Noto_Serif_JP',serif] text-xl font-bold uppercase tracking-wide text-[#252321] sm:text-2xl">
              {pack.name}
            </h3>
            <p className="mt-0.5 text-xs text-[#59524C]">{pack.tagline}</p>
          </div>
          <Link
            to={`/merch/${pack.productId}`}
            className="shrink-0 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#C9362B] underline underline-offset-4 hover:text-[#8C1418]"
          >
            Details
          </Link>
        </div>

        <ul className="mt-3 grid grid-cols-1 gap-1.5 min-[420px]:grid-cols-2 sm:gap-2">
          {pack.items.map((k) => (
            <li
              key={k}
              className="flex items-center gap-2 rounded-lg border border-[#E5DDD0] bg-[#FAF6EE] px-2.5 py-1.5"
            >
              <span
                aria-hidden="true"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-[4px] bg-[#C9362B] text-xs font-bold text-white"
              >
                {ITEM_KANJI[k]}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-['Montserrat',sans-serif] text-[10.5px] font-bold text-[#252321]">
                  {itemLabel(k, effectiveFit)}
                </span>
                <span className="block text-[10px] text-[#736B63]">
                  {lkr(ITEM_PRICES[k][effectiveFit])}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Fit & Size Controls */}
      <div className="mt-4 rounded-xl border border-[#E5DDD0] bg-[#FAF6EE]/70 p-3">
        {pack.hasFit ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label={`${pack.name} fit`} className="inline-flex rounded-full border border-[#252321]/25 bg-white p-0.5">
                {(['regular', 'oversized'] as Size[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCardFit(f)}
                    className={`cursor-pointer rounded-full px-3 py-1 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-[0.14em] transition-colors ${
                      cardFit === f ? 'bg-[#C9362B] text-white' : 'text-[#252321] hover:bg-black/5'
                    }`}
                  >
                    {f === 'regular' ? 'Regular' : 'Oversized'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onOpenSizeChart(cardFit)}
                className="inline-flex cursor-pointer items-center gap-1 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-wider text-[#B51E23] underline underline-offset-4 hover:text-[#252321]"
              >
                <Ruler size={12} aria-hidden="true" />
                Size Chart
              </button>
            </div>

            <div className="mt-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#59524C]">
                  T-Shirt Size
                </span>
                {sizeError && (
                  <span role="alert" className="font-['Montserrat',sans-serif] text-[10px] font-bold text-[#C9362B]">
                    Please select a size
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2 sm:gap-1.5">
                {TEE_SIZES.map((sz) => {
                  const active = selectedSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        setSelectedSize(sz);
                        setSizeError(false);
                      }}
                      className={`min-h-[40px] min-w-[44px] cursor-pointer rounded-lg border px-2.5 font-['Montserrat',sans-serif] text-[11px] font-bold uppercase transition-all sm:min-h-[34px] sm:min-w-[38px] sm:px-2 ${
                        active
                          ? 'border-[#C9362B] bg-[#C9362B] text-white shadow-xs'
                          : sizeError
                            ? 'border-[#C9362B]/60 bg-white text-[#252321] hover:border-[#C9362B]'
                            : 'border-[#252321]/20 bg-white text-[#252321] hover:border-[#C9362B]'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#59524C]">
              Fit / Size
            </span>
            <span className="rounded-md border border-[#E5DDD0] bg-white px-2.5 py-1 font-['Montserrat',sans-serif] text-[10.5px] font-bold uppercase tracking-wider text-[#252321]">
              One Size (All Accessories)
            </span>
          </div>
        )}
      </div>

      {/* Price & Add to Cart */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-dashed border-[#252321]/20 pt-4">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-['Oswald',sans-serif] text-2xl font-bold tracking-tight text-[#252321] sm:text-3xl">
              {lkr(price)}
            </span>
            {earlyBirdLive && standard > price && (
              <s className="font-['Oswald',sans-serif] text-sm font-medium text-[#75665C]">
                {lkr(standard)}
              </s>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#59524C]">
            Separate items: {lkr(sep)} · <strong className="text-[#B51E23]">Save {lkr(save)}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddPack}
          className={`inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 font-['Montserrat',sans-serif] text-xs font-bold uppercase tracking-[0.16em] text-white transition-all hover:-translate-y-0.5 sm:w-auto ${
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
  const { products, earlyBirdActive, earlyBirdEndsAt, merchPacksActive } = useCatalog();
  const { expired } = useEarlyBirdCountdown(earlyBirdEndsAt);
  const earlyBirdLive = earlyBirdActive && !expired;

  const [globalFit, setGlobalFit] = useState<Size>('regular');
  const [showSizeChart, setShowSizeChart] = useState(false);
  const [chartFit, setChartFit] = useState<Size>('regular');

  if (!merchPacksActive) return null;

  const liveById = new Map(products.map((p) => [p.id, p]));

  return (
    <section
      id="merch-packs"
      aria-labelledby="merch-page-packs-title"
      className="relative w-full scroll-mt-20 border-b border-[#252321]/10 bg-gradient-to-b from-[#F8F3E9] to-[#F3ECE0] px-4 py-12 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        {/* Header + Early Bird Countdown */}
        <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-12">
          <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-[#C9362B]/30 bg-[#C9362B]/5 px-3 py-1">
            <Sparkles size={12} className="text-[#C9362B]" aria-hidden="true" />
            <span className="font-['Noto_Sans_JP','Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-[0.25em] text-[#C9362B]">
              {earlyBirdLive ? 'Early Bird Bundles · All 4 Packs' : 'Official Merch Bundles · All 4 Packs'}
            </span>
          </div>

          <h2
            id="merch-page-packs-title"
            className="brush-heading font-['Jansina','Bison',sans-serif] text-4xl uppercase tracking-wide text-[#252321] sm:text-6xl"
          >
            OFFICIAL MERCH PACKS
          </h2>

          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#4A4540] sm:text-base">
            Save more when you bundle your Catalyst 7.0 T-shirt, bucket hat, woven wristband, and sticker pack. Pick Regular or Oversized fit across XS–3XL.
          </p>

          {/* 10-Day Early Bird Countdown Timer */}
          <div className="mt-6 flex justify-center">
            <EarlyBirdCountdown endsAt={earlyBirdEndsAt} active={earlyBirdActive} variant="banner" />
          </div>

          {/* Global Fit Switcher + Size Chart Toggle */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <div
              role="group"
              aria-label="Preview all packs in T-shirt fit"
              className="inline-flex max-w-full flex-wrap justify-center rounded-full border-2 border-[#252321] bg-white p-1"
            >
              {(['regular', 'oversized'] as Size[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={globalFit === f}
                  onClick={() => setGlobalFit(f)}
                  className={`cursor-pointer rounded-full px-3.5 py-2 font-['Montserrat',sans-serif] text-[11px] font-bold uppercase tracking-[0.12em] transition-colors sm:px-5 sm:text-xs sm:tracking-[0.16em] ${
                    globalFit === f ? 'bg-[#C9362B] text-white' : 'text-[#252321] hover:bg-[#252321]/5'
                  }`}
                >
                  <span className="sm:hidden">{f === 'regular' ? 'Regular (2,100)' : 'Oversized (2,200)'}</span>
                  <span className="hidden sm:inline">{f === 'regular' ? 'Regular T (LKR 2,100 base)' : 'Oversized T (LKR 2,200 base)'}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setChartFit(globalFit);
                setShowSizeChart((v) => !v);
              }}
              aria-expanded={showSizeChart}
              className="inline-flex max-w-full cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-[#252321] bg-white px-4 py-2 font-['Montserrat',sans-serif] text-[11px] font-bold uppercase tracking-[0.12em] text-[#252321] transition-colors hover:bg-[#252321] hover:text-white sm:px-5 sm:text-xs sm:tracking-[0.14em]"
            >
              <Ruler size={14} aria-hidden="true" />
              <span className="sm:hidden">{showSizeChart ? 'Hide Size Chart' : 'Size Charts (XS–3XL)'}</span>
              <span className="hidden sm:inline">{showSizeChart ? 'Hide Size Chart' : 'Regular & Oversized Size Charts'}</span>
            </button>
          </div>
        </div>

        {/* Expandable Size Chart Panel */}
        {showSizeChart && (
          <div className="mx-auto mb-10 max-w-2xl">
            <SizeChartPanel
              fit={chartFit}
              onFitChange={setChartFit}
            />
          </div>
        )}

        {/* All 4 Pack Cards Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
          {PACKS.map((pack) => (
            <PackBundleCard
              key={pack.id}
              pack={pack}
              fit={globalFit}
              earlyBirdLive={earlyBirdLive}
              liveProduct={liveById.get(pack.productId)}
              onOpenSizeChart={(f) => {
                setChartFit(f);
                setShowSizeChart(true);
              }}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
