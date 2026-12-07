import { useState, FormEvent } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, LogIn } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MatchFormat, NewMatchConfig, TossDecision } from '../types/cricket';
import { deriveShortCode } from '../utils/scoringEngine';
import { FormErrorBanner } from './FormErrorBanner';

interface NewMatchSetupProps {
  user: User | null;
  onStartMatch: (config: NewMatchConfig) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

type SetupStep = 'teams' | 'overs_venue' | 'toss' | 'players';

const SETUP_TABS: { id: SetupStep; label: string; shortLabel: string }[] = [
  { id: 'teams', label: '1. Teams', shortLabel: '1. Teams' },
  { id: 'overs_venue', label: '2. Overs & Venue', shortLabel: '2. Overs' },
  { id: 'toss', label: '3. Toss', shortLabel: '3. Toss' },
  { id: 'players', label: '4. Players', shortLabel: '4. Players' },
];

const FORMAT_OVERS: Record<MatchFormat, number> = {
  T10: 10,
  T20: 20,
  ODI: 50,
  CUSTOM: 12,
};

export function NewMatchSetup({
  user,
  onStartMatch,
  onOpenAuth,
}: NewMatchSetupProps) {
  const [activeStep, setActiveStep] = useState<SetupStep>('teams');
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [errorShake, setErrorShake] = useState(0);

  const showError = (msg: string) => {
    setFormError(msg);
    setErrorShake((k) => k + 1);
  };

  const [format, setFormat] = useState<MatchFormat>('T20');
  const [oversLimit, setOversLimit] = useState<number>(20);
  const [teamAName, setTeamAName] = useState('');
  const [teamAShort, setTeamAShort] = useState('');
  const [teamBName, setTeamBName] = useState('');
  const [teamBShort, setTeamBShort] = useState('');
  const [venue, setVenue] = useState('');
  const [tossTeam, setTossTeam] = useState<'A' | 'B'>('A');
  const [tossDecision, setTossDecision] = useState<TossDecision>('bat');
  const [opener1Name, setOpener1Name] = useState('');
  const [opener2Name, setOpener2Name] = useState('');
  const [openingBowlerName, setOpeningBowlerName] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const activeIndex = SETUP_TABS.findIndex((t) => t.id === activeStep);

  const goToStep = (next: SetupStep) => {
    if (next === activeStep) return;
    const nextIdx = SETUP_TABS.findIndex((t) => t.id === next);
    setStepDirection(nextIdx >= activeIndex ? 1 : -1);
    setFormError(null);
    setActiveStep(next);
  };

  const handleFormatChange = (next: MatchFormat) => {
    setFormat(next);
    setOversLimit(FORMAT_OVERS[next]);
    setFormError(null);
  };

  const autoShortA = deriveShortCode(teamAName);
  const autoShortB = deriveShortCode(teamBName);

  const handleNextStep = () => {
    if (activeStep === 'teams') {
      if (!teamAName.trim() || !teamBName.trim()) {
        showError('Please enter names for both Team A and Team B.');
        return;
      }
      goToStep('overs_venue');
      return;
    }
    if (activeStep === 'overs_venue') {
      const parsedOvers = Number(oversLimit);
      if (!Number.isFinite(parsedOvers) || parsedOvers < 1 || parsedOvers > 100) {
        showError('Please enter an overs limit between 1 and 100.');
        return;
      }
      goToStep('toss');
      return;
    }
    if (activeStep === 'toss') {
      goToStep('players');
    }
  };

  const handlePrevStep = () => {
    if (activeIndex > 0) {
      goToStep(SETUP_TABS[activeIndex - 1].id);
    }
  };

  const handleStartMatchClick = () => {
    if (!teamAName.trim() || !teamBName.trim()) {
      goToStep('teams');
      showError('Please enter names for both Team A and Team B.');
      return;
    }

    const parsedOvers = Number(oversLimit);
    if (!Number.isFinite(parsedOvers) || parsedOvers < 1 || parsedOvers > 100) {
      goToStep('overs_venue');
      showError('Please enter an overs limit between 1 and 100.');
      return;
    }

    if (!opener1Name.trim() || !opener2Name.trim() || !openingBowlerName.trim()) {
      showError('Please enter the striker, non-striker, and opening bowler names.');
      return;
    }

    const resolvedTeamA = teamAName.trim() || 'Team A';
    const resolvedTeamB = teamBName.trim() || 'Team B';
    const resolvedShortA =
      teamAShort.trim().toUpperCase() || deriveShortCode(resolvedTeamA) || 'TMA';
    const resolvedShortB =
      teamBShort.trim().toUpperCase() || deriveShortCode(resolvedTeamB) || 'TMB';

    onStartMatch({
      title: `${resolvedShortA} vs ${resolvedShortB}`,
      venue: venue.trim(),
      format,
      oversLimit: Math.max(1, Math.min(100, Math.round(parsedOvers))),
      teamAName: resolvedTeamA,
      teamAShort: resolvedShortA,
      teamBName: resolvedTeamB,
      teamBShort: resolvedShortB,
      tossWinner: tossTeam === 'A' ? resolvedTeamA : resolvedTeamB,
      tossDecision,
      opener1Name: opener1Name.trim() || 'Opener 1',
      opener2Name: opener2Name.trim() || 'Opener 2',
      openingBowlerName: openingBowlerName.trim() || 'Opening Bowler',
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    if (activeStep !== 'players') {
      handleNextStep();
      return;
    }

    handleStartMatchClick();
  };

  const tossWinnerDisplay =
    tossTeam === 'A' ? teamAName.trim() || 'Team A' : teamBName.trim() || 'Team B';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Editorial Hero & Quick Sign-in Column */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="relative h-56 sm:h-64 lg:h-72 bg-[#0A1D3D] overflow-hidden">
            {!imgFailed ? (
              <img
                src="/src/assets/images/cricket_stadium_pitch_1796620036509.jpg"
                alt="Sunlit cricket pitch and pavilion stands"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#07152E] via-[#122B56] to-slate-900 flex items-center justify-center">
                <span className="font-display text-lg font-semibold text-blue-100">
                  Pavilion Match Center
                </span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#051024]/90 via-[#0A1D3D]/45 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
              <p className="text-xs font-medium text-blue-200">
                Ball-by-ball console
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                Score every delivery with live scorecard precision
              </h1>
            </div>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <h2 className="font-display text-base font-semibold text-[#0A1D3D] dark:text-white">
                Built for the boundary and the pavilion
              </h2>
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <p className="font-medium text-slate-900 dark:text-white">
                    Live Score &amp; Scorecard Tabs
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Switch seamlessly between rapid ball-by-ball input and full batting, bowling, and fall-of-wickets tables.
                  </p>
                </div>
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <p className="font-medium text-slate-900 dark:text-white">
                    Full Undo &amp; Extras Rules
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Automatic strike rotation, maiden over tracking, wides, no-balls, byes, leg-byes, and instant ball undo.
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">
                    Cloud Match History
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Sign in to automatically archive completed matches and resume in-progress games anytime.
                  </p>
                </div>
              </div>
            </div>

            {!user && (
              <div className="p-4 bg-blue-50/50 dark:bg-[#081022] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#0A1D3D] dark:text-white">
                    Save scores to your history
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Log in or sign up before scoring to sync across devices.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Log in</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-800 dark:hover:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
                  >
                    Sign up
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right 4-Tab Match Configuration Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6"
        >
          <div className="space-y-6">
            <div className="space-y-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0A1D3D] dark:text-white">
                    Start a New Match
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Step {activeIndex + 1} of {SETUP_TABS.length}
                  </p>
                </div>
              </div>

              {/* 4-Tab Segmented Bar with Sliding Pill */}
              <div
                role="tablist"
                aria-label="New Match Setup Steps"
                className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl w-full"
              >
                {SETUP_TABS.map((tab) => {
                  const isActive = activeStep === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => goToStep(tab.id)}
                      className={`relative min-h-[40px] px-2 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="new-match-tab-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 bg-[#0A1D3D] dark:bg-blue-700 rounded-lg shadow-sm"
                        />
                      )}
                      <span className="relative z-10 block truncate sm:hidden">
                        {tab.shortLabel}
                      </span>
                      <span className="relative z-10 hidden sm:block truncate">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <FormErrorBanner
              message={formError}
              shakeKey={errorShake}
              onDismiss={() => setFormError(null)}
            />

            {/* Sliding Step Content */}
            <div className="min-h-[260px]">
              <AnimatePresence mode="wait" initial={false}>
                {activeStep === 'teams' && (
                  <motion.div
                    key="step-teams"
                    initial={{ opacity: 0, x: stepDirection * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -stepDirection * 24 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
                        Team Names &amp; Short Codes
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Enter both competing teams and optional short scoreboard codes.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Team A Name
                          <input
                            type="text"
                            maxLength={60}
                            value={teamAName}
                            onChange={(e) => {
                              setTeamAName(e.target.value);
                              setFormError(null);
                            }}
                            className={`mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                              formError && !teamAName.trim()
                                ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                                : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                            }`}
                            placeholder="e.g. Royal Challengers Bangalore"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Team A Short Code
                          <input
                            type="text"
                            maxLength={10}
                            value={teamAShort}
                            onChange={(e) => setTeamAShort(e.target.value.toUpperCase())}
                            className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                            placeholder={autoShortA || 'e.g. RCB (optional)'}
                          />
                        </label>
                      </div>

                      <div className="space-y-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Team B Name
                          <input
                            type="text"
                            maxLength={60}
                            value={teamBName}
                            onChange={(e) => {
                              setTeamBName(e.target.value);
                              setFormError(null);
                            }}
                            className={`mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                              formError && !teamBName.trim()
                                ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                                : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                            }`}
                            placeholder="e.g. Delhi Royals"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Team B Short Code
                          <input
                            type="text"
                            maxLength={10}
                            value={teamBShort}
                            onChange={(e) => setTeamBShort(e.target.value.toUpperCase())}
                            className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                            placeholder={autoShortB || 'e.g. DR (optional)'}
                          />
                        </label>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeStep === 'overs_venue' && (
                  <motion.div
                    key="step-overs-venue"
                    initial={{ opacity: 0, x: stepDirection * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -stepDirection * 24 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
                        Overs &amp; Venue
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Choose a match format or set custom overs per innings and the ground name.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Match Format
                        </span>
                        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl w-full sm:w-fit">
                          {(['T10', 'T20', 'ODI', 'CUSTOM'] as MatchFormat[]).map((fmt) => {
                            const isActive = format === fmt;
                            return (
                              <button
                                key={fmt}
                                type="button"
                                onClick={() => handleFormatChange(fmt)}
                                className={`relative min-h-[38px] px-3 sm:px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                  isActive
                                    ? 'text-[#0A1D3D] dark:text-white'
                                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                                }`}
                              >
                                {isActive && (
                                  <motion.span
                                    layoutId="format-pill"
                                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                    className="absolute inset-0 bg-white dark:bg-[#070E20] rounded-lg shadow-sm"
                                  />
                                )}
                                <span className="relative z-10">
                                  {fmt === 'CUSTOM' ? 'Custom' : fmt}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Overs per Innings
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={oversLimit}
                            onChange={(e) => {
                              setOversLimit(Number(e.target.value));
                              setFormError(null);
                            }}
                            className={`mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border rounded-xl focus:outline-none transition-colors ${
                              formError &&
                              (!Number.isFinite(Number(oversLimit)) ||
                                Number(oversLimit) < 1 ||
                                Number(oversLimit) > 100)
                                ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                                : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                            }`}
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Venue (Optional)
                          <input
                            type="text"
                            maxLength={120}
                            value={venue}
                            onChange={(e) => setVenue(e.target.value)}
                            className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                            placeholder="e.g. Central Pavilion Ground"
                          />
                        </label>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeStep === 'toss' && (
                  <motion.div
                    key="step-toss"
                    initial={{ opacity: 0, x: stepDirection * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -stepDirection * 24 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
                        Toss &amp; Elected To
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Select which team won the toss and whether they chose to bat or bowl first.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Toss Won By
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setTossTeam('A')}
                            className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors truncate ${
                              tossTeam === 'A'
                                ? 'bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-[#0A1D3D] dark:border-blue-700'
                                : 'bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-800 dark:hover:bg-slate-800'
                            }`}
                          >
                            {teamAName.trim() || 'Team A'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTossTeam('B')}
                            className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors truncate ${
                              tossTeam === 'B'
                                ? 'bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-[#0A1D3D] dark:border-blue-700'
                                : 'bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-800 dark:hover:bg-slate-800'
                            }`}
                          >
                            {teamBName.trim() || 'Team B'}
                          </button>
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Elected To
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setTossDecision('bat')}
                            className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors ${
                              tossDecision === 'bat'
                                ? 'bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-[#0A1D3D] dark:border-blue-700'
                                : 'bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-800 dark:hover:bg-slate-800'
                            }`}
                          >
                            Bat First
                          </button>
                          <button
                            type="button"
                            onClick={() => setTossDecision('bowl')}
                            className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors ${
                              tossDecision === 'bowl'
                                ? 'bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-[#0A1D3D] dark:border-blue-700'
                                : 'bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-800 dark:hover:bg-slate-800'
                            }`}
                          >
                            Bowl First
                          </button>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                      <span className="font-semibold text-[#0A1D3D] dark:text-white">
                        {tossWinnerDisplay}
                      </span>{' '}
                      won the toss and elected to{' '}
                      <span className="font-semibold text-[#0A1D3D] dark:text-white">
                        {tossDecision === 'bat' ? 'bat' : 'bowl'}
                      </span>{' '}
                      first.
                    </p>
                  </motion.div>
                )}

                {activeStep === 'players' && (
                  <motion.div
                    key="step-players"
                    initial={{ opacity: 0, x: stepDirection * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -stepDirection * 24 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
                        Opening Batsmen &amp; Bowler
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Enter the two opening batsmen and the opening bowler for the first over.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Striker (Opener 1)
                        <input
                          type="text"
                          maxLength={50}
                          value={opener1Name}
                          onChange={(e) => {
                            setOpener1Name(e.target.value);
                            setFormError(null);
                          }}
                          placeholder="e.g. R. Sharma"
                          className={`mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                            formError && !opener1Name.trim()
                              ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                          }`}
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Non-Striker (Opener 2)
                        <input
                          type="text"
                          maxLength={50}
                          value={opener2Name}
                          onChange={(e) => {
                            setOpener2Name(e.target.value);
                            setFormError(null);
                          }}
                          placeholder="e.g. S. Gill"
                          className={`mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                            formError && !opener2Name.trim()
                              ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                          }`}
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Opening Bowler
                        <input
                          type="text"
                          maxLength={50}
                          value={openingBowlerName}
                          onChange={(e) => {
                            setOpeningBowlerName(e.target.value);
                            setFormError(null);
                          }}
                          placeholder="e.g. J. Bumrah"
                          className={`mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                            formError && !openingBowlerName.trim()
                              ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                          }`}
                        />
                      </label>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Step Navigation & Primary Start Match Action */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {user
                ? 'Match will sync automatically to your History.'
                : 'Scoring locally — sign in anytime to save to cloud History.'}
            </span>
            <div className="flex items-center justify-end gap-2.5 shrink-0">
              {activeIndex > 0 && (
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-100 text-sm font-medium rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
              )}

              {activeStep !== 'players' ? (
                <button
                  key="btn-next-step"
                  type="button"
                  onClick={handleNextStep}
                  className="min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  key="btn-start-match"
                  type="button"
                  onClick={handleStartMatchClick}
                  className="min-h-[44px] px-6 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Start Match</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
