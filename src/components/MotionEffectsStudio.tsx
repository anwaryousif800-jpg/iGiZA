import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleDot,
  Gauge,
  Layers,
  MousePointerClick,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_MOTION_PREFERENCES,
  MOTION_SPEED_OPTIONS,
  MOTION_STYLE_PRESETS,
  PAGE_TRANSITION_OPTIONS,
  getMotionDurationSec,
  getPageTransitionLabel,
  getPageTransitionMotionVariants,
  resolveTransitionForStep,
  type ConcretePageTransition,
  type MotionPreferences,
  type PageTransitionEffect,
} from '../lib/motionEffects';
import { GlassIcon, InstituteCrest } from './GlassIcon';

interface MotionEffectsStudioProps {
  prefs: MotionPreferences;
  onUpdatePrefs: (next: MotionPreferences) => void;
  onReplaySampleNotification?: (
    anim:
      | 'slide'
      | 'slide_bottom'
      | 'slide_right'
      | 'slide_left'
      | 'circle_reveal'
      | 'bounce'
  ) => void;
}

function renderDirectionIcon(id: PageTransitionEffect) {
  switch (id) {
    case 'from_top':
      return <ArrowDown className="w-4 h-4" />;
    case 'from_bottom':
      return <ArrowUp className="w-4 h-4" />;
    case 'from_right':
      return <ArrowLeft className="w-4 h-4" />;
    case 'from_left':
      return <ArrowRight className="w-4 h-4" />;
    case 'circle_reveal':
      return <CircleDot className="w-4 h-4" />;
    case 'zoom_pop':
      return <Zap className="w-4 h-4" />;
    case 'auto_mix':
      return <Shuffle className="w-4 h-4" />;
    case 'none':
    default:
      return <Layers className="w-4 h-4" />;
  }
}

export function MotionEffectsStudio({
  prefs,
  onUpdatePrefs,
  onReplaySampleNotification,
}: MotionEffectsStudioProps) {
  const [previewStep, setPreviewStep] = useState(1);
  const [previewModeOverride, setPreviewModeOverride] = useState<ConcretePageTransition | null>(
    null
  );
  const [stageHaloKey, setStageHaloKey] = useState(0);

  const patchPrefs = (patch: Partial<MotionPreferences>, replay = false) => {
    const next: MotionPreferences = { ...prefs, ...patch };
    onUpdatePrefs(next);
    if (replay) {
      setPreviewModeOverride(null);
      setPreviewStep((s) => s + 1);
      if (next.enabled && next.transitionHalo) {
        setStageHaloKey((k) => k + 1);
      }
    }
  };

  const activePreviewTransition: ConcretePageTransition =
    previewModeOverride ??
    (prefs.enabled
      ? resolveTransitionForStep(prefs.pageTransition, previewStep)
      : 'none');

  const durationSec = getMotionDurationSec(prefs.speed);
  const stageMotion = getPageTransitionMotionVariants(activePreviewTransition, durationSec);

  const handleQuickDemo = (mode: ConcretePageTransition) => {
    setPreviewModeOverride(mode);
    setPreviewStep((s) => s + 1);
    setStageHaloKey((k) => k + 1);
  };

  const mapToNotifAnim = (
    mode: ConcretePageTransition
  ): 'slide' | 'slide_bottom' | 'slide_right' | 'slide_left' | 'circle_reveal' | 'bounce' => {
    switch (mode) {
      case 'from_top':
        return 'slide';
      case 'from_bottom':
        return 'slide_bottom';
      case 'from_right':
        return 'slide_right';
      case 'from_left':
        return 'slide_left';
      case 'circle_reveal':
        return 'circle_reveal';
      default:
        return 'bounce';
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Studio Header Card */}
      <section className="glass-panel rounded-[26px] p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <GlassIcon variant="gold" size="md">
              <Sparkles className="w-5 h-5 text-[#042F24]" />
            </GlassIcon>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#064E3B]">
                استوديو الحركات والافكتات البصرية
              </h2>
              <p className="text-xs sm:text-sm text-[#4C6A5F] mt-1 leading-relaxed">
                تحكّم بالكامل في حركات الدخول والخروج (من فوق، من تحت، من اليمين، من العرض/اليسار، ودائرة تظهر وتختفي) مع مؤثرات الدوائر المضيئة داخل التطبيق.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => patchPrefs({ enabled: !prefs.enabled }, true)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                prefs.enabled
                  ? 'bg-[#064E3B] text-[#F3DC9B] shadow-[0_8px_18px_-10px_rgba(4,47,36,0.5)]'
                  : 'bg-[#F3F4F6] text-[#4B5563] border border-gray-300'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{prefs.enabled ? 'الحركات مفعّلة' : 'الحركات متوقفة'}</span>
            </button>

            <button
              type="button"
              onClick={() => patchPrefs(DEFAULT_MOTION_PREFERENCES, true)}
              className="btn-frost-glass inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#065F46]" />
              <span>استعادة الافتراضي</span>
            </button>
          </div>
        </div>

        {/* Quick Presets Row */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {MOTION_STYLE_PRESETS.map((preset) => {
            const isSelected =
              prefs.enabled === preset.patch.enabled &&
              prefs.pageTransition === preset.patch.pageTransition &&
              prefs.speed === preset.patch.speed;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patchPrefs(preset.patch, true)}
                className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#064E3B] text-white border-[#F1D78C] shadow-[0_10px_22px_-12px_rgba(4,47,36,0.55)]'
                    : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">{preset.label}</span>
                  <Wand2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-[#F3DC9B]' : 'text-[#065F46]'
                    }`}
                  />
                </div>
                <p
                  className={`text-[11px] mt-1 leading-relaxed ${
                    isSelected ? 'text-[#F3DC9B]/90' : 'text-[#547166]'
                  }`}
                >
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Live Interactive Preview Stage */}
        <section className="lg:col-span-5 lg:sticky lg:top-20 glass-panel rounded-[26px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#064E3B]">مسرح التجربة المباشرة</h3>
              <p className="text-[11px] text-[#547166] mt-0.5">
                اضغط أي اتجاه بالأسفل لمشاهدة الحركة والدائرة مباشرة
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewModeOverride(null);
                setPreviewStep((s) => s + 1);
                setStageHaloKey((k) => k + 1);
              }}
              className="btn-gold-glass inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>إعادة الحركة</span>
            </button>
          </div>

          {/* Animated Stage Frame */}
          <div className="relative h-[260px] rounded-[22px] overflow-hidden border border-[#065F46]/16 bg-gradient-to-br from-[#F4FAF7] via-white to-[#FCF8EC] flex items-center justify-center p-5">
            {/* Mini Ambient Circles Inside Preview */}
            {prefs.enabled && prefs.floatingCircles && (
              <>
                <span className="motion-stage-orb motion-stage-orb-1" />
                <span className="motion-stage-orb motion-stage-orb-2" />
              </>
            )}

            {/* Stage Transition Circle Halo */}
            {prefs.enabled && prefs.transitionHalo && stageHaloKey > 0 && (
              <span key={`stage-halo-${stageHaloKey}`} className="motion-stage-halo" />
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={`preview-card-${previewStep}-${activePreviewTransition}`}
                initial={stageMotion.initial}
                animate={stageMotion.animate}
                exit={stageMotion.exit}
                transition={stageMotion.transition}
                className="relative z-10 w-full max-w-[300px] rounded-2xl bg-gradient-to-l from-[#064E3B] to-[#04664A] text-white p-4 shadow-[0_18px_36px_-14px_rgba(4,47,36,0.48)] border border-[#F3DC9B]/45"
              >
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <InstituteCrest size={38} />
                    {prefs.enabled && (
                      <span className="notif-fx-pulse-ring" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-[#F3DC9B]">
                      {getPageTransitionLabel(activePreviewTransition)}
                    </p>
                    <h4 className="text-sm font-extrabold text-white mt-0.5 truncate">
                      وحدة ضمان الجودة — معهد الجيزة
                    </h4>
                  </div>
                </div>
                <p className="text-[11px] text-white/85 mt-3 leading-relaxed">
                  هكذا تتحرك الصفحات والبطاقات والإشعارات بسلاسة فائقة على هاتفك والكمبيوتر.
                </p>
                <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[10px] text-[#F3DC9B]">
                  <span>السرعة: {MOTION_SPEED_OPTIONS.find((s) => s.id === prefs.speed)?.label}</span>
                  <span>
                    {prefs.floatingCircles ? 'الدوائر مفعّلة' : 'بدون دوائر'}
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Quick Live Direction Buttons */}
          <div>
            <p className="text-[11px] font-extrabold text-[#064E3B] mb-2">
              جرّب كل حركة فوراً على المسرح:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'from_top', label: 'من فوق' },
                  { id: 'from_bottom', label: 'من تحت' },
                  { id: 'from_right', label: 'من اليمين' },
                  { id: 'from_left', label: 'من العرض' },
                  { id: 'circle_reveal', label: 'دائرة تظهر وتختفي' },
                  { id: 'zoom_pop', label: 'تكبير مرن' },
                ] as Array<{ id: ConcretePageTransition; label: string }>
              ).map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => handleQuickDemo(demo.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer ${
                    activePreviewTransition === demo.id
                      ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B]'
                      : 'bg-white text-[#064E3B] border-[#065F46]/16 hover:bg-[#ECFDF5]'
                  }`}
                >
                  {renderDirectionIcon(demo.id)}
                  <span className="truncate">{demo.label}</span>
                </button>
              ))}
            </div>
          </div>

          {onReplaySampleNotification && (
            <button
              type="button"
              onClick={() => onReplaySampleNotification(mapToNotifAnim(activePreviewTransition))}
              className="btn-emerald-glass w-full py-2.5 px-4 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#F3DC9B]" />
              <span>تجربة نفس الحركة على إشعار حي الآن</span>
            </button>
          )}
        </section>

        {/* Controls Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Page & Tab Transition Style */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <GlassIcon variant="emerald-mist" size="sm">
                <Shuffle className="w-4 h-4 text-[#065F46]" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  1. اتجاه حركة الصفحات والتبويبات
                </h3>
                <p className="text-xs text-[#547166]">
                  اختر طريقة ظهور المحتوى عند التنقل بين الأقسام (أو اتركه متنوعاً تلقائياً)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PAGE_TRANSITION_OPTIONS.map((opt) => {
                const active = prefs.pageTransition === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patchPrefs({ enabled: true, pageTransition: opt.id }, true)}
                    className={`flex items-start gap-3 p-3.5 rounded-2xl border text-right transition-all cursor-pointer ${
                      active
                        ? 'bg-[#064E3B] text-white border-[#F1D78C] shadow-[0_10px_22px_-12px_rgba(4,47,36,0.5)]'
                        : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-white/15 text-[#F3DC9B]'
                          : 'bg-[#ECFDF5] text-[#065F46]'
                      }`}
                    >
                      {renderDirectionIcon(opt.id)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold">{opt.label}</div>
                      <div
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? 'text-[#F3DC9B]/90' : 'text-[#547166]'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Circles & Interactive Visual Effects */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <GlassIcon variant="gold-mist" size="sm">
                <CircleDot className="w-4 h-4 text-[#9A7520]" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  2. مؤثرات الدوائر التي تظهر وتختفي والحركات التفاعلية
                </h3>
                <p className="text-xs text-[#547166]">
                  مؤثرات خفيفة تعمل بسلاسة عالية بدون إبطاء الهاتف أو الكمبيوتر
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-[#065F46]/14 cursor-pointer hover:bg-[#F7FBF9]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <CircleDot className="w-4 h-4 text-[#065F46] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-[#064E3B]">
                      دوائر ضوئية تظهر وتختفي بالخلفية
                    </div>
                    <div className="text-[11px] text-[#547166] mt-0.5">
                      دوائر زمردية وذهبية ناعمة تتنفس وتختفي بهدوء
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.floatingCircles}
                  onChange={(e) => patchPrefs({ floatingCircles: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] shrink-0 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-[#065F46]/14 cursor-pointer hover:bg-[#F7FBF9]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <MousePointerClick className="w-4 h-4 text-[#9A7520] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-[#064E3B]">
                      دائرة تتوسع وتختفي عند كل لمسة
                    </div>
                    <div className="text-[11px] text-[#547166] mt-0.5">
                      موجة دائرية جميلة تظهر مكان النقر أو اللمس
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.tapRippleCircle}
                  onChange={(e) => patchPrefs({ tapRippleCircle: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] shrink-0 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-[#065F46]/14 cursor-pointer hover:bg-[#F7FBF9]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Sparkles className="w-4 h-4 text-[#065F46] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-[#064E3B]">
                      هالة دائرية لحظة تبديل الصفحات
                    </div>
                    <div className="text-[11px] text-[#547166] mt-0.5">
                      دائرة ضوئية سريعة تتفتح وتختفي مع كل انتقال
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.transitionHalo}
                  onChange={(e) => patchPrefs({ transitionHalo: e.target.checked }, true)}
                  className="w-4 h-4 accent-[#065F46] shrink-0 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-[#065F46]/14 cursor-pointer hover:bg-[#F7FBF9]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Layers className="w-4 h-4 text-[#9A7520] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-[#064E3B]">
                      حركة دخول وتفاعل بطاقات المؤشرات
                    </div>
                    <div className="text-[11px] text-[#547166] mt-0.5">
                      ظهور متتابع وارتفاع لطيف لبطاقات الإحصائيات
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.cardEntrance}
                  onChange={(e) => patchPrefs({ cardEntrance: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] shrink-0 cursor-pointer"
                />
              </label>
            </div>
          </section>

          {/* 3. Motion Speed */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-3.5">
            <div className="flex items-center gap-3">
              <GlassIcon variant="crystal" size="sm">
                <Gauge className="w-4 h-4 text-[#065F46]" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">3. سرعة وإيقاع الحركات</h3>
                <p className="text-xs text-[#547166]">
                  اختر الإيقاع المريح لك بين السرعة الفائقة والنعومة السينمائية
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {MOTION_SPEED_OPTIONS.map((sp) => {
                const active = prefs.speed === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => patchPrefs({ speed: sp.id }, true)}
                    className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer ${
                      active
                        ? 'bg-[#064E3B] text-white border-[#064E3B]'
                        : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{sp.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? 'text-[#F3DC9B]' : 'text-[#547166]'
                      }`}
                    >
                      {sp.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
