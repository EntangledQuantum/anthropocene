import { useEffect, useRef, useState } from 'react';
import { FORK, forkEnergyLeft, forkEnvelope, grabHit, measuredNote } from '../../lib/physics/damping-ch14.ts';
import { C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A struck A-440 tuning fork, ringing down. Two buttons: strike it, and grab it.
 *
 * At 440 Hz the tines are a blur, so the blur is what is drawn: each tine's
 * swept wedge, whose width is the swing (`forkEnvelope`, drawn 60× life size).
 * The strip beside it records the swing as a band, live, with the moment half
 * the energy has gone marked. The energy left is hidden until you grab.
 *
 * With `showNote`, a meter reads the note from the zero crossings of the
 * tine's motion over the last 50 ms (`measuredNote`).
 *
 * Graded (`id`): grab it when a quarter of the strike's energy is left.
 */
export interface GrabTheForkProps {
  id?: string;
  prompt?: string;
  showNote?: boolean;
  explanation?: string;
}

const SPAN = FORK.span, VIS = 0.06; // world m of drawn swing per mm of real swing
const TR = { x0: 0.2, x1: 1.17, y0: 0.2, y1: 0.8, mm: 1.25 };
const TINES = [-0.71, -0.49], TINE_W = 0.045, BASE = 0.36, TIP = 0.9;

type Ring = { phase: 'rest' | 'ring' | 'grabbed' | 'faded'; t: number };

export default function GrabTheFork({ id, prompt, showNote, explanation }: GrabTheForkProps) {
  const task = useTask(id, 'grab-the-fork');
  const ring = useRef<Ring>({ phase: 'rest', t: 0 });
  const [shown, setShown] = useState<Ring & { note: number }>({ phase: 'rest', t: 0, note: NaN });
  const stage = useRef<StageApi | null>(null);
  const els = useRef<Record<string, SVGElement | null>>({});

  const strike = () => { ring.current = { phase: 'ring', t: 0 }; task.touch(); };
  const grab = () => {
    if (ring.current.phase !== 'ring') return;
    ring.current = { ...ring.current, phase: 'grabbed' };
    setShown({ ...ring.current, note: NaN });
    task.touch();
  };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const r = ring.current;
      if (r.phase === 'ring') {
        r.t += dt;
        if (r.t >= SPAN) { r.t = SPAN; r.phase = 'faded'; }
      }
      const amp = r.phase === 'ring' ? forkEnvelope(r.t) : 0;
      const s = stage.current;
      if (s) {
        TINES.forEach((x, i) => {
          const w = amp * VIS, hw = TINE_W / 2;
          // the swept wedge: each tine bends from its base, so the tip moves most
          const d = `M${s.sx(x - hw)},${s.sy(BASE)} L${s.sx(x - hw - w)},${s.sy(TIP)} L${s.sx(x + hw + w)},${s.sy(TIP)} L${s.sx(x + hw)},${s.sy(BASE)} Z`;
          els.current[`blur${i}`]?.setAttribute('d', d);
        });
        const e = r.phase === 'ring' ? forkEnergyLeft(r.t) : 0;
        els.current.waves?.setAttribute('opacity', (0.85 * Math.sqrt(e)).toFixed(3));
        const tx = (t: number) => s.sx(TR.x0 + (t / SPAN) * (TR.x1 - TR.x0));
        const ty = (mm: number) => s.sy((TR.y0 + TR.y1) / 2 + (mm / TR.mm) * ((TR.y1 - TR.y0) / 2));
        const tEnd = r.phase === 'rest' ? 0 : r.t;
        const top: string[] = [], bot: string[] = [];
        for (let k = 0; k <= 120; k++) {
          const t = (tEnd * k) / 120;
          top.push(`${tx(t).toFixed(1)},${ty(forkEnvelope(t)).toFixed(1)}`);
          bot.push(`${tx(t).toFixed(1)},${ty(-forkEnvelope(t)).toFixed(1)}`);
        }
        els.current.band?.setAttribute('points', tEnd > 0 ? [...top, ...bot.reverse()].join(' ') : '');
      }
      if (now - lastShown > 125) {
        lastShown = now;
        const note = showNote && r.phase === 'ring' && r.t > 0.06 ? measuredNote(r.t - 0.05, r.t) : NaN;
        setShown({ ...r, note });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [showNote]);

  const grabbed = shown.phase === 'grabbed';
  const left = forkEnergyLeft(shown.t);
  const pct = (f: number) => `${Math.round(100 * f)}%`;
  const miss = grabbed
    ? `You grabbed it at ${shown.t.toFixed(2)} s, with ${pct(left)} of its energy left${left > 0.25 ? ', not a quarter yet' : ', less than a quarter'}.`
    : shown.phase === 'faded'
      ? `It rang for ${SPAN} s without a grab and is down to ${pct(forkEnergyLeft(SPAN))} of its energy.`
      : 'Strike it, then grab it.';

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" onClick={strike}>{shown.phase === 'rest' ? 'Strike' : 'Strike again'}</button>
          <button type="button" className="anth-btn" onClick={grab} disabled={shown.phase !== 'ring'}
            style={{ borderColor: shown.phase === 'ring' ? C.force : undefined, color: shown.phase === 'ring' ? C.force : undefined }}>Grab it</button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
            <Meter label="Since the strike" value={shown.t.toFixed(2)} unit="s" />
            {showNote
              ? <Meter label="Note" value={Number.isFinite(shown.note) ? shown.note.toFixed(1) : '–'} unit="Hz" color={C.position} />
              : <Meter label="Energy left" value={grabbed ? pct(left) : '?'} color={C.energy} />}
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(grabbed && grabHit(shown.t), { t: grabbed ? shown.t : null })}
          miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-1.1, 1.2]} y={[-0.08, 1.02]} height={320} equal
        label={`A tuning fork ${shown.phase === 'ring' ? 'ringing' : 'at rest'}, ${shown.t.toFixed(1)} seconds after the strike`}>
        {(s) => {
          stage.current = s;
          const tx = (t: number) => s.sx(TR.x0 + (t / SPAN) * (TR.x1 - TR.x0));
          const ty = (mm: number) => s.sy((TR.y0 + TR.y1) / 2 + (mm / TR.mm) * ((TR.y1 - TR.y0) / 2));
          return <>
            {/* sound, fading with the energy */}
            <g ref={(el) => { els.current.waves = el; }} opacity={0} fill="none" stroke={C.energy} strokeWidth={2}>
              {[0.28, 0.36, 0.44].map((r) => <path key={r} d={`M${s.sx(-0.6 + r * 0.82)},${s.sy(0.7 + r * 0.57)} A${s.len(r)},${s.len(r)} 0 0 1 ${s.sx(-0.6 + r * 0.82)},${s.sy(0.7 - r * 0.57)}`} />)}
            </g>
            {/* the fork: stem, yoke and two tines, with each tine's blur */}
            <rect x={s.sx(-0.625)} y={s.sy(0.3)} width={s.len(0.05)} height={s.len(0.3)} rx={3} fill={C.surface} stroke={C.soft} strokeWidth={2} />
            <path d={`M${s.sx(TINES[0])},${s.sy(BASE)} Q${s.sx(TINES[0])},${s.sy(0.27)} ${s.sx(-0.6)},${s.sy(0.27)} Q${s.sx(TINES[1])},${s.sy(0.27)} ${s.sx(TINES[1])},${s.sy(BASE)}`}
              fill="none" stroke={C.soft} strokeWidth={s.len(TINE_W)} />
            {TINES.map((x, i) => <g key={x}>
              <path ref={(el) => { els.current[`blur${i}`] = el; }} fill={C.position} fillOpacity={0.3} stroke="none" />
              <rect x={s.sx(x - TINE_W / 2)} y={s.sy(TIP)} width={s.len(TINE_W)} height={s.len(TIP - BASE)} rx={2} fill={C.surface} stroke={C.soft} strokeWidth={2} />
            </g>)}
            <text x={s.sx(-0.6)} y={s.sy(-0.05)} textAnchor="middle" fontSize={12} fill={C.faint}>swing drawn 60× life size</text>
            {/* the strip: the tine tip's swing, recorded as a band */}
            {[-1, 0, 1].map((v) => <g key={v}>
              <line x1={s.sx(TR.x0)} x2={s.sx(TR.x1)} y1={ty(v)} y2={ty(v)} stroke={v === 0 ? C.rule : C.grid} />
              <text x={s.sx(TR.x0) - 6} y={ty(v) + 4} textAnchor="end" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{v > 0 ? `+${v}` : v}</text>
            </g>)}
            {[0, 1, 2, 3, 4, 5, 6].map((t) => <text key={t} x={tx(t)} y={s.sy(TR.y0) + 18} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{t}</text>)}
            <text x={s.sx(TR.x0)} y={s.sy(TR.y1) - 26} fontSize={13} fill={C.soft}>tine tip swing (mm)</text>
            <text x={s.sx(TR.x1)} y={s.sy(TR.y0) + 36} textAnchor="end" fontSize={13} fill={C.faint}>seconds since the strike</text>
            <polygon ref={(el) => { els.current.band = el; }} points="" fill={C.position} fillOpacity={0.35} stroke={C.position} strokeWidth={1.5} />
            <line x1={tx(FORK.halfLife)} x2={tx(FORK.halfLife)} y1={ty(-TR.mm)} y2={ty(TR.mm) - 4} stroke={C.ink} strokeDasharray="4 4" />
            <text x={tx(FORK.halfLife) + 6} y={ty(TR.mm) + 6} fontSize={12} fill={C.soft}>half the energy gone</text>
            {grabbed && <g>
              <line x1={tx(shown.t)} x2={tx(shown.t)} y1={ty(-TR.mm)} y2={ty(TR.mm) - 4} stroke={C.force} strokeWidth={2} />
              <text x={tx(shown.t) + 6} y={ty(-TR.mm) + 2} fontSize={12} fill={C.force}>grabbed: {pct(left)} left</text>
            </g>}
          </>;
        }}
      </Stage>
    </SceneCard>
  );
}
