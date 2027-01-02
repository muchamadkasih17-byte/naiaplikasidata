import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const IOS_HINT_DISMISSED_KEY = 'nai_pwa_ios_hint_dismissed_v1';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

function detectPlatform() {
  if (typeof window === 'undefined') {
    return {
      isIos: false,
      isAndroid: false,
      isIosChrome: false,
      isInAppBrowser: false,
    };
  }
  const ua = window.navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(ua);
  const isIosChrome = isIos && /crios/i.test(ua);
  const isInAppBrowser =
    /WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Line\/|MicroMessenger|Twitter|Telegram|Snapchat|musical_ly|TikTok|BytedanceWebview/i.test(
      ua
    );
  return { isIos, isAndroid, isIosChrome, isInAppBrowser };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window === 'undefined') return null;
    return (window.__naiDeferredInstallPrompt as BeforeInstallPromptEvent | null) || null;
  });
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [platform, setPlatform] = useState(() => detectPlatform());
  const [iosHintDismissed, setIosHintDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(IOS_HINT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setIsInstalled(detectStandalone());
    setPlatform(detectPlatform());
    if (window.__naiDeferredInstallPrompt) {
      setDeferredPrompt(window.__naiDeferredInstallPrompt as BeforeInstallPromptEvent);
    }

    const syncFromGlobalPrompt = () => {
      setDeferredPrompt(
        (window.__naiDeferredInstallPrompt as BeforeInstallPromptEvent | null) || null
      );
    };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const promptEvt = e as BeforeInstallPromptEvent;
      window.__naiDeferredInstallPrompt = promptEvt;
      setDeferredPrompt(promptEvt);
      window.dispatchEvent(new Event('nai-pwa-prompt-ready'));
    };

    const handleInstalled = () => {
      window.__naiDeferredInstallPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('nai-pwa-prompt-ready', syncFromGlobalPrompt);
    window.addEventListener('nai-pwa-installed', handleInstalled);

    const media = window.matchMedia('(display-mode: standalone)');
    const handleMediaChange = (evt: MediaQueryListEvent) => {
      if (evt.matches) setIsInstalled(true);
    };
    media.addEventListener?.('change', handleMediaChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('nai-pwa-prompt-ready', syncFromGlobalPrompt);
      window.removeEventListener('nai-pwa-installed', handleInstalled);
      media.removeEventListener?.('change', handleMediaChange);
    };
  }, []);

  const promptInstall = async (): Promise<boolean> => {
    const promptEvt =
      deferredPrompt ||
      (typeof window !== 'undefined'
        ? (window.__naiDeferredInstallPrompt as BeforeInstallPromptEvent | null)
        : null);
    if (!promptEvt) return false;
    try {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      window.__naiDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      window.dispatchEvent(new Event('nai-pwa-prompt-ready'));
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        window.dispatchEvent(new Event('nai-pwa-installed'));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const dismissIosHint = () => {
    setIosHintDismissed(true);
    try {
      localStorage.setItem(IOS_HINT_DISMISSED_KEY, '1');
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  };

  const canInstallAndroid = !isInstalled && Boolean(deferredPrompt);
  const showIosHint =
    !isInstalled && platform.isIos && !iosHintDismissed && !canInstallAndroid;

  return {
    isInstalled,
    isIos: platform.isIos,
    isAndroid: platform.isAndroid,
    isIosChrome: platform.isIosChrome,
    isInAppBrowser: platform.isInAppBrowser,
    canInstallAndroid,
    showIosHint,
    promptInstall,
    dismissIosHint,
  };
}
