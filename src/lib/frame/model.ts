import { BEAMS, COLUMNS, type Section } from "./sections";
import type { Problem } from "./problem";

const E = 200_000; // MPa
const PHI = 0.9;
const G = 9.80665;

export type Layout = {
  stories: number;
  hasInt: boolean;
  nGene: number;
  ext0: number;
  int0: number;
  beam0: number;
};

export type StoryReport = {
  beam: string;
  ext: string;
  int: string | null;
  beamH: number;
  extH: number;
  intH: number;
  beamUtil: number;
  extUtil: number;
  intUtil: number;
  drift: number;
  driftLimit: number;
  driftRatio: number;
  scwb: number;
};

export type DesignReport = {
  genome: number[];
  weightKg: number;
  fitness: number;
  feasible: boolean;
  penalty: number;
  stories: StoryReport[];
  maxDriftRatio: number;
  maxUtil: number;
  maxScwb: number;
  period: number;
  B: number;
  C: number;
  baseShear: number;
  seismicWeight: number;
};

export function layoutOf(p: Problem): Layout {
  const hasInt = p.bays > 1;
  const ext0 = 0;
  const int0 = p.stories;
  const beam0 = p.stories + (hasInt ? p.stories : 0);
  return { stories: p.stories, hasInt, nGene: beam0 + p.stories, ext0, int0, beam0 };
}

export function repair(gene: number[], p: Problem): number[] {
  const L = layoutOf(p);
  const g = gene.slice();
  while (g.length < L.nGene) g.push(0);
  const clamp = (v: number, n: number) =>
    Math.max(0, Math.min(n - 1, Math.round(Number.isFinite(v) ? v : 0)));
  for (let s = 0; s < L.stories; s++) {
    g[L.ext0 + s] = clamp(g[L.ext0 + s], COLUMNS.length);
    if (L.hasInt) g[L.int0 + s] = clamp(g[L.int0 + s], COLUMNS.length);
    g[L.beam0 + s] = clamp(g[L.beam0 + s], BEAMS.length);
  }
  for (let s = L.stories - 2; s >= 0; s--) {
    g[L.ext0 + s] = Math.max(g[L.ext0 + s], g[L.ext0 + s + 1]);
    if (L.hasInt) g[L.int0 + s] = Math.max(g[L.int0 + s], g[L.int0 + s + 1]);
  }
  return g.slice(0, L.nGene);
}

export function fillGenome(p: Problem, index: number): number[] {
  return repair(Array(layoutOf(p).nGene).fill(index), p);
}

type SoilRow = { T0: number; Ts: number; S: number; S0: number };

function soilRow(p: Problem): SoilRow {
  if (p.soil === 1) return { T0: 0.1, Ts: 0.4, S: 1.5, S0: 1 };
  if (p.soil === 2) return { T0: 0.1, Ts: 0.5, S: 1.5, S0: 1 };
  if (p.soil === 3) return { T0: 0.15, Ts: 0.7, S: 1.75, S0: 1.1 };
  return { T0: 0.15, Ts: 1, S: p.hazardHigh ? 1.75 : 2.25, S0: p.hazardHigh ? 1.1 : 1.3 };
}

/** IS 2800, 4th ed.: B = B1·N, with hazard-dependent N and soil IV. */
export function spectrum(T: number, p: Problem): { B: number; B1: number; N: number } {
  const row = soilRow(p);
  let B1: number;
  if (T <= 0) B1 = row.S0;
  else if (T < row.T0) B1 = row.S0 + (row.S - row.S0 + 1) * (T / row.T0);
  else if (T <= row.Ts) B1 = row.S + 1;
  else B1 = (row.S + 1) * (row.Ts / T);
  const cap = p.hazardHigh ? 1.7 : 1.4;
  const coef = p.hazardHigh ? 0.7 : 0.4;
  let N = 1;
  if (T > 4) N = cap;
  else if (T > row.Ts) N = Math.min(cap, (coef / (4 - row.Ts)) * (T - row.Ts) + 1);
  return { B: B1 * N, B1, N };
}

function sq(v: number): number {
  return v > 0 ? v * v : 0;
}

function phiMn(sec: Section, fy: number): number {
  return PHI * fy * sec.zx * 1e-6;
}

function phiPn(sec: Section, fy: number, hMm: number): number {
  const r = Math.sqrt(sec.iy / sec.a);
  const lambda = (hMm / r / Math.PI) * Math.sqrt(fy / E);
  const lam2 = lambda * lambda;
  const Fcr = lambda <= 1.5 ? 0.658 ** lam2 * fy : (0.877 * fy) / lam2;
  return (PHI * Fcr * sec.a) / 1000;
}

function interaction(pu: number, mu: number, pn: number, mn: number): number {
  if (pn <= 1 || mn <= 1e-6) return 20;
  const ratio = pu / pn;
  if (ratio >= 0.2) return ratio + (8 / 9) * (mu / mn);
  return ratio / 2 + mu / mn;
}

/** Muto D-value. kc, kb in consistent mm³. First story is fixed at the base. */
function alphaOf(story: number, kc: number, kbUpper: number, kbLower: number): number {
  if (kc <= 0) return 0.25;
  if (story === 0) {
    const k = kbUpper / kc;
    return (0.5 + k) / (2 + k);
  }
  const k = (kbUpper + kbLower) / (2 * kc);
  return k / (2 + k);
}

/** Reduced-order design check used as the optimizer's objective. */
export function evaluate(gene: number[], p: Problem): DesignReport {
  const L = layoutOf(p);
  const g = repair(gene, p);
  const ext: Section[] = [];
  const inn: Section[] = [];
  const beam: Section[] = [];
  for (let s = 0; s < p.stories; s++) {
    ext.push(COLUMNS[g[L.ext0 + s]]);
    inn.push(L.hasInt ? COLUMNS[g[L.int0 + s]] : ext[0]);
    beam.push(BEAMS[g[L.beam0 + s]]);
  }

  const nInt = Math.max(0, p.bays - 1);
  const h = p.storyHeight;
  const Lm = p.bayWidth;
  const hMm = h * 1000;
  const Lmm = Lm * 1000;
  const area = p.bays * Lm * p.tributary;

  let weightKg = 0;
  const floorSteelKn: number[] = [];
  for (let s = 0; s < p.stories; s++) {
    const beamKg = beam[s].kg * p.bays * Lm;
    const colKg = ext[s].kg * h * 2 + (L.hasInt ? inn[s].kg * h * nInt : 0);
    weightKg += beamKg + colKg;
    floorSteelKn.push(((beamKg + colKg) * G) / 1000);
  }

  const W: number[] = [];
  for (let s = 0; s < p.stories; s++) {
    const roof = s === p.stories - 1;
    const dead = (roof ? p.roofDead : p.dead) * area + floorSteelKn[s];
    const live = (roof ? p.roofLive : p.live) * area;
    W.push(dead + 0.2 * live);
  }
  const seismicWeight = W.reduce((a, b) => a + b, 0);
  const period = 0.08 * (p.stories * h) ** 0.75;
  const { B } = spectrum(period, p);
  const C = Math.max((p.A * B * p.importance) / p.ru, 0.12 * p.A * p.importance);
  const V = C * seismicWeight;
  const kExp = period <= 0.5 ? 1 : period >= 2.5 ? 2 : 1 + (period - 0.5) / 2;
  let sumWh = 0;
  const elev = Array.from({ length: p.stories }, (_, s) => (s + 1) * h);
  for (let s = 0; s < p.stories; s++) sumWh += W[s] * elev[s] ** kExp;
  const F = W.map((w, s) => (V * w * elev[s] ** kExp) / Math.max(sumWh, 1e-9));
  const Q: number[] = [];
  for (let s = 0; s < p.stories; s++) {
    let shear = 0;
    for (let i = s; i < p.stories; i++) shear += F[i];
    Q.push(shear);
  }

  const kb = (sec: Section, count: number) => count * (sec.ix / Lmm);
  const kcOf = (sec: Section) => sec.ix / hMm;
  const Mtop = [Array(p.stories).fill(0), Array(p.stories).fill(0)];
  const Mbot = [Array(p.stories).fill(0), Array(p.stories).fill(0)];
  const drift: number[] = [];
  const driftRatio: number[] = [];
  const driftLimit = period < 0.7 ? 0.025 : 0.02;

  for (let s = 0; s < p.stories; s++) {
    const D = [0, 1].map((cls) => {
      const sec = cls === 0 ? ext[s] : inn[s];
      const count = cls === 0 ? 1 : 2;
      const a = alphaOf(s, kcOf(sec), kb(beam[s], count), s === 0 ? 0 : kb(beam[s - 1], count));
      return a * ((12 * E * sec.ix) / hMm ** 3);
    });
    const K = 2 * D[0] + nInt * D[1];
    const delta = Q[s] / Math.max(K, 1e-6);
    drift.push((p.cd * delta) / h);
    driftRatio.push(drift[s] / driftLimit);
    for (const cls of [0, 1]) {
      const share = (D[cls] / Math.max(K, 1e-9)) * Q[s];
      if (s === 0) {
        const count = cls === 0 ? 1 : 2;
        const a = alphaOf(0, kcOf(cls === 0 ? ext[s] : inn[s]), kb(beam[s], count), 0);
        const baseShare = 1 - 0.5 * a;
        Mbot[cls][s] = share * h * baseShare;
        Mtop[cls][s] = share * h * (1 - baseShare);
      } else {
        Mbot[cls][s] = share * h * 0.5;
        Mtop[cls][s] = share * h * 0.5;
      }
    }
  }

  const beamUtil: number[] = [];
  for (let s = 0; s < p.stories; s++) {
    const roof = s === p.stories - 1;
    const qD = (roof ? p.roofDead : p.dead) * p.tributary + (beam[s].kg * G) / 1000;
    const qL = (roof ? p.roofLive : p.live) * p.tributary;
    const mg = ((1.2 * qD + 1.6 * qL) * Lm * Lm) / 12;
    const mgE = ((1.2 * qD + qL) * Lm * Lm) / 12;
    let seismicEnd = 0;
    for (const cls of [0, 1]) {
      const demand = Mtop[cls][s] + (s + 1 < p.stories ? Mbot[cls][s + 1] : 0);
      const legs = cls === 0 ? 1 : 2;
      seismicEnd = Math.max(seismicEnd, demand / legs);
    }
    const mu = Math.max(mg, mgE + seismicEnd);
    beamUtil.push(mu / Math.max(phiMn(beam[s], p.fy), 1e-6));
  }

  const xOf = (line: number) => line * Lm - (p.bays * Lm) / 2;
  let inertia = 0;
  for (let line = 0; line <= p.bays; line++) inertia += xOf(line) ** 2;
  const tribIn = (line: number) => (line === 0 || line === p.bays ? Lm / 2 : Lm);

  const PuE: number[][] = [[], []];
  const PuG: number[][] = [[], []];
  for (const cls of [0, 1]) {
    for (let s = 0; s < p.stories; s++) {
      const sampleLine = cls === 0 ? 0 : Math.min(1, p.bays);
      const colArea = tribIn(sampleLine) * p.tributary;
      let dead = 0;
      let live = 0;
      for (let f = s; f < p.stories; f++) {
        const roof = f === p.stories - 1;
        dead += (roof ? p.roofDead : p.dead) * colArea;
        live += (roof ? p.roofLive : p.live) * colArea;
        const sec = cls === 0 ? ext[f] : inn[f];
        dead += (sec.kg * h * G) / 1000;
        const beamsTouched = cls === 0 ? 0.5 : 1;
        dead += beamsTouched * beam[f].kg * Lm * (G / 1000);
      }
      let mot = 0;
      const z = s * h;
      for (let i = s; i < p.stories; i++) {
        const Fi = Q[i] - (i + 1 < p.stories ? Q[i + 1] : 0);
        mot += Fi * ((i + 1) * h - z);
      }
      const x = Math.abs(xOf(sampleLine));
      const pseis = inertia > 0 ? (mot * x) / inertia : 0;
      PuG[cls][s] = 1.2 * dead + 1.6 * live;
      PuE[cls][s] = 1.2 * dead + live + pseis;
    }
  }

  const utilOf = (sec: Section, s: number, cls: number) => {
    const mn = phiMn(sec, p.fy);
    const pn = phiPn(sec, p.fy, hMm);
    const mu = Math.max(Mtop[cls][s], Mbot[cls][s]);
    return Math.max(interaction(PuG[cls][s], 0, pn, mn), interaction(PuE[cls][s], mu, pn, mn));
  };
  const extUtil = ext.map((sec, s) => utilOf(sec, s, 0));
  const intUtil = inn.map((sec, s) => (nInt > 0 ? utilOf(sec, s, 1) : 0));

  const scwb: number[] = [];
  for (let s = 0; s < p.stories; s++) {
    if (s >= p.stories - 1) {
      scwb.push(0);
      continue;
    }
    let worst = 0;
    for (const cls of nInt > 0 ? [0, 1] : [0]) {
      const nBeams = cls === 0 ? 1 : 2;
      const lower = cls === 0 ? ext[s] : inn[s];
      const upper = cls === 0 ? ext[s + 1] : inn[s + 1];
      const pLower = (PuE[cls][s] * 1000) / lower.a;
      const pUpper = (PuE[cls][s + 1] * 1000) / upper.a;
      const mpb = nBeams * beam[s].zx * p.fy;
      const mpc =
        lower.zx * Math.max(0, p.fy - pLower) + upper.zx * Math.max(0, p.fy - pUpper);
      worst = Math.max(worst, mpc <= 1 ? 20 : mpb / mpc);
    }
    scwb.push(worst);
  }

  let penalty = 0;
  for (let s = 0; s < p.stories; s++) {
    penalty += sq(driftRatio[s] - 1);
    penalty += sq(beamUtil[s] - 1);
    penalty += sq(extUtil[s] - 1);
    if (nInt > 0) penalty += sq(intUtil[s] - 1);
    if (s < p.stories - 1) penalty += sq(scwb[s] - 1);
  }
  const feasible = penalty === 0;
  const rawFit = feasible ? weightKg : weightKg * (1 + 25 * penalty) + 1_000_000;
  const stories: StoryReport[] = [];
  for (let s = 0; s < p.stories; s++) {
    stories.push({
      beam: beam[s].name,
      ext: ext[s].name,
      int: nInt > 0 ? inn[s].name : null,
      beamH: beam[s].h,
      extH: ext[s].h,
      intH: nInt > 0 ? inn[s].h : 0,
      beamUtil: beamUtil[s],
      extUtil: extUtil[s],
      intUtil: intUtil[s],
      drift: drift[s],
      driftLimit,
      driftRatio: driftRatio[s],
      scwb: scwb[s],
    });
  }

  return {
    genome: g,
    weightKg,
    fitness: Number.isFinite(rawFit) ? rawFit : 1e12,
    feasible,
    penalty,
    stories,
    maxDriftRatio: Math.max(...driftRatio),
    maxUtil: Math.max(...beamUtil, ...extUtil, ...intUtil),
    maxScwb: Math.max(0, ...scwb),
    period,
    B,
    C,
    baseShear: V,
    seismicWeight,
  };
}
