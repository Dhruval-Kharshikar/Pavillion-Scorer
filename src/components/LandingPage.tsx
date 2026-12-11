import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  History,
  LogIn,
  PlusCircle,
  Radio,
  RotateCcw,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CricketMatch } from '../types/cricket';
import { MatchCardList } from './MatchCardList';

interface LandingPageProps {
  liveMatches: CricketMatch[];
  onStartMatch: () => void;
  onContinueMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch?: (matchId: string) => void;
  onShareMatch?: (match: CricketMatch) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

type ShotOutcome = '0' | '1' | '2' | '3' | '4' | '6' | 'W';
type PreviewRoute = 'summary' | 'scorecard' | 'insights';

const AUTO_SEQUENCE: ShotOutcome[] = ['4', '2', '1', '0', '6', 'W'];

const PROBLEM_SOLUTION_ITEMS = [
  {
    problemTitle: 'Smudged paper books & broken math',
    problemDesc:
      'Extras, strike rates, and partial overs get miscalculated mid-over while paper sheets disappear after the weekend.',
    solutionTitle: 'Automated ball-by-ball engine',
    solutionDesc:
      'Every legal delivery, wide, no-ball, bye, leg-bye, and wicket updates batter SR, bowler economy, overs, and targets instantly.',
  },
  {
    problemTitle: 'One wrong tap ruins the over',
    problemDesc:
      'Rigid scoring apps lock innings or force manual resets whenever the wrong batter or extra gets tapped under pressure.',
    solutionTitle: '1-tap Undo, Strike Swap & Live Edits',
    solutionDesc:
      'Rewind any delivery cleanly, swap striker and non-striker in one tap, or rename players mid-innings without breaking logs.',
  },
  {
    problemTitle: 'Endless "What is the score?" texts',
    problemDesc:
      'Teammates on the boundary and players off the ground keep interrupting the scorer for over-by-over updates.',
    solutionTitle: 'Zero-login Live Spectator Links',
    solutionDesc:
      'Share a read-only live match URL so supporters follow live over progress and scorecards from their own phone in real time.',
  },
  {
    problemTitle: 'Forgotten head-to-head bragging rights',
    problemDesc:
      'Local rivalries vanish across scattered screenshots, leaving clubs guessing who actually leads the series.',
    solutionTitle: 'Dedicated Team Rivalries Archive',
    solutionDesc:
      'Link recurring teams once and automatically track head-to-head wins, total runs, wickets, and instant rematch setups.',
  },
];

interface DeliveryAnimationSpec {
  duration: number;
  x: number[];
  y: number[];
  scale: number[];
  times: number[];
  batRotate: number[];
  batTimes: number[];
  shotPath: string;
  trailColor: string;
  stopPoint?: { x: number; y: number };
  bouncePoint?: { x: number; y: number; delay: number };
  boundaryHit?: { x: number; y: number; delay: number };
}

// True circular ground centered at (180, 120):
// Boundary rope r = 102 | 30-yard powerplay circle r = 54 | Compact pitch x = 149..211, y = 113..127
// Left stumps x = 154 | Bat contact x = 198 | Right stumps x = 206
const DELIVERY_SPECS: Record<ShotOutcome, DeliveryAnimationSpec> = {
  '0': {
    duration: 1.15,
    x: [154, 182, 198, 191, 185],
    y: [120, 121, 120, 121, 121],
    scale: [0.92, 0.98, 0.96, 0.95, 0.92],
    times: [0, 0.24, 0.42, 0.72, 1],
    batRotate: [0, -10, 18, 8, 0],
    batTimes: [0, 0.28, 0.44, 0.68, 0.95],
    shotPath: 'M 198 120 Q 192 121 185 121',
    trailColor: 'stroke-slate-300/80 dark:stroke-slate-300/70',
    stopPoint: { x: 185, y: 121 },
  },
  '1': {
    duration: 1.4,
    x: [154, 182, 198, 174, 158, 148],
    y: [120, 121, 120, 96, 79, 69],
    scale: [0.92, 0.98, 0.96, 1.04, 0.98, 0.92],
    times: [0, 0.2, 0.34, 0.58, 0.82, 1],
    batRotate: [0, -16, 40, 18, 0],
    batTimes: [0, 0.22, 0.36, 0.62, 0.9],
    shotPath: 'M 198 120 Q 174 94 148 69',
    trailColor: 'stroke-sky-300/85',
    stopPoint: { x: 148, y: 69 }, // d = 60.2 (just outside r=54 30-yard circle)
  },
  '2': {
    duration: 1.6,
    x: [154, 182, 198, 162, 130, 112],
    y: [120, 121, 120, 148, 174, 187],
    scale: [0.92, 0.98, 0.96, 1.08, 0.98, 0.92],
    times: [0, 0.18, 0.3, 0.56, 0.82, 1],
    batRotate: [0, -22, 52, 22, 0],
    batTimes: [0, 0.2, 0.32, 0.58, 0.88],
    shotPath: 'M 198 120 Q 158 152 112 187',
    trailColor: 'stroke-emerald-200/90',
    stopPoint: { x: 112, y: 187 }, // d = 95.5 (just in front of r=102 boundary)
  },
  '3': {
    duration: 1.68,
    x: [154, 182, 198, 156, 118, 96],
    y: [120, 121, 120, 98, 80, 70],
    scale: [0.92, 0.98, 0.96, 1.1, 0.98, 0.92],
    times: [0, 0.17, 0.29, 0.54, 0.82, 1],
    batRotate: [0, -24, 56, 24, 0],
    batTimes: [0, 0.19, 0.31, 0.56, 0.86],
    shotPath: 'M 198 120 Q 148 94 96 70',
    trailColor: 'stroke-teal-200/90',
    stopPoint: { x: 96, y: 70 }, // d = 97.8 (inches in front of r=102 boundary)
  },
  '4': {
    duration: 1.55,
    x: [154, 182, 198, 166, 132, 118, 106],
    y: [120, 121, 120, 86, 68, 57, 49],
    scale: [0.92, 0.98, 0.96, 1.24, 0.9, 1.08, 0.95],
    times: [0, 0.18, 0.31, 0.49, 0.65, 0.83, 1],
    batRotate: [0, -28, 66, 28, 0],
    batTimes: [0, 0.2, 0.33, 0.58, 0.86],
    shotPath: 'M 198 120 Q 164 82 132 68 Q 118 56 106 49',
    trailColor: 'stroke-amber-300/95',
    bouncePoint: { x: 132, y: 68, delay: 0.99 }, // crisp one bounce in outfield before rope
    boundaryHit: { x: 106, y: 49, delay: 1.5 }, // d = 102.5 (hits circular boundary rope)
  },
  '6': {
    duration: 1.55,
    x: [154, 182, 198, 144, 104, 72],
    y: [120, 121, 120, 132, 152, 168],
    scale: [0.92, 0.98, 0.96, 1.58, 1.32, 0.86],
    times: [0, 0.18, 0.31, 0.58, 0.82, 1],
    batRotate: [0, -34, 78, 34, 0],
    batTimes: [0, 0.2, 0.33, 0.58, 0.88],
    shotPath: 'M 198 120 Q 134 114 72 168',
    trailColor: 'stroke-amber-400',
    boundaryHit: { x: 89, y: 160, delay: 1.28 }, // clears boundary rope cleanly
  },
  'W': {
    duration: 1.15,
    x: [154, 182, 198, 206, 217, 222],
    y: [120, 121, 120, 120, 114, 113],
    scale: [0.92, 0.98, 0.96, 0.96, 0.92, 0.88],
    times: [0, 0.24, 0.4, 0.48, 0.78, 1],
    batRotate: [0, -20, 32, 10, 0],
    batTimes: [0, 0.26, 0.48, 0.72, 0.95],
    shotPath: 'M 154 120 Q 182 122 206 120',
    trailColor: 'stroke-red-400/90',
  },
};

function formatPreviewOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

function calcPreviewRunRate(runs: number, legalBalls: number): string {
  if (legalBalls === 0) return '0.00';
  return ((runs * 6) / legalBalls).toFixed(2);
}

export function LandingPage({
  liveMatches,
  onStartMatch,
  onContinueMatch,
  onDeleteMatch,
  onShareMatch,
  onOpenAuth,
}: LandingPageProps) {
  const prefersReducedMotion = useReducedMotion();

  // Interactive Hero Cricket Pitch & Live Scoring Simulator State
  const [runs, setRuns] = useState(142);
  const [wickets, setWickets] = useState(3);
  const [balls, setBalls] = useState(100); // 16.4 overs
  const [recentBalls, setRecentBalls] = useState<ShotOutcome[]>(['1', '4', '0', '2']);
  const [lastShot, setLastShot] = useState<ShotOutcome>('4');
  const [shotSequenceId, setShotSequenceId] = useState(1);
  const [userInteracted, setUserInteracted] = useState(false);

  // Interactive Bento Card Route Preview State
  const [previewRoute, setPreviewRoute] = useState<PreviewRoute>('summary');

  const triggerDelivery = (outcome: ShotOutcome, isAuto = false) => {
    if (!isAuto) {
      setUserInteracted(true);
    }
    setLastShot(outcome);
    setShotSequenceId((prev) => prev + 1);

    setRuns((prev) => {
      if (outcome === '1') return prev + 1;
      if (outcome === '2') return prev + 2;
      if (outcome === '3') return prev + 3;
      if (outcome === '4') return prev + 4;
      if (outcome === '6') return prev + 6;
      return prev;
    });

    if (outcome === 'W') {
      setWickets((prev) => (prev >= 9 ? 0 : prev + 1));
    }

    setBalls((prev) => (prev >= 119 ? 96 : prev + 1));
    setRecentBalls((prev) => [...prev.slice(-5), outcome]);
  };

  const resetDemo = () => {
    setUserInteracted(true);
    setRuns(142);
    setWickets(3);
    setBalls(100);
    setRecentBalls(['1', '4', '0', '2']);
    setLastShot('4');
    setShotSequenceId((prev) => prev + 1);
  };

  // Gentle automated cricket showcase until visitor interacts
  useEffect(() => {
    if (prefersReducedMotion || userInteracted) return;
    let step = 0;
    const timer = window.setInterval(() => {
      const nextOutcome = AUTO_SEQUENCE[step % AUTO_SEQUENCE.length];
      step += 1;
      triggerDelivery(nextOutcome, true);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, userInteracted]);

  const spec = DELIVERY_SPECS[lastShot];
  const contactDelay = spec.duration * spec.times[2];
  const bowledImpactDelay = spec.duration * 0.47;

  const outcomeBanner =
    lastShot === '6'
      ? 'MAXIMUM · CLEARS THE BOUNDARY ROPE (+6)'
      : lastShot === '4'
        ? 'BOUNDARY · ONE BOUNCE TO THE ROPE (+4)'
        : lastShot === '3'
          ? 'THREE · STOPS INCHES INSIDE THE BOUNDARY (+3)'
          : lastShot === '2'
            ? 'TWO · STOPS JUST IN FRONT OF BOUNDARY (+2)'
            : lastShot === '1'
              ? 'SINGLE · STOPS JUST OUTSIDE 30-YARD CIRCLE (+1)'
              : lastShot === 'W'
                ? 'BOWLED · RIGHT STUMPS SHATTERED (W)'
                : 'DOT BALL · STOPS ON THE PITCH (0)';

  return (
    <div className="w-full overflow-hidden">
      {/* 1. HERO SECTION: Cricket Pitch Animation + Direct Value Proposition */}
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 pt-6 sm:pt-10 pb-10 sm:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-stretch">
          {/* Hero Left: Story & Primary Actions */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-center space-y-5"
          >
            <h1 className="font-display text-[clamp(2.2rem,4.1vw,3.6rem)] font-extrabold tracking-tight text-[#0A1D3D] dark:text-white leading-[1.08] text-balance">
              Score every ball like a{' '}
              <span className="text-blue-600 dark:text-sky-400">broadcast booth</span>.
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Pavilion Scorer replaces crumpled paper books and broken chat threads with live ball-by-ball scoring, one-tap undo, read-only spectator sharing, TV-style match summaries, and automatic team rivalries.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartMatch}
                className="min-h-[44px] px-6 py-2.5 bg-amber-500 hover:bg-amber-600 dark:bg-amber-400 dark:hover:bg-amber-300 text-slate-950 font-bold text-sm rounded-xl shadow-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <PlusCircle className="w-4 h-4 shrink-0 text-slate-950" />
                <span>Start Free Match</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[44px] px-5 py-2.5 bg-white dark:bg-[#0B1838] hover:bg-blue-50 dark:hover:bg-[#112452] text-[#0A1D3D] dark:text-white border border-slate-300 dark:border-blue-800/80 font-semibold text-sm rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Sign in to Sync Cloud</span>
              </button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>No account required to score locally</span>
              <span aria-hidden="true">·</span>
              <span>Free Google cloud backup</span>
              <span aria-hidden="true">·</span>
              <span>T10, T20, ODI &amp; Custom Overs</span>
            </div>
          </motion.div>

          {/* Hero Right: Interactive Circular Cricket Ground & Live Delivery Simulator */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex"
          >
            <div className="w-full bg-white dark:bg-[#0A1735] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl overflow-hidden shadow-lg flex flex-col justify-between">
              {/* Top Interactive Broadcast Bar */}
              <div className="px-4 py-3 sm:px-5 bg-blue-600 dark:bg-blue-700 text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-bold truncate">
                    Royal Strikers v Metro XI
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 text-[10px] font-bold rounded-md bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)] border border-emerald-300 shrink-0">
                  Live Demo
                </span>
              </div>

              {/* Animated Circular Cricket Ground SVG Stage */}
              <div className="relative bg-gradient-to-b from-emerald-900 via-emerald-800 to-emerald-950 dark:from-[#061A17] dark:via-[#082620] dark:to-[#051412] px-3 sm:px-5 pt-3 pb-3 border-b border-slate-200 dark:border-blue-900/50">
                <svg
                  viewBox="0 0 360 240"
                  className="w-full h-52 sm:h-60 select-none overflow-visible"
                  role="img"
                  aria-label="Circular cricket ground with 30-yard powerplay circle, center pitch, bat on the right stump, and animated ball delivery"
                >
                  {/* Stadium Outer Turf Apron */}
                  <circle
                    cx="180"
                    cy="120"
                    r="114"
                    className="fill-emerald-950/55 stroke-emerald-700/40"
                    strokeWidth="1.2"
                  />

                  {/* Concentric Mowed Circular Outfield Grass Rings */}
                  <circle cx="180" cy="120" r="102" className="fill-emerald-600 dark:fill-emerald-800" />
                  <circle cx="180" cy="120" r="84" className="fill-emerald-500/45 dark:fill-emerald-700/45" />
                  <circle cx="180" cy="120" r="68" className="fill-emerald-600/75 dark:fill-emerald-800/75" />
                  <circle cx="180" cy="120" r="54" className="fill-emerald-500/45 dark:fill-emerald-700/45" />

                  {/* Circular Boundary Rope */}
                  <circle
                    cx="180"
                    cy="120"
                    r="102"
                    fill="none"
                    className="stroke-white/95 dark:stroke-emerald-100/90"
                    strokeWidth="2.4"
                  />

                  {/* 30-Yard Powerplay Circle */}
                  <circle
                    cx="180"
                    cy="120"
                    r="54"
                    fill="none"
                    className="stroke-white/80 dark:stroke-emerald-200/75"
                    strokeWidth="1.4"
                    strokeDasharray="4 4"
                  />

                  {/* Compact Center 22-Yard Pitch */}
                  <rect
                    x="149"
                    y="113"
                    width="62"
                    height="14"
                    rx="2.5"
                    className="fill-amber-200 dark:fill-amber-800/90 stroke-amber-300/90 dark:stroke-amber-600/70"
                    strokeWidth="1"
                  />

                  {/* Popping & Bowling Crease Lines */}
                  <line x1="158" y1="113" x2="158" y2="127" className="stroke-white/95" strokeWidth="1.1" />
                  <line x1="202" y1="113" x2="202" y2="127" className="stroke-white/95" strokeWidth="1.1" />

                  {/* Left Stumps (Bowler's End) */}
                  <g className="stroke-amber-900 dark:stroke-amber-300" strokeWidth="1.25" strokeLinecap="round">
                    <line x1="152" y1="116.5" x2="152" y2="123.5" />
                    <line x1="154" y1="116.5" x2="154" y2="123.5" />
                    <line x1="156" y1="116.5" x2="156" y2="123.5" />
                  </g>

                  {/* Right Stumps (Striker's End - Shatter on Bowled Wicket!) */}
                  <g transform="translate(206.5, 124)">
                    <motion.g
                      key={`stumps-${shotSequenceId}`}
                      animate={
                        lastShot === 'W'
                          ? { rotate: [0, 0, -24, 16, 20], x: [0, 0, 2, 3, 3] }
                          : { rotate: 0, x: 0 }
                      }
                      transition={{
                        duration: prefersReducedMotion ? 0.01 : 0.45,
                        delay: prefersReducedMotion ? 0 : bowledImpactDelay,
                        times: [0, 0.1, 0.4, 0.75, 1],
                      }}
                      style={{ transformOrigin: '0px 0px' }}
                      className={
                        lastShot === 'W'
                          ? 'stroke-red-500 dark:stroke-red-400'
                          : 'stroke-amber-900 dark:stroke-amber-300'
                      }
                      strokeWidth="1.35"
                      strokeLinecap="round"
                    >
                      <line x1="-2" y1="-8.5" x2="-2" y2="0" />
                      <line x1="0" y1="-8.5" x2="0" y2="0" />
                      <line x1="2" y1="-8.5" x2="2" y2="0" />
                      {/* Bails flying off on bowled wicket */}
                      <motion.line
                        x1="-2.5"
                        y1="-9"
                        x2="2.5"
                        y2="-9"
                        animate={
                          lastShot === 'W'
                            ? { y: [0, -11, -7], x: [0, 7, 13], rotate: [0, 45, 95], opacity: [1, 1, 0] }
                            : { y: 0, x: 0, rotate: 0, opacity: 1 }
                        }
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.55,
                          delay: prefersReducedMotion ? 0 : bowledImpactDelay,
                        }}
                        style={{ transformOrigin: '0px -9px' }}
                        className="stroke-amber-400 dark:stroke-amber-200"
                        strokeWidth="1.5"
                      />
                    </motion.g>
                  </g>

                  {/* Cricket Bat Positioned at the Right Stump */}
                  <g transform="translate(200, 106)">
                    <motion.g
                      key={`bat-${shotSequenceId}`}
                      initial={{ rotate: 0 }}
                      animate={{ rotate: spec.batRotate }}
                      transition={{
                        duration: prefersReducedMotion ? 0.01 : spec.duration,
                        times: spec.batTimes,
                        ease: 'easeInOut',
                      }}
                      style={{ transformOrigin: '0px 0px' }}
                    >
                      {/* Bat Grip Handle */}
                      <rect
                        x="-1.3"
                        y="-4.5"
                        width="2.6"
                        height="8.5"
                        rx="1.2"
                        className="fill-slate-900 dark:fill-slate-950 stroke-slate-200/70"
                        strokeWidth="0.5"
                      />
                      {/* Willow Bat Blade */}
                      <rect
                        x="-2.8"
                        y="3.5"
                        width="5.6"
                        height="15.5"
                        rx="1.6"
                        className="fill-amber-300 dark:fill-amber-200 stroke-amber-800 dark:stroke-amber-700"
                        strokeWidth="0.9"
                      />
                      {/* Willow Center Spine */}
                      <line
                        x1="0"
                        y1="4.8"
                        x2="0"
                        y2="17.5"
                        className="stroke-amber-700/70"
                        strokeWidth="0.7"
                      />
                    </motion.g>
                  </g>

                  {/* Incoming Delivery Path from Left Stump to Bat */}
                  <motion.path
                    key={`bowl-trail-${shotSequenceId}`}
                    d="M 154 120 Q 182 122 198 120"
                    fill="none"
                    className="stroke-white/45"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: [0, 0.7, 0.25] }}
                    transition={{
                      duration: prefersReducedMotion ? 0.01 : contactDelay,
                      ease: 'linear',
                    }}
                  />

                  {/* Bat Contact Spark (for all hit shots 0, 1, 2, 3, 4, 6) */}
                  {lastShot !== 'W' && (
                    <g transform="translate(198, 120)">
                      <motion.circle
                        key={`contact-${shotSequenceId}`}
                        cx="0"
                        cy="0"
                        r="3"
                        fill="none"
                        className="stroke-amber-200"
                        strokeWidth="1.8"
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: [0.4, 2.4], opacity: [0, 0.95, 0] }}
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.3,
                          delay: prefersReducedMotion ? 0 : contactDelay,
                        }}
                      />
                    </g>
                  )}

                  {/* Bowled Wicket Impact Flash at Right Stump */}
                  {lastShot === 'W' && (
                    <g transform="translate(206.5, 120)">
                      <motion.circle
                        key={`wicket-hit-${shotSequenceId}`}
                        cx="0"
                        cy="0"
                        r="4"
                        fill="none"
                        className="stroke-red-400"
                        strokeWidth="2.2"
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: [0.4, 2.6], opacity: [0, 1, 0] }}
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.35,
                          delay: prefersReducedMotion ? 0 : bowledImpactDelay,
                        }}
                      />
                    </g>
                  )}

                  {/* Animated Ball Trajectory Trail */}
                  <motion.path
                    key={`trail-${shotSequenceId}`}
                    d={spec.shotPath}
                    fill="none"
                    className={spec.trailColor}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray={lastShot === '6' ? '3 3' : '4 3'}
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: [0, 0.9, 0.55] }}
                    transition={{
                      duration: prefersReducedMotion ? 0.01 : Math.max(0.45, spec.duration - contactDelay),
                      delay: prefersReducedMotion ? 0 : lastShot === 'W' ? 0 : contactDelay,
                      ease: 'easeOut',
                    }}
                  />

                  {/* One-Bounce Turf Ripple Marker for Boundary (4) */}
                  {spec.bouncePoint && (
                    <g
                      key={`bounce-${shotSequenceId}`}
                      transform={`translate(${spec.bouncePoint.x}, ${spec.bouncePoint.y})`}
                    >
                      <motion.circle
                        cx="0"
                        cy="0"
                        r="2.4"
                        className="fill-amber-200/95"
                        initial={{ opacity: 0, scale: 0.4 }}
                        animate={{ opacity: [0, 1, 0.75], scale: [0.4, 1.15, 1] }}
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.35,
                          delay: prefersReducedMotion ? 0 : spec.bouncePoint.delay,
                        }}
                      />
                      <motion.circle
                        cx="0"
                        cy="0"
                        r="5"
                        fill="none"
                        className="stroke-white"
                        strokeWidth="1.6"
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: [0.4, 2.5], opacity: [0, 0.95, 0] }}
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.45,
                          delay: prefersReducedMotion ? 0 : spec.bouncePoint.delay,
                        }}
                      />
                    </g>
                  )}

                  {/* Boundary Rope Hit Flash for 4 & 6 */}
                  {spec.boundaryHit && (
                    <g
                      key={`rope-hit-${shotSequenceId}`}
                      transform={`translate(${spec.boundaryHit.x}, ${spec.boundaryHit.y})`}
                    >
                      <motion.circle
                        cx="0"
                        cy="0"
                        r="5"
                        fill="none"
                        className="stroke-amber-300"
                        strokeWidth="2.2"
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: [0.4, 2.5], opacity: [0, 1, 0] }}
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.45,
                          delay: prefersReducedMotion ? 0 : spec.boundaryHit.delay,
                        }}
                      />
                    </g>
                  )}

                  {/* Resting Point Indicator for 0, 1, 2, 3 */}
                  {spec.stopPoint && (
                    <g
                      key={`stop-${shotSequenceId}`}
                      transform={`translate(${spec.stopPoint.x}, ${spec.stopPoint.y})`}
                    >
                      <motion.circle
                        cx="0"
                        cy="0"
                        r="5.5"
                        fill="none"
                        className="stroke-white/80"
                        strokeWidth="1.4"
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: [0.6, 1.6], opacity: [0, 0.9, 0] }}
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.4,
                          delay: prefersReducedMotion ? 0 : spec.duration - 0.12,
                        }}
                      />
                    </g>
                  )}

                  {/* Animated Crimson Cricket Ball */}
                  <motion.g
                    key={`ball-${shotSequenceId}`}
                    initial={{ x: spec.x[0], y: spec.y[0], scale: spec.scale[0] }}
                    animate={{
                      x: spec.x,
                      y: spec.y,
                      scale: spec.scale,
                    }}
                    transition={{
                      duration: prefersReducedMotion ? 0.01 : spec.duration,
                      times: spec.times,
                      ease: 'easeInOut',
                    }}
                  >
                    <circle
                      r="4.4"
                      className="fill-red-600 dark:fill-red-500 stroke-white/95"
                      strokeWidth="0.9"
                    />
                    <path
                      d="M -2.2 -2.2 Q 0 0 -2.2 2.2"
                      fill="none"
                      className="stroke-amber-100"
                      strokeWidth="0.85"
                    />
                  </motion.g>
                </svg>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={`outcome-${shotSequenceId}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="mt-1 text-center font-mono text-[11px] font-bold tracking-wide text-emerald-50 tabular-nums"
                  >
                    {outcomeBanner}
                  </motion.p>
                </AnimatePresence>
              </div>

              {/* Live Tabular Score Strip + Tap-to-Play Shot Controls */}
              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-display text-3xl sm:text-4xl font-extrabold font-mono text-[#0A1D3D] dark:text-white tabular-nums">
                        {runs}/{wickets}
                      </span>
                      <span className="font-mono text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                        ({formatPreviewOvers(balls)} ov · CRR {calcPreviewRunRate(runs, balls)})
                      </span>
                    </div>
                  </div>

                  {/* Mini Ball Strip matching LiveScoreTab */}
                  <div className="flex items-center gap-1.5">
                    {recentBalls.map((b, i) => (
                      <span
                        key={`${b}-${i}`}
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-md font-mono text-xs font-semibold tabular-nums ${
                          b === 'W'
                            ? 'bg-red-700 text-white'
                            : b === '4' || b === '6'
                              ? 'bg-blue-600 dark:bg-blue-700 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-blue-900/50 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Choose shot:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['0', '1', '2', '3', '4', '6', 'W'] as ShotOutcome[]).map((shot) => (
                      <button
                        key={shot}
                        type="button"
                        onClick={() => triggerDelivery(shot)}
                        className={`min-w-[34px] min-h-[34px] px-2 rounded-lg font-mono text-xs font-bold transition-transform active:scale-95 ${
                          shot === 'W'
                            ? 'bg-red-600 hover:bg-red-700 text-white'
                            : shot === '4' || shot === '6'
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                              : 'bg-slate-100 hover:bg-blue-100 dark:bg-slate-800 dark:hover:bg-blue-900/70 text-[#0A1D3D] dark:text-white'
                        }`}
                      >
                        {shot}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={resetDemo}
                      aria-label="Reset preview score"
                      title="Reset preview score"
                      className="min-w-[34px] min-h-[34px] px-2 rounded-lg text-slate-500 hover:text-[#0A1D3D] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Guest In-Progress Match Notice (preserves ongoing local matches on Home) */}
        {liveMatches.length > 0 && (
          <div className="mt-8 pt-6 border-t border-blue-200/70 dark:border-blue-900/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
                  Ongoing Guest Match on This Device
                </h2>
              </div>
            </div>
            <MatchCardList
              matches={liveMatches}
              resumeLabel="Continue Scoring"
              clickableCards
              onOpenMatch={onContinueMatch}
              onDeleteMatch={onDeleteMatch}
              onShareMatch={onShareMatch}
            />
          </div>
        )}
      </section>

      {/* 2. PROBLEMS FACED -> SOLUTIONS WE DELIVER */}
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 py-10 sm:py-14 border-t border-blue-200/70 dark:border-blue-900/50">
        <div className="max-w-2xl space-y-2 mb-8 sm:mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white text-balance">
            Every frustration from the boundary, solved cleanly.
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Weekend and turf cricket deserves accurate records without slowing down play or forcing scorers to wrestle spreadsheets.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {PROBLEM_SOLUTION_ITEMS.map((item, idx) => (
            <motion.div
              key={item.problemTitle}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.28, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-4 hover:border-blue-400 dark:hover:border-blue-700 transition-colors"
            >
              <div className="space-y-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
                  {item.problemTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.problemDesc}
                </p>
              </div>

              <div className="pt-3.5 border-t border-slate-200 dark:border-blue-900/50 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-sky-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Our Solution: {item.solutionTitle}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {item.solutionDesc}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. NEW & UNIQUE FEATURES SHOWCASE (Asymmetric Bento Grid) */}
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 py-10 sm:py-14 border-t border-blue-200/70 dark:border-blue-900/50">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white text-balance">
              New &amp; unique tools built beyond a plain run counter.
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-sm">
            Explore broadcast match summaries, dedicated over insights, head-to-head rivalries, and full-squad roster memory.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
          {/* Bento 1 (Wide 2 cols): TV-Broadcast Match Summary & 3-Route Review */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-2 bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1.5">
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                  TV-Broadcast Summary, Full Scorecard &amp; Over Insights
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Finished matches open straight to a dual-color blue &amp; orange broadcast summary highlighting top batters (`*` not-out) and bowlers, with instant tabs for Scorecard and Over-by-Over Insights.
                </p>
              </div>

              {/* Interactive Route Preview Switch */}
              <div
                role="tablist"
                aria-label="Preview Match Review Routes"
                className="flex items-center gap-1 p-1 bg-blue-50/90 dark:bg-blue-950/70 border border-blue-200/70 dark:border-blue-900/50 rounded-xl shrink-0 self-start"
              >
                {(
                  [
                    { id: 'summary', label: 'Summary' },
                    { id: 'scorecard', label: 'Scorecard' },
                    { id: 'insights', label: 'Insights' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={previewRoute === t.id}
                    onClick={() => setPreviewRoute(t.id)}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      previewRoute === t.id
                        ? 'bg-white dark:bg-blue-700 text-blue-700 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Miniature Interactive Preview matching actual app UI */}
            <AnimatePresence mode="wait">
              {previewRoute === 'summary' && (
                <motion.div
                  key="prev-summary"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <div className="rounded-xl overflow-hidden border border-blue-300 dark:border-blue-500/40">
                    <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-blue-800 px-3 py-1.5 text-white flex items-center justify-between text-xs font-bold">
                      <span className="truncate">ROYAL STRIKERS</span>
                      <span className="font-mono tabular-nums">20.0 Ov · 178-5</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-[#0D1E45] px-3 py-2 text-[11px] font-mono flex justify-between text-[#0A1D3D] dark:text-white">
                      <span>A. SHARMA* 68 (41)</span>
                      <span>R. PATEL 3-24</span>
                    </div>
                  </div>
                  <div className="rounded-xl overflow-hidden border border-orange-300 dark:border-orange-500/40">
                    <div className="bg-gradient-to-r from-orange-700 via-orange-600 to-orange-700 px-3 py-1.5 text-white flex items-center justify-between text-xs font-bold">
                      <span className="truncate">METRO XI</span>
                      <span className="font-mono tabular-nums">19.3 Ov · 172-9</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-[#1E1412] px-3 py-2 text-[11px] font-mono flex justify-between text-orange-950 dark:text-white">
                      <span>V. NAIR 54 (35)</span>
                      <span>S. KHAN 4-29</span>
                    </div>
                  </div>
                </motion.div>
              )}

              {previewRoute === 'scorecard' && (
                <motion.div
                  key="prev-scorecard"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="rounded-xl overflow-hidden border border-sky-200 dark:border-sky-500/40"
                >
                  <div className="px-3.5 py-2 bg-sky-200/80 dark:bg-sky-600 text-xs font-bold text-slate-900 dark:text-white flex justify-between">
                    <span>Royal Strikers Batting</span>
                    <span className="font-mono tabular-nums">178/5 (20.0 ov)</span>
                  </div>
                  <div className="bg-slate-50 dark:bg-[#070E20] px-3.5 py-2 grid grid-cols-5 text-[11px] font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                    <span className="col-span-2 font-sans font-semibold">A. Sharma *</span>
                    <span className="text-right font-bold">68</span>
                    <span className="text-right">41b</span>
                    <span className="text-right">SR 165.8</span>
                  </div>
                </motion.div>
              )}

              {previewRoute === 'insights' && (
                <motion.div
                  key="prev-insights"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="rounded-xl overflow-hidden border border-sky-200 dark:border-sky-500/40"
                >
                  <div className="px-3.5 py-2 bg-sky-200/80 dark:bg-sky-600 text-xs font-bold text-slate-900 dark:text-white flex justify-between">
                    <span>Over-by-Over Log &amp; Extras</span>
                    <span className="font-mono tabular-nums">Over 20 · 14 runs</span>
                  </div>
                  <div className="bg-slate-50 dark:bg-[#070E20] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <div className="flex items-center gap-1">
                      <span className="px-2 py-0.5 rounded bg-blue-600 text-white">4</span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">1</span>
                      <span className="px-2 py-0.5 rounded bg-blue-600 text-white">6</span>
                      <span className="px-2 py-0.5 rounded bg-red-700 text-white">W</span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">2</span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">1</span>
                    </div>
                    <span className="text-slate-500 dark:text-slate-300">Extras: 9 (w 5, nb 2, b 2)</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Bento 2 (1 col): Head-to-Head Rivalries Engine */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-1 bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-5"
          >
            <div className="space-y-2">
              <h3 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
                Head-to-Head Series Tracker
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Pair two recurring clubs to track series win-loss records, cumulative runs, and launch a rematch pre-filled in one click.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#0A1D3D] dark:text-white font-mono tabular-nums">
                <span>Strikers (7)</span>
                <span className="text-slate-400 font-sans font-normal">vs</span>
                <span>Metro XI (5)</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-orange-500/85 overflow-hidden flex">
                <div className="h-full bg-blue-600 w-[58%]" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                12 clashes · 3,840 total runs recorded
              </p>
            </div>
          </motion.div>

          {/* Bento 3 (1 col): Zero-Login Live Spectator View */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-1 bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-5"
          >
            <div className="space-y-2">
              <h3 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
                Read-Only Spectator Mode
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Generate a public link for any match so friends watch live overs, run rates, and scorecards with zero risk of accidental edits.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                ?live=strikers-v-metro
              </span>
              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)] shrink-0">
                Live
              </span>
            </div>
          </motion.div>

          {/* Bento 4 (Wide 2 cols): Full-Squad Smart Autocomplete & Cloud History */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-2 bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
              <div className="space-y-2">
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                  Full-Squad Alphabetized Autocomplete &amp; Cloud Archive
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every team roster from your previous matches is remembered automatically—both batters and bowlers appear cleanly in ascending alphabetical order so opening bowlers never disappear when picking a tail-ender, and vice versa.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700 dark:text-sky-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Saved Squad Suggestions (A → Z)</span>
                  </span>
                  <History className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs font-medium text-[#0A1D3D] dark:text-slate-100">
                  <div className="py-1.5 flex justify-between">
                    <span>Ananya Kulkarni</span>
                    <span className="font-mono text-[11px] text-slate-500">Batter / Bowler</span>
                  </div>
                  <div className="py-1.5 flex justify-between">
                    <span>Bhavesh Verma</span>
                    <span className="font-mono text-[11px] text-slate-500">All-rounder</span>
                  </div>
                  <div className="py-1.5 flex justify-between">
                    <span>Rohan Sharma</span>
                    <span className="font-mono text-[11px] text-slate-500">Opener</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4. HOW IT WORKS + FINAL CONVERSION + QUIET FOOTER */}
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 py-10 sm:py-14 border-t border-blue-200/70 dark:border-blue-900/50 space-y-10">
        <div className="bg-blue-600 dark:bg-blue-700 rounded-2xl p-6 sm:p-10 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              Launch your match in 20 seconds or sign in to save your season.
            </h2>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
              Start scoring immediately as a guest, or sign in with Google to unlock full Match History, custom Rivalries, and public Live Sharing links.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartMatch}
              className="min-h-[44px] px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm rounded-xl shadow-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <span>Start Match Now</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/25 font-semibold text-sm rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        </div>

        <footer className="pt-4 border-t border-blue-200/60 dark:border-blue-900/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-display font-semibold text-[#0A1D3D] dark:text-slate-200">
            Pavilion Scorer
          </span>
          <span>Ball-by-ball cricket scoring · Live spectator links · Match archives &amp; rivalries</span>
        </footer>
      </section>
    </div>
  );
}
