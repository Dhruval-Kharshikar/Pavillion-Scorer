import { useId, useMemo, useRef, useState } from 'react';
import { CricketMatch } from '../types/cricket';
import {
  formatOvers,
  formatScore,
  getInningsWormData,
  WormPoint,
  WormWicket,
} from '../utils/scoringEngine';

interface WormGraphProps {
  match: CricketMatch;
}

const SVG_W = 540;
const SVG_H = 248;
const PAD_L = 42;
const PAD_R = 16;
const PAD_T = 18;
const PAD_B = 34;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

function computeNiceAxis(maxValue: number): { maxY: number; ticks: number[] } {
  const safeMax = Math.max(12, maxValue);
  const rawStep = safeMax / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceStep = magnitude;
  if (normalized <= 1) niceStep = 1 * magnitude;
  else if (normalized <= 2) niceStep = 2 * magnitude;
  else if (normalized <= 2.5) niceStep = 2.5 * magnitude;
  else if (normalized <= 5) niceStep = 5 * magnitude;
  else niceStep = 10 * magnitude;

  const step = Math.max(5, Math.ceil(niceStep / 5) * 5);
  const maxY = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= maxY; v += step) {
    ticks.push(v);
  }
  return { maxY, ticks };
}

function getOverTicks(maxOvers: number): number[] {
  let step = 1;
  if (maxOvers > 35) step = 10;
  else if (maxOvers > 20) step = 5;
  else if (maxOvers > 10) step = 4;
  else if (maxOvers > 6) step = 2;

  const ticks: number[] = [0];
  for (let o = step; o < maxOvers; o += step) {
    ticks.push(o);
  }
  if (ticks[ticks.length - 1] !== maxOvers) {
    ticks.push(maxOvers);
  }
  return ticks;
}

function getPointAtOver(points: WormPoint[], targetOverFloat: number): WormPoint | null {
  if (points.length === 0) return null;
  const lastPoint = points[points.length - 1];
  if (targetOverFloat > lastPoint.overFloat + 0.0001) {
    return null;
  }
  let chosen = points[0];
  for (const pt of points) {
    if (pt.overFloat <= targetOverFloat + 0.0001) {
      chosen = pt;
    } else {
      break;
    }
  }
  return chosen;
}

interface HoveredWicketInfo {
  team: 1 | 2;
  teamName: string;
  wicket: WormWicket;
}

export function WormGraph({ match }: WormGraphProps) {
  const chartId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverOverFloat, setHoverOverFloat] = useState<number | null>(null);
  const [hoveredWicket, setHoveredWicket] = useState<HoveredWicketInfo | null>(null);

  const inn1Worm = useMemo(() => getInningsWormData(match.innings1), [match.innings1]);
  const inn2Worm = useMemo(
    () => (match.innings2 ? getInningsWormData(match.innings2) : null),
    [match.innings2]
  );

  const maxOvers = useMemo(() => {
    const inn1Overs = Math.ceil(inn1Worm.totalLegalBalls / 6);
    const inn2Overs = inn2Worm ? Math.ceil(inn2Worm.totalLegalBalls / 6) : 0;
    return Math.max(1, match.oversLimit, inn1Overs, inn2Overs);
  }, [match.oversLimit, inn1Worm.totalLegalBalls, inn2Worm]);

  const peakRuns = Math.max(
    inn1Worm.totalRuns,
    inn2Worm ? inn2Worm.totalRuns : 0,
    10
  );
  const { maxY, ticks: yTicks } = useMemo(() => computeNiceAxis(peakRuns), [peakRuns]);
  const xTicks = useMemo(() => getOverTicks(maxOvers), [maxOvers]);

  const toX = (overFloat: number) => PAD_L + (overFloat / maxOvers) * PLOT_W;
  const toY = (runs: number) => PAD_T + PLOT_H - (runs / maxY) * PLOT_H;

  const buildPolyline = (points: WormPoint[]) =>
    points.map((p) => `${toX(p.overFloat).toFixed(2)},${toY(p.runs).toFixed(2)}`).join(' ');

  const buildAreaPath = (points: WormPoint[]) => {
    if (points.length <= 1) return '';
    const linePart = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.overFloat).toFixed(2)} ${toY(p.runs).toFixed(2)}`)
      .join(' ');
    const firstX = toX(points[0].overFloat).toFixed(2);
    const lastX = toX(points[points.length - 1].overFloat).toFixed(2);
    const baseY = (PAD_T + PLOT_H).toFixed(2);
    return `${linePart} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const inn1Line = useMemo(() => buildPolyline(inn1Worm.points), [inn1Worm.points, maxOvers, maxY]);
  const inn1Area = useMemo(() => buildAreaPath(inn1Worm.points), [inn1Worm.points, maxOvers, maxY]);
  const inn2Line = useMemo(
    () => (inn2Worm ? buildPolyline(inn2Worm.points) : ''),
    [inn2Worm, maxOvers, maxY]
  );
  const inn2Area = useMemo(
    () => (inn2Worm ? buildAreaPath(inn2Worm.points) : ''),
    [inn2Worm, maxOvers, maxY]
  );

  const hasAnyBalls =
    match.innings1.balls.length > 0 || (match.innings2 ? match.innings2.balls.length > 0 : false);

  const handlePointerInteract = (clientX: number, clientY: number) => {
    if (!svgRef.current || !hasAnyBalls) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((clientY - rect.top) / rect.height) * SVG_H;

    const clampedX = Math.max(PAD_L, Math.min(PAD_L + PLOT_W, svgX));
    const overFloat = ((clampedX - PAD_L) / PLOT_W) * maxOvers;
    const snappedOver = Math.round(overFloat * 6) / 6;

    // Detect closest wicket marker within 14 SVG units
    let closestWicket: HoveredWicketInfo | null = null;
    let closestDist = 14;

    for (const w of inn1Worm.wickets) {
      const dx = toX(w.overFloat) - svgX;
      const dy = toY(w.runs) - svgY;
      const dist = Math.hypot(dx, dy);
      if (dist < closestDist) {
        closestDist = dist;
        closestWicket = { team: 1, teamName: inn1Worm.teamName, wicket: w };
      }
    }

    if (inn2Worm) {
      for (const w of inn2Worm.wickets) {
        const dx = toX(w.overFloat) - svgX;
        const dy = toY(w.runs) - svgY;
        const dist = Math.hypot(dx, dy);
        if (dist < closestDist) {
          closestDist = dist;
          closestWicket = { team: 2, teamName: inn2Worm.teamName, wicket: w };
        }
      }
    }

    setHoveredWicket(closestWicket);
    setHoverOverFloat(closestWicket ? closestWicket.wicket.overFloat : snappedOver);
  };

  const clearHover = () => {
    setHoverOverFloat(null);
    setHoveredWicket(null);
  };

  const inspectedOverFloat = hoverOverFloat;
  const inspectedInn1Point =
    inspectedOverFloat !== null ? getPointAtOver(inn1Worm.points, inspectedOverFloat) : null;
  const inspectedInn2Point =
    inspectedOverFloat !== null && inn2Worm
      ? getPointAtOver(inn2Worm.points, inspectedOverFloat)
      : null;

  const inspectedOverDisplay =
    inspectedOverFloat !== null
      ? formatOvers(Math.min(maxOvers * 6, Math.round(inspectedOverFloat * 6)))
      : null;

  const team1Short =
    match.innings1.battingTeam === match.teamAName
      ? match.teamAShort || match.innings1.battingTeam
      : match.innings1.battingTeam === match.teamBName
        ? match.teamBShort || match.innings1.battingTeam
        : match.innings1.battingTeam;

  const team2Short = match.innings2
    ? match.innings2.battingTeam === match.teamAName
      ? match.teamAShort || match.innings2.battingTeam
      : match.innings2.battingTeam === match.teamBName
        ? match.teamBShort || match.innings2.battingTeam
        : match.innings2.battingTeam
    : '';

  return (
    <section
      aria-label="Run Worm Comparison Chart"
      className="w-full bg-white dark:bg-[#0B152C] border-t md:border-t-0 border-b border-x-0 border-slate-200 dark:border-slate-800 rounded-none overflow-hidden shadow-sm md:shadow-none"
    >
      {/* Section Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-sky-200/80 dark:bg-sky-600 border-b border-sky-300/90 dark:border-sky-400/60 text-slate-900 dark:text-white flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Worm Graph
        </h3>
        <span className="text-xs font-mono text-slate-700 dark:text-sky-100 tabular-nums whitespace-nowrap">
          {match.oversLimit} Ov · {match.innings2 ? '2 Innings' : '1st Innings'}
        </span>
      </div>

      {/* Team Legend & Interactive Scrub Readout */}
      <div className="px-4 sm:px-6 py-3 bg-slate-50/80 dark:bg-[#070E20] border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <div className="inline-flex items-center gap-2">
            <span className="inline-block w-4 h-[3px] rounded-full bg-blue-600 dark:bg-sky-400 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-white">
              {match.innings1.battingTeam}
            </span>
            <span className="font-mono font-semibold text-blue-700 dark:text-sky-300 tabular-nums">
              {formatScore(match.innings1.runs, match.innings1.wickets)} ({formatOvers(match.innings1.legalBalls)})
            </span>
          </div>

          {match.innings2 && (
            <div className="inline-flex items-center gap-2">
              <span className="inline-block w-4 h-[3px] rounded-full bg-orange-600 dark:bg-orange-400 shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-white">
                {match.innings2.battingTeam}
              </span>
              <span className="font-mono font-semibold text-orange-700 dark:text-orange-300 tabular-nums">
                {formatScore(match.innings2.runs, match.innings2.wickets)} ({formatOvers(match.innings2.legalBalls)})
              </span>
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center justify-center w-3 h-3 rounded-full bg-red-600 ring-2 ring-white dark:ring-[#070E20] shrink-0" />
          <span>Wicket</span>
        </div>
      </div>

      {/* Live Inspection Readout Bar (fixed height to prevent layout shift) */}
      <div className="px-4 sm:px-6 pt-3 pb-1 min-h-[34px] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        {inspectedOverDisplay !== null ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[11px] sm:text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              Over {inspectedOverDisplay}
            </span>
            {inspectedInn1Point && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="text-blue-700 dark:text-sky-300 font-semibold">
                  {team1Short} {formatScore(inspectedInn1Point.runs, inspectedInn1Point.wickets)}
                </span>
              </>
            )}
            {inspectedInn2Point && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="text-orange-700 dark:text-orange-300 font-semibold">
                  {team2Short} {formatScore(inspectedInn2Point.runs, inspectedInn2Point.wickets)}
                </span>
              </>
            )}
            {hoveredWicket && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="font-sans font-semibold text-red-600 dark:text-red-400">
                  W{hoveredWicket.wicket.wicketNumber}: {hoveredWicket.wicket.batterName} ({formatScore(hoveredWicket.wicket.runs, hoveredWicket.wicket.wicketNumber)}, {hoveredWicket.wicket.dismissalText})
                </span>
              </>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {hasAnyBalls
              ? 'Hover or drag across the chart to compare runs and inspect wickets by over.'
              : 'Cumulative runs and wickets will plot here as deliveries are bowled.'}
          </p>
        )}
      </div>

      {/* SVG Worm Chart */}
      <div className="px-2 sm:px-5 pb-4 pt-1">
        <div className="relative w-full">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto select-none touch-pan-y cursor-crosshair overflow-visible"
            role="img"
            aria-label="Worm graph comparing cumulative runs against overs with wickets marked"
            onPointerMove={(e) => handlePointerInteract(e.clientX, e.clientY)}
            onPointerDown={(e) => handlePointerInteract(e.clientX, e.clientY)}
            onPointerLeave={clearHover}
          >
            <defs>
              <linearGradient id={`${chartId}-team1`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id={`${chartId}-team2`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EA580C" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#EA580C" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal Y-axis Gridlines & Labels */}
            {yTicks.map((tickVal) => {
              const y = toY(tickVal);
              const isBaseline = tickVal === 0;
              return (
                <g key={`y-${tickVal}`}>
                  <line
                    x1={PAD_L}
                    y1={y}
                    x2={PAD_L + PLOT_W}
                    y2={y}
                    className={
                      isBaseline
                        ? 'stroke-slate-300 dark:stroke-slate-700'
                        : 'stroke-slate-200/80 dark:stroke-slate-800'
                    }
                    strokeWidth={isBaseline ? 1.2 : 1}
                    strokeDasharray={isBaseline ? undefined : '3 3'}
                  />
                  <text
                    x={PAD_L - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px] tabular-nums"
                  >
                    {tickVal}
                  </text>
                </g>
              );
            })}

            {/* Vertical X-axis Gridlines & Over Labels */}
            {xTicks.map((overTick) => {
              const x = toX(overTick);
              return (
                <g key={`x-${overTick}`}>
                  <line
                    x1={x}
                    y1={PAD_T}
                    x2={x}
                    y2={PAD_T + PLOT_H}
                    className="stroke-slate-200/70 dark:stroke-slate-800/80"
                    strokeWidth={1}
                  />
                  <text
                    x={x}
                    y={PAD_T + PLOT_H + 17}
                    textAnchor={overTick === 0 ? 'start' : overTick === maxOvers ? 'end' : 'middle'}
                    className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px] tabular-nums"
                  >
                    {overTick}
                  </text>
                </g>
              );
            })}

            {/* X-axis Caption */}
            <text
              x={PAD_L + PLOT_W / 2}
              y={SVG_H - 3}
              textAnchor="middle"
              className="fill-slate-400 dark:fill-slate-500 font-sans text-[10px] font-medium"
            >
              Overs
            </text>

            {/* Team 1 Area + Worm Line */}
            {inn1Worm.points.length > 1 && (
              <>
                <path d={inn1Area} fill={`url(#${chartId}-team1)`} />
                <polyline
                  fill="none"
                  points={inn1Line}
                  className="stroke-blue-600 dark:stroke-sky-400"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Team 2 Area + Worm Line */}
            {inn2Worm && inn2Worm.points.length > 1 && (
              <>
                <path d={inn2Area} fill={`url(#${chartId}-team2)`} />
                <polyline
                  fill="none"
                  points={inn2Line}
                  className="stroke-orange-600 dark:stroke-orange-400"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Team 1 Wicket Markers */}
            {inn1Worm.wickets.map((w) => {
              const isHighlighted =
                hoveredWicket?.team === 1 && hoveredWicket.wicket.wicketNumber === w.wicketNumber;
              return (
                <g
                  key={`w1-${w.wicketNumber}`}
                  transform={`translate(${toX(w.overFloat).toFixed(2)}, ${toY(w.runs).toFixed(2)})`}
                >
                  <circle
                    r={isHighlighted ? 6.5 : 4.6}
                    className="fill-red-600 stroke-blue-600 dark:stroke-sky-300"
                    strokeWidth={2}
                  />
                  <circle
                    r={isHighlighted ? 2.4 : 1.7}
                    className="fill-white"
                  />
                </g>
              );
            })}

            {/* Team 2 Wicket Markers */}
            {inn2Worm?.wickets.map((w) => {
              const isHighlighted =
                hoveredWicket?.team === 2 && hoveredWicket.wicket.wicketNumber === w.wicketNumber;
              return (
                <g
                  key={`w2-${w.wicketNumber}`}
                  transform={`translate(${toX(w.overFloat).toFixed(2)}, ${toY(w.runs).toFixed(2)})`}
                >
                  <circle
                    r={isHighlighted ? 6.5 : 4.6}
                    className="fill-red-600 stroke-orange-600 dark:stroke-orange-300"
                    strokeWidth={2}
                  />
                  <circle
                    r={isHighlighted ? 2.4 : 1.7}
                    className="fill-white"
                  />
                </g>
              );
            })}

            {/* Interactive Crosshair & Active Scrub Dots */}
            {inspectedOverFloat !== null && (
              <g pointerEvents="none">
                <line
                  x1={toX(inspectedOverFloat)}
                  y1={PAD_T}
                  x2={toX(inspectedOverFloat)}
                  y2={PAD_T + PLOT_H}
                  className="stroke-slate-400 dark:stroke-slate-500"
                  strokeWidth={1.1}
                  strokeDasharray="3 3"
                />
                {inspectedInn1Point && (
                  <circle
                    cx={toX(inspectedInn1Point.overFloat)}
                    cy={toY(inspectedInn1Point.runs)}
                    r={4.2}
                    className="fill-blue-600 dark:fill-sky-400 stroke-white dark:stroke-[#0B152C]"
                    strokeWidth={1.8}
                  />
                )}
                {inspectedInn2Point && (
                  <circle
                    cx={toX(inspectedInn2Point.overFloat)}
                    cy={toY(inspectedInn2Point.runs)}
                    r={4.2}
                    className="fill-orange-600 dark:fill-orange-400 stroke-white dark:stroke-[#0B152C]"
                    strokeWidth={1.8}
                  />
                )}
              </g>
            )}

            {/* Empty State Overlay Inside Chart Plot */}
            {!hasAnyBalls && (
              <text
                x={PAD_L + PLOT_W / 2}
                y={PAD_T + PLOT_H / 2}
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 font-sans text-xs"
              >
                No deliveries bowled yet
              </text>
            )}
          </svg>
        </div>
      </div>
    </section>
  );
}
