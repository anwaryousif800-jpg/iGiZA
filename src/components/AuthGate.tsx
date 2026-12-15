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
    <div className="min-h-screen glass-auth-canvas relative overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch p-0 lg:p-6 gap-6">
      {/* Stationary Luminous Depth Fields Behind the Glass Panels (Zero Animation Overhead) */}
      <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-28 -right-20 w-[440px] h-[440px] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,rgba(4,120,87,0.08)_46%,transparent_72%)]" />
        <div className="absolute top-[38%] right-[28%] w-[360px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(212,175,74,0.26)_0%,rgba(243,220,155,0.08)_48%,transparent_72%)]" />
        <div className="absolute -bottom-24 right-[10%] w-[420px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(6,95,70,0.22)_0%,transparent_70%)]" />
      </div>

      {/* Primary Crystal Frosted Glass Sign-In Column */}
      <div className="lg:col-span-5 relative z-10 glass-panel lg:rounded-[30px] overflow-hidden flex flex-col justify-between px-6 pb-8 sm:px-10 lg:px-11 pt-[max(2.25rem,calc(env(safe-area-inset-top)+1.25rem))]">
        {/* Top Refractive Gold-Crystal Specular Rim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-10 h-[2px] bg-gradient-to-l from-transparent via-[#D4AF4A]/75 to-transparent"
        />

        {/* Top Institutional Identity */}
        <div className="flex items-center gap-3.5 relative z-10">
          <InstituteCrest size={54} />
          <div>
            <p className="text-xs font-extrabold text-[#9A7520]">
              معهد الجيزة العالي للعلوم الإدارية
            </p>
            <h1 className="text-lg font-extrabold text-[#042F24] leading-snug">
              وحدة ضمان الجودة والاعتماد
            </h1>
          </div>
        </div>

        {/* Central Value Proposition & Featured Liquid-Gold Google Auth Action */}
        <div className="my-8 sm:my-10 max-w-md relative z-10">
          <p className="text-xs font-extrabold text-[#047857] mb-3">
            بوابة تقييم الأداء الأكاديمي · المساعد الصوتي الذكي
          </p>
          <h2 className="text-[1.85rem] sm:text-[2.2rem] font-extrabold text-[#042F24] leading-[1.3] mb-4">
            تقييم أداء هيئة التدريس والهيئة المعاونة بصوتك في لحظات
          </h2>
          <p className="text-sm sm:text-[15px] text-[#2F4E43] leading-relaxed mb-7">
            تحدث مباشرةً مع المساعد الذكي لوحدة الجودة لتوثيق التقييمات اليومية ومستوى رضا
            الطلاب، واستخرج مصفوفة إكسيل الرسمية وتقارير الطباعة المعتمدة بضغطة زر.
          </p>

          {/* 3 Translucent Frosted Glass Feature Strips */}
          <div className="space-y-3 mb-8">
            <div className="glass-strip rounded-2xl p-3.5 flex items-start gap-3.5 transition-transform duration-150 hover:-translate-y-0.5">
              <GlassIcon variant="emerald-mist" size="md">
                <Mic className="w-5 h-5" />
              </GlassIcon>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#042F24]">
                  إملاء صوتي ذكي يفهم التقييم بالكامل
                </h3>
                <p className="text-xs text-[#3F5D52] leading-relaxed mt-0.5">
                  اذكر اسم الدكتور أو المعيد والتاريخ ونسبة الأداء ورضا الطلاب، وسيتولى النظام
                  التصنيف والحفظ الفوري.
                </p>
              </div>
            </div>

            <div className="glass-strip rounded-2xl p-3.5 flex items-start gap-3.5 transition-transform duration-150 hover:-translate-y-0.5">
              <GlassIcon variant="gold-mist" size="md">
                <FileSpreadsheet className="w-5 h-5" />
              </GlassIcon>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#042F24]">
                  مصفوفة إكسيل وتصدير بنسختين + طباعة رسمية
                </h3>
                <p className="text-xs text-[#3F5D52] leading-relaxed mt-0.5">
                  تنزيل فوري بصيغة Excel منسّقة (.xlsx) وبصيغة CSV متوافقة مع إكسيل، مع قالب
                  طباعة معتمد لوحدة الجودة.
                </p>
              </div>
            </div>

            <div className="glass-strip rounded-2xl p-3.5 flex items-start gap-3.5 transition-transform duration-150 hover:-translate-y-0.5">
              <GlassIcon variant="crystal" size="md">
                <ShieldCheck className="w-5 h-5" />
              </GlassIcon>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#042F24]">
                  حفظ سحابي فوري ومؤمّن عبر Firebase
                </h3>
                <p className="text-xs text-[#3F5D52] leading-relaxed mt-0.5">
                  تسجيل دخول آمن بحساب Google مع عزل تام للسجلات ومزامنة لحظية لكل التقييمات
                  بين الهاتف والويب.
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-2xl bg-[#FEF2F2]/85 backdrop-blur-md border border-[#DC2626]/25 text-xs font-semibold text-[#991B1B] leading-relaxed shadow-xs"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="btn-gold-glass w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl font-extrabold text-sm sm:text-[15px] disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#065F46]"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#042F24]" />
                <span>جارٍ تسجيل الدخول عبر جوجل...</span>
              </>
            ) : (
              <>
                <span className="w-7 h-7 rounded-full bg-white/95 ring-1 ring-[#042F24]/10 flex items-center justify-center shadow-xs shrink-0">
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

        {/* Quiet Institutional Footer with Frosted Version Tag */}
        <div className="pt-5 border-t border-[#065F46]/12 flex flex-wrap items-center justify-between gap-2 text-xs text-[#436156] relative z-10">
          <span>وحدة ضمان الجودة · معهد الجيزة العالي للعلوم الإدارية</span>
          <span
            className={`inline-flex items-center gap-1.5 font-tabular px-2.5 py-1 rounded-xl border font-extrabold text-[11px] backdrop-blur-sm ${
              IS_BETA_CHANNEL
                ? 'bg-[#FEF3C7]/80 border-[#B45309]/30 text-[#78350F]'
                : 'bg-white/70 border-[#065F46]/18 text-[#064E3B]'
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

      {/* Architectural Visual Showcase Column with True Smoked-Emerald Frosted Glass */}
      <div className="lg:col-span-7 relative z-10 min-h-[380px] lg:min-h-full overflow-hidden lg:rounded-[30px] bg-[#042F24] ring-1 ring-white/75 shadow-[0_28px_68px_-24px_rgba(4,47,36,0.44)]">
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

        {/* Measured Emerald Scrim Preserving Daylight Glass Roof Luminosity */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#042F24]/82 via-[#064E3B]/20 to-[#042F24]/22"
        />

        {/* Inner Architectural Crystal Frame Highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 lg:rounded-[30px] ring-1 ring-inset ring-white/30"
        />

        {/* Top Floating Smoked-Glass Accreditation Bar */}
        <div className="hidden sm:block absolute top-6 inset-x-7">
          <div className="glass-dark-sheet rounded-2xl px-5 py-3 flex items-center justify-between gap-4 text-xs">
            <span className="font-extrabold text-white/95">
              معهد الجيزة العالي للعلوم الإدارية
            </span>
            <span className="font-bold text-[#F3DC9B]">
              منظومة الجودة والاعتماد الأكاديمي
            </span>
          </div>
        </div>

        {/* Bottom Floating Smoked-Emerald Frosted Glass Editorial Panel */}
        <div className="absolute bottom-6 inset-x-5 sm:bottom-8 sm:inset-x-8">
          <div className="glass-dark-sheet relative overflow-hidden max-w-xl rounded-[26px] p-6 sm:p-8 text-white">
            {/* Specular Satin Gold Top Edge Glint */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-8 h-px bg-gradient-to-l from-transparent via-[#F3DC9B]/85 to-transparent"
            />
            <p className="text-xs font-extrabold text-[#F3DC9B] mb-2">
              الجودة الشاملة · التحول الرقمي المؤسسي
            </p>
            <h3 className="text-2xl sm:text-[1.8rem] font-extrabold leading-snug mb-3 text-white">
              منظومة ذكية لقياس وتوثيق جودة الأداء التدريسي بدقة وشفافية
            </h3>
            <p className="text-sm text-white/90 leading-relaxed">
              تجمع المنظومة بين سرعة المساعد الصوتي الشخصي ودقة مصفوفات إكسيل المعتمدة لدعم
              اتخاذ القرار الأكاديمي ورفع مستوى رضا الطلاب داخل المعهد.
            </p>
            <div className="mt-5 pt-4 border-t border-white/18 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold text-[#F3DC9B]/95">
              <span>إملاء صوتي فوري</span>
              <span className="text-white/40">·</span>
              <span>مصفوفات إكسيل معتمدة</span>
              <span className="text-white/40">·</span>
              <span>مزامنة سحابية مؤمّنة</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
