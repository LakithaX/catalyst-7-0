import React from 'react';
import { Check } from 'lucide-react';
import {
  TEE_COLORS,
  WRISTBAND_COLORS,
  type ColorChoice,
  type ItemKey,
  type TeeColorId,
  type WristbandColorId,
} from '../../data/merchPacks';

interface ColorGroupProps<Id extends string> {
  label: string;
  choices: ColorChoice<Id>[];
  selectedId?: Id;
  onSelect: (id: Id) => void;
  compact?: boolean;
}

function ColorGroup<Id extends string>({
  label,
  choices,
  selectedId,
  onSelect,
  compact = false,
}: ColorGroupProps<Id>) {
  const activeChoice = selectedId ? choices.find((c) => c.id === selectedId) : undefined;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#59524C]">
          {label}
        </span>
        {activeChoice ? (
          <span className="inline-flex items-center gap-1.5 font-['Montserrat',sans-serif] text-[10.5px] font-bold text-[#252321]">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full border border-[#252321]/30"
              style={{ backgroundColor: activeChoice.swatch }}
            />
            {activeChoice.name}
          </span>
        ) : (
          <span className="font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-wider text-[#B51E23]">
            Select one
          </span>
        )}
      </div>

      <div role="group" aria-label={label} className="grid grid-cols-2 gap-1.5 sm:gap-2">
        {choices.map((choice) => {
          const active = Boolean(selectedId && choice.id === selectedId);
          return (
            <button
              key={choice.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(choice.id)}
              className={`group flex min-h-[46px] min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border-2 text-left transition-all sm:gap-2.5 ${
                compact ? 'px-2 py-1.5 sm:px-2.5' : 'px-2.5 py-2 sm:px-3'
              } ${
                active
                  ? 'border-[#C9362B] bg-white shadow-[0_4px_12px_rgba(201,54,43,0.14)] ring-1 ring-[#C9362B]/15'
                  : 'border-[#252321]/15 bg-white/85 hover:border-[#C9362B]/60 hover:bg-white'
              }`}
            >
              <span className={`grid shrink-0 place-items-center overflow-hidden rounded-lg border border-[#E5DDD0] bg-[#FAF6EE] p-0.5 ${compact ? 'h-6 w-6 sm:h-7 sm:w-7' : 'h-7 w-7 sm:h-8 sm:w-8'}`}>
                <img
                  src={choice.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-contain"
                />
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1 sm:gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border border-[#252321]/30 ${compact ? 'hidden sm:inline-block' : ''}`}
                    style={{ backgroundColor: choice.swatch }}
                  />
                  <span className={`truncate font-['Montserrat',sans-serif] font-bold uppercase text-[#252321] ${compact ? 'text-[10px] tracking-normal sm:text-[11px] sm:tracking-wider' : 'text-[10.5px] tracking-wide sm:text-[11px] sm:tracking-wider'}`}>
                    {choice.shortName}
                  </span>
                </span>
                {!compact && (
                  <span className="block truncate font-['Montserrat',sans-serif] text-[9.5px] font-medium text-[#736B63] sm:text-[10px]">
                    {choice.name}
                  </span>
                )}
              </span>

              <span
                aria-hidden="true"
                className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors sm:h-5 sm:w-5 ${
                  active
                    ? 'border-[#C9362B] bg-[#C9362B] text-white'
                    : 'border-[#252321]/20 bg-transparent text-transparent group-hover:border-[#C9362B]/40'
                }`}
              >
                <Check size={10} strokeWidth={3} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface PackColorSelectorProps {
  items: ItemKey[];
  teeColor?: TeeColorId;
  wristbandColor?: WristbandColorId;
  onTeeColorChange: (color: TeeColorId) => void;
  onWristbandColorChange: (color: WristbandColorId) => void;
  compact?: boolean;
  teeLabel?: string;
  wristbandLabel?: string;
}

/** Tactile color swatch + thumbnail picker for T-Shirt & Wristband pack combinations. */
export const PackColorSelector: React.FC<PackColorSelectorProps> = ({
  items,
  teeColor,
  wristbandColor,
  onTeeColorChange,
  onWristbandColorChange,
  compact = false,
  teeLabel = 'T-Shirt Colour',
  wristbandLabel = 'Wristband Colour',
}) => {
  const hasTee = items.includes('tee');
  const hasWristband = items.includes('wristband');
  if (!hasTee && !hasWristband) return null;

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {hasTee && (
        <ColorGroup
          label={teeLabel}
          choices={TEE_COLORS}
          selectedId={teeColor}
          onSelect={onTeeColorChange}
          compact={compact}
        />
      )}
      {hasWristband && (
        <ColorGroup
          label={wristbandLabel}
          choices={WRISTBAND_COLORS}
          selectedId={wristbandColor}
          onSelect={onWristbandColorChange}
          compact={compact}
        />
      )}
    </div>
  );
};
