import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Crown,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Moon,
  Pencil,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  compressAvatarFileToDataUrl,
  deleteUserAccountAndData,
  updateUserAvatarInFirestore,
  updateUsernameInFirestore,
} from '../services/profileService';
import { useSubscriptionAccess } from '../utils/admin';
import {
  RECOMMENDED_AVATARS,
  resolveUserAvatarUrl,
  resolveUserDisplayName,
  USERNAME_ALLOWED_HINT,
  USERNAME_DISALLOWED_CHARS_REGEX,
  UserProfileData,
  validateUsername,
} from '../utils/profilePresets';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { UserAvatar } from './UserAvatar';

interface ProfileViewProps {
  user: User | null;
  userProfile: UserProfileData | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
  onOpenSubscription: (message?: string) => void;
  onBack: () => void;
}

export function ProfileView({
  user,
  userProfile,
  theme,
  onToggleTheme,
  onOpenAuth,
  onSignOut,
  onAccountDeleted,
  onOpenSubscription,
  onBack,
}: ProfileViewProps) {
  const { isPro, isAdmin, subscription } = useSubscriptionAccess();
  const resolvedName = resolveUserDisplayName(userProfile, user);
  const resolvedAvatarUrl = resolveUserAvatarUrl(userProfile, user);

  const [usernameInput, setUsernameInput] = useState(resolvedName);
  const [usernameCharNotice, setUsernameCharNotice] = useState<string | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);
  const [usernameSaved, setUsernameSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [savingAvatarId, setSavingAvatarId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useBodyScrollLock(editProfileOpen);
  useBodyScrollLock(logoutConfirmOpen);
  useBodyScrollLock(deleteConfirmOpen);

  useEffect(() => {
    setUsernameInput(resolvedName);
  }, [resolvedName]);

  useEffect(() => {
    if (!user) {
      setEditProfileOpen(false);
      setLogoutConfirmOpen(false);
      setDeleteConfirmOpen(false);
    }
  }, [user]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteConfirmOpen && !deletingAccount) {
          setDeleteConfirmOpen(false);
        } else if (logoutConfirmOpen) {
          setLogoutConfirmOpen(false);
        } else if (editProfileOpen && !uploadingPhoto && !savingUsername) {
          setEditProfileOpen(false);
        }
      }
    };
    if (editProfileOpen || logoutConfirmOpen || deleteConfirmOpen) {
      document.addEventListener('keydown', handleEsc);
      return () => document.removeEventListener('keydown', handleEsc);
    }
    return undefined;
  }, [
    editProfileOpen,
    logoutConfirmOpen,
    deleteConfirmOpen,
    deletingAccount,
    uploadingPhoto,
    savingUsername,
  ]);

  const handleSaveUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const validation = validateUsername(usernameInput);
    if (!validation.valid) {
      setProfileError(validation.error || USERNAME_ALLOWED_HINT);
      return;
    }
    setProfileError(null);
    setUsernameCharNotice(null);
    setUsernameSaved(false);
    setSavingUsername(true);
    try {
      await updateUsernameInFirestore(user, usernameInput);
      setUsernameSaved(true);
      window.setTimeout(() => setUsernameSaved(false), 2200);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to save username right now.'
      );
    } finally {
      setSavingUsername(false);
    }
  };

  const handleSelectPreset = async (presetId: string) => {
    if (!user) return;
    setProfileError(null);
    setSavingAvatarId(presetId);
    try {
      await updateUserAvatarInFirestore(user, { source: 'preset', presetId });
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not update profile photo.'
      );
    } finally {
      setSavingAvatarId(null);
    }
  };

  const handleUseGooglePhoto = async () => {
    if (!user) return;
    setProfileError(null);
    setSavingAvatarId('google');
    try {
      await updateUserAvatarInFirestore(user, { source: 'google' });
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not restore Google profile photo.'
      );
    } finally {
      setSavingAvatarId(null);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    setProfileError(null);
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      await updateUserAvatarInFirestore(user, { source: 'upload', dataUrl });
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to upload this photo.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (!user || deletingAccount) return;
    if (deletePhrase.trim().toUpperCase() !== 'DELETE') return;
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      await deleteUserAccountAndData(user, {
        activeSubscriptionId:
          subscription?.status === 'active' &&
          subscription.autoRenew !== false &&
          !subscription.cancelAtCycleEnd
            ? subscription.subscriptionId
            : undefined,
        hasProAi: isPro,
      });
      setDeleteConfirmOpen(false);
      onAccountDeleted();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to delete account right now. Please try signing in again.';
      setDeleteError(msg);
    } finally {
      setDeletingAccount(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 space-y-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            title="Go back"
            className="p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white">
            Profile &amp; Settings
          </h1>
        </div>

        <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <UserAvatar sizeClass="w-16 h-16 mx-auto" guestFallback />
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
              Sign in to manage your scorer profile
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Customize your username, pick or upload a profile photo, view your Pavilion Pro status, and sync scorecards across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm inline-flex items-center gap-2 shadow-sm transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </button>
        </div>

        <section aria-labelledby="guest-settings-heading" className="space-y-3">
          <div className="px-1">
            <h2
              id="guest-settings-heading"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0A1D3D] dark:text-white"
            >
              Settings
            </h2>
          </div>
          <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
                  Appearance
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Switch between light and dark scoreboard mode
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? (
                  <>
                    <Moon className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Dark Mode</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Light Mode</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const usernameValidation = validateUsername(usernameInput);
  const isUsernameDirty =
    usernameValidation.valid && usernameInput !== resolvedName;
  const activePresetId =
    userProfile?.avatarSource === 'preset' ? userProfile.avatarPresetId : undefined;

  const renewalLabel =
    !isAdmin && isPro && subscription?.validUntilMs
      ? `Active until ${new Date(subscription.validUntilMs).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })}`
      : isAdmin
        ? 'Admin account with unlimited AI commentary & MVP'
        : isPro
          ? 'AI commentary & Match MVP ratings unlocked'
          : 'Free plan — upgrade for AI commentary & Match MVP';

  return (
    <div className="max-w-4xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12 space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          title="Go back"
          className="p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white leading-tight">
            Profile &amp; Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Customize your scorer identity and manage your account preferences.
          </p>
        </div>
      </div>

      {/* Identity Overview / Name Division */}
      <section className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-start">
          <button
            type="button"
            onClick={() => {
              setProfileError(null);
              setUsernameCharNotice(null);
              setUsernameSaved(false);
              setUsernameInput(resolvedName);
              setEditProfileOpen(true);
            }}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-600 dark:text-sky-400 hover:text-blue-700 dark:hover:text-sky-300 hover:underline whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 rounded"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>Edit profile</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
          <UserAvatar
            src={resolvedAvatarUrl}
            name={resolvedName}
            sizeClass="w-20 h-20 sm:w-24 sm:h-24"
            textClass="text-xl sm:text-2xl"
            className="ring-2 ring-blue-200 dark:ring-blue-800/80 shadow-md self-start sm:self-center"
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0A1D3D] dark:text-white truncate">
                {resolvedName}
              </h2>
              {(isPro || isAdmin) && (
                <span
                  title={isAdmin ? 'Admin — Pavilion Pro Active' : 'Pavilion Pro Member'}
                  className="inline-flex items-center shrink-0"
                >
                  <Crown
                    aria-label="Pro member"
                    className="w-5 h-5 text-amber-400 fill-amber-400/25 shrink-0"
                  />
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 min-w-0">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{user.email || 'No email linked'}</span>
            </div>

            <p className="text-xs font-semibold text-blue-700 dark:text-sky-300">
              {isAdmin
                ? 'Admin · Pavilion Pro Active'
                : isPro
                  ? 'Pavilion Pro Active'
                  : 'Clubhouse Account (Free)'}
            </p>
          </div>
        </div>
      </section>

      {/* Account Settings Section */}
      <section aria-labelledby="profile-settings-heading" className="space-y-3">
        <div className="px-1">
          <h2
            id="profile-settings-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0A1D3D] dark:text-white"
          >
            Settings
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Theme preferences, plan details, session controls, and account removal.
          </p>
        </div>

        <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl shadow-xs overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
          {/* 1. Appearance (Dark/Light Mode) */}
          <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
                Appearance
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose Light or Dark theme for scoreboards and pitch controls
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Moon className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Dark Mode</span>
                </>
              ) : (
                <>
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Light Mode</span>
                </>
              )}
            </button>
          </div>

          {/* 2. Subscription / Pro Plan */}
          <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
                  {isAdmin
                    ? 'Admin Access'
                    : isPro
                      ? 'Pavilion Pro Plan'
                      : 'Pavilion Pro Upgrade'}
                </p>
                {(isPro || isAdmin) && (
                  <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {renewalLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenSubscription()}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                isPro || isAdmin
                  ? 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
              }`}
            >
              {!isPro && !isAdmin && <Sparkles className="w-3.5 h-3.5 shrink-0" />}
              <span>{isPro || isAdmin ? 'Manage Plan' : 'Upgrade to Pro'}</span>
            </button>
          </div>

          {/* 3. Log Out Account */}
          <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
                Log out account
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                End your session on this device while keeping all saved cloud data
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Log Out</span>
            </button>
          </div>

          {/* 4. Delete Account */}
          <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-4 bg-red-50/40 dark:bg-red-950/15">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                Delete account
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Permanently remove your profile, matches, rivalries, and partnership links
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeletePhrase('');
                setDeleteError(null);
                setDeleteConfirmOpen(true);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete Account</span>
            </button>
          </div>
          </div>
      </section>

      {/* Edit Profile Modal (Username & Profile Photo Customization) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {editProfileOpen && (
              <motion.div
                key="edit-profile-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => {
                  if (!uploadingPhoto && !savingUsername) setEditProfileOpen(false);
                }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-profile-modal-title"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0B152C] border border-blue-200/80 dark:border-blue-900/60 rounded-2xl shadow-2xl"
                >
                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={resolvedAvatarUrl}
                          name={resolvedName}
                          sizeClass="w-12 h-12"
                          textClass="text-base"
                          className="ring-2 ring-blue-200 dark:ring-blue-800/80 shrink-0"
                        />
                        <div className="min-w-0">
                          <h2
                            id="edit-profile-modal-title"
                            className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white"
                          >
                            Edit profile
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {resolvedName}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={uploadingPhoto || savingUsername}
                        onClick={() => setEditProfileOpen(false)}
                        aria-label="Close edit profile dialog"
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {profileError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
                      >
                        {profileError}
                      </div>
                    )}

                    {/* Username Form */}
                    <form onSubmit={handleSaveUsername} className="space-y-2">
                      <label
                        htmlFor="profile-username-input"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Username
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          id="profile-username-input"
                          type="text"
                          maxLength={40}
                          value={usernameInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const filtered = raw.replace(USERNAME_DISALLOWED_CHARS_REGEX, '');
                            if (filtered !== raw) {
                              setUsernameCharNotice(USERNAME_ALLOWED_HINT);
                            } else {
                              setUsernameCharNotice(null);
                            }
                            setUsernameInput(filtered);
                            setUsernameSaved(false);
                          }}
                          placeholder="e.g. dhruval.1_pro@club"
                          className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E20] text-sm font-medium text-[#0A1D3D] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500"
                        />
                        <button
                          type="submit"
                          disabled={savingUsername || !isUsernameDirty}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                        >
                          {savingUsername ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Saving...</span>
                            </>
                          ) : usernameSaved ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span>Saved</span>
                            </>
                          ) : (
                            <span>Save Username</span>
                          )}
                        </button>
                      </div>
                      {usernameCharNotice ? (
                        <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          {usernameCharNotice}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Allowed characters: letters (a-z, A-Z), numbers (0-9), @, ., and _ (max 40).
                        </p>
                      )}
                    </form>

                    {/* Profile Photo Picker */}
                    <div className="border-t border-slate-100 dark:border-slate-800/80 pt-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div>
                          <h3 className="text-sm font-bold text-[#0A1D3D] dark:text-white">
                            Profile Photo
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Upload your photo or choose a recommended avatar.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleFileChange}
                            className="sr-only"
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploadingPhoto}
                            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            {uploadingPhoto ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                          </button>

                          {user.photoURL && userProfile?.avatarSource !== 'google' && (
                            <button
                              type="button"
                              onClick={handleUseGooglePhoto}
                              disabled={savingAvatarId === 'google'}
                              className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              {savingAvatarId === 'google' ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" />
                              )}
                              <span>Google Photo</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Recommended by App
                        </p>
                        <div className="grid grid-cols-3 gap-2.5">
                          {RECOMMENDED_AVATARS.map((preset) => {
                            const isSelected = activePresetId === preset.id;
                            const isSavingThis = savingAvatarId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => handleSelectPreset(preset.id)}
                                disabled={Boolean(savingAvatarId) || uploadingPhoto}
                                aria-pressed={isSelected}
                                className={`group relative flex flex-col items-center gap-1.5 p-1.5 rounded-2xl border transition-all text-center ${
                                  isSelected
                                    ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/25 ring-2 ring-amber-400/70'
                                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E20] hover:border-blue-400 dark:hover:border-blue-600'
                                }`}
                              >
                                <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-slate-900">
                                  <img
                                    src={preset.src}
                                    alt={preset.label}
                                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                                  />
                                  {isSavingThis && (
                                    <div className="absolute inset-0 bg-slate-950/55 flex items-center justify-center">
                                      <Loader2 className="w-5 h-5 text-white animate-spin" />
                                    </div>
                                  )}
                                  {isSelected && !isSavingThis && (
                                    <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-sm">
                                      <Check className="w-3 h-3 stroke-[3]" />
                                    </div>
                                  )}
                                </div>
                                <span className="text-[11px] font-semibold text-[#0A1D3D] dark:text-slate-200 leading-tight truncate w-full px-0.5">
                                  {preset.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={uploadingPhoto || savingUsername}
                        onClick={() => setEditProfileOpen(false)}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Logout Confirmation Warning Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {logoutConfirmOpen && (
              <motion.div
                key="profile-logout-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setLogoutConfirmOpen(false)}
                role="dialog"
                aria-modal="true"
                aria-labelledby="profile-logout-title"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden"
                >
                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h2
                            id="profile-logout-title"
                            className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                          >
                            Log out of your account?
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {user.email || resolvedName}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLogoutConfirmOpen(false)}
                        aria-label="Close warning dialog"
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Warning: Logging out will end your current session and hide cloud-synced matches, rivalries, partnerships, and Pavilion Pro features on this device until you sign back in.
                    </p>

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setLogoutConfirmOpen(false)}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLogoutConfirmOpen(false);
                          onSignOut();
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors inline-flex items-center gap-1.5"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Delete Account Warning Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {deleteConfirmOpen && (
              <motion.div
                key="profile-delete-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => {
                  if (!deletingAccount) setDeleteConfirmOpen(false);
                }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="profile-delete-title"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md bg-white dark:bg-[#0B152C] border border-red-200 dark:border-red-900/70 rounded-2xl shadow-2xl overflow-hidden"
                >
                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h2
                            id="profile-delete-title"
                            className="font-display text-base sm:text-lg font-bold text-red-700 dark:text-red-300"
                          >
                            Permanently delete account?
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {user.email || resolvedName}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={deletingAccount}
                        onClick={() => setDeleteConfirmOpen(false)}
                        aria-label="Close delete warning dialog"
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      This action cannot be undone. All your cloud matches, scorecards, rivalries, partner invite codes, and profile settings will be permanently erased
                      {subscription?.status === 'active' &&
                      subscription.autoRenew !== false &&
                      !subscription.cancelAtCycleEnd
                        ? ', and any active Razorpay autopay renewal will be cancelled.'
                        : '.'}
                    </p>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="confirm-delete-input"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Type <span className="font-mono font-bold text-red-600 dark:text-red-400">DELETE</span> to confirm
                      </label>
                      <input
                        id="confirm-delete-input"
                        type="text"
                        value={deletePhrase}
                        disabled={deletingAccount}
                        onChange={(e) => setDeletePhrase(e.target.value)}
                        placeholder="DELETE"
                        autoComplete="off"
                        className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/70 bg-slate-50 dark:bg-[#070E20] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/50"
                      />
                    </div>

                    {deleteError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                      >
                        {deleteError}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={deletingAccount}
                        onClick={() => setDeleteConfirmOpen(false)}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E20] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={
                          deletingAccount ||
                          deletePhrase.trim().toUpperCase() !== 'DELETE'
                        }
                        onClick={handleConfirmDeleteAccount}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-sm transition-colors inline-flex items-center gap-1.5"
                      >
                        {deletingAccount ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            <span>Deleting...</span>
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-4 h-4 shrink-0" />
                            <span>Delete Forever</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
