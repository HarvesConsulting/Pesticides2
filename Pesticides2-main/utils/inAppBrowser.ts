export type InAppBrowserKind =
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'viber'
  | 'telegram'
  | 'other'
  | null;

export interface InAppBrowserInfo {
  isInAppBrowser: boolean;
  kind: InAppBrowserKind;
  appNameUk: string;
  appNameEn: string;
  isAndroid: boolean;
  isIOS: boolean;
  androidBrowserIntentUrl: string | null;
  currentUrl: string;
}

export function detectInAppBrowser(): InAppBrowserInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isInAppBrowser: false,
      kind: null,
      appNameUk: '',
      appNameEn: '',
      isAndroid: false,
      isIOS: false,
      androidBrowserIntentUrl: null,
      currentUrl: '',
    };
  }

  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);

  let kind: InAppBrowserKind = null;
  let appNameUk = '';
  let appNameEn = '';

  if (/TikTok|musical_ly|BytedanceWebview|ByteLocale|Trill/i.test(ua)) {
    kind = 'tiktok';
    appNameUk = 'TikTok';
    appNameEn = 'TikTok';
  } else if (/Instagram/i.test(ua)) {
    kind = 'instagram';
    appNameUk = 'Instagram';
    appNameEn = 'Instagram';
  } else if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) {
    kind = 'facebook';
    appNameUk = 'Facebook / Messenger';
    appNameEn = 'Facebook / Messenger';
  } else if (/Viber/i.test(ua)) {
    kind = 'viber';
    appNameUk = 'Viber';
    appNameEn = 'Viber';
  } else if (/Telegram/i.test(ua)) {
    kind = 'telegram';
    appNameUk = 'Telegram';
    appNameEn = 'Telegram';
  } else if (
    /LinkedInApp|Snapchat|Line\/|MicroMessenger/i.test(ua) ||
    (isAndroid && /; wv\)/i.test(ua))
  ) {
    kind = 'other';
    appNameUk = 'вбудованому додатку';
    appNameEn = 'in-app browser';
  }

  const currentUrl = window.location.href || '';
  let androidBrowserIntentUrl: string | null = null;

  if (isAndroid && currentUrl) {
    try {
      const parsed = new URL(currentUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const scheme = parsed.protocol.replace(':', '');
        const withoutProtocol = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
        // Opens Chrome on Android directly from TikTok/Instagram WebViews, falling back to default URL if Chrome is unavailable.
        androidBrowserIntentUrl = `intent://${withoutProtocol}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(
          currentUrl
        )};end`;
      }
    } catch {
      androidBrowserIntentUrl = null;
    }
  }

  return {
    isInAppBrowser: kind !== null,
    kind,
    appNameUk,
    appNameEn,
    isAndroid,
    isIOS,
    androidBrowserIntentUrl,
    currentUrl,
  };
}

export async function copyCurrentLinkToClipboard(url: string): Promise<boolean> {
  if (!url) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fallback below for restricted WebViews (e.g., TikTok / Instagram iOS)
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
