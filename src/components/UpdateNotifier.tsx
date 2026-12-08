import { useCallback, useEffect, useState } from 'react';
import { BellRing, Download, RefreshCw, Sparkles, X, CheckCircle2, Tag, FlaskConical } from 'lucide-react';
import {
  checkForAppUpdate,
  CURRENT_APP_VERSION,
  CURRENT_APP_VERSION_CODE,
  dismissUpdateVersion,
  IS_BETA_CHANNEL,
  isUpdateDismissed,
  type AppUpdateInfo,
} from '../lib/appUpdater';
import {
  applyDesktopLiveUpdate,
  canApplyDesktopLiveUpdate,
  isDesktopApp,
  isNativeMobileApp,
  isStandalonePwa,
  notifyDesktop,
} from '../lib/apiConfig';
import {
  applyPwaInstantUpdate,
  checkForPwaSwUpdate,
  initPwaUpdateChannel,
} from '../lib/pwaUpdater';
import { GlassIcon } from './GlassIcon';

const isWebOrPwaRuntime = () => !isNativeMobileApp() && !isDesktopApp();
const BETA_AUTO_LIVE_KEY = 'giza_beta_auto_live_applied_version_v1';

export function HeaderVersionBox() {
  const isNative = isNativeMobileApp();
  const isElectron = isDesktopApp();
  const isPwa = isStandalonePwa();
  return (
    <div
      className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl border shrink-0 ${
        IS_BETA_CHANNEL
          ? 'bg-[#FEF3C7] border-[#B45309]/35 text-[#78350F]'
          : 'bg-[#ECFDF5] border-[#065F46]/18 text-[#064E3B]'
      }`}
      title={
        CURRENT_APP_VERSION_CODE > 0
          ? `الإصدار المثبّت حالياً${IS_BETA_CHANNEL ? ' (بروفا)' : ''}: v${CURRENT_APP_VERSION} (بناء رقم ${CURRENT_APP_VERSION_CODE})`
          : `الإصدار الحالي للتطبيق${IS_BETA_CHANNEL ? ' (بروفا)' : ''}: v${CURRENT_APP_VERSION}`
      }
    >
      {IS_BETA_CHANNEL ? (
        <FlaskConical className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
      ) : (
        <Tag className="w-3.5 h-3.5 text-[#9A7520] shrink-0 hidden sm:block" />
      )}
      {IS_BETA_CHANNEL ? (
        <span className="text-[10px] sm:text-[11px] font-extrabold text-[#92400E] whitespace-nowrap">
          بروفا
        </span>
      ) : (
        <span className="text-[11px] font-bold text-[#4C6A5F] hidden md:inline">الإصدار</span>
      )}
      <span
        className={`text-[11px] sm:text-xs font-extrabold font-tabular whitespace-nowrap ${
          IS_BETA_CHANNEL ? 'text-[#78350F]' : 'text-[#064E3B]'
        }`}
      >
        v{CURRENT_APP_VERSION}
      </span>
      {CURRENT_APP_VERSION_CODE > 0 && (
        <span className="text-[10px] font-bold font-tabular text-[#9A7520] hidden md:inline">
          (#{CURRENT_APP_VERSION_CODE})
        </span>
      )}
      {(isPwa || isElectron) && (
        <span className="text-[10px] font-bold text-[#065F46] hidden xl:inline">· ويندوز</span>
      )}
      {!isNative && !isPwa && !isElectron && CURRENT_APP_VERSION_CODE === 0 && (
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
  const [pwaSwReady, setPwaSwReady] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [visible, setVisible] = useState(false);

  const webOrPwa = isWebOrPwaRuntime();
  const isElectron = isDesktopApp();
  const desktopLiveSupported = canApplyDesktopLiveUpdate();
  const logoIconUrl = `${import.meta.env.BASE_URL}giza-logo.png`;

  const fireUpdateOsNotification = useCallback(
    (versionLabel: string) => {
      const channelTitle = IS_BETA_CHANNEL
        ? `تحديث بروفا جديد لتطبيق وحدة الجودة (${versionLabel})`
        : `تحديث جديد متاح لتطبيق وحدة الجودة (${versionLabel})`;
      if (
        notifyDesktop(
          channelTitle,
          desktopLiveSupported
            ? 'يمكنك التحديث التلقائي الفوري داخل التطبيق بدون تحميل ملف تثبيت جديد.'
            : 'اضغط لتحديث إصدار الويندوز مباشرةً.'
        )
      ) {
        return;
      }
      if (
        !isNativeMobileApp() &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(channelTitle, {
            body: 'اضغط على زر «تحديث الآن» داخل التطبيق لتثبيت النسخة الأحدث فوراً.',
            icon: logoIconUrl,
          });
        } catch {
          // Ignore browser notification restrictions
        }
      }
    },
    [logoIconUrl, desktopLiveSupported]
  );

  const runDesktopLiveUpdate = useCallback(
    async (info: AppUpdateInfo, isAuto = false) => {
      if (!info.liveBundleUrl || !canApplyDesktopLiveUpdate()) return false;
      setApplyingUpdate(true);
      onNotify?.(
        isAuto
          ? `تم اكتشاف إصدار بروفا جديد v${info.latestVersion} — جارٍ التحديث التلقائي الآن...`
          : `جارٍ تحميل وتطبيق التحديث المباشر v${info.latestVersion} داخل البرنامج...`
      );
      const res = await applyDesktopLiveUpdate(
        info.liveBundleUrl,
        info.latestVersion,
        info.latestVersionCode
      );
      if (!res.ok) {
        setApplyingUpdate(false);
        onNotify?.(
          res.error || 'تعذر التحديث التلقائي المباشر. يمكنك الضغط على تحميل المثبّت البديل.'
        );
        return false;
      }
      return true;
    },
    [onNotify]
  );

  const runCheck = useCallback(async () => {
    if (webOrPwa) {
      await checkForPwaSwUpdate();
    }
    const { update } = await checkForAppUpdate();
    if (!update || !update.hasUpdate) return;

    // On Windows Beta ("بروفا") desktop app: auto-apply live bundle updates silently with a 1-per-session guard
    if (isElectron && IS_BETA_CHANNEL && desktopLiveSupported && update.liveBundleUrl) {
      let alreadyAttempted = '';
      try {
        alreadyAttempted = window.sessionStorage.getItem(BETA_AUTO_LIVE_KEY) || '';
      } catch {
        // ignore storage errors
      }
      if (alreadyAttempted !== update.latestVersion) {
        try {
          window.sessionStorage.setItem(BETA_AUTO_LIVE_KEY, update.latestVersion);
        } catch {
          // ignore storage errors
        }
        setUpdateInfo(update);
        setVisible(true);
        await runDesktopLiveUpdate(update, true);
        return;
      }
    }

    if (isUpdateDismissed(update.latestVersion)) return;
    setUpdateInfo(update);
    setVisible(true);
    fireUpdateOsNotification(`v${update.latestVersion}`);
  }, [webOrPwa, isElectron, desktopLiveSupported, runDesktopLiveUpdate, fireUpdateOsNotification]);

  useEffect(() => {
    // Subscribe to Windows/Web PWA Service Worker refresh alerts
    const unsubscribeSw = initPwaUpdateChannel(() => {
      setPwaSwReady(true);
      setVisible(true);
      fireUpdateOsNotification('إصدار جديد');
    });

    // 1. Check on launch
    const initialTimer = window.setTimeout(() => void runCheck(), 1200);

    // 2. Re-check automatically whenever user returns to the app from background on Android/Windows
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
      unsubscribeSw();
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [runCheck, fireUpdateOsNotification]);

  if (!visible || (!updateInfo && !pwaSwReady)) return null;

  const targetVersionLabel = updateInfo ? `v${updateInfo.latestVersion}` : 'إصدار محدث';
  const canUseLiveDesktop = Boolean(
    isElectron && desktopLiveSupported && updateInfo?.liveBundleUrl
  );

  const handleDismiss = () => {
    if (updateInfo) {
      dismissUpdateVersion(updateInfo.latestVersion);
    }
    setVisible(false);
  };

  const handleInstantPwaUpdate = async () => {
    setApplyingUpdate(true);
    onNotify?.('جارٍ تحميل النسخة المحدّثة وتطبيقها الآن بدون فقدان بياناتك...');
    await applyPwaInstantUpdate();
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
              <span>
                {IS_BETA_CHANNEL
                  ? 'يتوفر تحديث بروفا (تجريبي) جديد!'
                  : 'يتوفر تحديث جديد للتطبيق!'}
              </span>
            </h3>
            <span className="text-[11px] font-extrabold font-tabular px-2.5 py-0.5 rounded-full bg-[#064E3B] text-[#F3DC9B]">
              {targetVersionLabel}
            </span>
          </div>
          <p className="text-xs text-[#3E5C51] leading-relaxed mt-1">
            إصدارك الحالي{' '}
            <span className="font-tabular font-bold">v{CURRENT_APP_VERSION}</span>.{' '}
            {canUseLiveDesktop
              ? 'اضغط «تحديث تلقائي الآن» لتحديث البرنامج من الداخل فوراً بدون تنزيل ملف EXE جديد وبدون أي تحذير من الويندوز.'
              : webOrPwa
                ? 'اضغط «تحديث الآن» لتثبيت النسخة المحدّثة فوراً على جهازك بدون فقدان بياناتك أو إعدادات الإشعارات.'
                : 'اضغط على زر التحديث لتحميل النسخة الأحدث وتثبيتها مباشرةً فوق التطبيق بدون فقدان بياناتك.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {webOrPwa ? (
          <button
            type="button"
            disabled={applyingUpdate}
            onClick={() => void handleInstantPwaUpdate()}
            className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap disabled:opacity-70"
          >
            {applyingUpdate ? (
              <RefreshCw className="w-4 h-4 text-[#042F24] animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-[#042F24]" />
            )}
            <span>{applyingUpdate ? 'جارٍ التحديث...' : 'تحديث الآن'}</span>
          </button>
        ) : canUseLiveDesktop && updateInfo ? (
          <>
            <button
              type="button"
              disabled={applyingUpdate}
              onClick={() => void runDesktopLiveUpdate(updateInfo, false)}
              className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap disabled:opacity-70"
            >
              {applyingUpdate ? (
                <RefreshCw className="w-4 h-4 text-[#042F24] animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 text-[#042F24]" />
              )}
              <span>{applyingUpdate ? 'جارٍ التحديث المباشر...' : 'تحديث تلقائي الآن'}</span>
            </button>
            {updateInfo.downloadUrl && (
              <a
                href={updateInfo.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold text-[#065F46] underline underline-offset-2 px-2 py-1"
              >
                مثبّت كامل
              </a>
            )}
          </>
        ) : (
          <a
            href={updateInfo?.downloadUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              onNotify?.(
                `جارٍ فتح تحميل الإصدار المحدث ${targetVersionLabel} — اضغط على الملف بعد التحميل للتحديث مباشرةً.`
              )
            }
            className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#042F24]" />
            <span>تحميل التحديث الآن</span>
          </a>
        )}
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
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [foundUpdate, setFoundUpdate] = useState<AppUpdateInfo | null>(null);
  const [pwaSwReady, setPwaSwReady] = useState(false);
  const [needsClosedAppSetup, setNeedsClosedAppSetup] = useState(false);
  const [webNotifPermission, setWebNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => {
      if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
      return Notification.permission;
    }
  );
  const isNative = isNativeMobileApp();
  const isElectron = isDesktopApp();
  const isPwa = isStandalonePwa();
  const webOrPwa = !isNative && !isElectron;
  const desktopLiveSupported = canApplyDesktopLiveUpdate();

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
    const unsubscribeSw = initPwaUpdateChannel(() => {
      setPwaSwReady(true);
    });
    refreshClosedAppStatus();
    if (!isNative) return unsubscribeSw;
    const onResume = () => refreshClosedAppStatus();
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      unsubscribeSw();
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

  const handleEnableWebNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setWebNotifPermission(result);
      if (result === 'granted') {
        onNotify('تم تفعيل إشعارات الويندوز بنجاح! ستصلك رسائل الإدارة والتحديثات فوراً.');
      } else {
        onNotify('لم يتم السماح بالإشعارات. يمكنك تفعيلها من أيقونة القفل بجانب شريط العنوان.');
      }
    } catch {
      // ignore permission request errors
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      if (webOrPwa) {
        await checkForPwaSwUpdate();
      }
      const { update, error } = await checkForAppUpdate();
      if (error) {
        onNotify(error);
      } else if (update && update.hasUpdate) {
        setFoundUpdate(update);
        const supportsLive = Boolean(isElectron && desktopLiveSupported && update.liveBundleUrl);
        onNotify(
          supportsLive
            ? `يتوفر تحديث مباشر v${update.latestVersion}! اضغط على زر «تحديث تلقائي» لتطبيقه فوراً داخل البرنامج.`
            : webOrPwa
              ? `يتوفر تحديث جديد v${update.latestVersion}! اضغط على زر «تحديث الآن» لتثبيته فوراً.`
              : `يتوفر تحديث جديد v${update.latestVersion}! اضغط على زر التحميل للتثبيت.`
        );
      } else if (pwaSwReady) {
        onNotify('يتوفر تحديث جديد جاهز للتطبيق! اضغط على زر «تحديث الآن».');
      } else {
        setFoundUpdate(null);
        onNotify(
          `أنت تستخدم أحدث إصدار${IS_BETA_CHANNEL ? ' من نسخة البروفا' : ' من التطبيق'} (v${CURRENT_APP_VERSION}).`
        );
      }
    } finally {
      setChecking(false);
    }
  };

  const handleApplyPwaUpdate = async () => {
    setApplyingUpdate(true);
    onNotify('جارٍ تحميل النسخة المحدّثة وتطبيقها الآن...');
    await applyPwaInstantUpdate();
  };

  const handleApplyDesktopLive = async () => {
    if (!foundUpdate?.liveBundleUrl) return;
    setApplyingUpdate(true);
    onNotify(`جارٍ تحميل وتطبيق التحديث المباشر v${foundUpdate.latestVersion} داخل البرنامج...`);
    const res = await applyDesktopLiveUpdate(
      foundUpdate.liveBundleUrl,
      foundUpdate.latestVersion,
      foundUpdate.latestVersionCode
    );
    if (!res.ok) {
      setApplyingUpdate(false);
      onNotify(res.error || 'تعذر تطبيق التحديث المباشر.');
    }
  };

  const hasAvailableUpdate = Boolean(foundUpdate) || (webOrPwa && pwaSwReady);
  const canUseLiveDesktop = Boolean(
    isElectron && desktopLiveSupported && foundUpdate?.liveBundleUrl
  );

  return (
    <div className="rounded-2xl bg-white/8 border border-white/14 p-2.5 mb-2.5 space-y-2">
      {/* Dedicated Always-Visible Installed Version Box */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/80">
          {IS_BETA_CHANNEL ? (
            <FlaskConical className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
          ) : (
            <Tag className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />
          )}
          <span>{IS_BETA_CHANNEL ? 'نسخة بروفا (تجريبية)' : 'إصدار التطبيق الحالي'}</span>
        </div>
        <span
          className={`font-tabular text-xs font-extrabold px-2 py-0.5 rounded-lg border ${
            IS_BETA_CHANNEL
              ? 'text-[#FEF3C7] bg-[#B45309]/70 border-[#FCD34D]/55'
              : 'text-[#F3DC9B] bg-[#042F24]/70 border-[#F1D78C]/35'
          }`}
        >
          v{CURRENT_APP_VERSION}
        </span>
      </div>

      <div className="flex items-center justify-between text-[10px] text-white/65 px-1">
        <span>
          {isElectron
            ? IS_BETA_CHANNEL
              ? 'نسخة ويندوز بروفا (EXE)'
              : 'نسخة ويندوز (EXE)'
            : isPwa
              ? 'نسخة ويندوز (تطبيق مثبّت)'
              : isNative
                ? IS_BETA_CHANNEL
                  ? 'نسخة أندرويد بروفا (APK)'
                  : 'نسخة أندرويد (APK)'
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

      {webOrPwa && webNotifPermission === 'default' && (
        <button
          type="button"
          onClick={() => void handleEnableWebNotifications()}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF3C7]/18 hover:bg-[#FEF3C7]/28 border border-[#F1D78C]/45 text-[#F3DC9B] text-[11px] font-extrabold transition-colors cursor-pointer"
        >
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          <span>تفعيل إشعارات الويندوز</span>
        </button>
      )}

      {hasAvailableUpdate ? (
        webOrPwa ? (
          <button
            type="button"
            disabled={applyingUpdate}
            onClick={() => void handleApplyPwaUpdate()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-l from-[#F1D78C] to-[#D4AF37] text-[#042F24] text-xs font-extrabold transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-70"
          >
            {applyingUpdate ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>
              {applyingUpdate
                ? 'جارٍ التحديث...'
                : foundUpdate
                  ? `تحديث الآن (v${foundUpdate.latestVersion})`
                  : 'تحديث الآن'}
            </span>
          </button>
        ) : canUseLiveDesktop ? (
          <button
            type="button"
            disabled={applyingUpdate}
            onClick={() => void handleApplyDesktopLive()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-l from-[#F1D78C] to-[#D4AF37] text-[#042F24] text-xs font-extrabold transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-70"
          >
            {applyingUpdate ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>
              {applyingUpdate
                ? 'جارٍ التحديث المباشر...'
                : `تحديث تلقائي (v${foundUpdate?.latestVersion})`}
            </span>
          </button>
        ) : (
          <a
            href={foundUpdate?.downloadUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-l from-[#F1D78C] to-[#D4AF37] text-[#042F24] text-xs font-extrabold transition-opacity hover:opacity-95 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحديث متاح (v{foundUpdate?.latestVersion})</span>
          </a>
        )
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
