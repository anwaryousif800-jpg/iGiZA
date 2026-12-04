/**
 * Configures the generated Capacitor Android project with:
 * 1. Official microphone, notification (Android 13+), wake-lock, and boot-completed permissions.
 * 2. Native AndroidX WorkManager background update checker (UpdateCheckWorker + BootUpdateReceiver)
 *    that polls GitHub Releases every 15 minutes and posts high-priority lock-screen notifications
 *    even when the app is completely closed or the phone screen is locked.
 * 3. Reliable Google Sign-In setup (rgcfaIncludeGoogle=true + default_web_client_id injection).
 * 4. Proper status bar insets (prevents Android 15 edge-to-edge overlap behind clock/battery icons).
 */
import fs from 'node:fs';
import path from 'node:path';

const PACKAGE_NAME = 'edu.giza.quality.assistant';
const PACKAGE_DIR = path.join('android', 'app', 'src', 'main', 'java', ...PACKAGE_NAME.split('.'));
const GITHUB_REPO = (process.env.VITE_GITHUB_REPO || 'anwaryousif800-jpg/IGIZA').trim();
const VERSION_CODE = process.env.VERSION_CODE || '1';
const VERSION_NAME = process.env.VERSION_NAME || '1.0.1';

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
  ];

  const missingPerms = permissions
    .filter((perm) => !xml.includes(perm))
    .map((perm) => `    <uses-permission android:name="${perm}" />`);

  if (missingPerms.length > 0) {
    xml = xml.replace('<application', `${missingPerms.join('\n')}\n\n    <application`);
  }

  // Register BootUpdateReceiver so background notifications survive device reboots & app updates
  if (!xml.includes('BootUpdateReceiver')) {
    const receiverXml = `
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
    </application>`;
    xml = xml.replace('</application>', receiverXml);
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Updated AndroidManifest.xml with audio, notification & boot-receiver permissions.');
}

function updateGradleFiles() {
  const gradlePath = path.join('android', 'app', 'build.gradle');
  if (fs.existsSync(gradlePath)) {
    let gradle = fs.readFileSync(gradlePath, 'utf8');
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${VERSION_CODE}`);
    gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${VERSION_NAME}"`);

    if (!gradle.includes('androidx.work:work-runtime')) {
      gradle = gradle.replace(
        /dependencies\s*\{/,
        `dependencies {\n    implementation "androidx.work:work-runtime:2.9.1"\n    implementation "androidx.core:core:1.13.1"`
      );
    }
    fs.writeFileSync(gradlePath, gradle, 'utf8');
    console.log(`Updated android/app/build.gradle (v${VERSION_NAME}, code ${VERSION_CODE}, WorkManager).`);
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

function updateStringsXml() {
  const stringsPath = path.join('android', 'app', 'src', 'main', 'res', 'values', 'strings.xml');
  if (!fs.existsSync(stringsPath)) return;

  const fbConfig = readFirebaseConfig();
  const webClientId = typeof fbConfig.oAuthClientId === 'string' ? fbConfig.oAuthClientId.trim() : '';
  const hasGoogleServicesJson = fs.existsSync(path.join('android', 'app', 'google-services.json'));

  // Only inject fallback default_web_client_id if google-services.json isn't generating it
  // (avoids duplicate resource merge error when google-services.json IS present)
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

function writeNativeBackgroundNotificationClasses() {
  fs.mkdirSync(PACKAGE_DIR, { recursive: true });

  // 1. UpdateCheckWorker.java — Native Android WorkManager worker that runs even when app is closed / screen locked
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
    public static final String CHANNEL_ID = "giza_quality_updates_high_v1";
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
            channel.setDescription("إشعارات فورية عند توفر إصدار جديد لتطبيق وحدة ضمان الجودة حتى عند إغلاق التطبيق أو قفل الشاشة.");
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0, 300, 200, 300});
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            channel.setShowBadge(true);
            manager.createNotificationChannel(channel);
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            Context context = getApplicationContext();
            ensureNotificationChannel(context);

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

            postLockScreenUpdateNotification(context, latestVersion, downloadUrl);
            prefs.edit().putString(KEY_LAST_NOTIFIED_TAG, tag).apply();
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

    private void postLockScreenUpdateNotification(Context context, String latestVersion, String downloadUrl) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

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

        String title = "تحديث جديد متاح لتطبيق وحدة الجودة (v" + latestVersion + ")";
        String body = "اضغط هنا لتحميل الإصدار المحدث وتثبيته مباشرةً فوق التطبيق بدون حذف بياناتك.";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(downloadPendingIntent)
            .addAction(0, "تحميل التحديث الآن", downloadPendingIntent);

        NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
    }
}
`;

  // 2. BootUpdateReceiver.java — Schedules periodic WorkManager task + re-arms automatically after phone reboot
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
        Constraints constraints = new Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build();

        // Android OS runs this reliably every 15 minutes even when the app is closed or phone is locked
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

  // 3. MainActivity.java — Enables clean status bar insets (Android 10-16), requests POST_NOTIFICATIONS on Android 13+, and arms WorkManager
  const mainActivityJava = `package ${PACKAGE_NAME};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int REQ_POST_NOTIFICATIONS = 4012;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep WebView cleanly below the Android status bar & above navigation bar on all Android versions (including Android 15/16)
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

        // Request POST_NOTIFICATIONS permission on Android 13+ (API 33+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            }
        }

        // Schedule native Android background update checks (runs even when app is closed / screen locked)
        BootUpdateReceiver.scheduleBackgroundUpdateWorker(this, false);
    }
}
`;

  fs.writeFileSync(path.join(PACKAGE_DIR, 'UpdateCheckWorker.java'), workerJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'BootUpdateReceiver.java'), receiverJava, 'utf8');
  fs.writeFileSync(path.join(PACKAGE_DIR, 'MainActivity.java'), mainActivityJava, 'utf8');
  console.log('Generated native Android WorkManager background/lock-screen notification classes.');
}

updateAndroidManifest();
updateGradleFiles();
updateStringsXml();
updateStylesXml();
writeNativeBackgroundNotificationClasses();
