import { isDesktopApp } from './apiConfig';

export interface AppUpdateInfo {
  currentVersion: string;
  currentVersionCode: number;
  latestVersion: string;
  latestVersionCode: number;
  releaseNotes: string;
  downloadUrl: string;
  releasePageUrl: string;
  publishedAt: string;
  hasUpdate: boolean;
}

export const CURRENT_APP_VERSION =
  (import.meta.env.VITE_APP_VERSION ?? '').trim() || '1.0.0';

export const CURRENT_APP_VERSION_CODE = (() => {
  const parsed = Number(import.meta.env.VITE_APP_VERSION_CODE ?? '0');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
})();

export const DEFAULT_GITHUB_REPO =
  (import.meta.env.VITE_GITHUB_REPO ?? '').trim() || 'anwaryousif800-jpg/IGIZA';

const DISMISSED_VERSION_KEY = 'giza_quality_dismissed_update_v1';

function parseVersionCodeFromTag(tag: string): number {
  // Expected formats: v1.0.12 or 1.0.12 -> extracts trailing build number (12)
  const parts = tag.replace(/^v/i, '').split('.').map((p) => Number(p));
  if (parts.length >= 3 && Number.isFinite(parts[2])) {
    return Math.floor(parts[2]);
  }
  const numMatch = tag.match(/(\d+)/g);
  if (numMatch && numMatch.length > 0) {
    return Number(numMatch[numMatch.length - 1]) || 0;
  }
  return 0;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

export function isUpdateDismissed(version: string): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_VERSION_KEY) === version;
  } catch {
    return false;
  }
}

export function dismissUpdateVersion(version: string): void {
  try {
    window.localStorage.setItem(DISMISSED_VERSION_KEY, version);
  } catch {
    // ignore storage errors
  }
}

export async function checkForAppUpdate(
  repo = DEFAULT_GITHUB_REPO
): Promise<{ update: AppUpdateInfo | null; error?: string }> {
  if (!repo) {
    return { update: null };
  }

  try {
    let res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });

    type GhRelease = {
      tag_name?: string;
      name?: string;
      body?: string;
      html_url?: string;
      published_at?: string;
      draft?: boolean;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    let release: GhRelease | null = null;

    if (res.ok) {
      release = (await res.json()) as GhRelease;
    } else if (res.status === 404) {
      // Fallback: check /releases list in case no release was marked "latest"
      const listRes = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=5`, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (listRes.ok) {
        const list = (await listRes.json()) as GhRelease[];
        release = list.find((r) => !r.draft) ?? null;
      } else if (listRes.status === 404) {
        return {
          update: null,
          error:
            'المستودع ما زال خاصاً (Private) على GitHub، لذلك لا يستطيع الهاتف قراءة التحديثات تلقائياً. حوّل المستودع إلى عام (Public) من Settings > Danger Zone > Change visibility.',
        };
      }
    } else {
      return {
        update: null,
        error: 'تعذر الاتصال بخادم التحديثات حالياً. حاول لاحقاً.',
      };
    }

    if (!release) {
      return {
        update: null,
        error: 'لم يتم نشر أي إصدار APK في قسم Releases على GitHub بعد.',
      };
    }

    const tag = (release.tag_name || release.name || '').trim();
    if (!tag) return { update: null };

    const latestVersion = tag.replace(/^v/i, '');
    const latestVersionCode = parseVersionCodeFromTag(tag);
    const assets = release.assets ?? [];
    const desktopMode = isDesktopApp();
    const targetAsset = desktopMode
      ? assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return name.endsWith('.exe') && name.includes('setup');
        }) || assets.find((a) => (a.name || '').toLowerCase().endsWith('.exe'))
      : assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk'));

    const isTrustedGithubReleaseUrl = (rawUrl: string): boolean => {
      if (!rawUrl) return false;
      try {
        const parsed = new URL(rawUrl);
        return (
          parsed.protocol === 'https:' &&
          parsed.hostname === 'github.com' &&
          parsed.pathname.toLowerCase().startsWith(`/${repo.toLowerCase()}/`)
        );
      } catch {
        return false;
      }
    };

    const rawDownloadUrl = targetAsset?.browser_download_url || release.html_url || '';
    const rawReleasePageUrl = release.html_url || '';
    const downloadUrl = isTrustedGithubReleaseUrl(rawDownloadUrl) ? rawDownloadUrl : '';
    const releasePageUrl = isTrustedGithubReleaseUrl(rawReleasePageUrl) ? rawReleasePageUrl : '';

    const hasNewerCode =
      CURRENT_APP_VERSION_CODE > 0 && latestVersionCode > CURRENT_APP_VERSION_CODE;
    const hasNewerSemver = compareSemver(latestVersion, CURRENT_APP_VERSION) > 0;
    const hasUpdate = Boolean(downloadUrl) && (hasNewerCode || hasNewerSemver);

    return {
      update: {
        currentVersion: CURRENT_APP_VERSION,
        currentVersionCode: CURRENT_APP_VERSION_CODE,
        latestVersion,
        latestVersionCode,
        releaseNotes: (release.body || '').trim(),
        downloadUrl,
        releasePageUrl,
        publishedAt: release.published_at || '',
        hasUpdate,
      },
    };
  } catch {
    return {
      update: null,
      error: 'تعذر التحقق من التحديثات حالياً. تأكد من الاتصال بالإنترنت.',
    };
  }
}
