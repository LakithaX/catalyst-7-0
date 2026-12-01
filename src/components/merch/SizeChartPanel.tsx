import React, { useEffect, useState } from 'react';
import { Ruler } from 'lucide-react';
import { SIZE_CHARTS, type TeeFit } from '../../data/sizeCharts';

interface SizeChartPanelProps {
  defaultFit?: TeeFit;
  fit?: TeeFit;
  onFitChange?: (fit: TeeFit) => void;
  selectedSize?: string;
  compact?: boolean;
}

export const SizeChartPanel: React.FC<SizeChartPanelProps> = ({
  defaultFit = 'regular',
  fit,
  onFitChange,
  selectedSize,
  compact = false,
}) => {
  const [internalFit, setInternalFit] = useState<TeeFit>(defaultFit);
  useEffect(() => {
    setInternalFit(defaultFit);
  }, [defaultFit]);

  const activeFit = fit ?? internalFit;
  const setFit = (next: TeeFit) => {
    setInternalFit(next);
    onFitChange?.(next);
  };

  const chart = SIZE_CHARTS[activeFit];

  return (
    <div className="rounded-2xl border border-[#252321]/15 bg-white p-3.5 shadow-xs sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Ruler size={16} className="text-[#C9362B]" aria-hidden="true" />
          <h4 className="font-['Montserrat',sans-serif] text-xs font-bold uppercase tracking-[0.18em] text-[#252321]">
            Size Chart ({chart.label})
          </h4>
        </div>

        <div
          role="group"
          aria-label="Size chart fit"
          className="inline-flex rounded-full border border-[#252321]/20 bg-[#FAF6EE] p-0.5"
        >
          {(['regular', 'oversized'] as TeeFit[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFit(f)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 font-['Montserrat',sans-serif] text-[10px] font-bold uppercase tracking-[0.16em] transition-colors ${
                activeFit === f ? 'bg-[#C9362B] text-white' : 'text-[#252321] hover:bg-black/5'
              }`}
            >
              {SIZE_CHARTS[f].label}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid items-center gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-[210px_1fr]'}`}>
        {/* Tee Measurement Diagram */}
        {!compact && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#E5DDD0] bg-[#FAF6EE]/70 p-4">
            <svg viewBox="0 0 180 155" fill="none" className="h-36 w-auto sm:h-40" aria-hidden="true">
              {/* Shirt outline (wider shoulders for oversized) */}
              {activeFit === 'oversized' ? (
                <path
                  d="M64 18 C74 28, 106 28, 116 18 L142 26 L166 56 L142 74 L132 62 L132 142 L48 142 L48 62 L38 74 L14 56 L38 26 Z"
                  fill="#FFFFFF"
                  stroke="#252321"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M66 18 C75 27, 105 27, 114 18 L138 25 L160 52 L138 68 L130 58 L130 142 L50 142 L50 58 L42 68 L20 52 L42 25 Z"
                  fill="#FFFFFF"
                  stroke="#252321"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              )}
              <path d="M65 18 C75 30, 105 30, 115 18" stroke="#252321" strokeWidth="1.6" />
              {/* A: Length line with arrow tips */}
              <line x1="112" y1="22" x2="112" y2="140" stroke="#C9362B" strokeWidth="1.7" strokeDasharray="3 2" />
              <path d="M109.5 25 L112 20.5 L114.5 25 Z" fill="#C9362B" />
              <path d="M109.5 137 L112 141.5 L114.5 137 Z" fill="#C9362B" />
              <text x="103" y="62" fill="#C9362B" fontSize="11" fontWeight="700">A</text>
              {/* B: Width line with arrow tips */}
              <line x1="50" y1="80" x2="130" y2="80" stroke="#C9362B" strokeWidth="1.7" strokeDasharray="3 2" />
              <path d="M53 77.5 L48.5 80 L53 82.5 Z" fill="#C9362B" />
              <path d="M127 77.5 L131.5 80 L127 82.5 Z" fill="#C9362B" />
              <text x="86" y="74" fill="#C9362B" fontSize="11" fontWeight="700">B</text>
            </svg>
            <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold text-[#3D3833]">
              <span className="inline-flex items-center gap-1">
                <span className="inline-grid h-4 w-4 place-items-center rounded-full bg-[#C9362B] text-[9px] font-bold text-white">A</span>
                Length
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-grid h-4 w-4 place-items-center rounded-full bg-[#C9362B] text-[9px] font-bold text-white">B</span>
                Width
              </span>
            </div>
          </div>
        )}

        {/* Size Table */}
        <div className="overflow-hidden rounded-xl border border-[#E5DDD0]">
          <table className="w-full border-collapse text-center font-['Montserrat',sans-serif] text-xs">
            <thead>
              <tr className="border-b border-[#E5DDD0] bg-[#FAF6EE] text-[10px] font-bold uppercase tracking-[0.16em] text-[#736B63]">
                <th className="px-3 py-2">Size</th>
                <th className="px-3 py-2">Length (A)</th>
                <th className="px-3 py-2">Width (B)</th>
              </tr>
            </thead>
            <tbody>
              {chart.rows.map((row, idx) => {
                const isSelected = selectedSize?.toUpperCase() === row.size;
                return (
                  <tr
                    key={row.size}
                    className={`border-b border-[#E5DDD0]/60 last:border-b-0 ${
                      isSelected
                        ? 'bg-[#C9362B]/10 font-bold text-[#B51E23]'
                        : idx % 2 === 1
                          ? 'bg-[#FAF6EE]/45 text-[#252321]'
                          : 'bg-white text-[#252321]'
                    }`}
                  >
                    <td className="px-3 py-1.5 font-bold">{row.size}</td>
                    <td className="px-3 py-1.5 font-mono">{row.length}&Prime;</td>
                    <td className="px-3 py-1.5 font-mono">{row.width}&Prime;</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-2.5 text-right text-[11px] italic text-[#736B63]">*Measurements in: Inches</p>
    </div>
  );
};
