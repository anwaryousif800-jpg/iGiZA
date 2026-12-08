import { useState } from 'react';
import { FileSpreadsheet, Mic, ShieldCheck, Loader2 } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { isNativeMobileApp } from '../lib/apiConfig';
import { CURRENT_APP_VERSION, CURRENT_APP_VERSION_CODE, IS_BETA_CHANNEL } from '../lib/appUpdater';
import { GlassIcon, InstituteCrest } from './GlassIcon';

const HERO_ATRIUM_SRC = '/src/assets/images/hero_campus_atrium_1796323979866.jpg';

export function AuthGate() {
  const isNative = isNativeMobileApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const rawCode =
        typeof (err as { code?: unknown })?.code === 'string'
          ? String((err as { code: string }).code)
          : '';
      const msg =
        err instanceof Error ? err.message : 'تعذر إتمام تسجيل الدخول عبر حساب جوجل.';
      const lower = `${rawCode} ${msg}`.toLowerCase();
      if (lower.includes('popup-closed-by-user') || lower.includes('cancel') || lower.includes('12501')) {
        setError('تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. يُرجى المحاولة مرة أخرى.');
      } else if (lower.includes('unauthorized-domain')) {
        const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
        setError(
          `نطاق التشغيل الحالي (${currentHost || 'localhost'}) غير مضاف في إعدادات Firebase Authorized Domains (رمز: auth/unauthorized-domain).`
        );
      } else if (lower.includes('network-request-failed') || (isNative && (lower.includes('network') || /\b7\b/.test(lower)))) {
        setError('تعذر الاتصال بخوادم جوجل. يُرجى التحقق من اتصال الإنترنت ثم المحاولة مجدداً.');
      } else if (
        isNative &&
        (lower.includes('developer_error') ||
          lower.includes('developer console') ||
          lower.includes('28444') ||
          /\b10\b/.test(lower))
      ) {
        setError(
          'تعذر التحقق من بصمة التطبيق في Firebase Console. يُرجى التأكد من مطابقة رمز SHA-1 في إعدادات المشروع ثم المحاولة مجدداً.'
        );
      } else if (isNative && (lower.includes('12500') || lower.includes('operation-not-allowed'))) {
        setError(
          'تأكد من تفعيل مزوّد Google في Firebase Authentication واختيار بريد الدعم ثم أعد المحاولة.'
        );
      } else if (
        isNative &&
        (lower.includes('native_google_config_missing') ||
          lower.includes('not implemented') ||
          lower.includes('default firebaseapp') ||
          lower.includes('google-services') ||
          lower.includes('no credential'))
      ) {
        setError(
          'تعذر العثور على حساب جوجل مسجّل على الهاتف. يُرجى التأكد من إضافة حساب Google في إعدادات الهاتف ثم المحاولة مجدداً.'
        );
      } else {
        console.error('Google Sign-In failed:', rawCode || msg);
        const codeMatch = `${rawCode} ${msg}`.match(/(?:auth\/[a-z-]+|\b\d{1,5}\b)/i);
        const safeCode = codeMatch ? ` (رمز: ${codeMatch[0]})` : '';
        setError(
          isNative
            ? `تعذر إتمام تسجيل الدخول بحساب جوجل على الهاتف حالياً${safeCode}. يُرجى المحاولة مرة أخرى.`
            : `تعذر تسجيل الدخول بحساب جوجل حالياً${safeCode}. يُرجى المحاولة مرة أخرى.`
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen glass-canvas grid grid-cols-1 lg:grid-cols-12 items-stretch p-0 lg:p-5 gap-5">
      {/* Primary Frosted White Glass Sign-In Column */}
      <div className="lg:col-span-5 glass-panel lg:rounded-[28px] flex flex-col justify-between px-7 pb-9 sm:px-11 lg:px-12 pt-[max(2.5rem,calc(env(safe-area-inset-top)+1.25rem))]">
        {/* Top Institutional Identity */}
        <div className="flex items-center gap-3.5">
          <InstituteCrest size={52} />
          <div>
            <p className="text-xs font-bold text-[#9A7520]">
              معهد الجيزة العالي للعلوم الإدارية
            </p>
            <h1 className="text-lg font-extrabold text-[#064E3B] leading-snug">
              وحدة ضمان الجودة والاعتماد
            </h1>
          </div>
        </div>

        {/* Central Value Proposition & Featured Gold Google Auth Action */}
        <div className="my-10 max-w-md">
          <p className="text-xs font-bold text-[#047857] mb-3">
            بوابة تقييم الأداء الأكاديمي · المساعد الصوتي الذكي
          </p>
          <h2 className="text-3xl sm:text-[2.15rem] font-extrabold text-[#064E3B] leading-[1.32] mb-4">
            تقييم أداء هيئة التدريس والهيئة المعاونة بصوتك في لحظات
          </h2>
          <p className="text-sm sm:text-[15px] text-[#3E5C51] leading-relaxed mb-8">
            تحدث مباشرةً مع المساعد الذكي لوحدة الجودة لتوثيق التقييمات اليومية ومستوى رضا
            الطلاب، واستخرج مصفوفة إكسيل الرسمية وتقارير الطباعة المعتمدة بضغطة زر.
          </p>

          {/* 3 Translucent Optical Glass Icon Highlights */}
          <div className="space-y-4 mb-9">
            <div className="flex items-start gap-3.5">
              <GlassIcon variant="emerald-mist" size="md">
                <Mic className="w-5 h-5" />
              </GlassIcon>
              <div>
                <h3 className="text-sm font-bold text-[#06281F]">
                  إملاء صوتي ذكي يفهم التقييم بالكامل
                </h3>
                <p className="text-xs text-[#4C6A5F] leading-relaxed mt-0.5">
                  اذكر اسم الدكتور أو المعيد والتاريخ ونسبة الأداء ورضا الطلاب، وسيتولى النظام
                  التصنيف والحفظ الفوري.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <GlassIcon variant="gold-mist" size="md">
                <FileSpreadsheet className="w-5 h-5" />
              </GlassIcon>
              <div>
                <h3 className="text-sm font-bold text-[#06281F]">
                  مصفوفة إكسيل وتصدير بنسختين + طباعة رسمية
                </h3>
                <p className="text-xs text-[#4C6A5F] leading-relaxed mt-0.5">
                  تنزيل فوري بصيغة Excel منسّقة (.xlsx) وبصيغة CSV متوافقة مع إكسيل، مع قالب
                  طباعة معتمد لوحدة الجودة.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <GlassIcon variant="crystal" size="md">
                <ShieldCheck className="w-5 h-5" />
              </GlassIcon>
              <div>
                <h3 className="text-sm font-bold text-[#06281F]">
                  حفظ سحابي فوري ومؤمّن عبر Firebase
                </h3>
                <p className="text-xs text-[#4C6A5F] leading-relaxed mt-0.5">
                  تسجيل دخول آمن بحساب Google مع عزل تام للسجلات ومزامنة لحظية لكل التقييمات
                  بين الهاتف والويب.
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-2xl bg-[#FEF2F2]/90 border border-[#DC2626]/20 text-xs font-medium text-[#991B1B] leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="btn-gold-glass w-full flex items-center justify-center gap-3 px-6 py-3.5 rounded-2xl font-extrabold text-sm disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#065F46]"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#042F24]" />
                <span>جارٍ تسجيل الدخول عبر جوجل...</span>
              </>
            ) : (
              <>
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-xs shrink-0">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                </span>
                <span>تسجيل الدخول باستخدام حساب Google</span>
              </>
            )}
          </button>
        </div>

        {/* Quiet Institutional Footer with Installed Version */}
        <div className="pt-5 border-t border-[#065F46]/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#547166]">
          <span>وحدة ضمان الجودة · معهد الجيزة العالي للعلوم الإدارية</span>
          <span
            className={`inline-flex items-center gap-1.5 font-tabular px-2.5 py-1 rounded-lg border font-extrabold text-[11px] ${
              IS_BETA_CHANNEL
                ? 'bg-[#FEF3C7] border-[#B45309]/35 text-[#78350F]'
                : 'bg-[#ECFDF5] border-[#065F46]/15 text-[#064E3B]'
            }`}
          >
            <span>
              {IS_BETA_CHANNEL ? 'بروفا' : 'الإصدار'} v{CURRENT_APP_VERSION}
            </span>
            {CURRENT_APP_VERSION_CODE > 0 && (
              <span className="text-[#9A7520]">(#{CURRENT_APP_VERSION_CODE})</span>
            )}
          </span>
        </div>
      </div>

      {/* Architectural Visual Showcase Column with Floating Glass Editorial Panel */}
      <div className="lg:col-span-7 relative min-h-[360px] lg:min-h-full overflow-hidden lg:rounded-[28px] bg-[#064E3B] shadow-[0_24px_60px_-24px_rgba(4,47,36,0.35)]">
        {!imgFailed ? (
          <img
            src={HERO_ATRIUM_SRC}
            alt="البهو المعماري لمعهد الجيزة العالي للعلوم الإدارية"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#9A7520]/70 flex items-center justify-center">
            <InstituteCrest size={120} />
          </div>
        )}

        {/* Measured Emerald Scrim for Guaranteed Contrast */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#042F24]/88 via-[#064E3B]/32 to-[#064E3B]/14"
        />

        {/* Delicate Satin Gold Architectural Hairline */}
        <div
          aria-hidden="true"
          className="absolute top-7 inset-x-8 h-px bg-gradient-to-l from-transparent via-[#F1D78C]/80 to-transparent"
        />

        {/* Floating Frosted Glass Institutional Card */}
        <div className="absolute bottom-6 inset-x-6 sm:bottom-8 sm:inset-x-8">
          <div className="max-w-xl rounded-[24px] p-6 sm:p-8 bg-[#042F24]/86 border border-white/22 shadow-[0_14px_32px_-12px_rgba(4,47,36,0.45)] text-white">
            <p className="text-xs font-bold text-[#F3DC9B] mb-2">
              الجودة الشاملة · التحول الرقمي المؤسسي
            </p>
            <h3 className="text-2xl sm:text-[1.75rem] font-extrabold leading-snug mb-3">
              منظومة ذكية لقياس وتوثيق جودة الأداء التدريسي بدقة وشفافية
            </h3>
            <p className="text-sm text-white/85 leading-relaxed">
              تجمع المنظومة بين سرعة المساعد الصوتي الشخصي ودقة مصفوفات إكسيل المعتمدة لدعم
              اتخاذ القرار الأكاديمي ورفع مستوى رضا الطلاب داخل المعهد.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
