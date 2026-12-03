import { useEffect, useRef, useState } from 'react';
import { centerOfMass } from '../../lib/physics/center-of-mass.ts';
import { SEATED, bodyParts, canStand, heelMargin, poseAt } from '../../lib/physics/tipping-ch11.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * You, seated, side view. Drag to lean your trunk forward, then press Stand up.
 *
 * Rising slowly, the seat lets go of you and only your feet are left to stand
 * on, so you rise only if the plumb line from your centre of gravity already
 * lands on them. Otherwise you lift a centimetre and sink back. The centre of
 * gravity (cross) and its plumb line appear after your first try: until then,
 * where the middle of a bent body is, is your call.
 *
 * With `id`, the scene grades itself: stand up. Physics: `poseAt`, `bodyParts`,
 * `canStand` from tipping-ch11.ts.
 */
export interface StandFromChairProps {
  id?: string;
  prompt?: string;
  /** Starting lean, degrees. */
  start?: number;
  explanation?: string;
}

const MAXLEAN = 60;
const rad = (d: number) => (d * Math.PI) / 180;
type Anim = { kind: 'seated' | 'rising' | 'sinking' | 'standing'; t0: number };

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ccc';
}

export default function StandFromChair({ id, prompt, start = 10, explanation }: StandFromChairProps) {
  const task = useTask(id, 'stand-from-chair');
  const canvas = useRef<HTMLCanvasElement>(null);
  const lean = useRef(rad(start));
  const anim = useRef<Anim>({ kind: 'seated', t0: 0 });
  const revealed = useRef(!id);
  const dragging = useRef(false);
  const [shown, setShown] = useState({ lean: rad(start), kind: 'seated' as Anim['kind'], revealed: !id });
  const [tried, setTried] = useState<number | null>(null);

  // world → canvas: equal scale, hip near the middle
  const view = (el: HTMLCanvasElement) => {
    const Wd = el.clientWidth, Ht = el.clientHeight;
    const k = (Ht - 44) / 1.42;
    return { Wd, Ht, k, X: (x: number) => Wd * 0.42 + x * k, Y: (y: number) => Ht - 30 - y * k };
  };

  useEffect(() => {
    let raf = 0, lastShown = 0;
    const col = {
      ink: cssVar('--color-ink'), soft: cssVar('--color-ink-soft'), faint: cssVar('--color-ink-faint'),
      rule: cssVar('--color-rule-bright'), grid: cssVar('--color-rule'), f: cssVar('--color-amber'),
      surf: cssVar('--color-surface'), pos: cssVar('--color-iris'),
    };
    const frame = (now: number) => {
      const el = canvas.current;
      const a = anim.current;
      const t = (now - a.t0) / 1000;
      let u = 0;
      if (a.kind === 'rising') { u = Math.min(1, t / 1.1); if (u >= 1) anim.current = { kind: 'standing', t0: now }; }
      else if (a.kind === 'standing') u = 1;
      else if (a.kind === 'sinking') { u = 0.06 * Math.sin(Math.PI * Math.min(1, t / 0.8)); if (t >= 0.8) anim.current = { kind: 'seated', t0: now }; }
      if (el) draw(el, poseAt(lean.current, u), u, col);
      if (now - lastShown > 120) {
        lastShown = now;
        setShown({ lean: lean.current, kind: anim.current.kind, revealed: revealed.current });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const draw = (el: HTMLCanvasElement, p: ReturnType<typeof poseAt>, u: number, c: Record<string, string>) => {
    const dpr = window.devicePixelRatio || 1;
    const { Wd, Ht, k, X, Y } = view(el);
    if (el.width !== Math.round(Wd * dpr)) { el.width = Math.round(Wd * dpr); el.height = Math.round(Ht * dpr); }
    const g = el.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, Wd, Ht);
    const line = (pts: readonly (readonly number[])[], color: string, w: number) => {
      g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke();
    };
    // floor
    line([[-1.2, 0], [1.6, 0]], c.rule, 2);
    for (let x = -1.2; x < 1.6; x += 0.12) line([[x, -0.015], [x - 0.04, -0.06]], c.grid, 1.2);
    // chair
    line([[-0.36, 0], [-0.36, 0.95]], c.faint, 5);
    line([[-0.36, 0.4], [0.1, 0.4]], c.faint, 6);
    line([[0.08, 0.4], [0.08, 0]], c.faint, 5);
    // the base: heel to toe
    g.fillStyle = c.faint; g.font = '13px Inter, sans-serif'; g.textAlign = 'center';
    line([[SEATED.heel, -0.035], [SEATED.toe, -0.035]], c.soft, 3);
    g.fillText('your base', X((SEATED.heel + SEATED.toe) / 2), Y(0) + 26);
    // the body
    const limb = c.soft;
    line([[SEATED.heel, 0.02], [SEATED.toe, 0.02]], limb, 9);
    line([p.ankle, p.knee, p.hip], limb, 13);
    line([p.hip, p.shoulder], limb, 16);
    line([p.shoulder, p.hand], limb, 9);
    g.fillStyle = c.surf; g.strokeStyle = limb; g.lineWidth = 3;
    g.beginPath(); g.arc(X(p.head[0]), Y(p.head[1]), 0.1 * k, 0, Math.PI * 2); g.fill(); g.stroke();
    // grab ring on the head while seated
    if (u === 0) { g.strokeStyle = c.pos; g.lineWidth = 2.5; g.beginPath(); g.arc(X(p.head[0]), Y(p.head[1]), 0.1 * k + 6, 0, Math.PI * 2); g.stroke(); }
    // centre of gravity and plumb line
    if (revealed.current) {
      const [gx, gy] = centerOfMass(bodyParts(p));
      g.setLineDash([6, 5]); line([[gx, gy], [gx, 0]], c.f, 2); g.setLineDash([]);
      g.fillStyle = c.f; g.beginPath(); g.arc(X(gx), Y(0), 5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = c.ink; g.lineWidth = 2; g.fillStyle = c.surf;
      g.beginPath(); g.arc(X(gx), Y(gy), 7, 0, Math.PI * 2); g.fill(); g.stroke();
      line([[gx - 10 / k, gy], [gx + 10 / k, gy]], c.ink, 2);
      line([[gx, gy - 10 / k], [gx, gy + 10 / k]], c.ink, 2);
    }
  };

  const setLeanFrom = (clientX: number, clientY: number) => {
    const el = canvas.current;
    if (!el || anim.current.kind !== 'seated') return;
    const r = el.getBoundingClientRect();
    const { X, Y } = view(el);
    const hx = X(SEATED.hip[0]), hy = Y(SEATED.hip[1]);
    const a = Math.atan2(clientX - r.left - hx, hy - (clientY - r.top));
    lean.current = Math.max(0, Math.min(rad(MAXLEAN), a));
    task.touch();
  };

  const stand = () => {
    if (anim.current.kind !== 'seated') return;
    const ok = canStand(lean.current);
    revealed.current = true;
    setTried(lean.current);
    anim.current = { kind: ok ? 'rising' : 'sinking', t0: performance.now() };
  };
  const sit = () => { anim.current = { kind: 'seated', t0: performance.now() }; task.touch(); };

  const margin = tried === null ? 0 : heelMargin(tried);
  const live = heelMargin(shown.lean);
  const deg = (r: number) => ((r * 180) / Math.PI).toFixed(0);
  const where = (m: number) => `${Math.abs(m * 100).toFixed(0)} cm ${m < 0 ? 'behind' : 'in front of'} your heels`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" onClick={stand} disabled={shown.kind !== 'seated'}>Stand up</button>
          <button type="button" className="anth-btn" onClick={sit} disabled={shown.kind !== 'standing'}>Sit back down</button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
            <Meter label="Lean" value={deg(shown.lean)} unit="°" color={C.position} />
            {shown.revealed && shown.kind === 'seated' && <Meter label="Plumb line lands" value={where(live)} color={C.force} />}
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(tried !== null && canStand(tried), { lean: tried })}
          miss={tried === null
            ? 'Press Stand up first.'
            : `Leaning ${deg(tried)}°, your centre of gravity was ${where(margin)}. Your weight and the floor's push on your feet turned you back into the seat.`}
          hit={explanation} />}
      </div>}>
      <canvas ref={canvas} tabIndex={0} style={{ width: '100%', height: 330, display: 'block', cursor: 'grab', touchAction: 'none' }}
        aria-label={`Seated person leaning ${deg(shown.lean)} degrees forward, ${shown.kind}. Drag or use the arrow keys to lean.`}
        onPointerDown={(e) => { dragging.current = true; (e.target as Element).setPointerCapture(e.pointerId); setLeanFrom(e.clientX, e.clientY); }}
        onPointerMove={(e) => { if (dragging.current) setLeanFrom(e.clientX, e.clientY); }}
        onPointerUp={() => { dragging.current = false; }}
        onKeyDown={(e) => {
          const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (d === undefined || anim.current.kind !== 'seated') return;
          e.preventDefault();
          lean.current = Math.max(0, Math.min(rad(MAXLEAN), lean.current + rad(d)));
          task.touch();
        }} />
    </SceneCard>
  );
}
