import { useRef, useState, type ChangeEvent } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  LayoutTemplate,
  Lock,
  Megaphone,
  Music,
  Paintbrush,
  Palette,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Vibrate,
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
  QUICK_FULL_COLOR_SWATCHES,
  THEME_COLOR_PALETTES,
  deriveAutoContrastColors,
  getRingtoneLabel,
  hasNativePhoneNotificationCustomizer,
  importCustomAudioToNativePhone,
  openNativePhoneNotificationSettings,
  openNativePhoneRingtonePicker,
  playNotificationRingtone,
  resolveEffectiveNotificationColors,
  sendNativePhoneTestNotification,
  triggerNotificationVibration,
  type NotificationAnimation,
  type NotificationCardStyle,
  type NotificationIconStyle,
  type NotificationPosition,
  type NotificationPreferences,
  type NotificationSize,
  type NotificationVisualEffect,
  type PhoneColorFillMode,
  type PhoneVibrationPattern,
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

const PHONE_FILL_MODE_OPTIONS: Array<{
  id: PhoneColorFillMode;
  label: string;
  hint: string;
}> = [
  {
    id: 'full_card',
    label: 'تلوين الإشعار بالكامل (من الحافة للحافة)',
    hint: 'يلوّن خلفية الإشعار كله بلونك المختار بدون أي إطار أبيض أو رمادي حوله',
  },
  {
    id: 'inner_card',
    label: 'بطاقة ملوّنة قابلة للسحب',
    hint: 'بطاقة بتدرج لوني مخصص مع إمكانية سحب الإشعار يميناً أو يساراً لإخفائه',
  },
  {
    id: 'system_stock',
    label: 'النمط القياسي للهاتف',
    hint: 'يبقي الشكل الأبيض الافتراضي للنظام مع تغيير النغمة والاهتزاز فقط',
  },
];

const CARD_STYLE_OPTIONS: Array<{
  id: NotificationCardStyle;
  label: string;
  hint: string;
}> = [
  { id: 'modern_card', label: 'بطاقة عصرية', hint: 'حواف ناعمة وأنيقة' },
  { id: 'floating_pill', label: 'شريط انسيابي', hint: 'دائري ناعم وعصري' },
  { id: 'bordered_ribbon', label: 'شريط جانبي رسمي', hint: 'خط ملون بارز على اليمين' },
  { id: 'glass_spotlight', label: 'إطار مضيء بارز', hint: 'إطار ملون ملفت للعين' },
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
  { id: 'compact', label: 'مضغوط', hint: 'صغير ومختصر' },
  { id: 'normal', label: 'متوسط', hint: 'متوازن ومثالي' },
  { id: 'large', label: 'كبير وواضح', hint: 'خط أوضح للقراءة' },
];

const ANIMATION_OPTIONS: Array<{
  id: NotificationAnimation;
  label: string;
  hint: string;
}> = [
  { id: 'slide', label: 'نزول من فوق', hint: 'دخول سلس من الأعلى' },
  { id: 'slide_bottom', label: 'صعود من تحت', hint: 'ارتفاع ناعم من الأسفل' },
  { id: 'slide_right', label: 'من اليمين', hint: 'انزلاق جانبي من اليمين' },
  { id: 'slide_left', label: 'من العرض (اليسار)', hint: 'انزلاق جانبي من اليسار' },
  { id: 'circle_reveal', label: 'دائرة تظهر وتختفي', hint: 'تفتّح دائري متوسع' },
  { id: 'pop', label: 'ظهور مرن', hint: 'تكبير سريع وحيوي' },
  { id: 'bounce', label: 'ارتداد حيوي', hint: 'قفزة لافتة للانتباه' },
  { id: 'fade', label: 'تلاشي هادئ', hint: 'ظهور ناعم بدون حركة' },
];

const VISUAL_EFFECT_OPTIONS: Array<{
  id: NotificationVisualEffect;
  label: string;
  hint: string;
}> = [
  { id: 'pulse_circle', label: 'دائرة نابضة', hint: 'دائرة ضوئية تظهر وتختفي حول الأيقونة' },
  { id: 'ripple_waves', label: 'حلقات دائرية', hint: 'موجات دائرية متوسعة ناعمة' },
  { id: 'shimmer_sweep', label: 'لمعة عابرة', hint: 'بريق ضوئي أنيق يعبر البطاقة' },
  { id: 'none', label: 'بدون مؤثر', hint: 'بطاقة هادئة بدون حركة مستمرة' },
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

const VIBRATION_PATTERNS: Array<{
  id: PhoneVibrationPattern;
  label: string;
  hint: string;
}> = [
  { id: 'normal', label: 'متوازن', hint: 'نبضتان معتدلتان' },
  { id: 'strong', label: 'قوي ومتكرر', hint: '3 نبضات واضحة' },
  { id: 'gentle', label: 'خفيف', hint: 'نبضة واحدة ناعمة' },
  { id: 'off', label: 'بدون اهتزاز', hint: 'إيقاف الاهتزاز' },
];

export function NotificationStudioView({
  prefs,
  onUpdatePrefs,
  onTriggerTestNotification,
}: NotificationStudioViewProps) {
  const [previewSurface, setPreviewSurface] = useState<'phone' | 'in_app'>('phone');
  const [previewKind, setPreviewKind] = useState<'toast' | 'admin' | 'urgent'>('admin');
  const [replayCounter, setReplayCounter] = useState(1);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [nativeFeedback, setNativeFeedback] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const isAndroidNative = hasNativePhoneNotificationCustomizer();

  const activePalette = resolveEffectiveNotificationColors(prefs);

  const patchPrefs = (patch: Partial<NotificationPreferences>, replayAnim = false) => {
    const next = { ...prefs, ...patch };
    onUpdatePrefs(next);
    if (replayAnim) {
      setReplayCounter((c) => c + 1);
    }
  };

  const handleSelectCustomBg = (hexColor: string) => {
    const auto = deriveAutoContrastColors(hexColor);
    patchPrefs(
      {
        theme: 'custom_color',
        customBgColor: hexColor,
        customBgEndColor: hexColor,
        customTitleColor: auto.titleColor,
        customTextColor: auto.textColor,
        customAccentColor: auto.accentColor,
      },
      true
    );
  };

  const handleSelectQuickSwatch = (swatch: (typeof QUICK_FULL_COLOR_SWATCHES)[number]) => {
    patchPrefs(
      {
        theme: 'custom_color',
        customBgColor: swatch.bgColor,
        customBgEndColor: swatch.bgEndColor,
        customTitleColor: swatch.titleColor,
        customTextColor: swatch.textColor,
        customAccentColor: swatch.accentColor,
      },
      true
    );
  };

  const handleSelectRingtone = (ringtoneId: NotificationPreferences['ringtone']) => {
    const next = { ...prefs, ringtone: ringtoneId };
    onUpdatePrefs(next);
    playNotificationRingtone(
      ringtoneId,
      next.volume,
      next.customAudioDataUrl,
      next.nativeRingtoneUri
    );
  };

  const handleSendRealPhoneNotification = (urgent: boolean) => {
    setNativeFeedback(null);
    const title = urgent
      ? 'تنبيه عاجل من إدارة وحدة ضمان الجودة'
      : 'تعليمات هامة من إدارة وحدة ضمان الجودة';
    const body = urgent
      ? 'هكذا يظهر ويرن الإشعار العاجل على شريط الهاتف وشاشة القفل باللون الكامل والنغمة المختارة.'
      : 'يُرجى التأكد من تقييم الأداء التدريسي ورضا الطلاب بدقة لكل محاضرة مع توثيق الملاحظات التفصيلية.';

    const sentNative = sendNativePhoneTestNotification(prefs, { title, body, urgent });
    if (sentNative) {
      setNativeFeedback(
        'تم إرسال إشعار حقيقي إلى شريط إشعارات الهاتف الآن — اسحب الشريط العلوي للهاتف لمشاهدة اللون الكامل وسماع النغمة.'
      );
      return;
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body,
            icon: `${import.meta.env.BASE_URL}giza-logo.png`,
          });
        } catch {
          // ignore
        }
      } else if (Notification.permission === 'default') {
        void Notification.requestPermission().then((perm) => {
          if (perm === 'granted') {
            try {
              new Notification(title, {
                body,
                icon: `${import.meta.env.BASE_URL}giza-logo.png`,
              });
            } catch {
              // ignore
            }
          }
        });
      }
    }

    onTriggerTestNotification(urgent ? 'urgent' : 'toast');
    setNativeFeedback(
      'تمت التجربة هنا داخل المتصفح. عند تثبيت تحديث نسخة أندرويد (APK) سيلوّن الإشعار بالكامل على شريط الهاتف ويرن بنغمتك المختارة مباشرةً.'
    );
  };

  const handlePickNativePhoneRingtone = () => {
    setNativeFeedback(null);
    if (openNativePhoneRingtonePicker()) {
      return;
    }
    setNativeFeedback(
      'اختيار النغمات من نظام الهاتف يعمل مباشرة داخل تطبيق أندرويد (APK). على المتصفح يمكنك اختيار أي نغمة من القائمة أو رفع ملف MP3/WAV.'
    );
  };

  const handleOpenNativeSettings = () => {
    setNativeFeedback(null);
    if (openNativePhoneNotificationSettings()) {
      return;
    }
    setNativeFeedback('زر ضبط إشعارات النظام يفتح إعدادات أندرويد مباشرة عند تشغيل التطبيق على الهاتف.');
  };

  const handleUploadCustomAudio = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setNativeFeedback(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('audio/')) {
      setUploadError('يرجى اختيار ملف صوتي صالح (MP3 أو WAV أو OGG أو M4A).');
      return;
    }

    if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
      setUploadError(
        'حجم النغمة أكبر من 500 كيلوبايت. يُرجى اختيار نغمة إشعار قصيرة (ثانيتين إلى 8 ثوانٍ).'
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
      const cleanAudioName = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'نغمتي المخصصة';
      const nativeImport = importCustomAudioToNativePhone(dataUrl, cleanAudioName);

      const next: NotificationPreferences = {
        ...prefs,
        ringtone: nativeImport.ok && nativeImport.uri ? 'custom_audio' : 'custom_audio',
        customAudioDataUrl: dataUrl,
        customAudioName: cleanAudioName,
        nativeRingtoneUri: nativeImport.ok && nativeImport.uri ? nativeImport.uri : prefs.nativeRingtoneUri,
        nativeRingtoneName: nativeImport.ok && nativeImport.uri ? cleanAudioName : prefs.nativeRingtoneName,
      };
      onUpdatePrefs(next);
      playNotificationRingtone('custom_audio', next.volume, dataUrl, next.nativeRingtoneUri);

      if (nativeImport.ok) {
        setNativeFeedback(
          `تم حفظ نغمتك "${cleanAudioName}" داخل نغمات إشعارات أندرويد وربطها بإشعارات الهاتف بنجاح!`
        );
      }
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
    playNotificationRingtone(
      next.ringtone,
      next.volume,
      next.customAudioDataUrl,
      next.nativeRingtoneUri
    );
  };

  const handleResetDefaults = () => {
    setUploadError(null);
    setNativeFeedback(null);
    onUpdatePrefs({ ...DEFAULT_NOTIFICATION_PREFERENCES });
    setReplayCounter((c) => c + 1);
    playNotificationRingtone(
      DEFAULT_NOTIFICATION_PREFERENCES.ringtone,
      DEFAULT_NOTIFICATION_PREFERENCES.volume
    );
  };

  const currentStageAlign =
    POSITION_GRID.find((p) => p.id === prefs.position)?.stageAlign ?? 'items-end justify-end';

  const phoneCardBg =
    activePalette.useGradient && activePalette.bgColor !== activePalette.bgEndColor
      ? `linear-gradient(270deg, ${activePalette.bgColor}, ${activePalette.bgEndColor})`
      : activePalette.bgColor;

  const phoneTitleSizeClass =
    prefs.size === 'compact'
      ? 'text-[11px]'
      : prefs.size === 'large'
        ? 'text-[14px]'
        : 'text-[12.5px]';

  const phoneBodySizeClass =
    prefs.size === 'compact'
      ? 'text-[10.5px]'
      : prefs.size === 'large'
        ? 'text-[12.5px]'
        : 'text-[11.5px]';

  const previewNotification: LiveNotificationPayload =
    previewKind === 'urgent'
      ? {
          id: `preview-urgent-${replayCounter}`,
          title: 'تنبيه عاجل من وحدة ضمان الجودة',
          message: 'يرجى مراجعة التقييمات المسجلة اليوم وتصدير تقرير إكسيل قبل نهاية الدوام.',
          kind: 'urgent',
          timestamp: '٩:٠٤ ص',
        }
      : previewKind === 'admin'
        ? {
            id: `preview-admin-${replayCounter}`,
            title: 'تعليمات هامة من إدارة وحدة ضمان الجودة',
            message:
              'يُرجى التأكد من تقييم الأداء التدريسي ورضا الطلاب بدقة لكل محاضرة مع توثيق الملاحظات التفصيلية.',
            kind: 'admin',
            timestamp: '٩:٠٤ ص',
          }
        : {
            id: `preview-toast-${replayCounter}`,
            title: 'تم الحفظ بنجاح',
            message: 'تم تسجيل وحفظ تقييم جديد في قاعدة بيانات وحدة الجودة.',
            kind: 'toast',
            timestamp: '٩:٠٤ ص',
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
                استوديو التحكم الكامل في لون ونغمة إشعارات الهاتف
              </h2>
              <p className="text-xs sm:text-[13px] text-[#4C6A5F] mt-1">
                غيّر لون الإشعار بالكامل (من الحافة للحافة بدون خلفية بيضاء أو رمادية)، واختر أي لون يعجبك مع التحكم الكامل في نغمة الإشعار من الهاتف أو من ملفاتك الصوتية.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="btn-frost-glass inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold self-start lg:self-center cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#065F46]" />
            <span>استعادة الافتراضي</span>
          </button>
        </div>

        {/* Presets Bar */}
        <div className="mt-4">
          <p className="text-xs font-extrabold text-[#064E3B] mb-2.5 flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-[#9A7520]" />
            <span>قوالب جاهزة بضغطة واحدة (تغيّر لون الإشعار بالكامل والنغمة معاً):</span>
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

      {/* Main Split: Live Phone Notification Shade Preview + Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Sticky Live Preview Stage */}
        <section className="xl:col-span-5 xl:sticky xl:top-20 glass-panel rounded-[26px] p-5 border border-[#065F46]/15 space-y-4">
          {/* Switcher between Android Phone Shade & In-App Preview */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F2F7F4] border border-[#065F46]/10">
            <button
              type="button"
              onClick={() => setPreviewSurface('phone')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                previewSurface === 'phone'
                  ? 'bg-[#064E3B] text-[#F3DC9B]'
                  : 'text-[#4C6A5F] hover:text-[#064E3B]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>شريط إشعارات الهاتف</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewSurface('in_app')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                previewSurface === 'in_app'
                  ? 'bg-[#064E3B] text-[#F3DC9B]'
                  : 'text-[#4C6A5F] hover:text-[#064E3B]'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span>الإشعارات داخل التطبيق</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#547166]">
            <span className="truncate">
              النغمة: <strong className="text-[#064E3B]">{getRingtoneLabel(prefs)}</strong> · اللون:{' '}
              <strong className="font-mono text-[#064E3B]" dir="ltr">
                {activePalette.bgColor}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setReplayCounter((c) => c + 1);
                playNotificationRingtone(
                  prefs.ringtone,
                  prefs.volume,
                  prefs.customAudioDataUrl,
                  prefs.nativeRingtoneUri
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#064E3B] text-[11px] font-extrabold border border-[#065F46]/15 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>سماع النغمة</span>
            </button>
          </div>

          {previewSurface === 'phone' ? (
            /* Realistic Android / Samsung One UI Notification Shade Preview */
            <div className="rounded-[26px] bg-gradient-to-b from-[#23272C] via-[#2F343A] to-[#1D2024] p-4 text-white shadow-[0_20px_42px_-16px_rgba(15,23,42,0.72)] space-y-3 border border-white/10">
              <div className="flex items-center justify-between text-[11px] text-white/85 px-1">
                <span className="font-bold font-tabular">٢:٢٦ م</span>
                <span className="text-[10px] text-white/65">معاينة حية لشريط إشعارات أندرويد</span>
              </div>

              {/* 1. Persistent Foreground Service Notification Preview — 100% Edge-to-Edge Colorized! */}
              <div
                style={
                  prefs.colorizeServiceBar
                    ? {
                        backgroundColor: activePalette.bgColor,
                        color: activePalette.isLightBg ? '#0F172A' : '#FFFFFF',
                      }
                    : undefined
                }
                className={`rounded-[26px] px-4 py-3 flex items-center gap-3 transition-colors duration-200 shadow-md ${
                  prefs.colorizeServiceBar ? '' : 'bg-[#D1D5DB] text-[#111827]'
                }`}
              >
                <InstituteCrest size={36} />
                <div className="min-w-0 flex-1 text-right">
                  <div className="text-[12px] font-extrabold truncate">وحدة ضمان الجودة</div>
                  <div className="text-[11px] opacity-85 truncate">
                    {prefs.serviceStatusText || 'استقبال الإشعارات الفورية مفعّل'}
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 opacity-60 shrink-0" />
              </div>

              {/* 2. Incoming Alert Notification Preview */}
              <div key={`phone-card-${replayCounter}`} className="notif-anim-slide">
                {prefs.phoneColorFillMode === 'full_card' ? (
                  /* TRUE 100% Edge-to-Edge Full-Pill Colorized Android Notification (Zero White/Grey Shell!) */
                  <div
                    style={{
                      backgroundColor: activePalette.bgColor,
                      color: activePalette.isLightBg ? '#0F172A' : '#FFFFFF',
                    }}
                    className="rounded-[26px] px-4 py-3.5 shadow-xl transition-colors duration-200 space-y-2"
                  >
                    <div className="flex items-start gap-3">
                      {prefs.phoneShowLogo && (
                        <div className="shrink-0 mt-0.5">
                          <InstituteCrest size={38} />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 text-right">
                        <div className="flex items-center justify-between gap-2 text-[10.5px] opacity-85">
                          <span className="font-bold truncate">
                            {previewKind === 'urgent'
                              ? `تنبيه عاجل · ${prefs.phoneBadgeText}`
                              : prefs.phoneBadgeText}
                          </span>
                          {prefs.showTimestamp && (
                            <span className="font-semibold font-tabular shrink-0">٩:٠٤ ص</span>
                          )}
                        </div>

                        <div className={`font-extrabold mt-1 leading-snug ${phoneTitleSizeClass}`}>
                          {previewNotification.title}
                        </div>

                        <p className={`mt-1 leading-relaxed opacity-92 ${phoneBodySizeClass}`}>
                          {prefs.phoneLockScreenMode === 'private'
                            ? 'محتوى الإشعار مخفي على شاشة القفل (يظهر بعد فتح قفل الهاتف).'
                            : previewNotification.message}
                        </p>
                      </div>
                      <ChevronDown className="w-4 h-4 opacity-65 shrink-0 mt-1" />
                    </div>

                    <div className="flex items-center justify-end pt-1 border-t border-current/15">
                      <span className="text-[11px] font-extrabold opacity-90">إخفاء التنبيه</span>
                    </div>
                  </div>
                ) : prefs.phoneColorFillMode === 'inner_card' ? (
                  /* Swipeable Inner Dynamic RGB/Gradient Card (No Duplicate Logo!) */
                  <div className="rounded-[26px] bg-[#C8CDD3] p-2 flex items-center gap-2 shadow-md">
                    <InstituteCrest size={34} />
                    <div
                      style={{
                        background: phoneCardBg,
                        borderColor: activePalette.accentColor,
                        color: activePalette.textColor,
                      }}
                      className={`flex-1 min-w-0 border px-3 py-2.5 shadow-sm overflow-hidden ${
                        prefs.cardStyle === 'floating_pill'
                          ? 'rounded-[22px]'
                          : prefs.cardStyle === 'glass_spotlight'
                            ? 'rounded-[18px] border-2'
                            : 'rounded-[16px]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span
                          style={{ color: activePalette.accentColor }}
                          className="font-extrabold truncate"
                        >
                          {previewKind === 'urgent'
                            ? `تنبيه عاجل · ${prefs.phoneBadgeText}`
                            : prefs.phoneBadgeText}
                        </span>
                        {prefs.showTimestamp && (
                          <span
                            style={{ color: activePalette.accentColor }}
                            className="font-semibold font-tabular shrink-0 opacity-85"
                          >
                            ٩:٠٤ ص
                          </span>
                        )}
                      </div>
                      <div
                        style={{ color: activePalette.titleColor }}
                        className={`font-extrabold mt-0.5 leading-snug truncate ${phoneTitleSizeClass}`}
                      >
                        {previewNotification.title}
                      </div>
                      <p
                        style={{ color: activePalette.textColor }}
                        className={`mt-0.5 leading-snug line-clamp-2 ${phoneBodySizeClass}`}
                      >
                        {previewNotification.message}
                      </p>
                    </div>
                    <ChevronDown className="w-4 h-4 text-[#374151] shrink-0" />
                  </div>
                ) : (
                  /* Stock Android Light Notification */
                  <div className="rounded-[26px] bg-white/90 text-[#111827] px-4 py-3 flex items-start gap-3 shadow-md">
                    {prefs.phoneShowLogo && <InstituteCrest size={38} />}
                    <div className="min-w-0 flex-1 text-right">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-extrabold text-[#064E3B] truncate">
                          {previewNotification.title}
                        </span>
                        {prefs.showTimestamp && (
                          <span className="text-[10px] text-[#4B5563] shrink-0">٩:٠٤ ص</span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#374151] mt-1 leading-relaxed">
                        {prefs.phoneLockScreenMode === 'private'
                          ? 'محتوى الإشعار مخفي على شاشة القفل.'
                          : previewNotification.message}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewKind((k) => (k === 'urgent' ? 'admin' : 'urgent'));
                    setReplayCounter((c) => c + 1);
                  }}
                  className="text-[10.5px] font-bold px-3 py-1 rounded-xl bg-white/12 hover:bg-white/20 text-white/90 cursor-pointer"
                >
                  {previewKind === 'urgent' ? 'عرض كإشعار عادي' : 'عرض كإشعار عاجل'}
                </button>
                <span className="text-[10px] text-white/70">
                  {prefs.phoneColorFillMode === 'full_card'
                    ? 'تلوين كامل من الحافة للحافة'
                    : prefs.phoneColorFillMode === 'inner_card'
                      ? 'بطاقة ملوّنة قابلة للسحب'
                      : 'النمط القياسي للهاتف'}
                </span>
              </div>
            </div>
          ) : (
            /* In-App Toast Preview Stage */
            <div className="relative rounded-2xl border border-[#065F46]/18 bg-gradient-to-br from-[#F4FAF7] via-[#FFFFFF] to-[#FCF8EC] p-3.5 min-h-[245px] flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between pb-2 border-b border-[#065F46]/10 opacity-60 pointer-events-none">
                <span className="text-[10px] font-bold text-[#547166]">شاشة البرنامج</span>
                <span className="text-[10px] text-[#547166]">معاينة داخلية</span>
              </div>
              <div className={`flex-1 flex py-3 ${currentStageAlign}`}>
                <NotificationCardPreview
                  notification={previewNotification}
                  prefs={prefs}
                  isPreview
                />
              </div>
              <div className="text-[10px] text-center text-[#5F7B70] pt-1 border-t border-[#065F46]/8">
                الموقع:{' '}
                <strong className="text-[#064E3B]">
                  {POSITION_GRID.find((p) => p.id === prefs.position)?.label}
                </strong>{' '}
                · مدة البقاء: <strong className="font-tabular">{prefs.durationSec} ثوانٍ</strong>
              </div>
            </div>
          )}

          {/* Real Phone Notification Test Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => handleSendRealPhoneNotification(false)}
              className="w-full btn-gold-glass flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold cursor-pointer"
            >
              <BellRing className="w-4 h-4 text-[#042F24]" />
              <span>إرسال إشعار حقيقي لشريط الهاتف الآن</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSendRealPhoneNotification(true)}
                className="btn-emerald-glass flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-[#F3DC9B]" />
                <span>تجربة إشعار عاجل</span>
              </button>
              <button
                type="button"
                onClick={handleOpenNativeSettings}
                className="btn-frost-glass flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#065F46]" />
                <span>إعدادات إشعارات أندرويد</span>
              </button>
            </div>
          </div>

          {nativeFeedback && (
            <div
              role="status"
              className="p-3 rounded-2xl bg-[#ECFDF5] border border-[#059669]/25 text-[11.5px] font-bold text-[#064E3B] leading-relaxed"
            >
              {nativeFeedback}
            </div>
          )}
        </section>

        {/* Controls Column */}
        <div className="xl:col-span-7 space-y-6">
          {/* SECTION 1: Full-Card Color Picker & Edge-to-Edge Mode */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5 border border-[#C8A24A]/35">
            <div className="flex items-center gap-3">
              <GlassIcon variant="gold-mist" size="sm">
                <Paintbrush className="w-4 h-4" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  1. لون الإشعار بالكامل (بدلاً من الأبيض/الرمادي)
                </h3>
                <p className="text-xs text-[#547166]">
                  اختر أي لون بحرية لتلوين كامل بطاقة الإشعار على شريط إشعارات الهاتف وداخل التطبيق
                </p>
              </div>
            </div>

            {/* 3 Fill Modes (Full Card Edge-to-Edge is Default!) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {PHONE_FILL_MODE_OPTIONS.map((opt) => {
                const active = prefs.phoneColorFillMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patchPrefs({ phoneColorFillMode: opt.id }, true)}
                    className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer ${
                      active
                        ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-sm'
                        : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{opt.label}</div>
                    <div
                      className={`text-[10.5px] mt-1 leading-relaxed ${
                        active ? 'text-[#F3DC9B]' : 'text-[#547166]'
                      }`}
                    >
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Colorize Persistent Service Bar Toggle */}
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FCF8EC] border border-[#C8A24A]/40 cursor-pointer">
              <div>
                <div className="text-xs font-extrabold text-[#064E3B]">
                  تلوين إشعار الخدمة المستمرة («استقبال الإشعارات الفورية مفعّل») بالكامل أيضاً
                </div>
                <div className="text-[11px] text-[#547166] mt-0.5">
                  يحوّل شريط الخدمة الدائم من الرمادي/الأبيض إلى لونك المختار بالكامل من الحافة للحافة
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.colorizeServiceBar}
                onChange={(e) => patchPrefs({ colorizeServiceBar: e.target.checked })}
                className="w-4.5 h-4.5 accent-[#065F46] cursor-pointer shrink-0"
              />
            </label>

            {/* 16 Vivid Quick Full-Card Swatches */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2.5">
                اختر لوناً فورياً (16 درجة جاهزة):
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {QUICK_FULL_COLOR_SWATCHES.map((swatch) => {
                  const selected =
                    activePalette.bgColor.toUpperCase() === swatch.bgColor.toUpperCase();
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() => handleSelectQuickSwatch(swatch)}
                      title={swatch.label}
                      className={`group flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#ECFDF5] border-[#064E3B] ring-2 ring-[#064E3B]/25'
                          : 'bg-white border-[#065F46]/12 hover:border-[#065F46]/40'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: swatch.bgColor }}
                        className="w-8 h-8 rounded-lg border border-black/15 flex items-center justify-center shadow-inner"
                      >
                        {selected && (
                          <Check
                            style={{ color: swatch.textColor }}
                            className="w-4 h-4 stroke-[3]"
                          />
                        )}
                      </span>
                      <span className="text-[9.5px] font-bold text-[#3E5C51] truncate max-w-full">
                        {swatch.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Full Free RGB Color Wheel & Fine Controls */}
            <div className="rounded-2xl bg-white border border-[#065F46]/15 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-[#9A7520]" />
                  <span>اختيار أي لون مخصص من عجلة الألوان (تحكم حر بالكامل)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const auto = deriveAutoContrastColors(activePalette.bgColor);
                    patchPrefs(
                      {
                        theme: 'custom_color',
                        customBgColor: activePalette.bgColor,
                        customTitleColor: auto.titleColor,
                        customTextColor: auto.textColor,
                        customAccentColor: auto.accentColor,
                      },
                      true
                    );
                  }}
                  className="text-[11px] font-extrabold text-[#065F46] hover:text-[#042F24] underline cursor-pointer"
                >
                  تباين تلقائي للنص
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-[#F7FAF8] border border-[#065F46]/12 cursor-pointer">
                  <span className="text-[11px] font-extrabold text-[#064E3B]">لون الإشعار الرئيسي</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activePalette.bgColor}
                      onChange={(e) => handleSelectCustomBg(e.target.value)}
                      className="w-9 h-8 rounded-lg border border-black/15 cursor-pointer bg-transparent"
                      aria-label="لون الإشعار الرئيسي"
                    />
                    <span className="text-[11px] font-mono font-bold text-[#3E5C51]" dir="ltr">
                      {activePalette.bgColor}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-[#F7FAF8] border border-[#065F46]/12 cursor-pointer">
                  <span className="text-[11px] font-extrabold text-[#064E3B]">لون العنوان</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activePalette.titleColor}
                      onChange={(e) =>
                        patchPrefs(
                          {
                            theme: 'custom_color',
                            customBgColor: activePalette.bgColor,
                            customTitleColor: e.target.value,
                          },
                          true
                        )
                      }
                      className="w-9 h-8 rounded-lg border border-black/15 cursor-pointer bg-transparent"
                      aria-label="لون العنوان"
                    />
                    <span className="text-[11px] font-mono font-bold text-[#3E5C51]" dir="ltr">
                      {activePalette.titleColor}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-[#F7FAF8] border border-[#065F46]/12 cursor-pointer">
                  <span className="text-[11px] font-extrabold text-[#064E3B]">لون النص</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activePalette.textColor}
                      onChange={(e) =>
                        patchPrefs(
                          {
                            theme: 'custom_color',
                            customBgColor: activePalette.bgColor,
                            customTextColor: e.target.value,
                          },
                          true
                        )
                      }
                      className="w-9 h-8 rounded-lg border border-black/15 cursor-pointer bg-transparent"
                      aria-label="لون النص"
                    />
                    <span className="text-[11px] font-mono font-bold text-[#3E5C51]" dir="ltr">
                      {activePalette.textColor}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-[#F7FAF8] border border-[#065F46]/12 cursor-pointer">
                  <span className="text-[11px] font-extrabold text-[#064E3B]">لون الإطار والتمييز</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activePalette.accentColor}
                      onChange={(e) =>
                        patchPrefs(
                          {
                            theme: 'custom_color',
                            customBgColor: activePalette.bgColor,
                            customAccentColor: e.target.value,
                          },
                          true
                        )
                      }
                      className="w-9 h-8 rounded-lg border border-black/15 cursor-pointer bg-transparent"
                      aria-label="لون الإطار والتمييز"
                    />
                    <span className="text-[11px] font-mono font-bold text-[#3E5C51]" dir="ltr">
                      {activePalette.accentColor}
                    </span>
                  </div>
                </label>
              </div>

              {/* Gradient Toggle & Second Color */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#065F46]/10">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.useCustomGradient}
                    onChange={(e) => patchPrefs({ useCustomGradient: e.target.checked }, true)}
                    className="w-4 h-4 accent-[#065F46] cursor-pointer"
                  />
                  <span className="text-xs font-extrabold text-[#064E3B]">
                    تدرّج لوني مزدوج للبطاقة (للوضع القابل للسحب وداخل التطبيق)
                  </span>
                </label>

                {prefs.useCustomGradient && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <span className="text-[11px] font-bold text-[#547166]">اللون الثاني:</span>
                    <input
                      type="color"
                      value={activePalette.bgEndColor}
                      onChange={(e) =>
                        patchPrefs(
                          {
                            theme: 'custom_color',
                            customBgColor: activePalette.bgColor,
                            customBgEndColor: e.target.value,
                          },
                          true
                        )
                      }
                      className="w-8 h-7 rounded-md border border-black/15 cursor-pointer bg-transparent"
                      aria-label="اللون الثاني للتدرج"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Classic Theme Cards */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2">ثيمات معهد الجيزة الجاهزة:</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {NOTIFICATION_THEMES.map((theme) => {
                  const active = prefs.theme === theme.id;
                  const pal = THEME_COLOR_PALETTES[theme.id];
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() =>
                        patchPrefs(
                          {
                            theme: theme.id,
                            customBgColor: pal.bgColor,
                            customBgEndColor: pal.bgEndColor,
                            customTitleColor: pal.titleColor,
                            customTextColor: pal.textColor,
                            customAccentColor: pal.accentColor,
                          },
                          true
                        )
                      }
                      className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-right transition-all cursor-pointer ${
                        active
                          ? 'bg-[#ECFDF5] border-[#065F46] ring-2 ring-[#065F46]/20'
                          : 'bg-white border-[#065F46]/14 hover:bg-[#F7FAF8]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${theme.swatchBg}`}
                      >
                        <span className={`w-3 h-3 rounded-full ${theme.swatchAccent}`} />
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
          </section>

          {/* SECTION 2: Complete Ringtone & Sound Control */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <GlassIcon variant="emerald-mist" size="sm">
                <Music className="w-4 h-4" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  2. التحكم الكامل في نغمة وصوت الإشعار والاهتزاز
                </h3>
                <p className="text-xs text-[#547166]">
                  10 نغمات مدمجة داخل أندرويد + اختيار أي نغمة من نغمات هاتفك + رفع أي ملف صوتي MP3/WAV ليصبح نغمة هاتفك الحقيقية!
                </p>
              </div>
            </div>

            {/* Direct Android Native Ringtone Picker Card */}
            <div
              className={`rounded-2xl p-4 border ${
                prefs.ringtone === 'native_phone_ringtone'
                  ? 'bg-[#ECFDF5] border-[#065F46]'
                  : 'bg-[#FCF8EC] border-[#C8A24A]/45'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-[#9A7520]" />
                    <span>اختيار نغمة مباشرة من نغمات جهازك (أندرويد)</span>
                  </div>
                  <p className="text-[11px] text-[#547166] mt-0.5">
                    {prefs.nativeRingtoneUri && prefs.ringtone === 'native_phone_ringtone'
                      ? `النغمة المختارة من الهاتف: ${prefs.nativeRingtoneName || 'نغمة الهاتف'}`
                      : isAndroidNative
                        ? 'افتح قائمة نغمات أندرويد واختر أي نغمة مثبتة على تليفونك لإشعارات التطبيق.'
                        : 'يعمل هذا الزر مباشرة على هاتف أندرويد لاختيار أي نغمة من نغمات التليفون.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handlePickNativePhoneRingtone}
                  className="btn-gold-glass inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <Music className="w-3.5 h-3.5 text-[#042F24]" />
                  <span>{prefs.nativeRingtoneUri ? 'تغيير نغمة الهاتف' : 'اختر من نغمات الهاتف'}</span>
                </button>
              </div>
            </div>

            {/* Custom Ringtone Upload (NOW works on BOTH Android Phone Notifications & In-App!) */}
            <div
              className={`rounded-2xl p-4 border ${
                prefs.ringtone === 'custom_audio'
                  ? 'bg-[#ECFDF5] border-[#065F46]'
                  : 'bg-[#F7FAF8] border-dashed border-[#065F46]/25'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>رفع نغمتك الخاصة (MP3 / WAV / M4A) للهاتف والتطبيق</span>
                  </div>
                  <p className="text-[11px] text-[#547166] mt-0.5">
                    {prefs.customAudioDataUrl
                      ? `النغمة المحفوظة: ${prefs.customAudioName || 'نغمتك المخصصة'}`
                      : 'ارفع أي مقطع صوتي قصير (حتى 500 كيلوبايت) وسيتم حفظه وربطه بإشعارات أندرويد والتطبيق معاً.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {prefs.customAudioDataUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectRingtone('custom_audio')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#064E3B] text-[#F3DC9B] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>تشغيل</span>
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
                    className="btn-frost-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>{prefs.customAudioDataUrl ? 'تغيير الملف' : 'اختيار ملف صوتي'}</span>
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

            {/* 10 Built-in Offline Studio Ringtones Grid */}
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
                          playNotificationRingtone(
                            ring.id,
                            prefs.volume,
                            prefs.customAudioDataUrl,
                            prefs.nativeRingtoneUri
                          );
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

            {/* Phone Vibration Pattern Picker */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2 flex items-center gap-1.5">
                <Vibrate className="w-3.5 h-3.5 text-[#065F46]" />
                <span>نمط اهتزاز الهاتف عند وصول الإشعار</span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {VIBRATION_PATTERNS.map((pat) => {
                  const active =
                    (pat.id === 'off' &&
                      (!prefs.vibrateEnabled || prefs.phoneVibrationPattern === 'off')) ||
                    (prefs.vibrateEnabled && prefs.phoneVibrationPattern === pat.id);
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => {
                        patchPrefs({
                          vibrateEnabled: pat.id !== 'off',
                          phoneVibrationPattern: pat.id,
                        });
                        if (pat.id !== 'off') {
                          triggerNotificationVibration(true, pat.id === 'strong');
                        }
                      }}
                      className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{pat.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-[#F3DC9B]' : 'text-[#547166]'
                        }`}
                      >
                        {pat.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Volume Slider & Audio Toggles */}
            <div className="rounded-2xl bg-white border border-[#065F46]/12 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="notif-volume-range"
                  className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4 text-[#065F46]" />
                  <span>مستوى صوت النغمة داخل التطبيق</span>
                </label>
                <span className="text-xs font-extrabold font-tabular text-[#065F46]">
                  {prefs.volume}%
                </span>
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">صوت رسائل الإدارة</div>
                  <div className="text-[10px] text-[#547166]">عند وصول رسالة جديدة</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.soundOnAdminAlerts}
                  onChange={(e) => patchPrefs({ soundOnAdminAlerts: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">صوت إشعارات الحفظ</div>
                  <div className="text-[10px] text-[#547166]">عند حفظ أي تقييم</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.soundOnToasts}
                  onChange={(e) => patchPrefs({ soundOnToasts: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">نطق الإشعار بالعربية</div>
                  <div className="text-[10px] text-[#547166]">قراءة رسائل الإدارة تلقائياً</div>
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

          {/* SECTION 3: Card Layout, Texts, Privacy & In-App Appearance */}
          <section className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <GlassIcon variant="crystal" size="sm">
                <LayoutTemplate className="w-4 h-4 text-[#065F46]" />
              </GlassIcon>
              <div>
                <h3 className="text-base font-extrabold text-[#064E3B]">
                  3. تفاصيل البطاقة، الخصوصية، والشكل داخل التطبيق
                </h3>
                <p className="text-xs text-[#547166]">
                  النصوص الظاهرة على الهاتف، حجم الخط، وموقع وحركة الإشعارات أثناء استخدام البرنامج
                </p>
              </div>
            </div>

            {/* Card Styles */}
            <div>
              <p className="text-xs font-extrabold text-[#064E3B] mb-2">تصميم إطار البطاقة</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

            {/* Size & Lock Screen Privacy */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-extrabold text-[#064E3B] mb-2">حجم الخط داخل الإشعار</p>
                <div className="grid grid-cols-3 gap-2">
                  {SIZE_OPTIONS.map((opt) => {
                    const active = prefs.size === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchPrefs({ size: opt.id }, true)}
                        className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[#064E3B] text-white border-[#064E3B]'
                            : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                        }`}
                      >
                        <div className="text-xs font-extrabold">{opt.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-extrabold text-[#064E3B] mb-2 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-[#065F46]" />
                  <span>خصوصية شاشة القفل</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => patchPrefs({ phoneLockScreenMode: 'public' })}
                    className={`flex items-center justify-center gap-1.5 p-2.5 rounded-2xl border text-xs font-extrabold cursor-pointer ${
                      prefs.phoneLockScreenMode === 'public'
                        ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B]'
                        : 'bg-white text-[#3E5C51] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>إظهار كامل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => patchPrefs({ phoneLockScreenMode: 'private' })}
                    className={`flex items-center justify-center gap-1.5 p-2.5 rounded-2xl border text-xs font-extrabold cursor-pointer ${
                      prefs.phoneLockScreenMode === 'private'
                        ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B]'
                        : 'bg-white text-[#3E5C51] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>إخفاء النص</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Custom Badge Text & Persistent Service Status Text */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="phone-badge-text"
                  className="block text-xs font-extrabold text-[#064E3B] mb-1.5"
                >
                  اسم الجهة أعلى إشعار الهاتف
                </label>
                <input
                  id="phone-badge-text"
                  type="text"
                  maxLength={42}
                  value={prefs.phoneBadgeText}
                  onChange={(e) => patchPrefs({ phoneBadgeText: e.target.value })}
                  placeholder="وحدة ضمان الجودة"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#065F46]/18 text-xs font-bold text-[#06281F] focus:outline-none focus:border-[#065F46]"
                />
              </div>

              <div>
                <label
                  htmlFor="service-status-text"
                  className="block text-xs font-extrabold text-[#064E3B] mb-1.5"
                >
                  نص إشعار الخدمة المستمرة بالهاتف
                </label>
                <input
                  id="service-status-text"
                  type="text"
                  maxLength={64}
                  value={prefs.serviceStatusText}
                  onChange={(e) => patchPrefs({ serviceStatusText: e.target.value })}
                  placeholder="استقبال الإشعارات الفورية مفعّل"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#065F46]/18 text-xs font-bold text-[#06281F] focus:outline-none focus:border-[#065F46]"
                />
              </div>
            </div>

            {/* Icon Picker & 3x2 Position Picker */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-extrabold text-[#064E3B] mb-2">الأيقونة داخل التطبيق</p>
                <div className="grid grid-cols-3 gap-2">
                  {ICON_OPTIONS.map((opt) => {
                    const active = prefs.iconStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchPrefs({ iconStyle: opt.id }, true)}
                        className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B]'
                            : 'bg-white text-[#064E3B] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                        }`}
                      >
                        {opt.id === 'bell' && <BellRing className="w-4 h-4" />}
                        {opt.id === 'megaphone' && <Megaphone className="w-4 h-4" />}
                        {opt.id === 'sparkles' && <Sparkles className="w-4 h-4" />}
                        {opt.id === 'crest' && <InstituteCrest size={18} />}
                        {opt.id === 'check' && <CheckCircle2 className="w-4 h-4" />}
                        <span className="text-[10.5px] font-extrabold">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-extrabold text-[#064E3B] mb-2">مكان الظهور داخل التطبيق</p>
                <div className="grid grid-cols-3 gap-1.5 p-2 rounded-2xl bg-[#F4FAF7] border border-[#065F46]/14">
                  {POSITION_GRID.map((pos) => {
                    const active = prefs.position === pos.id;
                    return (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => patchPrefs({ position: pos.id }, true)}
                        className={`py-2 px-1.5 rounded-xl text-[10.5px] font-extrabold border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B]'
                            : 'bg-white text-[#3E5C51] border-[#065F46]/12 hover:bg-[#ECFDF5]'
                        }`}
                      >
                        {pos.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Entrance Animation & Visual Effects */}
            <div className="space-y-3">
              <div>
                <p className="text-xs font-extrabold text-[#064E3B] mb-2">
                  حركة دخول الإشعار (فوق · تحت · يمين · عرض · دائرة)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ANIMATION_OPTIONS.map((anim) => {
                    const active = prefs.animation === anim.id;
                    return (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() => {
                          setPreviewSurface('in_app');
                          patchPrefs({ animation: anim.id }, true);
                        }}
                        className={`p-2.5 rounded-2xl border text-right transition-all cursor-pointer ${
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

              <div>
                <p className="text-xs font-extrabold text-[#064E3B] mb-2">
                  مؤثر بصري إضافي على الإشعار (دائرة تظهر وتختفي / حلقات / لمعة)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {VISUAL_EFFECT_OPTIONS.map((fx) => {
                    const active = prefs.visualEffect === fx.id;
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => {
                          setPreviewSurface('in_app');
                          patchPrefs({ visualEffect: fx.id }, true);
                        }}
                        className={`p-2.5 rounded-2xl border text-right transition-all cursor-pointer ${
                          active
                            ? 'bg-[#064E3B] text-white border-[#064E3B]'
                            : 'bg-white text-[#06281F] border-[#065F46]/14 hover:bg-[#ECFDF5]'
                        }`}
                      >
                        <div className="text-xs font-extrabold">{fx.label}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            active ? 'text-[#F3DC9B]' : 'text-[#547166]'
                          }`}
                        >
                          {fx.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#065F46]/12 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="notif-duration-range"
                  className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1.5"
                >
                  <Clock className="w-4 h-4 text-[#065F46]" />
                  <span>مدة بقاء الإشعار داخل التطبيق</span>
                </label>
                <span className="text-xs font-extrabold font-tabular text-[#065F46]">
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

            {/* Logo, Timestamp, Progress Bar & Top Banner Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">إظهار شعار المعهد بالإشعار</div>
                  <div className="text-[10px] text-[#547166]">عرض الشعار مع إشعار الهاتف</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.phoneShowLogo}
                  onChange={(e) => patchPrefs({ phoneShowLogo: e.target.checked })}
                  className="w-4 h-4 accent-[#065F46] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-white border border-[#065F46]/12 cursor-pointer">
                <div>
                  <div className="text-xs font-extrabold text-[#064E3B]">إظهار وقت الوصول</div>
                  <div className="text-[10px] text-[#547166]">عرض الساعة على بطاقة الإشعار</div>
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
                  <div className="text-xs font-extrabold text-[#064E3B]">شريط العدّ التنازلي</div>
                  <div className="text-[10px] text-[#547166]">أسفل بطاقة الإشعار داخل التطبيق</div>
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
                  <div className="text-xs font-extrabold text-[#064E3B] flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>شريط رسائل الإدارة العلوي</span>
                  </div>
                  <div className="text-[10px] text-[#547166]">عرض الشريط أعلى الصفحة الرئيسية</div>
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
