import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { PlotType, UpdateUserProfileInput, UserProfile } from '../types';
import { useTranslation } from '../contexts/LanguageContext';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  onSaveProfile: (input: UpdateUserProfileInput) => Promise<void>;
  onLogout: () => void;
  stats: {
    savedPlansCount: number;
    operationalPlansCount: number;
    templatesCount: number;
    stockPositionsCount: number;
  };
}

function getInitials(name: string | undefined, email: string | undefined): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatDateLabel(ms: number | undefined): string | null {
  if (!ms || ms <= 0) return null;
  try {
    return new Date(ms).toLocaleDateString('uk-UA', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  firebaseUser,
  userProfile,
  onSaveProfile,
  onLogout,
  stats,
}) => {
  const { t } = useTranslation();

  const [displayName, setDisplayName] = useState('');
  const [farmName, setFarmName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [region, setRegion] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultPlotType, setDefaultPlotType] = useState<PlotType>('field');
  const [defaultAreaUnit, setDefaultAreaUnit] = useState<'га' | 'соток'>('га');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(
      userProfile?.displayName ||
        firebaseUser?.displayName ||
        firebaseUser?.email?.split('@')[0] ||
        ''
    );
    setFarmName(userProfile?.farmName || '');
    setRoleTitle(userProfile?.roleTitle || '');
    setRegion(userProfile?.region || '');
    setPhone(userProfile?.phone || '');
    setDefaultPlotType(userProfile?.defaultPlotType === 'home' ? 'home' : 'field');
    setDefaultAreaUnit(userProfile?.defaultAreaUnit === 'соток' ? 'соток' : 'га');
    setErrorMsg(null);
    setSavedNotice(false);
    setAvatarFailed(false);
  }, [isOpen, userProfile, firebaseUser]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const email = userProfile?.email || firebaseUser?.email || '';
  const photoURL = !avatarFailed ? userProfile?.photoURL || firebaseUser?.photoURL || '' : '';
  const initials = getInitials(displayName || userProfile?.displayName, email);
  const createdLabel = formatDateLabel(userProfile?.createdAtMs);
  const lastLoginLabel = formatDateLabel(userProfile?.lastLoginAtMs);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMsg(t('profileSaveError'));
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setSavedNotice(false);

    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        farmName: farmName.trim() || undefined,
        roleTitle: roleTitle.trim() || undefined,
        region: region.trim() || undefined,
        phone: phone.trim() || undefined,
        defaultPlotType,
        defaultAreaUnit,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('profileSaveError'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="user-profile-modal-title" className="text-lg font-bold text-slate-900">
              {t('profileModalTitle')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{t('profileModalSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Identity & Stats Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="flex items-center gap-3.5 min-w-0">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName || email}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-emerald-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-base font-bold text-slate-900 truncate">
                  {displayName || email}
                </div>
                <div className="text-sm text-slate-600 truncate">{email}</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                    {t('profileVerifiedAccount')}
                  </span>
                  {createdLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('profileCreatedAt')}: {createdLabel}
                      </span>
                    </>
                  )}
                  {lastLoginLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('profileLastLogin')}: {lastLoginLabel}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 sm:gap-4 text-center shrink-0 pt-2 sm:pt-0">
              <div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.savedPlansCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsSavedPlans')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.operationalPlansCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsOperational')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.templatesCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsTemplates')}</div>
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {stats.stockPositionsCount}
                </div>
                <div className="text-[11px] text-slate-500">{t('profileStatsStock')}</div>
              </div>
            </div>
          </div>

          {/* Profile Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldDisplayName')} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t('profileFieldDisplayNamePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldFarmName')}
              </label>
              <input
                type="text"
                maxLength={140}
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder={t('profileFieldFarmNamePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldRoleTitle')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder={t('profileFieldRoleTitlePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldRegion')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder={t('profileFieldRegionPlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldPhone')}
              </label>
              <input
                type="tel"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('profileFieldPhonePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldDefaultPlotType')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setDefaultPlotType('field');
                    setDefaultAreaUnit('га');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    defaultPlotType === 'field'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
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
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    defaultPlotType === 'home'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('plotHomeTitle')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('profileFieldDefaultAreaUnit')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDefaultAreaUnit('га')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    defaultAreaUnit === 'га'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  га
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultAreaUnit('соток')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    defaultAreaUnit === 'соток'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  соток
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
              {t('profileSavedSuccess')}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span>{t('profileMenuSignOut')}</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {t('profileCancelBtn')}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                {isSaving ? t('profileSavingBtn') : t('profileSaveBtn')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserProfileModal;
