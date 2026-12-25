import { BEAMS, COLUMNS } from "./sections";
import { evaluate, fillGenome, layoutOf, repair, type DesignReport } from "./model";
import type { Problem } from "./problem";

export type AlgoId = "ga" | "pso" | "de" | "gwo" | "tlbo";

export const ALGOS: { id: AlgoId; fa: string; en: string; note: string }[] = [
  { id: "ga", fa: "ژنتیک", en: "GA", note: "کد صحیح، تقاطع یکنواخت، جهش همسایه، نخبه‌گرایی دو فرد." },
  { id: "pso", fa: "ذرات", en: "PSO", note: "اینرسی از ۰٫۹ تا ۰٫۴؛ موقعیت پس از ارزیابی به مقطع تعمیرشده می‌نشیند." },
  { id: "de", fa: "تفاضل", en: "DE", note: "راهبرد rand/1/bin و گرد کردن به نزدیک‌ترین مقطع مجاز." },
  { id: "gwo", fa: "گرگ خاکستری", en: "GWO", note: "سه گرگ راهنما؛ ضریب a در طول نسل‌ها از ۲ به ۰ می‌رسد." },
  { id: "tlbo", fa: "آموزش", en: "TLBO", note: "بدون پارامتر کنترلی اضافه؛ یک فاز معلم و یک فاز شاگرد در هر نسل." },
];

const SALT: Record<AlgoId, number> = { ga: 11, pso: 23, de: 37, gwo: 41, tlbo: 53 };

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function initialGenes(problem: Problem, seed: number, popSize: number): number[][] {
  const rng = mulberry32(seed);
  const L = layoutOf(problem);
  const span = (i: number) => (i >= L.beam0 ? BEAMS.length : COLUMNS.length);
  const randomGene = () =>
    repair(
      Array.from({ length: L.nGene }, (_, i) => Math.floor(rng() * span(i))),
      problem,
    );
  const taperedRaw = Array(L.nGene).fill(0);
  for (let s = 0; s < problem.stories; s++) {
    const frac = (problem.stories - 1 - s) / Math.max(1, problem.stories - 1);
    const idx = Math.round(frac * (COLUMNS.length - 1));
    taperedRaw[L.ext0 + s] = idx;
    if (L.hasInt) taperedRaw[L.int0 + s] = idx;
    taperedRaw[L.beam0 + s] = Math.round((0.35 + 0.45 * frac) * (BEAMS.length - 1));
  }
  const biased = (colFrac: number, beamFrac: number) => {
    const raw = Array(L.nGene).fill(0);
    for (let s = 0; s < problem.stories; s++) {
      const down = (problem.stories - 1 - s) / Math.max(1, problem.stories - 1);
      const col = Math.round((0.45 + 0.55 * down) * colFrac * (COLUMNS.length - 1));
      raw[L.ext0 + s] = col;
      if (L.hasInt) raw[L.int0 + s] = col;
      raw[L.beam0 + s] = Math.round(beamFrac * (BEAMS.length - 1));
    }
    return repair(raw, problem);
  };
  const genes = [
    biased(1, 0.55),
    biased(0.75, 0.4),
    repair(taperedRaw, problem),
    fillGenome(problem, 0),
    fillGenome(problem, 999),
  ];
  while (genes.length < popSize) genes.push(randomGene());
  return genes.slice(0, popSize).map((g) => g.slice());
}

export type Runner = {
  algo: AlgoId;
  readonly gen: number;
  maxGen: number;
  readonly best: DesignReport;
  readonly bestFeasible: DesignReport | null;
  readonly feasibleAt: number | null;
  step: () => void;
};

type Agent = { x: number[]; v: number[]; report: DesignReport; pX: number[]; pFit: number };

export function createRunner(opts: {
  algo: AlgoId;
  problem: Problem;
  seed: number;
  popSize: number;
  maxGen: number;
  genes: number[][];
}): Runner {
  const { algo, problem, maxGen } = opts;
  const rng = mulberry32((opts.seed >>> 0) + SALT[algo] * 10007);
  const L = layoutOf(problem);
  const dim = L.nGene;
  const span = (i: number) => (i >= L.beam0 ? BEAMS.length - 1 : COLUMNS.length - 1);

  let gen = 0;
  let best: DesignReport | null = null;
  let bestFeasible: DesignReport | null = null;
  let feasibleAt: number | null = null;

  const consider = (report: DesignReport) => {
    if (!best || report.fitness < best.fitness) best = report;
    if (report.feasible && (!bestFeasible || report.weightKg < bestFeasible.weightKg)) {
      bestFeasible = report;
      if (feasibleAt == null) feasibleAt = gen;
    }
  };

  const score = (x: number[]): DesignReport => {
    const report = evaluate(x, problem);
    for (let i = 0; i < dim; i++) x[i] = report.genome[i];
    consider(report);
    return report;
  };

  let pop: Agent[] = opts.genes.map((gene) => {
    const x = gene.slice();
    const report = score(x);
    return { x, v: x.map(() => (rng() - 0.5) * 2), report, pX: x.slice(), pFit: report.fitness };
  });

  const tournament = () => {
    let pick = pop[Math.floor(rng() * pop.length)];
    for (let k = 0; k < 2; k++) {
      const other = pop[Math.floor(rng() * pop.length)];
      if (other.report.fitness < pick.report.fitness) pick = other;
    }
    return pick;
  };

  const mutate = (gene: number[]) => {
    const o = gene.slice();
    for (let i = 0; i < dim; i++) {
      if (rng() < 0.16) {
        if (rng() < 0.75) o[i] += rng() < 0.5 ? -1 : 1;
        else o[i] = Math.floor(rng() * (span(i) + 1));
      }
    }
    return repair(o, problem);
  };

  const stepGa = () => {
    const ranked = pop.slice().sort((a, b) => a.report.fitness - b.report.fitness);
    const next: Agent[] = ranked.slice(0, 2).map((p) => ({
      x: p.x.slice(),
      v: p.v.slice(),
      report: p.report,
      pX: p.pX.slice(),
      pFit: p.pFit,
    }));
    while (next.length < pop.length) {
      const dad = tournament();
      const mom = tournament();
      let child = dad.x.slice();
      if (rng() < 0.9) child = dad.x.map((value, i) => (rng() < 0.5 ? value : mom.x[i]));
      child = mutate(child);
      const report = score(child);
      next.push({ x: child, v: [], report, pX: child.slice(), pFit: report.fitness });
    }
    pop = next;
    gen += 1;
  };

  const stepPso = () => {
    const w = 0.9 - 0.5 * (gen / Math.max(1, maxGen));
    let gBest = pop[0];
    for (const agent of pop) if (agent.pFit < gBest.pFit) gBest = agent;
    for (const agent of pop) {
      for (let d = 0; d < dim; d++) {
        const v =
          w * agent.v[d] +
          1.6 * rng() * (agent.pX[d] - agent.x[d]) +
          1.6 * rng() * (gBest.pX[d] - agent.x[d]);
        const limit = 0.45 * (span(d) + 1);
        agent.v[d] = Math.max(-limit, Math.min(limit, v));
        agent.x[d] = Math.max(0, Math.min(span(d), agent.x[d] + agent.v[d]));
      }
      agent.report = score(agent.x);
      if (agent.report.fitness < agent.pFit) {
        agent.pFit = agent.report.fitness;
        agent.pX = agent.x.slice();
      }
    }
    gen += 1;
  };

  const stepDe = () => {
    const F = 0.55;
    const CR = 0.9;
    const next: Agent[] = [];
    for (let i = 0; i < pop.length; i++) {
      let a = i;
      let b = i;
      let c = i;
      while (a === i) a = Math.floor(rng() * pop.length);
      while (b === i || b === a) b = Math.floor(rng() * pop.length);
      while (c === i || c === a || c === b) c = Math.floor(rng() * pop.length);
      const trial = pop[i].x.slice();
      const jRand = Math.floor(rng() * dim);
      for (let d = 0; d < dim; d++) {
        if (rng() < CR || d === jRand) {
          trial[d] = pop[a].x[d] + F * (pop[b].x[d] - pop[c].x[d]);
          trial[d] = Math.max(0, Math.min(span(d), trial[d]));
        }
      }
      const report = score(trial);
      if (report.fitness <= pop[i].report.fitness) {
        next.push({ x: trial, v: [], report, pX: trial.slice(), pFit: report.fitness });
      } else {
        next.push(pop[i]);
      }
    }
    pop = next;
    gen += 1;
  };

  const stepGwo = () => {
    const ranked = pop.slice().sort((a, b) => a.report.fitness - b.report.fitness);
    const leaders = [ranked[0], ranked[1] ?? ranked[0], ranked[2] ?? ranked[0]];
    const aCoef = 2 * (1 - gen / Math.max(1, maxGen));
    for (const wolf of pop) {
      const next = wolf.x.slice();
      for (let d = 0; d < dim; d++) {
        let acc = 0;
        for (const lead of leaders) {
          const A = 2 * aCoef * rng() - aCoef;
          const C = 2 * rng();
          acc += lead.x[d] - A * Math.abs(C * lead.x[d] - wolf.x[d]);
        }
        next[d] = Math.max(0, Math.min(span(d), acc / 3));
      }
      wolf.x = next;
      wolf.report = score(wolf.x);
      wolf.pX = wolf.x.slice();
      wolf.pFit = wolf.report.fitness;
    }
    gen += 1;
  };

  const stepTlbo = () => {
    const mean = Array(dim).fill(0);
    let teacher = pop[0];
    for (const agent of pop) {
      if (agent.report.fitness < teacher.report.fitness) teacher = agent;
      for (let d = 0; d < dim; d++) mean[d] += agent.x[d];
    }
    for (let d = 0; d < dim; d++) mean[d] /= pop.length;
    for (const agent of pop) {
      const TF = rng() < 0.5 ? 1 : 2;
      const trial = agent.x.map((value, d) =>
        Math.max(0, Math.min(span(d), value + rng() * (teacher.x[d] - TF * mean[d]))),
      );
      const report = score(trial);
      if (report.fitness < agent.report.fitness) {
        agent.x = trial;
        agent.report = report;
        agent.pFit = report.fitness;
      }
    }
    for (const agent of pop) {
      let other = agent;
      while (other === agent) other = pop[Math.floor(rng() * pop.length)];
      const better = agent.report.fitness <= other.report.fitness;
      const trial = agent.x.map((value, d) => {
        const step = better ? rng() * (value - other.x[d]) : rng() * (other.x[d] - value);
        return Math.max(0, Math.min(span(d), value + step));
      });
      const report = score(trial);
      if (report.fitness < agent.report.fitness) {
        agent.x = trial;
        agent.report = report;
      }
    }
    gen += 1;
  };

  const step =
    algo === "ga" ? stepGa : algo === "pso" ? stepPso : algo === "de" ? stepDe : algo === "gwo" ? stepGwo : stepTlbo;

  return {
    algo,
    get gen() {
      return gen;
    },
    maxGen,
    get best() {
      return best as DesignReport;
    },
    get bestFeasible() {
      return bestFeasible;
    },
    get feasibleAt() {
      return feasibleAt;
    },
    step,
  };
}
