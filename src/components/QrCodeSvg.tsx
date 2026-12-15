import { useMemo } from 'react';
import { generateQrMatrix } from '../utils/apkPackager';

interface QrCodeSvgProps {
  value: string;
  label: string;
  size?: number;
}

export function QrCodeSvg({ value, label, size = 128 }: QrCodeSvgProps) {
  const matrix = useMemo(() => generateQrMatrix(value, 21), [value]);
  const quietZone = 2;
  const totalCells = matrix.length + quietZone * 2;

  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${totalCells} ${totalCells}`}
      className="rounded-xl bg-white p-1.5 border border-[var(--m3-outline-variant)]/60 shrink-0"
    >
      <rect width={totalCells} height={totalCells} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((cell, c) =>
          cell ? (
            <rect
              key={`${r}-${c}`}
              x={c + quietZone}
              y={r + quietZone}
              width={1}
              height={1}
              rx={0.18}
              fill="#111612"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}
