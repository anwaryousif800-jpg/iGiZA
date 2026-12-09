import { isDesktopApp } from './apiConfig';

export type AppReleaseChannel = 'beta' | 'production';

export interface AppUpdateInfo {
  channel: AppReleaseChannel;
  currentVersion: string;
  currentVersionCode: number;
  latestVersion: string;
  latestVersionCode: number;
  releaseNotes: string;
  downloadUrl: string;
  liveBundleUrl: string;
  releasePageUrl: string;
  publishedAt: string;
  hasUpdate: boolean;
}

export const CURRENT_APP_CHANNEL: AppReleaseChannel =
  (import.meta.env?.VITE_APP_CHANNEL ?? '').trim().toLowerCase() === 'beta'
    ? 'beta'
    : 'production';

export const IS_BETA_CHANNEL = CURRENT_APP_CHANNEL === 'beta';

export const FIRESTORE_BASE_COLLECTIONS = [
  'users',
  'evaluations',
  'voiceLogs',
  'announcements',
  'surveyRoster',
  'surveyQuestions',
  'surveyCriteria',
  'evaluationCategories',
  'generalSurveyTopics',
] as const;

export type FirestoreCollectionBaseName = (typeof FIRESTORE_BASE_COLLECTIONS)[number];

/**
 * Routes all Beta ("بروفا") Firestore reads/writes to dedicated `beta_*` collections
 * so testing on Beta can never read, modify, or delete Production data.
 */
export function resolveFirestoreCollectionName(
  baseName: FirestoreCollectionBaseName,
  isBeta: boolean = IS_BETA_CHANNEL
): string {
  return isBeta ? `beta_${baseName}` : baseName;
}

/**
 * Keeps Production localStorage keys untouched while isolating Beta browser/device keys.
 */
export function resolveChannelStorageKey(
  productionKey: string,
  isBeta: boolean = IS_BETA_CHANNEL
): string {
  return isBeta ? `${productionKey}_beta` : productionKey;
}

export const CURRENT_APP_VERSION =
  (import.meta.env?.VITE_APP_VERSION ?? '').trim() || '1.0.0';

export const CURRENT_APP_VERSION_CODE = (() => {
  const parsed = Number(import.meta.env?.VITE_APP_VERSION_CODE ?? '0');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
})();

export const DEFAULT_GITHUB_REPO =
  (import.meta.env?.VITE_GITHUB_REPO ?? '').trim() || 'anwaryousif800-jpg/IGIZA';

const DISMISSED_VERSION_KEY = `giza_quality_dismissed_update_${CURRENT_APP_CHANNEL}_v1`;
const PAUSED_AUTO_UPDATE_CODE_KEY = `giza_quality_paused_auto_code_${CURRENT_APP_CHANNEL}_v1`;

export interface ChannelReleaseHistoryItem {
  tag: string;
  version: string;
  versionCode: number;
  publishedAt: string;
  apkDownloadUrl: string;
  exeDownloadUrl: string;
  liveBundleUrl: string;
  releasePageUrl: string;
}

export function normalizeVersionFromTag(tag: string): string {
  return tag.trim().replace(/^(?:beta-)?v?/i, '');
}

export function parseVersionCodeFromTag(tag: string): number {
  // Expected formats: v1.0.12, beta-v1.0.12, or 1.0.12 -> extracts trailing build number (12)
  const clean = normalizeVersionFromTag(tag);
  const parts = clean.split('.').map((p) => Number(p));
  if (parts.length >= 3 && Number.isFinite(parts[2])) {
    return Math.floor(parts[2]);
  }
  const numMatch = clean.match(/(\d+)/g);
  if (numMatch && numMatch.length > 0) {
    return Number(numMatch[numMatch.length - 1]) || 0;
  }
  return 0;
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersionFromTag(a)
    .split('.')
    .map((n) => Number(n) || 0);
  const pb = normalizeVersionFromTag(b)
    .split('.')
    .map((n) => Number(n) || 0);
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

export function getPausedAutoUpdateCode(): number {
  try {
    const parsed = Number(window.localStorage.getItem(PAUSED_AUTO_UPDATE_CODE_KEY) || '0');
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function pauseAutoUpdateUpToCode(versionCode: number): void {
  try {
    const clean = Math.max(0, Math.floor(Number(versionCode) || 0));
    if (clean > 0) {
      window.localStorage.setItem(PAUSED_AUTO_UPDATE_CODE_KEY, String(clean));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearPausedAutoUpdate(): void {
  try {
    window.localStorage.removeItem(PAUSED_AUTO_UPDATE_CODE_KEY);
  } catch {
    // ignore storage errors
  }
}

type GhReleaseAsset = {
  name?: string;
  browser_download_url?: string;
};

type GhRelease = {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GhReleaseAsset[];
};

function isBetaReleaseRecord(release: GhRelease): boolean {
  const tag = (release.tag_name || release.name || '').trim().toLowerCase();
  return Boolean(release.prerelease) || tag.startsWith('beta-');
}

function isTrustedGithubRepoUrl(rawUrl: string, repo: string): boolean {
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
}

export async function listChannelReleases(
  repo = DEFAULT_GITHUB_REPO,
  channel: AppReleaseChannel = CURRENT_APP_CHANNEL,
  limit = 8
): Promise<{ releases: ChannelReleaseHistoryItem[]; error?: string }> {
  if (!repo) return { releases: [] };
  const targetBeta = channel === 'beta';

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=25`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        releases: [],
        error: 'تعذر تحميل سجل الإصدارات السابقة حالياً.',
      };
    }

    const list = (await res.json()) as GhRelease[];
    const filtered = list
      .filter((r) => !r.draft && isBetaReleaseRecord(r) === targetBeta)
      .slice(0, Math.max(1, limit));

    const mapped: ChannelReleaseHistoryItem[] = [];
    for (const rel of filtered) {
      const tag = (rel.tag_name || rel.name || '').trim();
      if (!tag) continue;
      const version = normalizeVersionFromTag(tag);
      const versionCode = parseVersionCodeFromTag(tag);
      const assets = rel.assets ?? [];

      const apkAsset =
        assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return name.endsWith('.apk') && (targetBeta ? name.includes('beta') : !name.includes('beta'));
        }) || assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk'));

      const exeAsset =
        assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return (
            name.endsWith('.exe') &&
            name.includes('setup') &&
            (targetBeta ? name.includes('beta') : !name.includes('beta'))
          );
        }) || assets.find((a) => (a.name || '').toLowerCase().endsWith('.exe'));

      const bundleAsset =
        assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return (
            name.endsWith('.zip') &&
            name.includes('web-bundle') &&
            (targetBeta ? name.includes('beta') : !name.includes('beta'))
          );
        }) ||
        assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return name.endsWith('.zip') && name.includes('web-bundle');
        });

      const apkUrl = apkAsset?.browser_download_url || '';
      const exeUrl = exeAsset?.browser_download_url || '';
      const bundleUrl = bundleAsset?.browser_download_url || '';
      const pageUrl = rel.html_url || '';

      mapped.push({
        tag,
        version,
        versionCode,
        publishedAt: rel.published_at || '',
        apkDownloadUrl: isTrustedGithubRepoUrl(apkUrl, repo) ? apkUrl : '',
        exeDownloadUrl: isTrustedGithubRepoUrl(exeUrl, repo) ? exeUrl : '',
        liveBundleUrl: isTrustedGithubRepoUrl(bundleUrl, repo) ? bundleUrl : '',
        releasePageUrl: isTrustedGithubRepoUrl(pageUrl, repo) ? pageUrl : '',
      });
    }

    return { releases: mapped };
  } catch {
    return {
      releases: [],
      error: 'تعذر الاتصال بخادم GitHub لجلب الإصدارات السابقة.',
    };
  }
}

export async function checkForAppUpdate(
  repo = DEFAULT_GITHUB_REPO,
  channel: AppReleaseChannel = CURRENT_APP_CHANNEL
): Promise<{ update: AppUpdateInfo | null; error?: string }> {
  if (!repo) {
    return { update: null };
  }

  const targetBeta = channel === 'beta';

  try {
    let release: GhRelease | null = null;

    if (targetBeta) {
      const listRes = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=15`, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (listRes.ok) {
        const list = (await listRes.json()) as GhRelease[];
        release = list.find((r) => !r.draft && isBetaReleaseRecord(r)) ?? null;
      } else if (listRes.status === 404) {
        return {
          update: null,
          error:
            'المستودع ما زال خاصاً (Private) على GitHub، لذلك لا يستطيع التطبيق قراءة تحديثات البروفا تلقائياً.',
        };
      } else {
        return {
          update: null,
          error: 'تعذر الاتصال بخادم التحديثات حالياً. حاول لاحقاً.',
        };
      }
    } else {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });

      if (res.ok) {
        const candidate = (await res.json()) as GhRelease;
        if (!candidate.draft && !isBetaReleaseRecord(candidate)) {
          release = candidate;
        }
      } else if (res.status !== 404) {
        return {
          update: null,
          error: 'تعذر الاتصال بخادم التحديثات حالياً. حاول لاحقاً.',
        };
      }

      if (!release) {
        const listRes = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=15`, {
          headers: { Accept: 'application/vnd.github+json' },
          cache: 'no-store',
        });
        if (listRes.ok) {
          const list = (await listRes.json()) as GhRelease[];
          release = list.find((r) => !r.draft && !isBetaReleaseRecord(r)) ?? null;
        } else if (listRes.status === 404) {
          return {
            update: null,
            error:
              'المستودع ما زال خاصاً (Private) على GitHub، لذلك لا يستطيع الهاتف قراءة التحديثات تلقائياً. حوّل المستودع إلى عام (Public) من Settings > Danger Zone > Change visibility.',
          };
        }
      }
    }

    if (!release) {
      return {
        update: null,
        error: targetBeta
          ? 'لم يتم نشر أي إصدار بروفا (Beta) في قسم Releases على GitHub بعد.'
          : 'لم يتم نشر أي إصدار رسمي في قسم Releases على GitHub بعد.',
      };
    }

    const tag = (release.tag_name || release.name || '').trim();
    if (!tag) return { update: null };

    const latestVersion = normalizeVersionFromTag(tag);
    const latestVersionCode = parseVersionCodeFromTag(tag);
    const assets = release.assets ?? [];
    const desktopMode = isDesktopApp();

    const targetAsset = desktopMode
      ? assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return (
            name.endsWith('.exe') &&
            name.includes('setup') &&
            (targetBeta ? name.includes('beta') : !name.includes('beta'))
          );
        }) ||
        assets.find((a) => (a.name || '').toLowerCase().endsWith('.exe'))
      : assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return (
            name.endsWith('.apk') &&
            (targetBeta ? name.includes('beta') : !name.includes('beta'))
          );
        }) || assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk'));

    const liveBundleAsset = desktopMode
      ? assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return (
            name.endsWith('.zip') &&
            name.includes('web-bundle') &&
            (targetBeta ? name.includes('beta') : !name.includes('beta'))
          );
        }) ||
        assets.find((a) => {
          const name = (a.name || '').toLowerCase();
          return name.endsWith('.zip') && name.includes('web-bundle');
        })
      : undefined;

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
    const rawLiveBundleUrl = liveBundleAsset?.browser_download_url || '';
    const rawReleasePageUrl = release.html_url || '';
    const downloadUrl = isTrustedGithubReleaseUrl(rawDownloadUrl) ? rawDownloadUrl : '';
    const liveBundleUrl = isTrustedGithubReleaseUrl(rawLiveBundleUrl) ? rawLiveBundleUrl : '';
    const releasePageUrl = isTrustedGithubReleaseUrl(rawReleasePageUrl) ? rawReleasePageUrl : '';

    const hasNewerCode =
      CURRENT_APP_VERSION_CODE > 0 && latestVersionCode > CURRENT_APP_VERSION_CODE;
    const hasNewerSemver = compareSemver(latestVersion, CURRENT_APP_VERSION) > 0;
    const hasUpdate = Boolean(downloadUrl || liveBundleUrl) && (hasNewerCode || hasNewerSemver);

    return {
      update: {
        channel,
        currentVersion: CURRENT_APP_VERSION,
        currentVersionCode: CURRENT_APP_VERSION_CODE,
        latestVersion,
        latestVersionCode,
        releaseNotes: (release.body || '').trim(),
        downloadUrl,
        liveBundleUrl,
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
