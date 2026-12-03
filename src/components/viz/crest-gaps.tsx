/**
 * Live crest markers for a shaken rope: a small tick over each crest and a
 * bracket with the measured distance between each neighbouring pair.
 *
 * Shared by ShakeByHand and TightenTheShakenRope (ch. 15, lesson 3). The
 * markers follow the crests every frame, so they are written straight to the
 * DOM from the animation loop: render <CrestGapPool> once, then call
 * drawCrestGaps(pool, stage, crestXs, yTop) per frame.
 */
import { useRef, type MutableRefObject } from 'react';
import { gaps } from '../../lib/physics/wave-beat-ch15.ts';
import { C, type StageApi } from './scene.tsx';

const POOL = 8;

export interface GapPool {
  ticks: (SVGLineElement | null)[];
  spans: (SVGLineElement | null)[];
  texts: (SVGTextElement | null)[];
}

export function useGapPool() {
  return useRef<GapPool>({ ticks: [], spans: [], texts: [] });
}

export function CrestGapPool({ pool, color = C.position }: { pool: MutableRefObject<GapPool>; color?: string }) {
  const p = pool.current;
  return <g pointerEvents="none">
    {Array.from({ length: POOL }, (_, i) => (
      <g key={i}>
        <line ref={(el) => { p.ticks[i] = el; }} stroke={color} strokeWidth={2} visibility="hidden" />
        <line ref={(el) => { p.spans[i] = el; }} stroke={C.faint} strokeWidth={1.2} strokeDasharray="3 3" visibility="hidden" />
        <text ref={(el) => { p.texts[i] = el; }} textAnchor="middle" fontSize={13} fill={C.soft} fontFamily="var(--font-mono)"
          stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke" visibility="hidden" />
      </g>
    ))}
  </g>;
}

/** Place the markers. `xs` are crest positions (m), nearest the source first. */
export function drawCrestGaps(pool: GapPool, s: StageApi, xs: readonly number[], yTop: number): void {
  const g = gaps(xs);
  const yy = s.sy(yTop);
  for (let i = 0; i < POOL; i++) {
    const tick = pool.ticks[i], span = pool.spans[i], text = pool.texts[i];
    if (i < xs.length) {
      const x = s.sx(xs[i]);
      tick?.setAttribute('x1', String(x)); tick?.setAttribute('x2', String(x));
      tick?.setAttribute('y1', String(yy - 7)); tick?.setAttribute('y2', String(yy + 7));
      tick?.setAttribute('visibility', 'visible');
    } else tick?.setAttribute('visibility', 'hidden');
    if (i < g.length) {
      const a = s.sx(xs[i]), b = s.sx(xs[i + 1]);
      span?.setAttribute('x1', String(a + 4)); span?.setAttribute('x2', String(b - 4));
      span?.setAttribute('y1', String(yy)); span?.setAttribute('y2', String(yy));
      span?.setAttribute('visibility', 'visible');
      if (text) {
        text.setAttribute('x', String((a + b) / 2));
        text.setAttribute('y', String(yy - 6));
        text.textContent = `${g[i].toFixed(1)} m`;
        text.setAttribute('visibility', 'visible');
      }
    } else {
      span?.setAttribute('visibility', 'hidden');
      text?.setAttribute('visibility', 'hidden');
    }
  }
}
