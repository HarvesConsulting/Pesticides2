import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import {
  EU_DATASET_URL,
  EuActiveSubstance,
  EuDatasetPayload,
  EuSubstanceStatus,
  exportEuSubstancesToCsv,
  getDaysUntilEuExpiry,
  loadEuActiveSubstances,
  matchesEuSearchQuery,
} from '../services/euPesticidesService';
import CollapsibleInfo from './CollapsibleInfo';
import { getSafeExternalHref } from '../utils/safeUrl';

interface EuPesticidesDatabaseViewProps {
  initialSearchQuery?: string;
  onBackToPlan?: () => void;
}

const PAGE_SIZE = 50;

const EU_MEMBER_STATES: Array<{ code: string; uk: string; en: string }> = [
  { code: 'PL', uk: 'Польща (PL)', en: 'Poland (PL)' },
  { code: 'DE', uk: 'Німеччина (DE)', en: 'Germany (DE)' },
  { code: 'NL', uk: 'Нідерланди (NL)', en: 'Netherlands (NL)' },
  { code: 'FR', uk: 'Франція (FR)', en: 'France (FR)' },
  { code: 'ES', uk: 'Іспанія (ES)', en: 'Spain (ES)' },
  { code: 'IT', uk: 'Італія (IT)', en: 'Italy (IT)' },
  { code: 'HU', uk: 'Угорщина (HU)', en: 'Hungary (HU)' },
  { code: 'RO', uk: 'Румунія (RO)', en: 'Romania (RO)' },
  { code: 'SK', uk: 'Словаччина (SK)', en: 'Slovakia (SK)' },
  { code: 'CZ', uk: 'Чехія (CZ)', en: 'Czechia (CZ)' },
  { code: 'AT', uk: 'Австрія (AT)', en: 'Austria (AT)' },
  { code: 'BE', uk: 'Бельгія (BE)', en: 'Belgium (BE)' },
  { code: 'BG', uk: 'Болгарія (BG)', en: 'Bulgaria (BG)' },
  { code: 'LT', uk: 'Литва (LT)', en: 'Lithuania (LT)' },
  { code: 'EL', uk: 'Греція (EL)', en: 'Greece (EL)' },
  { code: 'PT', uk: 'Португалія (PT)', en: 'Portugal (PT)' },
];

type SpecialEuFilter = 'ALL' | 'cfs' | 'lowRisk' | 'basic' | 'micro' | 'expiringSoon';

const EuPesticidesDatabaseView: React.FC<EuPesticidesDatabaseViewProps> = ({
  initialSearchQuery = '',
  onBackToPlan,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [dataset, setDataset] = useState<EuDatasetPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const deferredSearch = useDeferredValue(searchQuery);
  const [statusFilter, setStatusFilter] = useState<'ALL' | EuSubstanceStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [specialFilter, setSpecialFilter] = useState<SpecialEuFilter>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setSearchQuery(initialSearchQuery);
  }, [initialSearchQuery]);

  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);
    setLoadError(null);
    loadEuActiveSubstances(false)
      .then((data) => {
        if (!isCancelled) {
          setDataset(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : isUk
                ? 'Не вдалося завантажити базу даних ЄС.'
                : 'Failed to load EU Pesticides database.'
          );
          setIsLoading(false);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [isUk]);

  const handleSyncLive = async () => {
    setIsSyncing(true);
    setSyncNotice(null);
    setLoadError(null);
    try {
      const fresh = await loadEuActiveSubstances(true);
      setDataset(fresh);
      setSyncNotice(
        fresh.sourceMode === 'live'
          ? isUk
            ? `Синхронізовано з data.europa.eu / DG SANTE (${fresh.count} речовин).`
            : `Synced live from data.europa.eu / DG SANTE (${fresh.count} substances).`
          : isUk
            ? `Завантажено локальний зріз (${fresh.count} речовин).`
            : `Loaded cached snapshot (${fresh.count} substances).`
      );
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : isUk
            ? 'Помилка синхронізації з data.europa.eu.'
            : 'Failed to sync from data.europa.eu.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const items = useMemo(() => dataset?.items || [], [dataset]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'en'));
  }, [items]);

  const stats = useMemo(() => {
    let approved = 0;
    let notApproved = 0;
    let pending = 0;
    let cfs = 0;
    let lowRisk = 0;
    for (const s of items) {
      if (s.status === 'Approved') approved += 1;
      else if (s.status === 'Pending') pending += 1;
      else notApproved += 1;

      if (s.cfs) cfs += 1;
      if (s.lowRisk) lowRisk += 1;
    }
    return {
      total: items.length,
      approved,
      notApproved,
      pending,
      cfs,
      lowRisk,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const nowMs = Date.now();
    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (countryFilter !== 'ALL' && !(item.countries || []).includes(countryFilter)) return false;

      if (specialFilter === 'cfs' && !item.cfs) return false;
      if (specialFilter === 'lowRisk' && !item.lowRisk) return false;
      if (specialFilter === 'basic' && !item.basic) return false;
      if (specialFilter === 'micro' && !item.micro) return false;
      if (specialFilter === 'expiringSoon') {
        const days = getDaysUntilEuExpiry(item.expiryDate, nowMs);
        if (item.status !== 'Approved' || days === null || days < 0 || days > 365) {
          return false;
        }
      }

      if (deferredSearch.trim() && !matchesEuSearchQuery(item, deferredSearch)) {
        return false;
      }
      return true;
    });
  }, [items, statusFilter, categoryFilter, countryFilter, specialFilter, deferredSearch]);

  useEffect(() => {
    setCurrentPage(1);
  }, [deferredSearch, statusFilter, categoryFilter, countryFilter, specialFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const statusBadge = (status: EuSubstanceStatus) => {
    if (status === 'Approved') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold whitespace-nowrap">
          {isUk ? 'Схвалено (Approved)' : 'Approved'}
        </span>
      );
    }
    if (status === 'Pending') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-sky-200 bg-sky-50 text-sky-800 text-xs font-semibold whitespace-nowrap">
          {isUk ? 'На розгляді (Pending)' : 'Pending'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold whitespace-nowrap">
        {isUk ? 'Не схвалено (Not approved)' : 'Not approved'}
      </span>
    );
  };

  const formattedSyncDate = useMemo(() => {
    if (!dataset?.fetchedAt) return '';
    try {
      return new Date(dataset.fetchedAt).toLocaleString(isUk ? 'uk-UA' : 'en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dataset.fetchedAt;
    }
  }, [dataset?.fetchedAt, isUk]);

  const renderSubstanceRow = (s: EuActiveSubstance) => {
    const isExpanded = Boolean(expandedIds[s.id]);
    const daysLeft = getDaysUntilEuExpiry(s.expiryDate);
    const expiringWarning =
      s.status === 'Approved' && daysLeft !== null && daysLeft >= 0 && daysLeft <= 365;

    return (
      <div
        key={s.id}
        className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 break-words">{s.name}</h3>
              {statusBadge(s.status)}
              {s.cfs && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold whitespace-nowrap">
                  {isUk ? 'Кандидат на заміну' : 'Candidate for substitution'}
                </span>
              )}
              {s.lowRisk && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-teal-200 bg-teal-50 text-teal-800 text-xs font-semibold whitespace-nowrap">
                  {isUk ? 'Низький ризик' : 'Low-risk'}
                </span>
              )}
              {s.basic && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-slate-200 bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap">
                  {isUk ? 'Базова речовина' : 'Basic substance'}
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span>ID: {s.id}</span>
              {s.cas && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>CAS: {s.cas}</span>
                </>
              )}
              {s.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-700 font-medium">{s.category}</span>
                </>
              )}
              {s.approvalDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isUk ? 'Схвалено:' : 'Approved:'} {s.approvalDate}
                  </span>
                </>
              )}
              {s.expiryDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={expiringWarning ? 'text-amber-700 font-semibold' : ''}>
                    {isUk ? 'До:' : 'Expiry:'} {s.expiryDate}
                    {expiringWarning && daysLeft !== null
                      ? ` (${isUk ? `${daysLeft} дн.` : `${daysLeft}d`})`
                      : ''}
                  </span>
                </>
              )}
              {s.countries && s.countries.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isUk ? `Країн ЄС: ${s.countries.length}` : `EU States: ${s.countries.length}`}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setExpandedIds((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
            }
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            {isExpanded
              ? isUk
                ? 'Згорнути ▲'
                : 'Hide ▲'
              : isUk
                ? 'Деталі та токсикологія ▼'
                : 'Details & Tox ▼'}
          </button>
        </div>

        {isExpanded && (
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5 text-xs">
            {(s.adi || s.arfd || s.aoel || s.aaoel) && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 rounded-lg p-3 border border-slate-200/70 tabular-nums">
                <div>
                  <div className="text-slate-500">ADI</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{s.adi || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-500">ARfD</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{s.arfd || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-500">AOEL</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{s.aoel || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-500">AAOEL / Risk</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {s.aaoel || s.riskAssessment || '—'}
                  </div>
                </div>
              </div>
            )}

            {s.countries && s.countries.length > 0 && (
              <div>
                <span className="font-semibold text-slate-700">
                  {isUk ? 'Національні авторизації в ЄС: ' : 'National authorisations in EU: '}
                </span>
                <span className="font-mono text-[11px] text-slate-700">
                  {s.countries.join(', ')}
                </span>
              </div>
            )}

            {s.clp && (
              <div className="text-slate-600">
                <span className="font-semibold text-slate-700">CLP (Reg. 1272/2008): </span>
                <span>{s.clp}</span>
              </div>
            )}

            {s.legislation && (
              <div className="text-slate-600">
                <span className="font-semibold text-slate-700">
                  {isUk ? 'Регламенти ЄС: ' : 'EU Legislation: '}
                </span>
                <span>{s.legislation}</span>
              </div>
            )}

            {s.residues && s.residues.length > 0 && (
              <div className="text-slate-600">
                <span className="font-semibold text-slate-700">
                  {isUk ? 'Пов’язаний залишок (MRL): ' : 'Linked residue definition: '}
                </span>
                <span>{s.residues.join(' · ')}</span>
              </div>
            )}

            {s.remark && (
              <div className="text-slate-500">
                <span className="font-semibold text-slate-600">
                  {isUk ? 'Примітка: ' : 'Remark: '}
                </span>
                <span>{s.remark}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              {getSafeExternalHref(s.mrlUrl) && (
                <a
                  href={getSafeExternalHref(s.mrlUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                >
                  {isUk ? 'MRL ліміти в базі ЄС ↗' : 'EU MRL Database entry ↗'}
                </a>
              )}
              <a
                href={EU_DATASET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-slate-500 hover:text-slate-800 hover:underline"
              >
                {isUk ? 'Набір даних data.europa.eu ↗' : 'Dataset on data.europa.eu ↗'}
              </a>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{isUk ? 'Європейська Комісія · DG SANTE' : 'European Commission · DG SANTE'}</span>
              <span aria-hidden="true">·</span>
              <a
                href={EU_DATASET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700 font-semibold hover:underline"
              >
                data.europa.eu/data/datasets/pesticides ↗
              </a>
              {formattedSyncDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {dataset?.sourceMode === 'live'
                      ? isUk
                        ? `Live API (${formattedSyncDate})`
                        : `Live API (${formattedSyncDate})`
                      : isUk
                        ? `Останній зріз (${formattedSyncDate})`
                        : `Snapshot (${formattedSyncDate})`}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
              {t('euDbTitle')}
            </h1>
            <CollapsibleInfo
              title={isUk ? 'Довідка про перевірку в ЄС' : 'About EU active substance checks'}
              className="mt-2"
            >
              <p className="text-sm text-slate-600 leading-relaxed">{t('euDbSubtitle')}</p>
            </CollapsibleInfo>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onBackToPlan && (
              <button
                type="button"
                onClick={onBackToPlan}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition-colors whitespace-nowrap"
              >
                ← {isUk ? 'До конструктора' : 'Back to builder'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSyncLive()}
              disabled={isSyncing || isLoading}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {isSyncing ? t('euDbSyncingBtn') : t('euDbSyncBtn')}
            </button>
            <button
              type="button"
              onClick={() => exportEuSubstancesToCsv(filteredItems)}
              disabled={filteredItems.length === 0}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs sm:text-sm font-semibold text-slate-700 transition-colors whitespace-nowrap"
            >
              CSV ({filteredItems.length})
            </button>
          </div>
        </div>

        {syncNotice && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            {syncNotice}
          </div>
        )}
        {loadError && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
            {loadError}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {isUk ? 'Усього діючих речовин у ЄС' : 'Total EU Active Substances'}
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-emerald-700">
            {isUk ? 'Схвалено (Approved)' : 'Approved in EU'}
          </div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {stats.approved}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-rose-700">
            {isUk ? 'Не схвалено / заборонено' : 'Not approved in EU'}
          </div>
          <div className="text-2xl font-bold text-rose-700 tabular-nums mt-1">
            {stats.notApproved}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-amber-700">
            {isUk ? 'Кандидати на заміну · На розгляді' : 'Substitution · Pending'}
          </div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {stats.cfs} <span className="text-sm font-semibold text-sky-700">· {stats.pending}</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isUk
                ? 'Пошук д.р. (укр. або англ.), CAS, регламент'
                : 'Search substance (EN or UA), CAS, legislation'}
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isUk
                    ? 'Напр.: азоксистробін, тіаметоксам, azoxystrobin, 131860-33-8...'
                    : 'e.g. azoxystrobin, thiamethoxam, 131860-33-8...'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 pr-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-700 px-1"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isUk ? 'Статус у ЄС' : 'EU Status'}
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | EuSubstanceStatus)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="ALL">{isUk ? 'Усі статуси' : 'All statuses'}</option>
              <option value="Approved">{isUk ? 'Схвалено (Approved)' : 'Approved'}</option>
              <option value="Not approved">{isUk ? 'Не схвалено (Not approved)' : 'Not approved'}</option>
              <option value="Pending">{isUk ? 'На розгляді (Pending)' : 'Pending'}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isUk ? 'Категорія' : 'Category'}
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="ALL">{isUk ? 'Усі категорії' : 'All categories'}</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isUk ? 'Країна ЄС (дозволи)' : 'EU Member State'}
            </label>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="ALL">{isUk ? 'Будь-яка країна ЄС' : 'Any EU country'}</option>
              {EU_MEMBER_STATES.map((m) => (
                <option key={m.code} value={m.code}>
                  {isUk ? m.uk : m.en}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Segmented Quick Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'ALL', labelUk: 'Усі', labelEn: 'All' },
                { id: 'cfs', labelUk: 'Кандидати на заміну', labelEn: 'Candidate for substitution' },
                { id: 'expiringSoon', labelUk: 'Закінчується ≤ 12 міс.', labelEn: 'Expiring ≤ 12m' },
                { id: 'lowRisk', labelUk: 'Низький ризик', labelEn: 'Low-risk' },
                { id: 'basic', labelUk: 'Базові речовини', labelEn: 'Basic substances' },
                { id: 'micro', labelUk: 'Мікроорганізми', labelEn: 'Micro-organisms' },
              ] as Array<{ id: SpecialEuFilter; labelUk: string; labelEn: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSpecialFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  specialFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isUk ? tab.labelUk : tab.labelEn}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            {isUk
              ? `Знайдено: ${filteredItems.length} із ${items.length}`
              : `Found: ${filteredItems.length} of ${items.length}`}
          </div>
        </div>
      </div>

      {/* Results List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-4 h-20 animate-pulse"
            />
          ))}
        </div>
      ) : pageItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <div className="text-base font-bold text-slate-900">
            {isUk ? 'Речовин за заданими фільтрами не знайдено' : 'No substances match current filters'}
          </div>
          <p className="text-sm text-slate-500">
            {isUk
              ? 'Спробуйте очистити пошуковий запит або змінити фільтри статусу та країни.'
              : 'Try clearing the search query or adjusting status and country filters.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('ALL');
              setCategoryFilter('ALL');
              setSpecialFilter('ALL');
              setCountryFilter('ALL');
            }}
            className="mt-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            {isUk ? 'Скинути фільтри' : 'Reset filters'}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">{pageItems.map(renderSubstanceRow)}</div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-2">
          <div className="text-xs text-slate-500 tabular-nums">
            {isUk
              ? `Сторінка ${safePage} з ${totalPages}`
              : `Page ${safePage} of ${totalPages}`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700"
            >
              ← {isUk ? 'Попередня' : 'Previous'}
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700"
            >
              {isUk ? 'Наступна' : 'Next'} →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default EuPesticidesDatabaseView;
