import React from 'react';
import { Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { TestMatchConfig } from '../types/cricket';
import { getDefaultFollowOnThreshold, getDefaultSessions } from '../utils/scoringEngine';

interface TestMatchSetupSectionProps {
  config: TestMatchConfig;
  onChange: (next: TestMatchConfig) => void;
}

const NUMERIC_INPUT_CLASS =
  'w-full px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

export const TestMatchSetupSection: React.FC<TestMatchSetupSectionProps> = ({
  config,
  onChange,
}) => {
  const totalScheduledOvers = config.totalDays * config.oversPerDay;

  const updateField = <K extends keyof TestMatchConfig>(key: K, value: TestMatchConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const handleDaysChange = (raw: string) => {
    const parsed = parseInt(raw, 10);
    const totalDays = Number.isFinite(parsed) ? Math.max(1, Math.min(10, parsed)) : 1;
    const followOnThreshold =
      config.followOnThreshold === getDefaultFollowOnThreshold(config.totalDays)
        ? getDefaultFollowOnThreshold(totalDays)
        : config.followOnThreshold;
    onChange({ ...config, totalDays, followOnThreshold });
  };

  const handleOversPerDayChange = (raw: string) => {
    const parsed = parseInt(raw, 10);
    const oversPerDay = Number.isFinite(parsed) ? Math.max(1, Math.min(200, parsed)) : 1;
    onChange({
      ...config,
      oversPerDay,
      sessions: getDefaultSessions(oversPerDay),
    });
  };

  const toggles: Array<{
    key: 'followOnEnabled' | 'declarationEnabled' | 'drawEnabled' | 'tieEnabled' | 'allowOversBeyondDaily';
    label: string;
    hint: string;
  }> = [
    {
      key: 'declarationEnabled',
      label: 'Allow Declarations',
      hint: 'Batting side can close an innings early',
    },
    {
      key: 'followOnEnabled',
      label: 'Follow-on Option',
      hint: 'Prompt after 2nd innings when deficit meets threshold',
    },
    {
      key: 'drawEnabled',
      label: 'Draw Result',
      hint: 'Allow match to end as a draw',
    },
    {
      key: 'tieEnabled',
      label: 'Tie Result',
      hint: 'Allow match to end as a tie when totals match',
    },
    {
      key: 'allowOversBeyondDaily',
      label: 'Play Beyond Daily Overs',
      hint: 'Continue innings past scheduled overs per day without pausing',
    },
  ];

  return (
    <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Test Match Configuration
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Total scheduled: <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">{totalScheduledOvers} overs</span> across {config.totalDays} {config.totalDays === 1 ? 'day' : 'days'}
          </p>
        </div>
      </div>

      {/* Duration & Daily Overs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Match Days (1–10)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={config.totalDays}
            onChange={(e) => handleDaysChange(e.target.value)}
            className={NUMERIC_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Overs Per Day
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={200}
            value={config.oversPerDay}
            onChange={(e) => handleOversPerDayChange(e.target.value)}
            className={NUMERIC_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Innings Per Team
          </label>
          <div className="p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="relative grid grid-cols-2">
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-lg bg-emerald-600 dark:bg-emerald-500 shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                  config.maxInningsPerTeam === 2 ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              {([1, 2] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={config.maxInningsPerTeam === n}
                  onClick={() => updateField('maxInningsPerTeam', n)}
                  className={`relative z-10 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                    config.maxInningsPerTeam === n
                      ? 'text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {n === 1 ? '1 Inn' : '2 Inn'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Follow-on threshold */}
      <AnimatePresence initial={false}>
        {config.followOnEnabled && config.maxInningsPerTeam === 2 && (
          <motion.div
            key="follow-on-threshold"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="sm:w-1/2 pb-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Follow-on Lead Threshold (runs)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={2000}
                value={config.followOnThreshold}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  updateField('followOnThreshold', Number.isFinite(v) ? Math.max(1, Math.min(2000, v)) : 1);
                }}
                className={NUMERIC_INPUT_CLASS}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Default for {config.totalDays}-day match: {getDefaultFollowOnThreshold(config.totalDays)} runs
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        {toggles.map((t) => {
          const checked = config[t.key];
          return (
            <label
              key={t.key}
              className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                checked
                  ? 'border-blue-500/60 dark:border-blue-500/60 bg-blue-50/50 dark:bg-blue-950/35'
                  : 'border-slate-200/80 dark:border-slate-700/70 bg-white dark:bg-slate-900/60 hover:border-blue-300 dark:hover:border-blue-700'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => updateField(t.key, e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`mt-0.5 h-4 w-4 shrink-0 rounded-[5px] border flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/40 ${
                  checked
                    ? 'bg-blue-600 border-blue-600 dark:bg-blue-500 dark:border-blue-500 text-white'
                    : 'bg-blue-100/70 border-blue-500 dark:bg-blue-950/70 dark:border-blue-400 text-blue-600 dark:text-blue-400'
                }`}
              >
                {checked && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {t.label}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {t.hint}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
};
