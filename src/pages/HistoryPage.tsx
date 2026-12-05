import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  FileJson,
  FileSpreadsheet,
  History,
  Lock,
  ScanLine,
  Search,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useEcoAuth } from '../components/AuthBridge';
import { MATERIAL_META, MaterialIcon } from '../components/MaterialIcon';
import { scansApi } from '../lib/api';
import {
  buildHistoryCsv,
  buildHistoryJson,
  triggerFileDownload,
} from '../lib/exportHistory';
import { getMessages } from '../lib/i18n';
import { lookupDisposalTip } from '../lib/tips';
import {
  WASTE_CLASSES,
  type AppPage,
  type LanguageCode,
  type RegionCode,
  type ScanRecord,
  type TipsConfig,
  type WasteClass,
} from '../types';

type SortField = 'created_at' | 'predicted_class' | 'confidence' | 'item_name';
type SortDirection = 'asc' | 'desc';

interface HistoryPageProps {
  tipsConfig: TipsConfig;
  region: RegionCode;
  language: LanguageCode;
  onNavigate: (page: AppPage) => void;
}

export function HistoryPage({
  tipsConfig,
  region,
  language,
  onNavigate,
}: HistoryPageProps) {
  const { user, getToken } = useEcoAuth();
  const msg = getMessages(language);

  const [allScans, setAllScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<WasteClass | 'all'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadScans = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const list = await scansApi.list(getToken);
      setAllScans(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load your scan history.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, getToken]);

  useEffect(() => {
    loadScans();
  }, [loadScans]);

  const breakdown = useMemo(() => {
    const counts: Record<WasteClass, number> = {
      cardboard: 0,
      glass: 0,
      metal: 0,
      paper: 0,
      plastic: 0,
      trash: 0,
    };
    for (const scan of allScans) {
      counts[scan.predicted_class] = (counts[scan.predicted_class] || 0) + 1;
    }
    return counts;
  }, [allScans]);

  const visibleScans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const fromTs = fromDate ? Date.parse(fromDate) : null;
    const toTs = toDate ? Date.parse(toDate) + 86_400_000 : null;

    const filtered = allScans.filter((scan) => {
      if (classFilter !== 'all' && scan.predicted_class !== classFilter) {
        return false;
      }
      const createdTs = Date.parse(scan.created_at);
      if (fromTs && !Number.isNaN(fromTs) && createdTs < fromTs) {
        return false;
      }
      if (toTs && !Number.isNaN(toTs) && createdTs > toTs) {
        return false;
      }
      if (q) {
        const tip = lookupDisposalTip(
          tipsConfig,
          scan.predicted_class,
          (scan.region as RegionCode) || region,
          language
        );
        const searchable = [
          scan.item_name,
          scan.predicted_class,
          msg.classes[scan.predicted_class],
          scan.corrected_class || '',
          scan.corrected_class ? msg.classes[scan.corrected_class] : '',
          tip.binName,
          new Date(scan.created_at).toLocaleDateString(),
        ]
          .join(' ')
          .toLowerCase();
        if (!searchable.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'created_at':
          cmp = Date.parse(a.created_at) - Date.parse(b.created_at);
          break;
        case 'predicted_class':
          cmp = a.predicted_class.localeCompare(b.predicted_class);
          break;
        case 'confidence':
          cmp = a.confidence - b.confidence;
          break;
        case 'item_name':
          cmp = (a.item_name || '').localeCompare(b.item_name || '');
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [
    allScans,
    searchQuery,
    classFilter,
    fromDate,
    toDate,
    sortField,
    sortDir,
    tipsConfig,
    region,
    language,
    msg.classes,
  ]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'created_at' || field === 'confidence' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#1E8E5A] dark:text-[#34B377]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#1E8E5A] dark:text-[#34B377]" aria-hidden="true" />
    );
  };

  const handleExportCsv = () => {
    const csv = buildHistoryCsv(visibleScans, tipsConfig, region, language);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `ecosort-history-${stamp}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    const json = buildHistoryJson(visibleScans, tipsConfig, region, language);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(json, `ecosort-history-${stamp}.json`, 'application/json;charset=utf-8;');
  };

  const handleDeleteOne = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await scansApi.remove(getToken, id);
      setAllScans((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete scan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    setLoading(true);
    setError(null);
    try {
      await scansApi.clearAll(getToken);
      setAllScans([]);
      setConfirmClearAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear scan history.');
    } finally {
      setLoading(false);
    }
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() || classFilter !== 'all' || fromDate || toDate
  );

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#1E8E5A] dark:bg-emerald-950/60 dark:text-[#34B377]">
            <Lock className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-slate-50">
            Sign in to view your scan history
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Your scan log is saved in-app per account. Sign in to search, sort, and export your recycling records as CSV or JSON.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-[#1E8E5A] px-6 text-sm font-semibold text-white hover:bg-[#167448]"
            >
              Sign in or create account
            </button>
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-300 dark:border-slate-700 px-6 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Back to scanner
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      {/* Header + Export & Clear Actions */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Scan history
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Search, sort, and export all items saved under your account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={visibleScans.length === 0}
            onClick={handleExportCsv}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151F1B] px-4 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#1E8E5A] dark:text-[#34B377]" aria-hidden="true" />
            Export CSV
          </button>

          <button
            type="button"
            disabled={visibleScans.length === 0}
            onClick={handleExportJson}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151F1B] px-4 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <FileJson className="h-4 w-4 text-[#1E8E5A] dark:text-[#34B377]" aria-hidden="true" />
            Export JSON
          </button>

          {allScans.length > 0 &&
            (!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/70 px-4 text-sm font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Clear all
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                >
                  Confirm delete ({allScans.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            ))}
        </div>
      </div>

      {/* Summary card */}
      <section
        aria-label="Scan summary"
        className="mt-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-3">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total items scanned
            </p>
            <p className="mt-1 font-mono-tabular text-4xl font-bold text-slate-900 dark:text-slate-50">
              {allScans.length}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-9 lg:grid-cols-6">
            {WASTE_CLASSES.map((cls) => {
              const count = breakdown[cls];
              const share =
                allScans.length > 0 ? Math.round((count / allScans.length) * 100) : 0;
              return (
                <div key={cls} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-1">
                      {msg.classes[cls]}
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {count}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${MATERIAL_META[cls].barColor}`}
                      style={{ width: `${share}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section
        aria-label="Search and filter scan history"
        className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F9F8] dark:bg-[#151F1B] p-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
      >
        <div className="sm:col-span-2 lg:col-span-4">
          <label
            htmlFor="history-search"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Search scans
          </label>
          <div className="relative mt-1.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item, material, or bin…"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none"
            />
          </div>
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="history-class-filter"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Material type
          </label>
          <select
            id="history-class-filter"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as WasteClass | 'all')}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none"
          >
            <option value="all">All materials</option>
            {WASTE_CLASSES.map((cls) => (
              <option key={cls} value={cls}>
                {msg.classes[cls]}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="history-from-date"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            From date
          </label>
          <input
            id="history-from-date"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none"
          />
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="history-to-date"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            To date
          </label>
          <input
            id="history-to-date"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E8E5A] focus:outline-none"
          />
        </div>

        <div className="lg:col-span-1">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setClassFilter('all');
                setFromDate('');
                setToDate('');
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Reset
            </button>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-900 dark:text-rose-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadScans}
            className="font-semibold underline whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Tabular History Table */}
      <section aria-label="Scan history table" className="mt-6">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading history">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B]"
              />
            ))}
          </div>
        ) : visibleScans.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              {allScans.length === 0 ? (
                <History className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Search className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {allScans.length === 0
                ? 'No scans saved yet'
                : 'No scans match your search or filters'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {allScans.length === 0
                ? 'Scan your first waste item while signed in to build your searchable recycling table.'
                : 'Try clearing the search query, broadening the date range, or choosing All materials.'}
            </p>
            {allScans.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('scan')}
                className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#1E8E5A] px-5 text-sm font-semibold text-white hover:bg-[#167448]"
              >
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                Scan an item
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B]">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Showing <strong className="font-mono-tabular text-slate-800 dark:text-slate-200">{visibleScans.length}</strong> of{' '}
                <strong className="font-mono-tabular text-slate-800 dark:text-slate-200">{allScans.length}</strong> scans
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Exports reflect current view
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F7F9F8] dark:bg-[#0D1411]/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th
                      scope="col"
                      aria-sort={
                        sortField === 'item_name'
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="py-3.5 pl-5 pr-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('item_name')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                      >
                        Item
                        {renderSortIcon('item_name')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === 'predicted_class'
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="px-3 py-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('predicted_class')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                      >
                        Material type
                        {renderSortIcon('predicted_class')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === 'confidence'
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="px-3 py-3.5 text-right"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('confidence')}
                        className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                      >
                        Confidence
                        {renderSortIcon('confidence')}
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Disposal bin
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortField === 'created_at'
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="px-3 py-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort('created_at')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                      >
                        Date &amp; time
                        {renderSortIcon('created_at')}
                      </button>
                    </th>
                    <th scope="col" className="py-3.5 pl-3 pr-5 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {visibleScans.map((scan) => {
                    const meta = MATERIAL_META[scan.predicted_class];
                    const tip = lookupDisposalTip(
                      tipsConfig,
                      scan.predicted_class,
                      (scan.region as RegionCode) || region,
                      language
                    );
                    const formattedDate = new Date(scan.created_at).toLocaleDateString(
                      undefined,
                      {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      }
                    );

                    return (
                      <tr
                        key={scan.id}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-center gap-3">
                            {scan.image_path && scan.image_path.startsWith('data:image/') ? (
                              <img
                                src={scan.image_path}
                                alt={`${scan.item_name} thumbnail`}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 shrink-0 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                              />
                            ) : (
                              <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.bgLight} ${meta.bgDark} ${meta.textLight} ${meta.textDark}`}
                              >
                                <MaterialIcon material={scan.predicted_class} className="h-5 w-5" />
                              </div>
                            )}
                            <span className="max-w-[180px] truncate font-medium text-slate-900 dark:text-slate-100">
                              {scan.item_name || msg.classes[scan.predicted_class]}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-3.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {msg.classes[scan.predicted_class]}
                          </div>
                          {scan.corrected_class && (
                            <div className="mt-0.5 text-xs text-[#1E8E5A] dark:text-[#34B377]">
                              Corrected: {msg.classes[scan.corrected_class]}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3.5 text-right font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                          {(scan.confidence * 100).toFixed(1)}%
                        </td>

                        <td className="px-3 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                          {tip.binName}
                        </td>

                        <td className="px-3 py-3.5 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formattedDate}
                        </td>

                        <td className="py-3.5 pl-3 pr-5 text-right">
                          <button
                            type="button"
                            disabled={busyId === scan.id}
                            onClick={() => handleDeleteOne(scan.id)}
                            aria-label={`Delete ${scan.item_name} scan from ${formattedDate}`}
                            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
