import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CropType,
  PlotType,
  ProtectionTemplate,
  TankMixCompatibilityDatabase,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';
import { getProductResistanceSummary } from '../services/resistanceService';
import { getProductFormulation } from '../services/compatibilityService';
import { getManufacturer } from '../data/manufacturers';
import ResistanceClassBadge from './ResistanceClassBadge';
import CollapsibleInfo from './CollapsibleInfo';
import { getSeedlingOffsetDays, isSeedlingTreatmentStage } from '../services/weeklyScheduleService';

interface TemplatesViewProps {
  templates: ProtectionTemplate[];
  firebaseUser: User | null;
  currentUserId?: string | null;
  isLoading: boolean;
  dbError: string | null;
  initialCropFilter?: CropType | 'ALL';
  onSignInGoogle: () => Promise<User | null>;
  onApplyTemplate: (template: ProtectionTemplate) => void;
  onUpdateTemplate: (
    templateId: string,
    templateName: string,
    description?: string
  ) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onCreateNewPlan: () => void;
  compatibilityDb: TankMixCompatibilityDatabase;
}

const TemplatesView: React.FC<TemplatesViewProps> = ({
  templates,
  firebaseUser,
  currentUserId = null,
  isLoading,
  dbError,
  initialCropFilter = 'ALL',
  onSignInGoogle,
  onApplyTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onCreateNewPlan,
  compatibilityDb,
}) => {
  const { t, language } = useTranslation();
  const locale = language === 'uk' ? 'uk-UA' : 'en-US';
  const effectiveUserId = currentUserId || firebaseUser?.uid || null;

  const [cropFilter, setCropFilter] = useState<string>(initialCropFilter);
  const [plotTypeFilter, setPlotTypeFilter] = useState<'ALL' | PlotType>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'MINE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCropFilter) {
      setCropFilter(initialCropFilter);
    }
  }, [initialCropFilter]);

  const isOwnTemplate = (tpl: ProtectionTemplate): boolean => {
    if (tpl.isLocal || tpl.id.startsWith('local_')) return true;
    return Boolean(effectiveUserId && tpl.ownerId && tpl.ownerId === effectiveUserId);
  };

  const myTemplatesCount = useMemo(
    () => templates.filter((tpl) => isOwnTemplate(tpl)).length,
    [templates, effectiveUserId]
  );

  const uniqueCrops = useMemo(() => {
    const set = new Set<CropType>();
    templates.forEach((tpl) => set.add(tpl.cropType));
    return Array.from(set).sort((a, b) => t(a).localeCompare(t(b)));
  }, [templates, t]);

  const fieldTemplatesCount = useMemo(
    () => templates.filter((tpl) => tpl.plotType === 'field').length,
    [templates]
  );

  const homeTemplatesCount = useMemo(
    () => templates.filter((tpl) => tpl.plotType === 'home').length,
    [templates]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (scopeFilter === 'MINE' && !isOwnTemplate(tpl)) return false;
      if (cropFilter !== 'ALL' && tpl.cropType !== cropFilter) return false;
      if (plotTypeFilter !== 'ALL' && tpl.plotType !== plotTypeFilter) return false;
      if (!q) return true;

      if (
        tpl.templateName.toLowerCase().includes(q) ||
        (tpl.description || '').toLowerCase().includes(q) ||
        (tpl.authorName || '').toLowerCase().includes(q) ||
        t(tpl.cropType).toLowerCase().includes(q)
      ) {
        return true;
      }

      return (tpl.plan || []).some((tr) =>
        (tr.products || []).some(
          (p) =>
            p.productName.toLowerCase().includes(q) ||
            (p.activeIngredient || '').toLowerCase().includes(q) ||
            (p.activeIngredientEN || '').toLowerCase().includes(q)
        )
      );
    });
  }, [templates, scopeFilter, cropFilter, plotTypeFilter, searchQuery, t, effectiveUserId]);

  const getStageLabel = (cropType: CropType, treatmentNumber: number): string => {
    if (treatmentNumber === -1) {
      if (cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Corn) {
        return t('stageSoilApplication');
      }
      if (cropType === CropType.Potato) {
        return t('stageTuberTreatment');
      }
      return t('stageSeedling');
    }
    if (treatmentNumber === 0) return t('stageFertigation');
    if (treatmentNumber === -2) return t('stageSoilHerbicide');
    if (treatmentNumber === -3) return t('stagePostEmergenceHerbicide');
    if (treatmentNumber === -4) return t('stageSoilInsecticide');
    return t('treatment', { number: treatmentNumber });
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startEditing = (tpl: ProtectionTemplate) => {
    setEditingId(tpl.id);
    setEditName(tpl.templateName);
    setEditDescription(tpl.description || '');
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditError(null);
  };

  const handleSaveEdit = async (templateId: string) => {
    const cleanName = editName.trim();
    if (!cleanName) {
      setEditError(
        language === 'uk' ? 'Назва шаблону не може бути порожньою.' : 'Template name is required.'
      );
      return;
    }

    setIsSavingEdit(true);
    setEditError(null);
    try {
      await onUpdateTemplate(templateId, cleanName, editDescription.trim());
      setEditingId(null);
    } catch (err) {
      setEditError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Помилка оновлення шаблону.'
            : 'Failed to update template.'
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDelete = async (templateId: string) => {
    setDeletingId(templateId);
    try {
      await onDeleteTemplate(templateId);
    } finally {
      setDeletingId(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Не вдалося увійти через Google.'
            : 'Failed to sign in with Google.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header Banner */}
      <div
        data-tour="templates-header"
        className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex-shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                />
              </svg>
            </span>
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-gray-800">
                {t('templatesViewTitle')}
              </h2>
              <CollapsibleInfo variant="inline" className="mt-1">
                <p className="text-sm text-gray-500">{t('templatesViewDesc')}</p>
              </CollapsibleInfo>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {firebaseUser ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>
                  {t('dbConnectedAs')}: {firebaseUser.email}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60"
              >
                {isSigningIn ? t('signingIn') : t('connectGoogleDb')}
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics */}
        {templates.length > 0 && (
          <div className="mt-5 pt-4 border-t border-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-violet-50/70 rounded-xl p-3 border border-violet-100">
              <div className="text-xs text-violet-700 font-medium">{t('templatesStatTotal')}</div>
              <div className="text-xl font-bold text-violet-900 mt-0.5">{templates.length}</div>
            </div>
            <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
              <div className="text-xs text-emerald-700 font-medium">{t('templatesStatCrops')}</div>
              <div className="text-xl font-bold text-emerald-800 mt-0.5">{uniqueCrops.length}</div>
            </div>
            <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-100">
              <div className="text-xs text-blue-700 font-medium">{t('templatesStatField')}</div>
              <div className="text-xl font-bold text-blue-800 mt-0.5">{fieldTemplatesCount}</div>
            </div>
            <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
              <div className="text-xs text-amber-700 font-medium">{t('templatesStatHome')}</div>
              <div className="text-xl font-bold text-amber-800 mt-0.5">{homeTemplatesCount}</div>
            </div>
          </div>
        )}

        {authError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {authError}
          </div>
        )}

        {dbError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {dbError}
          </div>
        )}

        {!firebaseUser && (
          <CollapsibleInfo
            variant="banner"
            tone="amber"
            className="mt-4"
            title={t('dbAuthRequiredTitle')}
            actionSlot={
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
              >
                {isSigningIn ? t('signingIn') : t('signInWithGoogle')}
              </button>
            }
          >
            <span className="text-xs sm:text-sm text-amber-900">{t('templateAuthDesc')}</span>
          </CollapsibleInfo>
        )}
      </div>

      {/* Filters Bar */}
      {templates.length > 0 && (
        <div
          data-tour="templates-filters"
          className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3 flex-wrap"
        >
          {(myTemplatesCount > 0 || effectiveUserId) && (
            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setScopeFilter('ALL')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  scopeFilter === 'ALL'
                    ? 'bg-white text-violet-800 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t('templatesAllSharedFilter')} ({templates.length})
              </button>
              <button
                type="button"
                onClick={() => setScopeFilter('MINE')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  scopeFilter === 'MINE'
                    ? 'bg-white text-violet-800 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t('templatesMineFilter')} ({myTemplatesCount})
              </button>
            </div>
          )}

          <select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            aria-label={t('cropSelectorTitle')}
          >
            <option value="ALL">{t('allCropsFilter')}</option>
            {uniqueCrops.map((crop) => (
              <option key={crop} value={crop}>
                {t(crop)}
              </option>
            ))}
          </select>

          <select
            value={plotTypeFilter}
            onChange={(e) => setPlotTypeFilter(e.target.value as 'ALL' | PlotType)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            aria-label={t('plotSelectorTitle')}
          >
            <option value="ALL">{t('allPlotTypesFilter')}</option>
            <option value="field">{t('plotFieldTitle')}</option>
            <option value="home">{t('plotHomeTitle')}</option>
          </select>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchByNameOrAI')}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500 flex-grow min-w-[180px]"
          />

          {cropFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setCropFilter('ALL')}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 whitespace-nowrap"
            >
              {t('allCropsFilter')}
            </button>
          )}
        </div>
      )}

      {/* List / Loading / Empty */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-violet-600 mx-auto mb-3"></div>
          <p className="text-gray-600 text-sm font-medium">{t('templatesLoading')}</p>
        </div>
      ) : templates.length === 0 ? (
        <div
          data-tour="templates-list"
          className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-4"
        >
          <div className="w-16 h-16 mx-auto rounded-full bg-violet-50 text-violet-600 flex items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-8 h-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-gray-800">{t('templatesEmptyTitle')}</h3>
          <p className="text-sm text-gray-500 max-w-xl mx-auto">{t('templatesEmptyDesc')}</p>
          <button
            type="button"
            onClick={onCreateNewPlan}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-sm shadow-sm transition-colors"
          >
            <span>{t('createProtectionSystemCta')}</span>
          </button>
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
          <p className="text-gray-600 text-sm">{t('templatesNoMatchFilter')}</p>
        </div>
      ) : (
        <div data-tour="templates-list" className="space-y-4">
          {filteredTemplates.map((tpl, tplIdx) => {
            const isExpanded = !!expandedIds[tpl.id];
            const isEditing = editingId === tpl.id;
            const totalProducts = (tpl.plan || []).reduce(
              (acc, tr) => acc + (tr?.products?.length || 0),
              0
            );
            const updatedStr = tpl.updatedAtMs
              ? new Date(tpl.updatedAtMs).toLocaleDateString(locale)
              : tpl.createdAtMs
                ? new Date(tpl.createdAtMs).toLocaleDateString(locale)
                : '';

            return (
              <div
                key={tpl.id}
                data-tour={tplIdx === 0 ? 'templates-card-first' : undefined}
                className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden hover:border-violet-200 transition-colors"
              >
                <div className="p-5">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 flex-grow">
                      {isEditing ? (
                        <div className="space-y-2.5 max-w-xl">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={120}
                            className="w-full px-3 py-1.5 border border-violet-300 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
                            placeholder={t('templateNameLabel')}
                          />
                          <textarea
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            maxLength={400}
                            rows={2}
                            className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
                            placeholder={t('templateDescriptionLabel')}
                          />
                          {editError && (
                            <p className="text-xs text-red-600 font-semibold">{editError}</p>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(tpl.id)}
                              disabled={isSavingEdit}
                              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold disabled:opacity-60"
                            >
                              {isSavingEdit ? t('templateSavingBtn') : t('templateSaveChangesBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditing}
                              className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold"
                            >
                              {t('cancel')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <h3 className="text-lg font-bold text-gray-900">
                              {tpl.templateName}
                            </h3>
                            {tpl.isLocal || tpl.id.startsWith('local_') ? (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold">
                                {t('templateLocalBadge')}
                              </span>
                            ) : isOwnTemplate(tpl) ? (
                              <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-xs font-semibold">
                                {t('templateMineBadge')}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-semibold">
                                {t('templateSharedBadge')}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">
                              {t(tpl.cropType)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-xs font-semibold">
                              {tpl.plotType === 'home' ? t('plotHomeTitle') : t('plotFieldTitle')}
                            </span>
                            {tpl.isPreCare && (
                              <span className="px-2 py-0.5 rounded bg-green-100 text-green-800 text-xs font-bold">
                                PreCare
                              </span>
                            )}
                            {tpl.isAdamaOnly && (
                              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-xs font-bold">
                                Adama
                              </span>
                            )}
                            {tpl.isUaLawOnly && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                                {t('uaLawOnlyBadge')}
                              </span>
                            )}
                            {tpl.isEuLawOnly && (
                              <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 text-xs font-bold">
                                {t('euLawOnlyBadge')}
                              </span>
                            )}
                          </div>
                          {tpl.description && (
                            <p className="text-sm text-gray-600 mb-2">{tpl.description}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 font-medium">
                            {tpl.authorName && (
                              <span className="text-gray-600">
                                {t('templateAuthorLabel')}: {tpl.authorName}
                              </span>
                            )}
                            {tpl.period && (
                              <span>
                                {tpl.period} {language === 'uk' ? 'дн.' : 'd'}
                              </span>
                            )}
                            <span>• {t('templateTreatmentsCount', { count: tpl.plan.length })}</span>
                            <span>• {t('templateProductsCount', { count: totalProducts })}</span>
                            {updatedStr && <span>• {updatedStr}</span>}
                          </div>
                        </>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          data-tour={tplIdx === 0 ? 'templates-apply-btn' : undefined}
                          onClick={() => onApplyTemplate(tpl)}
                          className="px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-bold shadow-sm transition-colors"
                        >
                          {t('templateApplyBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExpanded(tpl.id)}
                          className="px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition-colors"
                        >
                          {isExpanded ? t('templatePreviewHide') : t('templatePreviewShow')}
                        </button>
                        {isOwnTemplate(tpl) && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditing(tpl)}
                              className="px-3 py-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors"
                            >
                              {t('templateEditBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(tpl.id)}
                              disabled={deletingId === tpl.id}
                              className="px-3 py-2 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                              {t('templateDeleteBtn')}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-gray-200 bg-gray-50/60 p-4 overflow-x-auto">
                    <table className="min-w-full text-sm bg-white rounded-lg border border-gray-200 overflow-hidden">
                      <thead className="bg-gray-100 border-b border-gray-200">
                        <tr className="text-xs text-gray-600 uppercase">
                          <th className="px-3 py-2 text-left font-semibold">№</th>
                          <th className="px-3 py-2 text-left font-semibold">{t('products')}</th>
                          <th className="px-3 py-2 text-left font-semibold">{t('rate')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {tpl.plan.map((tr, trIdx) => {
                          const stageLabel = getStageLabel(tpl.cropType, tr.treatmentNumber);
                          const products = tr.products || [];
                          if (products.length === 0) {
                            return (
                              <tr key={`${tpl.id}-tr-${trIdx}`}>
                                <td className="px-3 py-2 font-semibold text-gray-800">{stageLabel}</td>
                                <td colSpan={2} className="px-3 py-2 text-gray-400 italic">
                                  —
                                </td>
                              </tr>
                            );
                          }

                          return products.map((p, pIdx) => {
                            const rate = tpl.plotType === 'home' ? p.rateHome : p.rateField;
                            const localizedRate = localizeRate(rate, language);
                            const res = getProductResistanceSummary(p);
                            const formulation = getProductFormulation(
                              p.productName,
                              compatibilityDb,
                              p.formulation
                            );
                            const manufacturer = getManufacturer(p.productName);
                            const isUk = language === 'uk';
                            const displayName = isUk
                              ? p.productName
                              : p.activeIngredientEN || p.activeIngredient;

                            return (
                              <tr key={`${tpl.id}-tr-${trIdx}-p-${pIdx}`}>
                                {pIdx === 0 && (
                                  <td
                                    rowSpan={products.length}
                                    className="px-3 py-2 align-top font-semibold text-gray-800 whitespace-nowrap"
                                  >
                                    <div>{stageLabel}</div>
                                    {isSeedlingTreatmentStage(tpl.cropType, tr.treatmentNumber) ? (
                                      <div className="text-[11px] font-normal text-emerald-700 tabular-nums">
                                        {t('seedlingDaysBeforePlanting', {
                                          days: getSeedlingOffsetDays(tr, tpl.cropType),
                                        })}
                                      </div>
                                    ) : tr.treatmentNumber > 0 && tr.interval ? (
                                      <div className="text-[11px] font-normal text-gray-500 tabular-nums">
                                        +{tr.interval} {isUk ? 'дн.' : 'd'}
                                      </div>
                                    ) : null}
                                  </td>
                                )}
                                <td className="px-3 py-2 align-top">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-gray-900">{displayName}</span>
                                    {res.displayBadge && res.system && (
                                      <ResistanceClassBadge
                                        system={res.system}
                                        codes={res.codes}
                                        label={res.displayBadge}
                                      />
                                    )}
                                    {formulation && (
                                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 border border-slate-200">
                                        {formulation}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    {isUk ? p.activeIngredient : ''}{' '}
                                    {manufacturer ? `• ${manufacturer}` : ''}
                                  </div>
                                </td>
                                <td className="px-3 py-2 align-top whitespace-nowrap text-xs font-medium text-gray-700">
                                  {localizedRate || t('manualReference')}
                                </td>
                              </tr>
                            );
                          });
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TemplatesView;
