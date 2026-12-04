import { useEffect, useState } from 'react';
import { BellRing, Download, RefreshCw, Sparkles, X, CheckCircle2 } from 'lucide-react';
import {
  checkForAppUpdate,
  CURRENT_APP_VERSION,
  dismissUpdateVersion,
  isUpdateDismissed,
  type AppUpdateInfo,
} from '../lib/appUpdater';
import { isNativeMobileApp } from '../lib/apiConfig';
import { GlassIcon } from './GlassIcon';

interface UpdateNotifierProps {
  onNotify?: (msg: string) => void;
}

export function UpdateNotifier({ onNotify }: UpdateNotifierProps) {
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Automatically check for newer APK releases inside the mobile app (and quietly on web)
    let cancelled = false;
    const runCheck = async () => {
      const { update } = await checkForAppUpdate();
      if (cancelled || !update || !update.hasUpdate) return;
      if (isUpdateDismissed(update.latestVersion)) return;
      setUpdateInfo(update);
      setVisible(true);
    };
    const timer = window.setTimeout(() => void runCheck(), 1800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  if (!visible || !updateInfo) return null;

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = updateInfo.downloadUrl;
    link.rel = 'noopener noreferrer';
    link.download = `giza-quality-v${updateInfo.latestVersion}.apk`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    onNotify?.(`جارٍ تحميل الإصدار المحدث v${updateInfo.latestVersion} — افتح الملف بعد التحميل للتحديث مباشرةً.`);
  };

  const handleDismiss = () => {
    dismissUpdateVersion(updateInfo.latestVersion);
    setVisible(false);
  };

  return (
    <div
      role="status"
      className="glass-panel rounded-[22px] p-4 sm:p-5 border border-[#C8A24A]/45 bg-gradient-to-l from-[#FEF9E7]/92 via-white/90 to-[#ECFDF5]/88 shadow-[0_18px_40px_-18px_rgba(154,117,32,0.35)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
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
        <button
          type="button"
          onClick={handleDownload}
          className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 text-[#042F24]" />
          <span>تحميل التحديث الآن</span>
        </button>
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

export function SidebarUpdateCheckButton({ onNotify }: SidebarUpdateCheckButtonProps) {
  const [checking, setChecking] = useState(false);
  const [foundUpdate, setFoundUpdate] = useState<AppUpdateInfo | null>(null);
  const isNative = isNativeMobileApp();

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

  if (foundUpdate) {
    return (
      <a
        href={foundUpdate.downloadUrl}
        download={`giza-quality-v${foundUpdate.latestVersion}.apk`}
        rel="noopener noreferrer"
        className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-l from-[#F1D78C] to-[#D4AF37] text-[#042F24] text-xs font-extrabold transition-opacity hover:opacity-95 cursor-pointer mb-2"
      >
        <Download className="w-3.5 h-3.5" />
        <span>تحديث متاح (v{foundUpdate.latestVersion})</span>
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleCheck()}
      disabled={checking}
      className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/14 text-white/90 text-[11px] font-bold transition-colors cursor-pointer mb-2 disabled:opacity-60"
    >
      <span className="flex items-center gap-2">
        {checking ? (
          <RefreshCw className="w-3.5 h-3.5 text-[#F3DC9B] animate-spin" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 text-[#F3DC9B]" />
        )}
        <span>{isNative ? 'فحص تحديثات التطبيق' : 'إصدار التطبيق'}</span>
      </span>
      <span className="font-tabular text-[#F3DC9B]">v{CURRENT_APP_VERSION}</span>
    </button>
  );
}
