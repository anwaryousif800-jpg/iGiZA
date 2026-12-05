import { useCallback, useEffect, useState } from 'react';
import { BellRing, Download, RefreshCw, Sparkles, X, CheckCircle2, Tag } from 'lucide-react';
import {
  checkForAppUpdate,
  CURRENT_APP_VERSION,
  CURRENT_APP_VERSION_CODE,
  dismissUpdateVersion,
  isUpdateDismissed,
  type AppUpdateInfo,
} from '../lib/appUpdater';
import { isDesktopApp, isNativeMobileApp, notifyDesktop } from '../lib/apiConfig';
import { GlassIcon } from './GlassIcon';

export function HeaderVersionBox() {
  const isNative = isNativeMobileApp();
  return (
    <div
      className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-[#ECFDF5] border border-[#065F46]/18 text-[#064E3B] shrink-0"
      title={
        CURRENT_APP_VERSION_CODE > 0
          ? `الإصدار المثبّت حالياً: v${CURRENT_APP_VERSION} (بناء رقم ${CURRENT_APP_VERSION_CODE})`
          : `الإصدار الحالي للتطبيق: v${CURRENT_APP_VERSION}`
      }
    >
      <Tag className="w-3.5 h-3.5 text-[#9A7520] shrink-0 hidden sm:block" />
      <span className="text-[11px] font-bold text-[#4C6A5F] hidden md:inline">الإصدار</span>
      <span className="text-[11px] sm:text-xs font-extrabold font-tabular text-[#064E3B] whitespace-nowrap">
        v{CURRENT_APP_VERSION}
      </span>
      {CURRENT_APP_VERSION_CODE > 0 && (
        <span className="text-[10px] font-bold font-tabular text-[#9A7520] hidden md:inline">
          (#{CURRENT_APP_VERSION_CODE})
        </span>
      )}
      {!isNative && CURRENT_APP_VERSION_CODE === 0 && (
        <span className="text-[10px] font-bold text-[#547166] hidden xl:inline">· ويب</span>
      )}
    </div>
  );
}

interface UpdateNotifierProps {
  onNotify?: (msg: string) => void;
  floating?: boolean;
}

export function UpdateNotifier({ onNotify, floating = false }: UpdateNotifierProps) {
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [visible, setVisible] = useState(false);

  const runCheck = useCallback(async () => {
    const { update } = await checkForAppUpdate();
    if (!update || !update.hasUpdate) return;
    if (isUpdateDismissed(update.latestVersion)) return;
    setUpdateInfo(update);
    setVisible(true);
    // On Windows Desktop (Electron), fire a native Windows OS notification
    if (
      notifyDesktop(
        `تحديث جديد متاح لتطبيق وحدة الجودة (v${update.latestVersion})`,
        'اضغط لتحميل إصدار الويندوز المحدّث وتثبيته مباشرةً.'
      )
    ) {
      return;
    }
    // On web browsers with Notification permission granted, also fire a desktop/OS notification
    if (
      !isNativeMobileApp() &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`تحديث جديد متاح لتطبيق وحدة الجودة (v${update.latestVersion})`, {
          body: 'اضغط لتحميل الإصدار المحدث وتثبيته مباشرةً.',
          icon: '/giza-logo.png',
        });
      } catch {
        // Ignore browser notification restrictions
      }
    }
  }, []);

  useEffect(() => {
    // 1. Check on launch
    const initialTimer = window.setTimeout(() => void runCheck(), 1200);

    // 2. Re-check automatically whenever user returns to the app from background on Android/iOS
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runCheck();
      }
    };
    const handleFocus = () => void runCheck();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    // 3. Periodic background check every 3 minutes while open
    const interval = window.setInterval(() => void runCheck(), 180_000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [runCheck]);

  if (!visible || !updateInfo) return null;

  const handleDismiss = () => {
    dismissUpdateVersion(updateInfo.latestVersion);
    setVisible(false);
  };

  return (
    <div
      role="status"
      className={`${
        floating
          ? 'fixed top-[max(1rem,env(safe-area-inset-top))] inset-x-4 sm:inset-x-8 z-50 max-w-3xl mx-auto'
          : ''
      } glass-panel rounded-[22px] p-4 sm:p-5 border border-[#C8A24A]/55 bg-gradient-to-l from-[#FEF9E7]/95 via-white/95 to-[#ECFDF5]/92 shadow-[0_20px_44px_-16px_rgba(154,117,32,0.42)] flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <GlassIcon variant="gold-mist" size="md">
          <BellRing className="w-5 h-5" />
        </GlassIcon>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#064E3B] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#9A7520]" />
              <span>يتوفر تحديث جديد للتطبيق!</span>
            </h3>
            <span className="text-[11px] font-extrabold font-tabular px-2.5 py-0.5 rounded-full bg-[#064E3B] text-[#F3DC9B]">
              الإصدار v{updateInfo.latestVersion}
            </span>
          </div>
          <p className="text-xs text-[#3E5C51] leading-relaxed mt-1">
            إصدارك الحالي <span className="font-tabular font-bold">v{updateInfo.currentVersion}</span>. اضغط على زر التحديث لتحميل النسخة الأحدث وتثبيتها مباشرةً فوق التطبيق بدون فقدان بياناتك.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <a
          href={updateInfo.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            onNotify?.(
              `جارٍ فتح تحميل الإصدار المحدث v${updateInfo.latestVersion} — اضغط على الملف بعد التحميل للتحديث مباشرةً.`
            )
          }
          className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 text-[#042F24]" />
          <span>تحميل التحديث الآن</span>
        </a>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="إغلاق إشعار التحديث"
          className="p-2 rounded-xl text-[#547166] hover:bg-[#065F46]/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

interface SidebarUpdateCheckButtonProps {
  onNotify: (msg: string) => void;
}

interface ClosedAppNativeStatus {
  notificationsGranted?: boolean;
  batteryUnrestricted?: boolean;
  exactAlarmGranted?: boolean;
  fcmSubscribed?: boolean;
}

interface NativeBridgeWindow extends Window {
  GizaNativeNotifications?: {
    getClosedAppStatus?: () => string;
    requestClosedAppPermissions?: () => void;
  };
}

export function SidebarUpdateCheckButton({ onNotify }: SidebarUpdateCheckButtonProps) {
  const [checking, setChecking] = useState(false);
  const [foundUpdate, setFoundUpdate] = useState<AppUpdateInfo | null>(null);
  const [needsClosedAppSetup, setNeedsClosedAppSetup] = useState(false);
  const isNative = isNativeMobileApp();

  const refreshClosedAppStatus = useCallback(() => {
    if (!isNative) return;
    try {
      const bridge = (window as NativeBridgeWindow).GizaNativeNotifications;
      if (!bridge || typeof bridge.getClosedAppStatus !== 'function') return;
      const parsed = JSON.parse(bridge.getClosedAppStatus()) as ClosedAppNativeStatus;
      const missing =
        parsed.notificationsGranted === false ||
        parsed.batteryUnrestricted === false ||
        parsed.exactAlarmGranted === false;
      setNeedsClosedAppSetup(missing);
    } catch {
      // ignore bridge parse errors
    }
  }, [isNative]);

  useEffect(() => {
    refreshClosedAppStatus();
    if (!isNative) return;
    const onResume = () => refreshClosedAppStatus();
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [isNative, refreshClosedAppStatus]);

  const handleEnableClosedApp = () => {
    const bridge = (window as NativeBridgeWindow).GizaNativeNotifications;
    if (bridge && typeof bridge.requestClosedAppPermissions === 'function') {
      bridge.requestClosedAppPermissions();
      onNotify('اختر «السماح / غير مقيّد» لضمان وصول الإشعارات حتى والتطبيق مقفول.');
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      const { update, error } = await checkForAppUpdate();
      if (error) {
        onNotify(error);
      } else if (update && update.hasUpdate) {
        setFoundUpdate(update);
        onNotify(`يتوفر تحديث جديد v${update.latestVersion}! اضغط على زر التحميل للتثبيت.`);
      } else {
        setFoundUpdate(null);
        onNotify(`أنت تستخدم أحدث إصدار من التطبيق (v${CURRENT_APP_VERSION}).`);
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white/8 border border-white/14 p-2.5 mb-2.5 space-y-2">
      {/* Dedicated Always-Visible Installed Version Box */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/80">
          <Tag className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />
          <span>إصدار التطبيق الحالي</span>
        </div>
        <span className="font-tabular text-xs font-extrabold text-[#F3DC9B] bg-[#042F24]/70 px-2 py-0.5 rounded-lg border border-[#F1D78C]/35">
          v{CURRENT_APP_VERSION}
        </span>
      </div>

      <div className="flex items-center justify-between text-[10px] text-white/65 px-1">
        <span>
          {isDesktopApp()
            ? 'نسخة ويندوز (EXE)'
            : isNative
              ? 'نسخة أندرويد (APK)'
              : 'نسخة الويب'}
        </span>
        {CURRENT_APP_VERSION_CODE > 0 && (
          <span className="font-tabular">رقم البناء #{CURRENT_APP_VERSION_CODE}</span>
        )}
      </div>

      {isNative && needsClosedAppSetup && (
        <button
          type="button"
          onClick={handleEnableClosedApp}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF3C7]/18 hover:bg-[#FEF3C7]/28 border border-[#F1D78C]/45 text-[#F3DC9B] text-[11px] font-extrabold transition-colors cursor-pointer"
        >
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          <span>تفعيل الإشعارات والتطبيق مقفول</span>
        </button>
      )}

      {foundUpdate ? (
        <a
          href={foundUpdate.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-l from-[#F1D78C] to-[#D4AF37] text-[#042F24] text-xs font-extrabold transition-opacity hover:opacity-95 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>تحديث متاح (v{foundUpdate.latestVersion})</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={() => void handleCheck()}
          disabled={checking}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/14 text-white/95 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60"
        >
          {checking ? (
            <RefreshCw className="w-3.5 h-3.5 text-[#F3DC9B] animate-spin" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#F3DC9B]" />
          )}
          <span>{checking ? 'جارٍ فحص التحديثات...' : 'فحص وجود تحديث جديد'}</span>
        </button>
      )}
    </div>
  );
}
