import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FrameSheet } from "@/components/frame-sheet";
import { evaluate, fillGenome, type DesignReport } from "@/lib/frame/model";
import {
  HAZARDS,
  PRESETS,
  SOILS,
  STEELS,
  SYSTEMS,
  buildProblem,
  type HazardId,
  type PresetId,
  type SoilId,
  type SteelId,
  type SystemId,
} from "@/lib/frame/problem";
import { ALGOS, createRunner, initialGenes, type AlgoId, type Runner } from "@/lib/frame/search";

type Speed = "slow" | "norm" | "fast";
type Status = "idle" | "running" | "paused" | "done";

type Live = {
  algo: AlgoId;
  gen: number;
  maxGen: number;
  best: DesignReport;
  bestFeasible: DesignReport | null;
  feasibleAt: number | null;
};

type HistRow = {
  gen: number;
  ga: number | null;
  pso: number | null;
  de: number | null;
  gwo: number | null;
  tlbo: number | null;
};

const STROKE: Record<AlgoId, string> = {
  ga: "var(--color-copper)",
  pso: "var(--color-ink)",
  de: "var(--color-steel)",
  gwo: "var(--color-copper-deep)",
  tlbo: "var(--color-ink-soft)",
};

const POP = { s: 24, m: 36, l: 56 } as const;
const GENS = { s: 30, m: 55, l: 90 } as const;

function ton(kg: number) {
  return (kg / 1000).toFixed(2);
}

function snap(runners: Runner[]): Live[] {
  return runners.map((runner) => ({
    algo: runner.algo,
    gen: runner.gen,
    maxGen: runner.maxGen,
    best: runner.best,
    bestFeasible: runner.bestFeasible,
    feasibleAt: runner.feasibleAt,
  }));
}

function rowFrom(runners: Runner[]): HistRow {
  const row: HistRow = { gen: runners[0]?.gen ?? 0, ga: null, pso: null, de: null, gwo: null, tlbo: null };
  for (const runner of runners) {
    row[runner.algo] = runner.bestFeasible ? Number((runner.bestFeasible.weightKg / 1000).toFixed(3)) : null;
  }
  return row;
}

function Chip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-11 shrink-0 rounded-full px-3 text-sm transition-colors duration-200 ${
        active ? "bg-copper text-paper" : "bg-paper text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function ThesisLab() {
  const [presetId, setPresetId] = useState<PresetId>("mid");
  const [hazardId, setHazardId] = useState<HazardId>("urmia");
  const [soil, setSoil] = useState<SoilId>(3);
  const [steelId, setSteelId] = useState<SteelId>("st37");
  const [systemId, setSystemId] = useState<SystemId>("smrf");
  const [algo, setAlgo] = useState<AlgoId>("ga");
  const [race, setRace] = useState(false);
  const [popId, setPopId] = useState<keyof typeof POP>("m");
  const [genId, setGenId] = useState<keyof typeof GENS>("m");
  const [speed, setSpeed] = useState<Speed>("norm");
  const [seed, setSeed] = useState(2800);
  const [status, setStatus] = useState<Status>("idle");
  const [live, setLive] = useState<Live[]>([]);
  const [history, setHistory] = useState<HistRow[]>([]);
  const [active, setActive] = useState(5);
  const [flash, setFlash] = useState(false);
  const runnersRef = useRef<Runner[]>([]);
  const prevKg = useRef<number | null>(null);

  const problem = useMemo(
    () => buildProblem({ presetId, hazardId, soil, steelId, systemId }),
    [presetId, hazardId, soil, steelId, systemId],
  );
  const light = useMemo(() => evaluate(fillGenome(problem, 0), problem), [problem]);
  const heavy = useMemo(() => evaluate(fillGenome(problem, 999), problem), [problem]);

  const configKey = `${presetId}|${hazardId}|${soil}|${steelId}|${systemId}|${seed}|${popId}|${genId}|${algo}|${race}`;

  useEffect(() => {
    runnersRef.current = [];
    setLive([]);
    setHistory([]);
    setStatus("idle");
    setFlash(false);
    setActive(problem.stories - 1);
    prevKg.current = null;
  }, [configKey, problem.stories]);

  useEffect(() => {
    if (status !== "running") return;
    const batch = speed === "fast" ? 4 : 1;
    const delay = speed === "slow" ? 180 : speed === "fast" ? 32 : 80;
    let timer = 0;
    const tick = () => {
      const runners = runnersRef.current;
      if (!runners.length) return;
      let alive = false;
      for (let n = 0; n < batch; n++) {
        let stepped = false;
        for (const runner of runners) {
          if (runner.gen < runner.maxGen) {
            runner.step();
            stepped = true;
            alive = true;
          }
        }
        if (!stepped) break;
      }
      const shot = snap(runners);
      setLive(shot);
      setHistory((prev) => {
        const row = rowFrom(runners);
        if (prev.length && prev[prev.length - 1].gen === row.gen) {
          const copy = prev.slice();
          copy[copy.length - 1] = row;
          return copy;
        }
        return [...prev, row];
      });
      if (!alive) setStatus("done");
      else timer = window.setTimeout(tick, delay);
    };
    timer = window.setTimeout(tick, delay);
    return () => window.clearTimeout(timer);
  }, [status, speed]);

  const incumbent = live.length
    ? live.reduce((a, b) => (a.best.fitness <= b.best.fitness ? a : b))
    : null;
  const report =
    incumbent && incumbent.best.stories.length === problem.stories ? incumbent.best : light;

  useEffect(() => {
    const kg = incumbent?.bestFeasible?.weightKg ?? null;
    if (kg != null && prevKg.current != null && kg < prevKg.current - 1) {
      setFlash(true);
      const id = window.setTimeout(() => setFlash(false), 700);
      prevKg.current = kg;
      return () => window.clearTimeout(id);
    }
    prevKg.current = kg;
  }, [incumbent?.bestFeasible?.weightKg]);

  const popSize = POP[popId];
  const maxGen = GENS[genId];
  const algoMeta = ALGOS.find((item) => item.id === algo) ?? ALGOS[0];
  const save =
    report.feasible && heavy.weightKg > 0 ? (1 - report.weightKg / heavy.weightKg) * 100 : null;
  const series = (Object.keys(STROKE) as AlgoId[]).filter((id) => history.some((row) => row[id] != null));

  function start() {
    const chosen: AlgoId[] = race ? ["ga", "pso", "gwo"] : [algo];
    const genes = initialGenes(problem, seed, popSize);
    const runners = chosen.map((id) =>
      createRunner({
        algo: id,
        problem,
        seed,
        popSize,
        maxGen,
        genes: genes.map((gene) => gene.slice()),
      }),
    );
    runnersRef.current = runners;
    setLive(snap(runners));
    setHistory([rowFrom(runners)]);
    setStatus("running");
  }

  function reset() {
    runnersRef.current = [];
    setLive([]);
    setHistory([]);
    setStatus("idle");
    setFlash(false);
    prevKg.current = null;
  }

  function onPrimary() {
    if (status === "running") setStatus("paused");
    else if (status === "paused") setStatus("running");
    else start();
  }

  const primaryLabel =
    status === "running" ? "مکث" : status === "paused" ? "ادامه" : status === "done" ? "اجرای دوباره" : "شروع جست‌وجو";

  return (
    <main className="mx-auto max-w-6xl overflow-x-hidden px-4 py-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-ink-soft">آزمایشگاه رساله · قاب خمشی فولادی</p>
          <h1 className="mt-1 font-display text-5xl leading-none text-balance text-ink">فراقاب</h1>
        </div>
        <p className="max-w-xs text-sm leading-relaxed text-pretty text-ink-soft sm:text-end">
          بهینه‌سازی مقاطع با الگوریتم‌های فراابتکاری، روی یک مدل کاهش‌یافته که زنده جست‌وجو می‌کند.
        </p>
      </header>

      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8 lg:col-start-5">
          <section className="overflow-hidden rounded-lab border border-line bg-paper">
            <div className="flex items-end justify-between gap-3 px-4 pt-4">
              <div>
                <p className="text-xs text-ink-soft">شکل ۱ · نمای قاب</p>
                <h2 className="font-display text-4xl leading-none text-ink">{problem.presetName}</h2>
              </div>
              <p className="text-end text-xs leading-relaxed text-ink-soft">
                {problem.hazardName} · A={problem.A.toFixed(2)}
                <br />
                خاک {SOILS.find((item) => item.id === soil)?.name} · {problem.steelName} · {problem.systemName}
              </p>
            </div>
            <FrameSheet problem={problem} report={report} active={Math.min(active, problem.stories - 1)} onStory={setActive} />
            <p className="px-4 pb-3 text-xs text-ink-soft">خط مسی یعنی عبور از حد. ضخامت عضو با عمق مقطع عوض می‌شود.</p>
          </section>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric
              label="وزن فولاد"
              value={`${ton(report.weightKg)} تن`}
              hint={
                flash
                  ? "سبک‌تر شد"
                  : save != null && save > 0.05
                    ? `${save.toFixed(0)}٪ سبک‌تر از سنگین‌ترین کاتالوگ`
                    : report.feasible
                      ? "طرح شدنی"
                      : "هنوز شدنی نیست"
              }
              hot={!report.feasible}
            />
            <Metric
              label="بیشینه دریفت"
              value={report.maxDriftRatio.toFixed(2)}
              hint={`حد = ۱ · CdΔ/h = ${report.stories.reduce((m, s) => Math.max(m, s.drift), 0).toFixed(4)}`}
              hot={report.maxDriftRatio > 1}
            />
            <Metric
              label="بیشینه مقاومت"
              value={report.maxUtil.toFixed(2)}
              hint={report.maxScwb > 0 ? `ستون قوی ${report.maxScwb.toFixed(2)}` : "نسبت تقاضا به ظرفیت"}
              hot={report.maxUtil > 1 || report.maxScwb > 1}
            />
            <Metric
              label="نسل"
              value={incumbent ? String(incumbent.gen) : "—"}
              hint={
                incumbent
                  ? `از ${incumbent.maxGen} · ${ALGOS.find((item) => item.id === incumbent.algo)?.en}`
                  : "آمادهٔ اجرا"
              }
            />
          </section>

          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-ink-soft">
            <span>T = {report.period.toFixed(2)} s</span>
            <span>B = {report.B.toFixed(2)}</span>
            <span>C = {report.C.toFixed(3)}</span>
            <span>V = {report.baseShear.toFixed(0)} kN</span>
            <span>W = {report.seismicWeight.toFixed(0)} kN</span>
          </p>

          <div className="sticky bottom-3 z-20 rounded-lab bg-steel p-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onPrimary}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-copper text-sm font-medium text-paper"
              >
                {status === "running" ? <Pause className="size-5" /> : <Play className="size-5" />}
                {primaryLabel}
              </button>
              <button
                type="button"
                onClick={reset}
                className="flex h-12 items-center gap-2 rounded-xl border border-paper/30 px-4 text-sm text-paper"
              >
                <RotateCcw className="size-4" />
                بازنشانی
              </button>
            </div>
            <p className="px-2 pt-2 text-center text-xs text-paper/80">
              {race ? "سنجش GA · PSO · GWO" : `${algoMeta.fa} · ${algoMeta.en}`} · جمعیت {popSize} · {maxGen} نسل · بذر{" "}
              {seed}
            </p>
          </div>
        </div>

        <aside className="min-w-0 rounded-lab bg-steel p-4 text-paper lg:sticky lg:top-4 lg:col-span-4 lg:col-start-1 lg:row-span-2 lg:self-start">
          <h2 className="font-display text-3xl leading-none">صورت مسئله</h2>
          <div className="mt-4 space-y-4">
            <Field label="قاب">
              <div className="chip-row flex gap-2 overflow-x-auto">
                {PRESETS.map((item) => (
                  <Chip key={item.id} active={presetId === item.id} onClick={() => setPresetId(item.id)}>
                    {item.name}
                  </Chip>
                ))}
              </div>
              <p className="mt-2 text-xs text-paper/70">{PRESETS.find((item) => item.id === presetId)?.note}</p>
            </Field>
            <Field label="لرزه‌خیزی">
              <div className="chip-row flex gap-2 overflow-x-auto">
                {HAZARDS.map((item) => (
                  <Chip key={item.id} active={hazardId === item.id} onClick={() => setHazardId(item.id)}>
                    {item.name}
                  </Chip>
                ))}
              </div>
            </Field>
            <Field label="خاک · فولاد · سیستم">
              <div className="chip-row flex gap-2 overflow-x-auto">
                {SOILS.map((item) => (
                  <Chip key={item.id} active={soil === item.id} onClick={() => setSoil(item.id)}>
                    خاک {item.name}
                  </Chip>
                ))}
                {STEELS.map((item) => (
                  <Chip key={item.id} active={steelId === item.id} onClick={() => setSteelId(item.id)}>
                    {item.name}
                  </Chip>
                ))}
                {SYSTEMS.map((item) => (
                  <Chip key={item.id} active={systemId === item.id} onClick={() => setSystemId(item.id)}>
                    {item.name}
                  </Chip>
                ))}
              </div>
              <p className="mt-2 text-xs text-paper/70">فولاد پرمقاومت مقاومت را بالا می‌برد، نه سختی و دریفت را.</p>
            </Field>
            <Field label="الگوریتم">
              <div className="chip-row flex gap-2 overflow-x-auto">
                {ALGOS.map((item) => (
                  <Chip
                    key={item.id}
                    active={!race && algo === item.id}
                    onClick={() => {
                      setAlgo(item.id);
                      setRace(false);
                    }}
                  >
                    {item.fa}
                  </Chip>
                ))}
                <Chip active={race} onClick={() => setRace(true)}>
                  سنجش سه‌گانه
                </Chip>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-paper/70">
                {race ? "ژنتیک، ذرات و گرگ خاکستری با یک جمعیت اولیه و یک بذر." : algoMeta.note}
              </p>
            </Field>
            <Field label="جمعیت و نسل">
              <div className="flex flex-wrap gap-2">
                {(Object.keys(POP) as (keyof typeof POP)[]).map((id) => (
                  <Chip key={id} active={popId === id} onClick={() => setPopId(id)}>
                    {POP[id]}
                  </Chip>
                ))}
                {(Object.keys(GENS) as (keyof typeof GENS)[]).map((id) => (
                  <Chip key={`g-${id}`} active={genId === id} onClick={() => setGenId(id)}>
                    {GENS[id]} نسل
                  </Chip>
                ))}
              </div>
            </Field>
            <Field label="بذر و سرعت">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-paper/70" htmlFor="seed">
                  بذر
                </label>
                <input
                  id="seed"
                  inputMode="numeric"
                  value={seed}
                  onChange={(event) => {
                    const next = Number(event.target.value.replace(/[^\d]/g, ""));
                    if (Number.isFinite(next)) setSeed(Math.max(1, Math.min(999999, next || 1)));
                  }}
                  className="h-11 w-24 rounded-lg border border-line bg-paper text-center text-sm text-ink tabular-nums"
                />
                <Chip active={speed === "slow"} onClick={() => setSpeed("slow")}>
                  آهسته
                </Chip>
                <Chip active={speed === "norm"} onClick={() => setSpeed("norm")}>
                  عادی
                </Chip>
                <Chip active={speed === "fast"} onClick={() => setSpeed("fast")}>
                  سریع
                </Chip>
              </div>
            </Field>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8 lg:col-start-5">
          <section className="rounded-lab border border-line bg-paper p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-3xl leading-none text-ink">همگرایی</h2>
              <p className="text-xs text-ink-soft">وزن بهترین طرح شدنی، تن</p>
            </div>
            {series.length === 0 ? (
              <p className="flex h-48 items-center text-sm text-ink-soft">با شروع جست‌وجو، منحنی وزن اینجا رسم می‌شود.</p>
            ) : (
              <div className="mt-3 h-48" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--color-line)" vertical={false} />
                    <XAxis
                      dataKey="gen"
                      tick={{ fill: "var(--color-ink-soft)", fontSize: 11 }}
                      stroke="var(--color-line)"
                    />
                    <YAxis
                      width={40}
                      tick={{ fill: "var(--color-ink-soft)", fontSize: 11 }}
                      stroke="var(--color-line)"
                      domain={["auto", "auto"]}
                    />
                    <Tooltip
                      formatter={(value) => [`${Number(value).toFixed(2)} t`, "وزن"]}
                      labelFormatter={(label) => `نسل ${label}`}
                      contentStyle={{
                        background: "var(--color-paper)",
                        border: "1px solid var(--color-line)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    {series.map((id) => (
                      <Line
                        key={id}
                        type="monotone"
                        dataKey={id}
                        name={id.toUpperCase()}
                        stroke={STROKE[id]}
                        strokeWidth={2}
                        dot={false}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            {series.length > 1 ? (
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-ink-soft">
                {series.map((id) => (
                  <span key={id} className="inline-flex items-center gap-1">
                    <span className="inline-block h-2 w-4 rounded-full" style={{ background: STROKE[id] }} />
                    {ALGOS.find((item) => item.id === id)?.en}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <section className="rounded-lab border border-line bg-paper p-4">
            <h2 className="font-display text-3xl leading-none text-ink">دفترچهٔ مقاطع</h2>
            <p className="mt-1 text-xs text-ink-soft">از بام به پایه. نسبت بزرگ‌تر از ۱ یعنی نقض قید.</p>
            <div className="mt-3 divide-y divide-line">
              {[...report.stories].reverse().map((story, index) => {
                const level = report.stories.length - 1 - index;
                const over = story.driftRatio > 1 || story.beamUtil > 1 || story.extUtil > 1 || story.intUtil > 1 || story.scwb > 1;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setActive(level)}
                    aria-pressed={active === level}
                    className={`flex min-h-11 w-full items-center gap-3 py-2 text-start ${
                      active === level ? "bg-paper-deep" : ""
                    }`}
                  >
                    <span className="w-6 text-sm tabular-nums text-ink-soft">{level + 1}</span>
                    <span className="min-w-0 flex-1 text-sm text-ink">
                      {story.beam} · {story.ext}
                      {story.int ? ` · ${story.int}` : ""}
                    </span>
                    <span className={`text-sm tabular-nums ${over ? "text-copper" : "text-ink-soft"}`}>
                      {story.driftRatio.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <details className="rounded-lab border border-line bg-paper p-4">
            <summary className="text-sm font-medium text-ink">فرض‌های مدل، و حد این دمو</summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed text-pretty text-ink-soft">
              <p>
                قاب دوبعدی است. در هر طبقه یک مقطع برای همهٔ تیرها، یکی برای ستون‌های کناری و یکی برای ستون‌های میانی
                انتخاب می‌شود. متغیرها گسسته‌اند: IPE برای تیر و HEB برای ستون.
              </p>
              <p>
                سختی جانبی با روش D (موتو) و پای گیردار حساب می‌شود. برش پایه، معادل استاتیکی استاندارد ۲۸۰۰ ویرایش
                چهارم است: T = 0.08H^0.75، وزن لرزه‌ای برابر مرده به‌علاوه ۲۰٪ زنده، و کف C برابر 0.12AI. دریفت طرح
                Cd·Δe با حد ۰٫۰۲۵ یا ۰٫۰۲۰ مقایسه می‌شود.
              </p>
              <p>
                مقاومت شبیه مبحث دهم است: ترکیب‌های ۱٫۲D+۱٫۶L و ۱٫۲D+L+E، اندرکنش خمش و نیروی محوری، و کمانش حول محور
                ضعیف با K=۱ و طول طبقه. تیرها فشرده و کف‌مهارشده فرض شده‌اند. در گره‌هایی که ستون ادامه دارد، ستون قوی–تیر
                ضعیف کنترل می‌شود. مقطع ستون رو به پایین سبک‌تر نمی‌شود.
              </p>
              <p>
                هدف، کمینه‌کردن وزن فولاد است. هر طرح نشدنی با یک دیوار جریمه از طرح‌های شدنی جدا می‌شود. این صفحه مدل
                کاهش‌یافتهٔ دفاع از روش است، نه جایگزین OpenSees یا طراحی نهایی.
              </p>
            </div>
          </details>
        </div>
      </div>
    </main>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs text-paper/70">{label}</p>
      {children}
    </div>
  );
}

function Metric({ label, value, hint, hot = false }: { label: string; value: string; hint: string; hot?: boolean }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${hot ? "text-copper" : "text-ink"}`}>{value}</p>
      <p className={`mt-1 text-xs ${hot ? "text-copper" : "text-ink-soft"}`}>{hint}</p>
    </div>
  );
}
