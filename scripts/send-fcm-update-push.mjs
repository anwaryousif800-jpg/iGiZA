/**
 * Zero-dependency Firebase Cloud Messaging (FCM HTTP v1) Instant Push Broadcaster.
 * Runs automatically in GitHub Actions the exact second a new Android APK Release is published.
 * Delivers high-priority push notifications via Google Play Services in 1-2 seconds
 * EVEN WHEN THE APP IS COMPLETELY CLOSED, SWIPED AWAY, OR SCREEN LOCKED.
 *
 * Requires GitHub Repository Secret: FIREBASE_SERVICE_ACCOUNT_JSON
 * (Downloaded from Firebase Console -> Project Settings -> Service accounts -> Generate new private key).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const APP_CHANNEL =
  (process.env.APP_CHANNEL || 'production').trim().toLowerCase() === 'beta' ? 'beta' : 'production';
const IS_BETA = APP_CHANNEL === 'beta';
const TOPIC = IS_BETA ? 'giza_quality_beta_updates' : 'giza_quality_updates';
const CHANNEL_ID = 'giza_quality_updates_high_v2';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

const TRUSTED_GOOGLE_TOKEN_URIS = new Set([
  'https://oauth2.googleapis.com/token',
  'https://accounts.google.com/o/oauth2/token',
]);

async function getGoogleAccessToken(serviceAccount) {
  const tokenUri =
    typeof serviceAccount.token_uri === 'string' &&
    TRUSTED_GOOGLE_TOKEN_URIS.has(serviceAccount.token_uri.trim())
      ? serviceAccount.token_uri.trim()
      : 'https://oauth2.googleapis.com/token';

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  };

  const unsignedJwt = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  signer.end();
  const signature = signer
    .sign(serviceAccount.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const assertion = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(`Failed to mint FCM OAuth2 access token (HTTP ${tokenRes.status}).`);
  }
  return tokenData.access_token;
}

function appendSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    fs.appendFileSync(summaryPath, `\n${markdown}\n`, 'utf8');
  }
}

async function main() {
  const rawSecret = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  const versionName = (process.env.VERSION_NAME || '1.0.0').trim();
  const versionCode = (process.env.VERSION_CODE || '1').trim();
  const githubRepo = (process.env.GITHUB_REPOSITORY || 'anwaryousif800-jpg/IGIZA').trim();
  const tagName = IS_BETA ? `beta-v${versionName}` : `v${versionName}`;
  const expectedDefaultApk = IS_BETA
    ? `giza-quality-beta-v${versionName}.apk`
    : `giza-quality-v${versionName}.apk`;
  const apkFileName = (process.env.APK_FILE_NAME || expectedDefaultApk).trim();
  const releaseAssetsDir = (process.env.RELEASE_ASSETS_DIR || '').trim();

  if (!apkFileName.toLowerCase().endsWith('.apk') || apkFileName.includes('/') || apkFileName.includes('..')) {
    throw new Error(`Invalid APK file name for update push: ${apkFileName}`);
  }

  if (releaseAssetsDir) {
    const resolvedDir = path.resolve(releaseAssetsDir);
    const resolvedApk = path.resolve(resolvedDir, apkFileName);
    if (!resolvedApk.startsWith(`${resolvedDir}${path.sep}`) || !fs.existsSync(resolvedApk)) {
      console.log(
        `Skipping Android FCM update push because compiled APK "${apkFileName}" was not found in "${releaseAssetsDir}".`
      );
      appendSummary(
        [
          `### Instant Closed-App Push Notifications (FCM - ${APP_CHANNEL})`,
          `- Status: **Skipped** (APK asset \`${apkFileName}\` not present in this release — prevents broken update notifications).`,
        ].join('\n')
      );
      return;
    }
  }

  const downloadUrl = `https://github.com/${githubRepo}/releases/download/${tagName}/${apkFileName}`;

  if (!rawSecret) {
    console.log(
      'FIREBASE_SERVICE_ACCOUNT_JSON secret is not configured yet — skipping instant FCM push.'
    );
    appendSummary(
      [
        `### Instant Closed-App Push Notifications (FCM - ${APP_CHANNEL})`,
        '- Status: **Waiting for GitHub Secret `FIREBASE_SERVICE_ACCOUNT_JSON`**',
        '- Once you add `FIREBASE_SERVICE_ACCOUNT_JSON` in **GitHub Repo -> Settings -> Secrets and variables -> Actions**, every APK release will send an instant 1-2s push notification to all Android phones even when the app is completely closed.',
      ].join('\n')
    );
    return;
  }

  let serviceAccount;
  try {
    const decoded = rawSecret.startsWith('{')
      ? rawSecret
      : Buffer.from(rawSecret, 'base64').toString('utf8');
    serviceAccount = JSON.parse(decoded);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON or Base64 JSON.');
  }

  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.'
    );
  }

  const accessToken = await getGoogleAccessToken(serviceAccount);
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;

  const messagePayload = {
    message: {
      topic: TOPIC,
      notification: {
        title: IS_BETA
          ? `تحديث بروفا جديد لتطبيق وحدة الجودة (v${versionName})`
          : `تحديث جديد متاح لتطبيق وحدة الجودة (v${versionName})`,
        body: IS_BETA
          ? 'اضغط هنا لتحميل تحديث نسخة البروفا (التجريبية) وتجربته قبل الرفع للنسخة الأصلية.'
          : 'اضغط هنا لتحميل الإصدار المحدث وتثبيته مباشرةً فوق التطبيق بدون حذف بياناتك.',
      },
      data: {
        type: 'app_update',
        channel: APP_CHANNEL,
        version: versionName,
        version_code: String(versionCode),
        tag: tagName,
        download_url: downloadUrl,
      },
      android: {
        priority: 'HIGH',
        ttl: '86400s',
        notification: {
          channel_id: CHANNEL_ID,
          sound: 'default',
          default_sound: true,
          default_vibrate_timings: true,
          notification_priority: 'PRIORITY_MAX',
          visibility: 'PUBLIC',
        },
      },
    },
  };

  const res = await fetch(fcmUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(messagePayload),
  });

  const body = await res.json();
  if (!res.ok) {
    const errMsg = body?.error?.message || `HTTP ${res.status}`;
    throw new Error(`FCM push failed: ${errMsg}`);
  }

  console.log(`Instant FCM push sent to topic "${TOPIC}" (${body.name || 'ok'}) for ${tagName}.`);
  appendSummary(
    [
      `### Instant Closed-App Push Notifications (FCM - ${APP_CHANNEL})`,
      `- Status: **Sent instantly to Android devices (topic \`${TOPIC}\`)**`,
      `- Release: \`${tagName}\``,
      `- Message ID: \`${body.name || 'delivered'}\``,
    ].join('\n')
  );
}

main().catch((err) => {
  console.error('FCM push step error:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
