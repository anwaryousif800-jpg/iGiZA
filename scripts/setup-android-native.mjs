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

  // Register GizaPushListenerService (survives "Close All"), FCM Messaging Service, and receivers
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

function writeNativeNotificationClasses() {
  fs.mkdirSync(PACKAGE_DIR, { recursive: true });

  // 1. GizaPushListenerService.java — Always-On Closed-App Listener (Survives Samsung "Close All" / Swipe Away!)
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
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Lightweight, low-power native Android Foreground Service (remoteMessaging + stopWithTask=false).
 * Stays alive even when the user presses "Close All" (إغلاق الكل) on Samsung One UI / Xiaomi / Oppo,
 * checking Firestore /announcements every 15 seconds and GitHub Releases every 3 minutes —
 * delivering loud lock-screen notifications with ZERO Firebase private key or external backend required.
 */
public class GizaPushListenerService extends Service {
    private static final String TAG = "GizaPushListener";
    private static final String SERVICE_CHANNEL_ID = "giza_push_service_silent_v1";
    private static final int SERVICE_NOTIFICATION_ID = 202699;
    private ScheduledExecutorService scheduler;
    private long lastGithubCheckMs = 0L;

    public static void startSafely(Context context, boolean fromForeground) {
        if (context == null) return;
        // Require notification permission on Android 13+ before starting foreground service
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        // From background (Android 12+), only start foreground service if battery optimization is ignored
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
        promoteToForeground();
        startPollingLoop();
        return START_STICKY;
    }

    private void ensureSilentServiceChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;
            NotificationChannel channel = new NotificationChannel(
                SERVICE_CHANNEL_ID,
                "خدمة استقبال إشعارات وحدة الجودة",
                NotificationManager.IMPORTANCE_MIN
            );
            channel.setDescription("قناة صامتة لضمان وصول الإشعارات حتى بعد إغلاق التطبيق.");
            channel.setShowBadge(false);
            channel.enableVibration(false);
            channel.enableLights(false);
            channel.setSound(null, null);
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_SECRET);
            manager.createNotificationChannel(channel);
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

            Notification notification = new NotificationCompat.Builder(this, SERVICE_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("${APP_DISPLAY_NAME}")
                .setContentText("استقبال الإشعارات الفورية مفعّل")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setVisibility(NotificationCompat.VISIBILITY_SECRET)
                .setOngoing(true)
                .setSilent(true)
                .setShowWhen(false)
                .setContentIntent(pendingIntent)
                .build();

            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(
                    SERVICE_NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING
                );
            } else {
                startForeground(SERVICE_NOTIFICATION_ID, notification);
            }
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

                // 2. Check GitHub Releases for new APK updates every 3 minutes
                long now = System.currentTimeMillis();
                if (now - lastGithubCheckMs >= 180_000L) {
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
    private static final String ALLOWED_URL_PREFIX = "https://github.com/${GITHUB_REPO}/";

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

            // Case 2: App Update Push Notification (opens APK download directly)
            String latestVersion = data.get("version");
            String versionCodeStr = data.get("version_code");
            String tag = data.get("tag");
            String downloadUrl = data.get("download_url");

            if (downloadUrl == null || !downloadUrl.startsWith(ALLOWED_URL_PREFIX)) {
                downloadUrl = "https://github.com/${GITHUB_REPO}/releases/latest";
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
    private static final String GITHUB_REPO = "${GITHUB_REPO}";
    private static final boolean IS_BETA_CHANNEL = ${IS_BETA ? 'true' : 'false'};
    private static final String FIREBASE_PROJECT_ID = "${FIREBASE_PROJECT_ID}";
    private static final String FIRESTORE_DATABASE_ID = "${FIRESTORE_DATABASE_ID}";
    private static final int NOTIFICATION_ID = 202601;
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
        JSONObject release = fetchLatestRelease();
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

    private static JSONObject fetchLatestRelease() throws Exception {
        if (IS_BETA_CHANNEL) {
            String listJson = httpGet("https://api.github.com/repos/" + GITHUB_REPO + "/releases?per_page=15");
            if (listJson != null) {
                JSONArray arr = new JSONArray(listJson);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject item = arr.getJSONObject(i);
                    if (!item.optBoolean("draft", false) && isBetaRelease(item)) {
                        return item;
                    }
                }
            }
            return null;
        }

        String latestJson = httpGet("https://api.github.com/repos/" + GITHUB_REPO + "/releases/latest");
        if (latestJson != null) {
            JSONObject latestObj = new JSONObject(latestJson);
            if (!latestObj.optBoolean("draft", false) && !isBetaRelease(latestObj)) {
                return latestObj;
            }
        }
        String listJson = httpGet("https://api.github.com/repos/" + GITHUB_REPO + "/releases?per_page=15");
        if (listJson != null) {
            JSONArray arr = new JSONArray(listJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                if (!item.optBoolean("draft", false) && !isBetaRelease(item)) {
                    return item;
                }
            }
        }
        return null;
    }

    private static String httpGet(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/vnd.github+json");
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
        JSONArray assets = release.optJSONArray("assets");
        String fallbackApk = "";
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) continue;
                String name = asset.optString("name", "").toLowerCase();
                if (name.endsWith(".apk")) {
                    String url = asset.optString("browser_download_url", "");
                    if (url.isEmpty()) continue;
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
        if (!fallbackApk.isEmpty()) return fallbackApk;
        return release.optString("html_url", "");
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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        ensureNotificationChannel(context);

        Intent downloadIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(downloadUrl));
        downloadIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent downloadPendingIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID,
            downloadIntent,
            pendingFlags
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(downloadPendingIntent)
            .addAction(0, "تحميل التحديث الآن", downloadPendingIntent);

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

        String displayTitle = urgent ? ("تنبيه عاجل: " + title) : title;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(displayTitle)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(urgent ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(openPendingIntent);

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
import android.app.AlarmManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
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
    private static final String KEY_ASKED_BATTERY_OPT = "asked_battery_optimization_v1";
    private static final String ALLOWED_URL_PREFIX = "https://github.com/${GITHUB_REPO}/";
    private volatile boolean fcmSubscribed = false;
    private TextToSpeech arabicTts = null;
    private volatile boolean ttsReady = false;
    private volatile String pendingTtsText = null;
    private WebView printWebViewRef = null;

    public class GizaNativeNotificationsBridge {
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
                    printView.getSettings().setAllowFileAccess(true);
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
                    printView.loadDataWithBaseURL("file:///android_asset/public/", htmlContent, "text/html", "UTF-8", null);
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
        Bundle extras = intent.getExtras();
        if (extras == null) return;
        String downloadUrl = extras.getString("download_url", "");
        if (downloadUrl != null && downloadUrl.startsWith(ALLOWED_URL_PREFIX)) {
            intent.removeExtra("download_url");
            try {
                Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(downloadUrl));
                browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(browserIntent);
            } catch (Exception e) {
                Log.w(TAG, "Could not launch update download URL: " + e.getMessage());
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

  fs.writeFileSync(path.join(PACKAGE_DIR, 'GizaPushListenerService.java'), pushListenerServiceJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'GizaFirebaseMessagingService.java'), fcmServiceJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateCheckWorker.java'), workerJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateAlarmReceiver.java'), alarmReceiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'BootUpdateReceiver.java'), receiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'MainActivity.java'), mainActivityJava, 'utf8');
  console.log('Generated GizaPushListenerService (survives Close All) + FCM + Firestore closed-app notification classes.');
}

updateAndroidManifest();
updateGradleFiles();
updateStringsAndColorsXml();
updateStylesXml();
writeNativeNotificationClasses();
