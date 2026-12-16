import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AppSection, FarmProfile, UserProfile } from '../types';
import { ActiveBuilderDraftInfo } from './CollectiveAgronomistPage';
import { OnboardingGuideMode } from './OnboardingGuideOverlay';
import { MenuIcon } from './icons/MenuIcon';
import LanguageSwitcher from './LanguageSwitcher';
import { useTranslation } from '../contexts/LanguageContext';

interface TopProductItem {
  name: string;
  activeIngredientEN: string;
  categoryLabel: string;
  categoryTone: string;
  url?: string;
}

interface HeaderProps {
  activeSection: AppSection;
  canGoBack?: boolean;
  canGoForward?: boolean;
  savedPlansCount?: number;
  stockPositionsCount?: number;
  compatibilityRulesCount?: number;
  pricedProductsCount?: number;
  totalCatalogProductsCount?: number;
  stateRegistryCount?: number;
  euRegistryCount?: number;
  farmProfiles?: FarmProfile[];
  activeFarmProfile?: FarmProfile | null;
  onSelectFarmProfile?: (farmId: string) => void;
  onRenameFarmProfile?: (farm: FarmProfile, newName: string) => Promise<void>;
  onOpenFarmManager?: () => void;
  userProfile?: UserProfile | null;
  firebaseUser?: User | null;
  isCloudAuthenticated?: boolean;
  isGoogleSigningIn?: boolean;
  onBackClick?: () => void;
  onForwardClick?: () => void;
  onHomeClick: () => void;
  onOpenCrops: () => void;
  onOpenBuilder: () => void;
  onOpenSchedules: () => void;
  onOpenAnalytics: () => void;
  onOpenTemplates: () => void;
  onOpenSavedPlans: () => void;
  onOpenStockDb: () => void;
  onOpenCompatibilityDb: () => void;
  onOpenPriceDb: () => void;
  onOpenProductDb: () => void;
  onOpenStateRegistryDb: () => void;
  onOpenEuRegistryDb: () => void;
  onOpenChat: () => void;
  showChatIntroBeacon?: boolean;
  onOpenAbout: () => void;
  onSignInGoogle: () => Promise<User | null>;
  onOpenProfile: () => void;
  onLogout: () => void;
  onMenuClick: () => void;
  isLandscapeMode?: boolean;
  onToggleLandscapeMode?: () => void;
  isDarkMode?: boolean;
  onToggleThemeMode?: () => void;
  activeBuilderDraft?: ActiveBuilderDraftInfo | null;
  onStartOnboardingGuide?: (mode: OnboardingGuideMode) => void;
  isAdmin?: boolean;
  adminUniqueUsersCount?: number | null;
  adminActiveUsers30dCount?: number | null;
  isLoadingAdminStats?: boolean;
  adminStatsError?: string | null;
  onRefreshAdminStats?: () => void;
}

const DATABASE_SECTIONS: AppSection[] = [
  'stockDb',
  'compatibilityDb',
  'priceDb',
  'productDb',
  'stateRegistryDb',
  'euRegistryDb',
];

const Header: React.FC<HeaderProps> = ({
  activeSection,
  canGoBack = false,
  canGoForward = false,
  savedPlansCount = 0,
  stockPositionsCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  totalCatalogProductsCount = 0,
  stateRegistryCount = 13360,
  euRegistryCount = 1486,
  farmProfiles = [],
  activeFarmProfile = null,
  onSelectFarmProfile,
  onRenameFarmProfile,
  onOpenFarmManager,
  userProfile = null,
  firebaseUser = null,
  isCloudAuthenticated = false,
  isGoogleSigningIn = false,
  onBackClick,
  onForwardClick,
  onHomeClick,
  onOpenCrops,
  onOpenBuilder,
  onOpenSchedules,
  onOpenAnalytics,
  onOpenTemplates,
  onOpenSavedPlans,
  onOpenStockDb,
  onOpenCompatibilityDb,
  onOpenPriceDb,
  onOpenProductDb,
  onOpenStateRegistryDb,
  onOpenEuRegistryDb,
  onOpenChat,
  showChatIntroBeacon = false,
  onOpenAbout,
  onSignInGoogle,
  onOpenProfile,
  onLogout,
  onMenuClick,
  isLandscapeMode = false,
  onToggleLandscapeMode,
  isDarkMode = false,
  onToggleThemeMode,
  activeBuilderDraft = null,
  onStartOnboardingGuide,
  isAdmin = false,
  adminUniqueUsersCount = null,
  adminActiveUsers30dCount = null,
  isLoadingAdminStats = false,
  adminStatsError = null,
  onRefreshAdminStats,
}) => {
  const { t, language } = useTranslation();
  const [isDbDropdownOpen, setIsDbDropdownOpen] = useState(false);
  const [isFarmMenuOpen, setIsFarmMenuOpen] = useState(false);
  const [renamingFarmId, setRenamingFarmId] = useState<string | null>(null);
  const [renameFarmValue, setRenameFarmValue] = useState('');
  const [isRenamingFarm, setIsRenamingFarm] = useState(false);
  const [renameFarmError, setRenameFarmError] = useState<string | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isGuideMenuOpen, setIsGuideMenuOpen] = useState(false);
  const [isTickerPaused, setIsTickerPaused] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const dbDropdownRef = useRef<HTMLDivElement | null>(null);
  const dbDropdownCloseTimerRef = useRef<number | null>(null);
  const desktopFarmMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileFarmMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const guideMenuRef = useRef<HTMLDivElement | null>(null);

  const openDbDropdownOnHover = () => {
    if (dbDropdownCloseTimerRef.current !== null) {
      window.clearTimeout(dbDropdownCloseTimerRef.current);
      dbDropdownCloseTimerRef.current = null;
    }
    setIsDbDropdownOpen(true);
  };

  const closeDbDropdownWithDelay = () => {
    if (dbDropdownCloseTimerRef.current !== null) {
      window.clearTimeout(dbDropdownCloseTimerRef.current);
    }
    dbDropdownCloseTimerRef.current = window.setTimeout(() => {
      setIsDbDropdownOpen(false);
      dbDropdownCloseTimerRef.current = null;
    }, 140);
  };

  useEffect(() => {
    return () => {
      if (dbDropdownCloseTimerRef.current !== null) {
        window.clearTimeout(dbDropdownCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [userProfile?.photoURL, firebaseUser?.photoURL]);

  useEffect(() => {
    if (!isDbDropdownOpen && !isFarmMenuOpen && !isProfileMenuOpen && !isGuideMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (dbDropdownRef.current && !dbDropdownRef.current.contains(event.target as Node)) {
        setIsDbDropdownOpen(false);
      }
      const clickedInsideFarmMenu =
        (desktopFarmMenuRef.current && desktopFarmMenuRef.current.contains(event.target as Node)) ||
        (mobileFarmMenuRef.current && mobileFarmMenuRef.current.contains(event.target as Node));
      if (!clickedInsideFarmMenu) {
        setIsFarmMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
      if (guideMenuRef.current && !guideMenuRef.current.contains(event.target as Node)) {
        setIsGuideMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDbDropdownOpen(false);
        setIsFarmMenuOpen(false);
        setIsProfileMenuOpen(false);
        setIsGuideMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDbDropdownOpen, isFarmMenuOpen, isProfileMenuOpen, isGuideMenuOpen]);

  useEffect(() => {
    if (!isFarmMenuOpen) {
      setRenamingFarmId(null);
      setRenameFarmValue('');
      setRenameFarmError(null);
    }
  }, [isFarmMenuOpen]);

  const startRenamingFarm = (farm: FarmProfile) => {
    setRenamingFarmId(farm.id);
    setRenameFarmValue(farm.farmName);
    setRenameFarmError(null);
  };

  const cancelRenamingFarm = () => {
    setRenamingFarmId(null);
    setRenameFarmValue('');
    setRenameFarmError(null);
  };

  const submitRenameFarm = async (farm: FarmProfile) => {
    const trimmed = renameFarmValue.trim();
    if (!trimmed) {
      setRenameFarmError(
        language === 'uk' ? 'Введіть назву господарства' : 'Enter a farm name'
      );
      return;
    }
    if (trimmed === farm.farmName.trim()) {
      cancelRenamingFarm();
      return;
    }
    if (!onRenameFarmProfile) {
      cancelRenamingFarm();
      return;
    }
    setIsRenamingFarm(true);
    setRenameFarmError(null);
    try {
      await onRenameFarmProfile(farm, trimmed);
      cancelRenamingFarm();
    } catch (error) {
      console.error('Failed to rename farm profile:', error);
      setRenameFarmError(
        language === 'uk'
          ? 'Не вдалося зберегти назву. Спробуйте ще раз.'
          : 'Could not save the name. Please try again.'
      );
    } finally {
      setIsRenamingFarm(false);
    }
  };

  const farmListForMenu =
    farmProfiles.length > 0
      ? farmProfiles
      : activeFarmProfile
        ? [activeFarmProfile]
        : [];

  const renderFarmDropdownContent = () => (
    <>
      <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {t('farmProfilesTitle')}
        </span>
        <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
          {farmListForMenu.length}
        </span>
      </div>

      <div className="max-h-64 overflow-y-auto space-y-1">
        {farmListForMenu.map((farm) => {
          const isActive = activeFarmProfile?.id === farm.id;
          const isEditingThis = renamingFarmId === farm.id;

          if (isEditingThis) {
            return (
              <div
                key={farm.id}
                className="px-2 py-2 rounded-lg bg-slate-50 dark:bg-[#0e1526] border border-emerald-300 dark:border-emerald-500/50 space-y-1.5"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameFarmValue}
                  onChange={(e) => {
                    setRenameFarmValue(e.target.value);
                    if (renameFarmError) setRenameFarmError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      void submitRenameFarm(farm);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      cancelRenamingFarm();
                    }
                  }}
                  maxLength={100}
                  disabled={isRenamingFarm}
                  placeholder={
                    language === 'uk' ? 'Назва господарства' : 'Farm name'
                  }
                  className="w-full px-2.5 py-1.5 text-sm rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#162033] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {renameFarmError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    {renameFarmError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={cancelRenamingFarm}
                    disabled={isRenamingFarm}
                    className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
                  >
                    {language === 'uk' ? 'Скасувати' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void submitRenameFarm(farm)}
                    disabled={isRenamingFarm}
                    className="px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 transition-colors"
                  >
                    {isRenamingFarm
                      ? language === 'uk'
                        ? 'Збереження...'
                        : 'Saving...'
                      : language === 'uk'
                        ? 'Зберегти'
                        : 'Save'}
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={farm.id}
              className={`group flex items-center gap-1 rounded-lg transition-colors ${
                isActive
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsFarmMenuOpen(false);
                  onSelectFarmProfile?.(farm.id);
                }}
                className={`flex-1 min-w-0 flex items-center justify-between gap-2 pl-3 pr-1.5 py-2 rounded-lg text-left text-sm ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{farm.farmName}</div>
                  {(farm.region || typeof farm.totalAreaHa === 'number') && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {[
                        farm.region,
                        typeof farm.totalAreaHa === 'number' ? `${farm.totalAreaHa} га` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
                {isActive && (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </button>

              {onRenameFarmProfile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startRenamingFarm(farm);
                  }}
                  title={
                    language === 'uk'
                      ? 'Змінити назву господарства'
                      : 'Rename farm'
                  }
                  aria-label={
                    language === 'uk'
                      ? `Змінити назву ${farm.farmName}`
                      : `Rename ${farm.farmName}`
                  }
                  className="mr-1.5 inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-400 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 transition-colors shrink-0"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                    />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {onOpenFarmManager && (
        <>
          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsFarmMenuOpen(false);
              onOpenFarmManager();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[38px] rounded-lg text-left text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors"
          >
            <span>{t('farmSwitcherManage')}</span>
            <span aria-hidden="true">+</span>
          </button>
        </>
      )}
    </>
  );

  const profileName =
    userProfile?.displayName ||
    firebaseUser?.displayName ||
    firebaseUser?.email?.split('@')[0] ||
    'Агроном';
  const profileEmail = userProfile?.email || firebaseUser?.email || '';
  const profilePhoto = !avatarFailed
    ? userProfile?.photoURL || firebaseUser?.photoURL || ''
    : '';
  const profileInitial =
    profileName.trim().charAt(0).toUpperCase() || 'A';

  const isInDatabase = DATABASE_SECTIONS.includes(activeSection);
  const isInSchedules = activeSection === 'operational' || activeSection === 'weeklySchedules';

  const navTabCls = (isActive: boolean) =>
    `inline-flex items-center h-11 px-0.5 text-[13.5px] whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
      isActive
        ? 'border-emerald-600 dark:border-emerald-400 text-emerald-700 dark:text-emerald-400 font-semibold'
        : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
    }`;

  const dbItems: Array<{
    id: AppSection;
    label: string;
    count: number;
    onClick: () => void;
  }> = [
    { id: 'stockDb', label: t('menuStockDb'), count: stockPositionsCount, onClick: onOpenStockDb },
    {
      id: 'compatibilityDb',
      label: t('menuCompatibilityDb'),
      count: compatibilityRulesCount,
      onClick: onOpenCompatibilityDb,
    },
    { id: 'priceDb', label: t('menuPriceDb'), count: pricedProductsCount, onClick: onOpenPriceDb },
    {
      id: 'productDb',
      label: t('menuProductDb'),
      count: totalCatalogProductsCount,
      onClick: onOpenProductDb,
    },
    {
      id: 'stateRegistryDb',
      label: t('menuStateRegistryDb'),
      count: stateRegistryCount,
      onClick: onOpenStateRegistryDb,
    },
    {
      id: 'euRegistryDb',
      label: t('menuEuRegistryDb'),
      count: euRegistryCount,
      onClick: onOpenEuRegistryDb,
    },
  ];

  const topProducts: TopProductItem[] = [
    { name: 'Зорвек Інкантія', activeIngredientEN: 'oxathiapiprolin + famoxadone', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Ридоміл Голд Р', activeIngredientEN: 'metalaxyl-m + copper oxychloride', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Сігнум', activeIngredientEN: 'boscalid + pyraclostrobin', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Квадріс', activeIngredientEN: 'azoxystrobin', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },
    { name: 'Медян Екстра', activeIngredientEN: 'copper oxychloride', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700 dark:text-sky-400' },

    { name: 'Белт', activeIngredientEN: 'flubendiamide', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Радіант', activeIngredientEN: 'spinetoram', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Проклейм', activeIngredientEN: 'emamectin benzoate', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Мовенто', activeIngredientEN: 'spirotetramat', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },
    { name: 'Кораген', activeIngredientEN: 'chlorantraniliprole', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700 dark:text-rose-400' },

    { name: 'Зенкор', activeIngredientEN: 'metribuzin', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Тітус', activeIngredientEN: 'rimsulfuron', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Челендж', activeIngredientEN: 'aclonifen', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Фузілад Форте', activeIngredientEN: 'fluazifop-P-butyl', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },
    { name: 'Гезагард', activeIngredientEN: 'prometryn', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700 dark:text-amber-400' },

    { name: 'Камбаліо® Смарт', activeIngredientEN: 'fluxapyroxad + pyraclostrobin', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.cropscience.bayer.ua/Products/Fungicides/KambalioSmart' },
    { name: 'Акваті', activeIngredientEN: 'prosulfocarb', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.syngenta.ua/akvati-800-ec-ke-novynka-vid-synhenta' },
    { name: 'Ріджбек', activeIngredientEN: 'isocycloseram', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.corteva.com.ua/products-and-solutions/crop-protection/ridgeback.html' },
    { name: 'Вантакор', activeIngredientEN: 'chlorantraniliprole', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://fmc.com/ua/uk/products/insecticides/vantacor/' },
    { name: 'Міравіс® Нео', activeIngredientEN: 'azoxystrobin + pydiflumetofen + propiconazole', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700 dark:text-violet-400', url: 'https://www.syngenta.ua/sites/g/files/kgtney1466/files/media/document/2023/12/22/%D0%BA%D0%B0%D1%82%D0%B0%D0%BB%D0%BE%D0%B3_%D0%BD%D0%BE%D0%B2%D0%B8%D0%BD%D0%BE%D0%BA_%D0%BA.pdf' },
  ];

  const getProductSearchUrl = (product: TopProductItem): string => {
    if (product.url) return product.url;
    const query = encodeURIComponent(`${product.name} ціна купити`);
    return `https://www.google.com/search?q=${query}`;
  };

  const renderTickerSet = (keyPrefix: string) =>
    topProducts.map((product) => {
      const displayName = language === 'uk' ? product.name : product.activeIngredientEN;
      return (
        <a
          key={`${keyPrefix}-${product.name}`}
          href={getProductSearchUrl(product)}
          target="_blank"
          rel="noopener noreferrer"
          title={`${product.categoryLabel}: ${displayName} — ${t('findPrice')}`}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
        >
          <span className={`font-semibold ${product.categoryTone}`}>
            {product.categoryLabel}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400">{displayName}</span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">↗</span>
        </a>
      );
    });

  return (
    <>
      <header className="w-full bg-white/95 dark:bg-[#0e1526]/95 backdrop-blur-md sticky top-0 z-40 transition-colors">
        {/* ROW 1: Brand + Global Actions */}
        <div className="border-b border-slate-100 dark:border-slate-800/80">
          <div className="agro-app-header-bar max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 h-13 sm:h-14 flex items-center justify-between gap-2 sm:gap-4">
            {/* Left: History + Shield Mark + Full Title */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onBackClick}
                  disabled={!canGoBack}
                  aria-label={t('back')}
                  title={t('back')}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white disabled:text-slate-300 dark:disabled:text-slate-600 disabled:bg-white dark:disabled:bg-[#121a2b] disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={onForwardClick}
                  disabled={!canGoForward}
                  aria-label={t('forward')}
                  title={t('forward')}
                  className={`${
                    canGoForward ? 'inline-flex' : 'hidden sm:inline-flex'
                  } items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white disabled:text-slate-300 dark:disabled:text-slate-600 disabled:bg-white dark:disabled:bg-[#121a2b] disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>

              <button
                type="button"
                onClick={onHomeClick}
                title={t('headerTitle')}
                className="flex items-center gap-2.5 min-h-[36px] min-w-0 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
              >
                <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0 group-hover:bg-emerald-700 transition-colors">
                  <svg
                    className="w-4 h-4 sm:w-5 sm:h-5"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
                  </svg>
                </span>
                <span className="text-sm sm:text-base lg:text-[17px] font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors truncate">
                  {t('headerTitle')}
                </span>
              </button>
            </div>

            {/* Right: Saved · N | Cloud/Profile Pill | Settings | Theme Toggle | Language (+ Mobile Menu) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenSavedPlans}
                title={`${t('navSaved')} · ${savedPlansCount}`}
                aria-label={`${t('navSaved')} (${savedPlansCount})`}
                aria-current={activeSection === 'savedSystems' ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  activeSection === 'savedSystems'
                    ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] hover:bg-slate-50 dark:hover:bg-[#1e2a42] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="hidden sm:inline">{t('navSaved')}</span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{savedPlansCount}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={onRefreshAdminStats}
                  disabled={isLoadingAdminStats}
                  title={
                    adminStatsError
                      ? adminStatsError
                      : language === 'uk'
                        ? `Унікальних користувачів: ${
                            adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                          }${
                            adminActiveUsers30dCount !== null
                              ? ` · Активних за 30 днів: ${adminActiveUsers30dCount}`
                              : ''
                          } (натисніть, щоб оновити)`
                        : `Unique users: ${
                            adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                          }${
                            adminActiveUsers30dCount !== null
                              ? ` · Active (30d): ${adminActiveUsers30dCount}`
                              : ''
                          } (click to refresh)`
                  }
                  aria-label={
                    language === 'uk'
                      ? `Унікальних користувачів: ${
                          adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                        }`
                      : `Unique users: ${
                          adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                        }`
                  }
                  className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 tabular-nums disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 ${
                      isLoadingAdminStats ? 'animate-pulse' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span className="hidden xl:inline text-slate-600 dark:text-slate-300">
                    {language === 'uk' ? 'Користувачі' : 'Users'}
                  </span>
                  <span className="hidden xl:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                    {isLoadingAdminStats && adminUniqueUsersCount === null
                      ? '…'
                      : adminUniqueUsersCount !== null
                        ? adminUniqueUsersCount.toLocaleString(language === 'uk' ? 'uk-UA' : 'en-US')
                        : '—'}
                  </span>
                </button>
              )}

              {/* Cloud / Account Status Pill & Dropdown */}
              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsProfileMenuOpen((prev) => !prev)}
                  aria-expanded={isProfileMenuOpen}
                  aria-haspopup="menu"
                  aria-label={t('profileModalTitle')}
                  title={profileEmail ? `${profileName} (${profileEmail})` : profileName}
                  className={`inline-flex items-center gap-1.5 sm:gap-2 h-8 sm:h-9 pl-1 pr-1 sm:pl-1.5 sm:pr-3 rounded-full border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    isCloudAuthenticated
                      ? 'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-500/15 hover:bg-emerald-50 dark:hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] hover:bg-slate-50 dark:hover:bg-[#1e2a42] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {profilePhoto ? (
                    <img
                      src={profilePhoto}
                      alt={profileName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span
                      className={`w-6 h-6 rounded-full text-white text-xs font-bold inline-flex items-center justify-center shrink-0 ${
                        isCloudAuthenticated ? 'bg-emerald-600' : 'bg-slate-600 dark:bg-slate-500'
                      }`}
                    >
                      {profileInitial}
                    </span>
                  )}
                  <span className="hidden sm:inline">
                    {isCloudAuthenticated
                      ? t('headerCloudLabel')
                      : isGoogleSigningIn
                        ? t('authSigningIn')
                        : t('headerLocalLabel')}
                  </span>
                </button>

                {isProfileMenuOpen && (
                  <div
                    role="menu"
                    aria-label={t('profileModalTitle')}
                    className="fixed left-3 right-3 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-full mt-2 sm:w-72 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl p-1.5 z-50"
                  >
                    <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 mb-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {profileName}
                      </div>
                      {isCloudAuthenticated && profileEmail ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{profileEmail}</div>
                      ) : (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('profileLocalModeBadge')}</div>
                      )}
                      {activeFarmProfile?.farmName && (
                        <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium truncate mt-1">
                          {activeFarmProfile.farmName}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenProfile();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      <span>{t('profileMenuMyProfile')}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onMenuClick();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <MenuIcon className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                      <span>{t('headerMoreToolsMenu')}</span>
                    </button>

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                    {isCloudAuthenticated ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm font-semibold text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/15 transition-colors"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                        <span>{t('profileMenuSignOut')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          void onSignInGoogle().catch(() => {});
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors"
                      >
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                          <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.19 7.21 24 12 24z" />
                          <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.68s.38 3.18 1.04 4.5l3.99-1.14z" />
                          <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21z" />
                        </svg>
                        <span>{t('headerSignInGoogleFull')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Settings Button (opens Profile & Workspace settings) */}
              <button
                type="button"
                onClick={onOpenProfile}
                title={t('headerSettingsLabel')}
                aria-label={t('headerSettingsLabel')}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] hover:bg-slate-50 dark:hover:bg-[#1e2a42] text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span className="hidden lg:inline">{t('headerSettingsLabel')}</span>
              </button>

              {/* Night / Light Theme Toggle (matching Frai placement directly left of LanguageSwitcher) */}
              {onToggleThemeMode && (
                <button
                  type="button"
                  onClick={onToggleThemeMode}
                  aria-pressed={isDarkMode}
                  aria-label={
                    isDarkMode
                      ? language === 'uk'
                        ? 'Увімкнути світлий режим'
                        : 'Switch to light mode'
                      : language === 'uk'
                        ? 'Увімкнути нічний режим'
                        : 'Switch to dark mode'
                  }
                  title={
                    isDarkMode
                      ? language === 'uk'
                        ? 'Увімкнути світлий режим'
                        : 'Switch to light mode'
                      : language === 'uk'
                        ? 'Увімкнути нічний режим'
                        : 'Switch to dark mode'
                  }
                  className={`inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    isDarkMode
                      ? 'border-slate-700/80 bg-[#162033] text-amber-300 hover:bg-[#1e2a42] hover:text-amber-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {isDarkMode ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                      />
                    </svg>
                  )}
                </button>
              )}

              <LanguageSwitcher />

              {onToggleLandscapeMode && (
                <button
                  type="button"
                  onClick={onToggleLandscapeMode}
                  aria-pressed={isLandscapeMode}
                  aria-label={isLandscapeMode ? t('landscapeModeExit') : t('landscapeModeEnable')}
                  title={isLandscapeMode ? t('landscapeModeExit') : t('landscapeModeEnable')}
                  className={`md:hidden inline-flex items-center justify-center h-8 w-8 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    isLandscapeMode
                      ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    {isLandscapeMode ? (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zm5 14h.01"
                      />
                    ) : (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2zm14 5h.01"
                      />
                    )}
                  </svg>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenChat}
                aria-label={t('menuChat')}
                title={t('menuChat')}
                className={`md:hidden relative inline-flex items-center justify-center h-8 w-8 rounded-lg border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  activeSection === 'chat'
                    ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : showChatIntroBeacon
                      ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {showChatIntroBeacon && (
                  <span
                    className="agro-chat-beacon-ring pointer-events-none absolute inset-0 rounded-lg border-2 border-emerald-500"
                    aria-hidden="true"
                  />
                )}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={onMenuClick}
                className="md:hidden inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors shrink-0"
                aria-label={t('openMenu')}
              >
                <MenuIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* ROW 2: Primary Section Navigation Tabs (Desktop & Tablet) */}
        <div className="hidden md:block border-b border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#0e1526]">
          <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <nav
              aria-label={t('navGroupMain')}
              className="flex items-center gap-3.5 lg:gap-5 min-w-0"
            >
              <button
                type="button"
                onClick={onHomeClick}
                className={navTabCls(activeSection === 'landing')}
                aria-current={activeSection === 'landing' ? 'page' : undefined}
              >
                {t('menuHome')}
              </button>

              {(activeFarmProfile || onOpenFarmManager) && (
                <div ref={desktopFarmMenuRef} className="relative shrink-0 flex items-center">
                  <button
                    type="button"
                    onClick={() => setIsFarmMenuOpen((prev) => !prev)}
                    aria-expanded={isFarmMenuOpen}
                    aria-haspopup="menu"
                    title={`${t('farmSwitcherLabel')}: ${activeFarmProfile?.farmName || t('farmSwitcherLabel')}`}
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                      isFarmMenuOpen
                        ? 'border-emerald-300 dark:border-emerald-500/45 bg-emerald-50/80 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200/90 dark:border-slate-700/80 bg-slate-50/80 dark:bg-[#162033] hover:bg-slate-100 dark:hover:bg-[#1e2a42] hover:border-slate-300 dark:hover:border-slate-600 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"
                      />
                    </svg>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 max-w-[130px] lg:max-w-[175px] truncate">
                      {activeFarmProfile?.farmName || t('farmSwitcherLabel')}
                    </span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
                        isFarmMenuOpen ? 'rotate-180 text-emerald-700 dark:text-emerald-400' : ''
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {isFarmMenuOpen && (
                    <div
                      role="menu"
                      aria-label={t('farmProfilesTitle')}
                      className="absolute left-0 top-full mt-1.5 w-80 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl p-1.5 z-50"
                    >
                      {renderFarmDropdownContent()}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={onOpenCrops}
                className={navTabCls(activeSection === 'crops')}
                aria-current={activeSection === 'crops' ? 'page' : undefined}
              >
                {language === 'uk' ? 'Культури' : 'Crops'}
              </button>
              <button
                type="button"
                onClick={onOpenBuilder}
                className={`${navTabCls(activeSection === 'builder')} gap-1.5`}
                aria-current={activeSection === 'builder' ? 'page' : undefined}
                title={
                  activeBuilderDraft && activeSection !== 'builder'
                    ? t('activeDraftTabTooltip', { crop: t(activeBuilderDraft.cropType) })
                    : undefined
                }
              >
                <span>{t('navBuilder')}</span>
                {activeBuilderDraft && activeSection !== 'builder' && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      activeBuilderDraft.isUnsaved ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={onOpenSchedules}
                className={navTabCls(isInSchedules)}
                aria-current={isInSchedules ? 'page' : undefined}
              >
                {t('navSchedules')}
              </button>
              <button
                type="button"
                onClick={onOpenAnalytics}
                className={navTabCls(activeSection === 'systemsAnalytics')}
                aria-current={activeSection === 'systemsAnalytics' ? 'page' : undefined}
              >
                {t('navAnalytics')}
              </button>
              <button
                type="button"
                onClick={onOpenTemplates}
                className={navTabCls(activeSection === 'templates')}
                aria-current={activeSection === 'templates' ? 'page' : undefined}
              >
                {t('landingBtnTemplates')}
              </button>

              <div
                ref={dbDropdownRef}
                className="relative"
                onMouseEnter={openDbDropdownOnHover}
                onMouseLeave={closeDbDropdownWithDelay}
              >
                <button
                  type="button"
                  onClick={() => setIsDbDropdownOpen((prev) => !prev)}
                  aria-expanded={isDbDropdownOpen}
                  aria-haspopup="menu"
                  className={`${navTabCls(isInDatabase)} gap-1.5`}
                >
                  <span>{t('databasesMenuTitle')}</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isDbDropdownOpen ? 'rotate-180 text-emerald-700' : 'text-slate-400'
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isDbDropdownOpen && (
                  <div className="absolute left-0 top-full pt-1.5 w-72 z-50">
                    <div
                      role="menu"
                      aria-label={t('databasesMenuTitle')}
                      className="rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl p-1.5"
                    >
                      {dbItems.map((item) => {
                        const active = activeSection === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsDbDropdownOpen(false);
                              item.onClick();
                            }}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm transition-colors ${
                              active
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 font-medium'
                            }`}
                          >
                            <span className="truncate">{item.label}</span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                              {item.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative flex items-center">
                {showChatIntroBeacon && (
                  <button
                    type="button"
                    onClick={onOpenChat}
                    aria-label={
                      language === 'uk'
                        ? 'Відкрити спільний чат агрономів'
                        : 'Open Agronomist Community Chat'
                    }
                    className="agro-chat-beacon-float absolute bottom-[calc(100%-3px)] left-1/2 z-50 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-md whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-3 h-3 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                      />
                    </svg>
                    <span>{language === 'uk' ? 'Запитати колег' : 'Ask peers'}</span>
                    <span
                      className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-[5px] border-x-transparent border-t-[5px] border-t-emerald-600"
                      aria-hidden="true"
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenChat}
                  className={`${navTabCls(activeSection === 'chat')} gap-1.5 ${
                    showChatIntroBeacon && activeSection !== 'chat' ? 'text-emerald-700 font-semibold' : ''
                  }`}
                  aria-current={activeSection === 'chat' ? 'page' : undefined}
                >
                  <span>{t('menuChat')}</span>
                  {showChatIntroBeacon && (
                    <span className="relative inline-flex w-2 h-2 shrink-0" aria-hidden="true">
                      <span className="agro-chat-beacon-ring absolute inset-0 rounded-full bg-emerald-500" />
                      <span className="relative inline-flex rounded-full w-2 h-2 bg-emerald-600" />
                    </span>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenAbout}
                className={navTabCls(activeSection === 'about')}
                aria-current={activeSection === 'about' ? 'page' : undefined}
              >
                {t('menuAbout')}
              </button>
            </nav>
            {onStartOnboardingGuide && (
              <div ref={guideMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIsGuideMenuOpen((prev) => !prev)}
                  aria-expanded={isGuideMenuOpen}
                  aria-haspopup="menu"
                  title={
                    language === 'uk'
                      ? 'Інтерактивні гіди по роботі з програмою'
                      : 'Interactive walkthrough guides'
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-3.5 h-3.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span>{language === 'uk' ? 'Гід' : 'Guide'}</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3 h-3 shrink-0 transition-transform ${
                      isGuideMenuOpen ? 'rotate-180' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isGuideMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1.5 w-72 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl py-1.5 z-50"
                  >
                    <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      {language === 'uk' ? 'Оберіть інтерактивний гід' : 'Choose interactive guide'}
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsGuideMenuOpen(false);
                        onStartOnboardingGuide('creation');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-emerald-50/70 dark:hover:bg-emerald-500/15 transition-colors flex flex-col gap-0.5 cursor-pointer ${
                        activeSection === 'landing' || activeSection === 'builder'
                          ? 'bg-emerald-50/40 dark:bg-emerald-500/10'
                          : ''
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {language === 'uk'
                          ? 'Створення системи та конструктор'
                          : 'System creation & builder'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {language === 'uk'
                          ? 'Покроковий запуск, таблиця обробок, перевірки'
                          : 'Wizard, spray table, checks & saving'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsGuideMenuOpen(false);
                        onStartOnboardingGuide('schedules');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-emerald-50/70 dark:hover:bg-emerald-500/15 transition-colors flex flex-col gap-0.5 cursor-pointer ${
                        isInSchedules ? 'bg-emerald-50/40 dark:bg-emerald-500/10' : ''
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {language === 'uk' ? 'Тижневі графіки' : 'Weekly Schedules'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {language === 'uk'
                          ? 'Оперативний календар, позапланові, PDF та факт'
                          : 'Calendar, interim sprays, PDF export & actuals'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsGuideMenuOpen(false);
                        onStartOnboardingGuide('templates');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-emerald-50/70 dark:hover:bg-emerald-500/15 transition-colors flex flex-col gap-0.5 cursor-pointer ${
                        activeSection === 'templates' ? 'bg-emerald-50/40 dark:bg-emerald-500/10' : ''
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {language === 'uk' ? 'Шаблони систем захисту' : 'Protection Templates'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {language === 'uk'
                          ? 'Фільтри, перегляд схем і застосування до поля'
                          : 'Filtering, previewing & applying templates'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ROW 3: Mobile Farm Switcher + Desktop Running TOP Products Ticker */}
      <div className="w-full bg-slate-50/75 dark:bg-[#0b1120] border-b border-slate-200 dark:border-slate-800/80 relative z-30 transition-colors">
        <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 h-9 sm:h-10 flex items-center gap-2 sm:gap-3">
          {/* Mobile-only Inline Farm Selector (on md+ it lives in the top menu right after Home) */}
          {(activeFarmProfile || onOpenFarmManager) && (
            <div ref={mobileFarmMenuRef} className="relative shrink-0 md:hidden">
              <button
                type="button"
                onClick={() => setIsFarmMenuOpen((prev) => !prev)}
                aria-expanded={isFarmMenuOpen}
                aria-haspopup="menu"
                title={`${t('farmSwitcherLabel')}: ${activeFarmProfile?.farmName || t('farmSwitcherLabel')}`}
                className="inline-flex items-center gap-1.5 h-8 px-1.5 -ml-1.5 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800/80 text-xs sm:text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"
                  />
                </svg>
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {t('farmSwitcherLabel')}:
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 max-w-[155px] sm:max-w-[200px] truncate">
                  {activeFarmProfile?.farmName || t('farmSwitcherLabel')}
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
                    isFarmMenuOpen ? 'rotate-180 text-emerald-700 dark:text-emerald-400' : ''
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isFarmMenuOpen && (
                <div
                  role="menu"
                  aria-label={t('farmProfilesTitle')}
                  className="fixed left-3 right-3 top-24 sm:absolute sm:left-0 sm:right-auto sm:top-full mt-1.5 sm:w-80 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl p-1.5 z-50"
                >
                  {renderFarmDropdownContent()}
                </div>
              )}
            </div>
          )}

          {/* Running TOP Products Ticker */}
          <div className="hidden md:flex items-center flex-1 min-w-0 gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pr-2">
              {t('landingTopProductsLabel')}
            </span>

            <div className="marquee-container flex-1 min-w-0 overflow-hidden">
              <div className={`marquee-track items-center ${isTickerPaused ? 'is-paused' : ''}`}>
                <div className="flex items-center">{renderTickerSet('a')}</div>
                <div className="flex items-center" aria-hidden="true">{renderTickerSet('b')}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsTickerPaused((prev) => !prev)}
              aria-pressed={isTickerPaused}
              aria-label={isTickerPaused ? t('landingTickerPlay') : t('landingTickerPause')}
              title={isTickerPaused ? t('landingTickerPlay') : t('landingTickerPause')}
              className="inline-flex items-center justify-center w-7 h-7 rounded-md text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {isTickerPaused ? '▶' : '❚❚'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default Header;