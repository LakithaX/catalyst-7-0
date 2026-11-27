import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { DEFAULT_EARLY_BIRD_END } from '../../data/merchPacks';

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

export function getCountdownParts(endsAt: string): CountdownParts {
  const target = Date.parse(endsAt);
  if (!Number.isFinite(target)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const diffMs = Math.max(0, target - Date.now());
  if (diffMs <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, expired: false };
}

export function useEarlyBirdCountdown(endsAt?: string): CountdownParts {
  const target = endsAt || DEFAULT_EARLY_BIRD_END;
  const [parts, setParts] = useState<CountdownParts>(() => getCountdownParts(target));

  useEffect(() => {
    setParts(getCountdownParts(target));
    const timer = window.setInterval(() => {
      setParts(getCountdownParts(target));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  return parts;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export const EarlyBirdCountdown: React.FC<{
  endsAt?: string;
  active?: boolean;
  variant?: 'pill' | 'banner' | 'popup';
  className?: string;
}> = ({ endsAt, active = true, variant = 'pill', className = '' }) => {
  const { days, hours, minutes, seconds, expired } = useEarlyBirdCountdown(endsAt);

  if (!active || expired) return null;

  if (variant === 'popup') {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-full border border-[#B51E23]/30 bg-[#FAF3E7]/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#820D10] shadow-xs sm:px-3.5 sm:text-[11px] ${className}`}
        style={{ fontFamily: 'var(--font-label)' }}
        aria-live="off"
      >
        <Clock size={12} className="shrink-0 text-[#B51E23]" aria-hidden="true" />
        <span>Ends in</span>
        <span className="font-mono font-extrabold tracking-wider text-[#252321]">
          {pad2(days)}d : {pad2(hours)}h : {pad2(minutes)}m : {pad2(seconds)}s
        </span>
      </div>
    );
  }

  if (variant === 'pill') {
    return (
      <div
        className={`inline-flex flex-wrap items-center justify-center gap-2 rounded-full border-2 border-[#252321] bg-white px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#252321] shadow-xs ${className}`}
        style={{ fontFamily: 'var(--font-label)' }}
        aria-live="off"
      >
        <span className="flex items-center gap-1.5 text-[#B51E23]">
          <Clock size={13} aria-hidden="true" />
          Early-bird ends in
        </span>
        <span className="rounded bg-[#FAF3E7] px-2 py-0.5 font-mono text-xs font-extrabold tracking-wider text-[#252321]">
          {pad2(days)}d : {pad2(hours)}h : {pad2(minutes)}m : {pad2(seconds)}s
        </span>
      </div>
    );
  }

  const units = [
    { label: 'Days', value: pad2(days) },
    { label: 'Hours', value: pad2(hours) },
    { label: 'Mins', value: pad2(minutes) },
    { label: 'Secs', value: pad2(seconds) },
  ];

  return (
    <div
      className={`inline-flex max-w-full flex-col items-center gap-2.5 rounded-2xl border-2 border-[#252321] bg-white/95 px-3.5 py-3 shadow-[5px_5px_0_#252321] sm:flex-row sm:gap-5 sm:px-6 sm:py-3.5 ${className}`}
      aria-live="off"
    >
      <div className="flex items-center gap-2 text-left">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#B51E23] text-white">
          <Clock size={15} aria-hidden="true" />
        </span>
        <div>
          <p className="font-['Montserrat',sans-serif] text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#B51E23]">
            Early-Bird Offer Live
          </p>
          <p className="font-['Montserrat',sans-serif] text-xs font-bold text-[#252321]">
            Bundle prices end in
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        {units.map((u, idx) => (
          <React.Fragment key={u.label}>
            <div className="flex min-w-[44px] flex-col items-center rounded-xl border border-[#E5DDD0] bg-[#FAF6EE] px-2 py-1.5 sm:min-w-[54px]">
              <span className="font-['Oswald',sans-serif] text-lg font-bold leading-none tracking-wide text-[#252321] sm:text-xl">
                {u.value}
              </span>
              <span className="mt-0.5 font-['Montserrat',sans-serif] text-[8.5px] font-bold uppercase tracking-[0.16em] text-[#736B63]">
                {u.label}
              </span>
            </div>
            {idx < units.length - 1 && (
              <span aria-hidden="true" className="font-mono text-sm font-bold text-[#C9362B]">
                :
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
