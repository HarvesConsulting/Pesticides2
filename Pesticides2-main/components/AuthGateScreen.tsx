import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { useTranslation } from '../contexts/LanguageContext';
import {
  attemptAutoRedirectToExternalBrowser,
  consumeAutoAuthQueryParam,
  copyCurrentLinkToClipboard,
  detectInAppBrowser,
  wasExplicitLogoutInSession,
} from '../utils/inAppBrowser';

export interface RememberedGoogleAccountHint {
  email: string;
  displayName?: string;
  photoURL?: string;
}

export interface GoogleSignInOptions {
  forceAccountPicker?: boolean;
  loginHint?: string;
  silentIfBlocked?: boolean;
}

interface AuthGateScreenProps {
  isAuthReady: boolean;
  firebaseUser: User | null;
  rememberedAccount: RememberedGoogleAccountHint | null;
  isGoogleSigningIn: boolean;
  authError: string | null;
  isDarkMode: boolean;
  onToggleThemeMode: () => void;
  onSignInGoogle: (options?: GoogleSignInOptions) => Promise<User | null>;
  onLogout: () => void;
}

function getSafeAvatarUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function getAccountInitial(account: RememberedGoogleAccountHint): string {
  const source = (account.displayName || account.email || 'G').trim();
  return source.charAt(0).toUpperCase() || 'G';
}

const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 01-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0012 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.29 14.29A7.22 7.22 0 014.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 000 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 001.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
    />
  </svg>
);

const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  isAuthReady,
  firebaseUser,
  rememberedAccount,
  isGoogleSigningIn,
  authError,
  isDarkMode,
  onToggleThemeMode,
  onSignInGoogle,
  onLogout,
}) => {
  const { language, setLanguage } = useTranslation();
  const isUk = language === 'uk';
  const isUnverifiedAccount = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isAutoRedirectingToBrowser, setIsAutoRedirectingToBrowser] = useState(false);
  const [arrivedFromExternalRedirect, setArrivedFromExternalRedirect] = useState(false);
  const hasTriggeredAutoAuthRef = useRef(false);

  const inAppBrowser = useMemo(() => detectInAppBrowser(), []);

  // Step 1: On first open inside Android in-app browsers (TikTok, Instagram, Facebook, etc.),
  // automatically redirect once into the external Chrome browser where the user's Google profile is saved.
  useEffect(() => {
    if (!isAuthReady || firebaseUser) return;
    if (!inAppBrowser.isInAppBrowser || !inAppBrowser.isAndroid || !inAppBrowser.androidBrowserIntentUrl) {
      return;
    }
    const timer = window.setTimeout(() => {
      const started = attemptAutoRedirectToExternalBrowser(inAppBrowser);
      if (started) {
        setIsAutoRedirectingToBrowser(true);
        window.setTimeout(() => setIsAutoRedirectingToBrowser(false), 3500);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isAuthReady, firebaseUser, inAppBrowser]);

  // Step 2: Once opened in the regular browser (after redirect or with a saved browser profile),
  // attempt seamless sign-in using the browser's saved Google profile without asking for login/password.
  useEffect(() => {
    if (!isAuthReady || firebaseUser || isGoogleSigningIn) return;
    if (inAppBrowser.isInAppBrowser) return;
    if (hasTriggeredAutoAuthRef.current) return;

    const fromRedirect = consumeAutoAuthQueryParam();
    if (fromRedirect) {
      setArrivedFromExternalRedirect(true);
    }

    const shouldAutoPrompt =
      fromRedirect || (Boolean(rememberedAccount?.email) && !wasExplicitLogoutInSession());

    if (!shouldAutoPrompt) return;
    hasTriggeredAutoAuthRef.current = true;

    void onSignInGoogle({
      forceAccountPicker: false,
      loginHint: rememberedAccount?.email,
      silentIfBlocked: true,
    });
  }, [
    isAuthReady,
    firebaseUser,
    isGoogleSigningIn,
    inAppBrowser.isInAppBrowser,
    rememberedAccount,
    onSignInGoogle,
  ]);

  const safeAvatarUrl =
    rememberedAccount && !avatarFailed ? getSafeAvatarUrl(rememberedAccount.photoURL) : null;

  const handleCopyLink = async () => {
    const ok = await copyCurrentLinkToClipboard(
      inAppBrowser.externalBrowserUrl || inAppBrowser.currentUrl || window.location.href
    );
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 3000);
    }
  };

  const inAppMenuInstruction = (() => {
    if (inAppBrowser.kind === 'tiktok') {
      return isUk
        ? 'Натисніть «•••» у правому верхньому куті та оберіть «Відкрити у браузері»'
        : 'Tap «•••» in the top-right corner and choose «Open in browser»';
    }
    if (inAppBrowser.kind === 'instagram') {
      return isUk
        ? 'Натисніть «•••» у правому верхньому куті та оберіть «Відкрити в зовнішньому браузері»'
        : 'Tap «•••» in the top-right corner and choose «Open in external browser»';
    }
    return isUk
      ? 'Натисніть меню «•••» у куті екрана та оберіть «Відкрити у браузері»'
      : 'Tap the «•••» menu in the corner and choose «Open in browser»';
  })();

  return (
    <div className="min-h-screen min-h-dvh flex flex-col bg-gray-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 transition-colors duration-150">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0d1424]/90 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
            </div>
            <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
              {isUk ? 'Система захисту овочевих культур' : 'Vegetable Protection System'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleThemeMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#19243b] transition-colors"
              aria-label={isDarkMode ? (isUk ? 'Денний режим' : 'Light mode') : (isUk ? 'Нічний режим' : 'Dark mode')}
              title={isDarkMode ? (isUk ? 'Денний режим' : 'Light mode') : (isUk ? 'Нічний режим' : 'Dark mode')}
            >
              {isDarkMode ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLanguage(isUk ? 'en' : 'uk')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#19243b] transition-colors"
            >
              {isUk ? 'EN' : 'UA'}
            </button>
          </div>
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        {!isAuthReady ? (
          <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
            <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
            <span className="text-sm font-medium">
              {isUk ? 'Відновлення сесії браузера…' : 'Restoring browser session…'}
            </span>
          </div>
        ) : (
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2.5">
              <div className="mx-auto w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/80 dark:border-emerald-500/30">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-6 h-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  />
                </svg>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {inAppBrowser.isInAppBrowser
                  ? isUk
                    ? 'Відкрийте у звичайному браузері'
                    : 'Open in your regular browser'
                  : isUk
                  ? 'Швидкий вхід через Google'
                  : 'Quick sign-in with Google'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {inAppBrowser.isInAppBrowser
                  ? isUk
                    ? `Ви відкрили посилання у вбудованому браузері ${inAppBrowser.appNameUk}. Google блокує вхід у таких браузерах — відкрийте сайт у Chrome або Safari для входу в 1 клік.`
                    : `You opened this link inside ${inAppBrowser.appNameEn}. Google blocks sign-in inside in-app browsers — open the site in Chrome or Safari for 1-tap sign-in.`
                  : isUk
                  ? 'Без введення логіна та пароля — використовується акаунт Google, вже збережений у вашому браузері.'
                  : 'No username or password required — uses the Google account already saved in your browser.'}
              </p>
            </div>

            {inAppBrowser.isInAppBrowser && (
              <div className="rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 space-y-3.5">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 dark:text-amber-100">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                    />
                  </svg>
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {isUk ? 'Як увійти без помилки:' : 'How to sign in smoothly:'}
                    </p>
                    <p className="text-amber-900/90 dark:text-amber-200/90 leading-snug">
                      {inAppMenuInstruction}
                    </p>
                  </div>
                </div>

                {isAutoRedirectingToBrowser && (
                  <div className="rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-3 py-2 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin shrink-0" />
                    <span>
                      {isUk
                        ? 'Перенаправляємо у браузер Chrome… Якщо перехід не спрацював, натисніть кнопку нижче.'
                        : 'Redirecting to Chrome browser… If it did not open, tap the button below.'}
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  {inAppBrowser.isAndroid && inAppBrowser.androidBrowserIntentUrl && (
                    <a
                      href={inAppBrowser.androidBrowserIntentUrl}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 text-center"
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
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        />
                      </svg>
                      <span>{isUk ? 'Відкрити у браузері (Chrome)' : 'Open in Chrome browser'}</span>
                    </a>
                  )}

                  {inAppBrowser.isAndroid && inAppBrowser.androidGenericIntentUrl && (
                    <a
                      href={inAppBrowser.androidGenericIntentUrl}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-white dark:bg-[#152036] hover:bg-emerald-50/70 dark:hover:bg-[#1b2944] text-emerald-800 dark:text-emerald-200 font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 text-center"
                    >
                      <span>{isUk ? 'Відкрити в іншому браузері' : 'Open in default browser'}</span>
                    </a>
                  )}

                  {inAppBrowser.isIOS && inAppBrowser.iosSafariUrl && (
                    <a
                      href={inAppBrowser.iosSafariUrl}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 text-center"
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
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        />
                      </svg>
                      <span>{isUk ? 'Відкрити у Safari' : 'Open in Safari'}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className={`w-full min-h-[44px] px-4 py-2 rounded-xl border font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 ${
                      linkCopied
                        ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200'
                        : 'bg-white dark:bg-[#152036] border-amber-300 dark:border-amber-500/40 text-slate-800 dark:text-slate-100 hover:bg-amber-50/70 dark:hover:bg-[#1b2944]'
                    }`}
                  >
                    {linkCopied ? (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                        <span>
                          {isUk
                            ? 'Посилання скопійовано — вставте в Chrome або Safari'
                            : 'Link copied — paste into Chrome or Safari'}
                        </span>
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        <span>{isUk ? 'Скопіювати посилання для браузера' : 'Copy link for browser'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {arrivedFromExternalRedirect && !inAppBrowser.isInAppBrowser && !authError && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
                {isUk
                  ? 'Чудово — сайт відкрито у браузері! Натисніть кнопку нижче, щоб миттєво увійти через збережений профіль Google.'
                  : 'Great — opened in your browser! Tap below to sign in instantly with your saved Google profile.'}
              </div>
            )}

            {isUnverifiedAccount && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-2">
                <p>
                  {isUk
                    ? 'Електронну пошту цього облікового запису не підтверджено. Будь ласка, увійдіть через підтверджений акаунт Google.'
                    : 'This account email is not verified. Please sign in with a verified Google account.'}
                </p>
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-xs font-semibold underline hover:text-amber-700 dark:hover:text-amber-100"
                >
                  {isUk ? 'Вийти та обрати інший акаунт' : 'Sign out and choose another account'}
                </button>
              </div>
            )}

            {authError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3.5 text-xs sm:text-sm text-rose-800 dark:text-rose-200 space-y-2">
                <p>{authError}</p>
                {!inAppBrowser.isInAppBrowser && (
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="text-xs font-semibold underline text-rose-700 dark:text-rose-300"
                  >
                    {linkCopied
                      ? isUk
                        ? 'Посилання скопійовано ✓'
                        : 'Link copied ✓'
                      : isUk
                      ? 'Скопіювати посилання, щоб відкрити в Chrome / Safari'
                      : 'Copy link to open in Chrome / Safari'}
                  </button>
                )}
              </div>
            )}

            <div className="space-y-3">
              {rememberedAccount ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void onSignInGoogle({
                        loginHint: rememberedAccount.email,
                        forceAccountPicker: false,
                      })
                    }
                    disabled={isGoogleSigningIn}
                    className="w-full min-h-[54px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 text-slate-800 border border-slate-300 dark:border-slate-600 shadow-xs transition-colors flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
                  >
                    {isGoogleSigningIn ? (
                      <div className="w-full flex items-center justify-center gap-2.5 py-1">
                        <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                        <span className="font-semibold text-sm text-slate-800">
                          {isUk ? 'Виконується вхід…' : 'Signing in…'}
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-3 min-w-0 text-left">
                          {safeAvatarUrl ? (
                            <img
                              src={safeAvatarUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={() => setAvatarFailed(true)}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <span className="w-9 h-9 rounded-full bg-emerald-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                              {getAccountInitial(rememberedAccount)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {isUk
                                ? `Продовжити як ${rememberedAccount.displayName || rememberedAccount.email.split('@')[0]}`
                                : `Continue as ${rememberedAccount.displayName || rememberedAccount.email.split('@')[0]}`}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {rememberedAccount.email}
                            </div>
                          </div>
                        </div>
                        <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onSignInGoogle({ forceAccountPicker: true })}
                    disabled={isGoogleSigningIn}
                    className="w-full py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors disabled:opacity-50"
                  >
                    {isUk ? 'Увійти через інший акаунт Google' : 'Use another Google account'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle({ forceAccountPicker: false })}
                  disabled={isGoogleSigningIn}
                  className={`w-full min-h-[50px] px-5 py-3 rounded-xl disabled:opacity-60 font-semibold text-sm sm:text-base shadow-xs transition-colors flex items-center justify-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 ${
                    inAppBrowser.isInAppBrowser
                      ? 'bg-slate-50 hover:bg-slate-100 dark:bg-[#172238] dark:hover:bg-[#1e2c48] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                      : 'bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-800 border border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {isGoogleSigningIn ? (
                    <>
                      <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                      <span>{isUk ? 'Виконується вхід…' : 'Signing in…'}</span>
                    </>
                  ) : (
                    <>
                      <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                      <span>
                        {inAppBrowser.isInAppBrowser
                          ? isUk
                            ? 'Спробувати увійти з Google тут'
                            : 'Try signing in with Google here'
                          : isUk
                          ? 'Увійти з Google'
                          : 'Sign in with Google'}
                      </span>
                    </>
                  )}
                </button>
              )}

              <p className="text-center text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                {isUk
                  ? 'Після першого входу браузер запам’ятає ваш профіль — повторно входити не знадобиться.'
                  : 'After your first sign-in, your browser keeps you signed in automatically.'}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  {isUk
                    ? 'Особисте хмарне збереження господарств, планів і складів'
                    : 'Private cloud storage for your farms, plans, and warehouse stock'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  {isUk
                    ? 'Доступ із комп’ютера та смартфона без втрати даних'
                    : 'Seamless sync across desktop and mobile without losing data'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  {isUk
                    ? 'Бази ЗЗР, моніторинг цін, реєстри України й ЄС та чат агрономів'
                    : 'Pesticide databases, price monitoring, UA/EU registries & agronomist chat'}
                </span>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
        © {new Date().getFullYear()} {isUk ? 'Всі права захищені' : 'All rights reserved'}
      </footer>
    </div>
  );
};

export default AuthGateScreen;
