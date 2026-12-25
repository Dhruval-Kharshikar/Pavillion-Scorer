import { useEffect, useState, FormEvent } from 'react';
import { Globe, Lock, X } from 'lucide-react';
import { motion } from 'motion/react';
import { CricketMatch, MatchFormat, MatchVisibility } from '../types/cricket';
import {
  deriveShortCode,
  EditMatchDetailsInput,
  formatOvers,
  getActiveInnings,
  getAllInningsList,
  getMinAllowedOvers,
  isTestMatch,
} from '../utils/scoringEngine';
import { FormErrorBanner } from './FormErrorBanner';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

const EDIT_FORMAT_ORDER: MatchFormat[] = ['T10', 'T20', 'ODI', 'CUSTOM', 'TEST'];
const EDIT_FORMAT_LABELS: Record<MatchFormat, string> = {
  T10: 'T10',
  T20: 'T20',
  ODI: 'ODI',
  CUSTOM: 'Custom',
  TEST: 'Test',
};

interface EditMatchModalProps {
  isOpen: boolean;
  match: CricketMatch;
  onClose: () => void;
  onSave: (details: EditMatchDetailsInput) => void;
}

export function EditMatchModal({
  isOpen,
  match,
  onClose,
  onSave,
}: EditMatchModalProps) {
  useBodyScrollLock(isOpen);

  const activeInnings = getActiveInnings(match);
  const initialFormat: MatchFormat = isTestMatch(match) ? 'TEST' : match.format;
  const [format, setFormat] = useState<MatchFormat>(initialFormat);
  const testMode = format === 'TEST';
  const maxOversAllowed = testMode ? 200 : 100;

  const currentStriker = activeInnings?.batters.find(
    (b) => b.id === activeInnings.strikerId
  );
  const currentNonStriker = activeInnings?.batters.find(
    (b) => b.id === activeInnings.nonStrikerId
  );
  const currentBowler = activeInnings?.bowlers.find(
    (b) => b.id === activeInnings.bowlerId
  );

  const minOvers = getMinAllowedOvers(match);
  const allInnings = getAllInningsList(match).map((e) => e.innings);
  const maxLegalBalls = Math.max(0, ...allInnings.map((i) => i.legalBalls));

  const [teamAName, setTeamAName] = useState(match.teamAName);
  const [teamAShort, setTeamAShort] = useState(match.teamAShort);
  const [teamBName, setTeamBName] = useState(match.teamBName);
  const [teamBShort, setTeamBShort] = useState(match.teamBShort);
  const [oversLimit, setOversLimit] = useState(String(match.oversLimit));
  const [visibility, setVisibility] = useState<MatchVisibility>(
    match.visibility === 'private' ? 'private' : 'public'
  );
  const [strikerName, setStrikerName] = useState(currentStriker?.name || '');
  const [nonStrikerName, setNonStrikerName] = useState(
    currentNonStriker?.name || ''
  );
  const [bowlerName, setBowlerName] = useState(currentBowler?.name || '');
  const [error, setError] = useState<string | null>(null);
  const [errorShake, setErrorShake] = useState(0);

  const showError = (msg: string) => {
    setError(msg);
    setErrorShake((k) => k + 1);
  };

  useEffect(() => {
    if (!isOpen) return;
    const inn = getActiveInnings(match);
    const str = inn?.batters.find((b) => b.id === inn.strikerId);
    const nonStr = inn?.batters.find((b) => b.id === inn.nonStrikerId);
    const bwl = inn?.bowlers.find((b) => b.id === inn.bowlerId);

    setFormat(isTestMatch(match) ? 'TEST' : match.format);
    setTeamAName(match.teamAName);
    setTeamAShort(match.teamAShort);
    setTeamBName(match.teamBName);
    setTeamBShort(match.teamBShort);
    setOversLimit(String(match.oversLimit));
    setVisibility(match.visibility === 'private' ? 'private' : 'public');
    setStrikerName(str?.name || '');
    setNonStrikerName(nonStr?.name || '');
    setBowlerName(bwl?.name || '');
    setError(null);
  }, [isOpen, match]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!teamAName.trim() || !teamBName.trim()) {
      showError('Please enter names for both teams.');
      return;
    }
    if (!teamAShort.trim() || !teamBShort.trim()) {
      showError('Please enter short codes for both teams.');
      return;
    }
    const parsedOvers = Math.round(Number(oversLimit));
    if (!Number.isFinite(parsedOvers) || parsedOvers < minOvers) {
      showError(
        `Overs cannot be less than current completed (${minOvers} ${
          minOvers === 1 ? 'over' : 'overs'
        }).`
      );
      return;
    }
    if (parsedOvers > maxOversAllowed) {
      showError(
        testMode
          ? 'Overs per day cannot exceed 200.'
          : 'Overs per innings cannot exceed 100.'
      );
      return;
    }
    if (
      (currentStriker && !strikerName.trim()) ||
      (currentNonStriker && !nonStrikerName.trim()) ||
      (currentBowler && !bowlerName.trim())
    ) {
      showError('Current batsman and bowler names cannot be empty.');
      return;
    }

    onSave({
      format,
      teamAName: teamAName.trim() || match.teamAName,
      teamAShort:
        teamAShort.trim().toUpperCase() ||
        deriveShortCode(teamAName) ||
        match.teamAShort,
      teamBName: teamBName.trim() || match.teamBName,
      teamBShort:
        teamBShort.trim().toUpperCase() ||
        deriveShortCode(teamBName) ||
        match.teamBShort,
      oversLimit: parsedOvers,
      visibility,
      strikerName: strikerName.trim(),
      nonStrikerName: nonStrikerName.trim(),
      bowlerName: bowlerName.trim(),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-match-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl"
      >
        <div className="px-6 py-4 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-4">
          <div>
            <h2 id="edit-match-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Edit Match Details
            </h2>
            <p className="text-xs text-slate-500 dark:text-blue-200 mt-0.5">
              Update teams, short codes, overs, and current players.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit match modal"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 dark:text-blue-100 dark:hover:text-white dark:hover:bg-white/15 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5">
          {/* Team A & B */}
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
                    if (error) setError(null);
                  }}
                  className="mt-1 w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Team A Short Code
                <input
                  type="text"
                  maxLength={10}
                  value={teamAShort}
                  onChange={(e) => {
                    setTeamAShort(e.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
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
                    if (error) setError(null);
                  }}
                  className="mt-1 w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Team B Short Code
                <input
                  type="text"
                  maxLength={10}
                  value={teamBShort}
                  onChange={(e) => {
                    setTeamBShort(e.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                />
              </label>
            </div>
          </div>

          {/* Match Format */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Match Format
            </span>
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90">
              {EDIT_FORMAT_ORDER.map((fmt) => {
                const isActive = format === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setFormat(fmt);
                      if (fmt === 'TEST' && Number(oversLimit) < 50) {
                        setOversLimit('90');
                      }
                      if (error) setError(null);
                    }}
                    className={`min-h-[36px] px-1.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors ${
                      isActive
                        ? 'bg-white dark:bg-[#070E20] text-[#0A1D3D] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                    }`}
                  >
                    {EDIT_FORMAT_LABELS[fmt]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Overs Limit */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {testMode ? 'Overs per Day' : 'Overs per Innings'}
              <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">
                (Min {minOvers} | Bowled {formatOvers(maxLegalBalls)} ov)
              </span>
              <input
                type="number"
                inputMode="numeric"
                required
                min={minOvers}
                max={maxOversAllowed}
                value={oversLimit}
                onChange={(e) => {
                  setOversLimit(e.target.value);
                  if (error) setError(null);
                }}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </label>
          </div>

          {/* Match Visibility */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Match Visibility
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVisibility('public')}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  visibility === 'public'
                    ? 'bg-blue-600 text-white border-blue-600 dark:bg-blue-700 dark:border-blue-600'
                    : 'bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-800'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Public</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibility('private')}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  visibility === 'private'
                    ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-950 dark:border-slate-200'
                    : 'bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Private</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {visibility === 'public'
                ? 'Visible to your connected partners on the Partnership page.'
                : 'Hidden from all partners. Only visible to you.'}
            </p>
          </div>

          {/* Current Batsmen & Bowler */}
          {(currentStriker || currentNonStriker || currentBowler) && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <p className="text-xs font-semibold text-[#0A1D3D] dark:text-blue-200">
                Current Players at Crease
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {currentStriker && (
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Striker
                    <input
                      type="text"
                      maxLength={50}
                      value={strikerName}
                      onChange={(e) => {
                        setStrikerName(e.target.value);
                        if (error) setError(null);
                      }}
                      className="mt-1 w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                    />
                  </label>
                )}
                {currentNonStriker && (
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Non-Striker
                    <input
                      type="text"
                      maxLength={50}
                      value={nonStrikerName}
                      onChange={(e) => {
                        setNonStrikerName(e.target.value);
                        if (error) setError(null);
                      }}
                      className="mt-1 w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                    />
                  </label>
                )}
                {currentBowler && (
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Current Bowler
                    <input
                      type="text"
                      maxLength={50}
                      value={bowlerName}
                      onChange={(e) => {
                        setBowlerName(e.target.value);
                        if (error) setError(null);
                      }}
                      className="mt-1 w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          <FormErrorBanner
            message={error}
            shakeKey={errorShake}
            compact
            onDismiss={() => setError(null)}
          />

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors"
            >
              Save Changes
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
