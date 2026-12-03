import { useEffect, useMemo, useRef, useState } from 'react';
import { dropHistory, type DropRun } from '../../lib/physics/frames-ch04.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * A train carriage speeding up along a straight track, a ball clipped to its
 * ceiling, and a cup on its floor. Place the cup, open the clip.
 *
 * One run, two stages: on top the platform sees the ball keep the speed it
 * had and fall on a parabola while the carriage pulls ahead; below, the
 * carriage sees the same ball fall along a straight line slanting backward,
 * as if gravity were tilted. Slow motion, ×¼.
 *
 * Physics: `dropHistory` from src/lib/physics/frames-ch04.ts. The loop lives
 * in refs; React hears about it at ~8 Hz.
 * Graded with `id`: the ball must land in the cup.
 */
export interface DropInTheCarriageProps {
  id?: string;
  prompt?: string;
  /** Clip height above the floor, m. */
  h?: number;
  /** The carriage's steady acceleration, m/s². */
  a?: number;
  /** Its speed when the clip opens, m/s. */
  v0?: number;
  /** Where the cup starts, m from the spot under the clip (negative = behind). */
  cup0?: number;
  explanation?: string;
}

const SLOW = 0.25;
const CUP_HALF = 0.12; // m: the ball lands in if it falls within the rim
const CAR_HALF = 2.5; // m: half the carriage's length
const CUP_RANGE: [number, number] = [-2.2, 2.2];

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ccc';
}

const side = (x: number) => (Math.abs(x) < 0.005 ? 'm, under the clip' : `m ${x < 0 ? 'behind' : 'ahead'}`);
const where = (x: number) => (Math.abs(x) < 0.005 ? 'right under the clip' : `${Math.abs(x).toFixed(2)} m ${x < 0 ? 'behind' : 'ahead of'} the clip`);

export default function DropInTheCarriage({
  id, prompt, h = 2, a = 2, v0 = 5, cup0 = 0, explanation,
}: DropInTheCarriageProps) {
  const task = useTask(id, 'drop-in-carriage');
  const run = useMemo<DropRun>(() => dropHistory({ h, a, v0, dt: 1 / 600 }), [h, a, v0]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cup = useRef(cup0);
  const clock = useRef({ t: 0, running: false, landed: false });
  const checkRef = useRef(task.check);
  checkRef.current = task.check;
  const doneRef = useRef(task.done);
  doneRef.current = task.done;
  const [shown, setShown] = useState({ cup: cup0, landed: false, running: false });

  const drop = () => { clock.current = { t: 0, running: true, landed: false }; setShown((s) => ({ ...s, landed: false, running: true })); };
  const reset = () => { clock.current = { t: 0, running: false, landed: false }; setShown((s) => ({ ...s, landed: false, running: false })); };
  const moveCup = (x: number) => {
    if (clock.current.running) return;
    cup.current = Math.min(CUP_RANGE[1], Math.max(CUP_RANGE[0], Math.round(x * 100) / 100));
    if (clock.current.landed) clock.current = { t: 0, running: false, landed: false };
    setShown({ cup: cup.current, landed: false, running: false });
    task.touch();
  };

  // geometry shared by drawing and pointer input
  const layout = (Wd: number, Ht: number) => {
    const top = { pm: Wd / 13, floor: 46 + (h + 0.3) * (Wd / 13), x0: Wd * 0.3 };
    const bTop = top.floor + 58;
    const pB = Math.min(Wd / 6.4, (Ht - 34 - bTop - 14) / (h + 0.3));
    const bot = { pm: pB, floor: Ht - 34, x0: Wd / 2, top: bTop };
    return { top, bot };
  };

  useEffect(() => {
    let raf = 0, last = performance.now();
    const col = {
      ink: cssVar('--color-ink'), soft: cssVar('--color-ink-soft'), faint: cssVar('--color-ink-faint'),
      rule: cssVar('--color-rule-bright'), grid: cssVar('--color-rule'), surf: cssVar('--color-surface'),
      pos: cssVar('--color-iris'), acc: cssVar('--color-magenta'), vel: cssVar('--color-cyan'), ok: cssVar('--color-ok'), warn: cssVar('--color-warn'),
    };
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const c = clock.current;
      if (c.running) {
        c.t += dt * SLOW;
        if (c.t >= run.tLand) {
          c.t = run.tLand; c.running = false; c.landed = true;
          setShown((s) => ({ ...s, landed: true, running: false }));
          if (id && !doneRef.current) checkRef.current(Math.abs(run.landInside - cup.current) <= CUP_HALF, { cup: cup.current, land: run.landInside });
        }
      }
      if (canvas.current) draw(canvas.current, col);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [run, id]);

  const sampleAt = (t: number) => {
    const s = run.samples;
    const i = Math.min(s.length - 1, Math.max(0, Math.round((t / run.tLand) * (s.length - 1))));
    return i;
  };

  const draw = (el: HTMLCanvasElement, k: Record<string, string>) => {
    const dpr = window.devicePixelRatio || 1;
    const Wd = el.clientWidth, Ht = el.clientHeight;
    if (el.width !== Math.round(Wd * dpr)) { el.width = Math.round(Wd * dpr); el.height = Math.round(Ht * dpr); }
    const g = el.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, Wd, Ht);
    const { top, bot } = layout(Wd, Ht);
    const c = clock.current;
    const started = c.running || c.landed;
    const i = started ? sampleAt(c.t) : 0;
    const smp = run.samples[i];

    // ── panel 1: the platform's view ─────────────────────────────────────
    const TX = (x: number) => top.x0 + x * top.pm, TY = (y: number) => top.floor - y * top.pm;
    g.font = '13px Inter, sans-serif'; g.fillStyle = k.soft; g.textAlign = 'left';
    g.fillText('Seen from the platform', 8, 16);
    // platform edge with metre marks, fixed to the ground
    g.strokeStyle = k.rule; g.lineWidth = 2; g.beginPath(); g.moveTo(0, top.floor + 8); g.lineTo(Wd, top.floor + 8); g.stroke();
    g.strokeStyle = k.grid; g.lineWidth = 1; g.fillStyle = k.faint; g.font = '11px ui-monospace, monospace'; g.textAlign = 'center';
    for (let m = -6; m <= 12; m++) {
      const x = TX(m); if (x < 0 || x > Wd) continue;
      g.beginPath(); g.moveTo(x, top.floor + 8); g.lineTo(x, top.floor + 14); g.stroke();
      if (m % 2 === 0) g.fillText(`${m} m`, x, top.floor + 25);
    }
    // the carriage, where it has got to
    const cx = smp.clipX;
    g.strokeStyle = k.soft; g.lineWidth = 2; g.fillStyle = k.surf;
    g.beginPath(); g.roundRect(TX(cx - CAR_HALF), TY(h + 0.3), CAR_HALF * 2 * top.pm, (h + 0.3) * top.pm, 4); g.fill(); g.stroke();
    // windows and wheels, so it reads as a carriage
    g.strokeStyle = k.grid; g.lineWidth = 1;
    for (const wx of [-1.9, -0.9, 0.5, 1.5]) g.strokeRect(TX(cx + wx), TY(h - 0.25), 0.55 * top.pm, 0.7 * top.pm);
    g.strokeStyle = k.soft; g.lineWidth = 1.5;
    for (const wx of [-1.8, -1.2, 1.2, 1.8]) { g.beginPath(); g.arc(TX(cx + wx), top.floor + 3, 4, 0, Math.PI * 2); g.stroke(); }
    clip(g, TX(cx), TY(h), k.ink);
    // the carriage's acceleration, above its roof
    arrowH(g, TX(cx) - a * 7, TY(h + 0.3) - 10, TX(cx) + a * 7, k.acc, `speeding up at ${a} m/s²`);
    // ghost of the release point
    if (started) {
      g.setLineDash([3, 4]); g.strokeStyle = k.faint; g.lineWidth = 1; g.beginPath(); g.moveTo(TX(0), TY(h)); g.lineTo(TX(0), TY(0)); g.stroke(); g.setLineDash([]);
      g.fillStyle = k.faint; g.font = '12px Inter, sans-serif'; g.textAlign = 'right'; g.fillText('let go here', TX(0) - 6, TY(h) + 4);
    }
    trail(g, run.samples, i, (p) => [TX(p.ground[0]), TY(p.ground[1])], k.pos);
    ball(g, TX(smp.ground[0]), TY(smp.ground[1]), Math.max(5, 0.09 * top.pm), k.pos, k.surf);

    // ── panel 2: the carriage's view ─────────────────────────────────────
    const BX = (x: number) => bot.x0 + x * bot.pm, BY = (y: number) => bot.floor - y * bot.pm;
    g.strokeStyle = k.grid; g.lineWidth = 1; g.beginPath(); g.moveTo(0, bot.top - 22); g.lineTo(Wd, bot.top - 22); g.stroke();
    g.font = '13px Inter, sans-serif'; g.fillStyle = k.soft; g.textAlign = 'left';
    g.fillText('Seen from inside the carriage', 8, bot.top);
    g.textAlign = 'right'; g.fillStyle = k.faint; g.fillText('forward →', Wd - 8, bot.top);
    // walls, floor, ceiling
    g.strokeStyle = k.soft; g.lineWidth = 2;
    g.beginPath(); g.moveTo(BX(-CAR_HALF), BY(h + 0.3)); g.lineTo(BX(CAR_HALF), BY(h + 0.3)); g.stroke();
    g.beginPath(); g.moveTo(BX(-CAR_HALF), BY(0)); g.lineTo(BX(CAR_HALF), BY(0)); g.stroke();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(BX(s * CAR_HALF), BY(0)); g.lineTo(BX(s * CAR_HALF), BY(h + 0.3)); g.stroke(); }
    // floor ruler, measured from the spot under the clip
    g.font = '11px ui-monospace, monospace'; g.textAlign = 'center';
    for (let m = -2; m <= 2; m += 0.5) {
      const x = BX(m); g.strokeStyle = k.grid; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, BY(0)); g.lineTo(x, BY(0) + (m % 1 === 0 ? 9 : 5)); g.stroke();
      if (m % 1 === 0) { g.fillStyle = k.faint; g.fillText(m === 0 ? '0' : `${m > 0 ? '+' : '−'}${Math.abs(m)} m`, x, BY(0) + 22); }
    }
    // plumb line: straight under the clip
    g.setLineDash([3, 5]); g.strokeStyle = k.faint; g.lineWidth = 1;
    g.beginPath(); g.moveTo(BX(0), BY(h)); g.lineTo(BX(0), BY(0)); g.stroke(); g.setLineDash([]);
    clip(g, BX(0), BY(h), k.ink);
    // the cup
    const cupX = cup.current, rim = CUP_HALF * bot.pm, cupH = 0.2 * bot.pm;
    const inCup = c.landed && Math.abs(run.landInside - cupX) <= CUP_HALF;
    g.strokeStyle = c.landed ? (inCup ? k.ok : k.warn) : k.ink; g.lineWidth = 2.5; g.fillStyle = k.surf;
    g.beginPath(); g.moveTo(BX(cupX) - rim, BY(0) - cupH); g.lineTo(BX(cupX) - rim * 0.8, BY(0)); g.lineTo(BX(cupX) + rim * 0.8, BY(0)); g.lineTo(BX(cupX) + rim, BY(0) - cupH); g.stroke();
    if (!started) { g.fillStyle = k.faint; g.font = '12px Inter, sans-serif'; g.fillText('drag the cup', BX(cupX), BY(0) - cupH - 8); }
    trail(g, run.samples, i, (p) => [BX(p.inside[0]), BY(p.inside[1])], k.pos);
    ball(g, BX(smp.inside[0]), BY(smp.inside[1]), Math.max(5, 0.09 * bot.pm), k.pos, k.surf);
    if (c.landed) {
      g.fillStyle = k.ink; g.font = '600 13px Inter, sans-serif'; g.textAlign = 'center';
      g.fillText(`landed ${where(run.landInside)}`, BX(run.landInside), BY(0) - cupH - 12);
    }
  };

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>, start: boolean) => {
    const el = canvas.current; if (!el) return;
    if (!start && !(e.buttons & 1)) return;
    const r = el.getBoundingClientRect();
    const { bot } = layout(el.clientWidth, el.clientHeight);
    const py = e.clientY - r.top;
    if (start && py < bot.top - 22) return;
    if (start) el.setPointerCapture(e.pointerId);
    moveCup((e.clientX - r.left - bot.x0) / bot.pm);
  };

  const off = run.landInside - shown.cup;
  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', alignItems: 'end' }}>
          <Meter label="Cup centre" value={Math.abs(shown.cup).toFixed(2)} unit={side(shown.cup)} color={C.ink} />
          <Meter label="Ball landed" value={shown.landed ? Math.abs(run.landInside).toFixed(2) : '—'} unit={shown.landed ? side(run.landInside) : undefined} color={C.position} />
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
            {(!id || task.done) && <button type="button" className={id ? 'anth-btn' : 'anth-btn anth-btn-primary'} onClick={drop} disabled={shown.running}>Open the clip</button>}
            <button type="button" className="anth-btn" onClick={reset}>Start over</button>
          </span>
        </div>
        {id && <CheckBar label="Open the clip" verdict={task.verdict} done={task.done}
          disabled={shown.running}
          onCheck={drop}
          miss={`The ball landed ${where(run.landInside)}; the cup's centre is ${where(shown.cup)}, ${Math.abs(off).toFixed(2)} m ${off < 0 ? 'ahead of' : 'behind'} where it fell.`}
          hit={explanation} />}
      </div>}>
      <canvas ref={canvas} tabIndex={0} role="slider" aria-label="Cup position on the carriage floor, metres from the spot under the clip"
        aria-valuenow={shown.cup} aria-valuetext={where(shown.cup)}
        style={{ width: '100%', height: 470, display: 'block', cursor: 'ew-resize', touchAction: 'none' }}
        onPointerDown={(e) => onPointer(e, true)} onPointerMove={(e) => onPointer(e, false)}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0;
          if (d) { e.preventDefault(); moveCup(cup.current + d); }
        }} />
    </SceneCard>
  );
}

function clip(g: CanvasRenderingContext2D, x: number, y: number, ink: string) {
  g.strokeStyle = ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x - 7, y - 9); g.lineTo(x - 3, y - 2); g.moveTo(x + 7, y - 9); g.lineTo(x + 3, y - 2); g.stroke();
}

function ball(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, surf: string) {
  g.fillStyle = surf; g.strokeStyle = color; g.lineWidth = 2.5;
  g.beginPath(); g.arc(x, y - r, r, 0, Math.PI * 2); g.fill(); g.stroke();
}

function trail<T>(g: CanvasRenderingContext2D, s: readonly T[], upTo: number, at: (p: T) => [number, number], color: string) {
  if (upTo < 1) return;
  g.strokeStyle = color; g.lineWidth = 2; g.globalAlpha = 0.7; g.setLineDash([2, 4]);
  g.beginPath();
  for (let j = 0; j <= upTo; j += 4) { const [x, y] = at(s[j]); if (j === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  const [xe, ye] = at(s[upTo]); g.lineTo(xe, ye);
  g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
}

function arrowH(g: CanvasRenderingContext2D, x1: number, y: number, x2: number, color: string, label: string) {
  if (Math.abs(x2 - x1) < 3) return;
  const dir = Math.sign(x2 - x1);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x1, y); g.lineTo(x2 - dir * 10, y); g.stroke();
  g.beginPath(); g.moveTo(x2, y); g.lineTo(x2 - dir * 12, y - 6); g.lineTo(x2 - dir * 12, y + 6); g.closePath(); g.fill();
  g.font = '600 12px Inter, sans-serif'; g.textAlign = 'center';
  g.fillText(label, (x1 + x2) / 2, y - 9);
}
