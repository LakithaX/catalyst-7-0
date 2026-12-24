import React, { useEffect } from 'react';
import { useCatalog } from '../context/CatalogContext';
import './christmas-theme.css';

const BULBS = ['#FF2B3A', '#1FA2FF', '#FFC21A', '#17C772'];

/**
 * Seasonal layer: bright string lights, plus the `data-christmas` flag on <html> that turns on the
 * frost styles in christmas-theme.css (iced petals, frosted lettering, icicles). Purely decorative.
 */
export default function ChristmasTheme() {
  const { christmasActive } = useCatalog();

  useEffect(() => {
    if (!christmasActive) return;
    const root = document.documentElement;
    root.dataset.christmas = '';
    return () => {
      delete root.dataset.christmas;
    };
  }, [christmasActive]);

  if (!christmasActive) return null;

  return (
    <div aria-hidden="true" data-christmas-theme>
      <svg className="xmas-lights" width="100%" height="40">
        <defs>
          {BULBS.map((color, i) => (
            <radialGradient key={color} id={`xmas-glow-${i}`}>
              <stop offset="0%" stopColor={color} stopOpacity="0.75" />
              <stop offset="45%" stopColor={color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </radialGradient>
          ))}
          <pattern id="xmas-lights" width={BULBS.length * 48} height="40" patternUnits="userSpaceOnUse">
            {BULBS.map((color, i) => (
              <g key={color} transform={`translate(${i * 48} 0)`}>
                <path d="M0 1 Q24 15 48 1" fill="none" stroke="#2F4A3C" strokeWidth="1.4" />
                <g className={`xmas-bulb xmas-bulb-${i}`}>
                  <circle cx="24" cy="18" r="19" fill={`url(#xmas-glow-${i})`} />
                  <ellipse cx="24" cy="18" rx="5" ry="7.5" fill={color} />
                  <ellipse cx="22.4" cy="15.6" rx="1.4" ry="2.6" fill="#fff" opacity="0.85" />
                </g>
                <rect x="21.5" y="7" width="5" height="4.5" rx="1" fill="#2F4A3C" />
              </g>
            ))}
          </pattern>

          {/* Recolours any petal to ice blue and gives it a deeper blue rim, so it reads as iced on cream */}
          <filter id="xmas-ice" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values=".3 .5 .2 0 0  .3 .5 .2 0 0  .3 .5 .2 0 0  0 0 0 1 0" result="grey" />
            <feComponentTransfer in="grey" result="ice">
              <feFuncR type="table" tableValues=".34 .56 .78 .95" />
              <feFuncG type="table" tableValues=".70 .84 .94 .99" />
              <feFuncB type="table" tableValues=".94 .98 1 1" />
            </feComponentTransfer>
            <feMorphology in="SourceAlpha" operator="dilate" radius="0.8" result="edge" />
            <feFlood floodColor="#3FA0DC" />
            <feComposite in2="edge" operator="in" result="rim" />
            <feMerge>
              <feMergeNode in="rim" />
              <feMergeNode in="ice" />
            </feMerge>
          </filter>
        </defs>
        <rect width="100%" height="40" fill="url(#xmas-lights)" />
      </svg>
    </div>
  );
}
