import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { motion } from 'motion/react';
import { FormErrorBanner } from './FormErrorBanner';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface AuthGateModalProps {
  isOpen: boolean;
  mode: 'login' | 'signup';
  errorMessage: string | null;
  isSigningIn: boolean;
  onClose: () => void;
  onGoogleSignIn: () => void;
  onSwitchMode: (mode: 'login' | 'signup') => void;
}

export function AuthGateModal({
  isOpen,
  mode,
  errorMessage,
  isSigningIn,
  onClose,
  onGoogleSignIn,
  onSwitchMode,
}: AuthGateModalProps) {
  const [rememberHint, setRememberHint] = useState(true);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-white dark:bg-[#0C162C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="auth-dialog-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-white"
            >
              {mode === 'login' ? 'Log in to Pavilion Scorer' : 'Create your scorer account'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              {mode === 'login'
                ? 'Sign in with Google to access your saved matches and scorecards.'
                : 'Register with your Google account to save live matches and view history across devices.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#0A1D3D] dark:hover:text-white rounded-xl hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode toggle: Login vs Sign Up with sliding pill */}
        <div className="mt-6 grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => onSwitchMode('login')}
            className={`relative py-2 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'text-[#0A1D3D] dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
            }`}
          >
            {mode === 'login' && (
              <motion.span
                layoutId="auth-mode-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 bg-white dark:bg-[#060C1A] rounded-lg shadow-sm"
              />
            )}
            <span className="relative z-10">Log in</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('signup')}
            className={`relative py-2 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'signup'
                ? 'text-[#0A1D3D] dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
            }`}
          >
            {mode === 'signup' && (
              <motion.span
                layoutId="auth-mode-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 bg-white dark:bg-[#060C1A] rounded-lg shadow-sm"
              />
            )}
            <span className="relative z-10">Sign up</span>
          </button>
        </div>

        {errorMessage && (
          <div className="mt-4">
            <FormErrorBanner message={errorMessage} compact />
          </div>
        )}

        <div className="mt-6 space-y-4">
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onGoogleSignIn}
            className="w-full min-h-[48px] px-4 py-3 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-3"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>
              {isSigningIn
                ? 'Connecting to Google...'
                : mode === 'login'
                  ? 'Log in with Google'
                  : 'Sign up with Google'}
            </span>
          </button>

          <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberHint}
              onChange={(e) => setRememberHint(e.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 rounded-[5px] border flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/40 ${
                rememberHint
                  ? 'bg-blue-600 border-blue-600 dark:bg-blue-500 dark:border-blue-500 text-white'
                  : 'bg-blue-100/70 border-blue-500 dark:bg-blue-950/70 dark:border-blue-400 text-blue-600 dark:text-blue-400'
              }`}
            >
              {rememberHint && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
            <span>Sync live scorecards and completed match history automatically</span>
          </label>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Want to test the scorer first?</span>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-[#0A1D3D] dark:text-white hover:text-blue-700 dark:hover:text-blue-300 hover:underline whitespace-nowrap transition-colors"
          >
            Continue locally
          </button>
        </div>
      </motion.div>
    </div>
  );
}
