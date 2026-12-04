import { Capacitor } from '@capacitor/core';

/**
 * Central API base URL resolver.
 * - On web / AI Studio preview: VITE_API_BASE_URL is empty -> uses same-origin relative paths (/api/...).
 * - Inside native Android APK / iOS IPA (Capacitor): set VITE_API_BASE_URL in GitHub Actions / Codemagic
 *   to point to your deployed Express backend (e.g. https://your-service.run.app or https://your-app.onrender.com).
 */
const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
export const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, '');

export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isNativeApiMissing(): boolean {
  return isNativeMobileApp() && !API_BASE_URL;
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}
