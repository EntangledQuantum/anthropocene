/** The centre of mass and its motion (University Physics, ch. 8, lesson 3).
 *
 *  Two small worlds, both built on one statement: internal pushes come in
 *  equal and opposite pairs, so they cannot change the total momentum
 *  M·v_cm, and the centre of mass moves only as the external forces say.
 *
 *    1. A firework shell. It flies on a parabola and bursts at its apex into
 *       two pieces. The burst is an impulse +J on piece 1 and −J on piece 2.
 *       While both pieces are in the air the only external force is gravity,
 *       so their centre of mass stays on the shell's parabola, whatever J
 *       was. Once one piece hits the ground, the ground pushes and the centre
 *       of mass leaves the parabola.
 *    2. A raft on still, frictionless water. A person walks along it. Their
 *       feet and the deck push on each other, so the centre of mass of person
 *       and raft stays put and the raft slides back. A dock is an external
 *       body: if the raft reaches it, the dock pushes and that is the end of
 *       the rule.
 *
 *  Convention: x to the right, y up, SI units, g = 9.81 m/s².
 */

export type Vec = readonly [number, number];

export const G = 9.81;

/* ── the weighted average ──────────────────────────────────────────────── */

export interface Part {
  m: number;
  x: number;
  y?: number;
}

export const totalMass = (parts: readonly Part[]): number => parts.reduce((s, p) => s + p.m, 0);

/** r_cm = Σ mᵢ rᵢ / Σ mᵢ. */
export function centerOfMass(parts: readonly Part[]): Vec {
  const M = totalMass(parts);
  let x = 0, y = 0;
  for (const p of parts) { x += p.m * p.x; y += p.m * (p.y ?? 0); }
  return [x / M, y / M];
}

/** Where piece 2 must sit so that the centre of mass of 1 and 2 is at xcm. */
export const partnerPosition = (m1: number, x1: number, m2: number, xcm: number): number =>
  ((m1 + m2) * xcm - m1 * x1) / m2;

/* ── free flight ───────────────────────────────────────────────────────── */

/** Position after time t of free flight from p0 with velocity v0. No ground. */
export const ballistic = (p0: Vec, v0: Vec, t: number, g = G): Vec =>
  [p0[0] + v0[0] * t, p0[1] + v0[1] * t - 0.5 * g * t * t];

/** Time until a body at height y0 rising at vy reaches y = 0 (the later root). */
export function timeToGround(y0: number, vy: number, g = G): number {
  return (vy + Math.sqrt(vy * vy + 2 * g * y0)) / g;
}

export interface Launch {
  /** Launch velocity from the origin. */
  v: Vec;
  /** Time to the top of the arc; the whole flight takes twice this. */
  tApex: number;
  apex: Vec;
  range: number;
}

/** The launch from the origin that peaks at `height` and lands at `range`. */
export function launchFor(range: number, height: number, g = G): Launch {
  const tApex = Math.sqrt((2 * height) / g);
  return { v: [range / 2 / tApex, g * tApex], tApex, apex: [range / 2, height], range };
}

/* ── the burst ─────────────────────────────────────────────────────────── */

export interface Piece {
  m: number;
  /** Where and when it starts its own flight, and how fast. */
  p0: Vec;
  v0: Vec;
  t0: number;
  /** When and where it lands. */
  tLand: number;
  xLand: number;
}

function piece(m: number, p0: Vec, v0: Vec, t0: number, g: number): Piece {
  const dt = timeToGround(p0[1], v0[1], g);
  return { m, p0, v0, t0, tLand: t0 + dt, xLand: p0[0] + v0[0] * dt };
}

/** Where a piece is at time t: in flight, then lying where it landed. */
export function pieceAt(pc: Piece, t: number, g = G): Vec {
  if (t >= pc.tLand) return [pc.xLand, 0];
  return ballistic(pc.p0, pc.v0, Math.max(0, t - pc.t0), g);
}

export interface ShellRun {
  m1: number;
  m2: number;
  launch: Launch;
  /** Impulse on piece 1 at the burst; piece 2 receives −J. */
  J: Vec;
  pieces: readonly [Piece, Piece];
  /** When the first piece lands: from here on the ground is pushing. */
  tFirstLand: number;
  tEnd: number;
}

/**
 * A shell of mass m1 + m2 that lands at `range` and peaks at `height`,
 * bursting at its apex: piece 1 gets +J, piece 2 gets −J. The two velocity
 * changes are J/m1 and −J/m2, so the momentum added is J − J = 0.
 */
export function shellRun(range: number, height: number, m1: number, m2: number, J: Vec, g = G): ShellRun {
  const launch = launchFor(range, height, g);
  const V: Vec = [launch.v[0], 0];   // at the apex the shell moves horizontally
  const p = launch.apex, t0 = launch.tApex;
  const pieces = [
    piece(m1, p, [V[0] + J[0] / m1, V[1] + J[1] / m1], t0, g),
    piece(m2, p, [V[0] - J[0] / m2, V[1] - J[1] / m2], t0, g),
  ] as const;
  const tFirstLand = Math.min(pieces[0].tLand, pieces[1].tLand);
  return { m1, m2, launch, J, pieces, tFirstLand, tEnd: Math.max(pieces[0].tLand, pieces[1].tLand, 2 * launch.tApex) };
}

/** Where the unburst shell would be: on its parabola, then lying at its range. */
export function shellPathAt(run: ShellRun, t: number, g = G): Vec {
  const { launch } = run;
  if (t >= 2 * launch.tApex) return [launch.range, 0];
  return ballistic([0, 0], launch.v, Math.max(0, t), g);
}

export interface ShellState {
  burst: boolean;
  pieces: readonly [Vec, Vec];
  cm: Vec;
  /** How far the centre of mass is from where the unburst shell would be. */
  offPath: number;
}

export function shellStateAt(run: ShellRun, t: number, g = G): ShellState {
  const path = shellPathAt(run, t, g);
  if (t < run.launch.tApex) return { burst: false, pieces: [path, path], cm: path, offPath: 0 };
  const a = pieceAt(run.pieces[0], t, g), b = pieceAt(run.pieces[1], t, g);
  const cm = centerOfMass([{ m: run.m1, x: a[0], y: a[1] }, { m: run.m2, x: b[0], y: b[1] }]);
  return { burst: true, pieces: [a, b], cm, offPath: Math.hypot(cm[0] - path[0], cm[1] - path[1]) };
}

/** The horizontal impulse on piece 1 at the apex that lands it at x1. */
export function kickToLandAt(range: number, height: number, m1: number, x1: number, g = G): Vec {
  const L = launchFor(range, height, g);
  const u1 = (x1 - L.apex[0]) / L.tApex;   // it falls from the apex in tApex
  return [m1 * (u1 - L.v[0]), 0];
}

/** Total momentum of the pieces just after the burst. */
export function momentumAfterBurst(run: ShellRun): Vec {
  const [a, b] = run.pieces;
  return [a.m * a.v0[0] + b.m * b.v0[0], a.m * a.v0[1] + b.m * b.v0[1]];
}

/** Kinetic energy just before and just after the burst. */
export function burstEnergy(run: ShellRun): { before: number; after: number } {
  const M = run.m1 + run.m2, V = run.launch.v[0];
  const ke = (pc: Piece) => 0.5 * pc.m * (pc.v0[0] ** 2 + pc.v0[1] ** 2);
  return { before: 0.5 * M * V * V, after: ke(run.pieces[0]) + ke(run.pieces[1]) };
}

/* ── the raft ──────────────────────────────────────────────────────────── */

export interface RaftSetup {
  mPerson: number;
  mRaft: number;
  /** Deck length, m. */
  length: number;
  /** Where the person starts and stops, measured along the deck from its dock end. */
  from: number;
  to: number;
  /** Starting gap between the raft's dock end and the dock, m. The dock edge is x = 0. */
  gap: number;
}

export interface RaftState {
  /** Position of the raft's dock end. */
  raftX: number;
  personX: number;
  /** Centre of mass of person and raft. */
  cm: number;
  /** Is the dock pushing? Only once the free raft would have to pass through it. */
  touching: boolean;
}

/**
 * The person has walked to deck position s. On free water the centre of mass
 * stays put, so the raft moves back by mPerson/(mPerson + mRaft) of every step:
 *
 *   X(s) = gap − mPerson·(s − from)/(mPerson + mRaft)
 *
 * The dock (x = 0) stops the raft: it cannot push through, so X ≥ 0.
 */
export function raftAt(r: RaftSetup, s: number): RaftState {
  const free = r.gap - (r.mPerson * (s - r.from)) / (r.mPerson + r.mRaft);
  const raftX = Math.max(0, free);
  const personX = raftX + s;
  const cm = centerOfMass([{ m: r.mPerson, x: personX }, { m: r.mRaft, x: raftX + r.length / 2 }])[0];
  return { raftX, personX, cm, touching: free < -1e-9 };
}

/** How far the raft slides back while the person walks from `from` to `to`. */
export const raftSlide = (r: Pick<RaftSetup, 'mPerson' | 'mRaft' | 'from' | 'to'>): number =>
  (r.mPerson * (r.to - r.from)) / (r.mPerson + r.mRaft);

/** Deck position at which the raft first touches the dock (≥ to if it never does). */
export const raftTouchesAt = (r: RaftSetup): number =>
  r.from + (r.gap * (r.mPerson + r.mRaft)) / r.mPerson;
