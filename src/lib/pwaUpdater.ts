import { registerSW } from 'virtual:pwa-register';
import { isDesktopApp, isNativeMobileApp } from './apiConfig';

type RefreshListener = () => void;

let registered = false;
let pendingRefresh = false;
let triggerSwUpdate: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
const listeners = new Set<RefreshListener>();

export function initPwaUpdateChannel(onNeedRefresh: RefreshListener): () => void {
  listeners.add(onNeedRefresh);

  if (pendingRefresh) {
    onNeedRefresh();
  }

  if (!registered && !isNativeMobileApp() && !isDesktopApp() && typeof window !== 'undefined') {
    registered = true;
    try {
      triggerSwUpdate = registerSW({
        immediate: true,
        onNeedRefresh() {
          pendingRefresh = true;
          listeners.forEach((cb) => cb());
        },
        onRegisteredSW(_swUrl, reg) {
          swRegistration = reg ?? null;
        },
      });
    } catch {
      // Ignore SW registration errors on unsupported environments
    }
  }

  return () => {
    listeners.delete(onNeedRefresh);
  };
}

export async function checkForPwaSwUpdate(): Promise<void> {
  if (isNativeMobileApp() || isDesktopApp()) return;
  try {
    if (swRegistration) {
      await swRegistration.update();
    } else if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        swRegistration = reg;
        await reg.update();
      }
    }
  } catch {
    // ignore update check errors
  }
}

/**
 * Applies a pending Windows/Web PWA update immediately when the user clicks "تحديث الآن":
 * activates waiting Service Worker, clears stale asset caches, and reloads cleanly into the new version.
 */
export async function applyPwaInstantUpdate(): Promise<void> {
  try {
    if (triggerSwUpdate && pendingRefresh) {
      await triggerSwUpdate(true);
    }
  } catch {
    // fall through to manual cache refresh
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // ignore cache cleanup errors
  }

  // Force fresh navigation preserving current path & query
  window.location.reload();
}
