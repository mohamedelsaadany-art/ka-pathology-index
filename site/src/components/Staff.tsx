import React from 'react';

/**
 * A musical staff drawn as collagen fibres, with cell nuclei for notes:
 * the "Symphony of Pink and Purple" motif. Decorative only.
 */
const W = 1600;
const GAP = 15;

const waveY = (x: number) => 118 + 34 * Math.sin(x / 210) + 14 * Math.sin(x / 95 + 1);
const slope = (x: number) => (Math.atan2(waveY(x + 4) - waveY(x - 4), 8) * 180) / Math.PI;

function line(offset: number): string {
  let d = '';
  for (let x = -20; x <= W + 20; x += 20) {
    d += `${d ? 'L' : 'M'}${x} ${(waveY(x) + offset).toFixed(1)}`;
  }
  return d;
}

const LINES = [0, 1, 2, 3, 4].map((i) => line(i * GAP));

/** x position, staff step (0 = top line, 0.5 = first space), beamed to the next note */
const NOTES: [number, number, boolean?][] = [
  [70, 3], [150, 2, true], [205, 1.5], [310, 2.5], [395, 1], [480, 3, true], [535, 2.5],
  [640, 1.5], [725, 2, true], [780, 1], [890, 3], [975, 2.5], [1060, 1.5, true], [1115, 2],
  [1220, 3], [1300, 1.5], [1385, 2.5, true], [1440, 2], [1540, 1],
];
const STEM = 44;
const noteY = (x: number, step: number) => waveY(x) + step * GAP;

export const Staff: React.FC = () => (
  <svg
    className="staff"
    viewBox={`0 0 ${W} 250`}
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
    focusable="false"
  >
    {LINES.map((d) => (
      <path key={d} d={d} className="staff-line" />
    ))}
    {NOTES.map(([x, step, beamed], i) => {
      const y = noteY(x, step);
      const next = NOTES[i + 1];
      return (
        <g key={x} className={i % 3 === 1 ? 'note note-pink' : 'note'}>
          <ellipse rx="10.5" ry="7.5" transform={`translate(${x} ${y}) rotate(${slope(x) - 18})`} />
          <path d={`M${x + 9} ${y - 3}V${y - STEM}`} />
          {beamed && (
            <path
              className="beam"
              d={`M${x + 9} ${y - STEM}L${next[0] + 9} ${noteY(next[0], next[1]) - STEM}`}
            />
          )}
        </g>
      );
    })}
  </svg>
);
