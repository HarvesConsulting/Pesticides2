import React, { useEffect, useState } from 'react';
import {
  FarmProfile,
  OperationalPlan,
  PlotType,
  ProcurementRequest,
  ProductPriceEntry,
  ProductStockEntry,
  SaveFarmProfileInput,
  SavedPlan,
} from '../types';
import { doesRecordBelongToFarm } from '../services/farmProfileDbService';
import { useTranslation } from '../contexts/LanguageContext';

interface FarmProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  farmProfiles: FarmProfile[];
  activeFarmProfile: FarmProfile | null;
  isCloudAuthenticated: boolean;
  allSavedPlans: SavedPlan[];
  allOperationalPlans: OperationalPlan[];
  allProductStock: ProductStockEntry[];
  allProductPrices: ProductPriceEntry[];
  allProcurementRequests: ProcurementRequest[];
  onSelectFarm: (farmId: string) => void;
  onCreateFarm: (input: SaveFarmProfileInput) => Promise<FarmProfile>;
  onUpdateFarm: (farmId: string, input: SaveFarmProfileInput) => Promise<void>;
  onDeleteFarm: (farmId: string) => Promise<void>;
}

const FarmProfileModal: React.FC<FarmProfileModalProps> = ({
  isOpen,
  onClose,
  farmProfiles,
  activeFarmProfile,
  isCloudAuthenticated,
  allSavedPlans,
  allOperationalPlans,
  allProductStock,
  allProductPrices,
  allProcurementRequests,
  onSelectFarm,
  onCreateFarm,
  onUpdateFarm,
  onDeleteFarm,
}) => {
  const { t } = useTranslation();

  const [formMode, setFormMode] = useState<'none' | 'create' | 'edit'>('none');
  const [editingFarmId, setEditingFarmId] = useState<string | null>(null);
  const [farmName, setFarmName] = useState('');
  const [region, setRegion] = useState('');
  const [totalAreaStr, setTotalAreaStr] = useState('');
  const [defaultPlotType, setDefaultPlotType] = useState<PlotType>('field');
  const [defaultAreaUnit, setDefaultAreaUnit] = useState<'га' | 'соток'>('га');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingFarmId, setDeletingFarmId] = useState<string | null>(null);
  const [confirmDeleteFarmId, setConfirmDeleteFarmId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormMode('none');
    setEditingFarmId(null);
    setConfirmDeleteFarmId(null);
    setErrorMsg(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (formMode !== 'none') {
          setFormMode('none');
          setEditingFarmId(null);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, formMode, onClose]);

  if (!isOpen) return null;

  const openCreateForm = () => {
    setFormMode('create');
    setEditingFarmId(null);
    setConfirmDeleteFarmId(null);
    setFarmName('');
    setRegion('');
    setTotalAreaStr('');
    setDefaultPlotType('field');
    setDefaultAreaUnit('га');
    setNotes('');
    setErrorMsg(null);
  };

  const openEditForm = (farm: FarmProfile) => {
    setFormMode('edit');
    setEditingFarmId(farm.id);
    setConfirmDeleteFarmId(null);
    setFarmName(farm.farmName);
    setRegion(farm.region || '');
    setTotalAreaStr(typeof farm.totalAreaHa === 'number' ? String(farm.totalAreaHa) : '');
    setDefaultPlotType(farm.defaultPlotType === 'home' ? 'home' : 'field');
    setDefaultAreaUnit(farm.defaultAreaUnit === 'соток' ? 'соток' : 'га');
    setNotes(farm.notes || '');
    setErrorMsg(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = farmName.trim();
    if (!trimmedName) {
      setErrorMsg('Вкажіть назву господарства.');
      return;
    }

    let parsedArea: number | undefined;
    if (totalAreaStr.trim()) {
      const normalized = Number(totalAreaStr.replace(',', '.'));
      if (!Number.isFinite(normalized) || normalized <= 0 || normalized > 10000000) {
        setErrorMsg('Площа має бути додатним числом (до 10 000 000 га).');
        return;
      }
      parsedArea = normalized;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const payload: SaveFarmProfileInput = {
      farmName: trimmedName,
      region: region.trim() || undefined,
      totalAreaHa: parsedArea,
      defaultPlotType,
      defaultAreaUnit,
      notes: notes.trim() || undefined,
    };

    try {
      if (formMode === 'create') {
        const created = await onCreateFarm(payload);
        onSelectFarm(created.id);
        setFormMode('none');
      } else if (formMode === 'edit' && editingFarmId) {
        await onUpdateFarm(editingFarmId, payload);
        setFormMode('none');
        setEditingFarmId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не вдалося зберегти профіль господарства.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async (farm: FarmProfile) => {
    if (farmProfiles.length <= 1) {
      setErrorMsg(t('farmDeleteLastError'));
      return;
    }
    const farmPlans = allSavedPlans.filter((p) => doesRecordBelongToFarm(p.farmId, farm));
    if (farmPlans.some((p) => p.isLocked)) {
      setErrorMsg(t('farmDeleteLockedError', { name: farm.farmName }));
      setConfirmDeleteFarmId(null);
      return;
    }

    setDeletingFarmId(farm.id);
    setErrorMsg(null);
    try {
      await onDeleteFarm(farm.id);
      setConfirmDeleteFarmId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не вдалося видалити господарство.');
    } finally {
      setDeletingFarmId(null);
    }
  };

  const getFarmStats = (farm: FarmProfile) => {
    const plans = allSavedPlans.filter((p) => doesRecordBelongToFarm(p.farmId, farm));
    const planIds = new Set(plans.map((p) => p.id));
    const schedulesCount = allOperationalPlans.filter(
      (op) => doesRecordBelongToFarm(op.farmId, farm) && planIds.has(op.basePlanId)
    ).length;
    const stockCount = allProductStock.filter(
      (s) => doesRecordBelongToFarm(s.farmId, farm) && s.quantity > 0
    ).length;
    const pricesCount = allProductPrices.filter((p) => doesRecordBelongToFarm(p.farmId, farm)).length;
    const requestsCount = allProcurementRequests.filter((r) =>
      doesRecordBelongToFarm(r.farmId, farm)
    ).length;
    const hasLocked = plans.some((p) => p.isLocked);

    return {
      plansCount: plans.length,
      schedulesCount,
      stockCount,
      pricesCount,
      requestsCount,
      hasLocked,
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="farm-profiles-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="agro-modal-panel w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 id="farm-profiles-modal-title" className="text-lg font-bold text-slate-900">
              {t('farmProfilesTitle')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{t('farmProfilesSubtitle')}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {formMode === 'none' && (
              <button
                type="button"
                onClick={openCreateForm}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
              >
                {t('farmSwitcherCreate')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t('close')}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {!isCloudAuthenticated && (
            <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              {t('farmLocalHint')}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Create / Edit Farm Form */}
          {formMode !== 'none' && (
            <form
              onSubmit={handleFormSubmit}
              className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {formMode === 'create' ? t('farmCreateBtn') : t('farmEditBtn')}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setFormMode('none');
                    setEditingFarmId(null);
                    setErrorMsg(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  {t('farmCancelBtn')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('farmFieldName')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength={140}
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    placeholder={t('farmFieldNamePlaceholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('farmFieldRegion')}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder={t('farmFieldRegionPlaceholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('farmFieldArea')}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="10000000"
                    value={totalAreaStr}
                    onChange={(e) => setTotalAreaStr(e.target.value)}
                    placeholder={t('farmFieldAreaPlaceholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('farmFieldPlotType')}
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-white border border-slate-200 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setDefaultPlotType('field');
                        setDefaultAreaUnit('га');
                      }}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                        defaultPlotType === 'field'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {t('plotFieldTitle')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDefaultPlotType('home');
                        setDefaultAreaUnit('соток');
                      }}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                        defaultPlotType === 'home'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {t('plotHomeTitle')}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('farmFieldAreaUnit')}
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-white border border-slate-200 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setDefaultAreaUnit('га')}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                        defaultAreaUnit === 'га'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      га
                    </button>
                    <button
                      type="button"
                      onClick={() => setDefaultAreaUnit('соток')}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                        defaultAreaUnit === 'соток'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      соток
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('farmFieldNotes')}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t('farmFieldNotesPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormMode('none');
                    setEditingFarmId(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {t('farmCancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
                >
                  {isSubmitting
                    ? t('profileSavingBtn')
                    : formMode === 'create'
                    ? t('farmCreateBtn')
                    : t('farmSaveBtn')}
                </button>
              </div>
            </form>
          )}

          {/* Farm Profile Cards */}
          <div className="space-y-3">
            {farmProfiles.map((farm) => {
              const isActive = activeFarmProfile?.id === farm.id;
              const stats = getFarmStats(farm);
              const isConfirmingDelete = confirmDeleteFarmId === farm.id;
              const isDeleting = deletingFarmId === farm.id;

              return (
                <div
                  key={farm.id}
                  className={`p-4 rounded-2xl border transition-colors ${
                    isActive
                      ? 'border-emerald-400 bg-emerald-50/40 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 truncate">
                          {farm.farmName}
                        </h3>
                        {isActive && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-semibold">
                            {t('farmActiveBadge')}
                          </span>
                        )}
                        {farm.isDefault && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-medium">
                            {t('farmDefaultBadge')}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600">
                        {farm.region && <span>{farm.region}</span>}
                        {typeof farm.totalAreaHa === 'number' && (
                          <span>
                            {farm.region ? '· ' : ''}
                            {farm.totalAreaHa} га
                          </span>
                        )}
                        <span>
                          {farm.region || typeof farm.totalAreaHa === 'number' ? '· ' : ''}
                          {farm.defaultPlotType === 'home' ? t('plotHomeTitle') : t('plotFieldTitle')} (
                          {farm.defaultAreaUnit || 'га'})
                        </span>
                      </div>

                      {farm.notes && (
                        <p className="text-xs text-slate-500 leading-relaxed pt-0.5">
                          {farm.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectFarm(farm.id);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                        >
                          {t('farmSelectBtn')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditForm(farm)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                      >
                        {t('farmEditBtn')}
                      </button>
                      {farmProfiles.length > 1 && (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => {
                            if (stats.hasLocked) {
                              setErrorMsg(t('farmDeleteLockedError', { name: farm.farmName }));
                              return;
                            }
                            setErrorMsg(null);
                            setConfirmDeleteFarmId(isConfirmingDelete ? null : farm.id);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-600 disabled:opacity-50 transition-colors"
                        >
                          {t('farmDeleteBtn')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-farm stats */}
                  <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-5 gap-2 text-center">
                    <div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {stats.plansCount}
                      </div>
                      <div className="text-[11px] text-slate-500">{t('farmStatsPlans')}</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {stats.schedulesCount}
                      </div>
                      <div className="text-[11px] text-slate-500">{t('farmStatsSchedules')}</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {stats.stockCount}
                      </div>
                      <div className="text-[11px] text-slate-500">{t('farmStatsStock')}</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {stats.pricesCount}
                      </div>
                      <div className="text-[11px] text-slate-500">{t('farmStatsPrices')}</div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {stats.requestsCount}
                      </div>
                      <div className="text-[11px] text-slate-500">{t('farmStatsProcurement')}</div>
                    </div>
                  </div>

                  {/* Delete Confirmation */}
                  {isConfirmingDelete && (
                    <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-red-900 space-y-0.5">
                        <div className="font-bold">
                          {t('farmDeleteConfirmTitle', { name: farm.farmName })}
                        </div>
                        <p className="text-red-800">{t('farmDeleteConfirmDesc')}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFarmId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {t('farmCancelBtn')}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleConfirmDelete(farm)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold"
                        >
                          {t('farmDeleteConfirmBtn')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FarmProfileModal;
