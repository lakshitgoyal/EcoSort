import { Globe, Languages, Moon, Sun } from 'lucide-react';
import { lookupDisposalTip } from '../lib/tips';
import type { LanguageCode, RegionCode, TipsConfig } from '../types';

interface SettingsPageProps {
  tipsConfig: TipsConfig;
  region: RegionCode;
  onRegionChange: (region: RegionCode) => void;
  darkMode: boolean;
  onDarkModeChange: (enabled: boolean) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
}

const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English (Default)' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
];

export function SettingsPage({
  tipsConfig,
  region,
  onRegionChange,
  darkMode,
  onDarkModeChange,
  language,
  onLanguageChange,
}: SettingsPageProps) {
  const previewTip = lookupDisposalTip(tipsConfig, 'cardboard', region, language);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:py-10 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
          Customize local recycling rules, appearance, and interface language.
        </p>
      </div>

      {/* Regional recycling rules */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#1E8E5A] dark:bg-emerald-950/60 dark:text-[#34B377]">
            <Globe className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex-1">
            <label
              htmlFor="settings-region-select"
              className="block text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Local recycling rules region
            </label>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Disposal tips adjust automatically where regional rules exist in{' '}
              <code className="font-mono-tabular text-xs">config/tips.json</code>.
            </p>

            <select
              id="settings-region-select"
              value={region}
              onChange={(e) => onRegionChange(e.target.value as RegionCode)}
              className="mt-4 min-h-[48px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-4 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none"
            >
              {tipsConfig.regions.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="mt-4 rounded-2xl bg-[#F7F9F8] dark:bg-[#0D1411] p-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Sample cardboard tip ({previewTip.binName})
              </p>
              <p className="mt-1">{previewTip.tipText}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Dark mode + Language */}
      <section className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B]">
        <div className="flex items-center justify-between gap-4 p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {darkMode ? (
                <Moon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Sun className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Dark mode
              </p>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                Reduce glare in low-light environments.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={darkMode}
            aria-label="Toggle dark mode"
            onClick={() => onDarkModeChange(!darkMode)}
            className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E8E5A] ${
              darkMode ? 'bg-[#1E8E5A]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-xs transition-transform ${
                darkMode ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Languages className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <label
                htmlFor="settings-language-select"
                className="block text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Language
              </label>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                Display interface labels and tips in your preferred language.
              </p>
            </div>
          </div>

          <select
            id="settings-language-select"
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
            className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-4 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none sm:w-56"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </section>
    </div>
  );
}
