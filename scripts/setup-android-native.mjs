/**
 * Configures the generated Capacitor Android project with:
 * 1. Official microphone, notification (Android 13+), wake-lock, boot-completed & battery-exemption permissions.
 * 2. INSTANT Closed-App Push Notifications via Firebase Cloud Messaging (FCM):
 *    - Subscribes every device automatically to FCM topic "giza_quality_updates"
 *    - Receives high-priority push messages via Google Play Services in 1-2 seconds
 *      EVEN WHEN THE APP IS COMPLETELY CLOSED, SWIPED AWAY, OR SCREEN LOCKED
 *    - Opens the APK download URL in 1 tap when the user taps the notification
 * 3. Backup Background Safety Net (AlarmManager + WorkManager + BootUpdateReceiver)
 *    in case FCM secret is not yet configured.
 * 4. Reliable Google Sign-In setup (rgcfaIncludeGoogle=true + fallback default_web_client_id).
 * 5. Hardware-accelerated WebView & proper status bar insets (Android 15/16 safe).
 */
import fs from 'node:fs';
import path from 'node:path';

const PACKAGE_NAME = 'edu.giza.quality.assistant';
const PACKAGE_DIR = path.join('android', 'app', 'src', 'main', 'java', ...PACKAGE_NAME.split('.'));
const GITHUB_REPO = (process.env.VITE_GITHUB_REPO || 'anwaryousif800-jpg/IGIZA').trim();
const VERSION_CODE = process.env.VERSION_CODE || '1';
const VERSION_NAME = process.env.VERSION_NAME || '1.0.1';
const FCM_TOPIC = 'giza_quality_updates';

function readFirebaseConfig() {
  try {
    return JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
  } catch {
    return {};
  }
}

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

  // Register FCM Messaging Service, default notification channel/icon/color, and backup receivers
  if (!xml.includes('GizaFirebaseMessagingService')) {
    const fcmAndReceiversXml = `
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
    xml = xml.replace('</application>', fcmAndReceiversXml);
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Updated AndroidManifest.xml with FCM instant push service, audio, notification & hardware acceleration.');
}

function updateGradleFiles() {
  const gradlePath = path.join('android', 'app', 'build.gradle');
  if (fs.existsSync(gradlePath)) {
    let gradle = fs.readFileSync(gradlePath, 'utf8');
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${VERSION_CODE}`);
    gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${VERSION_NAME}"`);

    const depsToAdd = [];
    if (!gradle.includes('androidx.work:work-runtime')) {
      depsToAdd.push('    implementation "androidx.work:work-runtime:2.9.1"');
      depsToAdd.push('    implementation "androidx.core:core:1.13.1"');
    }
    if (!gradle.includes('firebase-messaging')) {
      depsToAdd.push('    implementation platform("com.google.firebase:firebase-bom:33.5.1")');
      depsToAdd.push('    implementation "com.google.firebase:firebase-messaging"');
    }

    if (depsToAdd.length > 0) {
      gradle = gradle.replace(/dependencies\s*\{/, `dependencies {\n${depsToAdd.join('\n')}`);
    }

    fs.writeFileSync(gradlePath, gradle, 'utf8');
    console.log(`Updated android/app/build.gradle (v${VERSION_NAME}, code ${VERSION_CODE}, FCM + WorkManager).`);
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

  // Ensure @color/giza_emerald exists for FCM default notification accent color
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

  const fbConfig = readFirebaseConfig();
  const webClientId = typeof fbConfig.oAuthClientId === 'string' ? fbConfig.oAuthClientId.trim() : '';
  const hasGoogleServicesJson = fs.existsSync(path.join('android', 'app', 'google-services.json'));

  if (!hasGoogleServicesJson && webClientId) {
    let xml = fs.readFileSync(stringsPath, 'utf8');
    if (!xml.includes('default_web_client_id')) {
      xml = xml.replace(
        '</resources>',
        `    <string name="default_web_client_id" translatable="false">${webClientId}</string>\n</resources>`
      );
      fs.writeFileSync(stringsPath, xml, 'utf8');
      console.log('Injected fallback default_web_client_id into strings.xml.');
    }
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

  // 1. GizaFirebaseMessagingService.java — Instant 1-2s Push Receiver via Google Play Services (works even when app is completely closed)
  const fcmServiceJava = `package ${PACKAGE_NAME};

import android.content.pm.PackageInfo;
import android.os.Build;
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
        try {
            UpdateCheckWorker.ensureNotificationChannel(this);
            Map<String, String> data = remoteMessage.getData();
            String msgType = data.get("type");

            // Case 1: Official Admin Broadcast Message (opens app directly)
            if ("admin_broadcast".equals(msgType)) {
                String title = data.get("title");
                String body = data.get("body");
                String annId = data.get("announcement_id");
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
                UpdateCheckWorker.postAdminBroadcastNotification(
                    this,
                    annId != null ? annId : String.valueOf(System.currentTimeMillis()),
                    title,
                    body
                );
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

            // Skip notification if this phone is already running this or a newer version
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
        }
    }
}
`;

  // 2. UpdateCheckWorker.java — Notification Channel, Shared Notification Builder & Backup Polling Worker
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

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

public class UpdateCheckWorker extends Worker {
    public static final String CHANNEL_ID = "giza_quality_updates_high_v2";
    private static final String PREFS_NAME = "giza_quality_updater_prefs";
    private static final String KEY_LAST_NOTIFIED_TAG = "last_notified_tag";
    private static final String GITHUB_REPO = "${GITHUB_REPO}";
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
                "تحديثات تطبيق وحدة الجودة",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("إشعارات فورية على شاشة القفل وعند إغلاق التطبيق عند توفر إصدار محدث.");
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

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        try {
            ensureNotificationChannel(context);
            UpdateAlarmReceiver.scheduleNextAlarm(context);

            JSONObject release = fetchLatestRelease();
            if (release == null) {
                return Result.success();
            }

            String tag = release.optString("tag_name", release.optString("name", "")).trim();
            if (tag.isEmpty()) {
                return Result.success();
            }

            String latestVersion = tag.startsWith("v") || tag.startsWith("V") ? tag.substring(1) : tag;
            long latestCode = parseBuildCodeFromTag(latestVersion);

            PackageInfo pkgInfo = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            long currentCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pkgInfo.getLongVersionCode()
                : pkgInfo.versionCode;
            String currentVersion = pkgInfo.versionName != null ? pkgInfo.versionName : "1.0.0";

            boolean hasNewer = (latestCode > 0 && latestCode > currentCode)
                || compareSemver(latestVersion, currentVersion) > 0;

            if (!hasNewer) {
                return Result.success();
            }

            String downloadUrl = extractApkDownloadUrl(release);
            if (downloadUrl.isEmpty()) {
                return Result.success();
            }

            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String lastNotified = prefs.getString(KEY_LAST_NOTIFIED_TAG, "");
            if (tag.equals(lastNotified)) {
                return Result.success();
            }

            String title = "تحديث جديد متاح لتطبيق وحدة الجودة (v" + latestVersion + ")";
            String body = "اضغط هنا لتحميل الإصدار المحدث وتثبيته مباشرةً فوق التطبيق بدون حذف بياناتك.";
            postCustomUpdateNotification(context, title, body, downloadUrl);
            markTagNotified(context, tag);
            return Result.success();
        } catch (Exception e) {
            Log.w(TAG, "Background update check failed, will retry later: " + e.getMessage());
            return Result.retry();
        }
    }

    private JSONObject fetchLatestRelease() throws Exception {
        String latestJson = httpGet("https://api.github.com/repos/" + GITHUB_REPO + "/releases/latest");
        if (latestJson != null) {
            return new JSONObject(latestJson);
        }
        String listJson = httpGet("https://api.github.com/repos/" + GITHUB_REPO + "/releases?per_page=3");
        if (listJson != null) {
            JSONArray arr = new JSONArray(listJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                if (!item.optBoolean("draft", false)) {
                    return item;
                }
            }
        }
        return null;
    }

    private String httpGet(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/vnd.github+json");
            conn.setRequestProperty("User-Agent", "GizaQualityApp-Android");
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(12000);
            int code = conn.getResponseCode();
            if (code != 200) return null;
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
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

    private String extractApkDownloadUrl(JSONObject release) {
        JSONArray assets = release.optJSONArray("assets");
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) continue;
                String name = asset.optString("name", "").toLowerCase();
                if (name.endsWith(".apk")) {
                    String url = asset.optString("browser_download_url", "");
                    if (!url.isEmpty()) return url;
                }
            }
        }
        return release.optString("html_url", "");
    }

    private long parseBuildCodeFromTag(String version) {
        try {
            String[] parts = version.split("\\\\.");
            if (parts.length >= 3) {
                return Long.parseLong(parts[2].replaceAll("[^0-9]", ""));
            }
        } catch (Exception ignored) {
        }
        return 0;
    }

    private int compareSemver(String a, String b) {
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

    private int parseIntSafe(String s) {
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
        @NonNull String body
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
            .setContentIntent(openPendingIntent);

        NotificationManagerCompat.from(context).notify(notifId, builder.build());
    }
}
`;

  // 3. UpdateAlarmReceiver.java — Backup Doze-safe alarm receiver
  const alarmReceiverJava = `package ${PACKAGE_NAME};

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.OutOfQuotaPolicy;
import androidx.work.WorkManager;

public class UpdateAlarmReceiver extends BroadcastReceiver {
    private static final int ALARM_REQUEST_CODE = 202655;
    private static final long CHECK_INTERVAL_MS = 5L * 60L * 1000L;
    private static final String EXPEDITED_WORK_NAME = "giza_quality_alarm_update_check";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        UpdateCheckWorker.ensureNotificationChannel(context);
        scheduleNextAlarm(context);

        Constraints constraints = new Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build();

        OneTimeWorkRequest expeditedWork = new OneTimeWorkRequest.Builder(UpdateCheckWorker.class)
            .setConstraints(constraints)
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build();

        WorkManager.getInstance(context.getApplicationContext())
            .enqueueUniqueWork(EXPEDITED_WORK_NAME, ExistingWorkPolicy.REPLACE, expeditedWork);
    }

    public static void scheduleNextAlarm(@NonNull Context context) {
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

        long triggerAtMillis = System.currentTimeMillis() + CHECK_INTERVAL_MS;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
        } else {
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
        }
    }
}
`;

  // 4. BootUpdateReceiver.java — Re-arms backup checks & survives device reboot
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

  // 5. MainActivity.java — Subscribes to FCM instant push topic, handles 1-tap notification download, hardware GPU WebView, status bar insets
  const mainActivityJava = `package ${PACKAGE_NAME};

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "GizaMainActivity";
    private static final int REQ_POST_NOTIFICATIONS = 4012;
    private static final String PREFS_NAME = "giza_quality_updater_prefs";
    private static final String KEY_ASKED_BATTERY_OPT = "asked_battery_optimization_v1";
    private static final String ALLOWED_URL_PREFIX = "https://github.com/${GITHUB_REPO}/";

    public class GizaNativeNotificationsBridge {
        @JavascriptInterface
        public void notifyAdminMessage(String id, String title, String body) {
            if (title == null || body == null) return;
            String safeId = (id != null && !id.isEmpty()) ? id : String.valueOf(System.currentTimeMillis());
            UpdateCheckWorker.postAdminBroadcastNotification(
                MainActivity.this,
                safeId,
                title.trim(),
                body.trim()
            );
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Enforce GPU hardware acceleration on the Capacitor WebView for fluid 60/120fps scrolling
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.addJavascriptInterface(new GizaNativeNotificationsBridge(), "GizaNativeNotifications");
            WebSettings settings = webView.getSettings();
            if (settings != null) {
                settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            }
        }

        // Keep WebView cleanly below the Android status bar & above navigation bar on all Android versions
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

        // Prepare High-Importance Lock-Screen Notification Channel
        UpdateCheckWorker.ensureNotificationChannel(this);

        // Subscribe to Firebase Cloud Messaging (FCM) topic for INSTANT closed-app push notifications
        subscribeToInstantUpdatePush();

        // If user tapped a closed-app FCM update notification, immediately launch APK download
        handleUpdateNotificationIntent(getIntent());

        // Request POST_NOTIFICATIONS permission on Android 13+ (API 33+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            } else {
                promptBatteryExemptionOnce();
            }
        } else {
            promptBatteryExemptionOnce();
        }

        // Keep backup background update checker armed as secondary safety net
        BootUpdateReceiver.scheduleBackgroundUpdateWorker(this, false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleUpdateNotificationIntent(intent);
    }

    private void subscribeToInstantUpdatePush() {
        try {
            FirebaseMessaging.getInstance()
                .subscribeToTopic(GizaFirebaseMessagingService.UPDATES_TOPIC)
                .addOnCompleteListener(task -> {
                    if (task.isSuccessful()) {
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
            subscribeToInstantUpdatePush();
            promptBatteryExemptionOnce();
        }
    }

    private void promptBatteryExemptionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null && pm.isIgnoringBatteryOptimizations(getPackageName())) {
                return;
            }
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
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

  fs.writeFileSync(path.join(PACKAGE_DIR, 'GizaFirebaseMessagingService.java'), fcmServiceJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateCheckWorker.java'), workerJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateAlarmReceiver.java'), alarmReceiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'BootUpdateReceiver.java'), receiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'MainActivity.java'), mainActivityJava, 'utf8');
  console.log('Generated native Android FCM instant push service & notification classes.');
}

updateAndroidManifest();
updateGradleFiles();
updateStringsAndColorsXml();
updateStylesXml();
writeNativeNotificationClasses();
