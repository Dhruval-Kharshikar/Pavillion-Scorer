import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Globe,
  Handshake,
  History,
  Lock,
  LogIn,
  MessageSquareText,
  PlusCircle,
  Radio,
  RotateCcw,
  Swords,
  Users,
  Crown,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CricketMatch } from '../types/cricket';
import { CricketGroundAnimation, ShotOutcome } from './CricketGroundAnimation';
import { MatchCardList } from './MatchCardList';

interface LandingPageProps {
  liveMatches: CricketMatch[];
  onStartMatch: () => void;
  onContinueMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch?: (matchId: string) => void;
  onShareMatch?: (match: CricketMatch) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenSubscription?: () => void;
}

type PreviewRoute = 'summary' | 'scorecard' | 'insights';

const AUTO_SEQUENCE: ShotOutcome[] = ['4', '2', '1', '0', '6', 'W'];

const PROBLEM_SOLUTION_ITEMS = [
  {
    problemTitle: 'Messy paper scorebooks',
    problemDesc: 'Extras, strike rates, and overs get miscalculated and lost.',
    solutionTitle: 'Instant ball-by-ball math',
    solutionDesc: 'Every run, extra, and wicket updates rates and targets live.',
  },
  {
    problemTitle: 'One wrong tap ruins overs',
    problemDesc: 'Rigid apps lock innings when you tap the wrong player.',
    solutionTitle: '1-tap undo & live edits',
    solutionDesc: 'Rewind any ball, swap strike, or rename players anytime.',
  },
  {
    problemTitle: 'Non-stop score texts',
    problemDesc: 'Friends keep interrupting the scorer for live updates.',
    solutionTitle: 'Live spectator links',
    solutionDesc: 'Share a read-only link so everyone follows every ball.',
  },
  {
    problemTitle: 'Forgotten series stats',
    problemDesc: 'Local rivalries fade across scattered match screenshots.',
    solutionTitle: 'Auto rivalry archive',
    solutionDesc: 'Pair recurring clubs to track wins, highs, and rematches.',
  },
];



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
  onOpenSubscription,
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
      if (outcome === '5') return prev + 5;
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

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
              Live ball-by-ball cricket scoring with AI commentary, 1-tap undo, scorer Partnerships, spectator links, and team rivalries.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartMatch}
                className="min-h-[44px] px-6 py-2.5 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 text-slate-950 font-bold text-sm rounded-xl shadow-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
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

              {onOpenSubscription && (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="min-h-[44px] px-4 py-2.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-sky-300 border border-blue-200 dark:border-blue-800/80 font-semibold text-sm rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Plans &amp; Pricing</span>
                </button>
              )}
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
              <CricketGroundAnimation
                outcome={lastShot}
                sequenceId={shotSequenceId}
                showOutcomeBanner
              />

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
        <div className="max-w-2xl space-y-1.5 mb-6 sm:mb-9">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white text-balance">
            Scoring headaches, solved.
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Accurate cricket records without slowing down the game.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 md:gap-5 max-md:bg-white max-md:dark:bg-[#0A1735] max-md:border max-md:border-blue-200/80 max-md:dark:border-blue-900/50 max-md:rounded-2xl max-md:overflow-hidden max-md:shadow-xs">
          {PROBLEM_SOLUTION_ITEMS.map((item, idx) => (
            <motion.div
              key={item.problemTitle}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.28, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="p-4 sm:p-6 flex flex-col justify-between space-y-3.5 max-md:border-b max-md:last:border-b-0 max-md:border-blue-100 max-md:dark:border-blue-900/50 md:bg-white md:dark:bg-[#0A1735] md:border md:border-blue-200/80 md:dark:border-blue-900/50 md:rounded-2xl md:shadow-xs md:hover:border-blue-400 md:dark:hover:border-blue-700 transition-colors"
            >
              <div className="space-y-1">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
                  {item.problemTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.problemDesc}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-blue-900/50 space-y-1">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <h4 className="font-display text-base sm:text-lg font-bold text-blue-700 dark:text-sky-300">
                    {item.solutionTitle}
                  </h4>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {item.solutionDesc}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. NEW & UNIQUE FEATURES SHOWCASE (Unified Mobile Features List / Desktop Bento Grid) */}
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 py-10 sm:py-14 border-t border-blue-200/70 dark:border-blue-900/50">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-6 sm:mb-9">
          <div className="max-w-xl space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white text-balance">
              Built beyond a run counter.
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Co-score with partners, share live links, and review every over.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 lg:gap-5 max-lg:bg-white max-lg:dark:bg-[#0A1735] max-lg:border max-lg:border-blue-200/80 max-lg:dark:border-blue-900/50 max-lg:rounded-2xl max-lg:overflow-hidden max-lg:shadow-xs">
          {/* Bento 1 (Wide 2 cols): TV-Broadcast Match Summary & 3-Route Review */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-2 p-4 sm:p-6 flex flex-col justify-between space-y-4 max-lg:border-b max-lg:border-blue-100 max-lg:dark:border-blue-900/50 lg:bg-white lg:dark:bg-[#0A1735] lg:border lg:border-blue-200/80 lg:dark:border-blue-900/50 lg:rounded-2xl lg:shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 dark:text-sky-400 shrink-0" />
                  <h3 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                    Broadcast Wrap &amp; Insights
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
                  TV-style match summaries with full scorecards and over-by-over ball logs.
                </p>
              </div>

              {/* Interactive Route Preview Switch (Desktop Bento) */}
              <div
                role="tablist"
                aria-label="Preview Match Review Routes"
                className="hidden lg:flex items-center gap-1 p-1 bg-blue-50/90 dark:bg-blue-950/70 border border-blue-200/70 dark:border-blue-900/50 rounded-xl shrink-0 self-start"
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

            {/* Miniature Interactive Preview matching actual app UI (Desktop Bento) */}
            <div className="hidden lg:block">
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
                  <div className="px-3.5 py-2 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white flex justify-between">
                    <span>Royal Strikers Batting</span>
                    <span className="font-mono tabular-nums">178/5 (20.0 ov)</span>
                  </div>
                  <div className="bg-white dark:bg-[#0D2144] px-3.5 py-2 grid grid-cols-5 text-[11px] font-mono text-slate-700 dark:text-slate-200 tabular-nums">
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
                  <div className="px-3.5 py-2 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white flex justify-between">
                    <span>Over-by-Over Log &amp; Extras</span>
                    <span className="font-mono tabular-nums">Over 20 · 14 runs</span>
                  </div>
                  <div className="bg-white dark:bg-[#0D2144] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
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
            </div>
          </motion.div>

          {/* Bento 2 (1 col): Head-to-Head Rivalries Engine */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-1 p-4 sm:p-6 flex flex-col justify-between space-y-4 max-lg:border-b max-lg:border-blue-100 max-lg:dark:border-blue-900/50 lg:bg-white lg:dark:bg-[#0A1735] lg:border lg:border-blue-200/80 lg:dark:border-blue-900/50 lg:rounded-2xl lg:shadow-xs"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Swords className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 dark:text-sky-400 shrink-0" />
                <h3 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
                  Rivalry Series Tracker
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Track club win-loss records, top performers, and launch quick rematches.
              </p>
            </div>

            <div className="hidden lg:block p-3.5 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 space-y-2">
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
            className="lg:col-span-1 p-4 sm:p-6 flex flex-col justify-between space-y-4 max-lg:border-b max-lg:border-blue-100 max-lg:dark:border-blue-900/50 lg:bg-white lg:dark:bg-[#0A1735] lg:border lg:border-blue-200/80 lg:dark:border-blue-900/50 lg:rounded-2xl lg:shadow-xs"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
                  Live Spectator Links
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Share a read-only URL so anyone follows live overs with zero edit risk.
              </p>
            </div>

            <div className="hidden lg:flex p-3.5 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 items-center justify-between gap-2">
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
            className="lg:col-span-2 p-4 sm:p-6 flex flex-col justify-between space-y-4 max-lg:border-b max-lg:border-blue-100 max-lg:dark:border-blue-900/50 lg:bg-white lg:dark:bg-[#0A1735] lg:border lg:border-blue-200/80 lg:dark:border-blue-900/50 lg:rounded-2xl lg:shadow-xs"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 dark:text-sky-400 shrink-0" />
                  <h3 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                    Smart Squad Memory
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every team roster is saved A–Z across batters and bowlers automatically.
                </p>
              </div>

              <div className="hidden lg:block p-3.5 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 space-y-2">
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

          {/* Bento 4B (1 col): AI Live Analytical Commentary */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-3 p-4 sm:p-6 max-lg:border-b max-lg:border-blue-100 max-lg:dark:border-blue-900/50 lg:bg-white lg:dark:bg-[#0A1735] lg:border lg:border-blue-200/80 lg:dark:border-blue-900/50 lg:rounded-2xl lg:shadow-xs"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-center">
              <div className="lg:col-span-6 space-y-1.5">
                <div className="flex items-center gap-2">
                  <MessageSquareText className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 dark:text-sky-400 shrink-0" />
                  <h3 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                    AI Live Commentary
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Playful, friendly banter after every ball—dropping verified stats only when a milestone hits, the match gets tense, or a fun quirk pops up.
                </p>
              </div>

              <div className="hidden lg:block lg:col-span-6 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                  <span className="font-bold text-[#0A1D3D] dark:text-white">14.3</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-semibold text-amber-700 dark:text-amber-300">4</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-sans font-medium text-amber-700 dark:text-amber-300">Milestone</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  Finally! A. Sharma raises the bat for fifty off 32—ending a 35-innings, 60-day wait. Someone check if the dressing room has chilled water ready, because that was pure relief!
                </p>
              </div>
            </div>
          </motion.div>

          {/* Bento 5 (Full 3 cols): Partnership Hub, Live Co-Scoring & Public/Private Matches */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-3 p-4 sm:p-6 max-lg:last:border-b-0 lg:bg-white lg:dark:bg-[#0A1735] lg:border lg:border-blue-200/80 lg:dark:border-blue-900/50 lg:rounded-2xl lg:shadow-xs"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-center">
              <div className="lg:col-span-7 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Handshake className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 dark:text-sky-400 shrink-0" />
                  <h3 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                    Co-Score with Partnership
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Invite partners to view public dashboards, history, and rivalries, or co-score live. Private matches stay hidden.
                </p>
              </div>

              <div className="hidden lg:block lg:col-span-5 p-4 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-blue-600 text-white font-display text-xs font-bold flex items-center justify-center shrink-0">
                      RK
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0A1D3D] dark:text-white truncate">
                        Rohan Kulkarni
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        Dashboard · Live · History · Rivalries
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0">
                    Score Live
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-bold text-blue-700 dark:text-sky-300">
                    Invite: PAV-7K3M9X
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-semibold">
                      <Globe className="w-3 h-3" />
                      <span>Public</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[10px] font-semibold">
                      <Lock className="w-3 h-3" />
                      <span>Private</span>
                    </span>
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
          <div className="max-w-xl space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              Start scoring in 20 seconds.
            </h2>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
              Score free as a guest, or sign in with Google to save history, rivalries, and Partnerships.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartMatch}
              className="min-h-[44px] px-6 py-2.5 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 text-slate-950 font-bold text-sm rounded-xl shadow-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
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
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-[#0A1D3D] dark:text-slate-200">
              Pavilion Scorer
            </span>
            {onOpenSubscription && (
              <>
                <span>·</span>
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="font-medium text-blue-600 dark:text-sky-400 hover:underline"
                >
                  Pro Pricing (₹149/mo)
                </button>
              </>
            )}
          </div>
          <span>Ball-by-ball cricket scoring · AI commentary · Partnership co-scoring · Live spectator links · Archives &amp; rivalries</span>
        </footer>
      </section>
    </div>
  );
}
