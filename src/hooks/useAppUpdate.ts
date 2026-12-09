import { useCallback, useEffect, useState } from 'react';
import { APP_VERSION, compareVersions } from '../version';
import { apiUrl } from '../utils/api';

export interface AppVersionInfo {
  version: string;
  apkUrl: string | null;
  notes: string | null;
}

const DISMISSED_KEY = 'chikki_update_dismissed_version';

export function useAppUpdate() {
  const [latest, setLatest] = useState<AppVersionInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  });
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch(apiUrl('/api/app/version'), { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<AppVersionInfo>;
      if (!data.version) return;
      setLatest({
        version: String(data.version),
        apkUrl: data.apkUrl ? String(data.apkUrl) : null,
        notes: data.notes ? String(data.notes) : null,
      });
    } catch {
      // Offline or server unreachable: keep the app usable.
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void check();

    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisible);

    const timer = window.setInterval(() => {
      void check();
    }, 5 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [check]);

  const dismiss = useCallback(() => {
    if (!latest) return;
    setDismissedVersion(latest.version);
    try {
      localStorage.setItem(DISMISSED_KEY, latest.version);
    } catch {
      // Ignore storage errors (private mode, etc.)
    }
  }, [latest]);

  const applyUpdate = useCallback(async () => {
    const isNative =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

    if (isNative) {
      if (latest?.apkUrl) {
        window.open(latest.apkUrl, '_blank', 'noopener');
      } else {
        alert('नया वर्जन उपलब्ध है। कृपया ऐप को स्टोर/डाउनलोड पेज से अपडेट करें।');
      }
      return;
    }

    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
      }
    } catch {
      // Ignore cache/worker errors and just reload.
    }

    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  }, [latest]);

  const updateAvailable =
    !!latest && compareVersions(latest.version, APP_VERSION) > 0 && latest.version !== dismissedVersion;

  return { updateAvailable, latest, currentVersion: APP_VERSION, checking, check, dismiss, applyUpdate };
}
