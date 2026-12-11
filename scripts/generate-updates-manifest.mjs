#!/usr/bin/env node
/**
 * Generates a lightweight static `updates-manifest.json` from GitHub Releases
 * using the authenticated GITHUB_TOKEN inside GitHub Actions (5,000 req/hr).
 *
 * The workflow pushes this file to the orphan `updates-feed` branch so Android,
 * Windows Desktop, and Web clients read updates from unlimited, zero-rate-limit
 * global CDNs (`raw.githubusercontent.com` + `cdn.jsdelivr.net`) instead of
 * hitting the unauthenticated 60 req/hr `api.github.com` endpoint.
 */
import fs from 'node:fs';
import path from 'node:path';

const rawRepo = (process.env.GITHUB_REPOSITORY || 'anwaryousif800-jpg/IGIZA').trim();
if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(rawRepo)) {
  throw new Error(`Invalid GITHUB_REPOSITORY format: ${rawRepo}`);
}
const repo = rawRepo;
const token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
const outputPath = process.argv[2] || 'updates-manifest.json';

function normalizeVersionFromTag(tag) {
  return String(tag || '')
    .trim()
    .replace(/^(?:beta-)?v?/i, '');
}

function parseVersionCodeFromTag(tag) {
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

function isBetaRelease(release) {
  const tag = String(release?.tag_name || release?.name || '')
    .trim()
    .toLowerCase();
  return Boolean(release?.prerelease) || tag.startsWith('beta-');
}

function isDirectReleaseAssetUrl(rawUrl, targetRepo, expectedExt) {
  if (!rawUrl || !targetRepo || !expectedExt) return false;
  const trimmed = String(rawUrl).trim();
  if (!trimmed || /\s/.test(trimmed) || trimmed.includes('..')) return false;
  try {
    const parsed = new URL(trimmed);
    const lowerPath = parsed.pathname.toLowerCase();
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'github.com' &&
      lowerPath.startsWith(`/${targetRepo.toLowerCase()}/releases/download/`) &&
      lowerPath.endsWith(expectedExt.toLowerCase())
    );
  } catch {
    return false;
  }
}

function mapReleaseItem(rel, targetBeta, targetRepo) {
  const tag = String(rel?.tag_name || rel?.name || '').trim();
  if (!tag) return null;
  const version = normalizeVersionFromTag(tag);
  const versionCode = parseVersionCodeFromTag(tag);
  const assets = Array.isArray(rel?.assets) ? rel.assets : [];

  const apkAsset =
    assets.find((a) => {
      const name = String(a?.name || '').toLowerCase();
      return name.endsWith('.apk') && (targetBeta ? name.includes('beta') : !name.includes('beta'));
    }) || assets.find((a) => String(a?.name || '').toLowerCase().endsWith('.apk'));

  const exeAsset =
    assets.find((a) => {
      const name = String(a?.name || '').toLowerCase();
      return (
        name.endsWith('.exe') &&
        name.includes('setup') &&
        (targetBeta ? name.includes('beta') : !name.includes('beta'))
      );
    }) || assets.find((a) => String(a?.name || '').toLowerCase().endsWith('.exe'));

  const bundleAsset =
    assets.find((a) => {
      const name = String(a?.name || '').toLowerCase();
      return (
        name.endsWith('.zip') &&
        name.includes('web-bundle') &&
        (targetBeta ? name.includes('beta') : !name.includes('beta'))
      );
    }) ||
    assets.find((a) => {
      const name = String(a?.name || '').toLowerCase();
      return name.endsWith('.zip') && name.includes('web-bundle');
    });

  const apkUrl = String(apkAsset?.browser_download_url || '');
  const exeUrl = String(exeAsset?.browser_download_url || '');
  const bundleUrl = String(bundleAsset?.browser_download_url || '');

  const safeApk = isDirectReleaseAssetUrl(apkUrl, targetRepo, '.apk') ? apkUrl : '';
  const safeExe = isDirectReleaseAssetUrl(exeUrl, targetRepo, '.exe') ? exeUrl : '';
  const safeBundle = isDirectReleaseAssetUrl(bundleUrl, targetRepo, '.zip') ? bundleUrl : '';

  // Skip releases that contain zero compiled installable binaries
  if (!safeApk && !safeExe && !safeBundle) {
    return null;
  }

  return {
    tag,
    version,
    versionCode,
    publishedAt: String(rel?.published_at || ''),
    releaseNotes: String(rel?.body || '').trim().slice(0, 1800),
    apkDownloadUrl: safeApk,
    exeDownloadUrl: safeExe,
    liveBundleUrl: safeBundle,
    releasePageUrl: '',
  };
}

async function main() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GizaQualityUpdatesManifestGenerator/1.0',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, {
    headers,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GitHub Releases API returned HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const rawReleases = await res.json();
  const published = Array.isArray(rawReleases) ? rawReleases.filter((r) => r && !r.draft) : [];

  const prodHistory = published
    .filter((r) => !isBetaRelease(r))
    .map((r) => mapReleaseItem(r, false, repo))
    .filter(Boolean)
    .slice(0, 10);

  const betaHistory = published
    .filter((r) => isBetaRelease(r))
    .map((r) => mapReleaseItem(r, true, repo))
    .filter(Boolean)
    .slice(0, 10);

  const manifest = {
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

  const resolvedOut = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  fs.writeFileSync(resolvedOut, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  console.log(
    `Generated ${resolvedOut} for ${repo} (production=${prodHistory.length}, beta=${betaHistory.length}, latestProd=${manifest.production.latest?.tag || 'none'}, latestBeta=${manifest.beta.latest?.tag || 'none'}).`
  );
}

main().catch((err) => {
  console.error('Failed to generate updates-manifest.json:', err?.message || err);
  process.exit(1);
});
