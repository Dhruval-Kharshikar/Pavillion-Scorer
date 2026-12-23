import { useState } from 'react';
import {
  Check,
  Crown,
  Loader2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { BillingCycle, PRO_PLAN_CONFIG } from '../types/subscription';
import { activateProSubscription, cancelProSubscription } from '../services/subscriptionService';
import { useSubscriptionAccess } from '../utils/admin';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  initialMessage?: string | null;
}

export function SubscriptionModal({
  isOpen,
  onClose,
  onOpenAuth,
  initialMessage,
}: SubscriptionModalProps) {
  const { user, isAdmin, isPro, subscription } = useSubscriptionAccess();
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const price =
    currency === 'INR'
      ? cycle === 'monthly'
        ? `₹${PRO_PLAN_CONFIG.priceMonthlyINR}`
        : `₹${PRO_PLAN_CONFIG.priceYearlyINR}`
      : cycle === 'monthly'
        ? `$${PRO_PLAN_CONFIG.priceMonthlyUSD}`
        : `$${PRO_PLAN_CONFIG.priceYearlyUSD}`;

  const periodLabel = cycle === 'monthly' ? '/ month' : '/ year';

  const handleSubscribe = async () => {
    if (!user) {
      onClose();
      onOpenAuth('login');
      return;
    }

    if (isAdmin) {
      setSuccessMessage('Your admin account already has lifetime unlimited Pro access!');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const orderId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await activateProSubscription(user.uid, cycle, orderId);
      setSuccessMessage(
        `🎉 Welcome to Pavilion Pro! Your ${cycle} AI access plan is now active.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to activate subscription right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!user) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      await cancelProSubscription(user.uid);
      setSuccessMessage('Your subscription has been canceled. Pro access will end at period close.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to cancel subscription.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pricing-modal-title"
          className="relative w-full max-w-2xl bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/60 rounded-2xl shadow-2xl overflow-hidden my-auto"
        >
          {/* Header Bar */}
          <div className="px-5 py-4 sm:px-6 sm:py-5 bg-gradient-to-r from-blue-700 via-blue-600 to-[#0A1D3D] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
                <Crown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 id="pricing-modal-title" className="font-display text-base sm:text-lg font-bold leading-tight">
                  Pavilion Pro — AI Access Plan
                </h2>
                <p className="text-xs text-blue-100 truncate">
                  Live AI Commentary in 24 languages &amp; AI MVP Analysis
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto thin-scrollbar">
            {initialMessage && (
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs text-blue-800 dark:text-sky-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
                <span>{initialMessage}</span>
              </div>
            )}

            {/* Admin Notice */}
            {isAdmin && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
                <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <span className="font-bold">Admin Account Verified:</span> You have permanent, unlimited free access to all Pavilion Pro AI features.
                </div>
              </div>
            )}

            {/* Active Subscription Banner */}
            {!isAdmin && isPro && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold">Pavilion Pro Active</span>
                    {subscription?.validUntilMs && (
                      <span className="text-emerald-700 dark:text-emerald-300">
                        {' '}· Valid until {new Date(subscription.validUntilMs).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={loading}
                  className="text-[11px] font-semibold text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 underline"
                >
                  Cancel Plan
                </button>
              </div>
            )}

            {/* Billing cycle & currency switchers */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setCycle('monthly')}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    cycle === 'monthly'
                      ? 'bg-white dark:bg-blue-600 text-[#0A1D3D] dark:text-white shadow-xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setCycle('yearly')}
                  className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                    cycle === 'yearly'
                      ? 'bg-white dark:bg-blue-600 text-[#0A1D3D] dark:text-white shadow-xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <span>Yearly</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                    Save 33%
                  </span>
                </button>
              </div>

              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setCurrency('INR')}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    currency === 'INR'
                      ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-sky-300 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  ₹ INR
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    currency === 'USD'
                      ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-sky-300 font-bold shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  $ USD
                </button>
              </div>
            </div>

            {/* Plans Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              {/* Plan 1: Free Clubhouse */}
              <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#070E20]/60 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
                      Clubhouse
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                      FREE FOREVER
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="font-display text-2xl font-extrabold text-[#0A1D3D] dark:text-white">
                      {currency === 'INR' ? '₹0' : '$0'}
                    </span>
                    <span className="text-xs text-slate-500">always free</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Full match scoring console, full scorecards &amp; match history.
                  </p>

                  <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                      <span>Ball-by-ball scoring &amp; 1-tap undo</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                      <span>Full innings scorecards &amp; worm graphs</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                      <span>End-of-over summaries</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                      <span>Deterministic player ratings out of 10.0</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                      <span>Live spectator read-only sharing</span>
                    </li>
                    <li className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
                      <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>AI Live Commentary (Locked)</span>
                    </li>
                    <li className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
                      <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>AI MVP Analysis &amp; Verdicts (Locked)</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-2">
                  <div className="w-full py-2 px-3 text-center rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                    {!isPro ? 'Current Plan' : 'Free Included'}
                  </div>
                </div>
              </div>

              {/* Plan 2: Pavilion Pro */}
              <div className="relative p-4 sm:p-5 rounded-xl border-2 border-blue-600 dark:border-blue-500 bg-white dark:bg-[#0B1838] shadow-lg flex flex-col justify-between space-y-4">
                <div className="absolute -top-3 right-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-extrabold text-[10px] tracking-wide shadow-sm flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-slate-950" />
                  <span>AI POWERED</span>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-[#0A1D3D] dark:text-white flex items-center gap-1.5">
                      <span>Pavilion Pro</span>
                      <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                    </h3>
                  </div>

                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="font-display text-3xl font-extrabold text-[#0A1D3D] dark:text-white">
                      {price}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{periodLabel}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Full AI commentary in 24 languages &amp; AI MVP analysis.
                  </p>

                  <ul className="mt-4 space-y-2 text-xs text-slate-800 dark:text-slate-200">
                    <li className="flex items-center gap-2">
                      <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="font-semibold">AI Live Commentary in 24 languages</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="font-semibold">AI Match MVP &amp; player verdicts</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>English, Hinglish + 22 Indian regional languages</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Automatic commentary after every ball</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Fair-use cap: 1,500 deliveries / month</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleSubscribe}
                    disabled={loading || isAdmin || isPro}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Activating...</span>
                      </>
                    ) : isAdmin ? (
                      <>
                        <Crown className="w-3.5 h-3.5 text-amber-300" />
                        <span>Admin Access (Free)</span>
                      </>
                    ) : isPro ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-white" />
                        <span>Plan Active</span>
                      </>
                    ) : !user ? (
                      <span>Sign In to Unlock Pro</span>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Upgrade to Pro ({price})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Error or Success notification */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
                {errorMessage}
              </div>
            )}
            {successMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                {successMessage}
              </div>
            )}

            {/* FAQ Note */}
            <div className="pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Cancel anytime with 1 tap</span>
              <span>·</span>
              <span>Instant activation</span>
              <span>·</span>
              <span>Local scoring is always 100% free</span>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
