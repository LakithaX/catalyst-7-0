import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, X } from 'lucide-react';
import { getSS, setSS } from '../../utils/navState';
import { EARLY_BIRD_ACTIVE, PACKS, fromPrice, lkr, type MerchPack } from '../../data/merchPacks';

// ============================================================================
// MERCH PACK POPUP
// Shows ONCE per visit, POPUP_DELAY_MS (2 seconds) after the hero section comes
// on screen. It never opens on top of another dialog (it waits and retries).
// Prices come from src/data/merchPacks.ts. The product pictures are transparent
// cut-outs (public/assets/merch-packs/*-cutout.webp), so they float on the card.
// ============================================================================
const POPUP_DELAY_MS = 2000; // milliseconds after the hero appears
const SEEN_KEY = 'catalyst7_merch_popup_seen';

const INK = '#252321';
const RED = '#C9362B';
const RED_DARK = '#B51E23';
const DISPLAY = 'var(--font-display)';
const BRUSH = 'var(--font-accent)';
const LABEL = 'var(--font-label)';
const BODY = 'var(--font-body)';

const SEIGAIHA =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='20' viewBox='0 0 40 20'%3E%3Cg fill='none' stroke='%23C9362B' stroke-width='1.4'%3E%3Ccircle cx='20' cy='20' r='18'/%3E%3Ccircle cx='20' cy='20' r='12'/%3E%3Ccircle cx='20' cy='20' r='6'/%3E%3Ccircle cx='0' cy='10' r='18'/%3E%3Ccircle cx='0' cy='10' r='12'/%3E%3Ccircle cx='0' cy='10' r='6'/%3E%3Ccircle cx='40' cy='10' r='18'/%3E%3Ccircle cx='40' cy='10' r='12'/%3E%3Ccircle cx='40' cy='10' r='6'/%3E%3C/g%3E%3C/svg%3E\")";

const Petal = ({ className = '', rotate = 0, size = 16 }: { className?: string; rotate?: number; size?: number }) => (
  <svg aria-hidden="true" viewBox="0 0 24 32" width={size} height={size * 1.33} className={`pointer-events-none absolute ${className}`} style={{ transform: `rotate(${rotate}deg)` }}>
    <path d="M12 2 C16 7, 22 13, 21 21 C20 27, 15 30, 12 28 C9 30, 4 27, 3 21 C2 13, 8 7, 12 2 Z" fill="#E8758A" opacity="0.55" />
  </svg>
);

const itemsLine = (p: MerchPack) => (p.items.includes('hat') ? 'Tee · Wristband · Stickers · Bucket hat' : 'Tee · Wristband · Stickers');

function PriceBlock({ pack }: { pack: MerchPack }) {
  const price = fromPrice(pack);
  const regular = pack.price.regular.standard;
  return (
    <div className="text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ fontFamily: LABEL, color: INK }}>
        {pack.name}
      </p>
      <p className="mt-0.5 text-[11px]" style={{ color: `${INK}99` }}>
        {itemsLine(pack)}
      </p>
      <p className="mt-1.5 flex items-baseline justify-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ fontFamily: LABEL, color: `${INK}88` }}>
          From
        </span>
        <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(1.5rem, 3.6vw, 1.9rem)', lineHeight: 1, color: RED_DARK, letterSpacing: '0.01em' }}>{lkr(price)}</span>
        {EARLY_BIRD_ACTIVE && (
          <s className="text-xs" style={{ color: `${INK}88` }}>
            {lkr(regular)}
          </s>
        )}
      </p>
    </div>
  );
}

export default function MerchPackPopup({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // 1) decide WHEN to open: POPUP_DELAY_MS after the hero comes into view
  useEffect(() => {
    // testing shortcut: add ?popup=1 to the address to ignore the "already seen" flag
    const force = new URLSearchParams(window.location.search).has('popup');
    if (!active || (!force && getSS(SEEN_KEY) === '1')) return;

    // warm the cache so the pictures are there the moment the popup opens
    PACKS.forEach((p) => {
      const img = new Image();
      img.src = p.cutout;
    });

    let timer: number | undefined;

    const fire = () => {
      // never stack on top of another open dialog (e.g. the partnership contact panel)
      if (document.querySelector('[aria-modal="true"]')) {
        timer = window.setTimeout(fire, 3000);
        return;
      }
      setSS(SEEN_KEY, '1');
      setOpen(true);
    };

    // When `active` becomes true the page has already scrolled to top and the hero is
    // guaranteed to be on screen (HomePage's useLayoutEffect fires scrollTo(0) in the
    // same commit). We just wait for the browser to finish painting the entrance
    // transition, then start the POPUP_DELAY_MS countdown directly.
    // We still use IntersectionObserver as a fallback in case the hero somehow isn't
    // visible yet (e.g. very slow paint), but we also start a direct timer after a
    // short layout-settle delay so the popup never silently fails.
    let settled = false;
    const startTimer = () => {
      if (settled) return;
      settled = true;
      timer = window.setTimeout(fire, POPUP_DELAY_MS);
    };

    // Give the DOM 300 ms to finish the CSS transition / layout shift from the entrance
    const settleTimer = window.setTimeout(startTimer, 300);

    // Also watch via IntersectionObserver in case paint happens after the settle delay
    const hero = document.getElementById('hero');
    let io: IntersectionObserver | undefined;
    if (hero) {
      io = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            startTimer();
            io?.disconnect();
          }
        },
        { threshold: 0.1 }
      );
      io.observe(hero);
    }

    return () => {
      window.clearTimeout(settleTimer);
      io?.disconnect();
      window.clearTimeout(timer);
    };
  }, [active]);

  const close = () => {
    setSS(SEEN_KEY, '1');
    setOpen(false);
  };
  const closeRef2 = useRef(close);
  closeRef2.current = close;

  // 2) dialog behaviour: scroll lock, Esc, focus trap, return focus
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef2.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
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

  const starter = PACKS.find((p) => p.id === 'starter');
  const full = PACKS.find((p) => p.id === 'full');
  const shadow = 'drop-shadow(0 18px 22px rgba(70,14,24,0.30)) drop-shadow(0 4px 6px rgba(70,14,24,0.18))';

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4"
      style={{ background: 'rgba(30,12,16,0.38)' }}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef2.current();
      }}
    >
      <style>{`
        @keyframes mpPopIn{from{opacity:0;transform:translateY(30px) scale(.97)}to{opacity:1;transform:none}}
        @keyframes mpRise{from{opacity:0;transform:translateY(34px) rotate(var(--r0,0deg)) scale(.94)}to{opacity:1;transform:translateY(0) rotate(var(--r,0deg)) scale(1)}}
        .mp-pop-in{animation:mpPopIn .5s cubic-bezier(.22,1,.36,1) both}
        .mp-rise{animation:mpRise .8s cubic-bezier(.22,1,.36,1) both;transform:rotate(var(--r,0deg))}
        @media (prefers-reduced-motion:reduce){.mp-pop-in,.mp-rise{animation:none}}
      `}</style>

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mp-popup-title"
        className="mp-pop-in relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
        style={{
          background: 'linear-gradient(165deg, rgba(255,251,245,0.93) 0%, rgba(250,238,226,0.90) 100%)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          boxShadow: '0 0 0 1px rgba(255,255,255,0.7) inset, 0 30px 80px rgba(60,10,20,0.35)',
          color: INK,
          fontFamily: BODY,
        }}
      >
        {/* soft rising sun behind the products */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[34%] h-[440px] w-[440px] -translate-x-1/2 rounded-full sm:top-[30%] sm:h-[520px] sm:w-[520px]"
          style={{ background: 'radial-gradient(circle, rgba(217,74,56,0.34) 0%, rgba(217,74,56,0.14) 46%, rgba(217,74,56,0) 70%)' }}
        />
        {/* faint kanji + waves + petals */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-4 -top-10 select-none text-[11rem] font-black leading-none"
          style={{ fontFamily: BRUSH, color: 'rgba(201,54,43,0.07)' }}
        >
          品
        </span>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-8 opacity-[0.13]" style={{ backgroundImage: SEIGAIHA, backgroundSize: '40px 20px', backgroundRepeat: 'repeat-x' }} />
        <Petal className="left-[6%] top-[46%]" rotate={-24} size={15} />
        <Petal className="right-[7%] top-[24%]" rotate={30} size={13} />
        <Petal className="right-[12%] top-[58%]" rotate={-10} size={11} />

        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-3 top-3 z-20 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-black/5"
          style={{ color: INK }}
        >
          <X size={22} aria-hidden="true" />
        </button>

        <div className="relative overflow-y-auto overscroll-contain px-5 pb-7 pt-8 text-center sm:px-10 sm:pb-9 sm:pt-9">
          {EARLY_BIRD_ACTIVE && (
            <span
              className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.24em]"
              style={{ border: `1.5px solid ${RED}`, color: RED_DARK, fontFamily: LABEL, background: 'rgba(255,255,255,0.55)' }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: RED }} aria-hidden="true" />
              Early bird prices
            </span>
          )}
          <h2
            id="mp-popup-title"
            className="brush-heading"
            style={{ margin: '12px 0 0', fontFamily: DISPLAY, fontWeight: 700, fontSize: 'clamp(2rem, 7vw, 3.2rem)', letterSpacing: '0.03em', lineHeight: 1.05, color: INK }}
          >
            <span className="block">GEAR UP FOR</span>
            <span className="block" style={{ color: RED }}>
              CATALYST 7.0
            </span>
          </h2>

          {/* the products: big, frameless, overlapping */}
          <div className="relative mt-4 sm:mt-6">
            <div className="flex items-end justify-center">
              {starter && (
                <div className="mp-rise relative z-10 hidden w-[54%] shrink-0 sm:block" style={{ '--r': '-4deg', '--r0': '-9deg', animationDelay: '.12s' } as React.CSSProperties}>
                  <img src={starter.cutout} alt={`${starter.name}: ${itemsLine(starter)}`} width={800} height={567} decoding="async" draggable={false} className="block h-auto w-full" style={{ filter: shadow }} />
                </div>
              )}
              {full && (
                <div className="mp-rise relative z-20 w-full max-w-[420px] shrink-0 sm:-ml-[12%] sm:w-[58%] sm:max-w-none" style={{ '--r': '2.5deg', '--r0': '7deg', animationDelay: '.26s' } as React.CSSProperties}>
                  <img src={full.cutout} alt={`${full.name}: ${itemsLine(full)}`} width={800} height={605} decoding="async" draggable={false} className="block h-auto w-full" style={{ filter: shadow }} />
                  <span
                    className="absolute -right-1 top-1 rotate-6 rounded-[5px] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white sm:right-2 sm:top-0"
                    style={{ background: RED, fontFamily: LABEL, boxShadow: '0 4px 10px rgba(150,20,30,0.35)' }}
                  >
                    Best value
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* prices, no boxes */}
          <div className="mt-5 grid gap-4 sm:mt-6 sm:grid-cols-2 sm:gap-8">
            {starter && <PriceBlock pack={starter} />}
            {full && (
              <div className="order-first sm:order-none">
                <PriceBlock pack={full} />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={goToPacks}
            className="group mx-auto mt-7 inline-flex min-h-[54px] w-full max-w-md cursor-pointer items-center justify-center gap-3 rounded-full text-sm font-bold uppercase tracking-[0.2em] text-white transition-transform duration-300 hover:-translate-y-0.5 sm:text-base"
            style={{ background: `linear-gradient(180deg, #D94A38 0%, ${RED_DARK} 100%)`, fontFamily: LABEL, boxShadow: '0 10px 26px rgba(201,54,43,0.40)' }}
          >
            Grab your pack
            <ArrowRight size={20} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}