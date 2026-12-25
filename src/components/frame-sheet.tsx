import type { DesignReport } from "@/lib/frame/model";
import type { Problem } from "@/lib/frame/problem";

function hot(value: number) {
  return value > 1.001;
}

function thick(depthMm: number) {
  return Math.max(3, Math.min(16, depthMm / 62));
}

export function FrameSheet({
  problem,
  report,
  active,
  onStory,
}: {
  problem: Problem;
  report: DesignReport;
  active: number;
  onStory: (story: number) => void;
}) {
  const stories = problem.stories;
  const bays = problem.bays;
  const padL = 36;
  const padR = 70;
  const padT = 22;
  const padB = 28;
  const width = 360;
  const storyH = 48;
  const height = padT + padB + stories * storyH;
  const innerW = width - padL - padR;
  const ground = padT + stories * storyH;
  const xs = Array.from({ length: bays + 1 }, (_, index) => padL + (innerW * index) / bays);
  const yTop = (story: number) => ground - (story + 1) * storyH;
  const shown = Math.min(active, report.stories.length - 1);
  const plate = report.stories[shown];

  return (
    <div className="relative bg-paper">
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label="نمای قاب خمشی">
        {Array.from({ length: stories + 1 }, (_, story) => (
          <line
            key={`grid-${story}`}
            x1={padL}
            x2={padL + innerW}
            y1={ground - story * storyH}
            y2={ground - story * storyH}
            stroke="var(--color-line)"
            strokeWidth={1}
          />
        ))}
        {report.stories.map((story, index) => {
          const top = yTop(index);
          const columnHot = hot(story.driftRatio);
          return (
            <g key={index}>
              {active === index ? (
                <rect x={padL} y={top} width={innerW} height={storyH} fill="var(--color-paper-deep)" />
              ) : null}
              {xs.map((x, column) => {
                const exterior = column === 0 || column === bays;
                const util = exterior ? story.extUtil : story.intUtil;
                return (
                  <line
                    key={column}
                    x1={x}
                    x2={x}
                    y1={top + storyH}
                    y2={top}
                    stroke={hot(util) || columnHot ? "var(--color-copper)" : "var(--color-steel)"}
                    strokeWidth={thick(exterior ? story.extH : story.intH || story.extH)}
                    className="member"
                  />
                );
              })}
              <line
                x1={xs[0]}
                x2={xs[bays]}
                y1={top}
                y2={top}
                stroke={hot(story.beamUtil) || hot(story.scwb) ? "var(--color-copper)" : "var(--color-ink)"}
                strokeWidth={thick(story.beamH)}
                className="member"
              />
              {xs.map((x) => (
                <circle
                  key={`joint-${x}`}
                  cx={x}
                  cy={top}
                  r={3.2}
                  fill={hot(story.scwb) || hot(story.beamUtil) ? "var(--color-copper)" : "var(--color-ink)"}
                />
              ))}
              <rect x={padL + innerW + 16} y={top + storyH / 2} width={34} height={4} fill="var(--color-line)" />
              <rect
                x={padL + innerW + 16}
                y={top + storyH / 2}
                width={Math.min(34, (34 * Math.min(story.driftRatio, 1.3)) / 1.3)}
                height={4}
                fill={story.driftRatio > 1 ? "var(--color-copper)" : "var(--color-steel)"}
              />
              <text
                x={padL - 8}
                y={top + storyH / 2}
                textAnchor="end"
                dominantBaseline="middle"
                fill="var(--color-ink)"
                fontSize={12}
                fontFamily="Vazirmatn, sans-serif"
              >
                {index + 1}
              </text>
              <rect
                x={padL}
                y={top}
                width={innerW}
                height={storyH}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => onStory(index)}
              />
            </g>
          );
        })}
        <line x1={padL - 8} x2={padL + innerW + 8} y1={ground} y2={ground} stroke="var(--color-ink)" strokeWidth={1.5} />
        {Array.from({ length: 16 }, (_, index) => {
          const x = padL - 2 + index * 16;
          return <line key={index} x1={x} y1={ground} x2={x - 6} y2={ground + 8} stroke="var(--color-ink)" strokeWidth={1} />;
        })}
        <text x={padL + innerW + 16} y={14} fill="var(--color-steel)" fontSize={11} fontFamily="Vazirmatn, sans-serif">
          دریفت
        </text>
      </svg>
      <div className="pointer-events-none absolute top-3 start-3 rounded-lg border border-line bg-paper px-3 py-2">
        <p className="text-xs text-ink-soft">طبقه {shown + 1}</p>
        <p className="mt-1 text-sm font-medium text-ink">
          {plate.beam} · {plate.ext}
          {plate.int ? ` · ${plate.int}` : ""}
        </p>
      </div>
    </div>
  );
}
