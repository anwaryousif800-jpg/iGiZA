/**
 * Configures the generated Capacitor Android project with:
 * 1. Official microphone, notification (Android 13+), exact-alarm, foreground-service (remoteMessaging),
 *    wake-lock, boot-completed & battery-exemption permissions.
 * 2. ALWAYS-ON CLOSED-APP PUSH LISTENER SERVICE (GizaPushListenerService):
 *    - Works EVEN AFTER pressing "إغلاق الكل" (Close All) on Samsung One UI / Xiaomi / Oppo
 *    - Uses android:stopWithTask="false" + START_STICKY + foregroundServiceType="remoteMessaging"
 *    - Requires ZERO Firebase Service Account Private Key & ZERO external server!
 *    - Checks Firestore /announcements every 15 seconds (using persistent native FirebaseAuth token)
 *      and GitHub Releases every 3 minutes, firing loud lock-screen notifications immediately
 *    - Uses a silent IMPORTANCE_MIN service channel so it never clutters the status bar
 * 3. Instant FCM Push Receiver (GizaFirebaseMessagingService) + Exact Alarm + WorkManager + BootReceiver
 *    as additional layers (sharing seen announcement IDs to guarantee zero duplicate alerts).
 * 4. Reliable Google Sign-In setup (rgcfaIncludeGoogle=true + google-services plugin + fallback client ID).
 * 5. Hardware-accelerated WebView & proper status bar insets (Android 15/16 safe).
 */
import fs from 'node:fs';
import path from 'node:path';

const APP_CHANNEL =
  (process.env.APP_CHANNEL || process.env.VITE_APP_CHANNEL || 'production').trim().toLowerCase() === 'beta'
    ? 'beta'
    : 'production';
const IS_BETA = APP_CHANNEL === 'beta';
const PACKAGE_NAME = 'edu.giza.quality.assistant';
const APPLICATION_ID = IS_BETA ? 'edu.giza.quality.assistant.beta' : PACKAGE_NAME;
const APP_DISPLAY_NAME = IS_BETA ? 'وحدة الجودة (بروفا)' : 'وحدة الجودة';
const PACKAGE_DIR = path.join('android', 'app', 'src', 'main', 'java', ...PACKAGE_NAME.split('.'));
const GITHUB_REPO = (process.env.VITE_GITHUB_REPO || 'anwaryousif800-jpg/IGIZA').trim();
const VERSION_CODE = process.env.VERSION_CODE || '1';
const VERSION_NAME = process.env.VERSION_NAME || '1.0.1';
const FCM_TOPIC = IS_BETA ? 'giza_quality_beta_updates' : 'giza_quality_updates';

function readFirebaseConfig() {
  try {
    return JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
  } catch {
    return {};
  }
}

const FIREBASE_CONFIG = readFirebaseConfig();
const FIREBASE_PROJECT_ID =
  typeof FIREBASE_CONFIG.projectId === 'string' && FIREBASE_CONFIG.projectId.trim()
    ? FIREBASE_CONFIG.projectId.trim()
    : 'turing-destination-tzp7b';
const FIRESTORE_DATABASE_ID =
  typeof FIREBASE_CONFIG.firestoreDatabaseId === 'string' && FIREBASE_CONFIG.firestoreDatabaseId.trim()
    ? FIREBASE_CONFIG.firestoreDatabaseId.trim()
    : '(default)';

function updateAndroidManifest() {
  const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
  if (!fs.existsSync(manifestPath)) return;

  let xml = fs.readFileSync(manifestPath, 'utf8');

  const permissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.RECORD_AUDIO',
    'android.permission.MODIFY_AUDIO_SETTINGS',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.WAKE_LOCK',
    'android.permission.VIBRATE',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.USE_EXACT_ALARM',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_REMOTE_MESSAGING',
    'android.permission.REQUEST_INSTALL_PACKAGES',
  ];

  const missingPerms = permissions
    .filter((perm) => !xml.includes(perm))
    .map((perm) => `    <uses-permission android:name="${perm}" />`);

  if (missingPerms.length > 0) {
    xml = xml.replace('<application', `${missingPerms.join('\n')}\n\n    <application`);
  }

  // Ensure hardware GPU acceleration is explicitly enabled for smooth 60/120fps WebView scrolling
  if (!xml.includes('android:hardwareAccelerated')) {
    xml = xml.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  }

  // Register GizaPushListenerService (survives "Close All"), FCM Messaging Service, APK updater FileProvider, and receivers
  if (!xml.includes('GizaPushListenerService')) {
    const servicesAndReceiversXml = `
        <meta-data
            android:name="com.google.firebase.messaging.default_notification_channel_id"
            android:value="giza_quality_updates_high_v2" />
        <meta-data
            android:name="com.google.firebase.messaging.default_notification_icon"
            android:resource="@mipmap/ic_launcher" />
        <meta-data
            android:name="com.google.firebase.messaging.default_notification_color"
            android:resource="@color/giza_emerald" />

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="${APPLICATION_ID}.updateprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/giza_update_paths" />
        </provider>

        <service
            android:name=".GizaPushListenerService"
            android:enabled="true"
            android:exported="false"
            android:stopWithTask="false"
            android:foregroundServiceType="remoteMessaging" />

        <service
            android:name=".GizaFirebaseMessagingService"
            android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>

        <receiver
            android:name=".BootUpdateReceiver"
            android:enabled="true"
            android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
            </intent-filter>
        </receiver>
        <receiver
            android:name=".UpdateAlarmReceiver"
            android:enabled="true"
            android:exported="false" />
        <receiver
            android:name=".UpdateDownloadReceiver"
            android:enabled="true"
            android:exported="false" />
        <receiver
            android:name=".ApkDownloadCompleteReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.DOWNLOAD_COMPLETE" />
            </intent-filter>
        </receiver>
    </application>`;
    xml = xml.replace('</application>', servicesAndReceiversXml);
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Updated AndroidManifest.xml with GizaPushListenerService (stopWithTask=false, remoteMessaging), FCM & audio.');
}

function updateGradleFiles() {
  const gradlePath = path.join('android', 'app', 'build.gradle');
  if (fs.existsSync(gradlePath)) {
    let gradle = fs.readFileSync(gradlePath, 'utf8');
    gradle = gradle.replace(/applicationId\s+"[^"]*"/, `applicationId "${APPLICATION_ID}"`);
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${VERSION_CODE}`);
    gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${VERSION_NAME}"`);

    const depsToAdd = [];
    if (!gradle.includes('androidx.work:work-runtime')) {
      depsToAdd.push('    implementation "androidx.work:work-runtime:2.9.1"');
      depsToAdd.push('    implementation "androidx.core:core:1.13.1"');
    }
    if (!gradle.includes('firebase-bom')) {
      depsToAdd.push('    implementation platform("com.google.firebase:firebase-bom:33.5.1")');
    }
    if (!gradle.includes('firebase-messaging')) {
      depsToAdd.push('    implementation "com.google.firebase:firebase-messaging"');
    }
    if (!gradle.includes('firebase-auth')) {
      depsToAdd.push('    implementation "com.google.firebase:firebase-auth"');
    }

    if (depsToAdd.length > 0) {
      gradle = gradle.replace(/dependencies\s*\{/, `dependencies {\n${depsToAdd.join('\n')}`);
    }

    // Guarantee google-services plugin is applied whenever google-services.json is present
    if (!gradle.includes('com.google.gms.google-services')) {
      gradle += `\napply plugin: 'com.google.gms.google-services'\n`;
    }

    fs.writeFileSync(gradlePath, gradle, 'utf8');
    console.log(
      `Updated android/app/build.gradle (${APPLICATION_ID}, channel=${APP_CHANNEL}, v${VERSION_NAME}, code ${VERSION_CODE}).`
    );
  }

  // Ensure google-services.json includes an entry for the Beta applicationId so Gradle compiles cleanly
  const googleServicesPath = path.join('android', 'app', 'google-services.json');
  if (IS_BETA && fs.existsSync(googleServicesPath)) {
    try {
      const gs = JSON.parse(fs.readFileSync(googleServicesPath, 'utf8'));
      if (Array.isArray(gs.client) && gs.client.length > 0) {
        const hasBetaClient = gs.client.some(
          (entry) => entry?.client_info?.android_client_info?.package_name === APPLICATION_ID
        );
        if (!hasBetaClient) {
          const cloned = JSON.parse(JSON.stringify(gs.client[0]));
          if (!cloned.client_info) cloned.client_info = {};
          if (!cloned.client_info.android_client_info) cloned.client_info.android_client_info = {};
          cloned.client_info.android_client_info.package_name = APPLICATION_ID;
          gs.client.push(cloned);
          fs.writeFileSync(googleServicesPath, JSON.stringify(gs, null, 2), 'utf8');
          console.log(`Registered Beta package "${APPLICATION_ID}" inside android/app/google-services.json.`);
        }
      }
    } catch (err) {
      console.warn('Could not patch google-services.json for Beta package:', err instanceof Error ? err.message : err);
    }
  }

  // Ensure root android/build.gradle includes google-services classpath
  const rootGradlePath = path.join('android', 'build.gradle');
  if (fs.existsSync(rootGradlePath)) {
    let rootGradle = fs.readFileSync(rootGradlePath, 'utf8');
    if (!rootGradle.includes('com.google.gms:google-services')) {
      rootGradle = rootGradle.replace(
        /dependencies\s*\{/,
        `dependencies {\n        classpath 'com.google.gms:google-services:4.4.2'`
      );
      fs.writeFileSync(rootGradlePath, rootGradle, 'utf8');
      console.log('Added com.google.gms:google-services classpath to android/build.gradle.');
    }
  }

  const varsPath = path.join('android', 'variables.gradle');
  if (fs.existsSync(varsPath)) {
    let vars = fs.readFileSync(varsPath, 'utf8');
    if (!vars.includes('rgcfaIncludeGoogle')) {
      vars = vars.replace(/ext\s*\{/, 'ext {\n    rgcfaIncludeGoogle = true');
      fs.writeFileSync(varsPath, vars, 'utf8');
      console.log('Enabled rgcfaIncludeGoogle = true in android/variables.gradle.');
    }
  }
}

function updateStringsAndColorsXml() {
  const valuesDir = path.join('android', 'app', 'src', 'main', 'res', 'values');
  fs.mkdirSync(valuesDir, { recursive: true });

  const colorsPath = path.join(valuesDir, 'colors.xml');
  if (fs.existsSync(colorsPath)) {
    let colorsXml = fs.readFileSync(colorsPath, 'utf8');
    if (!colorsXml.includes('giza_emerald')) {
      colorsXml = colorsXml.replace(
        '</resources>',
        '    <color name="giza_emerald">#064E3B</color>\n</resources>'
      );
      fs.writeFileSync(colorsPath, colorsXml, 'utf8');
    }
  } else {
    fs.writeFileSync(
      colorsPath,
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="giza_emerald">#064E3B</color>\n</resources>\n`,
      'utf8'
    );
  }

  const stringsPath = path.join(valuesDir, 'strings.xml');
  if (!fs.existsSync(stringsPath)) return;

  let xml = fs.readFileSync(stringsPath, 'utf8');
  let modified = false;

  if (IS_BETA) {
    xml = xml.replace(
      /<string name="app_name">[^<]*<\/string>/,
      `<string name="app_name">${APP_DISPLAY_NAME}</string>`
    );
    xml = xml.replace(
      /<string name="title_activity_main">[^<]*<\/string>/,
      `<string name="title_activity_main">${APP_DISPLAY_NAME}</string>`
    );
    xml = xml.replace(
      /<string name="package_name">[^<]*<\/string>/,
      `<string name="package_name">${APPLICATION_ID}</string>`
    );
    xml = xml.replace(
      /<string name="custom_url_scheme">[^<]*<\/string>/,
      `<string name="custom_url_scheme">${APPLICATION_ID}</string>`
    );
    modified = true;
    console.log(`Configured Android Beta app name "${APP_DISPLAY_NAME}" (${APPLICATION_ID}) in strings.xml.`);
  }

  const webClientId =
    typeof FIREBASE_CONFIG.oAuthClientId === 'string' ? FIREBASE_CONFIG.oAuthClientId.trim() : '';
  const hasGoogleServicesJson = fs.existsSync(path.join('android', 'app', 'google-services.json'));

  if (!hasGoogleServicesJson && webClientId && !xml.includes('default_web_client_id')) {
    xml = xml.replace(
      '</resources>',
      `    <string name="default_web_client_id" translatable="false">${webClientId}</string>\n</resources>`
    );
    modified = true;
    console.log('Injected fallback default_web_client_id into strings.xml.');
  }

  if (modified) {
    fs.writeFileSync(stringsPath, xml, 'utf8');
  }
}

function updateStylesXml() {
  const stylesPath = path.join('android', 'app', 'src', 'main', 'res', 'values', 'styles.xml');
  if (!fs.existsSync(stylesPath)) return;

  let xml = fs.readFileSync(stylesPath, 'utf8');
  if (!xml.includes('android:statusBarColor')) {
    xml = xml.replace(
      /(<style\s+name="AppTheme\.NoActionBar"[^>]*>)/,
      `$1\n        <item name="android:statusBarColor">#064E3B</item>\n        <item name="android:windowLightStatusBar">false</item>`
    );
    fs.writeFileSync(stylesPath, xml, 'utf8');
    console.log('Updated styles.xml with royal emerald status bar.');
  }
}

function writeNativeWavRingtones() {
  const rawDir = path.join('android', 'app', 'src', 'main', 'res', 'raw');
  fs.mkdirSync(rawDir, { recursive: true });

  const sampleRate = 22050;

  function synthesizeWav(durationSec, notes) {
    const numSamples = Math.max(1, Math.floor(sampleRate * durationSec));
    const mix = new Float64Array(numSamples);

    for (const note of notes) {
      const startSample = Math.max(0, Math.floor(note.start * sampleRate));
      const lenSamples = Math.max(1, Math.floor(note.dur * sampleRate));
      const endSample = Math.min(numSamples, startSample + lenSamples);
      const attackSamples = Math.max(1, Math.floor(0.015 * sampleRate));
      const freqStart = note.freq;
      const freqEnd = note.freqEnd ?? note.freq;
      const wave = note.wave || 'sine';
      const amp = note.amp ?? 0.35;

      let phase = 0;
      for (let i = startSample; i < endSample; i++) {
        const local = i - startSample;
        const t = local / lenSamples;
        const freq = freqStart * Math.pow(freqEnd / freqStart, t);
        phase += (2 * Math.PI * freq) / sampleRate;

        let sampleVal = 0;
        if (wave === 'triangle') {
          sampleVal = (2 / Math.PI) * Math.asin(Math.sin(phase));
        } else if (wave === 'square') {
          sampleVal = Math.sin(phase) >= 0 ? 0.72 : -0.72;
        } else {
          sampleVal = Math.sin(phase);
        }

        const envAttack = local < attackSamples ? local / attackSamples : 1.0;
        const envDecay = Math.pow(1 - t, 1.85);
        mix[i] += sampleVal * amp * envAttack * envDecay;
      }
    }

    const dataByteLength = numSamples * 2;
    const buf = Buffer.alloc(44 + dataByteLength);
    buf.write('RIFF', 0);
    buf.writeUInt32LE(36 + dataByteLength, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16); // PCM chunk size
    buf.writeUInt16LE(1, 20); // PCM format
    buf.writeUInt16LE(1, 22); // Mono
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write('data', 36);
    buf.writeUInt32LE(dataByteLength, 40);

    for (let i = 0; i < numSamples; i++) {
      const clamped = Math.max(-0.95, Math.min(0.95, mix[i]));
      buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
    }
    return buf;
  }

  const tones = {
    giza_tone_emerald_chime: synthesizeWav(0.62, [
      { freq: 523.25, start: 0.0, dur: 0.28, amp: 0.48, wave: 'sine' },
      { freq: 783.99, start: 0.14, dur: 0.44, amp: 0.52, wave: 'sine' },
      { freq: 1046.5, start: 0.14, dur: 0.36, amp: 0.2, wave: 'triangle' },
    ]),
    giza_tone_royal_harp: synthesizeWav(0.78, [
      { freq: 659.25, start: 0.0, dur: 0.26, amp: 0.4, wave: 'triangle' },
      { freq: 830.61, start: 0.09, dur: 0.28, amp: 0.42, wave: 'triangle' },
      { freq: 987.77, start: 0.18, dur: 0.3, amp: 0.46, wave: 'sine' },
      { freq: 1318.51, start: 0.28, dur: 0.46, amp: 0.52, wave: 'sine' },
    ]),
    giza_tone_crystal_drop: synthesizeWav(0.5, [
      { freq: 1174.66, freqEnd: 1567.98, start: 0.0, dur: 0.2, amp: 0.48, wave: 'sine' },
      { freq: 1760.0, start: 0.12, dur: 0.34, amp: 0.42, wave: 'sine' },
    ]),
    giza_tone_classic_bell: synthesizeWav(0.68, [
      { freq: 880.0, start: 0.0, dur: 0.24, amp: 0.5, wave: 'sine' },
      { freq: 1760.0, start: 0.0, dur: 0.16, amp: 0.18, wave: 'triangle' },
      { freq: 880.0, start: 0.24, dur: 0.38, amp: 0.5, wave: 'sine' },
      { freq: 1760.0, start: 0.24, dur: 0.24, amp: 0.18, wave: 'triangle' },
    ]),
    giza_tone_radar_pulse: synthesizeWav(0.5, [
      { freq: 440.0, freqEnd: 660.0, start: 0.0, dur: 0.16, amp: 0.48, wave: 'sine' },
      { freq: 554.37, freqEnd: 880.0, start: 0.18, dur: 0.26, amp: 0.52, wave: 'sine' },
    ]),
    giza_tone_marimba_pop: synthesizeWav(0.56, [
      { freq: 587.33, start: 0.0, dur: 0.16, amp: 0.5, wave: 'triangle' },
      { freq: 739.99, start: 0.1, dur: 0.18, amp: 0.48, wave: 'triangle' },
      { freq: 880.0, start: 0.2, dur: 0.3, amp: 0.52, wave: 'triangle' },
    ]),
    giza_tone_oriental_oud: synthesizeWav(0.76, [
      { freq: 587.33, start: 0.0, dur: 0.18, amp: 0.48, wave: 'triangle' },
      { freq: 622.25, start: 0.11, dur: 0.16, amp: 0.46, wave: 'triangle' },
      { freq: 739.99, start: 0.21, dur: 0.22, amp: 0.5, wave: 'triangle' },
      { freq: 880.0, start: 0.34, dur: 0.38, amp: 0.54, wave: 'sine' },
    ]),
    giza_tone_glass_chord: synthesizeWav(0.74, [
      { freq: 523.25, start: 0.0, dur: 0.5, amp: 0.34, wave: 'sine' },
      { freq: 659.25, start: 0.04, dur: 0.5, amp: 0.34, wave: 'sine' },
      { freq: 783.99, start: 0.08, dur: 0.54, amp: 0.36, wave: 'sine' },
      { freq: 1046.5, start: 0.12, dur: 0.56, amp: 0.26, wave: 'triangle' },
    ]),
    giza_tone_soft_whistle: synthesizeWav(0.54, [
      { freq: 880.0, freqEnd: 1174.66, start: 0.0, dur: 0.2, amp: 0.46, wave: 'sine' },
      { freq: 1046.5, freqEnd: 1396.91, start: 0.21, dur: 0.28, amp: 0.5, wave: 'sine' },
    ]),
    giza_tone_urgent_alert: synthesizeWav(0.82, [
      { freq: 987.77, start: 0.0, dur: 0.15, amp: 0.46, wave: 'square' },
      { freq: 1318.51, start: 0.17, dur: 0.15, amp: 0.46, wave: 'square' },
      { freq: 987.77, start: 0.34, dur: 0.15, amp: 0.46, wave: 'square' },
      { freq: 1318.51, start: 0.51, dur: 0.26, amp: 0.54, wave: 'triangle' },
    ]),
  };

  for (const [name, wavBuffer] of Object.entries(tones)) {
    fs.writeFileSync(path.join(rawDir, `${name}.wav`), wavBuffer);
  }
  console.log(`Generated ${Object.keys(tones).length} offline native Android WAV ringtones in res/raw/.`);
}

function writeNativeNotificationLayoutsAndDrawables() {
  const drawableDir = path.join('android', 'app', 'src', 'main', 'res', 'drawable');
  const layoutDir = path.join('android', 'app', 'src', 'main', 'res', 'layout');
  fs.mkdirSync(drawableDir, { recursive: true });
  fs.mkdirSync(layoutDir, { recursive: true });

  const makeCardDrawable = (startColor, endColor, strokeColor, strokeDp = 1, radiusDp = 18) => `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:type="linear"
        android:angle="180"
        android:startColor="${startColor}"
        android:endColor="${endColor}" />
    <corners android:radius="${radiusDp}dp" />
    <stroke android:width="${strokeDp}dp" android:color="${strokeColor}" />
</shape>
`;

  const makeSolidPillDrawable = (fillColor, radiusDp = 999) => `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="${fillColor}" />
    <corners android:radius="${radiusDp}dp" />
</shape>
`;

  const drawables = {
    'bg_giza_notif_emerald_royal.xml': makeCardDrawable('#064E3B', '#04664A', '#F1D78C', 1, 18),
    'bg_giza_notif_emerald_royal_pill.xml': makeCardDrawable('#064E3B', '#04664A', '#F1D78C', 1, 28),
    'bg_giza_notif_emerald_royal_spot.xml': makeCardDrawable('#064E3B', '#04664A', '#F3DC9B', 3, 20),

    'bg_giza_notif_gold_luxury.xml': makeCardDrawable('#F7E5AE', '#D4AF4A', '#064E3B', 1, 18),
    'bg_giza_notif_gold_luxury_pill.xml': makeCardDrawable('#F7E5AE', '#D4AF4A', '#064E3B', 1, 28),
    'bg_giza_notif_gold_luxury_spot.xml': makeCardDrawable('#F7E5AE', '#D4AF4A', '#064E3B', 3, 20),

    'bg_giza_notif_frosted_light.xml': makeCardDrawable('#FFFFFF', '#F3FAF6', '#065F46', 1, 18),
    'bg_giza_notif_frosted_light_pill.xml': makeCardDrawable('#FFFFFF', '#F3FAF6', '#065F46', 1, 28),
    'bg_giza_notif_frosted_light_spot.xml': makeCardDrawable('#FFFFFF', '#F3FAF6', '#D4AF4A', 3, 20),

    'bg_giza_notif_midnight_dark.xml': makeCardDrawable('#0F172A', '#1E293B', '#34D399', 1, 18),
    'bg_giza_notif_midnight_dark_pill.xml': makeCardDrawable('#0F172A', '#1E293B', '#34D399', 1, 28),
    'bg_giza_notif_midnight_dark_spot.xml': makeCardDrawable('#0F172A', '#1E293B', '#34D399', 3, 20),

    'bg_giza_notif_ocean_sapphire.xml': makeCardDrawable('#1E3A8A', '#1D4ED8', '#93C5FD', 1, 18),
    'bg_giza_notif_ocean_sapphire_pill.xml': makeCardDrawable('#1E3A8A', '#1D4ED8', '#93C5FD', 1, 28),
    'bg_giza_notif_ocean_sapphire_spot.xml': makeCardDrawable('#1E3A8A', '#1D4ED8', '#93C5FD', 3, 20),

    'bg_giza_notif_crimson_alert.xml': makeCardDrawable('#991B1B', '#B91C1C', '#FDE68A', 1, 18),
    'bg_giza_notif_crimson_alert_pill.xml': makeCardDrawable('#991B1B', '#B91C1C', '#FDE68A', 1, 28),
    'bg_giza_notif_crimson_alert_spot.xml': makeCardDrawable('#991B1B', '#B91C1C', '#FDE68A', 3, 20),

    'bg_giza_badge_gold.xml': makeSolidPillDrawable('#29FFFFFF', 12),
    'bg_giza_badge_emerald.xml': makeSolidPillDrawable('#064E3B', 12),
    'bg_giza_badge_light.xml': makeSolidPillDrawable('#ECFDF5', 12),
    'bg_giza_badge_urgent.xml': makeSolidPillDrawable('#DC2626', 12),
  };

  for (const [fileName, xml] of Object.entries(drawables)) {
    fs.writeFileSync(path.join(drawableDir, fileName), xml, 'utf8');
  }

  // Collapsed RemoteViews layout (FrameLayout + dynamic RGB/Gradient background ImageView, RTL-first)
  const collapsedXml = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/notif_root"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layoutDirection="rtl">

    <ImageView
        android:id="@+id/notif_bg_img"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:scaleType="fitXY"
        android:contentDescription="@null" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layoutDirection="rtl"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:paddingStart="10dp"
        android:paddingEnd="12dp"
        android:paddingTop="8dp"
        android:paddingBottom="8dp">

        <TextView
            android:id="@+id/notif_ribbon"
            android:layout_width="5dp"
            android:layout_height="match_parent"
            android:layout_marginEnd="8dp"
            android:background="#F3DC9B"
            android:visibility="gone" />

        <ImageView
            android:id="@+id/notif_logo"
            android:layout_width="36dp"
            android:layout_height="36dp"
            android:layout_marginEnd="10dp"
            android:src="@mipmap/ic_launcher"
            android:contentDescription="@string/app_name" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal"
                android:gravity="center_vertical">

                <TextView
                    android:id="@+id/notif_badge"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:background="@drawable/bg_giza_badge_gold"
                    android:paddingStart="7dp"
                    android:paddingEnd="7dp"
                    android:paddingTop="1dp"
                    android:paddingBottom="1dp"
                    android:text="وحدة ضمان الجودة"
                    android:textColor="#F3DC9B"
                    android:textSize="10sp"
                    android:textStyle="bold"
                    android:maxLines="1"
                    android:ellipsize="end" />

                <TextView
                    android:id="@+id/notif_time"
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_weight="1"
                    android:gravity="end"
                    android:text=""
                    android:textColor="#D9F3DC9B"
                    android:textSize="10sp"
                    android:maxLines="1" />
            </LinearLayout>

            <TextView
                android:id="@+id/notif_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:textColor="#FFFFFF"
                android:textSize="13sp"
                android:textStyle="bold"
                android:maxLines="1"
                android:ellipsize="end" />

            <TextView
                android:id="@+id/notif_body"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="1dp"
                android:textColor="#F2FFFFFF"
                android:textSize="12sp"
                android:maxLines="2"
                android:ellipsize="end" />
        </LinearLayout>
    </LinearLayout>
</FrameLayout>
`;

  // Expanded RemoteViews layout (shows full multi-line body + dynamic RGB/Gradient background)
  const expandedXml = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/notif_root"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layoutDirection="rtl">

    <ImageView
        android:id="@+id/notif_bg_img"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:scaleType="fitXY"
        android:contentDescription="@null" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layoutDirection="rtl"
        android:orientation="horizontal"
        android:gravity="top"
        android:paddingStart="12dp"
        android:paddingEnd="14dp"
        android:paddingTop="12dp"
        android:paddingBottom="12dp">

        <TextView
            android:id="@+id/notif_ribbon"
            android:layout_width="6dp"
            android:layout_height="match_parent"
            android:layout_marginEnd="10dp"
            android:background="#F3DC9B"
            android:visibility="gone" />

        <ImageView
            android:id="@+id/notif_logo"
            android:layout_width="42dp"
            android:layout_height="42dp"
            android:layout_marginEnd="10dp"
            android:layout_marginTop="2dp"
            android:src="@mipmap/ic_launcher"
            android:contentDescription="@string/app_name" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal"
                android:gravity="center_vertical">

                <TextView
                    android:id="@+id/notif_badge"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:background="@drawable/bg_giza_badge_gold"
                    android:paddingStart="8dp"
                    android:paddingEnd="8dp"
                    android:paddingTop="2dp"
                    android:paddingBottom="2dp"
                    android:text="وحدة ضمان الجودة"
                    android:textColor="#F3DC9B"
                    android:textSize="10sp"
                    android:textStyle="bold"
                    android:maxLines="1"
                    android:ellipsize="end" />

                <TextView
                    android:id="@+id/notif_time"
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_weight="1"
                    android:gravity="end"
                    android:text=""
                    android:textColor="#D9F3DC9B"
                    android:textSize="10sp"
                    android:maxLines="1" />
            </LinearLayout>

            <TextView
                android:id="@+id/notif_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="5dp"
                android:textColor="#FFFFFF"
                android:textSize="14sp"
                android:textStyle="bold"
                android:maxLines="2"
                android:ellipsize="end" />

            <TextView
                android:id="@+id/notif_body"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="4dp"
                android:lineSpacingExtra="2dp"
                android:textColor="#F5FFFFFF"
                android:textSize="12.5sp"
                android:maxLines="8"
                android:ellipsize="end" />
        </LinearLayout>
    </LinearLayout>
</FrameLayout>
`;

  fs.writeFileSync(path.join(layoutDir, 'giza_notif_collapsed.xml'), collapsedXml, 'utf8');
  fs.writeFileSync(path.join(layoutDir, 'giza_notif_expanded.xml'), expandedXml, 'utf8');
  console.log('Generated custom native Android notification drawables & dynamic-RGB RemoteViews XML layouts.');
}

function writeNativeNotificationClasses() {
  fs.mkdirSync(PACKAGE_DIR, { recursive: true });

  // 0. GizaNotificationStyleHelper.java — Applies User's Custom Phone Notification Theme, Layout, Ringtone & Vibration!
  const styleHelperJava = `package ${PACKAGE_NAME};

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public class GizaNotificationStyleHelper {
    private static final String TAG = "GizaNotifStyle";
    private static final String KEY_STYLE_JSON = "custom_notif_style_json_v1";
    private static final String KEY_CHANNEL_SIG = "notif_channel_sig_v2";
    private static final String KEY_CHANNEL_REV = "notif_channel_rev_v2";
    private static final String CHANNEL_PREFIX = "giza_ch_";

    public static void saveStyleJson(@NonNull Context context, @NonNull String json) {
        try {
            JSONObject obj = new JSONObject(json);
            SharedPreferences prefs = context.getSharedPreferences(UpdateCheckWorker.PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_STYLE_JSON, obj.toString()).apply();
            resolveChannelIdForCurrentPrefs(context);
        } catch (Exception e) {
            Log.w(TAG, "Failed saving custom notification style JSON: " + e.getMessage());
        }
    }

    public static void saveNativeRingtone(@NonNull Context context, @NonNull String uri, @NonNull String name) {
        try {
            JSONObject obj = loadStyleJson(context);
            obj.put("ringtone", "native_phone_ringtone");
            obj.put("nativeRingtoneUri", uri);
            obj.put("nativeRingtoneName", name);
            SharedPreferences prefs = context.getSharedPreferences(UpdateCheckWorker.PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_STYLE_JSON, obj.toString()).apply();
            resolveChannelIdForCurrentPrefs(context);
        } catch (Exception e) {
            Log.w(TAG, "Failed saving native ringtone: " + e.getMessage());
        }
    }

    @NonNull
    public static JSONObject loadStyleJson(@NonNull Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(UpdateCheckWorker.PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_STYLE_JSON, "");
            if (raw != null && !raw.isEmpty()) {
                return new JSONObject(raw);
            }
        } catch (Exception ignored) {
        }
        return new JSONObject();
    }

    @NonNull
    public static String getServiceStatusText(@NonNull Context context) {
        JSONObject style = loadStyleJson(context);
        String txt = style.optString("serviceStatusText", "").trim();
        return txt.isEmpty() ? "استقبال الإشعارات الفورية مفعّل" : txt;
    }

    @NonNull
    public static String getPhoneColorFillMode(@NonNull Context context) {
        JSONObject style = loadStyleJson(context);
        String mode = style.optString("phoneColorFillMode", "").trim();
        if ("full_card".equals(mode) || "inner_card".equals(mode) || "system_stock".equals(mode)) {
            return mode;
        }
        return style.optBoolean("phoneCustomLayout", true) ? "full_card" : "system_stock";
    }

    public static boolean shouldColorizeServiceBar(@NonNull Context context) {
        return loadStyleJson(context).optBoolean("colorizeServiceBar", true);
    }

    public static int parseColorSafe(String hex, int fallback) {
        if (hex == null) return fallback;
        String clean = hex.trim();
        if (clean.isEmpty()) return fallback;
        try {
            return Color.parseColor(clean);
        } catch (Exception ignored) {
            return fallback;
        }
    }

    public static int getThemeAccentColor(@NonNull String theme) {
        switch (theme) {
            case "gold_luxury":
                return Color.parseColor("#C8A24A");
            case "frosted_light":
                return Color.parseColor("#065F46");
            case "midnight_dark":
                return Color.parseColor("#0F172A");
            case "ocean_sapphire":
                return Color.parseColor("#1D4ED8");
            case "crimson_alert":
                return Color.parseColor("#991B1B");
            case "emerald_royal":
            default:
                return Color.parseColor("#064E3B");
        }
    }

    public static int getPrimaryBackgroundColor(@NonNull JSONObject style, boolean urgent) {
        if (urgent && !"custom_color".equals(style.optString("theme", ""))) {
            return Color.parseColor("#B91C1C");
        }
        String customBg = style.optString("customBgColor", "").trim();
        if (!customBg.isEmpty()) {
            return parseColorSafe(customBg, getThemeAccentColor(style.optString("theme", "emerald_royal")));
        }
        return getThemeAccentColor(style.optString("theme", "emerald_royal"));
    }

    public static int getPrimaryBackgroundColor(@NonNull Context context, boolean urgent) {
        return getPrimaryBackgroundColor(loadStyleJson(context), urgent);
    }

    private static boolean isLightColor(int color) {
        double r = Color.red(color) / 255.0;
        double g = Color.green(color) / 255.0;
        double b = Color.blue(color) / 255.0;
        double luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return luminance > 0.58;
    }

    public static long[] resolveVibrationPattern(@NonNull JSONObject style) {
        boolean vibrateEnabled = style.optBoolean("vibrateEnabled", true);
        String pattern = style.optString("phoneVibrationPattern", "normal");
        if (!vibrateEnabled || "off".equals(pattern)) {
            return null;
        }
        switch (pattern) {
            case "strong":
                return new long[]{0, 420, 150, 420, 150, 420};
            case "gentle":
                return new long[]{0, 140};
            case "normal":
            default:
                return new long[]{0, 260, 140, 260};
        }
    }

    public static Uri resolveSoundUri(@NonNull Context context, @NonNull JSONObject style) {
        String ringtone = style.optString("ringtone", "emerald_chime");
        return resolveSoundUriById(context, ringtone, style.optString("nativeRingtoneUri", ""));
    }

    public static Uri resolveSoundUriById(@NonNull Context context, @NonNull String ringtone, String customUriStr) {
        if ("silent".equals(ringtone)) {
            return null;
        }
        if ("system_default".equals(ringtone)) {
            return Settings.System.DEFAULT_NOTIFICATION_URI;
        }
        if ("native_phone_ringtone".equals(ringtone) || "custom_audio".equals(ringtone)) {
            String customUri = customUriStr != null ? customUriStr.trim() : "";
            if (customUri.startsWith("content://") || customUri.startsWith("android.resource://")) {
                return Uri.parse(customUri);
            }
            if ("native_phone_ringtone".equals(ringtone)) {
                return Settings.System.DEFAULT_NOTIFICATION_URI;
            }
        }

        int rawResId = R.raw.giza_tone_emerald_chime;
        switch (ringtone) {
            case "royal_harp":
                rawResId = R.raw.giza_tone_royal_harp;
                break;
            case "crystal_drop":
                rawResId = R.raw.giza_tone_crystal_drop;
                break;
            case "classic_bell":
                rawResId = R.raw.giza_tone_classic_bell;
                break;
            case "radar_pulse":
                rawResId = R.raw.giza_tone_radar_pulse;
                break;
            case "marimba_pop":
                rawResId = R.raw.giza_tone_marimba_pop;
                break;
            case "oriental_oud":
                rawResId = R.raw.giza_tone_oriental_oud;
                break;
            case "glass_chord":
                rawResId = R.raw.giza_tone_glass_chord;
                break;
            case "soft_whistle":
                rawResId = R.raw.giza_tone_soft_whistle;
                break;
            case "urgent_alert":
                rawResId = R.raw.giza_tone_urgent_alert;
                break;
            case "emerald_chime":
            default:
                rawResId = R.raw.giza_tone_emerald_chime;
                break;
        }
        return Uri.parse("android.resource://" + context.getPackageName() + "/" + rawResId);
    }

    private static String getRingtoneDisplayLabel(@NonNull JSONObject style) {
        String ringtone = style.optString("ringtone", "emerald_chime");
        switch (ringtone) {
            case "royal_harp": return "قيثارة ملكية";
            case "crystal_drop": return "قطرة كريستال";
            case "classic_bell": return "جرس رسمي";
            case "radar_pulse": return "نبض ذكي";
            case "marimba_pop": return "نغمة خشبية";
            case "oriental_oud": return "وتر شرقي";
            case "glass_chord": return "كورد زجاجي";
            case "soft_whistle": return "صفارة لطيفة";
            case "urgent_alert": return "تنبيه عاجل";
            case "system_default": return "نغمة الهاتف";
            case "silent": return "صامت";
            case "custom_audio":
            case "native_phone_ringtone": {
                String n = style.optString("nativeRingtoneName", "").trim();
                return n.isEmpty() ? "نغمة مخصصة" : n;
            }
            case "emerald_chime":
            default:
                return "نغمة الزمرد";
        }
    }

    @NonNull
    public static String resolveChannelIdForCurrentPrefs(@NonNull Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return UpdateCheckWorker.CHANNEL_ID;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) {
            return UpdateCheckWorker.CHANNEL_ID;
        }

        JSONObject style = loadStyleJson(context);
        String ringtone = style.optString("ringtone", "emerald_chime");
        String vibKey = style.optBoolean("vibrateEnabled", true)
            ? style.optString("phoneVibrationPattern", "normal")
            : "off";
        String lockMode = style.optString("phoneLockScreenMode", "public");
        String nativeUriStr = style.optString("nativeRingtoneUri", "").trim();
        int bgColor = getPrimaryBackgroundColor(style, false);

        // Monotonic revision ensures Android 8-16 NEVER resurrects an old deleted channel with stale sound!
        String sig = ringtone + "|" + nativeUriStr + "|" + vibKey + "|" + lockMode;
        SharedPreferences prefs = context.getSharedPreferences(UpdateCheckWorker.PREFS_NAME, Context.MODE_PRIVATE);
        String prevSig = prefs.getString(KEY_CHANNEL_SIG, "");
        int rev = prefs.getInt(KEY_CHANNEL_REV, 1);
        if (!sig.equals(prevSig)) {
            rev = rev + 1;
            prefs.edit()
                .putString(KEY_CHANNEL_SIG, sig)
                .putInt(KEY_CHANNEL_REV, rev)
                .apply();
        }

        String toneSuffix = ringtone.replaceAll("[^a-z0-9_]", "");
        if ("native_phone_ringtone".equals(ringtone) || "custom_audio".equals(ringtone)) {
            toneSuffix = "custom_" + Integer.toHexString(Math.abs(nativeUriStr.hashCode()));
        } else if (toneSuffix.isEmpty()) {
            toneSuffix = "emerald_chime";
        }

        String channelId = CHANNEL_PREFIX + toneSuffix + "_" + vibKey + "_" + lockMode + "_r" + rev;
        if (manager.getNotificationChannel(channelId) != null) {
            return channelId;
        }

        boolean isSilent = "silent".equals(ringtone);
        int importance = isSilent ? NotificationManager.IMPORTANCE_DEFAULT : NotificationManager.IMPORTANCE_HIGH;
        String channelName = "إشعارات وحدة الجودة · " + getRingtoneDisplayLabel(style);
        NotificationChannel channel = new NotificationChannel(channelId, channelName, importance);
        channel.setDescription("قناة إشعارات مخصصة حسب اختياراتك داخل التطبيق (اللون والنغمة والاهتزاز).");
        channel.setShowBadge(true);
        channel.enableLights(true);
        channel.setLightColor(bgColor);
        channel.setLockscreenVisibility(
            "private".equals(lockMode)
                ? NotificationCompat.VISIBILITY_PRIVATE
                : NotificationCompat.VISIBILITY_PUBLIC
        );

        long[] vibPattern = resolveVibrationPattern(style);
        if (vibPattern != null) {
            channel.enableVibration(true);
            channel.setVibrationPattern(vibPattern);
        } else {
            channel.enableVibration(false);
        }

        Uri soundUri = resolveSoundUri(context, style);
        if (soundUri != null) {
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            channel.setSound(soundUri, audioAttrs);
        } else {
            channel.setSound(null, null);
        }

        manager.createNotificationChannel(channel);
        cleanupOldDynamicChannels(manager, channelId);
        return channelId;
    }

    private static void cleanupOldDynamicChannels(@NonNull NotificationManager manager, @NonNull String keepId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            List<NotificationChannel> channels = manager.getNotificationChannels();
            if (channels == null) return;
            for (NotificationChannel ch : channels) {
                String id = ch.getId();
                if (id != null && id.startsWith(CHANNEL_PREFIX) && !id.equals(keepId)) {
                    manager.deleteNotificationChannel(id);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static Bitmap renderDynamicBackgroundBitmap(
        int startColor,
        int endColor,
        boolean useGradient,
        int strokeColor,
        String cardStyle
    ) {
        int width = 720;
        int height = 220;
        Bitmap bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        GradientDrawable gd = useGradient && startColor != endColor
            ? new GradientDrawable(GradientDrawable.Orientation.RIGHT_LEFT, new int[]{startColor, endColor})
            : new GradientDrawable();
        if (!useGradient || startColor == endColor) {
            gd.setColor(startColor);
        }
        float radius = "floating_pill".equals(cardStyle) ? 56f : 32f;
        gd.setCornerRadius(radius);
        int strokePx = "glass_spotlight".equals(cardStyle) ? 6 : 2;
        gd.setStroke(strokePx, strokeColor);
        gd.setBounds(0, 0, width, height);
        gd.draw(canvas);
        return bmp;
    }

    private static void bindCustomRemoteViews(
        @NonNull RemoteViews rv,
        @NonNull JSONObject style,
        @NonNull String title,
        @NonNull String body,
        boolean urgent,
        boolean expanded
    ) {
        String cardStyle = style.optString("cardStyle", "modern_card");
        String size = style.optString("size", "normal");
        boolean showTimestamp = style.optBoolean("showTimestamp", true);
        boolean showLogo = style.optBoolean("phoneShowLogo", true);
        boolean useGradient = style.optBoolean("useCustomGradient", true);
        String badgeText = style.optString("phoneBadgeText", "وحدة ضمان الجودة").trim();
        if (badgeText.isEmpty()) badgeText = "وحدة ضمان الجودة";
        if (urgent) badgeText = "تنبيه عاجل · " + badgeText;

        int bgStart = getPrimaryBackgroundColor(style, urgent);
        int bgEnd = parseColorSafe(style.optString("customBgEndColor", ""), bgStart);
        boolean lightBg = isLightColor(bgStart);

        int defaultTitle = lightBg ? Color.parseColor("#06281F") : Color.parseColor("#FFFFFF");
        int defaultBody = lightBg ? Color.parseColor("#1E293B") : Color.parseColor("#F8FAFC");
        int defaultAccent = lightBg ? Color.parseColor("#065F46") : Color.parseColor("#F3DC9B");

        int titleColor = parseColorSafe(style.optString("customTitleColor", ""), defaultTitle);
        int bodyColor = parseColorSafe(style.optString("customTextColor", ""), defaultBody);
        int accentColor = parseColorSafe(style.optString("customAccentColor", ""), defaultAccent);
        int timeColor = accentColor;
        int badgeBgRes = urgent
            ? R.drawable.bg_giza_badge_urgent
            : (lightBg ? R.drawable.bg_giza_badge_emerald : R.drawable.bg_giza_badge_gold);
        int badgeTextColor = urgent
            ? Color.WHITE
            : (lightBg ? Color.parseColor("#FFFFFF") : accentColor);

        Bitmap bgBmp = renderDynamicBackgroundBitmap(bgStart, bgEnd, useGradient, accentColor, cardStyle);
        rv.setImageViewBitmap(R.id.notif_bg_img, bgBmp);

        rv.setTextViewText(R.id.notif_badge, badgeText);
        rv.setTextColor(R.id.notif_badge, badgeTextColor);
        rv.setInt(R.id.notif_badge, "setBackgroundResource", badgeBgRes);

        rv.setTextViewText(R.id.notif_title, title);
        rv.setTextColor(R.id.notif_title, titleColor);

        rv.setTextViewText(R.id.notif_body, body);
        rv.setTextColor(R.id.notif_body, bodyColor);

        if (showTimestamp) {
            String timeStr = new SimpleDateFormat("hh:mm a", new Locale("ar", "EG")).format(new Date());
            rv.setTextViewText(R.id.notif_time, timeStr);
            rv.setTextColor(R.id.notif_time, timeColor);
            rv.setViewVisibility(R.id.notif_time, View.VISIBLE);
        } else {
            rv.setViewVisibility(R.id.notif_time, View.GONE);
        }

        // On Android 12+ (API 31+), the system already renders the app icon on the right side of collapsed notifications
        boolean hideDuplicateLogo = !expanded && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
        rv.setViewVisibility(R.id.notif_logo, (showLogo && !hideDuplicateLogo) ? View.VISIBLE : View.GONE);

        if ("bordered_ribbon".equals(cardStyle)) {
            rv.setInt(R.id.notif_ribbon, "setBackgroundColor", accentColor);
            rv.setViewVisibility(R.id.notif_ribbon, View.VISIBLE);
        } else {
            rv.setViewVisibility(R.id.notif_ribbon, View.GONE);
        }

        float titleSp = expanded ? 14.5f : 13.5f;
        float bodySp = expanded ? 13.0f : 12.0f;
        if ("compact".equals(size)) {
            titleSp -= 1.5f;
            bodySp -= 1.5f;
        } else if ("large".equals(size)) {
            titleSp += 2.0f;
            bodySp += 1.5f;
        }
        rv.setTextViewTextSize(R.id.notif_title, TypedValue.COMPLEX_UNIT_SP, titleSp);
        rv.setTextViewTextSize(R.id.notif_body, TypedValue.COMPLEX_UNIT_SP, bodySp);
    }

    public static void applyStyledNotification(
        @NonNull Context context,
        @NonNull NotificationCompat.Builder builder,
        @NonNull String title,
        @NonNull String body,
        boolean urgent
    ) {
        JSONObject style = loadStyleJson(context);
        String fillMode = getPhoneColorFillMode(context);
        boolean showTimestamp = style.optBoolean("showTimestamp", true);
        boolean showLogo = style.optBoolean("phoneShowLogo", true);
        String lockMode = style.optString("phoneLockScreenMode", "public");
        String badgeText = style.optString("phoneBadgeText", "وحدة ضمان الجودة").trim();

        int bgColor = getPrimaryBackgroundColor(style, urgent);
        builder.setColor(bgColor);
        builder.setColorized(!"system_stock".equals(fillMode));
        builder.setShowWhen(showTimestamp);
        if (!badgeText.isEmpty()) {
            builder.setSubText(urgent ? ("تنبيه عاجل · " + badgeText) : badgeText);
        }
        builder.setVisibility(
            "private".equals(lockMode)
                ? NotificationCompat.VISIBILITY_PRIVATE
                : NotificationCompat.VISIBILITY_PUBLIC
        );

        // Pre-Android 8 sound & vibration fallback
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            Uri soundUri = resolveSoundUri(context, style);
            builder.setSound(soundUri);
            long[] vib = resolveVibrationPattern(style);
            if (vib != null) {
                builder.setVibrate(vib);
            }
        }

        if ("inner_card".equals(fillMode)) {
            try {
                RemoteViews collapsed = new RemoteViews(context.getPackageName(), R.layout.giza_notif_collapsed);
                RemoteViews expanded = new RemoteViews(context.getPackageName(), R.layout.giza_notif_expanded);
                bindCustomRemoteViews(collapsed, style, title, body, urgent, false);
                bindCustomRemoteViews(expanded, style, title, body, urgent, true);
                builder.setCustomContentView(collapsed);
                builder.setCustomBigContentView(expanded);
                builder.setCustomHeadsUpContentView(collapsed);
                return;
            } catch (Exception e) {
                Log.w(TAG, "Custom RemoteViews fallback to standard style: " + e.getMessage());
            }
        }

        builder.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
        if (showLogo) {
            try {
                Bitmap largeIcon = BitmapFactory.decodeResource(context.getResources(), R.mipmap.ic_launcher);
                if (largeIcon != null) {
                    builder.setLargeIcon(largeIcon);
                }
            } catch (Exception ignored) {
            }
        }
    }
}
`;

  // 1. GizaPushListenerService.java — Always-On Closed-App Listener + Full Edge-to-Edge Colorized Alerts!
  const pushListenerServiceJava = `package ${PACKAGE_NAME};

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Lightweight, low-power native Android Foreground Service (remoteMessaging + stopWithTask=false).
 * 1. Keeps listening when the app is closed (Firestore announcements every 15s + updates every 15m).
 * 2. Renders TRUE edge-to-edge full-card colorized notifications via setColorized(true) + setColor(rgb)
 *    for BOTH the persistent service notification AND incoming alerts in full_card mode!
 */
public class GizaPushListenerService extends Service {
    private static final String TAG = "GizaPushListener";
    private static final String SERVICE_CHANNEL_ID = "giza_push_service_color_v2";
    private static final int SERVICE_NOTIFICATION_ID = 202699;
    public static final String ACTION_SHOW_FULL_COLOR_ALERT = "${PACKAGE_NAME}.ACTION_SHOW_FULL_COLOR_ALERT";
    public static final String ACTION_DISMISS_FULL_COLOR_ALERT = "${PACKAGE_NAME}.ACTION_DISMISS_FULL_COLOR_ALERT";
    public static final String EXTRA_TITLE = "giza_alert_title";
    public static final String EXTRA_BODY = "giza_alert_body";
    public static final String EXTRA_URGENT = "giza_alert_urgent";
    public static final String EXTRA_DOWNLOAD_URL = "giza_alert_download_url";
    public static final String EXTRA_DISMISS_ALERT = "giza_dismiss_alert";
    private static final AtomicInteger ALERT_ID_SEQ = new AtomicInteger(0);
    private ScheduledExecutorService scheduler;
    private long lastGithubCheckMs = 0L;

    public static void startSafely(Context context, boolean fromForeground) {
        if (context == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        if (!fromForeground && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isIgnoringBatteryOptimizations(context.getPackageName())) {
                return;
            }
        }
        try {
            Intent intent = new Intent(context.getApplicationContext(), GizaPushListenerService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context.getApplicationContext(), intent);
            } else {
                context.getApplicationContext().startService(intent);
            }
        } catch (Exception e) {
            Log.w(TAG, "Deferred starting push listener service: " + e.getMessage());
        }
    }

    public static boolean showFullColorAlert(
        Context context,
        String title,
        String body,
        boolean urgent,
        @Nullable String downloadUrl
    ) {
        if (context == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        try {
            Intent intent = new Intent(context.getApplicationContext(), GizaPushListenerService.class);
            intent.setAction(ACTION_SHOW_FULL_COLOR_ALERT);
            intent.putExtra(EXTRA_TITLE, title);
            intent.putExtra(EXTRA_BODY, body);
            intent.putExtra(EXTRA_URGENT, urgent);
            if (downloadUrl != null && !downloadUrl.isEmpty()) {
                intent.putExtra(EXTRA_DOWNLOAD_URL, downloadUrl);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context.getApplicationContext(), intent);
            } else {
                context.getApplicationContext().startService(intent);
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Could not route full-color alert via foreground service: " + e.getMessage());
            return false;
        }
    }

    public static void dismissFullColorAlert(Context context) {
        if (context == null) return;
        try {
            Intent intent = new Intent(context.getApplicationContext(), GizaPushListenerService.class);
            intent.setAction(ACTION_DISMISS_FULL_COLOR_ALERT);
            context.getApplicationContext().startService(intent);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureSilentServiceChannel();
        UpdateCheckWorker.ensureNotificationChannel(this);
        promoteToForeground();
        startPollingLoop();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureSilentServiceChannel();
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_SHOW_FULL_COLOR_ALERT.equals(action) && intent != null) {
            String title = intent.getStringExtra(EXTRA_TITLE);
            String body = intent.getStringExtra(EXTRA_BODY);
            boolean urgent = intent.getBooleanExtra(EXTRA_URGENT, false);
            String downloadUrl = intent.getStringExtra(EXTRA_DOWNLOAD_URL);
            promoteFullColorAlert(
                title != null ? title : "${APP_DISPLAY_NAME}",
                body != null ? body : "",
                urgent,
                downloadUrl
            );
        } else {
            promoteToForeground();
        }
        startPollingLoop();
        return START_STICKY;
    }

    private void ensureSilentServiceChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;
            // IMPORTANCE_LOW stays 100% silent & non-intrusive while allowing full edge-to-edge setColorized(true) on Android/Samsung One UI!
            NotificationChannel channel = new NotificationChannel(
                SERVICE_CHANNEL_ID,
                "خدمة استقبال إشعارات وحدة الجودة",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("قناة صامتة لضمان وصول الإشعارات حتى بعد إغلاق التطبيق مع تلوين كامل للبطاقة.");
            channel.setShowBadge(false);
            channel.enableVibration(false);
            channel.enableLights(false);
            channel.setSound(null, null);
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_SECRET);
            manager.createNotificationChannel(channel);
        }
    }

    private void startForegroundCompat(int notificationId, Notification notification) {
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(
                notificationId,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING
            );
        } else {
            startForeground(notificationId, notification);
        }
    }

    private void promoteFullColorAlert(String title, String body, boolean urgent, @Nullable String downloadUrl) {
        try {
            String activeChannelId = GizaNotificationStyleHelper.resolveChannelIdForCurrentPrefs(this);
            JSONObject style = GizaNotificationStyleHelper.loadStyleJson(this);
            int bgColor = GizaNotificationStyleHelper.getPrimaryBackgroundColor(style, urgent);
            boolean showTimestamp = style.optBoolean("showTimestamp", true);
            boolean showLogo = style.optBoolean("phoneShowLogo", true);
            String lockMode = style.optString("phoneLockScreenMode", "public");
            String badgeText = style.optString("phoneBadgeText", "وحدة ضمان الجودة").trim();

            int alertNotifId = 202690 + (ALERT_ID_SEQ.incrementAndGet() % 8);
            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }

            PendingIntent contentPending;
            if (ApkUpdateDownloader.isDirectApkDownloadUrl(downloadUrl)) {
                Intent downloadTrigger = new Intent(this, UpdateDownloadReceiver.class);
                downloadTrigger.setAction(UpdateDownloadReceiver.ACTION_START_APK_DOWNLOAD);
                downloadTrigger.putExtra(UpdateDownloadReceiver.EXTRA_DOWNLOAD_URL, downloadUrl);
                downloadTrigger.putExtra(UpdateDownloadReceiver.EXTRA_VERSION, title);
                contentPending = PendingIntent.getBroadcast(this, alertNotifId, downloadTrigger, pendingFlags);
            } else {
                Intent clickIntent = new Intent(this, MainActivity.class);
                clickIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                clickIntent.putExtra(EXTRA_DISMISS_ALERT, true);
                contentPending = PendingIntent.getActivity(this, alertNotifId, clickIntent, pendingFlags);
            }

            Intent dismissIntent = new Intent(this, GizaPushListenerService.class);
            dismissIntent.setAction(ACTION_DISMISS_FULL_COLOR_ALERT);
            PendingIntent dismissPending = PendingIntent.getService(this, alertNotifId + 50, dismissIntent, pendingFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, activeChannelId)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setColor(bgColor)
                .setColorized(true)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(urgent ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(
                    "private".equals(lockMode)
                        ? NotificationCompat.VISIBILITY_PRIVATE
                        : NotificationCompat.VISIBILITY_PUBLIC
                )
                .setShowWhen(showTimestamp)
                .setOnlyAlertOnce(false)
                .setContentIntent(contentPending)
                .addAction(0, "إخفاء التنبيه", dismissPending);

            if (!badgeText.isEmpty()) {
                builder.setSubText(urgent ? ("تنبيه عاجل · " + badgeText) : badgeText);
            }
            if (showLogo) {
                try {
                    Bitmap largeIcon = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
                    if (largeIcon != null) {
                        builder.setLargeIcon(largeIcon);
                    }
                } catch (Exception ignored) {
                }
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                builder.setSound(GizaNotificationStyleHelper.resolveSoundUri(this, style));
                long[] vib = GizaNotificationStyleHelper.resolveVibrationPattern(style);
                if (vib != null) builder.setVibrate(vib);
            }

            startForegroundCompat(alertNotifId, builder.build());
        } catch (Exception e) {
            Log.w(TAG, "Full-color alert foreground promotion failed: " + e.getMessage());
            promoteToForeground();
        }
    }

    private void promoteToForeground() {
        try {
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(
                this,
                SERVICE_NOTIFICATION_ID,
                openIntent,
                pendingFlags
            );

            String customServiceText = GizaNotificationStyleHelper.getServiceStatusText(this);
            boolean colorizeBar = GizaNotificationStyleHelper.shouldColorizeServiceBar(this);
            int bgColor = GizaNotificationStyleHelper.getPrimaryBackgroundColor(this, false);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, SERVICE_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setColor(bgColor)
                .setColorized(colorizeBar)
                .setContentTitle("${APP_DISPLAY_NAME}")
                .setContentText(customServiceText)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setVisibility(NotificationCompat.VISIBILITY_SECRET)
                .setOngoing(true)
                .setSilent(true)
                .setShowWhen(false)
                .setContentIntent(pendingIntent);

            startForegroundCompat(SERVICE_NOTIFICATION_ID, builder.build());
        } catch (Exception e) {
            Log.w(TAG, "Could not promote listener service to foreground: " + e.getMessage());
        }
    }

    private synchronized void startPollingLoop() {
        if (scheduler != null && !scheduler.isShutdown()) {
            return;
        }
        scheduler = Executors.newSingleThreadScheduledExecutor();
        scheduler.scheduleWithFixedDelay(() -> {
            try {
                // 1. Check Admin Announcements in Firestore every 15 seconds (fast closed-app alerts!)
                UpdateCheckWorker.checkFirestoreAdminAnnouncementsSafe(getApplicationContext());

                // 2. Check updates feed every 15 minutes (uses unlimited static CDN mirrors first)
                long now = System.currentTimeMillis();
                if (now - lastGithubCheckMs >= 900_000L) {
                    lastGithubCheckMs = now;
                    UpdateCheckWorker.checkGithubAppUpdateSafe(getApplicationContext());
                }
            } catch (Exception e) {
                Log.w(TAG, "Push listener cycle skipped: " + e.getMessage());
            }
        }, 5, 15, TimeUnit.SECONDS);
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // User swiped the app away or tapped "Close All" (إغلاق الكل): keep alarms armed & stay alive!
        UpdateAlarmReceiver.scheduleQuickAlarm(getApplicationContext(), 10_000L);
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        UpdateAlarmReceiver.scheduleQuickAlarm(getApplicationContext(), 15_000L);
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`;

  // 2. GizaFirebaseMessagingService.java — Instant 1-2s Push Receiver via Google Play Services (FCM)
  const fcmServiceJava = `package ${PACKAGE_NAME};

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class GizaFirebaseMessagingService extends FirebaseMessagingService {
    private static final String TAG = "GizaFCMService";
    public static final String UPDATES_TOPIC = "${FCM_TOPIC}";

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        try {
            FirebaseMessaging.getInstance().subscribeToTopic(UPDATES_TOPIC);
        } catch (Exception e) {
            Log.w(TAG, "Topic re-subscription deferred: " + e.getMessage());
        }
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        PowerManager.WakeLock wakeLock = null;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "giza:fcm_push");
                wakeLock.acquire(8000L);
            }

            UpdateCheckWorker.ensureNotificationChannel(this);
            Map<String, String> data = remoteMessage.getData();
            String msgType = data.get("type");

            // Case 1: Official Admin Broadcast Message (opens app directly)
            if ("admin_broadcast".equals(msgType)) {
                String title = data.get("title");
                String body = data.get("body");
                String annId = data.get("announcement_id");
                String priority = data.get("priority");
                if ((title == null || title.isEmpty()) && remoteMessage.getNotification() != null) {
                    title = remoteMessage.getNotification().getTitle();
                }
                if ((body == null || body.isEmpty()) && remoteMessage.getNotification() != null) {
                    body = remoteMessage.getNotification().getBody();
                }
                if (title == null || title.isEmpty()) {
                    title = "إشعار رسمي من وحدة الجودة";
                }
                if (body == null || body.isEmpty()) {
                    return;
                }
                String safeId = (annId != null && !annId.isEmpty())
                    ? annId
                    : String.valueOf(System.currentTimeMillis());
                if (UpdateCheckWorker.isAnnouncementAlreadySeen(this, safeId)) {
                    return;
                }
                UpdateCheckWorker.postAdminBroadcastNotification(
                    this,
                    safeId,
                    title,
                    body,
                    "urgent".equalsIgnoreCase(priority)
                );
                UpdateCheckWorker.markAnnouncementSeen(this, safeId);
                return;
            }

            // Case 2: App Update Push Notification (strict direct APK download only — NEVER open GitHub repo page)
            String latestVersion = data.get("version");
            String versionCodeStr = data.get("version_code");
            String tag = data.get("tag");
            String downloadUrl = data.get("download_url");

            if (!ApkUpdateDownloader.isDirectApkDownloadUrl(downloadUrl)) {
                Log.w(TAG, "Ignoring update push without a verified direct APK download URL.");
                return;
            }

            if (versionCodeStr != null && !versionCodeStr.isEmpty()) {
                try {
                    long incomingCode = Long.parseLong(versionCodeStr.trim());
                    PackageInfo pkgInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                    long currentCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                        ? pkgInfo.getLongVersionCode()
                        : pkgInfo.versionCode;
                    if (incomingCode > 0 && incomingCode <= currentCode) {
                        return;
                    }
                } catch (Exception ignored) {
                }
            }

            String title = null;
            String body = null;
            if (remoteMessage.getNotification() != null) {
                title = remoteMessage.getNotification().getTitle();
                body = remoteMessage.getNotification().getBody();
            }

            String cleanVersion = (latestVersion != null && !latestVersion.isEmpty())
                ? latestVersion
                : "جديد";
            if (title == null || title.isEmpty()) {
                title = "تحديث جديد متاح لتطبيق وحدة الجودة (v" + cleanVersion + ")";
            }
            if (body == null || body.isEmpty()) {
                body = "اضغط هنا لتحميل الإصدار المحدث وتثبيته مباشرةً فوق التطبيق بدون حذف بياناتك.";
            }

            UpdateCheckWorker.postCustomUpdateNotification(this, title, body, downloadUrl);
            if (tag != null && !tag.isEmpty()) {
                UpdateCheckWorker.markTagNotified(this, tag);
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed handling FCM message: " + e.getMessage());
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {
                }
            }
        }
    }
}
`;

  // 3. UpdateCheckWorker.java — Checks BOTH GitHub APK Updates AND Firestore Admin Announcements
  const workerJava = `package ${PACKAGE_NAME};

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import com.google.android.gms.tasks.Tasks;
import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GetTokenResult;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;

public class UpdateCheckWorker extends Worker {
    public static final String CHANNEL_ID = "giza_quality_updates_high_v2";
    public static final String PREFS_NAME = "giza_quality_updater_prefs";
    private static final String KEY_LAST_NOTIFIED_TAG = "last_notified_tag";
    private static final String KEY_SEEN_ANNOUNCEMENTS = "seen_announcement_ids_v1";
    private static final String KEY_CACHED_ID_TOKEN = "cached_firebase_id_token_v1";
    private static final String KEY_GITHUB_API_ETAG = "github_releases_etag_v1";
    private static final String KEY_GITHUB_API_BODY = "github_releases_body_v1";
    private static final String GITHUB_REPO = "${GITHUB_REPO}";
    private static final boolean IS_BETA_CHANNEL = ${IS_BETA ? 'true' : 'false'};
    private static final String FIREBASE_PROJECT_ID = "${FIREBASE_PROJECT_ID}";
    private static final String FIRESTORE_DATABASE_ID = "${FIRESTORE_DATABASE_ID}";
    public static final int NOTIFICATION_ID = 202601;
    private static final String TAG = "GizaUpdateWorker";

    public UpdateCheckWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    public static void ensureNotificationChannel(@NonNull Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager == null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "إشعارات وتحديثات وحدة الجودة",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("إشعارات فورية على شاشة القفل وعند إغلاق التطبيق للتحديثات ورسائل الإدارة.");
            channel.enableVibration(true);
            channel.enableLights(true);
            channel.setVibrationPattern(new long[]{0, 350, 180, 350});
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            channel.setShowBadge(true);
            manager.createNotificationChannel(channel);
        }
    }

    public static void markTagNotified(@NonNull Context context, @NonNull String tag) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_LAST_NOTIFIED_TAG, tag).apply();
    }

    public static void saveCachedIdToken(@NonNull Context context, @NonNull String token) {
        if (token.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_CACHED_ID_TOKEN, token).apply();
    }

    public static synchronized boolean isAnnouncementAlreadySeen(@NonNull Context context, @NonNull String id) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> seen = prefs.getStringSet(KEY_SEEN_ANNOUNCEMENTS, null);
        return seen != null && seen.contains(id);
    }

    public static synchronized void markAnnouncementSeen(@NonNull Context context, @NonNull String id) {
        if (id.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> existing = prefs.getStringSet(KEY_SEEN_ANNOUNCEMENTS, null);
        Set<String> updated = existing != null ? new HashSet<>(existing) : new HashSet<>();
        updated.add(id);
        prefs.edit().putStringSet(KEY_SEEN_ANNOUNCEMENTS, updated).apply();
    }

    public static synchronized void markAnnouncementsSeenBatch(@NonNull Context context, @NonNull JSONArray ids) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> existing = prefs.getStringSet(KEY_SEEN_ANNOUNCEMENTS, null);
        Set<String> updated = existing != null ? new HashSet<>(existing) : new HashSet<>();
        for (int i = 0; i < ids.length(); i++) {
            String id = ids.optString(i, "").trim();
            if (!id.isEmpty()) {
                updated.add(id);
            }
        }
        prefs.edit().putStringSet(KEY_SEEN_ANNOUNCEMENTS, updated).apply();
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        try {
            runAllBackgroundChecks(context);
            return Result.success();
        } catch (Exception e) {
            Log.w(TAG, "Background check failed, will retry later: " + e.getMessage());
            return Result.retry();
        }
    }

    public static void runAllBackgroundChecks(@NonNull Context context) {
        ensureNotificationChannel(context);
        UpdateAlarmReceiver.scheduleNextAlarm(context);
        checkGithubAppUpdateSafe(context);
        checkFirestoreAdminAnnouncementsSafe(context);
    }

    public static void checkGithubAppUpdateSafe(@NonNull Context context) {
        try {
            checkGithubAppUpdate(context);
        } catch (Exception e) {
            Log.w(TAG, "GitHub update check skipped: " + e.getMessage());
        }
    }

    public static void checkFirestoreAdminAnnouncementsSafe(@NonNull Context context) {
        try {
            checkFirestoreAdminAnnouncements(context);
        } catch (Exception e) {
            Log.w(TAG, "Firestore announcements check skipped: " + e.getMessage());
        }
    }

    private static void checkGithubAppUpdate(@NonNull Context context) throws Exception {
        JSONObject release = fetchLatestRelease(context);
        if (release == null) return;

        String tag = release.optString("tag_name", release.optString("name", "")).trim();
        if (tag.isEmpty()) return;

        String latestVersion = tag.replaceFirst("(?i)^(?:beta-)?v?", "");
        long latestCode = parseBuildCodeFromTag(latestVersion);

        PackageInfo pkgInfo = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
        long currentCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? pkgInfo.getLongVersionCode()
            : pkgInfo.versionCode;
        String currentVersion = pkgInfo.versionName != null ? pkgInfo.versionName : "1.0.0";

        boolean hasNewer = (latestCode > 0 && latestCode > currentCode)
            || compareSemver(latestVersion, currentVersion) > 0;
        if (!hasNewer) return;

        String downloadUrl = extractApkDownloadUrl(release);
        if (downloadUrl.isEmpty()) return;

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String lastNotified = prefs.getString(KEY_LAST_NOTIFIED_TAG, "");
        if (tag.equals(lastNotified)) return;

        String title = IS_BETA_CHANNEL
            ? ("تحديث بروفا جديد لتطبيق وحدة الجودة (v" + latestVersion + ")")
            : ("تحديث جديد متاح لتطبيق وحدة الجودة (v" + latestVersion + ")");
        String body = IS_BETA_CHANNEL
            ? "اضغط هنا لتحميل تحديث نسخة البروفا (التجريبية) وتثبيته مباشرةً فوق نسخة البروفا."
            : "اضغط هنا لتحميل الإصدار المحدث وتثبيته مباشرةً فوق التطبيق بدون حذف بياناتك.";
        postCustomUpdateNotification(context, title, body, downloadUrl);
        markTagNotified(context, tag);
    }

    private static String resolveFreshFirebaseIdToken(@NonNull Context context, boolean forceRefresh) {
        try {
            if (FirebaseApp.getApps(context).isEmpty()) {
                FirebaseApp.initializeApp(context);
            }
            FirebaseUser currentUser = FirebaseAuth.getInstance().getCurrentUser();
            if (currentUser != null) {
                GetTokenResult tokenResult = Tasks.await(
                    currentUser.getIdToken(forceRefresh),
                    10,
                    TimeUnit.SECONDS
                );
                if (tokenResult != null && tokenResult.getToken() != null && !tokenResult.getToken().isEmpty()) {
                    saveCachedIdToken(context, tokenResult.getToken());
                    return tokenResult.getToken();
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Native FirebaseAuth token refresh fallback: " + e.getMessage());
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getString(KEY_CACHED_ID_TOKEN, "");
    }

    private static void checkFirestoreAdminAnnouncements(@NonNull Context context) throws Exception {
        String idToken = resolveFreshFirebaseIdToken(context, false);
        if (idToken == null || idToken.isEmpty()) {
            return;
        }

        String queryUrl = "https://firestore.googleapis.com/v1/projects/"
            + FIREBASE_PROJECT_ID
            + "/databases/"
            + FIRESTORE_DATABASE_ID
            + "/documents:runQuery";

        String announcementsCollection = IS_BETA_CHANNEL ? "beta_announcements" : "announcements";
        String payload = "{\\"structuredQuery\\":{"
            + "\\"from\\":[{\\"collectionId\\":\\"" + announcementsCollection + "\\"}],"
            + "\\"where\\":{\\"fieldFilter\\":{\\"field\\":{\\"fieldPath\\":\\"audience\\"},\\"op\\":\\"EQUAL\\",\\"value\\":{\\"stringValue\\":\\"all\\"}}},"
            + "\\"limit\\":15"
            + "}}";

        String responseText = httpPostJson(queryUrl, payload, idToken);
        if (responseText == null || responseText.isEmpty()) {
            // Token may have expired while app stayed closed for >1h; retry once with forced refresh
            String refreshedToken = resolveFreshFirebaseIdToken(context, true);
            if (refreshedToken != null && !refreshedToken.isEmpty() && !refreshedToken.equals(idToken)) {
                responseText = httpPostJson(queryUrl, payload, refreshedToken);
            }
        }
        if (responseText == null || responseText.isEmpty()) {
            return;
        }

        JSONArray rows = new JSONArray(responseText);
        String newestId = "";
        String newestTimestamp = "";
        String newestTitle = "";
        String newestBody = "";
        boolean newestUrgent = false;

        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null || !row.has("document")) continue;
            JSONObject doc = row.optJSONObject("document");
            if (doc == null) continue;

            String fullName = doc.optString("name", "");
            int slashIdx = fullName.lastIndexOf('/');
            String docId = slashIdx >= 0 ? fullName.substring(slashIdx + 1) : fullName;
            if (docId.isEmpty()) continue;

            JSONObject fields = doc.optJSONObject("fields");
            if (fields == null) continue;

            JSONObject activeField = fields.optJSONObject("active");
            if (activeField != null && !activeField.optBoolean("booleanValue", true)) {
                continue;
            }

            String title = extractStringField(fields, "title");
            String body = extractStringField(fields, "body");
            if (title.isEmpty() || body.isEmpty()) continue;

            String priority = extractStringField(fields, "priority");
            String ts = extractTimestampField(fields, "createdAt");
            if (ts.isEmpty()) {
                ts = doc.optString("createTime", "");
            }

            if (newestId.isEmpty() || ts.compareTo(newestTimestamp) > 0) {
                newestId = docId;
                newestTimestamp = ts;
                newestTitle = title;
                newestBody = body;
                newestUrgent = "urgent".equalsIgnoreCase(priority);
            }
        }

        if (newestId.isEmpty()) return;
        if (isAnnouncementAlreadySeen(context, newestId)) return;

        postAdminBroadcastNotification(context, newestId, newestTitle, newestBody, newestUrgent);
        markAnnouncementSeen(context, newestId);
    }

    private static String extractStringField(JSONObject fields, String key) {
        JSONObject obj = fields.optJSONObject(key);
        return obj != null ? obj.optString("stringValue", "").trim() : "";
    }

    private static String extractTimestampField(JSONObject fields, String key) {
        JSONObject obj = fields.optJSONObject(key);
        return obj != null ? obj.optString("timestampValue", "").trim() : "";
    }

    private static boolean isBetaRelease(JSONObject release) {
        String tag = release.optString("tag_name", release.optString("name", "")).trim().toLowerCase();
        return release.optBoolean("prerelease", false) || tag.startsWith("beta-");
    }

    private static boolean isTrustedDirectApkUrl(String url) {
        return ApkUpdateDownloader.isDirectApkDownloadUrl(url);
    }

    private static JSONObject fetchLatestFromStaticManifest(String manifestUrl) {
        try {
            String raw = httpGet(manifestUrl, "application/json");
            if (raw == null || raw.trim().isEmpty()) return null;
            JSONObject root = new JSONObject(raw);
            JSONObject channelObj = root.optJSONObject(IS_BETA_CHANNEL ? "beta" : "production");
            if (channelObj == null) return null;

            JSONObject selected = null;
            JSONObject latest = channelObj.optJSONObject("latest");
            if (latest != null && isTrustedDirectApkUrl(latest.optString("apkDownloadUrl", ""))) {
                selected = latest;
            }
            if (selected == null) {
                JSONArray history = channelObj.optJSONArray("history");
                if (history != null) {
                    for (int i = 0; i < history.length(); i++) {
                        JSONObject item = history.optJSONObject(i);
                        if (item != null && isTrustedDirectApkUrl(item.optString("apkDownloadUrl", ""))) {
                            selected = item;
                            break;
                        }
                    }
                }
            }
            if (selected == null) return null;
            String tag = selected.optString("tag", "").trim();
            if (tag.isEmpty()) return null;

            JSONObject normalized = new JSONObject();
            normalized.put("tag_name", tag);
            normalized.put("apkDownloadUrl", selected.optString("apkDownloadUrl", "").trim());
            return normalized;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static JSONObject fetchLatestRelease(@NonNull Context context) throws Exception {
        // Tier 1 & Tier 2: Zero-rate-limit global static CDN manifests
        String[] manifestUrls = new String[] {
            "https://raw.githubusercontent.com/" + GITHUB_REPO + "/updates-feed/updates-manifest.json",
            "https://cdn.jsdelivr.net/gh/" + GITHUB_REPO + "@updates-feed/updates-manifest.json"
        };
        for (String url : manifestUrls) {
            JSONObject fromManifest = fetchLatestFromStaticManifest(url);
            if (fromManifest != null) {
                return fromManifest;
            }
        }

        // Tier 3: GitHub Releases API fallback with conditional ETag (304 costs 0 rate-limit quota)
        String listJson = httpGetWithEtag(
            context,
            "https://api.github.com/repos/" + GITHUB_REPO + "/releases?per_page=15"
        );
        if (listJson != null) {
            JSONArray arr = new JSONArray(listJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                if (!item.optBoolean("draft", false) && isBetaRelease(item) == IS_BETA_CHANNEL) {
                    return item;
                }
            }
        }
        return null;
    }

    private static String httpGet(String urlStr, String acceptHeader) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", acceptHeader);
            conn.setRequestProperty("User-Agent", "GizaQualityApp-Android");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            int code = conn.getResponseCode();
            if (code != 200) return null;
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            reader.close();
            return sb.toString();
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String httpGetWithEtag(@NonNull Context context, String urlStr) {
        HttpURLConnection conn = null;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String cachedEtag = prefs.getString(KEY_GITHUB_API_ETAG, "");
            String cachedBody = prefs.getString(KEY_GITHUB_API_BODY, "");

            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/vnd.github+json");
            conn.setRequestProperty("User-Agent", "GizaQualityApp-Android");
            if (!cachedEtag.isEmpty()) {
                conn.setRequestProperty("If-None-Match", cachedEtag);
            }
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);

            int code = conn.getResponseCode();
            if (code == 304 && !cachedBody.isEmpty()) {
                return cachedBody;
            }
            if (code != 200) {
                return cachedBody.isEmpty() ? null : cachedBody;
            }

            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            reader.close();
            String body = sb.toString();
            String newEtag = conn.getHeaderField("ETag");
            SharedPreferences.Editor editor = prefs.edit().putString(KEY_GITHUB_API_BODY, body);
            if (newEtag != null && !newEtag.trim().isEmpty()) {
                editor.putString(KEY_GITHUB_API_ETAG, newEtag.trim());
            }
            editor.apply();
            return body;
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String httpPostJson(String urlStr, String jsonBody, String bearerToken) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("Authorization", "Bearer " + bearerToken);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);

            byte[] outBytes = jsonBody.getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(outBytes);
            }

            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) return null;

            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            reader.close();
            return sb.toString();
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String extractApkDownloadUrl(JSONObject release) {
        String directApk = release.optString("apkDownloadUrl", "").trim();
        if (isTrustedDirectApkUrl(directApk)) {
            return directApk;
        }
        JSONArray assets = release.optJSONArray("assets");
        String fallbackApk = "";
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) continue;
                String name = asset.optString("name", "").toLowerCase();
                if (name.endsWith(".apk")) {
                    String url = asset.optString("browser_download_url", "").trim();
                    if (!isTrustedDirectApkUrl(url)) continue;
                    boolean isBetaAsset = name.contains("beta");
                    if (IS_BETA_CHANNEL == isBetaAsset) {
                        return url;
                    }
                    if (fallbackApk.isEmpty()) {
                        fallbackApk = url;
                    }
                }
            }
        }
        // Strictly return direct .apk asset URL only — NEVER fall back to GitHub HTML release page
        return fallbackApk;
    }

    private static long parseBuildCodeFromTag(String version) {
        try {
            String[] parts = version.split("\\\\.");
            if (parts.length >= 3) {
                return Long.parseLong(parts[2].replaceAll("[^0-9]", ""));
            }
        } catch (Exception ignored) {
        }
        return 0;
    }

    private static int compareSemver(String a, String b) {
        String[] pa = a.split("\\\\.");
        String[] pb = b.split("\\\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int va = i < pa.length ? parseIntSafe(pa[i]) : 0;
            int vb = i < pb.length ? parseIntSafe(pb[i]) : 0;
            if (va != vb) return Integer.compare(va, vb);
        }
        return 0;
    }

    private static int parseIntSafe(String s) {
        try {
            return Integer.parseInt(s.replaceAll("[^0-9]", ""));
        } catch (Exception e) {
            return 0;
        }
    }

    public static void postCustomUpdateNotification(
        @NonNull Context context,
        @NonNull String title,
        @NonNull String body,
        @NonNull String downloadUrl
    ) {
        if (!ApkUpdateDownloader.isDirectApkDownloadUrl(downloadUrl)) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        ensureNotificationChannel(context);
        if ("full_card".equals(GizaNotificationStyleHelper.getPhoneColorFillMode(context))) {
            if (GizaPushListenerService.showFullColorAlert(context, title, body, false, downloadUrl)) {
                return;
            }
        }

        String activeChannelId = GizaNotificationStyleHelper.resolveChannelIdForCurrentPrefs(context);

        // Route tap directly to UpdateDownloadReceiver -> Android DownloadManager + Package Installer (ZERO browser / ZERO GitHub page!)
        Intent downloadIntent = new Intent(context, UpdateDownloadReceiver.class);
        downloadIntent.setAction(UpdateDownloadReceiver.ACTION_START_APK_DOWNLOAD);
        downloadIntent.putExtra(UpdateDownloadReceiver.EXTRA_DOWNLOAD_URL, downloadUrl);
        downloadIntent.putExtra(UpdateDownloadReceiver.EXTRA_VERSION, title);

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent downloadPendingIntent = PendingIntent.getBroadcast(
            context,
            NOTIFICATION_ID,
            downloadIntent,
            pendingFlags
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, activeChannelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(downloadPendingIntent)
            .addAction(0, "تحميل وتثبيت التحديث الآن", downloadPendingIntent);

        GizaNotificationStyleHelper.applyStyledNotification(context, builder, title, body, false);
        NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
    }

    public static void postAdminBroadcastNotification(
        @NonNull Context context,
        @NonNull String announcementId,
        @NonNull String title,
        @NonNull String body,
        boolean urgent
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        ensureNotificationChannel(context);
        String displayTitle = urgent ? ("تنبيه عاجل: " + title) : title;

        // Full-Card Edge-to-Edge Colorized Mode (colors 100% of the entire Android/Samsung notification pill!)
        if ("full_card".equals(GizaNotificationStyleHelper.getPhoneColorFillMode(context))) {
            if (GizaPushListenerService.showFullColorAlert(context, displayTitle, body, urgent, null)) {
                return;
            }
        }

        String activeChannelId = GizaNotificationStyleHelper.resolveChannelIdForCurrentPrefs(context);

        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int notifId = 202700 + Math.abs(announcementId.hashCode() % 900);

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPendingIntent = PendingIntent.getActivity(
            context,
            notifId,
            openAppIntent,
            pendingFlags
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, activeChannelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(displayTitle)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(urgent ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(openPendingIntent);

        GizaNotificationStyleHelper.applyStyledNotification(context, builder, displayTitle, body, urgent);
        NotificationManagerCompat.from(context).notify(notifId, builder.build());
    }
}
`;

  // 4. UpdateAlarmReceiver.java — Self-healing Alarm Receiver (restarts PushListenerService + checks directly)
  const alarmReceiverJava = `package ${PACKAGE_NAME};

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.NonNull;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class UpdateAlarmReceiver extends BroadcastReceiver {
    private static final String TAG = "GizaAlarmReceiver";
    private static final int ALARM_REQUEST_CODE = 202655;
    private static final long CHECK_INTERVAL_MS = 2L * 60L * 1000L;
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        final Context appContext = context.getApplicationContext();
        final PendingResult pendingResult = goAsync();

        // Keep persistent closed-app listener alive whenever battery is unrestricted
        GizaPushListenerService.startSafely(appContext, false);

        EXECUTOR.execute(() -> {
            PowerManager.WakeLock wakeLock = null;
            try {
                PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "giza:closed_app_check");
                    wakeLock.acquire(20000L);
                }
                UpdateCheckWorker.runAllBackgroundChecks(appContext);
            } catch (Exception e) {
                Log.w(TAG, "Direct closed-app check error: " + e.getMessage());
                scheduleNextAlarm(appContext);
            } finally {
                if (wakeLock != null && wakeLock.isHeld()) {
                    try {
                        wakeLock.release();
                    } catch (Exception ignored) {
                    }
                }
                try {
                    pendingResult.finish();
                } catch (Exception ignored) {
                }
            }
        });
    }

    public static void scheduleNextAlarm(@NonNull Context context) {
        scheduleQuickAlarm(context, CHECK_INTERVAL_MS);
    }

    public static void scheduleQuickAlarm(@NonNull Context context, long delayMs) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        Intent intent = new Intent(context.getApplicationContext(), UpdateAlarmReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context.getApplicationContext(),
            ALARM_REQUEST_CODE,
            intent,
            flags
        );

        long triggerAtMillis = System.currentTimeMillis() + Math.max(5_000L, delayMs);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        triggerAtMillis,
                        pendingIntent
                    );
                } else {
                    alarmManager.setAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        triggerAtMillis,
                        pendingIntent
                    );
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAtMillis,
                    pendingIntent
                );
            } else {
                alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            }
        } catch (SecurityException se) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAtMillis,
                    pendingIntent
                );
            } else {
                alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            }
        }
    }
}
`;

  // 5. BootUpdateReceiver.java — Re-arms closed-app listener & survives device reboot
  const receiverJava = `package ${PACKAGE_NAME};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.OutOfQuotaPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import java.util.concurrent.TimeUnit;

public class BootUpdateReceiver extends BroadcastReceiver {
    private static final String PERIODIC_WORK_NAME = "giza_quality_periodic_update_check";
    private static final String IMMEDIATE_WORK_NAME = "giza_quality_immediate_update_check";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        UpdateCheckWorker.ensureNotificationChannel(context);
        GizaPushListenerService.startSafely(context, false);
        scheduleBackgroundUpdateWorker(context, true);
    }

    public static void scheduleBackgroundUpdateWorker(@NonNull Context context, boolean runImmediate) {
        UpdateAlarmReceiver.scheduleNextAlarm(context);

        Constraints constraints = new Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build();

        PeriodicWorkRequest periodicRequest = new PeriodicWorkRequest.Builder(
            UpdateCheckWorker.class,
            15,
            TimeUnit.MINUTES
        )
            .setConstraints(constraints)
            .build();

        WorkManager workManager = WorkManager.getInstance(context.getApplicationContext());
        workManager.enqueueUniquePeriodicWork(
            PERIODIC_WORK_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            periodicRequest
        );

        if (runImmediate) {
            OneTimeWorkRequest immediate = new OneTimeWorkRequest.Builder(UpdateCheckWorker.class)
                .setConstraints(constraints)
                .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                .build();
            workManager.enqueueUniqueWork(
                IMMEDIATE_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                immediate
            );
        }
    }
}
`;

  // 6. MainActivity.java — Starts GizaPushListenerService on launch, subscribes to FCM, re-arms alarms onStop
  const mainActivityJava = `package ${PACKAGE_NAME};

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "GizaMainActivity";
    private static final int REQ_POST_NOTIFICATIONS = 4012;
    private static final int REQ_PICK_RINGTONE = 4025;
    private static final String KEY_ASKED_BATTERY_OPT = "asked_battery_optimization_v1";
    private volatile boolean fcmSubscribed = false;
    private TextToSpeech arabicTts = null;
    private volatile boolean ttsReady = false;
    private volatile String pendingTtsText = null;
    private WebView printWebViewRef = null;
    private Ringtone activePreviewRingtone = null;

    public class GizaNativeNotificationsBridge {
        @JavascriptInterface
        public boolean downloadAndInstallApk(String downloadUrl, String versionLabel) {
            return ApkUpdateDownloader.startDirectApkDownload(
                MainActivity.this,
                downloadUrl,
                versionLabel
            );
        }

        @JavascriptInterface
        public void notifyAdminMessage(String id, String title, String body) {
            if (title == null || body == null) return;
            String safeId = (id != null && !id.isEmpty()) ? id : String.valueOf(System.currentTimeMillis());
            if (UpdateCheckWorker.isAnnouncementAlreadySeen(MainActivity.this, safeId)) {
                return;
            }
            UpdateCheckWorker.postAdminBroadcastNotification(
                MainActivity.this,
                safeId,
                title.trim(),
                body.trim(),
                false
            );
            UpdateCheckWorker.markAnnouncementSeen(MainActivity.this, safeId);
        }

        @JavascriptInterface
        public void syncAuthAndSeen(String idToken, String seenIdsJson) {
            if (idToken != null && !idToken.trim().isEmpty()) {
                UpdateCheckWorker.saveCachedIdToken(MainActivity.this, idToken.trim());
            }
            if (seenIdsJson != null && !seenIdsJson.trim().isEmpty()) {
                try {
                    JSONArray arr = new JSONArray(seenIdsJson);
                    UpdateCheckWorker.markAnnouncementsSeenBatch(MainActivity.this, arr);
                } catch (Exception ignored) {
                }
            }
            // Start persistent closed-app push listener & arm exact alarms right after sign-in sync
            GizaPushListenerService.startSafely(MainActivity.this, true);
            UpdateAlarmReceiver.scheduleNextAlarm(MainActivity.this);
        }

        @JavascriptInterface
        public String getClosedAppStatus() {
            JSONObject obj = new JSONObject();
            try {
                boolean notifGranted = true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    notifGranted = ContextCompat.checkSelfPermission(
                        MainActivity.this,
                        Manifest.permission.POST_NOTIFICATIONS
                    ) == PackageManager.PERMISSION_GRANTED;
                }

                boolean batteryUnrestricted = true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                    batteryUnrestricted = pm == null || pm.isIgnoringBatteryOptimizations(getPackageName());
                }

                boolean exactAlarmGranted = true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    AlarmManager am = (AlarmManager) getSystemService(ALARM_SERVICE);
                    exactAlarmGranted = am == null || am.canScheduleExactAlarms();
                }

                obj.put("notificationsGranted", notifGranted);
                obj.put("batteryUnrestricted", batteryUnrestricted);
                obj.put("exactAlarmGranted", exactAlarmGranted);
                obj.put("fcmSubscribed", fcmSubscribed);
            } catch (Exception ignored) {
            }
            return obj.toString();
        }

        @JavascriptInterface
        public void requestClosedAppPermissions() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_POST_NOTIFICATIONS
                    );
                    return;
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                    if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                        try {
                            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                            intent.setData(Uri.parse("package:" + getPackageName()));
                            startActivity(intent);
                            return;
                        } catch (Exception ignored) {
                        }
                    }
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    AlarmManager am = (AlarmManager) getSystemService(ALARM_SERVICE);
                    if (am != null && !am.canScheduleExactAlarms()) {
                        try {
                            Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                            intent.setData(Uri.parse("package:" + getPackageName()));
                            startActivity(intent);
                            return;
                        } catch (Exception ignored) {
                        }
                    }
                }

                try {
                    Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void syncNotificationStyle(String prefsJson) {
            if (prefsJson == null || prefsJson.trim().isEmpty()) return;
            GizaNotificationStyleHelper.saveStyleJson(MainActivity.this, prefsJson);
            // Refresh persistent foreground service notification immediately so custom status/color reflects right away
            GizaPushListenerService.startSafely(MainActivity.this, true);
        }

        @JavascriptInterface
        public void sendTestNativeNotification(String title, String body, boolean urgent) {
            final String safeTitle = (title != null && !title.trim().isEmpty())
                ? title.trim()
                : "تجربة إشعار وحدة ضمان الجودة";
            final String safeBody = (body != null && !body.trim().isEmpty())
                ? body.trim()
                : "هكذا ستظهر إشعارات التطبيق على شريط الهاتف وشاشة القفل بالتصميم والنغمة المختارة.";
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_POST_NOTIFICATIONS
                    );
                    return;
                }
                UpdateCheckWorker.postAdminBroadcastNotification(
                    MainActivity.this,
                    "test_" + System.currentTimeMillis(),
                    safeTitle,
                    safeBody,
                    urgent
                );
            });
        }

        @JavascriptInterface
        public void openNativeRingtonePicker() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
                    intent.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_NOTIFICATION);
                    intent.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "اختر نغمة إشعارات وحدة الجودة");
                    intent.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, true);
                    intent.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
                    String currentUri = GizaNotificationStyleHelper.loadStyleJson(MainActivity.this)
                        .optString("nativeRingtoneUri", "");
                    if (!currentUri.isEmpty()) {
                        intent.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(currentUri));
                    } else {
                        intent.putExtra(
                            RingtoneManager.EXTRA_RINGTONE_EXISTING_URI,
                            Settings.System.DEFAULT_NOTIFICATION_URI
                        );
                    }
                    startActivityForResult(intent, REQ_PICK_RINGTONE);
                } catch (Exception e) {
                    Log.w(TAG, "Ringtone picker unavailable: " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void openNativeNotificationSettings() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        String channelId = GizaNotificationStyleHelper.resolveChannelIdForCurrentPrefs(MainActivity.this);
                        Intent intent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                        intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                        intent.putExtra(Settings.EXTRA_CHANNEL_ID, channelId);
                        startActivity(intent);
                        return;
                    }
                } catch (Exception ignored) {
                }
                try {
                    Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public String importCustomRingtoneAudio(String dataUrl, String displayName) {
            try {
                if (dataUrl == null || !dataUrl.contains(",")) return "";
                int commaIdx = dataUrl.indexOf(',');
                String header = dataUrl.substring(0, commaIdx).toLowerCase(Locale.US);
                String base64 = dataUrl.substring(commaIdx + 1);
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (bytes == null || bytes.length == 0 || bytes.length > 650_000) return "";

                String mime = "audio/mpeg";
                String ext = ".mp3";
                if (header.contains("audio/wav")) {
                    mime = "audio/wav";
                    ext = ".wav";
                } else if (header.contains("audio/ogg")) {
                    mime = "audio/ogg";
                    ext = ".ogg";
                } else if (header.contains("audio/mp4") || header.contains("audio/x-m4a") || header.contains("audio/aac")) {
                    mime = "audio/mp4";
                    ext = ".m4a";
                }

                String cleanName = (displayName != null ? displayName.trim() : "giza_tone")
                    .replaceAll("[^a-zA-Z0-9_-]", "_");
                if (cleanName.isEmpty()) cleanName = "giza_custom_tone";
                String fileName = "giza_" + cleanName + "_" + (System.currentTimeMillis() % 100000) + ext;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Audio.Media.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Audio.Media.TITLE, displayName != null && !displayName.trim().isEmpty() ? displayName.trim() : cleanName);
                    values.put(MediaStore.Audio.Media.MIME_TYPE, mime);
                    values.put(MediaStore.Audio.Media.IS_NOTIFICATION, 1);
                    values.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_NOTIFICATIONS + "/GizaQuality");
                    values.put(MediaStore.Audio.Media.IS_PENDING, 1);

                    Uri collection = MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    Uri savedUri = resolver.insert(collection, values);
                    if (savedUri == null) return "";
                    try (OutputStream out = resolver.openOutputStream(savedUri)) {
                        if (out == null) return "";
                        out.write(bytes);
                        out.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Audio.Media.IS_PENDING, 0);
                    resolver.update(savedUri, values, null, null);
                    GizaNotificationStyleHelper.saveNativeRingtone(
                        MainActivity.this,
                        savedUri.toString(),
                        displayName != null && !displayName.trim().isEmpty() ? displayName.trim() : "نغمة مخصصة"
                    );
                    return savedUri.toString();
                }
            } catch (Exception e) {
                Log.w(TAG, "Custom audio MediaStore import failed: " + e.getMessage());
            }
            return "";
        }

        @JavascriptInterface
        public void previewNativeRingtone(String ringtoneId, String nativeUriStr) {
            runOnUiThread(() -> {
                try {
                    if (activePreviewRingtone != null && activePreviewRingtone.isPlaying()) {
                        activePreviewRingtone.stop();
                    }
                    Uri uri = GizaNotificationStyleHelper.resolveSoundUriById(
                        MainActivity.this,
                        ringtoneId != null ? ringtoneId : "emerald_chime",
                        nativeUriStr
                    );
                    if (uri == null) return;
                    Ringtone rt = RingtoneManager.getRingtone(MainActivity.this, uri);
                    if (rt != null) {
                        activePreviewRingtone = rt;
                        rt.play();
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Native ringtone preview failed: " + e.getMessage());
                }
            });
        }
    }

    public class GizaNativeToolsBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public String saveFileBase64(String fileName, String mimeType, String base64Data) {
            JSONObject result = new JSONObject();
            try {
                if (base64Data == null || base64Data.isEmpty()) {
                    result.put("ok", false);
                    result.put("error", "Empty file payload");
                    return result.toString();
                }
                if (base64Data.length() > 16_000_000) {
                    result.put("ok", false);
                    result.put("error", "File payload exceeds maximum allowed size");
                    return result.toString();
                }

                String rawName = (fileName != null && !fileName.trim().isEmpty())
                    ? fileName.trim()
                    : ("giza-report-" + System.currentTimeMillis() + ".bin");
                // Strip any path separators to prevent path traversal
                String safeName = rawName.replace("/", "_").replace("\\\\", "_").replace("..", "_");
                String safeMime = (mimeType != null && !mimeType.trim().isEmpty())
                    ? mimeType.trim()
                    : "application/octet-stream";

                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                Uri savedUri = null;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/GizaQuality");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    savedUri = resolver.insert(collection, values);
                    if (savedUri == null) {
                        throw new Exception("MediaStore insert returned null");
                    }
                    try (OutputStream out = resolver.openOutputStream(savedUri)) {
                        if (out == null) throw new Exception("Unable to open output stream");
                        out.write(bytes);
                        out.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    resolver.update(savedUri, values, null, null);
                } else {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null || (!dir.exists() && !dir.mkdirs())) {
                        dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    }
                    if (dir == null) {
                        dir = getFilesDir();
                    }
                    File outFile = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    savedUri = Uri.fromFile(outFile);
                }

                final Uri finalUri = savedUri;
                final String displaySavedName = safeName;
                final String finalMime = safeMime;
                runOnUiThread(() -> {
                    Toast.makeText(
                        MainActivity.this,
                        "تم حفظ الملف في التنزيلات (Downloads/GizaQuality): " + displaySavedName,
                        Toast.LENGTH_LONG
                    ).show();
                    if (finalUri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        try {
                            Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                            viewIntent.setDataAndType(finalUri, finalMime);
                            viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(Intent.createChooser(viewIntent, "فتح الملف"));
                        } catch (Exception ignored) {
                            // File is safely saved in Downloads even if no external viewer is installed
                        }
                    }
                });

                result.put("ok", true);
                result.put("fileName", safeName);
            } catch (Exception e) {
                Log.e(TAG, "Failed to save file: " + e.getMessage());
                try {
                    result.put("ok", false);
                    result.put("error", e.getMessage());
                } catch (Exception ignored) {
                }
            }
            return result.toString();
        }

        @JavascriptInterface
        public void printHtmlAsPdf(String htmlContent, String jobName) {
            if (htmlContent == null || htmlContent.trim().isEmpty()) return;
            final String safeJob = (jobName != null && !jobName.trim().isEmpty())
                ? jobName.trim()
                : "تقرير وحدة ضمان الجودة - معهد الجيزة";
            runOnUiThread(() -> {
                try {
                    WebView printView = new WebView(MainActivity.this);
                    printView.getSettings().setJavaScriptEnabled(false);
                    printView.getSettings().setAllowFileAccess(false);
                    printView.getSettings().setAllowContentAccess(false);
                    printView.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            try {
                                PrintManager printManager = (PrintManager) getSystemService(PRINT_SERVICE);
                                if (printManager != null) {
                                    PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJob);
                                    printManager.print(safeJob, adapter, new PrintAttributes.Builder().build());
                                }
                            } catch (Exception e) {
                                Log.e(TAG, "Android PrintManager failed: " + e.getMessage());
                            }
                        }
                    });
                    printWebViewRef = printView;
                    printView.loadDataWithBaseURL(null, htmlContent, "text/html", "UTF-8", null);
                } catch (Exception e) {
                    Log.e(TAG, "printHtmlAsPdf error: " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void speakArabic(String text) {
            if (text == null || text.trim().isEmpty()) return;
            String clean = text.trim();
            if (clean.length() > 3500) {
                clean = clean.substring(0, 3500);
            }
            final String finalText = clean;
            runOnUiThread(() -> {
                initArabicTts();
                if (ttsReady && arabicTts != null) {
                    arabicTts.speak(finalText, TextToSpeech.QUEUE_FLUSH, null, "giza_tts_" + System.currentTimeMillis());
                } else {
                    pendingTtsText = finalText;
                }
            });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            pendingTtsText = null;
            runOnUiThread(() -> {
                if (arabicTts != null) {
                    try {
                        arabicTts.stop();
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }

    private void initArabicTts() {
        if (arabicTts != null) return;
        try {
            arabicTts = new TextToSpeech(this, status -> {
                if (status == TextToSpeech.SUCCESS && arabicTts != null) {
                    int res = arabicTts.setLanguage(new Locale("ar", "EG"));
                    if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                        res = arabicTts.setLanguage(new Locale("ar"));
                    }
                    if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                        arabicTts.setLanguage(Locale.getDefault());
                    }
                    arabicTts.setSpeechRate(0.96f);
                    arabicTts.setPitch(0.97f);
                    ttsReady = true;
                    String queued = pendingTtsText;
                    pendingTtsText = null;
                    if (queued != null && !queued.trim().isEmpty()) {
                        arabicTts.speak(queued, TextToSpeech.QUEUE_FLUSH, null, "giza_tts_" + System.currentTimeMillis());
                    }
                }
            });
        } catch (Exception e) {
            Log.w(TAG, "Arabic TTS init failed: " + e.getMessage());
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        initArabicTts();

        try {
            if (FirebaseApp.getApps(this).isEmpty()) {
                FirebaseApp.initializeApp(this);
            }
        } catch (Exception e) {
            Log.w(TAG, "FirebaseApp init deferred: " + e.getMessage());
        }

        // Enforce GPU hardware acceleration on the Capacitor WebView for fluid 60/120fps scrolling
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.addJavascriptInterface(new GizaNativeNotificationsBridge(), "GizaNativeNotifications");
            webView.addJavascriptInterface(new GizaNativeToolsBridge(), "GizaNativeTools");
            WebSettings settings = webView.getSettings();
            if (settings != null) {
                settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            }
        }

        // Keep WebView cleanly below the Android status bar & above navigation bar
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(0xFF064E3B);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        UpdateCheckWorker.ensureNotificationChannel(this);
        subscribeToInstantUpdatePush();
        handleUpdateNotificationIntent(getIntent());

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            } else {
                GizaPushListenerService.startSafely(this, true);
                promptBatteryExemptionOnce();
            }
        } else {
            GizaPushListenerService.startSafely(this, true);
            promptBatteryExemptionOnce();
        }

        BootUpdateReceiver.scheduleBackgroundUpdateWorker(this, false);
    }

    @Override
    public void onResume() {
        super.onResume();
        GizaPushListenerService.startSafely(this, true);
        if (!fcmSubscribed) {
            subscribeToInstantUpdatePush();
        }
        ApkUpdateDownloader.resumePendingInstallIfAllowed(this);
    }

    @Override
    public void onStop() {
        super.onStop();
        UpdateAlarmReceiver.scheduleNextAlarm(this);
    }

    @Override
    public void onDestroy() {
        if (arabicTts != null) {
            try {
                arabicTts.stop();
                arabicTts.shutdown();
            } catch (Exception ignored) {
            }
            arabicTts = null;
            ttsReady = false;
        }
        if (activePreviewRingtone != null) {
            try {
                if (activePreviewRingtone.isPlaying()) {
                    activePreviewRingtone.stop();
                }
            } catch (Exception ignored) {
            }
            activePreviewRingtone = null;
        }
        printWebViewRef = null;
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleUpdateNotificationIntent(intent);
    }

    private void subscribeToInstantUpdatePush() {
        try {
            FirebaseMessaging messaging = FirebaseMessaging.getInstance();
            messaging.setAutoInitEnabled(true);
            messaging
                .subscribeToTopic(GizaFirebaseMessagingService.UPDATES_TOPIC)
                .addOnCompleteListener(task -> {
                    if (task.isSuccessful()) {
                        fcmSubscribed = true;
                        Log.i(TAG, "Subscribed to FCM instant updates topic.");
                    } else {
                        Log.w(TAG, "FCM topic subscription pending retry.");
                    }
                });
        } catch (Exception e) {
            Log.w(TAG, "FCM initialization skipped: " + e.getMessage());
        }
    }

    private void handleUpdateNotificationIntent(Intent intent) {
        if (intent == null) return;
        if (intent.getBooleanExtra(GizaPushListenerService.EXTRA_DISMISS_ALERT, false)) {
            intent.removeExtra(GizaPushListenerService.EXTRA_DISMISS_ALERT);
            GizaPushListenerService.dismissFullColorAlert(this);
        }
        Bundle extras = intent.getExtras();
        if (extras == null) return;
        String downloadUrl = extras.getString("download_url", "");
        String version = extras.getString("version", "");
        if (ApkUpdateDownloader.isDirectApkDownloadUrl(downloadUrl)) {
            intent.removeExtra("download_url");
            ApkUpdateDownloader.startDirectApkDownload(this, downloadUrl, version);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PICK_RINGTONE && resultCode == Activity.RESULT_OK && data != null) {
            try {
                Uri pickedUri = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
                JSONObject detail = new JSONObject();
                if (pickedUri == null) {
                    detail.put("silent", true);
                    detail.put("uri", "");
                    detail.put("title", "صامت");
                } else {
                    String uriStr = pickedUri.toString();
                    String title = "نغمة من الهاتف";
                    try {
                        Ringtone ringtone = RingtoneManager.getRingtone(this, pickedUri);
                        if (ringtone != null) {
                            String rtTitle = ringtone.getTitle(this);
                            if (rtTitle != null && !rtTitle.trim().isEmpty()) {
                                title = rtTitle.trim();
                            }
                        }
                    } catch (Exception ignored) {
                    }
                    GizaNotificationStyleHelper.saveNativeRingtone(this, uriStr, title);
                    detail.put("silent", false);
                    detail.put("uri", uriStr);
                    detail.put("title", title);
                }
                if (this.bridge != null && this.bridge.getWebView() != null) {
                    final String js = "window.dispatchEvent(new CustomEvent('giza-native-ringtone-picked', { detail: "
                        + detail.toString() + " }));";
                    this.bridge.getWebView().post(() ->
                        this.bridge.getWebView().evaluateJavascript(js, null)
                    );
                }
            } catch (Exception e) {
                Log.w(TAG, "Failed handling picked ringtone: " + e.getMessage());
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_POST_NOTIFICATIONS) {
            GizaPushListenerService.startSafely(this, true);
            subscribeToInstantUpdatePush();
            promptBatteryExemptionOnce();
            UpdateAlarmReceiver.scheduleNextAlarm(this);
        }
    }

    private void promptBatteryExemptionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null && pm.isIgnoringBatteryOptimizations(getPackageName())) {
                return;
            }
            SharedPreferences prefs = getSharedPreferences(UpdateCheckWorker.PREFS_NAME, MODE_PRIVATE);
            if (prefs.getBoolean(KEY_ASKED_BATTERY_OPT, false)) {
                return;
            }
            prefs.edit().putBoolean(KEY_ASKED_BATTERY_OPT, true).apply();
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + getPackageName()));
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }
}
`;

  // 7. ApkUpdateDownloader.java — Direct background APK DownloadManager + FileProvider Auto-Installer (ZERO browser / ZERO GitHub page exposure)
  const apkDownloaderJava = `package ${PACKAGE_NAME};

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

public final class ApkUpdateDownloader {
    private static final String TAG = "GizaApkDownloader";
    private static final String DIRECT_APK_PREFIX = "https://github.com/${GITHUB_REPO}/releases/download/";
    private static final String FILE_PROVIDER_AUTHORITY = "${APPLICATION_ID}.updateprovider";
    private static final String PREFS_NAME = "giza_apk_updater_prefs";
    private static final String KEY_PENDING_DOWNLOAD_ID = "pending_download_id";
    private static final String KEY_PENDING_APK_PATH = "pending_apk_path";
    private static final String KEY_WAITING_INSTALL_PERM = "waiting_install_perm";
    private static final long MIN_VALID_APK_BYTES = 100_000L;

    private ApkUpdateDownloader() {}

    public static boolean isDirectApkDownloadUrl(@Nullable String rawUrl) {
        if (rawUrl == null) return false;
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty() || trimmed.contains(" ") || trimmed.contains("..")) {
            return false;
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (!lower.startsWith(DIRECT_APK_PREFIX.toLowerCase(Locale.ROOT))) {
            return false;
        }
        try {
            Uri uri = Uri.parse(trimmed);
            if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
            String host = uri.getHost();
            if (host == null || !"github.com".equalsIgnoreCase(host)) return false;
            String path = uri.getPath();
            if (path == null) return false;
            String lowerPath = path.toLowerCase(Locale.ROOT);
            if (!lowerPath.endsWith(".apk")) return false;
            if (lowerPath.contains("/releases/tag/") || lowerPath.endsWith("/releases/latest")) {
                return false;
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static boolean isTrustedRedirectUrl(@Nullable String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(rawUrl.trim());
            if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
            String host = uri.getHost();
            if (host == null) return false;
            String lowerHost = host.toLowerCase(Locale.ROOT);
            return "github.com".equals(lowerHost)
                || "objects.githubusercontent.com".equals(lowerHost)
                || "release-assets.githubusercontent.com".equals(lowerHost)
                || "github-releases.githubusercontent.com".equals(lowerHost)
                || lowerHost.endsWith(".githubusercontent.com");
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void showToast(@NonNull Context context, @NonNull String message) {
        final Context appCtx = context.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                Toast.makeText(appCtx, message, Toast.LENGTH_LONG).show();
            } catch (Exception ignored) {
            }
        });
    }

    private static void cleanupOldApks(@Nullable File downloadsDir) {
        if (downloadsDir == null || !downloadsDir.exists()) return;
        File[] existing = downloadsDir.listFiles();
        if (existing == null) return;
        for (File f : existing) {
            if (f != null && f.isFile() && f.getName().toLowerCase(Locale.ROOT).endsWith(".apk")) {
                try {
                    f.delete();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private static String extractSafeApkFileName(@NonNull String cleanUrl, @Nullable String versionLabel) {
        String candidate = "";
        try {
            Uri uri = Uri.parse(cleanUrl);
            String last = uri != null ? uri.getLastPathSegment() : null;
            if (last != null && last.toLowerCase(Locale.ROOT).endsWith(".apk")) {
                candidate = last;
            }
        } catch (Exception ignored) {
        }
        if (candidate.isEmpty()) {
            String safeVer = versionLabel != null
                ? versionLabel.replaceAll("[^a-zA-Z0-9._-]", "")
                : String.valueOf(System.currentTimeMillis());
            candidate = "giza-quality-update-" + (safeVer.isEmpty() ? "latest" : safeVer) + ".apk";
        }
        candidate = candidate.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!candidate.toLowerCase(Locale.ROOT).endsWith(".apk")) {
            candidate = candidate + ".apk";
        }
        return candidate;
    }

    public static boolean startDirectApkDownload(
        @NonNull Context context,
        @Nullable String rawUrl,
        @Nullable String versionLabel
    ) {
        if (!isDirectApkDownloadUrl(rawUrl)) {
            Log.w(TAG, "Blocked non-APK or untrusted update download URL.");
            showToast(context, "رابط التحديث غير جاهز بعد. يرجى المحاولة بعد قليل.");
            return false;
        }

        final Context appCtx = context.getApplicationContext();
        final String cleanUrl = rawUrl.trim();
        final String fileName = extractSafeApkFileName(cleanUrl, versionLabel);
        final File downloadsDir = appCtx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (downloadsDir == null) {
            showToast(context, "تعذر تجهيز مجلد التنزيل على الهاتف.");
            return false;
        }
        if (!downloadsDir.exists()) {
            downloadsDir.mkdirs();
        }
        cleanupOldApks(downloadsDir);
        final File targetFile = new File(downloadsDir, fileName);

        try {
            DownloadManager dm = (DownloadManager) appCtx.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(cleanUrl));
                req.setTitle("تحديث ${APP_DISPLAY_NAME}");
                req.setDescription("جارٍ تنزيل الإصدار المحدث مباشرةً — سيفتح التثبيت تلقائياً");
                req.setMimeType("application/vnd.android.package-archive");
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setAllowedOverMetered(true);
                req.setAllowedOverRoaming(true);
                req.setDestinationInExternalFilesDir(appCtx, Environment.DIRECTORY_DOWNLOADS, fileName);

                long downloadId = dm.enqueue(req);
                SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit()
                    .putLong(KEY_PENDING_DOWNLOAD_ID, downloadId)
                    .putString(KEY_PENDING_APK_PATH, targetFile.getAbsolutePath())
                    .putBoolean(KEY_WAITING_INSTALL_PERM, false)
                    .apply();

                showToast(appCtx, "جارٍ تحميل التحديث الآن... ستظهر نافذة التثبيت تلقائياً فور انتهاء التنزيل.");
                return true;
            }
        } catch (Exception e) {
            Log.w(TAG, "DownloadManager unavailable, falling back to direct native stream: " + e.getMessage());
        }

        // Fallback: direct native HTTPS stream download (still ZERO browser / ZERO GitHub page exposure)
        showToast(appCtx, "جارٍ تحميل التحديث مباشرةً...");
        new Thread(() -> downloadViaHttpAndInstall(appCtx, cleanUrl, targetFile)).start();
        return true;
    }

    private static void downloadViaHttpAndInstall(
        @NonNull Context appCtx,
        @NonNull String startUrl,
        @NonNull File targetFile
    ) {
        HttpURLConnection conn = null;
        try {
            String currentUrl = startUrl;
            for (int redirects = 0; redirects < 6; redirects++) {
                boolean allowed = (redirects == 0)
                    ? isDirectApkDownloadUrl(currentUrl)
                    : isTrustedRedirectUrl(currentUrl);
                if (!allowed) {
                    showToast(appCtx, "تم حظر رابط تحويل غير موثوق أثناء تحميل التحديث.");
                    return;
                }
                URL url = new URL(currentUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setRequestMethod("GET");
                conn.setRequestProperty("User-Agent", "GizaQualityUpdater-Android");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(45000);

                int code = conn.getResponseCode();
                if (code >= 300 && code < 400) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.trim().isEmpty()) {
                        showToast(appCtx, "تعذر إكمال تحميل التحديث حالياً.");
                        return;
                    }
                    currentUrl = location.trim();
                    continue;
                }
                if (code != 200) {
                    showToast(appCtx, "ملف التحديث غير متاح حالياً (رمز " + code + ").");
                    return;
                }

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(targetFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                    }
                    out.flush();
                }

                if (isValidApkBinary(targetFile)) {
                    launchApkInstaller(appCtx, targetFile);
                } else {
                    targetFile.delete();
                    showToast(appCtx, "ملف التحديث غير مكتمل. يرجى إعادة المحاولة.");
                }
                return;
            }
        } catch (Exception e) {
            Log.e(TAG, "Direct HTTP APK download failed: " + e.getMessage());
            showToast(appCtx, "تعذر تحميل التحديث. تأكد من استقرار الإنترنت ثم أعد المحاولة.");
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static boolean isValidApkBinary(@Nullable File file) {
        if (file == null || !file.exists() || !file.isFile() || file.length() < MIN_VALID_APK_BYTES) {
            return false;
        }
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] header = new byte[4];
            int count = fis.read(header);
            // APK files are ZIP archives starting with PK (0x50 0x4B 0x03 0x04)
            return count == 4 && header[0] == 0x50 && header[1] == 0x4B;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void handleDownloadComplete(@NonNull Context context, long completedId) {
        if (completedId <= 0) return;
        Context appCtx = context.getApplicationContext();
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long pendingId = prefs.getLong(KEY_PENDING_DOWNLOAD_ID, -1L);
        if (pendingId <= 0 || pendingId != completedId) {
            return;
        }

        String apkPath = prefs.getString(KEY_PENDING_APK_PATH, "");
        prefs.edit().remove(KEY_PENDING_DOWNLOAD_ID).apply();

        try {
            DownloadManager dm = (DownloadManager) appCtx.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                DownloadManager.Query query = new DownloadManager.Query().setFilterById(completedId);
                try (Cursor cursor = dm.query(query)) {
                    if (cursor != null && cursor.moveToFirst()) {
                        int statusCol = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                        if (statusCol >= 0) {
                            int status = cursor.getInt(statusCol);
                            if (status != DownloadManager.STATUS_SUCCESSFUL) {
                                showToast(appCtx, "تعذر إكمال تحميل التحديث. حاول مجدداً عند استقرار الإنترنت.");
                                return;
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Download status check skipped: " + e.getMessage());
        }

        if (apkPath == null || apkPath.trim().isEmpty()) {
            return;
        }
        File apkFile = new File(apkPath);
        if (!isValidApkBinary(apkFile)) {
            try {
                apkFile.delete();
            } catch (Exception ignored) {
            }
            showToast(appCtx, "ملف التحديث غير مكتمل. يرجى إعادة المحاولة.");
            return;
        }

        launchApkInstaller(appCtx, apkFile);
    }

    public static void launchApkInstaller(@NonNull Context context, @NonNull File apkFile) {
        Context appCtx = context.getApplicationContext();
        if (!isValidApkBinary(apkFile)) {
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!appCtx.getPackageManager().canRequestPackageInstalls()) {
                SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit()
                    .putString(KEY_PENDING_APK_PATH, apkFile.getAbsolutePath())
                    .putBoolean(KEY_WAITING_INSTALL_PERM, true)
                    .apply();
                showToast(appCtx, "فعّل خيار «السماح من هذا المصدر» لتثبيت التحديث تلقائياً.");
                try {
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + appCtx.getPackageName())
                    );
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    appCtx.startActivity(permIntent);
                } catch (Exception e) {
                    Log.w(TAG, "Could not open unknown app sources settings: " + e.getMessage());
                }
                return;
            }
        }

        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_WAITING_INSTALL_PERM, false).apply();

        try {
            Uri contentUri = FileProvider.getUriForFile(appCtx, FILE_PROVIDER_AUTHORITY, apkFile);
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            appCtx.startActivity(installIntent);
        } catch (Exception e) {
            Log.e(TAG, "Failed launching native APK installer: " + e.getMessage());
            showToast(appCtx, "تم تنزيل التحديث بنجاح. افتحه من شريط التنزيلات لإكمال التثبيت.");
        }
    }

    public static void resumePendingInstallIfAllowed(@NonNull Context context) {
        Context appCtx = context.getApplicationContext();
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_WAITING_INSTALL_PERM, false)) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !appCtx.getPackageManager().canRequestPackageInstalls()) {
            return;
        }
        String apkPath = prefs.getString(KEY_PENDING_APK_PATH, "");
        prefs.edit().putBoolean(KEY_WAITING_INSTALL_PERM, false).apply();
        if (apkPath != null && !apkPath.trim().isEmpty()) {
            File apkFile = new File(apkPath);
            if (isValidApkBinary(apkFile)) {
                launchApkInstaller(appCtx, apkFile);
            }
        }
    }
}
`;

  // 8. UpdateDownloadReceiver.java — Handles notification tap directly to start silent APK download (NO browser!)
  const updateDownloadReceiverJava = `package ${PACKAGE_NAME};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationManagerCompat;

public class UpdateDownloadReceiver extends BroadcastReceiver {
    public static final String ACTION_START_APK_DOWNLOAD = "${PACKAGE_NAME}.ACTION_START_APK_DOWNLOAD";
    public static final String EXTRA_DOWNLOAD_URL = "giza_update_download_url";
    public static final String EXTRA_VERSION = "giza_update_version";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (!ACTION_START_APK_DOWNLOAD.equals(intent.getAction())) return;

        try {
            NotificationManagerCompat.from(context).cancel(UpdateCheckWorker.NOTIFICATION_ID);
            GizaPushListenerService.dismissFullColorAlert(context);
        } catch (Exception ignored) {
        }

        String downloadUrl = intent.getStringExtra(EXTRA_DOWNLOAD_URL);
        String version = intent.getStringExtra(EXTRA_VERSION);
        ApkUpdateDownloader.startDirectApkDownload(context, downloadUrl, version);
    }
}
`;

  // 9. ApkDownloadCompleteReceiver.java — Auto-launches Android Package Installer the second APK finishes downloading
  const downloadCompleteReceiverJava = `package ${PACKAGE_NAME};

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ApkDownloadCompleteReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
        long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
        if (completedId > 0) {
            ApkUpdateDownloader.handleDownloadComplete(context, completedId);
        }
    }
}
`;

  fs.writeFileSync(path.join(PACKAGE_DIR, 'GizaNotificationStyleHelper.java'), styleHelperJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'GizaPushListenerService.java'), pushListenerServiceJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'GizaFirebaseMessagingService.java'), fcmServiceJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateCheckWorker.java'), workerJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateAlarmReceiver.java'), alarmReceiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'BootUpdateReceiver.java'), receiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'ApkUpdateDownloader.java'), apkDownloaderJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateDownloadReceiver.java'), updateDownloadReceiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'ApkDownloadCompleteReceiver.java'), downloadCompleteReceiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'MainActivity.java'), mainActivityJava, 'utf8');
  console.log('Generated GizaNotificationStyleHelper + GizaPushListenerService + Direct APK Updater + FCM + Firestore closed-app notification classes.');
}

function writeUpdateFileProviderPaths() {
  const xmlDir = path.join('android', 'app', 'src', 'main', 'res', 'xml');
  fs.mkdirSync(xmlDir, { recursive: true });
  const xmlContent = `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <external-files-path name="apk_updates" path="Download/" />
</paths>
`;
  fs.writeFileSync(path.join(xmlDir, 'giza_update_paths.xml'), xmlContent, 'utf8');
  console.log('Wrote android/app/src/main/res/xml/giza_update_paths.xml for native APK installation.');
}

updateAndroidManifest();
updateGradleFiles();
updateStringsAndColorsXml();
updateStylesXml();
writeUpdateFileProviderPaths();
writeNativeWavRingtones();
writeNativeNotificationLayoutsAndDrawables();
writeNativeNotificationClasses();
