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

export interface UpdatesManifestReleaseItem extends ChannelReleaseHistoryItem {
  releaseNotes: string;
}

export interface UpdatesManifestChannel {
  latest: UpdatesManifestReleaseItem | null;
  history: UpdatesManifestReleaseItem[];
}

export interface UpdatesManifest {
  schemaVersion: number;
  generatedAt: string;
  repo: string;
  production: UpdatesManifestChannel;
  beta: UpdatesManifestChannel;
}

export interface UpdateCheckOptions {
  forceRefresh?: boolean;
}

const MANIFEST_CACHE_BASE_KEY = 'giza_updates_manifest_cache_v1';
const AUTO_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const FETCH_TIMEOUT_MS = 8500;

interface CachedManifestEnvelope {
  repo: string;
  fetchedAt: number;
  etag?: string;
  manifest: UpdatesManifest;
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

const inFlightManifestFetches = new Map<
  string,
  Promise<{ manifest: UpdatesManifest | null; error?: string }>
>();

function isBetaReleaseRecord(release: GhRelease): boolean {
  const tag = (release.tag_name || release.name || '').trim().toLowerCase();
  return Boolean(release.prerelease) || tag.startsWith('beta-');
}

export function isTrustedGithubRepoUrl(rawUrl: string, repo: string): boolean {
  if (!rawUrl || !repo) return false;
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

/**
 * Strictly validates that a URL points directly to a compiled release binary asset
 * under `https://github.com/<repo>/releases/download/...` with the expected extension.
 * Blocks GitHub repository HTML pages (`/releases/tag/...`, `/releases/latest`, repo root, etc.).
 */
export function isDirectReleaseAssetUrl(
  rawUrl: string,
  repo: string,
  expectedExtension: '.apk' | '.exe' | '.zip'
): boolean {
  if (!rawUrl || !repo || !expectedExtension) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /\s/.test(trimmed) || trimmed.includes('..')) return false;
  try {
    const parsed = new URL(trimmed);
    const lowerPath = parsed.pathname.toLowerCase();
    const expectedPrefix = `/${repo.toLowerCase()}/releases/download/`;
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'github.com' &&
      lowerPath.startsWith(expectedPrefix) &&
      lowerPath.endsWith(expectedExtension.toLowerCase()) &&
      !lowerPath.includes('/releases/tag/') &&
      !lowerPath.endsWith('/releases/latest')
    );
  } catch {
    return false;
  }
}

function sanitizeManifestReleaseItem(
  raw: unknown,
  repo: string
): UpdatesManifestReleaseItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const tag = typeof item.tag === 'string' ? item.tag.trim() : '';
  if (!tag) return null;

  const version =
    typeof item.version === 'string' && item.version.trim()
      ? normalizeVersionFromTag(item.version)
      : normalizeVersionFromTag(tag);
  const parsedCode = Number(item.versionCode);
  const versionCode =
    Number.isFinite(parsedCode) && parsedCode > 0
      ? Math.floor(parsedCode)
      : parseVersionCodeFromTag(tag);

  const rawApk = typeof item.apkDownloadUrl === 'string' ? item.apkDownloadUrl.trim() : '';
  const rawExe = typeof item.exeDownloadUrl === 'string' ? item.exeDownloadUrl.trim() : '';
  const rawBundle = typeof item.liveBundleUrl === 'string' ? item.liveBundleUrl.trim() : '';

  return {
    tag,
    version,
    versionCode,
    publishedAt: typeof item.publishedAt === 'string' ? item.publishedAt.trim() : '',
    releaseNotes: typeof item.releaseNotes === 'string' ? item.releaseNotes.trim().slice(0, 1800) : '',
    apkDownloadUrl: isDirectReleaseAssetUrl(rawApk, repo, '.apk') ? rawApk : '',
    exeDownloadUrl: isDirectReleaseAssetUrl(rawExe, repo, '.exe') ? rawExe : '',
    liveBundleUrl: isDirectReleaseAssetUrl(rawBundle, repo, '.zip') ? rawBundle : '',
    // Never expose or redirect end users to the GitHub repository HTML page
    releasePageUrl: '',
  };
}

export function parseUpdatesManifestForChannel(
  rawManifest: unknown,
  repo: string,
  channel: AppReleaseChannel
): UpdatesManifestChannel | null {
  if (!rawManifest || typeof rawManifest !== 'object') return null;
  const root = rawManifest as Record<string, unknown>;
  const channelNode = root[channel];
  if (!channelNode || typeof channelNode !== 'object') return null;
  const node = channelNode as Record<string, unknown>;

  const rawHistory = Array.isArray(node.history) ? node.history : [];
  const history = rawHistory
    .map((entry) => sanitizeManifestReleaseItem(entry, repo))
    .filter((entry): entry is UpdatesManifestReleaseItem => entry !== null);

  const sanitizedLatest = sanitizeManifestReleaseItem(node.latest, repo);
  const latest = sanitizedLatest ?? history[0] ?? null;

  return { latest, history };
}

function sanitizeFullManifest(rawManifest: unknown, repo: string): UpdatesManifest | null {
  const production = parseUpdatesManifestForChannel(rawManifest, repo, 'production');
  const beta = parseUpdatesManifestForChannel(rawManifest, repo, 'beta');
  if (!production && !beta) return null;
  const root = rawManifest as Record<string, unknown>;
  return {
    schemaVersion: Number(root.schemaVersion) || 1,
    generatedAt: typeof root.generatedAt === 'string' ? root.generatedAt : new Date().toISOString(),
    repo,
    production: production ?? { latest: null, history: [] },
    beta: beta ?? { latest: null, history: [] },
  };
}

function mapGhReleaseToManifestItem(
  rel: GhRelease,
  targetBeta: boolean,
  repo: string
): UpdatesManifestReleaseItem | null {
  const tag = (rel.tag_name || rel.name || '').trim();
  if (!tag) return null;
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

  return {
    tag,
    version,
    versionCode,
    publishedAt: rel.published_at || '',
    releaseNotes: (rel.body || '').trim().slice(0, 1800),
    apkDownloadUrl: isDirectReleaseAssetUrl(apkUrl, repo, '.apk') ? apkUrl : '',
    exeDownloadUrl: isDirectReleaseAssetUrl(exeUrl, repo, '.exe') ? exeUrl : '',
    liveBundleUrl: isDirectReleaseAssetUrl(bundleUrl, repo, '.zip') ? bundleUrl : '',
    releasePageUrl: '',
  };
}

function buildManifestFromGhReleases(list: GhRelease[], repo: string): UpdatesManifest {
  const published = list.filter((r) => r && !r.draft);
  const prodHistory = published
    .filter((r) => !isBetaReleaseRecord(r))
    .map((r) => mapGhReleaseToManifestItem(r, false, repo))
    .filter((item): item is UpdatesManifestReleaseItem => item !== null)
    .slice(0, 10);

  const betaHistory = published
    .filter((r) => isBetaReleaseRecord(r))
    .map((r) => mapGhReleaseToManifestItem(r, true, repo))
    .filter((item): item is UpdatesManifestReleaseItem => item !== null)
    .slice(0, 10);

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    repo,
    production: {
      latest: prodHistory[0] ?? null,
      history: prodHistory,
    },
    beta: {
      latest: betaHistory[0] ?? null,
      history: betaHistory,
    },
  };
}

function readCachedManifest(repo: string, channel: AppReleaseChannel): CachedManifestEnvelope | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const key = resolveChannelStorageKey(MANIFEST_CACHE_BASE_KEY, channel === 'beta');
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedManifestEnvelope;
    if (!parsed || parsed.repo !== repo || !parsed.manifest) return null;
    const clean = sanitizeFullManifest(parsed.manifest, repo);
    if (!clean) return null;
    return {
      repo,
      fetchedAt: Number(parsed.fetchedAt) || 0,
      etag: typeof parsed.etag === 'string' ? parsed.etag : undefined,
      manifest: clean,
    };
  } catch {
    return null;
  }
}

function writeCachedManifest(
  repo: string,
  channel: AppReleaseChannel,
  manifest: UpdatesManifest,
  etag?: string
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = resolveChannelStorageKey(MANIFEST_CACHE_BASE_KEY, channel === 'beta');
    const envelope: CachedManifestEnvelope = {
      repo,
      fetchedAt: Date.now(),
      etag,
      manifest,
    };
    window.localStorage.setItem(key, JSON.stringify(envelope));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = FETCH_TIMEOUT_MS,
  retries = 1
): Promise<Response> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetch(url, {
        ...init,
        signal: controller?.signal,
      });
      if (timer) clearTimeout(timer);
      if (response.status >= 500 && attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        continue;
      }
      return response;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
  }
  throw lastError ?? new Error('Network request failed');
}

async function fetchUpdatesManifest(
  repo: string,
  channel: AppReleaseChannel,
  forceRefresh = false
): Promise<{ manifest: UpdatesManifest | null; error?: string }> {
  const cached = readCachedManifest(repo, channel);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < AUTO_CACHE_TTL_MS) {
    return { manifest: cached.manifest };
  }

  const dedupeKey = `${repo}:${channel}:${forceRefresh ? 'force' : 'auto'}`;
  const existingPromise = inFlightManifestFetches.get(dedupeKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<{ manifest: UpdatesManifest | null; error?: string }> => {
    const cacheBust = forceRefresh ? `?t=${Math.floor(Date.now() / 30_000)}` : '';
    const cdnUrls = [
      `https://raw.githubusercontent.com/${repo}/updates-feed/updates-manifest.json${cacheBust}`,
      `https://cdn.jsdelivr.net/gh/${repo}@updates-feed/updates-manifest.json`,
    ];

    // Tier 1 & Tier 2: Zero-rate-limit global static CDN manifests
    for (const url of cdnUrls) {
      try {
        const res = await fetchWithTimeout(
          url,
          {
            headers: { Accept: 'application/json' },
            cache: forceRefresh ? 'no-store' : 'default',
          },
          FETCH_TIMEOUT_MS,
          1
        );
        if (res.ok) {
          const json = (await res.json()) as unknown;
          const sanitized = sanitizeFullManifest(json, repo);
          if (sanitized) {
            writeCachedManifest(repo, channel, sanitized, cached?.etag);
            return { manifest: sanitized };
          }
        }
      } catch {
        // Silently fail over to the next mirror
      }
    }

    // Tier 3: GitHub Releases API fallback with ETag (304 Not Modified uses 0 rate-limit quota!)
    let sawRateLimit = false;
    let sawNotFound = false;
    try {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
      };
      if (cached?.etag) {
        headers['If-None-Match'] = cached.etag;
      }

      const apiRes = await fetchWithTimeout(
        `https://api.github.com/repos/${repo}/releases?per_page=25`,
        {
          headers,
          cache: 'no-store',
        },
        FETCH_TIMEOUT_MS,
        1
      );

      if (apiRes.status === 304 && cached) {
        writeCachedManifest(repo, channel, cached.manifest, cached.etag);
        return { manifest: cached.manifest };
      }

      if (apiRes.ok) {
        const list = (await apiRes.json()) as GhRelease[];
        if (Array.isArray(list)) {
          const built = buildManifestFromGhReleases(list, repo);
          const newEtag = apiRes.headers.get('etag') || undefined;
          writeCachedManifest(repo, channel, built, newEtag);
          return { manifest: built };
        }
      } else if (apiRes.status === 403 || apiRes.status === 429) {
        sawRateLimit = true;
      } else if (apiRes.status === 404) {
        sawNotFound = true;
      }
    } catch {
      // Network failure — fall through to stale cache resilience
    }

    // Tier 4: Resilient stale-cache fallback so temporary network blips or rate limits never break UX
    if (cached) {
      return { manifest: cached.manifest };
    }

    const isOffline =
      typeof navigator !== 'undefined' && 'onLine' in navigator && navigator.onLine === false;

    if (isOffline) {
      return {
        manifest: null,
        error: 'لا يوجد اتصال بالإنترنت حالياً. تأكد من تشغيل الشبكة ثم أعد المحاولة.',
      };
    }

    if (sawNotFound) {
      return {
        manifest: null,
        error:
          channel === 'beta'
            ? 'خدمة تحديثات البروفا غير متاحة حالياً. حاول مرة أخرى لاحقاً.'
            : 'خدمة التحديثات غير متاحة حالياً. حاول مرة أخرى لاحقاً.',
      };
    }

    if (sawRateLimit) {
      return {
        manifest: null,
        error: 'خادم التحديثات مشغول مؤقتاً (تجاوز حد الطلبات). يرجى المحاولة بعد دقائق قليلة.',
      };
    }

    return {
      manifest: null,
      error: 'تعذر الاتصال بخادم التحديثات حالياً. تأكد من استقرار الإنترنت وحاول مجدداً.',
    };
  })();

  inFlightManifestFetches.set(dedupeKey, task);
  try {
    return await task;
  } finally {
    inFlightManifestFetches.delete(dedupeKey);
  }
}

export async function listChannelReleases(
  repo = DEFAULT_GITHUB_REPO,
  channel: AppReleaseChannel = CURRENT_APP_CHANNEL,
  limit = 8,
  options?: UpdateCheckOptions
): Promise<{ releases: ChannelReleaseHistoryItem[]; error?: string }> {
  if (!repo) return { releases: [] };

  const { manifest, error } = await fetchUpdatesManifest(
    repo,
    channel,
    Boolean(options?.forceRefresh)
  );
  if (!manifest) {
    return {
      releases: [],
      error: error || 'تعذر تحميل سجل الإصدارات السابقة حالياً.',
    };
  }

  const channelData = parseUpdatesManifestForChannel(manifest, repo, channel);
  if (!channelData) {
    return { releases: [] };
  }

  const sliced = channelData.history.slice(0, Math.max(1, limit)).map((item) => ({
    tag: item.tag,
    version: item.version,
    versionCode: item.versionCode,
    publishedAt: item.publishedAt,
    apkDownloadUrl: item.apkDownloadUrl,
    exeDownloadUrl: item.exeDownloadUrl,
    liveBundleUrl: item.liveBundleUrl,
    releasePageUrl: item.releasePageUrl,
  }));

  return { releases: sliced };
}

export async function checkForAppUpdate(
  repo = DEFAULT_GITHUB_REPO,
  channel: AppReleaseChannel = CURRENT_APP_CHANNEL,
  options?: UpdateCheckOptions
): Promise<{ update: AppUpdateInfo | null; error?: string }> {
  if (!repo) {
    return { update: null };
  }

  const targetBeta = channel === 'beta';
  const { manifest, error } = await fetchUpdatesManifest(
    repo,
    channel,
    Boolean(options?.forceRefresh)
  );
  if (!manifest) {
    return { update: null, error };
  }

  const channelData = parseUpdatesManifestForChannel(manifest, repo, channel);
  const desktopMode = isDesktopApp();
  const candidates: UpdatesManifestReleaseItem[] = [];
  if (channelData?.latest) candidates.push(channelData.latest);
  if (channelData?.history) {
    for (const item of channelData.history) {
      if (!candidates.some((c) => c.tag === item.tag)) {
        candidates.push(item);
      }
    }
  }

  // Always pick the newest release that actually has a verified direct binary for this platform
  const latest =
    candidates.find((item) =>
      desktopMode ? Boolean(item.exeDownloadUrl || item.liveBundleUrl) : Boolean(item.apkDownloadUrl)
    ) ?? null;

  if (!latest) {
    return {
      update: null,
      error: targetBeta
        ? 'لا يتوفر ملف تحديث جاهز لنسخة البروفا حالياً.'
        : 'لا يتوفر ملف تحديث جاهز للتنزيل حالياً.',
    };
  }

  // Strictly direct binary asset URL only — NEVER fall back to GitHub repository HTML page
  const downloadUrl = desktopMode ? latest.exeDownloadUrl : latest.apkDownloadUrl;
  const liveBundleUrl = desktopMode ? latest.liveBundleUrl : '';
  const releasePageUrl = '';

  const hasNewerCode =
    CURRENT_APP_VERSION_CODE > 0 && latest.versionCode > CURRENT_APP_VERSION_CODE;
  const hasNewerSemver = compareSemver(latest.version, CURRENT_APP_VERSION) > 0;
  const hasUpdate = Boolean(downloadUrl || liveBundleUrl) && (hasNewerCode || hasNewerSemver);

  return {
    update: {
      channel,
      currentVersion: CURRENT_APP_VERSION,
      currentVersionCode: CURRENT_APP_VERSION_CODE,
      latestVersion: latest.version,
      latestVersionCode: latest.versionCode,
      releaseNotes: latest.releaseNotes,
      downloadUrl,
      liveBundleUrl,
      releasePageUrl,
      publishedAt: latest.publishedAt,
      hasUpdate,
    },
  };
}
