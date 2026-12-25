import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, Globe, Lock } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CricketMatch,
  MatchFormat,
  MatchVisibility,
  NewMatchConfig,
  TestMatchConfig,
  TossDecision,
} from '../types/cricket';
import {
  createDefaultTestConfig,
  deriveShortCode,
  getKnownTeamsWithShortCodes,
  getTeamPlayerHistory,
} from '../utils/scoringEngine';
import { AutocompleteInput } from './AutocompleteInput';
import { FormErrorBanner } from './FormErrorBanner';
import { TestMatchSetupSection } from './TestMatchSetupSection';

interface NewMatchSetupProps {
  user: User | null;
  matches?: CricketMatch[];
  onStartMatch: (config: NewMatchConfig) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onBack: () => void;
  initialTeams?: { teamA: string; teamB: string } | null;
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
  TEST: 90,
};

const FORMAT_ORDER: MatchFormat[] = ['T10', 'T20', 'ODI', 'CUSTOM', 'TEST'];

const FORMAT_LABELS: Record<MatchFormat, string> = {
  T10: 'T10',
  T20: 'T20',
  ODI: 'ODI',
  CUSTOM: 'Custom',
  TEST: 'Test Match',
};

const FORMAT_SHORT_LABELS: Record<MatchFormat, string> = {
  T10: 'T10',
  T20: 'T20',
  ODI: 'ODI',
  CUSTOM: 'Custom',
  TEST: 'Test',
};

const FORMAT_PILL_TRANSLATE: Record<MatchFormat, string> = {
  T10: 'translate-x-0',
  T20: 'translate-x-full',
  ODI: 'translate-x-[200%]',
  CUSTOM: 'translate-x-[300%]',
  TEST: 'translate-x-[400%]',
};

const NUMERIC_INPUT_NO_SPIN =
  '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

export function NewMatchSetup({
  user,
  matches = [],
  onStartMatch,
  onBack,
  initialTeams,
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
  const [testConfig, setTestConfig] = useState<TestMatchConfig>(() =>
    createDefaultTestConfig(5, 90)
  );
  const [teamAName, setTeamAName] = useState(initialTeams?.teamA || '');
  const [teamAShort, setTeamAShort] = useState('');
  const [teamBName, setTeamBName] = useState(initialTeams?.teamB || '');
  const [teamBShort, setTeamBShort] = useState('');
  const [venue, setVenue] = useState('');
  const [visibility, setVisibility] = useState<MatchVisibility>('public');
  const [tossTeam, setTossTeam] = useState<'A' | 'B'>('A');
  const [tossDecision, setTossDecision] = useState<TossDecision>('bat');
  const [opener1Name, setOpener1Name] = useState('');
  const [opener2Name, setOpener2Name] = useState('');
  const [openingBowlerName, setOpeningBowlerName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setIsSubmitting(false);
    if (initialTeams) {
      setTeamAName(initialTeams.teamA);
      setTeamBName(initialTeams.teamB);
      setTeamAShort('');
      setTeamBShort('');
      setActiveStep('teams');
      setFormError(null);
    }
  }, [initialTeams]);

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
    if (next === 'TEST') {
      setOversLimit(testConfig.oversPerDay);
    } else {
      setOversLimit(FORMAT_OVERS[next]);
    }
    setFormError(null);
  };

  const autoShortA = deriveShortCode(teamAName);
  const autoShortB = deriveShortCode(teamBName);

  const knownTeams = useMemo(() => getKnownTeamsWithShortCodes(matches), [matches]);

  const teamAOptions = useMemo(() => {
    const other = teamBName.trim().toLowerCase();
    return knownTeams
      .filter((t) => !other || t.name.toLowerCase() !== other)
      .map((t) => ({ value: t.name, meta: t.shortCode || undefined }));
  }, [knownTeams, teamBName]);

  const teamBOptions = useMemo(() => {
    const other = teamAName.trim().toLowerCase();
    return knownTeams
      .filter((t) => !other || t.name.toLowerCase() !== other)
      .map((t) => ({ value: t.name, meta: t.shortCode || undefined }));
  }, [knownTeams, teamAName]);

  const battingFirstTeam =
    (tossTeam === 'A' && tossDecision === 'bat') ||
    (tossTeam === 'B' && tossDecision === 'bowl')
      ? teamAName
      : teamBName;
  const bowlingFirstTeam =
    battingFirstTeam === teamAName ? teamBName : teamAName;

  const battingTeamPlayers = useMemo(
    () => getTeamPlayerHistory(matches, battingFirstTeam),
    [matches, battingFirstTeam]
  );
  const bowlingTeamPlayers = useMemo(
    () => getTeamPlayerHistory(matches, bowlingFirstTeam),
    [matches, bowlingFirstTeam]
  );

  const opener1Options = useMemo(() => {
    const other = opener2Name.trim().toLowerCase();
    return battingTeamPlayers.batters
      .filter((name) => !other || name.toLowerCase() !== other)
      .map((name) => ({ value: name }));
  }, [battingTeamPlayers.batters, opener2Name]);

  const opener2Options = useMemo(() => {
    const other = opener1Name.trim().toLowerCase();
    return battingTeamPlayers.batters
      .filter((name) => !other || name.toLowerCase() !== other)
      .map((name) => ({ value: name }));
  }, [battingTeamPlayers.batters, opener1Name]);

  const openingBowlerOptions = useMemo(
    () => bowlingTeamPlayers.bowlers.map((name) => ({ value: name })),
    [bowlingTeamPlayers.bowlers]
  );

  const validateTestConfig = (): string | null => {
    if (format !== 'TEST') return null;
    if (!Number.isFinite(testConfig.totalDays) || testConfig.totalDays < 1 || testConfig.totalDays > 10) {
      return 'Match duration must be between 1 and 10 days.';
    }
    if (!Number.isFinite(testConfig.oversPerDay) || testConfig.oversPerDay < 1 || testConfig.oversPerDay > 200) {
      return 'Overs per day must be between 1 and 200.';
    }
    return null;
  };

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
      if (format === 'TEST') {
        const testErr = validateTestConfig();
        if (testErr) {
          showError(testErr);
          return;
        }
      } else {
        const parsedOvers = Number(oversLimit);
        if (!Number.isFinite(parsedOvers) || parsedOvers < 1 || parsedOvers > 100) {
          showError('Please enter an overs limit between 1 and 100.');
          return;
        }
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
    if (isSubmitting) return;

    if (!teamAName.trim() || !teamBName.trim()) {
      goToStep('teams');
      showError('Please enter names for both Team A and Team B.');
      return;
    }

    if (format === 'TEST') {
      const testErr = validateTestConfig();
      if (testErr) {
        goToStep('overs_venue');
        showError(testErr);
        return;
      }
    } else {
      const parsedOvers = Number(oversLimit);
      if (!Number.isFinite(parsedOvers) || parsedOvers < 1 || parsedOvers > 100) {
        goToStep('overs_venue');
        showError('Please enter an overs limit between 1 and 100.');
        return;
      }
    }

    if (!opener1Name.trim() || !opener2Name.trim() || !openingBowlerName.trim()) {
      showError('Please enter the striker, non-striker, and opening bowler names.');
      return;
    }

    setIsSubmitting(true);

    const resolvedTeamA = teamAName.trim() || 'Team A';
    const resolvedTeamB = teamBName.trim() || 'Team B';
    const resolvedShortA =
      teamAShort.trim().toUpperCase() || deriveShortCode(resolvedTeamA) || 'TMA';
    const resolvedShortB =
      teamBShort.trim().toUpperCase() || deriveShortCode(resolvedTeamB) || 'TMB';
    const finalOversLimit =
      format === 'TEST'
        ? Math.max(1, Math.min(200, Math.round(testConfig.oversPerDay)))
        : Math.max(1, Math.min(100, Math.round(Number(oversLimit))));

    onStartMatch({
      title: `${resolvedShortA} vs ${resolvedShortB}`,
      venue: venue.trim(),
      format,
      oversLimit: finalOversLimit,
      teamAName: resolvedTeamA,
      teamAShort: resolvedShortA,
      teamBName: resolvedTeamB,
      teamBShort: resolvedShortB,
      tossWinner: tossTeam === 'A' ? resolvedTeamA : resolvedTeamB,
      tossDecision,
      visibility,
      ...(format === 'TEST' ? { testConfig } : {}),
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
    <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 pb-24 md:pb-12 space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div>
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          title="Go back"
          className="mb-1.5 p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
          Start a New Match
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          Configure competing teams, overs limit, coin toss, and opening players to launch the live scoring console.
        </p>
      </div>

      {/* 4-Tab Match Configuration Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-4 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6 shadow-xs"
      >
          <div className="space-y-4 sm:space-y-6">
            <div className="space-y-3 sm:space-y-4 pb-3 sm:pb-4 border-b border-blue-100 dark:border-blue-900/40">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                    Match Setup
                  </h2>
                  <p className="text-[11px] sm:text-xs text-blue-700 dark:text-blue-300 font-medium mt-0.5">
                    Step {activeIndex + 1} of {SETUP_TABS.length}
                  </p>
                </div>
              </div>

              {/* 4-Tab Segmented Bar with Sliding Pill */}
              <div
                role="tablist"
                aria-label="New Match Setup Steps"
                className="grid grid-cols-4 gap-1 p-1 bg-blue-50/90 dark:bg-blue-950/70 border border-blue-200/70 dark:border-blue-900/50 rounded-xl w-full"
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
                          ? 'text-blue-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-blue-800 dark:hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="new-match-tab-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 bg-amber-400 dark:bg-amber-400 rounded-lg shadow-sm text-slate-950"
                        />
                      )}
                      <span className={`relative z-10 block truncate sm:hidden ${isActive ? 'text-slate-950 font-bold' : ''}`}>
                        {tab.shortLabel}
                      </span>
                      <span className={`relative z-10 hidden sm:block truncate ${isActive ? 'text-slate-950 font-bold' : ''}`}>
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
                        <div className="space-y-1.5">
                          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Team A Name
                          </span>
                          <AutocompleteInput
                            maxLength={60}
                            value={teamAName}
                            ariaLabel="Team A Name"
                            options={teamAOptions}
                            onChange={(val) => {
                              setTeamAName(val);
                              setFormError(null);
                            }}
                            onSelectOption={(opt) => {
                              if (opt.meta && !teamAShort.trim()) {
                                setTeamAShort(opt.meta);
                              }
                            }}
                            inputClassName={`w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                              formError && !teamAName.trim()
                                ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                                : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                            }`}
                            placeholder="e.g. Royal Challengers Bangalore"
                          />
                        </div>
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
                        <div className="space-y-1.5">
                          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Team B Name
                          </span>
                          <AutocompleteInput
                            maxLength={60}
                            value={teamBName}
                            ariaLabel="Team B Name"
                            options={teamBOptions}
                            onChange={(val) => {
                              setTeamBName(val);
                              setFormError(null);
                            }}
                            onSelectOption={(opt) => {
                              if (opt.meta && !teamBShort.trim()) {
                                setTeamBShort(opt.meta);
                              }
                            }}
                            inputClassName={`w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                              formError && !teamBName.trim()
                                ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                                : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                            }`}
                            placeholder="e.g. Delhi Royals"
                          />
                        </div>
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
                        <div className="p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl w-full sm:w-fit">
                          <div className="relative grid grid-cols-5">
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-y-0 left-0 w-1/5 rounded-lg bg-white dark:bg-[#070E20] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${FORMAT_PILL_TRANSLATE[format]}`}
                            />
                            {FORMAT_ORDER.map((fmt) => {
                              const isActive = format === fmt;
                              return (
                                <button
                                  key={fmt}
                                  type="button"
                                  aria-pressed={isActive}
                                  onClick={() => handleFormatChange(fmt)}
                                  className={`relative z-10 min-h-[38px] px-1.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                    isActive
                                      ? 'text-[#0A1D3D] dark:text-white'
                                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                                  }`}
                                >
                                  <span className="sm:hidden">{FORMAT_SHORT_LABELS[fmt]}</span>
                                  <span className="hidden sm:inline">{FORMAT_LABELS[fmt]}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div
                          className={`grid transition-[grid-template-columns,grid-template-rows,gap] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            format === 'TEST'
                              ? 'grid-cols-1 grid-rows-[0fr_auto] gap-y-0 sm:grid-cols-[0fr_1fr] sm:grid-rows-1 sm:gap-x-0'
                              : 'grid-cols-1 grid-rows-[1fr_auto] gap-y-4 sm:grid-cols-[1fr_1fr] sm:grid-rows-1 sm:gap-x-4'
                          }`}
                        >
                          <div
                            aria-hidden={format === 'TEST'}
                            className={`overflow-hidden min-h-0 min-w-0 transition-opacity duration-200 ${
                              format === 'TEST' ? 'opacity-0 pointer-events-none' : 'opacity-100'
                            }`}
                          >
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 sm:whitespace-nowrap">
                              Overs per Innings
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={100}
                                tabIndex={format === 'TEST' ? -1 : 0}
                                disabled={format !== 'CUSTOM'}
                                value={oversLimit}
                                onChange={(e) => {
                                  if (format !== 'CUSTOM') return;
                                  setOversLimit(Number(e.target.value));
                                  setFormError(null);
                                }}
                                className={`mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border rounded-xl focus:outline-none transition-colors ${NUMERIC_INPUT_NO_SPIN} ${
                                  format !== 'CUSTOM'
                                    ? 'bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700/80 cursor-not-allowed'
                                    : formError &&
                                        (!Number.isFinite(Number(oversLimit)) ||
                                          Number(oversLimit) < 1 ||
                                          Number(oversLimit) > 100)
                                      ? 'bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border-red-500 focus:border-red-600 dark:border-red-500'
                                      : 'bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                                }`}
                              />
                              {format !== 'CUSTOM' && format !== 'TEST' && (
                                <span className="mt-1 block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                  Fixed for {format}. Select Custom to edit overs.
                                </span>
                              )}
                            </label>
                          </div>
                          <label className="block min-w-0 text-xs font-semibold text-slate-700 dark:text-slate-300">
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

                        <AnimatePresence initial={false}>
                          {format === 'TEST' && (
                            <motion.div
                              key="test-match-config-panel"
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                              className="overflow-hidden"
                            >
                              <div className="pt-4">
                                <TestMatchSetupSection
                                  config={testConfig}
                                  onChange={(next) => {
                                    setTestConfig(next);
                                    setOversLimit(next.oversPerDay);
                                    setFormError(null);
                                  }}
                                />
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* Match Visibility (Default Public) */}
                      <div className="pt-1 space-y-2">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Match Visibility
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setVisibility('public')}
                            className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                              visibility === 'public'
                                ? 'bg-blue-50/90 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20'
                                : 'bg-white dark:bg-[#070E20] border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-700'
                            }`}
                          >
                            <Globe
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                visibility === 'public'
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0A1D3D] dark:text-white">
                                Public (Default)
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                Partners can watch &amp; co-score this match on the Partnership page.
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setVisibility('private')}
                            className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                              visibility === 'private'
                                ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-600 dark:border-slate-400 ring-1 ring-slate-500/20'
                                : 'bg-white dark:bg-[#070E20] border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'
                            }`}
                          >
                            <Lock
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                visibility === 'private'
                                  ? 'text-slate-800 dark:text-white'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0A1D3D] dark:text-white">
                                Private
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                Only visible to you. Completely hidden from partners.
                              </p>
                            </div>
                          </button>
                        </div>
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
                                ? 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-blue-600 dark:border-blue-700'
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
                                ? 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-blue-600 dark:border-blue-700'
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
                                ? 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-blue-600 dark:border-blue-700'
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
                                ? 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white border-blue-600 dark:border-blue-700'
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
                      <div className="space-y-1.5">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Striker (Opener 1)
                        </span>
                        <AutocompleteInput
                          maxLength={50}
                          value={opener1Name}
                          ariaLabel="Striker (Opener 1)"
                          options={opener1Options}
                          openOnFocus
                          onChange={(val) => {
                            setOpener1Name(val);
                            setFormError(null);
                          }}
                          placeholder="e.g. R. Sharma"
                          inputClassName={`w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                            formError && !opener1Name.trim()
                              ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                          }`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Non-Striker (Opener 2)
                        </span>
                        <AutocompleteInput
                          maxLength={50}
                          value={opener2Name}
                          ariaLabel="Non-Striker (Opener 2)"
                          options={opener2Options}
                          openOnFocus
                          onChange={(val) => {
                            setOpener2Name(val);
                            setFormError(null);
                          }}
                          placeholder="e.g. S. Gill"
                          inputClassName={`w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                            formError && !opener2Name.trim()
                              ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                          }`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Opening Bowler
                        </span>
                        <AutocompleteInput
                          maxLength={50}
                          value={openingBowlerName}
                          ariaLabel="Opening Bowler"
                          options={openingBowlerOptions}
                          openOnFocus
                          onChange={(val) => {
                            setOpeningBowlerName(val);
                            setFormError(null);
                          }}
                          placeholder="e.g. J. Bumrah"
                          inputClassName={`w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border rounded-xl focus:outline-none transition-colors ${
                            formError && !openingBowlerName.trim()
                              ? 'border-red-500 focus:border-red-600 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700 focus:border-blue-800 dark:focus:border-blue-500'
                          }`}
                        />
                      </div>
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
                  className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  key="btn-start-match"
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleStartMatchClick}
                  className="min-h-[44px] px-6 py-2.5 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 text-sm font-bold rounded-xl shadow-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>{isSubmitting ? 'Starting...' : 'Start Match'}</span>
                  <ArrowRight className="w-4 h-4 text-slate-950" />
                </button>
              )}
            </div>
          </div>
        </form>
    </div>
  );
}
