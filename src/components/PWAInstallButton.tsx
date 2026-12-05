import { useState } from 'react';
import { MonitorDown, Smartphone, WifiOff, X, ShieldCheck } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar';
  onNotify?: (msg: string) => void;
}

export function PWAInstallButton({ variant = 'sidebar', onNotify }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Suppress automatically when already installed as PWA, Electron Desktop, or Android APK
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onNotify?.('تم تثبيت التطبيق على جهازك بنجاح! يمكنك فتحه الآن من سطح المكتب أو قائمة ابدأ.');
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonNode =
    variant === 'header' ? (
      isInstallable ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          title="تثبيت التطبيق مباشرة على الويندوز أو الهاتف بدون حظر"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-l from-[#065F46] to-[#044533] text-white text-xs font-extrabold shadow-sm hover:opacity-95 transition-opacity cursor-pointer shrink-0"
        >
          <MonitorDown className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />
          <span className="hidden sm:inline">تثبيت التطبيق</span>
        </button>
      ) : null
    ) : (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="w-full flex items-center justify-center gap-2 px-3 py-2 mb-2.5 rounded-xl bg-gradient-to-l from-[#F1D78C] to-[#D4AF37] text-[#042F24] text-xs font-extrabold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
      >
        {isIOS ? (
          <Smartphone className="w-4 h-4 shrink-0" />
        ) : (
          <MonitorDown className="w-4 h-4 shrink-0" />
        )}
        <span>{isIOS ? 'تثبيت على iPhone / iPad' : 'تثبيت كتطبيق ويندوز (آمن وسريع)'}</span>
      </button>
    );

  return (
    <>
      {buttonNode}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/60 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-[#065F46]/20 p-5 shadow-2xl text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] border border-[#065F46]/18 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[#065F46]" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#064E3B]">
                    {isIOS ? 'تثبيت التطبيق على iPhone / iPad' : 'تثبيت التطبيق على الويندوز بدون حظر'}
                  </h3>
                  <p className="text-[11px] text-[#547166]">
                    حجم خفيف (~2 ميجا) · آمن 100% ضد حظر Smart App Control
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-[#547166] hover:bg-[#ECFDF5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-xs text-[#1E3A2F] leading-relaxed list-decimal pr-4">
                <li>
                  اضغط على زر <strong>المشاركة (Share)</strong> أسفل متصفح Safari.
                </li>
                <li>
                  مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                </li>
                <li>
                  اضغط <strong>إضافة (Add)</strong> ليظهر التطبيق بشعار المعهد على الشاشة.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs text-[#1E3A2F] leading-relaxed list-decimal pr-4">
                <li>
                  افتح رابط التطبيق في متصفح <strong>Google Chrome</strong> أو{' '}
                  <strong>Microsoft Edge</strong> على جهاز الويندوز.
                </li>
                <li>
                  اضغط على أيقونة التثبيت الموجودة في شريط العنوان بالأعلى، أو افتح القائمة{' '}
                  <strong>⋮ &gt; التطبيقات &gt; تثبيت وحدة الجودة</strong>.
                </li>
                <li>
                  خلال ثانيتين سيظهر التطبيق كبرنامج ويندوز مستقل على سطح المكتب وقائمة ابدأ وبنفس جميع المميزات وبدون أي رسالة حظر من Windows Smart App Control.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-[#065F46] py-2.5 text-xs font-extrabold text-white hover:bg-[#044533] transition-colors cursor-pointer"
            >
              فهمت، إغلاق
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#B45309] px-3.5 py-2 text-xs font-bold text-white shadow-lg border border-[#FDE68A]/40"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>وضع عدم الاتصال — يتم استخدام البيانات المحفوظة محلياً</span>
    </div>
  );
}
