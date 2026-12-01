import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Ruler } from 'lucide-react';
import type { CartItem } from '../../context/MerchContext';
import { resolveVariantPrice } from '../../data/merchProducts';
import {
  formatPackColorSelection,
  parsePackColorSelection,
  type TeeColorId,
  type WristbandColorId,
} from '../../data/merchPacks';
import { makeFitSizeVariant, parseFitSizeVariant, TEE_SIZES, type TeeFit } from '../../data/sizeCharts';
import { getPendingSelectionHint, type CartItemOptionState } from '../../utils/cartOptions';
import { PackColorSelector } from './PackColorSelector';
import { SizeChartPanel } from './SizeChartPanel';

interface CheckoutItemConfiguratorProps {
  item: CartItem;
  optionState: CartItemOptionState;
  showErrors: boolean;
  onUpdateOptions: (cartId: string, next: { size?: string; customColor?: string }) => void;
}

export const CheckoutItemConfigurator: React.FC<CheckoutItemConfiguratorProps> = ({
  item,
  optionState,
  showErrors,
  onUpdateOptions,
}) => {
  const { product, packMeta, allSizes, fitVariants, hasFitSelection, hasMultiSizeSelection, hasSizeSelection, hasColorSelection, needsSize, needsColor, needsConfiguration } =
    optionState;

  const parsedSize = item.size ? parseFitSizeVariant(item.size) : null;
  const [fit, setFit] = useState<TeeFit>(parsedSize?.fit || 'regular');
  const [showSizeChart, setShowSizeChart] = useState(false);
  const [expanded, setExpanded] = useState(needsConfiguration);

  useEffect(() => {
    if (parsedSize?.fit) setFit(parsedSize.fit);
  }, [parsedSize?.fit]);

  useEffect(() => {
    if (needsConfiguration) setExpanded(true);
  }, [needsConfiguration]);

  const canConfigure = hasSizeSelection || hasColorSelection;
  const pendingHint = getPendingSelectionHint(optionState);
  const lineTotalLkr = (item.priceLkr ?? 0) * item.quantity;

  const fitRegularSample = fitVariants.find((v) => v.parsed.fit === 'regular')?.raw;
  const fitOversizedSample = fitVariants.find((v) => v.parsed.fit === 'oversized')?.raw;
  const regPrice = product && fitRegularSample ? resolveVariantPrice(product, fitRegularSample) : item.priceLkr ?? 0;
  const overPrice = product && fitOversizedSample ? resolveVariantPrice(product, fitOversizedSample) : item.priceLkr ?? 0;

  const parsedColors = packMeta ? parsePackColorSelection(packMeta.items, item.customColor) : {};

  const handleFitChange = (nextFit: TeeFit) => {
    setFit(nextFit);
    if (parsedSize) {
      const candidate = makeFitSizeVariant(nextFit, parsedSize.size);
      onUpdateOptions(item.cartId, { size: allSizes.includes(candidate) ? candidate : undefined });
    }
  };

  const handleTeeColorChange = (color: TeeColorId) => {
    if (!packMeta) return;
    const summary = formatPackColorSelection(packMeta.items, color, parsedColors.wristbandColor);
    onUpdateOptions(item.cartId, { customColor: summary || undefined });
  };

  const handleWristbandColorChange = (color: WristbandColorId) => {
    if (!packMeta) return;
    const summary = formatPackColorSelection(packMeta.items, parsedColors.teeColor, color);
    onUpdateOptions(item.cartId, { customColor: summary || undefined });
  };

  return (
    <li className="rounded-xl border border-[#E5DDD0] bg-white p-3">
      <div className="flex items-start gap-3 text-xs">
        <img
          src={item.image}
          alt=""
          className="h-10 w-10 shrink-0 rounded-lg border border-[#E5DDD0] bg-[#F8F3E9] object-contain p-1"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-['Jansina','Bison',sans-serif] text-sm font-bold tracking-wide text-[#252321]">
              {item.name}
            </span>
            <span className="shrink-0 font-mono text-xs font-bold text-[#C9362B]">
              LKR {lineTotalLkr.toLocaleString('en-LK')}
            </span>
          </div>

          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 text-[10px] font-semibold uppercase leading-snug tracking-wider text-[#736B63]">
              {item.variant}
              {item.size ? ` · ${item.size}` : ''}
              {item.customColor ? ` · ${item.customColor}` : ''}
              {' · ×'}
              {item.quantity}
            </span>

            {canConfigure && !needsConfiguration && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-0.5 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-wider text-[#C9362B] underline underline-offset-2 hover:text-[#252321]"
              >
                <span>{expanded ? 'Hide options' : 'Change'}</span>
                {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            )}
          </div>

          {pendingHint && (
            <span className="mt-1 inline-block rounded bg-[#C9362B]/10 px-2 py-0.5 font-['Montserrat',sans-serif] text-[10px] font-bold text-[#B51E23]">
              {pendingHint}
            </span>
          )}
        </div>
      </div>

      {canConfigure && expanded && (
        <div className="mt-3 space-y-3 rounded-xl border border-[#E5DDD0] bg-[#FAF6EE]/80 p-3">
          {hasFitSelection && (
            <>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#59524C]">
                    T-Shirt Fit
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSizeChart((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-wider text-[#C9362B] underline underline-offset-2 hover:text-[#252321]"
                  >
                    <Ruler size={11} aria-hidden="true" />
                    {showSizeChart ? 'Hide Chart' : 'Size Chart'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['regular', 'oversized'] as TeeFit[]).map((f) => {
                    const active = fit === f;
                    const price = f === 'regular' ? regPrice : overPrice;
                    return (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleFitChange(f)}
                        className={`flex cursor-pointer flex-col items-center rounded-xl border-2 px-2.5 py-2 text-center transition-all ${
                          active
                            ? 'border-[#C9362B] bg-[#C9362B] text-white shadow-xs'
                            : 'border-[#252321]/15 bg-white text-[#252321] hover:border-[#C9362B]'
                        }`}
                      >
                        <span className="font-['Montserrat',sans-serif] text-[10.5px] font-bold uppercase tracking-wider">
                          {f === 'regular' ? 'Regular Fit' : 'Oversized Fit'}
                        </span>
                        <span className={`font-mono text-[10px] font-semibold ${active ? 'text-white/90' : 'text-[#736B63]'}`}>
                          LKR {price.toLocaleString('en-LK')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {showSizeChart && (
                <SizeChartPanel
                  fit={fit}
                  onFitChange={handleFitChange}
                  selectedSize={parsedSize?.size}
                  compact
                />
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#59524C]">
                    T-Shirt Size
                  </span>
                  {showErrors && needsSize && (
                    <span role="alert" className="font-['Montserrat',sans-serif] text-[10px] font-bold text-[#B51E23]">
                      Please choose a size
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TEE_SIZES.filter((sz) => allSizes.includes(makeFitSizeVariant(fit, sz))).map((sz) => {
                    const fullKey = makeFitSizeVariant(fit, sz);
                    const active = item.size === fullKey;
                    return (
                      <button
                        key={fullKey}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateOptions(item.cartId, { size: fullKey })}
                        className={`min-h-[38px] min-w-[42px] cursor-pointer rounded-lg border-2 px-2.5 font-['Montserrat',sans-serif] text-[11px] font-bold uppercase transition-all ${
                          active
                            ? 'border-[#C9362B] bg-[#C9362B] text-white shadow-xs'
                            : showErrors && needsSize
                              ? 'border-[#B51E23]/60 bg-white text-[#252321] hover:border-[#C9362B]'
                              : 'border-[#252321]/15 bg-white text-[#252321] hover:border-[#C9362B]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {hasMultiSizeSelection && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-widest text-[#59524C]">
                  Select Size
                </span>
                {showErrors && needsSize && (
                  <span role="alert" className="font-['Montserrat',sans-serif] text-[10px] font-bold text-[#B51E23]">
                    Please choose a size
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {allSizes.map((sz) => {
                  const active = item.size === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateOptions(item.cartId, { size: sz })}
                      className={`min-h-[38px] min-w-[44px] cursor-pointer rounded-lg border-2 px-3 font-['Montserrat',sans-serif] text-[11px] font-bold uppercase transition-all ${
                        active
                          ? 'border-[#C9362B] bg-[#C9362B] text-white shadow-xs'
                          : showErrors && needsSize
                            ? 'border-[#B51E23]/60 bg-white text-[#252321] hover:border-[#C9362B]'
                            : 'border-[#252321]/15 bg-white text-[#252321] hover:border-[#C9362B]'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {hasColorSelection && packMeta && (
            <div className="space-y-1.5">
              <PackColorSelector
                items={packMeta.items}
                teeColor={parsedColors.teeColor}
                wristbandColor={parsedColors.wristbandColor}
                onTeeColorChange={handleTeeColorChange}
                onWristbandColorChange={handleWristbandColorChange}
                compact
              />
              {showErrors && needsColor && (
                <p role="alert" className="font-['Montserrat',sans-serif] text-[10px] font-bold text-[#B51E23]">
                  Please select your colour option(s) above.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
};
