import React from 'react';
import { useCatalog } from '../context/CatalogContext';
import './christmas-theme.css';

const FLAKES = 18;
const BULBS = ['#B51E23', '#4F9CCB', '#D9A441', '#2F6B4F'];

/** Light seasonal layer: a string of lights at the top of the page and sparse snow. Purely decorative. */
export default function ChristmasTheme() {
  const { christmasActive } = useCatalog();
  if (!christmasActive) return null;

  return (
    <div aria-hidden="true" data-christmas-theme>
      <svg className="xmas-lights" width="100%" height="26">
        <defs>
          <pattern id="xmas-lights" width={BULBS.length * 48} height="26" patternUnits="userSpaceOnUse">
            {BULBS.map((color, i) => (
              <g key={color} transform={`translate(${i * 48} 0)`}>
                <path d="M0 1 Q24 15 48 1" fill="none" stroke="#2F4A3C" strokeWidth="1.4" />
                <rect x="22" y="7" width="4" height="4" rx="1" fill="#2F4A3C" />
                <ellipse className={`xmas-bulb xmas-bulb-${i}`} cx="24" cy="16" rx="4" ry="6" fill={color} />
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="26" fill="url(#xmas-lights)" />
      </svg>

      <div className="xmas-snow">
        {Array.from({ length: FLAKES }, (_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 37 + 5) % 100}%`,
              fontSize: 10 + ((i * 5) % 9),
              animationDuration: `${14 + ((i * 7) % 11)}s`,
              animationDelay: `-${(i * 11) % 24}s`,
            }}
          >
            ❄
          </span>
        ))}
      </div>
    </div>
  );
}
