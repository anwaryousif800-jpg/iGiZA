/**
 * Zero-dependency FCM HTTP v1 Instant Push Broadcaster for Admin Custom Messages.
 * Delivers high-priority push notifications via Google Play Services in 1-2 seconds
 * EVEN WHEN THE APP IS COMPLETELY CLOSED ("إغلاق الكل") AND NOT RUNNING IN BACKGROUND.
 *
 * Requires Secret: FIREBASE_SERVICE_ACCOUNT_JSON
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

const TOPIC = 'giza_quality_updates';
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

  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsignedJwt}.${signature}`,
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
  const title = (process.env.PUSH_TITLE || '').trim().slice(0, 120);
  const body = (process.env.PUSH_BODY || '').trim().slice(0, 600);
  const priority = (process.env.PUSH_PRIORITY || 'normal').trim() === 'urgent' ? 'urgent' : 'normal';

  if (title.length < 2 || body.length < 2) {
    throw new Error('PUSH_TITLE and PUSH_BODY are required (min 2 chars).');
  }

  if (!rawSecret) {
    throw new Error(
      'Missing GitHub Secret FIREBASE_SERVICE_ACCOUNT_JSON. Add it in Repo -> Settings -> Secrets and variables -> Actions.'
    );
  }

  const decoded = rawSecret.startsWith('{')
    ? rawSecret
    : Buffer.from(rawSecret, 'base64').toString('utf8');
  const sa = JSON.parse(decoded);

  if (!sa.project_id || !sa.client_email || !sa.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.');
  }

  const accessToken = await getGoogleAccessToken(sa);
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
  const announcementId = `gh_${Date.now()}`;

  const res = await fetch(fcmUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        topic: TOPIC,
        notification: {
          title: priority === 'urgent' ? `تنبيه عاجل: ${title}` : title,
          body,
        },
        data: {
          type: 'admin_broadcast',
          announcement_id: announcementId,
          title,
          body,
          priority,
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
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`FCM push failed: ${data?.error?.message || `HTTP ${res.status}`}`);
  }

  console.log(`Instant closed-app FCM push sent (${data.name || 'ok'}) to topic "${TOPIC}".`);
  appendSummary(
    [
      '### Instant Closed-App Push Notification Sent (FCM)',
      `- **Title:** ${title}`,
      `- **Priority:** \`${priority}\``,
      `- **Topic:** \`${TOPIC}\``,
      `- **Message ID:** \`${data.name || 'delivered'}\``,
    ].join('\n')
  );
}

main().catch((err) => {
  console.error('Admin FCM broadcast error:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
