import React from 'react';

/**
 * Decorative H&E "microscope field": glands (columnar cells with basal nuclei
 * around a lumen) sitting in eosinophilic stroma. Drawn from a fixed seed so it
 * is identical on every load and needs no image request.
 */
const SIZE = 600;

const GLANDS: { x: number; y: number; r: number; lumen: number }[] = [
  { x: 215, y: 205, r: 122, lumen: 0.46 },
  { x: 432, y: 158, r: 86, lumen: 0.4 },
  { x: 408, y: 372, r: 118, lumen: 0.5 },
  { x: 178, y: 428, r: 92, lumen: 0.38 },
  { x: 40, y: 318, r: 62, lumen: 0.36 },
  { x: 312, y: 552, r: 70, lumen: 0.4 },
  { x: 560, y: 262, r: 58, lumen: 0.36 },
  { x: 312, y: 28, r: 54, lumen: 0.36 },
  { x: 545, y: 500, r: 66, lumen: 0.4 },
];

const CYTOPLASM = ['#eeb4d3', '#e9a6cb', '#f1bfda', '#e59cc4', '#dfa3d2'];
const NUCLEI = ['#4b2391', '#5a2ca3', '#3f1c7d', '#6a3ab2'];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function buildField(): React.ReactNode[] {
  const rnd = seeded(198);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
  const n = (v: number) => v.toFixed(1);
  const out: React.ReactNode[] = [];

  for (let i = 0; i < 46; i++) {
    const y = i * 14 - 20;
    const a = 14 + rnd() * 18;
    out.push(
      <path
        key={`f${i}`}
        d={`M-10 ${n(y)} C150 ${n(y - a)} 240 ${n(y + a * 1.6)} 360 ${n(y)} S540 ${n(y - a)} 620 ${n(y + a)}`}
        fill="none"
        stroke={i % 3 ? '#f4a9c6' : '#ea8fb4'}
        strokeWidth={2 + rnd() * 5}
        opacity={0.55}
      />
    );
  }

  for (let i = 0; i < 230; i++) {
    const x = rnd() * SIZE;
    const y = rnd() * SIZE;
    if (GLANDS.some((g) => Math.hypot(g.x - x, g.y - y) < g.r + 9)) continue;
    const spindle = rnd() > 0.35;
    out.push(
      <ellipse
        key={`s${i}`}
        rx={spindle ? 7.5 : 4.2}
        ry={spindle ? 2.4 : 3.8}
        fill={pick(NUCLEI)}
        opacity={0.82}
        transform={`translate(${n(x)} ${n(y)}) rotate(${n(rnd() * 70 - 35)})`}
      />
    );
  }

  GLANDS.forEach((g, gi) => {
    const phase = rnd() * 6;
    const edge = (t: number) => g.r * (1 + 0.055 * Math.sin(3 * t + phase) + 0.03 * Math.sin(5 * t));
    const inner = (t: number) => edge(t) * g.lumen * (1 + 0.12 * Math.sin(4 * t + phase));
    const at = (t: number, r: number) => `${n(g.x + Math.cos(t) * r)} ${n(g.y + Math.sin(t) * r)}`;
    const count = Math.round((g.r * 2 * Math.PI) / 19);
    const step = (Math.PI * 2) / count;

    out.push(<circle key={`l${gi}`} cx={g.x} cy={g.y} r={n(g.r * 0.72)} fill="#fff5f9" />);
    for (let i = 0; i < count; i++) {
      const a = i * step;
      const b = a + step;
      const m = a + step / 2;
      out.push(
        <path
          key={`c${gi}-${i}`}
          d={`M${at(a, inner(a))} L${at(a, edge(a))} Q${at(m, edge(m) * 1.035)} ${at(b, edge(b))} L${at(b, inner(b))} Q${at(m, inner(m) * 0.86)} ${at(a, inner(a))}Z`}
          fill={pick(CYTOPLASM)}
          stroke="#fbe3ee"
          strokeWidth={1.1}
        />
      );
      const nr = edge(m) * (0.8 + rnd() * 0.07);
      out.push(
        <ellipse
          key={`n${gi}-${i}`}
          rx={8.4 + rnd() * 2}
          ry={5 + rnd() * 1.2}
          fill={pick(NUCLEI)}
          transform={`translate(${at(m, nr)}) rotate(${n((m * 180) / Math.PI)})`}
        />
      );
    }
  });
  return out;
}

const FIELD = buildField();

export const TissueField: React.FC = () => (
  <svg className="tissue" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" focusable="false">
    <defs>
      <clipPath id="tissue-clip">
        <circle cx="300" cy="300" r="298" />
      </clipPath>
      <radialGradient id="tissue-vignette">
        <stop offset="0.78" stopColor="#2a1050" stopOpacity="0" />
        <stop offset="1" stopColor="#2a1050" stopOpacity="0.42" />
      </radialGradient>
    </defs>
    <g clipPath="url(#tissue-clip)">
      <rect width={SIZE} height={SIZE} fill="#f8c6d9" />
      <g className="tissue-specimen">{FIELD}</g>
      <circle cx="300" cy="300" r="300" fill="url(#tissue-vignette)" />
    </g>
  </svg>
);
