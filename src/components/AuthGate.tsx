import { useState, type FormEvent } from 'react';
import { FileSpreadsheet, Mic, ShieldCheck, Loader2, Smartphone, ArrowLeft } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { isNativeMobileApp } from '../lib/apiConfig';
import { GlassIcon, InstituteCrest } from './GlassIcon';

const HERO_ATRIUM_SRC = '/src/assets/images/hero_campus_atrium_1796323979866.jpg';

interface AuthGateProps {
  onNativeEnter?: (displayName: string) => void;
}

export function AuthGate({ onNativeEnter }: AuthGateProps) {
  const isNative = isNativeMobileApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [evaluatorName, setEvaluatorName] = useState('مسؤول وحدة ضمان الجودة');

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر إتمام تسجيل الدخول عبر حساب جوجل.';
      const lower = msg.toLowerCase();
      if (lower.includes('popup-closed-by-user') || lower.includes('cancel') || lower.includes('12501')) {
        setError('تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. يُرجى المحاولة مرة أخرى.');
      } else if (
        isNative &&
        (lower.includes('developer_error') ||
          lower.includes('developer console') ||
          lower.includes('28444') ||
          /\b10\b/.test(lower))
      ) {
        setError(
          'بصمة الأمان (SHA-1) لهذا الإصدار غير مطابقة في Firebase Console. انسخ رمز SHA-1 المطبوع في ملخص آخر بناء على GitHub Actions وأضفه في Firebase Console ← Project Settings ← Giza Quality Android ← Add fingerprint ← Save، ثم أعد المحاولة فوراً.'
        );
      } else if (isNative && (lower.includes('12500') || lower.includes('operation-not-allowed'))) {
        setError(
          'تأكد في Firebase Console من تفعيل مزوّد Google في Authentication واختيار Support email في Project Settings، ثم أعد المحاولة.'
        );
      } else if (isNative && (lower.includes('network') || /\b7\b/.test(lower))) {
        setError('تعذر الاتصال بخوادم جوجل. يُرجى التحقق من اتصال الإنترنت ثم المحاولة مجدداً.');
      } else if (
        isNative &&
        (lower.includes('native_google_config_missing') ||
          lower.includes('not implemented') ||
          lower.includes('default firebaseapp') ||
          lower.includes('google-services') ||
          lower.includes('no credential'))
      ) {
        setError(
          'تعذر العثور على إعدادات Google Sign-In على هذا الإصدار أو لا يوجد حساب جوجل مسجّل على الهاتف. يمكنك استخدام «الدخول المباشر إلى التطبيق» أعلاه الآن.'
        );
      } else {
        console.error('Google Sign-In failed:', msg);
        const codeMatch = msg.match(/(?:auth\/[a-z-]+|\b\d{1,5}\b)/i);
        const safeCode = codeMatch ? ` (رمز: ${codeMatch[0]})` : '';
        setError(
          isNative
            ? `تعذر إتمام تسجيل الدخول بحساب جوجل على الهاتف حالياً${safeCode}. يمكنك استخدام «الدخول المباشر إلى التطبيق» أعلاه الآن.`
            : 'تعذر تسجيل الدخول بحساب جوجل حالياً. تأكد من السماح بالنوافذ المنبثقة ثم أعد المحاولة.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleNativeSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    onNativeEnter?.(evaluatorName);
  };

  return (
    <div className="min-h-screen glass-canvas grid grid-cols-1 lg:grid-cols-12 items-stretch p-0 lg:p-5 gap-5">
      {/* Primary Frosted White Glass Sign-In Column */}
      <div
        className={`lg:col-span-5 glass-panel lg:rounded-[28px] flex flex-col justify-between px-7 pb-9 sm:px-11 lg:px-12 ${
          isNative ? 'pt-14' : 'pt-[max(2.5rem,calc(env(safe-area-inset-top)+1.25rem))]'
        }`}
      >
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

        {/* Central Value Proposition & Featured Gold Auth Action */}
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
                  {isNative ? 'حفظ فوري ومستقر على الهاتف' : 'حفظ سحابي فوري ومؤمّن عبر Firebase'}
                </h3>
                <p className="text-xs text-[#4C6A5F] leading-relaxed mt-0.5">
                  {isNative
                    ? 'تُحفظ كافة التقييمات وسجلات الجودة مباشرةً على هاتفك مع إمكانية التصدير إلى إكسيل والطباعة في أي وقت.'
                    : 'تسجيل دخول آمن بحساب Google مع عزل تام للسجلات ومزامنة لحظية لكل التقييمات.'}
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

          {isNative ? (
            <form onSubmit={handleNativeSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="native-evaluator-name"
                  className="block text-xs font-bold text-[#064E3B] mb-1.5"
                >
                  اسم المسؤول / المقيّم (يظهر في التقارير الرسمية)
                </label>
                <input
                  id="native-evaluator-name"
                  type="text"
                  value={evaluatorName}
                  onChange={(e) => setEvaluatorName(e.target.value)}
                  placeholder="مثال: أ.د. / مسؤول وحدة ضمان الجودة"
                  maxLength={120}
                  className="w-full px-4 py-3 rounded-2xl bg-white/85 border border-[#065F46]/18 text-sm font-semibold text-[#06281F] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/55"
                />
              </div>
              <button
                type="submit"
                className="btn-gold-glass w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl font-extrabold text-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#065F46]"
              >
                <Smartphone className="w-5 h-5 text-[#042F24]" />
                <span>الدخول المباشر إلى التطبيق</span>
                <ArrowLeft className="w-4 h-4 text-[#042F24]" />
              </button>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="btn-frost-glass w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl font-bold text-xs text-[#064E3B] cursor-pointer"
              >
                <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shadow-xs shrink-0">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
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
                <span>تسجيل الدخول السحابي بحساب Google (Firebase)</span>
              </button>
              <p className="text-[11px] text-[#547166] leading-relaxed text-center pt-1">
                الدخول المباشر يعمل فوراً على الهاتف ويحفظ بياناتك بأمان بدون متصفح خارجي
              </p>
            </form>
          ) : (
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
          )}
        </div>

        {/* Quiet Institutional Footer */}
        <div className="pt-5 border-t border-[#065F46]/10 flex items-center justify-between text-xs text-[#547166]">
          <span>وحدة ضمان الجودة · معهد الجيزة العالي للعلوم الإدارية</span>
          <span className="text-[#9A7520] font-bold">التميز الأكاديمي</span>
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
          <div className="max-w-xl rounded-[24px] p-6 sm:p-8 bg-[#042F24]/56 backdrop-blur-2xl border border-white/25 shadow-[0_18px_40px_-14px_rgba(4,47,36,0.48)] text-white">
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
