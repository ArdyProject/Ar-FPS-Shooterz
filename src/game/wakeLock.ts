import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export interface WakeLockStatus {
  supported: boolean;
  active: boolean;
  enabled: boolean;
  setEnabled: (v: boolean) => void;
}

/**
 * Keeps the screen awake during lobby & FPS combat using the Screen Wake Lock API.
 * Automatically re-acquires lock when returning to foreground.
 * Paired with Android FLAG_KEEP_SCREEN_ON in the compiled Capacitor APK.
 */
export function useWakeLock(shouldStayAwake: boolean): WakeLockStatus {
  const [enabled, setEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('mb_wake_lock');
    return saved !== 'false';
  });
  const [active, setActive] = useState(false);

  const supported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  useEffect(() => {
    localStorage.setItem('mb_wake_lock', String(enabled));
  }, [enabled]);

  useEffect(() => {
    if (!shouldStayAwake || !enabled) {
      setActive(false);
      return;
    }

    let sentinel: WakeLockSentinelLike | null = null;
    let disposed = false;

    const acquire = async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
          if (!disposed) setActive(true);
          sentinel.addEventListener?.('release', () => {
            if (!disposed) setActive(false);
          });
        }
      } catch {
        // Fallback: Android APK FLAG_KEEP_SCREEN_ON handles WebView natively
        if (!disposed) setActive(false);
      }
    };

    acquire();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel && !sentinel.released) {
        sentinel.release().catch(() => {});
      }
      setActive(false);
    };
  }, [shouldStayAwake, enabled]);

  return { supported, active, enabled, setEnabled };
}
