import { useRef, useState, type ChangeEvent } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  LayoutTemplate,
  Megaphone,
  Music,
  Palette,
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  BUILTIN_RINGTONES,
  DEFAULT_NOTIFICATION_PREFERENCES,
  MAX_CUSTOM_AUDIO_BYTES,
  NOTIFICATION_STYLE_PRESETS,
  NOTIFICATION_THEMES,
  getRingtoneLabel,
  playNotificationRingtone,
  triggerNotificationVibration,
  type NotificationAnimation,
  type NotificationCardStyle,
  type NotificationIconStyle,
  type NotificationPosition,
  type NotificationPreferences,
  type NotificationSize,
} from '../lib/notificationPreferences';
import { GlassIcon, InstituteCrest } from './GlassIcon';
import {
  NotificationCardPreview,
  type LiveNotificationPayload,
} from './CustomNotificationOverlay';

interface NotificationStudioViewProps {
  prefs: NotificationPreferences;
  onUpdatePrefs: (next: NotificationPreferences) => void;
  onTriggerTestNotification: (kind: 'toast' | 'urgent') => void;
}

const CARD_STYLE_OPTIONS: Array<{
  id: NotificationCardStyle;
  label: string;
  hint: string;
}> = [
  { id: 'modern_card', label: 'بطاقة عصرية', hint: 'حواف ناعمة وأنيقة' },
  { id: 'floating_pill', label: 'شريط انسيابي', hint: 'دائري ناعم وعصري' },
  { id: 'bordered_ribbon', label: 'شريط جانبي رسمي', hint: 'خط ملون بارز على اليمين' },
  { id: 'glass_spotlight', label: 'إطار مضيء بارز', hint: 'هالة ذهبية ملفتة للعين' },
];

const ICON_OPTIONS: Array<{
  id: NotificationIconStyle;
  label: string;
}> = [
  { id: 'bell', label: 'جرس' },
  { id: 'megaphone', label: 'مكبر الإدارة' },
  { id: 'sparkles', label: 'نجوم' },
  { id: 'crest', label: 'شعار المعهد' },
  { id: 'check', label: 'علامة اعتماد' },
];

const SIZE_OPTIONS: Array<{
  id: NotificationSize;
  label: string;
  hint: string;
}> = [
  { id: 'compact', label: 'مضغوط', hint: 'صغير وغير مزعج' },
  { id: 'normal', label: 'متوسط', hint: 'متوازن ومثالي' },
  { id: 'large', label: 'كبير وواضح', hint: 'مقروء من بعيد' },
];

const ANIMATION_OPTIONS: Array<{
  id: NotificationAnimation;
  label: string;
  hint: string;
}> = [
  { id: 'slide', label: 'انزلاق ناعم', hint: 'دخول سلس من الأعلى' },
  { id: 'pop', label: 'ظهور مرن', hint: 'تكبير سريع وحيوي' },
  { id: 'fade', label: 'تلاشي هادئ', hint: 'ظهور ناعم بدون حركة' },
  { id: 'bounce', label: 'ارتداد حيوي', hint: 'حركة لافتة للانتباه' },
];

const POSITION_GRID: Array<{
  id: NotificationPosition;
  label: string;
  stageAlign: string;
}> = [
  { id: 'top-right', label: 'أعلى اليمين', stageAlign: 'items-start justify-start' },
  { id: 'top-center', label: 'أعلى المنتصف', stageAlign: 'items-start justify-center' },
  { id: 'top-left', label: 'أعلى اليسار', stageAlign: 'items-start justify-end' },
  { id: 'bottom-right', label: 'أسفل اليمين', stageAlign: 'items-end justify-start' },
  { id: 'bottom-center', label: 'أسفل المنتصف', stageAlign: 'items-end justify-center' },
  { id: 'bottom-left', label: 'أسفل اليسار', stageAlign: 'items-end justify-end' },
];

export function NotificationStudioView({
  prefs,
  onUpdatePrefs,
  onTriggerTestNotification,
}: NotificationStudioViewProps) {
  const [previewKind, setPreviewKind] = useState<'toast' | 'admin' | 'urgent'>('admin');
  const [replayCounter, setReplayCounter] = useState(1);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const patchPrefs = (patch: Partial<NotificationPreferences>, replayAnim = false) => {
    const next = { ...prefs, ...patch };
    onUpdatePrefs(next);
    if (replayAnim) {
      setReplayCounter((c) => c + 1);
    }
  };

  const handleSelectRingtone = (ringtoneId: NotificationPreferences['ringtone']) => {
    const next = { ...prefs, ringtone: ringtoneId };
    onUpdatePrefs(next);
    playNotificationRingtone(ringtoneId, next.volume, next.customAudioDataUrl);
  };

  const handleUploadCustomAudio = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('audio/')) {
      setUploadError('يرجى اختيار ملف صوتي صالح (MP3 أو WAV أو OGG أو M4A).');
      return;
    }

    if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
      setUploadError(
        'حجم النغمة أكبر من 400 كيلوبايت. يُرجى اختيار نغمة إشعار قصيرة (ثانيتين إلى 6 ثوانٍ) لتعمل بسرعة وبدون استهلاك الذاكرة.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:audio/')) {
        setUploadError('تعذر قراءة الملف الصوتي. جرّب ملف MP3 أو WAV.');
        return;
      }
      const next: NotificationPreferences = {
        ...prefs,
        ringtone: 'custom_audio',
        customAudioDataUrl: dataUrl,
        customAudioName: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'نغمتي المخصصة',
      };
      onUpdatePrefs(next);
      playNotificationRingtone('custom_audio', next.volume, dataUrl);
    };
    reader.onerror = () => {
      setUploadError('حدث خطأ أثناء تحميل الملف الصوتي.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveCustomAudio = () => {
    setUploadError(null);
    patchPrefs({
      customAudioDataUrl: '',
      customAudioName: '',
      ringtone: prefs.ringtone === 'custom_audio' ? 'emerald_chime' : prefs.ringtone,
    });
  };

  const handleApplyPreset = (presetPatch: Partial<NotificationPreferences>) => {
    const next: NotificationPreferences = { ...prefs, ...presetPatch };
    onUpdatePrefs(next);
    setReplayCounter((c) => c + 1);
    playNotificationRingtone(next.ringtone, next.volume, next.customAudioDataUrl);
  };

  const handleResetDefaults = () => {
    setUploadError(null);
    onUpdatePrefs({ ...DEFAULT_NOTIFICATION_PREFERENCES });
    setReplayCounter((c) => c + 1);
    playNotificationRingtone(
      DEFAULT_NOTIFICATION_PREFERENCES.ringtone,
      DEFAULT_NOTIFICATION_PREFERENCES.volume
    );
  };

  const currentStageAlign =
    POSITION_GRID.find((p) => p.id === prefs.position)?.stageAlign ?? 'items-end justify-end';

  const previewNotification: LiveNotificationPayload =
    previewKind === 'urgent'
      ? {
          id: `preview-urgent-${replayCounter}`,
          title: 'تنبيه عاجل من وحدة ضمان الجودة',
          message: 'يرجى مراجعة التقييمات المسجلة اليوم وتصدير تقرير إكسيل قبل نهاية الدوام.',
          kind: 'urgent',
          timestamp: 'الآن',
        }
      : previewKind === 'admin'
        ? {
            id: `preview-admin-${replayCounter}`,
            title: 'رسالة جديدة من إدارة المعهد',
            message: 'تم اعتماد تحديث منظومة التقييمات بنجاح — كل التعديلات محفوظة سحابياً.',
            kind: 'admin',
            timestamp: 'الآن',
          }
        : {
            id: `preview-toast-${replayCounter}`,
            title: 'تم الحفظ بنجاح',
            message: 'تم تسجيل وحفظ تقييم جديد في قاعدة بيانات وحدة الجودة.',
            kind: 'toast',
            timestamp: 'الآن',
          };

  return (
    <div className="space-y-6">
      {/* Header & Quick 1-Click Presets */}
      <section className="glass-panel rounded-[26px] p-5 sm:p-6 border border-[#C8A24A]/35">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#065F46]/12">
          <div className="flex items-start sm:items-center gap-3.5">
            <GlassIcon variant="gold-mist" size="md">
              <BellRing className="w-5 h-5" />
            </GlassIcon>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#064E3B]">
                استوديو تخصيص الإشعارات والنغمات
              </h2>
              <p className="text-xs sm:text-[13px] text-[#4C6A5F] mt-1">
                تحكّم بالكامل في شكل ولون وحجم وموقع وحركة الإشعارات، واختر نغمة التنبيه أو ارفع نغمتك الخاصة وجرّبها مباشرة.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="btn-frost-glass inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold self-start lg:self-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#065F46]" />
            <span>استعادة الافتراضي</span>
          </button>
        </div>

        {/* Presets Bar */}
        <div className="mt-4">
          <p className="text-xs font-extrabold text-[#064E3B] mb-2.5 flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-[#9A7520]" />
            <span>قوالب جاهزة بضغطة واحدة (تغيّر الشكل والنغمة معاً):</span>
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {NOTIFICATION_STYLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.patch)}
                className="text-right p-3 rounded-2xl bg-white hover:bg-[#ECFDF5] border border-[#065F46]/14 hover:border-[#C8A24A]/60 transition-colors cursor-pointer"
              >
                <div className="text-xs font-extrabold text-[#064E3B]">{preset.label}</div>
                <div className="text-[11px] text-[#547166] mt-0.5 leading-snug">
                  {preset.description}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Split: Interactive Live Stage + Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Interactive Preview Stage (Sticky on Desktop) */}
        <section className="xl:col-span-5 xl:sticky xl:top-20 glass-panel rounded-[26px] p-5 border border-[#065F46]/15 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#064E3B]">المعاينة المباشرة لشكل الإشعار</h3>
              <p className="text-[11px] text-[#547166] mt-0.5">
                النغمة الحالية: <span className="font-bold text-[#065F46]">{getRingtoneLabel(prefs)}</span> · الصوت{' '}
                <span className="font-tabular font-bold">{prefs.volume}%</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setReplayCounter((c) => c + 1);
                playNotificationRingtone(prefs.ringtone, prefs.volume, prefs.customAudioDataUrl);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#064E3B] text-[11px] font-extrabold border border-[#065F46]/15 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>إعادة الحركة</span>
            </button>
          </div>

          {/* Preview Sample Type Switcher */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F2F7F4] border border-[#065F46]/10">
            {(
              [
                { id: 'toast', label: 'إشعار حفظ' },
                { id: 'admin', label: 'رسالة إدارة' },
                { id: 'urgent', label: 'تنبيه عاجل' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPreviewKind(tab.id);
                  setReplayCounter((c) => c + 1);
                }}
                className={`py-1.5 px-2 rounded-xl text-[11px] font-extrabold transition-colors cursor-pointer ${
                  previewKind === tab.id
                    ? 'bg-[#064E3B] text-[#F3DC9B]'
                    : 'text-[#4C6A5F] hover:text-[#064E3B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Mini Simulated App Viewport reflecting real screen position */}
          <div className="relative rounded-2xl border border-[#065F46]/18 bg-gradient-to-br from-[#F4FAF7] via-[#FFFFFF] to-[#FCF8EC] p-3.5 min-h-[250px] flex flex-col justify-between overflow-hidden">
            {/* Fake decorative top bar */}
            <div className="flex items-center justify-between pb-2 border-b border-[#065F46]/10 opacity-60 pointer-events-none">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#065F46]" />
                <span className="w-2 h-2 rounded-full bg-[#D4AF4A]" />
                <span className="w-2 h-2 rounded-full bg-[#94A3B8]" />
              </div>
              <span className="text-[10px] font-bold text-[#547166]">شاشة البرنامج</span>
            </div>

            {/* Live Positioned Preview Container */}
            <div className={`flex-1 flex py-3 ${currentStageAlign}`}>
              <NotificationCardPreview
                notification={previewNotification}
                prefs={prefs}
                isPreview
              />
            </div>

            <div className="text-[10px] text-center text-[#5F7B70] pt-1 border-t border-[#065F46]/8">
              الموقع المختار:{' '}
              <span className="font-bold text-[#064E3B]">
                {POSITION_GRID.find((p) => p.id === prefs.position)?.label}
              </span>{' '}
              · مدة البقاء: <span className="font-bold font-tabular">{prefs.durationSec} ثوانٍ</span>
            </div>
          </div>

          {/* Real Screen Live Test Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onTriggerTestNotification('toast')}
              className="btn-gold-glass flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold cursor-pointer"
            >
              <BellRing className="w-4 h-4 text-[#042F24]" />
              <span>جرّب الإشعار الفعلي بالصوت</span>
            </button>
            <button
              type="button"
              onClick={() => onTriggerTestNotification('urgent')}
              className="btn-emerald-glass flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-[#F3DC9B]" />
              <span>جرّب إشعار إداري عاجل</span>
            </button>
          </div>
        </section>

        {/* Controls Column */}
        <div className="xl:col-span-7 space-y-6">
          {/* SECTION 1: Ringtones, Custom Audio Upload, Volume & Sound Rules */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <GlassIcon variant="emerald-mist" size="sm">
                <Music className="w-4 h-4" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  1. نغمة الإشعار والصوت والاهتزاز
                </h3>
                <p className="text-xs text-[#547166]">
                  اضغط على أي نغمة لاختيارها وسماعها فوراً (تعمل بدون إنترنت على الهاتف والكمبيوتر)
                </p>
              </div>
            </div>

            {/* Built-in Ringtones Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BUILTIN_RINGTONES.map((ring) => {
                const selected = prefs.ringtone === ring.id;
                return (
                  <div
                    key={ring.id}
                    onClick={() => handleSelectRingtone(ring.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectRingtone(ring.id);
                      }
                    }}
                    className={`flex items-center justify-between gap-2.5 p-3 rounded-2xl border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#064E3B] text-white border-[#F1D78C] shadow-[0_10px_20px_-12px_rgba(4,47,36,0.5)]'
                        : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {selected && <Check className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />}
                        <span className="text-xs font-extrabold truncate">{ring.label}</span>
                      </div>
                      <p
                        className={`text-[11px] mt-0.5 truncate ${
                          selected ? 'text-[#F3DC9B]/85' : 'text-[#547166]'
                        }`}
                      >
                        {ring.description}
                      </p>
                    </div>

                    {ring.id !== 'silent' ? (
                      <button
                        type="button"
                        aria-label={`تشغيل ${ring.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          playNotificationRingtone(ring.id, prefs.volume);
                        }}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-white/15 hover:bg-white/25 text-[#F3DC9B]'
                            : 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46]'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                    ) : (
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          selected ? 'bg-white/15 text-[#F3DC9B]' : 'bg-[#F3F4F6] text-[#6B7280]'
                        }`}
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Custom Ringtone Upload Box */}
            <div
              className={`rounded-2xl p-4 border ${
                prefs.ringtone === 'custom_audio'
                  ? 'bg-[#FCF8EC] border-[#C8A24A]'
                  : 'bg-[#F7FAF8] border-dashed border-[#065F46]/25'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[#9A7520]" />
                    <span>رفع نغمة خاصة بك (MP3 / WAV / OGG)</span>
                  </div>
                  <p className="text-[11px] text-[#547166] mt-0.5">
                    {prefs.customAudioDataUrl
                      ? `النغمة المحفوظة حالياً: ${prefs.customAudioName || 'نغمتك المخصصة'}`
                      : 'اختر مقطع صوتي قصير من جهازك (بحد أقصى 400 كيلوبايت) ليصبح نغمة الإشعارات.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {prefs.customAudioDataUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectRingtone('custom_audio')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#064E3B] text-[#F3DC9B] text-xs font-extrabold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>تشغيل واستخدام</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveCustomAudio}
                        aria-label="حذف النغمة المخصصة"
                        className="p-2 rounded-xl bg-[#FEF2F2] text-[#B91C1C] border border-[#DC2626]/20 hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="btn-frost-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>{prefs.customAudioDataUrl ? 'تغيير النغمة' : 'اختيار ملف صوتي'}</span>
                  </button>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/webm,.mp3,.wav,.ogg,.m4a"
                    onChange={handleUploadCustomAudio}
                    className="hidden"
                    aria-label="رفع نغمة إشعار مخصصة"
                  />
                </div>
              </div>

              {uploadError && (
                <p role="alert" className="text-[11px] font-bold text-[#B91C1C] mt-2">
                  {uploadError}
                </p>
              )}
            </div>

            {/* Volume Slider */}
            <div className="rounded-2xl bg-white border border-[#065F46]/12 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="notif-volume-range"
                  className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4 text-[#065F46]" />
                  <span>مستوى صوت النغمة</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold font-tabular text-[#065F46] bg-[#ECFDF5] px-2.5 py-0.5 rounded-lg">
                    {prefs.volume}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      playNotificationRingtone(prefs.ringtone, prefs.volume, prefs.customAudioDataUrl)
                    }
                    className="text-[11px] font-bold text-[#9A7520] hover:underline cursor-pointer"
                  >
                    اختبار الصوت
                  </button>
                </div>
              </div>
              <input
                id="notif-volume-range"
                type="range"
                min={0}
                max={100}
                step={5}
                value={prefs.volume}
                onChange={(e) => patchPrefs({ volume: Number(e.target.value) })}
                className="w-full accent-[#065F46] cursor-pointer"
              />
            </div>

            {/* Audio & Device Behavior Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">صوت لرسائل الإدارة</div>
                  <div className="text-[11px] text-[#547166]">تشغيل النغمة عند وصول إشعار إداري</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.soundOnAdminAlerts}
                  onChange={(e) => patchPrefs({ soundOnAdminAlerts: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">صوت لإشعارات الحفظ</div>
                  <div className="text-[11px] text-[#547166]">رنة لطيفة عند حفظ أو تعديل تقييم</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.soundOnToasts}
                  onChange={(e) => patchPrefs({ soundOnToasts: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>اهتزاز الهاتف</span>
                  </div>
                  <div className="text-[11px] text-[#547166]">اهتزاز خفيف على أندرويد عند التنبيه</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.vibrateEnabled}
                  onChange={(e) => {
                    patchPrefs({ vibrateEnabled: e.target.checked });
                    if (e.target.checked) triggerNotificationVibration(true, false);
                  }}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">نطق رسائل الإدارة بصوت عربي</div>
                  <div className="text-[11px] text-[#547166]">قراءة نص الإشعار الإداري تلقائياً</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.speakAdminAlerts}
                  onChange={(e) => patchPrefs({ speakAdminAlerts: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>
            </div>
          </section>

          {/* SECTION 2: Theme, Card Style, Icon & Size */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <GlassIcon variant="gold-mist" size="sm">
                <Palette className="w-4 h-4" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  2. الألوان وشكل البطاقة والأيقونة والحجم
                </h3>
                <p className="text-xs text-[#547166]">
                  شكّل الإشعار بذوقك وشاهد التغيير لحظياً في شاشة المعاينة
                </p>
              </div>
            </div>

            {/* Color Themes */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2.5">لون وثيم الإشعار</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {NOTIFICATION_THEMES.map((theme) => {
                  const active = prefs.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => patchPrefs({ theme: theme.id }, true)}
                      className={`flex items-center gap-3 p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                        active
                          ? 'bg-[#ECFDF5] border-[#065F46] ring-2 ring-[#065F46]/20'
                          : 'bg-white border-[#065F46]/14 hover:bg-[#F7FAF8]'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center ${theme.swatchBg}`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full ${theme.swatchAccent}`} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-[#064E3B] truncate">
                          {theme.label}
                        </div>
                        <div className="text-[10px] text-[#547166] truncate">{theme.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card Styles */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2.5">تصميم إطار الإشعار</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {CARD_STYLE_OPTIONS.map((opt) => {
                  const active = prefs.cardStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchPrefs({ cardStyle: opt.id }, true)}
                      className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{opt.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-[#F3DC9B]' : 'text-[#547166]'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Icon Picker */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2.5">أيقونة الإشعار</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {ICON_OPTIONS.map((opt) => {
                  const active = prefs.iconStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchPrefs({ iconStyle: opt.id }, true)}
                      className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B]'
                          : 'bg-white text-[#064E3B] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                      }`}
                    >
                      {opt.id === 'bell' && <BellRing className="w-4 h-4" />}
                      {opt.id === 'megaphone' && <Megaphone className="w-4 h-4" />}
                      {opt.id === 'sparkles' && <Sparkles className="w-4 h-4" />}
                      {opt.id === 'crest' && <InstituteCrest size={22} />}
                      {opt.id === 'check' && <CheckCircle2 className="w-4 h-4" />}
                      <span className="text-[11px] font-extrabold">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Selector */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2.5">حجم الإشعار</p>
              <div className="grid grid-cols-3 gap-2.5">
                {SIZE_OPTIONS.map((opt) => {
                  const active = prefs.size === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchPrefs({ size: opt.id }, true)}
                      className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{opt.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-[#F3DC9B]' : 'text-[#547166]'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 3: Screen Position, Animation, Duration & Extras */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <GlassIcon variant="crystal" size="sm">
                <LayoutTemplate className="w-4 h-4 text-[#065F46]" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  3. موقع الظهور على الشاشة والحركة والمدة
                </h3>
                <p className="text-xs text-[#547166]">
                  اختر الزاوية المناسبة لك، حركة الدخول، ومدة بقاء الإشعار قبل اختفائه
                </p>
              </div>
            </div>

            {/* 3x2 Interactive Screen Position Picker */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2.5">مكان ظهور الإشعار</p>
              <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-[#F4FAF7] border border-[#065F46]/14">
                {POSITION_GRID.map((pos) => {
                  const active = prefs.position === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => patchPrefs({ position: pos.id }, true)}
                      className={`py-3 px-2 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B] shadow-sm'
                          : 'bg-white text-[#3E5C51] border-[#065F46]/12 hover:bg-[#ECFDF5]'
                      }`}
                    >
                      {pos.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Entrance Animation Picker */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2.5">حركة دخول الإشعار</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {ANIMATION_OPTIONS.map((anim) => {
                  const active = prefs.animation === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      onClick={() => patchPrefs({ animation: anim.id }, true)}
                      className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{anim.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-[#F3DC9B]' : 'text-[#547166]'
                        }`}
                      >
                        {anim.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration Slider */}
            <div className="rounded-2xl bg-white border border-[#065F46]/12 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="notif-duration-range"
                  className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5"
                >
                  <Clock className="w-4 h-4 text-[#065F46]" />
                  <span>مدة بقاء الإشعار على الشاشة</span>
                </label>
                <span className="text-xs font-extrabold font-tabular text-[#065F46] bg-[#ECFDF5] px-2.5 py-0.5 rounded-lg">
                  {prefs.durationSec} ثوانٍ
                </span>
              </div>
              <input
                id="notif-duration-range"
                type="range"
                min={2}
                max={12}
                step={1}
                value={prefs.durationSec}
                onChange={(e) => patchPrefs({ durationSec: Number(e.target.value) })}
                className="w-full accent-[#065F46] cursor-pointer"
              />
            </div>

            {/* Display Extra Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">شريط العدّ التنازلي</div>
                  <div className="text-[10px] text-[#547166]">أسفل بطاقة الإشعار</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.showProgressBar}
                  onChange={(e) => patchPrefs({ showProgressBar: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">إظهار وقت الوصول</div>
                  <div className="text-[10px] text-[#547166]">عرض الساعة داخل الإشعار</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.showTimestamp}
                  onChange={(e) => patchPrefs({ showTimestamp: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>شريط الإدارة العلوي</span>
                  </div>
                  <div className="text-[10px] text-[#547166]">عرض رسائل الإدارة أعلى الصفحة</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.showTopBanner}
                  onChange={(e) => patchPrefs({ showTopBanner: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
