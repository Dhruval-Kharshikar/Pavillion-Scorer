import { useState } from 'react';
import {
  Check,
  Crown,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { BillingCycle, PRO_PLAN_CONFIG } from '../types/subscription';
import {
  cancelRazorpaySubscription,
  CheckoutCancelledError,
  startRazorpayProCheckout,
  syncRazorpaySubscription,
} from '../services/razorpayCheckout';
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
  const [loading, setLoading] = useState(false);
  const [managingAction, setManagingAction] = useState<'cancel' | 'sync' | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const price =
    cycle === 'monthly'
      ? `₹${PRO_PLAN_CONFIG.priceMonthlyINR}`
      : `₹${PRO_PLAN_CONFIG.priceYearlyINR}`;

  const periodLabel = cycle === 'monthly' ? '/ month' : '/ year';

  const hasAutopaySub = Boolean(subscription?.subscriptionId);
  const isAutopayRenewing =
    Boolean(isPro && hasAutopaySub && subscription?.autoRenew !== false && !subscription?.cancelAtCycleEnd);
  const isAutopayCanceledAtEnd =
    Boolean(isPro && hasAutopaySub && (subscription?.cancelAtCycleEnd || subscription?.autoRenew === false));

  const validUntilStr = subscription?.validUntilMs
    ? new Date(subscription.validUntilMs).toLocaleDateString()
    : '';

  const handlePayWithRazorpay = async () => {
    if (!user) {
      onClose();
      onOpenAuth('login');
      return;
    }

    if (isAdmin) {
      setSuccessMessage('Your admin account already has lifetime unlimited Pro access!');
      return;
    }

    if (isAutopayRenewing) {
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await startRazorpayProCheckout(cycle, user.uid);
      const nextDateStr = updated.validUntilMs
        ? new Date(updated.validUntilMs).toLocaleDateString()
        : '';
      setSuccessMessage(
        `Pavilion Pro Autopay activated! Next billing date${nextDateStr ? `: ${nextDateStr}` : ' confirmed'}.`
      );
    } catch (err) {
      if (err instanceof CheckoutCancelledError) {
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to complete Razorpay autopay checkout right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancelAutopay = async () => {
    if (!user || !subscription?.subscriptionId) return;
    setManagingAction('cancel');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await cancelRazorpaySubscription(user.uid, subscription.subscriptionId);
      setConfirmCancel(false);
      const endDateStr = updated.validUntilMs
        ? new Date(updated.validUntilMs).toLocaleDateString()
        : '';
      setSuccessMessage(
        `Autopay canceled. Your Pro AI access remains active${endDateStr ? ` until ${endDateStr}` : ' through the end of this billing cycle'} with no further charges.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to cancel autopay right now. Please try again.'
      );
    } finally {
      setManagingAction(null);
    }
  };

  const handleSyncStatus = async () => {
    if (!user || !subscription?.subscriptionId) return;
    setManagingAction('sync');
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await syncRazorpaySubscription(user.uid, subscription.subscriptionId);
      const nextDateStr = updated.validUntilMs
        ? new Date(updated.validUntilMs).toLocaleDateString()
        : '';
      if (updated.status === 'active') {
        setSuccessMessage(
          `Subscription synced: Active${nextDateStr ? ` through ${nextDateStr}` : ''}.`
        );
      } else {
        setSuccessMessage('Subscription synced: No active recurring plan on Razorpay.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to sync status right now.'
      );
    } finally {
      setManagingAction(null);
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
                  Pavilion Pro — Autopay Subscription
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

            {/* Active Subscription Banner + Autopay Management */}
            {!isAdmin && isPro && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 text-xs text-emerald-900 dark:text-emerald-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <span className="font-bold">
                        {isAutopayRenewing
                          ? 'Pavilion Pro Autopay Active'
                          : isAutopayCanceledAtEnd
                            ? 'Pavilion Pro Active (Canceled)'
                            : 'Pavilion Pro Active'}
                      </span>
                      {validUntilStr && (
                        <span className="text-emerald-700 dark:text-emerald-300">
                          {isAutopayRenewing
                            ? ` · Next billing ${validUntilStr}`
                            : ` · Ends ${validUntilStr}`}
                        </span>
                      )}
                    </div>
                  </div>

                  {hasAutopaySub && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSyncStatus()}
                        disabled={managingAction !== null}
                        className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-emerald-900/40 border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-white dark:hover:bg-emerald-900/70 inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${managingAction === 'sync' ? 'animate-spin' : ''}`}
                        />
                        <span>Sync Status</span>
                      </button>

                      {isAutopayRenewing && !confirmCancel && (
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(true)}
                          disabled={managingAction !== null}
                          className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 disabled:opacity-60"
                        >
                          Cancel Autopay
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {confirmCancel && isAutopayRenewing && (
                  <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-700 dark:text-slate-200 font-medium">
                      Stop auto-renewal? You keep full Pro AI access until {validUntilStr || 'cycle end'}.
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        disabled={managingAction === 'cancel'}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
                      >
                        Keep Autopay
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCancelAutopay()}
                        disabled={managingAction === 'cancel'}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        {managingAction === 'cancel' && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        <span>Confirm Cancel</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Billing cycle switcher */}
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
                  Monthly Autopay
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
                  <span>Yearly Autopay</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                    Save 33%
                  </span>
                </button>
              </div>

              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>UPI AutoPay · Cards</span>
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
                      ₹0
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

              {/* Plan 2: Pavilion Pro Autopay */}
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
                      <span>Auto-renews each cycle · Cancel anytime</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-2 space-y-1.5">
                  <button
                    type="button"
                    onClick={handlePayWithRazorpay}
                    disabled={loading || isAdmin || isAutopayRenewing}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Setting up Autopay...</span>
                      </>
                    ) : isAdmin ? (
                      <>
                        <Crown className="w-3.5 h-3.5 text-amber-300" />
                        <span>Admin Access (Free)</span>
                      </>
                    ) : !user ? (
                      <span>Sign In to Start Autopay</span>
                    ) : isAutopayRenewing ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Autopay Active</span>
                      </>
                    ) : isPro ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Restart Autopay ({price}{cycle === 'monthly' ? '/mo' : '/yr'})</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Start Autopay — {price}{cycle === 'monthly' ? '/mo' : '/yr'}</span>
                      </>
                    )}
                  </button>
                  {!isAdmin && (
                    <p className="text-[10px] text-center text-slate-500 dark:text-slate-400">
                      Secured by Razorpay Subscriptions · Cancel autopay anytime
                    </p>
                  )}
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

            {/* Footer Note */}
            <div className="pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Auto-renews · Cancel anytime</span>
              <span>·</span>
              <span>Verified server-side via Razorpay</span>
              <span>·</span>
              <span>Scoring is always 100% free</span>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
