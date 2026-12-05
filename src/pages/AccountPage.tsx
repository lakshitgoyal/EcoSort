import { SignIn, SignUp, UserProfile as ClerkUserProfile } from '@clerk/react';
import {
  KeyRound,
  LogOut,
  ShieldAlert,
  User,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useEcoAuth } from '../components/AuthBridge';
import { profileApi } from '../lib/api';
import type { RegionCode, TipsConfig, UserProfile } from '../types';

interface AccountPageProps {
  profile: UserProfile | null;
  tipsConfig: TipsConfig;
  region: RegionCode;
  onProfileUpdate: (profile: UserProfile) => void;
  onRegionSync: (region: RegionCode) => void;
}

export function AccountPage({
  profile,
  tipsConfig,
  region,
  onProfileUpdate,
  onRegionSync,
}: AccountPageProps) {
  const { clerkEnabled, isLoaded, user, getToken, signOut } = useEcoAuth();

  const [authView, setAuthView] = useState<'signin' | 'signup'>('signin');
  const [showClerkProfile, setShowClerkProfile] = useState(false);

  const [editName, setEditName] = useState(profile?.display_name || user?.fullName || '');
  const [editRegion, setEditRegion] = useState<RegionCode>(profile?.region || region);
  const [shareCorrections, setShareCorrections] = useState(
    Boolean(profile?.share_corrections)
  );
  const [keepImages, setKeepImages] = useState(Boolean(profile?.keep_images));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setEditName(profile?.display_name || user?.fullName || '');
    setEditRegion(profile?.region || region);
    setShareCorrections(Boolean(profile?.share_corrections));
    setKeepImages(Boolean(profile?.keep_images));
  }, [profile, user?.fullName, region]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const updated = await profileApi.update(getToken, {
        display_name: editName,
        region: editRegion,
        share_corrections: shareCorrections,
        keep_images: keepImages,
      });
      onProfileUpdate(updated);
      onRegionSync(updated.region);
      setNotice('Profile preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE to permanently remove your account and all scan data.');
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await profileApi.deleteAccount(getToken);
      await signOut();
      setDeleteConfirmText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  // Clerk keys not yet added to environment secrets
  if (!clerkEnabled) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#1E8E5A] dark:bg-emerald-950/60 dark:text-[#34B377]">
            <KeyRound className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Clerk authentication ready
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Sign-in, sign-up, password reset, and per-account scan history are wired for Clerk. Add{' '}
            <code className="font-mono-tabular text-xs font-semibold text-slate-900 dark:text-slate-100">
              CLERK_PUBLISHABLE_KEY
            </code>{' '}
            and{' '}
            <code className="font-mono-tabular text-xs font-semibold text-slate-900 dark:text-slate-100">
              CLERK_SECRET_KEY
            </code>{' '}
            in Settings &gt; Secrets to enable accounts.
          </p>
        </div>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-12 sm:px-6">
        <div className="h-96 animate-pulse rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B]" />
      </div>
    );
  }

  // Signed-out Clerk Auth UI
  if (!user) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-8 sm:px-6 lg:py-12">
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 dark:bg-[#151F1B] p-1">
          <button
            type="button"
            onClick={() => setAuthView('signin')}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition-colors ${
              authView === 'signin'
                ? 'bg-white dark:bg-[#0D1411] text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setAuthView('signup')}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition-colors ${
              authView === 'signup'
                ? 'bg-white dark:bg-[#0D1411] text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Create account
          </button>
        </div>

        <div className="flex justify-center">
          {authView === 'signin' ? (
            <SignIn routing="hash" />
          ) : (
            <SignUp routing="hash" />
          )}
        </div>
      </div>
    );
  }

  // Signed-in Profile, Preferences & Deletion
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:py-10 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#1E8E5A] dark:bg-emerald-950/60 dark:text-[#34B377]">
            <User className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {profile?.display_name || user.fullName || 'Your profile'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowClerkProfile((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {showClerkProfile ? 'Hide security settings' : 'Password & security'}
          </button>

          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {showClerkProfile && (
        <div className="flex justify-center overflow-x-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-4">
          <ClerkUserProfile routing="hash" />
        </div>
      )}

      {/* EcoSort Profile & Privacy Preferences */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6 space-y-5"
      >
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Recycling &amp; privacy preferences
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Display name
            </label>
            <input
              id="profile-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="profile-region"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Default recycling region
            </label>
            <select
              id="profile-region"
              value={editRegion}
              onChange={(e) => setEditRegion(e.target.value as RegionCode)}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none"
            >
              {tipsConfig.regions.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-5">
          <label className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={keepImages}
              onChange={(e) => setKeepImages(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1E8E5A] focus:ring-[#1E8E5A]"
            />
            <span>
              <strong className="block font-semibold">Keep private scan thumbnails</strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Save compact photo thumbnails with your account history. Off by default.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={shareCorrections}
              onChange={(e) => setShareCorrections(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1E8E5A] focus:ring-[#1E8E5A]"
            />
            <span>
              <strong className="block font-semibold">Share “Wrong result?” corrections</strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Allow EcoSort to store your material label corrections to improve model training accuracy.
              </span>
            </span>
          </label>
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-xs font-medium text-[#1E8E5A] dark:text-[#34B377]">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#1E8E5A] px-6 text-sm font-semibold text-white hover:bg-[#167448] disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </form>

      {/* Danger Zone: Delete Account & All Data */}
      <section className="rounded-3xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 p-6">
        <div className="flex items-start gap-3">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400"
            aria-hidden="true"
          />
          <div className="flex-1">
            <h2 className="text-base font-bold text-rose-950 dark:text-rose-100">
              Delete account and all data
            </h2>
            <p className="mt-1 text-sm text-rose-900/80 dark:text-rose-200/80">
              Permanently deletes your Clerk account, recycling preferences, scan history, and any saved thumbnails. This cannot be undone.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                aria-label="Type DELETE to confirm account deletion"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE to confirm"
                className="min-h-[44px] flex-1 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-[#0D1411] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:border-rose-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAccount}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 whitespace-nowrap"
              >
                {deleting ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
