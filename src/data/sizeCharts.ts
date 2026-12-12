export type TeeFit = 'regular' | 'oversized';

export const TEE_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'] as const;
export type TeeSizeCode = (typeof TEE_SIZES)[number];

export interface SizeChartRow {
  size: TeeSizeCode;
  length: number;
  width: number;
}

export const SIZE_CHARTS: Record<TeeFit, { label: string; rows: SizeChartRow[] }> = {
  regular: {
    label: 'Regular',
    rows: [
      { size: 'XS', length: 24, width: 16.5 },
      { size: 'S', length: 25, width: 17.5 },
      { size: 'M', length: 26, width: 18.5 },
      { size: 'L', length: 27, width: 20 },
      { size: 'XL', length: 28, width: 21 },
      { size: '2XL', length: 29, width: 23 },
      { size: '3XL', length: 30, width: 24 },
    ],
  },
  oversized: {
    label: 'Oversized',
    rows: [
      { size: 'XS', length: 27, width: 19 },
      { size: 'S', length: 28, width: 20 },
      { size: 'M', length: 29, width: 21 },
      { size: 'L', length: 30, width: 22 },
      { size: 'XL', length: 31, width: 23 },
      { size: '2XL', length: 32, width: 24 },
      { size: '3XL', length: 33, width: 25 },
    ],
  },
};

export function makeFitSizeVariant(fit: TeeFit, size: TeeSizeCode): string {
  return `${fit === 'oversized' ? 'Oversized' : 'Regular'} - ${size}`;
}

export function parseFitSizeVariant(variantSize: string): { fit: TeeFit; size: TeeSizeCode } | null {
  const match = /^(Regular|Oversized)\s*-\s*(XS|S|M|L|XL|2XL|3XL)$/i.exec(variantSize.trim());
  if (!match) return null;
  return {
    fit: match[1].toLowerCase() === 'oversized' ? 'oversized' : 'regular',
    size: match[2].toUpperCase() as TeeSizeCode,
  };
}
