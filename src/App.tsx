import {
  History,
  Info,
  ScanLine,
  Settings,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EcoAuthProvider, useEcoAuth } from './components/AuthBridge';
import { fetchAuthConfig, profileApi } from './lib/api';
import { getMessages } from './lib/i18n';
import {
  FALLBACK_METRICS_CONFIG,
  FALLBACK_TIPS_CONFIG,
  fetchMetricsConfig,
  fetchTipsConfig,
} from './lib/tips';
import { AboutPage } from './pages/AboutPage';
import { AccountPage } from './pages/AccountPage';
import { HistoryPage } from './pages/HistoryPage';
import { ScanPage } from './pages/ScanPage';
import { SettingsPage } from './pages/SettingsPage';
import type {
  AppPage,
  LanguageCode,
  MetricsConfig,
  RegionCode,
  TipsConfig,
  UserProfile,
} from './types';

function pageFromPath(pathname: string): AppPage {
  switch (pathname.replace(/\/+$/, '') || '/') {
    case '/history':
      return 'history';
    case '/about':
      return 'about';
    case '/settings':
      return 'settings';
    case '/account':
      return 'account';
    default:
      return 'scan';
  }
}

function pathFromPage(page: AppPage): string {
  return page === 'scan' ? '/' : `/${page}`;
}

function readPreference<T extends string>(key: string, fallback: T): T {
  try {
    const val = window.localStorage.getItem(key);
    return (val as T) || fallback;
  } catch {
    return fallback;
  }
}

function EcoSortShell() {
  const { user, getToken } = useEcoAuth();

  const [page, setPage] = useState<AppPage>(() =>
    typeof window !== 'undefined' ? pageFromPath(window.location.pathname) : 'scan'
  );
  const [region, setRegion] = useState<RegionCode>(() =>
    readPreference<RegionCode>('ecosort:region', 'generic')
  );
  const [language, setLanguage] = useState<LanguageCode>(() =>
    readPreference<LanguageCode>('ecosort:lang', 'en')
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem('ecosort:dark');
      if (stored !== null) return stored === 'true';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const [tipsConfig, setTipsConfig] = useState<TipsConfig>(FALLBACK_TIPS_CONFIG);
  const [metricsConfig, setMetricsConfig] = useState<MetricsConfig | null>(
    FALLBACK_METRICS_CONFIG
  );
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const msg = getMessages(language);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('ecosort:dark', String(darkMode));
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem('ecosort:region', region);
      window.localStorage.setItem('ecosort:lang', language);
    } catch {
      // Ignore storage errors
    }
  }, [region, language]);

  useEffect(() => {
    const onPopState = () => setPage(pageFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPage: AppPage) => {
    setPage(nextPage);
    const nextPath = pathFromPage(nextPage);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchTipsConfig().then((cfg) => {
      if (mounted) setTipsConfig(cfg);
    });

    setMetricsLoading(true);
    fetchMetricsConfig()
      .then((cfg) => {
        if (mounted) {
          setMetricsConfig(cfg);
          setMetricsError(null);
        }
      })
      .catch(() => {
        if (mounted) {
          setMetricsConfig(FALLBACK_METRICS_CONFIG);
          setMetricsError(null);
        }
      })
      .finally(() => {
        if (mounted) setMetricsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Load EcoSort user profile whenever Clerk user signs in
  useEffect(() => {
    let mounted = true;
    if (!user) {
      setProfile(null);
      return;
    }
    profileApi
      .get(getToken)
      .then((loaded) => {
        if (!mounted) return;
        setProfile(loaded);
        if (loaded.region && loaded.region !== 'generic') {
          setRegion(loaded.region);
        }
      })
      .catch(() => {
        // Profile will retry when visited in Account page
      });
    return () => {
      mounted = false;
    };
  }, [user, getToken]);

  const handleUpdateProfileConsent = async (shareCorrections: boolean) => {
    if (!user) return;
    const updated = await profileApi.update(getToken, {
      share_corrections: shareCorrections,
    });
    setProfile(updated);
  };

  const navItems: Array<{ id: AppPage; label: string; icon: typeof ScanLine }> = [
    { id: 'scan', label: msg.navScan, icon: ScanLine },
    { id: 'history', label: msg.navHistory, icon: History },
    { id: 'about', label: msg.navAbout, icon: Info },
    { id: 'settings', label: msg.navSettings, icon: Settings },
  ];

  const accountLabel = user
    ? profile?.display_name || user.fullName || msg.account
    : msg.signIn;

  return (
    <div className="flex min-h-dvh flex-col bg-white text-slate-900 dark:bg-[#0D1411] dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#1E8E5A] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Top Navigation Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 border-b border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#0D1411]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('scan')}
            className="text-lg font-bold tracking-tight text-[#1E8E5A] dark:text-[#34B377] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E8E5A]"
          >
            EcoSort
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-[#1E8E5A] text-slate-950 dark:border-[#34B377] dark:text-white font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('account')}
              className={`inline-flex min-h-[38px] md:min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                user
                  ? 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                  : 'bg-[#1E8E5A] text-white hover:bg-[#167448]'
              }`}
            >
              {user && <User className="h-4 w-4" aria-hidden="true" />}
              <span className="max-w-[110px] truncate">{accountLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 pb-20 md:pb-12">
        {page === 'scan' && (
          <ScanPage
            tipsConfig={tipsConfig}
            region={region}
            language={language}
            profile={profile}
            onUpdateProfileConsent={handleUpdateProfileConsent}
            onNavigate={navigate}
          />
        )}
        {page === 'history' && (
          <HistoryPage
            tipsConfig={tipsConfig}
            region={region}
            language={language}
            onNavigate={navigate}
          />
        )}
        {page === 'about' && (
          <AboutPage
            metrics={metricsConfig}
            metricsLoading={metricsLoading}
            metricsError={metricsError}
            tipsConfig={tipsConfig}
            region={region}
            language={language}
          />
        )}
        {page === 'settings' && (
          <SettingsPage
            tipsConfig={tipsConfig}
            region={region}
            onRegionChange={setRegion}
            darkMode={darkMode}
            onDarkModeChange={setDarkMode}
            language={language}
            onLanguageChange={setLanguage}
          />
        )}
        {page === 'account' && (
          <AccountPage
            profile={profile}
            tipsConfig={tipsConfig}
            region={region}
            onProfileUpdate={setProfile}
            onRegionSync={setRegion}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-slate-200/80 dark:border-slate-800/80 py-6">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 text-xs text-slate-500 dark:text-slate-400">
          <p>EcoSort — Smart recycling guidance</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => navigate('about')}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              Model &amp; limitations
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              Regional rules
            </button>
          </div>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D1411]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid h-14 grid-cols-4 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-[#1E8E5A] dark:text-[#34B377] font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  const [publishableKey, setPublishableKey] = useState<string>(
    () => (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '').trim()
  );
  const [configLoaded, setConfigLoaded] = useState<boolean>(
    () => Boolean((import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '').trim())
  );

  useEffect(() => {
    let mounted = true;
    fetchAuthConfig()
      .then((cfg) => {
        if (!mounted) return;
        if (cfg.clerkPublishableKey) {
          setPublishableKey(cfg.clerkPublishableKey);
        }
      })
      .finally(() => {
        if (mounted) setConfigLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (!configLoaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-white dark:bg-[#0D1411]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1E8E5A] border-t-transparent" />
      </div>
    );
  }

  return (
    <EcoAuthProvider publishableKey={publishableKey}>
      <EcoSortShell />
    </EcoAuthProvider>
  );
}
