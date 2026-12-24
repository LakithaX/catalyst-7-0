import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, X } from 'lucide-react';
import { getSS, setSS } from '../../utils/navState';
import { HOME_PACKS, fromPrice, lkr, type MerchPack } from '../../data/merchPacks';
import { EarlyBirdCountdown } from '../merch/EarlyBirdCountdown';
import { useMerchOffer } from '../merch/useMerchOffer';

// ============================================================================
// MERCH PACK POPUP
// Shows ONCE per session, POPUP_DELAY_MS after active becomes true (i.e. after
// the entrance animation completes and the hero is on screen).
// Add ?popup=1 to the URL to force it every time (bypasses "already seen" flag).
// ============================================================================
const POPUP_DELAY_MS = 2000;
const BASE_SEEN_KEY = 'catalyst7_merch_popup_seen';
// Separate flag while the 12.12 offer is live, so visitors who dismissed the regular popup still see it once
const OFFER_SEEN_KEY = 'catalyst7_1212_popup_seen';
const CHRISTMAS_SEEN_KEY = 'catalyst7_christmas_popup_seen';
const POPUP_BG = '/assets/merch-packs/popup-bg.webp';

const INK = '#252321';
const RED_INK = '#820D10';
const DISPLAY = 'var(--font-display)';
const LABEL = 'var(--font-label)';
const BODY = 'var(--font-body)';
const BRUSH_TITLE = "'Jansina', 'Brusher', 'Shippori Mincho', serif";
const PRICE_FONT = "'Oswald', var(--font-display)";

const itemsSummary = (p: MerchPack) =>
  p.items.includes('hat') ? 'Tee · Wristband · Stickers · Bucket hat' : 'Tee · Wristband · Stickers';

/** Ornate notched-corner price card matching the Japanese sumi-e scroll frame */
function PriceCard({ pack, earlyBirdLive, priceLabel }: { pack: MerchPack; earlyBirdLive: boolean; priceLabel: string }) {
  const price = fromPrice(pack, earlyBirdLive);
  const regular = pack.price.regular.standard;
  const stroke = 'rgba(176, 72, 56, 0.58)';
  const notch = 10;

  return (
    <div
      className="relative px-2.5 pb-2.5 pt-4 text-center sm:px-5 sm:pb-3.5 sm:pt-5"
      style={{
        background: 'rgba(253, 247, 238, 0.84)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        borderRadius: 6,
        boxShadow: '0 4px 18px rgba(45, 22, 16, 0.08)',
      }}
    >
      {/* Straight perimeter lines inset from corners */}
      <span aria-hidden="true" className="pointer-events-none absolute top-0 left-[10px] right-[10px] h-[1px]" style={{ background: stroke }} />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-[10px] right-[10px] h-[1px]" style={{ background: stroke }} />
      <span aria-hidden="true" className="pointer-events-none absolute left-0 top-[10px] bottom-[10px] w-[1px]" style={{ background: stroke }} />
      <span aria-hidden="true" className="pointer-events-none absolute right-0 top-[10px] bottom-[10px] w-[1px]" style={{ background: stroke }} />

      {/* Four inward curved corner notches */}
      <svg aria-hidden="true" width={notch} height={notch} viewBox="0 0 10 10" className="pointer-events-none absolute left-0 top-0">
        <path d="M10 0.5 A9.5 9.5 0 0 1 0.5 10" fill="none" stroke={stroke} strokeWidth="1" />
      </svg>
      <svg aria-hidden="true" width={notch} height={notch} viewBox="0 0 10 10" className="pointer-events-none absolute right-0 top-0">
        <path d="M0 0.5 A9.5 9.5 0 0 0 9.5 10" fill="none" stroke={stroke} strokeWidth="1" />
      </svg>
      <svg aria-hidden="true" width={notch} height={notch} viewBox="0 0 10 10" className="pointer-events-none absolute bottom-0 left-0">
        <path d="M10 9.5 A9.5 9.5 0 0 0 0.5 0" fill="none" stroke={stroke} strokeWidth="1" />
      </svg>
      <svg aria-hidden="true" width={notch} height={notch} viewBox="0 0 10 10" className="pointer-events-none absolute bottom-0 right-0">
        <path d="M0 9.5 A9.5 9.5 0 0 1 9.5 0" fill="none" stroke={stroke} strokeWidth="1" />
      </svg>

      {/* Pack title centered across the top border */}
      <div className="pointer-events-none absolute inset-x-0 -top-2.5 flex justify-center">
        <span
          className="inline-flex items-center gap-1.5 px-2 text-[10px] font-bold uppercase tracking-[0.16em] sm:px-3 sm:text-[12px]"
          style={{
            fontFamily: LABEL,
            color: INK,
            background: 'linear-gradient(180deg, rgba(250,242,232,0.98) 0%, rgba(253,247,238,0.95) 100%)',
          }}
        >
          <span aria-hidden="true" className="text-[9px] opacity-60">→</span>
          {pack.name}
          <span aria-hidden="true" className="text-[9px] opacity-60">←</span>
        </span>
      </div>

      {earlyBirdLive && (
        <p
          className="text-[11px] font-bold uppercase tracking-[0.12em] sm:text-[14px]"
          style={{ fontFamily: DISPLAY, color: '#B51E23' }}
        >
          {priceLabel}
        </p>
      )}

      <p className="mt-0.5 flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5 sm:mt-1 sm:gap-x-2">
        <span className="text-[9px] font-bold uppercase tracking-[0.16em] sm:text-[11px]" style={{ fontFamily: LABEL, color: '#3D3833' }}>
          From
        </span>
        <span
          style={{
            fontFamily: PRICE_FONT,
            fontWeight: 700,
            fontSize: 'clamp(1.3rem, 3.8vw, 1.95rem)',
            lineHeight: 1,
            color: INK,
            letterSpacing: '0.01em',
          }}
        >
          {lkr(price)}
        </span>
        {earlyBirdLive && (
          <s className="text-[11px] font-medium sm:text-[13px]" style={{ fontFamily: PRICE_FONT, color: '#6E6359' }}>
            {lkr(regular)}
          </s>
        )}
      </p>
    </div>
  );
}

/** Crimson sumi-e brushstroke backdrop for the CTA button */
function BrushCtaBackground() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 500 84"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_8px_18px_rgba(105,12,14,0.34)]"
    >
      <defs>
        <linearGradient id="mpBrushGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#630B0E" />
          <stop offset="16%" stopColor="#941216" />
          <stop offset="52%" stopColor="#AE1A1F" />
          <stop offset="84%" stopColor="#851014" />
          <stop offset="100%" stopColor="#56080B" />
        </linearGradient>
      </defs>
      {/* Organic sumi-e brush swipe with asymmetrical dry-brush tips */}
      <path
        d="M42 18 C112 10, 210 12, 310 11 C385 11, 436 14, 468 20 C454 22, 479 25, 492 27 C470 31, 456 32, 480 36 C462 39, 450 42, 476 47 C452 50, 466 54, 486 57 C455 61, 430 61, 454 65 C398 69, 305 71, 210 70 C130 69, 72 67, 30 62 C44 59, 14 55, 6 52 C28 48, 36 45, 14 41 C34 37, 46 34, 18 30 C38 26, 20 22, 42 18 Z"
        fill="url(#mpBrushGrad)"
      />
      {/* Subtle dry-brush wisps and splatters */}
      <path d="M74 11 C170 6, 330 7, 440 14 C360 12, 185 13, 74 11 Z" fill="#7D0E12" opacity="0.65" />
      <path d="M54 70 C155 76, 335 75, 444 65 C340 68, 170 67, 54 70 Z" fill="#5D090C" opacity="0.7" />
      <circle cx="489" cy="18" r="2.2" fill="#8A1115" opacity="0.75" />
      <circle cx="15" cy="64" r="1.8" fill="#7D0E12" opacity="0.7" />
    </svg>
  );
}

export default function MerchPackPopup({ active }: { active: boolean }) {
  const offer = useMerchOffer();
  const earlyBirdLive = offer.live;
  const SEEN_KEY = offer.christmas ? CHRISTMAS_SEEN_KEY : earlyBirdLive ? OFFER_SEEN_KEY : BASE_SEEN_KEY;
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Track whether we have already scheduled or shown the popup this session
  const firedRef = useRef(false);

  // Decide WHEN to open: POPUP_DELAY_MS after active becomes true.
  // We deliberately do NOT use IntersectionObserver here because by the time
  // `active` flips to true the homepage has already scrolled to the top
  // and the hero is guaranteed to be on screen. A simple setTimeout is
  // more reliable and avoids the race between layout transitions and IO callbacks.
  useEffect(() => {
    if (!active) return;

    // ?popup=1 in the URL forces the popup regardless of the seen flag (dev shortcut)
    const force = new URLSearchParams(window.location.search).has('popup');
    if (!force && getSS(SEEN_KEY) === '1') return;

    // Guard: only fire once per component lifetime even if active flips
    if (firedRef.current) return;
    firedRef.current = true;

    // Warm image cache (background + cutouts)
    const bgImg = new Image();
    bgImg.src = POPUP_BG;
    HOME_PACKS.forEach((p) => {
      const img = new Image();
      img.src = p.cutout;
    });

    let retryTimer: number | undefined;

    const show = () => {
      // Don't stack on top of another open modal
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        retryTimer = window.setTimeout(show, 2000);
        return;
      }
      setSS(SEEN_KEY, '1');
      setOpen(true);
    };

    const mainTimer = window.setTimeout(show, POPUP_DELAY_MS);

    return () => {
      window.clearTimeout(mainTimer);
      window.clearTimeout(retryTimer);
      // If we were cancelled before showing (e.g. offer settings arrived and the key changed), allow a re-schedule
      if (getSS(SEEN_KEY) !== '1') firedRef.current = false;
    };
  }, [active, SEEN_KEY]);

  const close = () => {
    setSS(SEEN_KEY, '1');
    setOpen(false);
  };
  const closeRef2 = useRef(close);
  closeRef2.current = close;

  // Dialog behaviour: scroll lock, Esc, focus trap, return focus
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const previouslyFocused = document.activeElement as HTMLElement | null;
    // autofocus the close button after animation frame so the animation isn't interrupted
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 80);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeRef2.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input,textarea,select,[tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.closest('[aria-hidden]'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const goToPacks = () => {
    close();
    window.setTimeout(() => document.getElementById('merch-packs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };

  const starter = HOME_PACKS.find((p) => p.id === 'starter');
  const full = HOME_PACKS.find((p) => p.id === 'full');
  const shadow = 'drop-shadow(0 16px 20px rgba(45,18,14,0.28)) drop-shadow(0 4px 6px rgba(45,18,14,0.16))';

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-2.5 sm:p-4"
      style={{ background: 'rgba(20, 12, 10, 0.42)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)' }}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef2.current();
      }}
    >
      <style>{`
        @keyframes mpPopIn{from{opacity:0;transform:translateY(24px) scale(.97)}to{opacity:1;transform:none}}
        @keyframes mpRise{from{opacity:0;transform:translateY(26px) scale(.95)}to{opacity:1;transform:none}}
        .mp-dialog{max-height:calc(100vh - 20px);max-height:calc(100dvh - 20px)}
        @media (min-width:640px){.mp-dialog{max-height:calc(100vh - 36px);max-height:calc(100dvh - 36px)}}
        .mp-foot{padding-bottom:max(14px,env(safe-area-inset-bottom))}
        .mp-pop-in{animation:mpPopIn .48s cubic-bezier(.22,1,.36,1) both}
        .mp-rise{animation:mpRise .75s cubic-bezier(.22,1,.36,1) both}
        @media (prefers-reduced-motion:reduce){.mp-pop-in,.mp-rise{animation:none}}
      `}</style>

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mp-popup-title"
        className="mp-pop-in mp-dialog relative flex w-full max-w-[780px] flex-col overflow-hidden rounded-[22px] sm:rounded-[26px]"
        style={{
          backgroundColor: '#FAF3E7',
          backgroundImage: `url('${POPUP_BG}')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center top',
          backgroundRepeat: 'no-repeat',
          boxShadow: '0 32px 84px rgba(18, 10, 8, 0.46), 0 0 0 1.5px rgba(255, 250, 242, 0.72)',
          fontFamily: BODY,
          color: INK,
        }}
      >
        {/* Subtle inner paper vignette/softener in the middle so text & cutouts pop cleanly */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 74% 66% at 50% 52%, rgba(252,246,236,0.52) 0%, rgba(252,246,236,0.16) 62%, transparent 100%)',
          }}
        />

        <span className="xmas-ice-edge" aria-hidden="true" />

        {/* Close button */}
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-3 top-3 z-30 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#FAF3E7]/95 text-[#252321] transition-all duration-200 hover:scale-105 hover:bg-[#B51E23] hover:text-white sm:right-4 sm:top-4 sm:h-11 sm:w-11"
          style={{
            border: '2px solid rgba(37, 35, 33, 0.8)',
            boxShadow: '0 4px 12px rgba(24, 12, 10, 0.22)',
          }}
        >
          <X size={22} strokeWidth={2.75} aria-hidden="true" />
        </button>

        {/* Scrollable inner content */}
        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2 pt-7 text-center sm:px-9 sm:pb-3 sm:pt-8">
          {/* Header */}
          <p
            className="mx-auto select-none uppercase leading-[0.95]"
            style={{
              fontFamily: BRUSH_TITLE,
              fontWeight: 400,
              fontSynthesis: 'none',
              fontSize: offer.christmas ? 'clamp(1.8rem, 7.6vw, 4.8rem)' : 'clamp(2.8rem, 10vw, 5.2rem)',
              color: RED_INK,
              letterSpacing: '0.03em',
              transform: 'rotate(-2deg)',
              textShadow:
                '0 2px 12px rgba(252,246,236,0.92), 0 0 22px rgba(252,246,236,0.78), 2px 3px 0 rgba(80,10,12,0.18)',
            }}
          >
            {earlyBirdLive ? <span className="xmas-frost" data-text={offer.label}>{offer.label}</span> : 'Merch Packs'}
          </p>

          <p
            className="mt-1 text-[11px] font-bold uppercase tracking-[0.26em] sm:mt-1.5 sm:text-[14px]"
            style={{ fontFamily: LABEL, color: INK }}
          >
            {offer.christmas ? "Season's greetings · Gear up for" : earlyBirdLive ? 'Today only · Gear up for' : 'Gear up for'}
          </p>

          <div className="mx-auto mt-0.5 flex max-w-[540px] items-center gap-3 sm:gap-4">
            <span aria-hidden="true" className="h-[1.5px] flex-1 bg-[#252321]/65" />
            <h2
              id="mp-popup-title"
              className="shrink-0 whitespace-nowrap"
              style={{
                margin: 0,
                fontFamily: DISPLAY,
                fontWeight: 700,
                fontSize: 'clamp(1.45rem, 5.2vw, 2.35rem)',
                letterSpacing: '0.09em',
                lineHeight: 1.05,
                color: INK,
              }}
            >
              CATALYST{' '}
              <span style={{ color: '#B51E23' }}>
                7.0
              </span>
            </h2>
            <span aria-hidden="true" className="h-[1.5px] flex-1 bg-[#252321]/65" />
          </div>

          <div className="mt-1.5 flex justify-center">
            <EarlyBirdCountdown endsAt={offer.endsAt} active={offer.showCountdown} variant="popup" />
          </div>

          {/* Product pack cutouts side by side (Starter left, Full right) */}
          <div className="relative mx-auto mt-2 max-w-[650px] sm:mt-3">
            <div className="flex items-end justify-center">
              {starter && (
                <div className="mp-rise relative z-10 w-[50%] shrink-0" style={{ animationDelay: '.08s' }}>
                  <img
                    src={starter.cutout}
                    alt={`${starter.name}: ${itemsSummary(starter)}`}
                    width={800}
                    height={567}
                    decoding="async"
                    draggable={false}
                    className="block h-auto w-full"
                    style={{ filter: shadow }}
                  />
                </div>
              )}
              {full && (
                <div className="mp-rise relative z-20 -ml-[6%] w-[53%] shrink-0" style={{ animationDelay: '.2s' }}>
                  <img
                    src={full.cutout}
                    alt={`${full.name}: ${itemsSummary(full)}`}
                    width={800}
                    height={605}
                    decoding="async"
                    draggable={false}
                    className="block h-auto w-full"
                    style={{ filter: shadow }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Two framed price cards */}
          <div className="mx-auto mt-4 grid max-w-[650px] grid-cols-2 gap-2.5 sm:mt-5 sm:gap-5">
            {starter && <PriceCard pack={starter} earlyBirdLive={earlyBirdLive} priceLabel={offer.priceLabel} />}
            {full && <PriceCard pack={full} earlyBirdLive={earlyBirdLive} priceLabel={offer.priceLabel} />}
          </div>
        </div>

        {/* Sumi-e brush CTA pinned at the bottom */}
        <div className="mp-foot relative z-10 shrink-0 px-4 pt-2 sm:px-9 sm:pb-6 sm:pt-3">
          <button
            type="button"
            onClick={goToPacks}
            className="group relative mx-auto flex min-h-[52px] w-full max-w-[360px] cursor-pointer items-center justify-center gap-2.5 px-8 text-xs font-bold uppercase tracking-[0.2em] text-white transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110 sm:min-h-[56px] sm:text-[15px]"
            style={{ fontFamily: LABEL, background: 'transparent' }}
          >
            <BrushCtaBackground />
            <span className="relative z-10 flex items-center gap-2.5">
              Grab your pack
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
