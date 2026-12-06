import { Capacitor } from '@capacitor/core';

/**
 * Central API base URL resolver.
 * - On web / AI Studio preview: VITE_API_BASE_URL is empty -> uses same-origin relative paths (/api/...).
 * - Inside native Android APK / iOS IPA (Capacitor): set VITE_API_BASE_URL in GitHub Actions / Codemagic
 *   to point to your deployed Express backend (e.g. https://your-service.run.app or https://your-app.onrender.com).
 */
const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
export const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, '');

interface GizaDesktopBridge {
  isDesktop?: boolean;
  platform?: string;
  notify?: (title: string, body: string) => void;
  openExternal?: (url: string) => void;
}

export function isDesktopApp(): boolean {
  try {
    const bridge = (window as unknown as { GizaDesktop?: GizaDesktopBridge }).GizaDesktop;
    return Boolean(bridge && bridge.isDesktop);
  } catch {
    return false;
  }
}

export function notifyDesktop(title: string, body: string): boolean {
  try {
    const bridge = (window as unknown as { GizaDesktop?: GizaDesktopBridge }).GizaDesktop;
    if (bridge && typeof bridge.notify === 'function') {
      bridge.notify(title, body);
      return true;
    }
  } catch {
    // ignore bridge errors
  }
  return false;
}

export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isStandalonePwa(): boolean {
  try {
    if (isNativeMobileApp() || isDesktopApp()) return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

export function isStaticHostedSite(): boolean {
  try {
    return typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');
  } catch {
    return false;
  }
}

export function isNativeApiMissing(): boolean {
  return (isNativeMobileApp() || isDesktopApp() || isStaticHostedSite()) && !API_BASE_URL;
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}
