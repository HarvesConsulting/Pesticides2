import React, { useMemo, useState } from 'react';
import { CropType, Herbicide } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';

export type WeedSensitivityLevel = 'sensitive' | 'moderatelySensitive' | 'resistant';

interface HerbicideWeedMatrixProps {
  herbicides: Herbicide[];
  cropType: CropType;
}

interface WeedColumn {
  key: string;
  label: string;
  sensitiveCount: number;
  moderatelySensitiveCount: number;
  resistantCount: number;
  totalCoverage: number;
}

interface MatrixRow {
  id: string;
  herbicide: Herbicide;
  displayName: string;
  subtitle: string;
  hasSpectrum: boolean;
  emptySpectrumNote: string;
  sensitivityByWeed: Map<string, WeedSensitivityLevel>;
  sensitiveCount: number;
  moderatelySensitiveCount: number;
  resistantCount: number;
}

const WEED_SYNONYM_MAP: Record<string, string> = {
  'види вероніки': 'вероніка (види)',
  'вероніка': 'вероніка (види)',
  'види гірчаків': 'гірчак (види)',
  'гірчаки': 'гірчак (види)',
  'гірчак': 'гірчак (види)',
  'види ромашок': 'ромашка (види)',
  'ромашка': 'ромашка (види)',
  'глуха кропива пурпурова': 'кропива глуха пурпурова',
  'глуха кропива стеблообгораюча': 'кропива глуха стеблообгортна',
  'глуха кропива стеблообгортна': 'кропива глуха стеблообгортна',
  'куряче просо': 'просо куряче',
  'мак дикий': 'мак-самосійка (мак дикий)',
  'мак самосійка': 'мак-самосійка (мак дикий)',
  'лисохвіст': 'лисохвіст (види)',
  'мишій': 'мишій (види)',
  'пальчатка': 'пальчатка (види)',
  'тонконіг': 'тонконіг (види)',
  'просо': 'просо (види)',
  'вівсюг': 'вівсюг звичайний',
  'пирій': 'пирій повзучий',
  'роман': 'роман польовий',
};

const SENSITIVITY_PRIORITY: Record<WeedSensitivityLevel, number> = {
  sensitive: 3,
  moderatelySensitive: 2,
  resistant: 1,
};

function normalizeWeedKey(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,;]+$/g, '')
    .toLowerCase();
  return WEED_SYNONYM_MAP[cleaned] || cleaned;
}

function formatWeedDisplayName(canonicalKey: string, rawSample: string): string {
  const sample = rawSample.trim().replace(/\s+/g, ' ').replace(/[.,;]+$/g, '');
  const base = WEED_SYNONYM_MAP[sample.toLowerCase()] ? canonicalKey : sample;
  if (!base) return canonicalKey;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function capitalizeFirst(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

const CATCH_ALL_WEED_PATTERNS = [
  /^всі\s+(види\s+)?(однорічні\s+)?бур['’`]?янів?$/i,
  /^усі\s+(види\s+)?(однорічні\s+)?бур['’`]?янів?$/i,
];

function isCatchAllWeedLabel(normalizedKey: string): boolean {
  return CATCH_ALL_WEED_PATTERNS.some((re) => re.test(normalizedKey));
}

function isNonSelectiveBroadSpectrum(herbicide: Herbicide): boolean {
  const name = (herbicide.productName || '').toLowerCase();
  const ai = (herbicide.activeIngredient || '').toLowerCase();
  const hasCatchAllSensitive = (herbicide.spectrum.sensitive || []).some((w) =>
    isCatchAllWeedLabel(normalizeWeedKey(w))
  );
  return (
    hasCatchAllSensitive ||
    name.includes('раундап') ||
    name.includes('реглон') ||
    ai.includes('гліфосат') ||
    ai.includes('дикват')
  );
}

function isNonSelectiveModeratelySensitiveWeed(normalizedKey: string): boolean {
  return (
    normalizedKey === 'осот' ||
    normalizedKey === 'осоти' ||
    normalizedKey.startsWith('осот ') ||
    normalizedKey.startsWith('осот(') ||
    normalizedKey.startsWith('осоти ') ||
    normalizedKey.includes(' осот') ||
    normalizedKey === 'хвощ' ||
    normalizedKey.startsWith('хвощ ') ||
    normalizedKey.startsWith('хвощ(') ||
    normalizedKey === 'берізка' ||
    normalizedKey.startsWith('берізка ') ||
    normalizedKey.startsWith('берізка(')
  );
}

const GRAMINICIDE_SENSITIVE_PREFIXES = [
  'мишій',
  'просо',
  'плоскуха',
  'лисохвіст',
  'пальчатка',
  'тонконіг',
  'метлюг',
  'гумай',
  'вівсюг',
  'пирій',
];

function isGraminicideHerbicide(herbicide: Herbicide): boolean {
  const ai = (herbicide.activeIngredient || '').toLowerCase();
  const name = (herbicide.productName || '').toLowerCase();
  return ai.includes('грамініцид') || name.includes('грамініцид');
}

function isGraminicideTargetWeed(normalizedKey: string): boolean {
  return GRAMINICIDE_SENSITIVE_PREFIXES.some(
    (prefix) =>
      normalizedKey === prefix ||
      normalizedKey.startsWith(`${prefix} `) ||
      normalizedKey.startsWith(`${prefix}(`)
  );
}

function getEmptySpectrumNote(herbicide: Herbicide, language: 'uk' | 'en'): string {
  const desc = (herbicide.description || '').toLowerCase();
  const ai = (herbicide.activeIngredient || '').toLowerCase();
  if (desc.includes('неселектив') || desc.includes('десикант') || ai.includes('гліфосат') || ai.includes('дикват')) {
    return language === 'uk' ? 'Суцільної дії' : 'Non-selective';
  }
  if (desc.includes('злаков') || ai.includes('грамініцид')) {
    return language === 'uk' ? 'Проти злакових' : 'Graminicide';
  }
  return language === 'uk' ? 'Без детального переліку' : 'No itemized list';
}

const HerbicideWeedMatrix: React.FC<HerbicideWeedMatrixProps> = ({ herbicides, cropType }) => {
  const { language, t } = useTranslation();
  const isUk = language === 'uk';

  const [weedQuery, setWeedQuery] = useState('');
  const [timingFilter, setTimingFilter] = useState<'all' | 'pre' | 'post'>('all');
  const [sortMode, setSortMode] = useState<'coverage' | 'alpha'>('coverage');
  const [onlyWithSpectrum, setOnlyWithSpectrum] = useState(false);
  const [selectedWeedKeys, setSelectedWeedKeys] = useState<string[]>([]);
  const [onlySelectedWeeds, setOnlySelectedWeeds] = useState(false);
  const [onlyEffectiveForSelected, setOnlyEffectiveForSelected] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<{ rowId: string; weedKey: string } | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const { allRows, allWeeds } = useMemo(() => {
    const weedLabelMap = new Map<string, string>();
    const weedStatsMap = new Map<
      string,
      { sensitive: number; moderatelySensitive: number; resistant: number }
    >();

    const registerWeed = (rawName: string) => {
      const key = normalizeWeedKey(rawName);
      if (!key || isCatchAllWeedLabel(key)) return null;

      if (!weedLabelMap.has(key)) {
        weedLabelMap.set(key, formatWeedDisplayName(key, rawName));
      } else {
        // Prefer label with preserved proper-noun uppercase characters (e.g., "Канатник Теофраста")
        const existing = weedLabelMap.get(key)!;
        const candidate = formatWeedDisplayName(key, rawName);
        const existingUpper = (existing.slice(1).match(/[А-ЯІЇЄҐA-Z]/g) || []).length;
        const candidateUpper = (candidate.slice(1).match(/[А-ЯІЇЄҐA-Z]/g) || []).length;
        if (candidateUpper > existingUpper) {
          weedLabelMap.set(key, candidate);
        }
      }

      if (!weedStatsMap.has(key)) {
        weedStatsMap.set(key, { sensitive: 0, moderatelySensitive: 0, resistant: 0 });
      }
      return key;
    };

    // Pass 1: collect all concrete unique weeds and explicit sensitivities across all herbicides
    const prepared = herbicides.map((h, idx) => {
      const sensitivityByWeed = new Map<string, WeedSensitivityLevel>();
      const nonSelective = isNonSelectiveBroadSpectrum(h);
      const graminicide = isGraminicideHerbicide(h);

      const addEntries = (list: string[], level: WeedSensitivityLevel) => {
        list.forEach((raw) => {
          const key = registerWeed(raw);
          if (!key) return;
          const prev = sensitivityByWeed.get(key);
          if (!prev || SENSITIVITY_PRIORITY[level] > SENSITIVITY_PRIORITY[prev]) {
            sensitivityByWeed.set(key, level);
          }
        });
      };

      addEntries(h.spectrum.sensitive || [], 'sensitive');
      addEntries(h.spectrum.moderatelySensitive || [], 'moderatelySensitive');
      addEntries(h.spectrum.resistant || [], 'resistant');

      return { herbicide: h, idx, sensitivityByWeed, nonSelective, graminicide };
    });

    // Pass 2: expand non-selective herbicides and graminicides across matching unique weeds
    const allWeedKeys = Array.from(weedLabelMap.keys());
    const rows: MatrixRow[] = prepared.map(({ herbicide: h, idx, sensitivityByWeed, nonSelective, graminicide }) => {
      if (nonSelective && allWeedKeys.length > 0) {
        allWeedKeys.forEach((weedKey) => {
          if (isNonSelectiveModeratelySensitiveWeed(weedKey)) {
            sensitivityByWeed.set(weedKey, 'moderatelySensitive');
          } else if (!sensitivityByWeed.has(weedKey)) {
            sensitivityByWeed.set(weedKey, 'sensitive');
          }
        });
      }

      if (graminicide && allWeedKeys.length > 0) {
        allWeedKeys.forEach((weedKey) => {
          if (isGraminicideTargetWeed(weedKey) && !sensitivityByWeed.has(weedKey)) {
            sensitivityByWeed.set(weedKey, 'sensitive');
          }
        });
      }

      let sCount = 0;
      let msCount = 0;
      let rCount = 0;

      sensitivityByWeed.forEach((level, key) => {
        const stats = weedStatsMap.get(key);
        if (level === 'sensitive') {
          sCount += 1;
          if (stats) stats.sensitive += 1;
        } else if (level === 'moderatelySensitive') {
          msCount += 1;
          if (stats) stats.moderatelySensitive += 1;
        } else {
          rCount += 1;
          if (stats) stats.resistant += 1;
        }
      });

      const trimmedName = (h.productName || '').trim();
      const displayName = isUk
        ? trimmedName || capitalizeFirst(h.activeIngredient || `Гербіцид #${idx + 1}`)
        : (h.activeIngredientEN || h.activeIngredient || trimmedName || `Herbicide #${idx + 1}`);

      const subtitle = isUk
        ? trimmedName
          ? h.activeIngredient
          : ''
        : trimmedName;

      const hasSpectrum = sensitivityByWeed.size > 0;

      return {
        id: `${cropType}-${idx}-${trimmedName || h.activeIngredient}`,
        herbicide: h,
        displayName,
        subtitle,
        hasSpectrum,
        emptySpectrumNote: hasSpectrum ? '' : getEmptySpectrumNote(h, language),
        sensitivityByWeed,
        sensitiveCount: sCount,
        moderatelySensitiveCount: msCount,
        resistantCount: rCount,
      };
    });

    const weeds: WeedColumn[] = Array.from(weedLabelMap.entries()).map(([key, label]) => {
      const stats = weedStatsMap.get(key) || { sensitive: 0, moderatelySensitive: 0, resistant: 0 };
      return {
        key,
        label,
        sensitiveCount: stats.sensitive,
        moderatelySensitiveCount: stats.moderatelySensitive,
        resistantCount: stats.resistant,
        totalCoverage: stats.sensitive + stats.moderatelySensitive + stats.resistant,
      };
    });

    return { allRows: rows, allWeeds: weeds };
  }, [herbicides, cropType, isUk, language]);

  // Keep selected weed keys valid when crop changes
  const validSelectedWeedKeys = useMemo(() => {
    const validSet = new Set(allWeeds.map((w) => w.key));
    return selectedWeedKeys.filter((k) => validSet.has(k));
  }, [selectedWeedKeys, allWeeds]);

  const filteredRows = useMemo(() => {
    return allRows.filter((row) => {
      if (onlyWithSpectrum && !row.hasSpectrum) return false;
      if (timingFilter === 'pre') {
        if (row.herbicide.applicationTime !== 'до' && row.herbicide.applicationTime !== 'до/після') {
          return false;
        }
      } else if (timingFilter === 'post') {
        if (row.herbicide.applicationTime !== 'після' && row.herbicide.applicationTime !== 'до/після') {
          return false;
        }
      }
      if (onlyEffectiveForSelected && validSelectedWeedKeys.length > 0) {
        const controlsAny = validSelectedWeedKeys.some((wk) => {
          const lvl = row.sensitivityByWeed.get(wk);
          return lvl === 'sensitive' || lvl === 'moderatelySensitive';
        });
        if (!controlsAny) return false;
      }
      return true;
    });
  }, [allRows, onlyWithSpectrum, timingFilter, onlyEffectiveForSelected, validSelectedWeedKeys]);

  const visibleWeeds = useMemo(() => {
    const query = weedQuery.trim().toLowerCase();
    const selectedSet = new Set(validSelectedWeedKeys);

    let list = allWeeds.filter((w) => {
      if (onlySelectedWeeds && selectedSet.size > 0 && !selectedSet.has(w.key)) {
        return false;
      }
      if (query && !w.label.toLowerCase().includes(query) && !w.key.includes(query)) {
        return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      // Pinned weeds always appear first when not filtering exclusively
      const aPinned = selectedSet.has(a.key) ? 1 : 0;
      const bPinned = selectedSet.has(b.key) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;

      if (sortMode === 'coverage') {
        if (b.totalCoverage !== a.totalCoverage) return b.totalCoverage - a.totalCoverage;
        if (b.sensitiveCount !== a.sensitiveCount) return b.sensitiveCount - a.sensitiveCount;
      }
      return a.label.localeCompare(b.label, 'uk');
    });

    return list;
  }, [allWeeds, weedQuery, sortMode, validSelectedWeedKeys, onlySelectedWeeds]);

  const toggleSelectWeed = (weedKey: string) => {
    setSelectedWeedKeys((prev) =>
      prev.includes(weedKey) ? prev.filter((k) => k !== weedKey) : [...prev, weedKey]
    );
  };

  const clearSelectedWeeds = () => {
    setSelectedWeedKeys([]);
    setOnlySelectedWeeds(false);
    setOnlyEffectiveForSelected(false);
  };

  const hoveredInfo = useMemo(() => {
    if (!hoveredCell) return null;
    const row = filteredRows.find((r) => r.id === hoveredCell.rowId);
    const weed = visibleWeeds.find((w) => w.key === hoveredCell.weedKey);
    if (!row || !weed) return null;
    const level = row.sensitivityByWeed.get(weed.key) || null;
    return { row, weed, level };
  }, [hoveredCell, filteredRows, visibleWeeds]);

  const selectedRow = useMemo(() => {
    if (!selectedRowId) return null;
    return allRows.find((r) => r.id === selectedRowId) || null;
  }, [selectedRowId, allRows]);

  const getLevelLabel = (level: WeedSensitivityLevel | null): string => {
    if (level === 'sensitive') return isUk ? 'Чутливий' : 'Sensitive';
    if (level === 'moderatelySensitive') return isUk ? 'Слабко чутливий' : 'Moderately sensitive';
    if (level === 'resistant') return isUk ? 'Не чутливий' : 'Resistant';
    return isUk ? 'Немає даних' : 'No data';
  };

  const getLevelShort = (level: WeedSensitivityLevel): string => {
    if (level === 'sensitive') return isUk ? 'Ч' : 'S';
    if (level === 'moderatelySensitive') return isUk ? 'СЧ' : 'MS';
    return isUk ? 'НЧ' : 'R';
  };

  const getTimingBadge = (time: Herbicide['applicationTime']) => {
    if (time === 'до') {
      return {
        label: isUk ? 'До сходів' : 'Pre',
        cls: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    }
    if (time === 'до/після') {
      return {
        label: isUk ? 'До/після' : 'Pre/Post',
        cls: 'bg-violet-50 text-violet-700 border-violet-200',
      };
    }
    return {
      label: isUk ? 'Після сходів' : 'Post',
      cls: 'bg-orange-50 text-orange-700 border-orange-200',
    };
  };

  const handleExportCsv = () => {
    if (filteredRows.length === 0 || visibleWeeds.length === 0) return;

    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const header = [
      escapeCsv(isUk ? 'Гербіцид' : 'Herbicide'),
      escapeCsv(isUk ? 'Діюча речовина' : 'Active Ingredient'),
      escapeCsv(isUk ? 'Внесення' : 'Timing'),
      ...visibleWeeds.map((w) => escapeCsv(w.label)),
    ];

    const bodyRows = filteredRows.map((row) => {
      const cells = visibleWeeds.map((w) => {
        const level = row.sensitivityByWeed.get(w.key) || null;
        return escapeCsv(level ? getLevelLabel(level) : '');
      });
      return [
        escapeCsv(row.displayName),
        escapeCsv(row.herbicide.activeIngredient || ''),
        escapeCsv(getTimingBadge(row.herbicide.applicationTime).label),
        ...cells,
      ].join(';');
    });

    const csvContent = '\uFEFF' + [header.join(';'), ...bodyRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${t(cropType).replace(/\s+/g, '_')}_herbicide_matrix.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const emptySpectrumCount = useMemo(
    () => allRows.filter((r) => !r.hasSpectrum).length,
    [allRows]
  );

  if (allWeeds.length === 0) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-center text-sm text-slate-600">
        {isUk
          ? 'Для гербіцидів цієї культури немає структурованого переліку чутливості бур\'янів.'
          : 'No itemized weed sensitivity spectrum is available for herbicides on this crop.'}
      </div>
    );
  }

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header & Legend Bar */}
      <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>{t('weedMatrixTitle')}</span>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                ({filteredRows.length} × {visibleWeeds.length})
              </span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('weedMatrixSubtitle')}
            </p>
          </div>

          {/* Color Legend */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-200/90 text-emerald-950 font-semibold border border-emerald-300">
              <span className="font-bold">{isUk ? 'Ч' : 'S'}</span>
              <span>{t('weedMatrixSensitive')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-200/90 text-amber-950 font-semibold border border-amber-300">
              <span className="font-bold">{isUk ? 'СЧ' : 'MS'}</span>
              <span>{t('weedMatrixModeratelySensitive')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-200/90 text-rose-950 font-semibold border border-rose-300">
              <span className="font-bold">{isUk ? 'НЧ' : 'R'}</span>
              <span>{t('weedMatrixResistant')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white text-slate-500 border border-slate-200">
              <span>—</span>
              <span>{t('weedMatrixNoData')}</span>
            </span>
          </div>
        </div>

        {/* Filter & Controls Toolbar */}
        <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
          {/* Weed search */}
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <input
              type="text"
              value={weedQuery}
              onChange={(e) => setWeedQuery(e.target.value)}
              placeholder={t('weedMatrixSearchPlaceholder')}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
            <svg
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
            </svg>
            {weedQuery && (
              <button
                type="button"
                onClick={() => setWeedQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                aria-label={isUk ? 'Очистити пошук' : 'Clear search'}
              >
                ×
              </button>
            )}
          </div>

          {/* Timing segmented control */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            {(
              [
                { id: 'all', label: isUk ? 'Усі' : 'All' },
                { id: 'pre', label: isUk ? 'До сходів' : 'Pre' },
                { id: 'post', label: isUk ? 'Після сходів' : 'Post' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimingFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                  timingFilter === opt.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Sort segmented control */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSortMode('coverage')}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                sortMode === 'coverage'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {isUk ? 'За покриттям ↓' : 'By coverage ↓'}
            </button>
            <button
              type="button"
              onClick={() => setSortMode('alpha')}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                sortMode === 'alpha'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {isUk ? 'А–Я' : 'A–Z'}
            </button>
          </div>

          {/* Hide rows without spectrum */}
          {emptySpectrumCount > 0 && (
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 cursor-pointer select-none hover:bg-slate-50">
              <input
                type="checkbox"
                checked={onlyWithSpectrum}
                onChange={(e) => setOnlyWithSpectrum(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="whitespace-nowrap">
                {isUk ? 'Лише зі спектром' : 'With spectrum only'}
              </span>
            </label>
          )}

          {/* Export CSV */}
          <button
            type="button"
            onClick={handleExportCsv}
            className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3" />
            </svg>
            <span>CSV</span>
          </button>
        </div>

        {/* Selected target weeds filter bar */}
        {validSelectedWeedKeys.length > 0 && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-600 mr-1">
              {isUk ? 'Обрані бур\'яни:' : 'Pinned weeds:'}
            </span>
            {validSelectedWeedKeys.map((wk) => {
              const weed = allWeeds.find((w) => w.key === wk);
              if (!weed) return null;
              return (
                <button
                  key={wk}
                  type="button"
                  onClick={() => toggleSelectWeed(wk)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-medium"
                >
                  <span>{weed.label}</span>
                  <span className="text-emerald-600 font-bold">×</span>
                </button>
              );
            })}
            <label className="inline-flex items-center gap-1 ml-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlySelectedWeeds}
                onChange={(e) => setOnlySelectedWeeds(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{isUk ? 'Лише обрані колонки' : 'Selected columns only'}</span>
            </label>
            <label className="inline-flex items-center gap-1 ml-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyEffectiveForSelected}
                onChange={(e) => setOnlyEffectiveForSelected(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{isUk ? 'Лише ефективні гербіциди' : 'Effective herbicides only'}</span>
            </label>
            <button
              type="button"
              onClick={clearSelectedWeeds}
              className="ml-auto text-slate-500 hover:text-slate-800 underline"
            >
              {isUk ? 'Скинути' : 'Reset'}
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Matrix Table */}
      {filteredRows.length === 0 || visibleWeeds.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">
          {isUk
            ? 'За обраними фільтрами немає відповідних гербіцидів або бур\'янів.'
            : 'No matching herbicides or weeds for the selected filters.'}
        </div>
      ) : (
        <div
          className="relative overflow-auto max-h-[68vh]"
          onMouseLeave={() => setHoveredCell(null)}
        >
          <table className="border-separate border-spacing-0 w-max min-w-full text-xs">
            <thead>
              <tr>
                {/* Sticky Top-Left Corner */}
                <th
                  scope="col"
                  className="sticky left-0 top-0 z-30 bg-slate-100 border-b-2 border-r-2 border-slate-300 px-3 py-2.5 text-left align-bottom min-w-[215px] max-w-[250px] shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]"
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {isUk ? 'Гербіцид' : 'Herbicide'}
                  </div>
                  <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                    {isUk
                      ? 'Натисніть на бур\'ян у шапці для закріплення'
                      : 'Click a weed column to pin'}
                  </div>
                </th>

                {/* Unique Weeds Header Columns */}
                {visibleWeeds.map((weed) => {
                  const isPinned = validSelectedWeedKeys.includes(weed.key);
                  const isColHovered = hoveredCell?.weedKey === weed.key;
                  return (
                    <th
                      key={weed.key}
                      scope="col"
                      onClick={() => toggleSelectWeed(weed.key)}
                      title={`${weed.label} — ${isUk ? 'Чутливі' : 'S'}: ${weed.sensitiveCount}, ${isUk ? 'Слабко чутливі' : 'MS'}: ${weed.moderatelySensitiveCount}, ${isUk ? 'Не чутливі' : 'R'}: ${weed.resistantCount}`}
                      className={`sticky top-0 z-10 border-b-2 border-r border-slate-200 px-1 py-2 align-bottom w-10 min-w-[40px] max-w-[44px] cursor-pointer select-none transition-colors ${
                        isPinned
                          ? 'bg-emerald-50 border-b-emerald-500 text-emerald-950'
                          : isColHovered
                            ? 'bg-slate-200/80 text-slate-950'
                            : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex flex-col items-center justify-end gap-1.5 h-[168px]">
                        <span
                          className={`[writing-mode:vertical-rl] rotate-180 text-[11px] leading-tight text-left overflow-hidden max-h-[144px] ${
                            isPinned ? 'font-bold text-emerald-900' : 'font-medium'
                          }`}
                        >
                          {weed.label}
                        </span>
                        <span
                          className={`text-[10px] tabular-nums leading-none px-1 py-0.5 rounded ${
                            isPinned
                              ? 'bg-emerald-600 text-white font-bold'
                              : 'bg-slate-200/70 text-slate-600 font-semibold'
                          }`}
                        >
                          {weed.sensitiveCount}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {filteredRows.map((row) => {
                const timing = getTimingBadge(row.herbicide.applicationTime);
                const isRowHovered = hoveredCell?.rowId === row.id;
                const isRowSelected = selectedRowId === row.id;

                return (
                  <tr
                    key={row.id}
                    className={isRowSelected ? 'bg-emerald-50/40' : undefined}
                  >
                    {/* Sticky First Column: Herbicide */}
                    <th
                      scope="row"
                      onClick={() => setSelectedRowId((prev) => (prev === row.id ? null : row.id))}
                      className={`sticky left-0 z-20 border-b border-r-2 border-slate-200 px-3 py-2 text-left align-middle cursor-pointer transition-colors shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)] min-w-[215px] max-w-[250px] ${
                        isRowSelected
                          ? 'bg-emerald-50 border-r-emerald-400'
                          : isRowHovered
                            ? 'bg-slate-100'
                            : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="font-bold text-slate-900 text-xs leading-snug">
                          {row.displayName}
                        </span>
                        <span
                          className={`text-[10px] font-bold shrink-0 px-1 py-0.5 rounded border ${
                            row.herbicide.registrationUA === '+'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                          title={t('uaRegistration') + ' ' + row.herbicide.registrationUA}
                        >
                          UA {row.herbicide.registrationUA}
                        </span>
                      </div>

                      {row.subtitle && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5" title={row.subtitle}>
                          {row.subtitle}
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-none ${timing.cls}`}>
                          {timing.label}
                        </span>

                        {row.hasSpectrum ? (
                          <span className="inline-flex items-center gap-1 text-[10px] tabular-nums font-semibold">
                            <span className="text-emerald-700" title={t('weedMatrixSensitive')}>
                              {row.sensitiveCount}
                            </span>
                            <span className="text-slate-300">/</span>
                            <span className="text-amber-700" title={t('weedMatrixModeratelySensitive')}>
                              {row.moderatelySensitiveCount}
                            </span>
                            <span className="text-slate-300">/</span>
                            <span className="text-rose-700" title={t('weedMatrixResistant')}>
                              {row.resistantCount}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">
                            {row.emptySpectrumNote}
                          </span>
                        )}
                      </div>
                    </th>

                    {/* Sensitivity Cells */}
                    {visibleWeeds.map((weed) => {
                      const level = row.sensitivityByWeed.get(weed.key) || null;
                      const isColHovered = hoveredCell?.weedKey === weed.key;
                      const isCellHovered = isRowHovered && isColHovered;
                      const isPinned = validSelectedWeedKeys.includes(weed.key);

                      let cellStyle = 'bg-white text-slate-300';
                      if (level === 'sensitive') {
                        cellStyle = isCellHovered
                          ? 'bg-emerald-300 text-emerald-950 font-bold'
                          : 'bg-emerald-200/90 text-emerald-950 font-bold';
                      } else if (level === 'moderatelySensitive') {
                        cellStyle = isCellHovered
                          ? 'bg-amber-300 text-amber-950 font-bold'
                          : 'bg-amber-200/90 text-amber-950 font-bold';
                      } else if (level === 'resistant') {
                        cellStyle = isCellHovered
                          ? 'bg-rose-300 text-rose-950 font-bold'
                          : 'bg-rose-200/90 text-rose-950 font-bold';
                      } else if (isCellHovered) {
                        cellStyle = 'bg-slate-200/70 text-slate-500';
                      } else if (isRowHovered || isColHovered) {
                        cellStyle = 'bg-slate-100/80 text-slate-300';
                      } else if (isPinned) {
                        cellStyle = 'bg-emerald-50/30 text-slate-300';
                      }

                      return (
                        <td
                          key={weed.key}
                          onMouseEnter={() => setHoveredCell({ rowId: row.id, weedKey: weed.key })}
                          onClick={() => setSelectedRowId((prev) => (prev === row.id ? null : row.id))}
                          title={`${row.displayName} × ${weed.label}: ${getLevelLabel(level)}`}
                          className={`border-b border-r border-slate-200 text-center align-middle w-10 min-w-[40px] max-w-[44px] h-10 text-[11px] select-none cursor-pointer transition-colors ${cellStyle} ${
                            isCellHovered ? 'ring-2 ring-inset ring-slate-700/60' : ''
                          }`}
                        >
                          {level ? getLevelShort(level) : '·'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Live Hover Inspector / Footer */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 min-h-[36px]">
        {hoveredInfo ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-900">{hoveredInfo.row.displayName}</span>
            <span className="text-slate-400">×</span>
            <span className="font-semibold text-slate-800">{hoveredInfo.weed.label}</span>
            <span className="text-slate-400">→</span>
            <span
              className={`px-2 py-0.5 rounded font-bold ${
                hoveredInfo.level === 'sensitive'
                  ? 'bg-emerald-200 text-emerald-950'
                  : hoveredInfo.level === 'moderatelySensitive'
                    ? 'bg-amber-200 text-amber-950'
                    : hoveredInfo.level === 'resistant'
                      ? 'bg-rose-200 text-rose-950'
                      : 'bg-slate-200 text-slate-600'
              }`}
            >
              {getLevelLabel(hoveredInfo.level)}
            </span>
          </div>
        ) : (
          <span className="text-slate-500">
            {isUk
              ? 'Наведіть курсор на комірку для перегляду деталей або натисніть на гербіцид для опису.'
              : 'Hover over any cell for details or click a herbicide row to view its description.'}
          </span>
        )}

        <span className="text-[11px] text-slate-400 tabular-nums">
          {isUk
            ? `Гербіцидів: ${filteredRows.length} з ${allRows.length} • Бур'янів: ${visibleWeeds.length} з ${allWeeds.length}`
            : `Herbicides: ${filteredRows.length}/${allRows.length} • Weeds: ${visibleWeeds.length}/${allWeeds.length}`}
        </span>
      </div>

      {/* Selected Herbicide Inline Quick Detail */}
      {selectedRow && (
        <div className="px-4 py-3 bg-emerald-50/50 border-t border-emerald-200 text-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-bold text-sm text-emerald-950">
                {selectedRow.displayName}
                {selectedRow.subtitle && (
                  <span className="font-normal text-slate-600 ml-2">({selectedRow.subtitle})</span>
                )}
              </div>
              {selectedRow.herbicide.description && (
                <p className="text-slate-700 mt-1 leading-relaxed">
                  {selectedRow.herbicide.description}
                </p>
              )}
              {selectedRow.herbicide.applicationInfo && (
                <p className="text-slate-600 mt-1.5">
                  <span className="font-semibold text-slate-800">{t('herbicideAppInfo')} </span>
                  {localizeRate(selectedRow.herbicide.applicationInfo, language)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedRowId(null)}
              className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-semibold shrink-0"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default HerbicideWeedMatrix;
