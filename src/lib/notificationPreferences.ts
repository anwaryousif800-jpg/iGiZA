import { resolveChannelStorageKey } from './appUpdater';

export type NotificationThemeId =
  | 'emerald_royal'
  | 'gold_luxury'
  | 'frosted_light'
  | 'midnight_dark'
  | 'ocean_sapphire'
  | 'crimson_alert';

export type NotificationCardStyle =
  | 'modern_card'
  | 'floating_pill'
  | 'bordered_ribbon'
  | 'glass_spotlight';

export type NotificationIconStyle = 'bell' | 'megaphone' | 'sparkles' | 'crest' | 'check';

export type NotificationPosition =
  | 'top-right'
  | 'top-center'
  | 'top-left'
  | 'bottom-right'
  | 'bottom-center'
  | 'bottom-left';

export type NotificationAnimation = 'slide' | 'pop' | 'fade' | 'bounce';

export type NotificationSize = 'compact' | 'normal' | 'large';

export type NotificationRingtoneId =
  | 'emerald_chime'
  | 'royal_harp'
  | 'crystal_drop'
  | 'classic_bell'
  | 'radar_pulse'
  | 'marimba_pop'
  | 'urgent_alert'
  | 'system_default'
  | 'native_phone_ringtone'
  | 'custom_audio'
  | 'silent';

export type PhoneLockScreenMode = 'public' | 'private';
export type PhoneVibrationPattern = 'normal' | 'strong' | 'gentle' | 'off';

export interface NotificationPreferences {
  theme: NotificationThemeId;
  cardStyle: NotificationCardStyle;
  iconStyle: NotificationIconStyle;
  position: NotificationPosition;
  animation: NotificationAnimation;
  size: NotificationSize;
  durationSec: number; // 2..12
  showProgressBar: boolean;
  showTimestamp: boolean;
  showTopBanner: boolean;
  ringtone: NotificationRingtoneId;
  volume: number; // 0..100
  soundOnAdminAlerts: boolean;
  soundOnToasts: boolean;
  vibrateEnabled: boolean;
  speakAdminAlerts: boolean;
  customAudioDataUrl: string;
  customAudioName: string;
  // Native Android System Phone Notification Controls
  phoneCustomLayout: boolean;
  phoneShowLogo: boolean;
  phoneLockScreenMode: PhoneLockScreenMode;
  phoneVibrationPattern: PhoneVibrationPattern;
  phoneBadgeText: string;
  serviceStatusText: string;
  nativeRingtoneUri: string;
  nativeRingtoneName: string;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  theme: 'emerald_royal',
  cardStyle: 'modern_card',
  iconStyle: 'bell',
  position: 'bottom-left',
  animation: 'slide',
  size: 'normal',
  durationSec: 5,
  showProgressBar: true,
  showTimestamp: true,
  showTopBanner: true,
  ringtone: 'emerald_chime',
  volume: 75,
  soundOnAdminAlerts: true,
  soundOnToasts: true,
  vibrateEnabled: true,
  speakAdminAlerts: false,
  customAudioDataUrl: '',
  customAudioName: '',
  phoneCustomLayout: true,
  phoneShowLogo: true,
  phoneLockScreenMode: 'public',
  phoneVibrationPattern: 'normal',
  phoneBadgeText: 'وحدة ضمان الجودة',
  serviceStatusText: 'استقبال الإشعارات الفورية مفعّل',
  nativeRingtoneUri: '',
  nativeRingtoneName: '',
};

export interface NotificationThemeMeta {
  id: NotificationThemeId;
  label: string;
  subtitle: string;
  swatchBg: string;
  swatchAccent: string;
}

export const NOTIFICATION_THEMES: readonly NotificationThemeMeta[] = [
  {
    id: 'emerald_royal',
    label: 'زمردي ملكي وذهبي',
    subtitle: 'الهوية الرسمية لمعهد الجيزة',
    swatchBg: 'bg-[#064E3B]',
    swatchAccent: 'bg-[#F3DC9B]',
  },
  {
    id: 'gold_luxury',
    label: 'ذهبي فاخر',
    subtitle: 'لامع وبارز جداً للعين',
    swatchBg: 'bg-gradient-to-l from-[#F3DC9B] to-[#D4AF4A]',
    swatchAccent: 'bg-[#042F24]',
  },
  {
    id: 'frosted_light',
    label: 'أبيض زجاجي ناعم',
    subtitle: 'هادئ ومريح للقراءة السريعة',
    swatchBg: 'bg-white border border-[#065F46]/20',
    swatchAccent: 'bg-[#065F46]',
  },
  {
    id: 'midnight_dark',
    label: 'ليلي أنيق',
    subtitle: 'داكن عصري بإضاءة زمردية',
    swatchBg: 'bg-[#0F172A]',
    swatchAccent: 'bg-[#34D399]',
  },
  {
    id: 'ocean_sapphire',
    label: 'أزرق ياقوتي',
    subtitle: 'درجة ملكية واضحة ومميزة',
    swatchBg: 'bg-[#1E3A8A]',
    swatchAccent: 'bg-[#93C5FD]',
  },
  {
    id: 'crimson_alert',
    label: 'أحمر بارز',
    subtitle: 'ممتاز للتنبيهات التي لا تفوتك',
    swatchBg: 'bg-[#991B1B]',
    swatchAccent: 'bg-[#FECACA]',
  },
];

export interface NotificationRingtoneMeta {
  id: NotificationRingtoneId;
  label: string;
  description: string;
}

export const BUILTIN_RINGTONES: readonly NotificationRingtoneMeta[] = [
  { id: 'emerald_chime', label: 'نغمة الزمرد الهادئة', description: 'رنة دافئة بنغمتين متناغمتين (مدمجة في الهاتف)' },
  { id: 'royal_harp', label: 'قيثارة ملكية', description: 'سلم موسيقي صاعد ناعم وأنيق (مدمجة في الهاتف)' },
  { id: 'crystal_drop', label: 'قطرة كريستال', description: 'رنة زجاجية صافية وسريعة (مدمجة في الهاتف)' },
  { id: 'classic_bell', label: 'جرس رسمي', description: 'جرس إداري مزدوج واضح (مدمجة في الهاتف)' },
  { id: 'radar_pulse', label: 'نبض ذكي', description: 'نبضتان عصريتان خفيفتان (مدمجة في الهاتف)' },
  { id: 'marimba_pop', label: 'نغمة خشبية مرحة', description: 'إيقاع ماريمبا لطيف وخفيف (مدمجة في الهاتف)' },
  { id: 'urgent_alert', label: 'تنبيه عاجل قوي', description: 'نغمات سريعة للفت الانتباه فوراً (مدمجة في الهاتف)' },
  { id: 'system_default', label: 'نغمة الهاتف الافتراضية', description: 'استخدام نغمة الإشعارات الافتراضية لجهازك' },
  { id: 'silent', label: 'صامت (بدون صوت)', description: 'إظهار الإشعار على الهاتف بصرياً فقط' },
];

export interface NotificationPresetMeta {
  id: string;
  label: string;
  description: string;
  patch: Partial<NotificationPreferences>;
}

export const NOTIFICATION_STYLE_PRESETS: readonly NotificationPresetMeta[] = [
  {
    id: 'official_calm',
    label: 'رسمي هادئ',
    description: 'زمردي ملكي + نغمة الزمرد',
    patch: {
      theme: 'emerald_royal',
      cardStyle: 'modern_card',
      iconStyle: 'crest',
      position: 'bottom-left',
      animation: 'slide',
      size: 'normal',
      ringtone: 'emerald_chime',
      durationSec: 5,
      showProgressBar: true,
    },
  },
  {
    id: 'luxury_gold',
    label: 'فاخر وملفت',
    description: 'ذهبي فاخر + قيثارة ملكية + ارتداد',
    patch: {
      theme: 'gold_luxury',
      cardStyle: 'glass_spotlight',
      iconStyle: 'sparkles',
      position: 'top-center',
      animation: 'bounce',
      size: 'large',
      ringtone: 'royal_harp',
      durationSec: 6,
      showProgressBar: true,
    },
  },
  {
    id: 'midnight_modern',
    label: 'ليلي عصري',
    description: 'داكن أنيق + قطرة كريستال + شريط انسيابي',
    patch: {
      theme: 'midnight_dark',
      cardStyle: 'floating_pill',
      iconStyle: 'bell',
      position: 'top-left',
      animation: 'pop',
      size: 'normal',
      ringtone: 'crystal_drop',
      durationSec: 4,
      showProgressBar: true,
    },
  },
  {
    id: 'high_priority',
    label: 'تنبيه عاجل واضح',
    description: 'أحمر بارز + تنبيه قوي + حجم كبير',
    patch: {
      theme: 'crimson_alert',
      cardStyle: 'bordered_ribbon',
      iconStyle: 'megaphone',
      position: 'top-center',
      animation: 'bounce',
      size: 'large',
      ringtone: 'urgent_alert',
      durationSec: 8,
      showProgressBar: true,
    },
  },
  {
    id: 'minimal_silent',
    label: 'بسيط وصامت',
    description: 'أبيض زجاجي + مضغوط + بدون صوت',
    patch: {
      theme: 'frosted_light',
      cardStyle: 'modern_card',
      iconStyle: 'check',
      position: 'bottom-right',
      animation: 'fade',
      size: 'compact',
      ringtone: 'silent',
      durationSec: 4,
      showProgressBar: false,
    },
  },
];

const VALID_THEMES = new Set<string>(NOTIFICATION_THEMES.map((t) => t.id));
const VALID_CARD_STYLES = new Set<string>([
  'modern_card',
  'floating_pill',
  'bordered_ribbon',
  'glass_spotlight',
]);
const VALID_ICONS = new Set<string>(['bell', 'megaphone', 'sparkles', 'crest', 'check']);
const VALID_POSITIONS = new Set<string>([
  'top-right',
  'top-center',
  'top-left',
  'bottom-right',
  'bottom-center',
  'bottom-left',
]);
const VALID_ANIMATIONS = new Set<string>(['slide', 'pop', 'fade', 'bounce']);
const VALID_SIZES = new Set<string>(['compact', 'normal', 'large']);
const VALID_RINGTONES = new Set<string>([
  ...BUILTIN_RINGTONES.map((r) => r.id),
  'native_phone_ringtone',
  'custom_audio',
]);
const VALID_LOCKSCREEN_MODES = new Set<string>(['public', 'private']);
const VALID_VIBRATION_PATTERNS = new Set<string>(['normal', 'strong', 'gentle', 'off']);

export const NOTIFICATION_PREFS_STORAGE_KEY = resolveChannelStorageKey(
  'giza_notification_prefs_v1'
);

export const MAX_CUSTOM_AUDIO_BYTES = 400 * 1024; // 400 KB limit for fast localStorage persistence

export function sanitizeNotificationPreferences(
  raw: Partial<NotificationPreferences> | null | undefined
): NotificationPreferences {
  const input = raw ?? {};
  const theme =
    typeof input.theme === 'string' && VALID_THEMES.has(input.theme)
      ? (input.theme as NotificationThemeId)
      : DEFAULT_NOTIFICATION_PREFERENCES.theme;
  const cardStyle =
    typeof input.cardStyle === 'string' && VALID_CARD_STYLES.has(input.cardStyle)
      ? (input.cardStyle as NotificationCardStyle)
      : DEFAULT_NOTIFICATION_PREFERENCES.cardStyle;
  const iconStyle =
    typeof input.iconStyle === 'string' && VALID_ICONS.has(input.iconStyle)
      ? (input.iconStyle as NotificationIconStyle)
      : DEFAULT_NOTIFICATION_PREFERENCES.iconStyle;
  const position =
    typeof input.position === 'string' && VALID_POSITIONS.has(input.position)
      ? (input.position as NotificationPosition)
      : DEFAULT_NOTIFICATION_PREFERENCES.position;
  const animation =
    typeof input.animation === 'string' && VALID_ANIMATIONS.has(input.animation)
      ? (input.animation as NotificationAnimation)
      : DEFAULT_NOTIFICATION_PREFERENCES.animation;
  const size =
    typeof input.size === 'string' && VALID_SIZES.has(input.size)
      ? (input.size as NotificationSize)
      : DEFAULT_NOTIFICATION_PREFERENCES.size;

  const customAudioDataUrl =
    typeof input.customAudioDataUrl === 'string' &&
    /^data:audio\/(mpeg|mp3|wav|ogg|webm|mp4|aac|x-m4a);base64,/i.test(input.customAudioDataUrl) &&
    input.customAudioDataUrl.length <= 650_000
      ? input.customAudioDataUrl
      : '';
  const customAudioName =
    customAudioDataUrl && typeof input.customAudioName === 'string'
      ? input.customAudioName.trim().slice(0, 80)
      : '';

  const nativeRingtoneUri =
    typeof input.nativeRingtoneUri === 'string' &&
    /^(content|android\.resource):\/\//i.test(input.nativeRingtoneUri.trim()) &&
    input.nativeRingtoneUri.trim().length <= 500
      ? input.nativeRingtoneUri.trim()
      : '';
  const nativeRingtoneName =
    nativeRingtoneUri && typeof input.nativeRingtoneName === 'string'
      ? input.nativeRingtoneName.trim().slice(0, 80)
      : '';

  let ringtone =
    typeof input.ringtone === 'string' && VALID_RINGTONES.has(input.ringtone)
      ? (input.ringtone as NotificationRingtoneId)
      : DEFAULT_NOTIFICATION_PREFERENCES.ringtone;
  if (ringtone === 'custom_audio' && !customAudioDataUrl) {
    ringtone = DEFAULT_NOTIFICATION_PREFERENCES.ringtone;
  }
  if (ringtone === 'native_phone_ringtone' && !nativeRingtoneUri) {
    ringtone = DEFAULT_NOTIFICATION_PREFERENCES.ringtone;
  }

  const phoneLockScreenMode =
    typeof input.phoneLockScreenMode === 'string' &&
    VALID_LOCKSCREEN_MODES.has(input.phoneLockScreenMode)
      ? (input.phoneLockScreenMode as PhoneLockScreenMode)
      : DEFAULT_NOTIFICATION_PREFERENCES.phoneLockScreenMode;

  const phoneVibrationPattern =
    typeof input.phoneVibrationPattern === 'string' &&
    VALID_VIBRATION_PATTERNS.has(input.phoneVibrationPattern)
      ? (input.phoneVibrationPattern as PhoneVibrationPattern)
      : DEFAULT_NOTIFICATION_PREFERENCES.phoneVibrationPattern;

  const phoneBadgeText =
    typeof input.phoneBadgeText === 'string' && input.phoneBadgeText.trim().length > 0
      ? input.phoneBadgeText.trim().slice(0, 42)
      : DEFAULT_NOTIFICATION_PREFERENCES.phoneBadgeText;

  const serviceStatusText =
    typeof input.serviceStatusText === 'string' && input.serviceStatusText.trim().length > 0
      ? input.serviceStatusText.trim().slice(0, 64)
      : DEFAULT_NOTIFICATION_PREFERENCES.serviceStatusText;

  const durationSec = Math.max(
    2,
    Math.min(12, Math.round(Number(input.durationSec ?? DEFAULT_NOTIFICATION_PREFERENCES.durationSec)))
  );
  const volume = Math.max(
    0,
    Math.min(100, Math.round(Number(input.volume ?? DEFAULT_NOTIFICATION_PREFERENCES.volume)))
  );

  return {
    theme,
    cardStyle,
    iconStyle,
    position,
    animation,
    size,
    durationSec: Number.isFinite(durationSec) ? durationSec : DEFAULT_NOTIFICATION_PREFERENCES.durationSec,
    showProgressBar:
      typeof input.showProgressBar === 'boolean'
        ? input.showProgressBar
        : DEFAULT_NOTIFICATION_PREFERENCES.showProgressBar,
    showTimestamp:
      typeof input.showTimestamp === 'boolean'
        ? input.showTimestamp
        : DEFAULT_NOTIFICATION_PREFERENCES.showTimestamp,
    showTopBanner:
      typeof input.showTopBanner === 'boolean'
        ? input.showTopBanner
        : DEFAULT_NOTIFICATION_PREFERENCES.showTopBanner,
    ringtone,
    volume: Number.isFinite(volume) ? volume : DEFAULT_NOTIFICATION_PREFERENCES.volume,
    soundOnAdminAlerts:
      typeof input.soundOnAdminAlerts === 'boolean'
        ? input.soundOnAdminAlerts
        : DEFAULT_NOTIFICATION_PREFERENCES.soundOnAdminAlerts,
    soundOnToasts:
      typeof input.soundOnToasts === 'boolean'
        ? input.soundOnToasts
        : DEFAULT_NOTIFICATION_PREFERENCES.soundOnToasts,
    vibrateEnabled:
      typeof input.vibrateEnabled === 'boolean'
        ? input.vibrateEnabled
        : DEFAULT_NOTIFICATION_PREFERENCES.vibrateEnabled,
    speakAdminAlerts:
      typeof input.speakAdminAlerts === 'boolean'
        ? input.speakAdminAlerts
        : DEFAULT_NOTIFICATION_PREFERENCES.speakAdminAlerts,
    customAudioDataUrl,
    customAudioName,
    phoneCustomLayout:
      typeof input.phoneCustomLayout === 'boolean'
        ? input.phoneCustomLayout
        : DEFAULT_NOTIFICATION_PREFERENCES.phoneCustomLayout,
    phoneShowLogo:
      typeof input.phoneShowLogo === 'boolean'
        ? input.phoneShowLogo
        : DEFAULT_NOTIFICATION_PREFERENCES.phoneShowLogo,
    phoneLockScreenMode,
    phoneVibrationPattern,
    phoneBadgeText,
    serviceStatusText,
    nativeRingtoneUri,
    nativeRingtoneName,
  };
}

export function loadNotificationPreferences(): NotificationPreferences {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const raw = window.localStorage.getItem(NOTIFICATION_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return sanitizeNotificationPreferences(parsed);
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

export function saveNotificationPreferences(prefs: NotificationPreferences): NotificationPreferences {
  const clean = sanitizeNotificationPreferences(prefs);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(NOTIFICATION_PREFS_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // Fallback without custom audio if storage quota is tight
    try {
      const lite = { ...clean, customAudioDataUrl: '', customAudioName: '' };
      if (lite.ringtone === 'custom_audio') lite.ringtone = 'emerald_chime';
      window.localStorage.setItem(NOTIFICATION_PREFS_STORAGE_KEY, JSON.stringify(lite));
      return lite;
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

export function getRingtoneLabel(
  prefs: Pick<NotificationPreferences, 'ringtone' | 'customAudioName' | 'nativeRingtoneName'>
): string {
  if (prefs.ringtone === 'native_phone_ringtone') {
    return prefs.nativeRingtoneName ? `نغمة الهاتف: ${prefs.nativeRingtoneName}` : 'نغمة من الهاتف';
  }
  if (prefs.ringtone === 'custom_audio') {
    return prefs.customAudioName ? `نغمتك: ${prefs.customAudioName}` : 'نغمة مخصصة';
  }
  return BUILTIN_RINGTONES.find((r) => r.id === prefs.ringtone)?.label ?? 'نغمة الزمرد الهادئة';
}

// ============================================================================
// Android Native Phone Notification Bridge Sync (Samsung One UI / Android 8-16)
// ============================================================================

interface GizaNativeNotifBridge {
  syncNotificationStyle?: (prefsJson: string) => void;
  sendTestNativeNotification?: (title: string, body: string, urgent: boolean) => void;
  openNativeRingtonePicker?: () => void;
  openNativeNotificationSettings?: () => void;
}

function getNativeNotifBridge(): GizaNativeNotifBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { GizaNativeNotifications?: GizaNativeNotifBridge })
    .GizaNativeNotifications;
  return bridge ?? null;
}

export function hasNativePhoneNotificationCustomizer(): boolean {
  const bridge = getNativeNotifBridge();
  return Boolean(bridge && typeof bridge.syncNotificationStyle === 'function');
}

export function buildNativeNotificationStylePayload(prefs: NotificationPreferences): string {
  const clean = sanitizeNotificationPreferences(prefs);
  return JSON.stringify({
    theme: clean.theme,
    cardStyle: clean.cardStyle,
    size: clean.size,
    showTimestamp: clean.showTimestamp,
    ringtone: clean.ringtone,
    vibrateEnabled: clean.vibrateEnabled,
    phoneCustomLayout: clean.phoneCustomLayout,
    phoneShowLogo: clean.phoneShowLogo,
    phoneLockScreenMode: clean.phoneLockScreenMode,
    phoneVibrationPattern: clean.phoneVibrationPattern,
    phoneBadgeText: clean.phoneBadgeText,
    serviceStatusText: clean.serviceStatusText,
    nativeRingtoneUri: clean.nativeRingtoneUri,
    nativeRingtoneName: clean.nativeRingtoneName,
  });
}

export function syncNotificationPrefsToNative(prefs: NotificationPreferences): boolean {
  const bridge = getNativeNotifBridge();
  if (!bridge || typeof bridge.syncNotificationStyle !== 'function') {
    return false;
  }
  try {
    bridge.syncNotificationStyle(buildNativeNotificationStylePayload(prefs));
    return true;
  } catch {
    return false;
  }
}

export function sendNativePhoneTestNotification(
  prefs: NotificationPreferences,
  opts: { title: string; body: string; urgent: boolean }
): boolean {
  const bridge = getNativeNotifBridge();
  if (!bridge) return false;
  try {
    if (typeof bridge.syncNotificationStyle === 'function') {
      bridge.syncNotificationStyle(buildNativeNotificationStylePayload(prefs));
    }
    if (typeof bridge.sendTestNativeNotification === 'function') {
      bridge.sendTestNativeNotification(opts.title, opts.body, opts.urgent);
      return true;
    }
  } catch {
    // ignore native error
  }
  return false;
}

export function openNativePhoneRingtonePicker(): boolean {
  const bridge = getNativeNotifBridge();
  if (!bridge || typeof bridge.openNativeRingtonePicker !== 'function') {
    return false;
  }
  try {
    bridge.openNativeRingtonePicker();
    return true;
  } catch {
    return false;
  }
}

export function openNativePhoneNotificationSettings(): boolean {
  const bridge = getNativeNotifBridge();
  if (!bridge || typeof bridge.openNativeNotificationSettings !== 'function') {
    return false;
  }
  try {
    bridge.openNativeNotificationSettings();
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// Built-in Offline Studio Web Audio Synthesizer + Custom Ringtone Player
// Works 100% offline on Web, Windows EXE (Electron), and Android APK WebView
// ============================================================================

let sharedAudioCtx: AudioContext | null = null;
let activeCustomAudioEl: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  wave: OscillatorType = 'sine',
  freqEnd?: number
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd && freqEnd !== freq) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playNotificationRingtone(
  ringtone: NotificationRingtoneId,
  volumePercent = 75,
  customAudioDataUrl = ''
): void {
  const vol = Math.max(0, Math.min(1, volumePercent / 100));
  if (ringtone === 'silent' || vol <= 0.01) return;
  if (ringtone === 'system_default' || ringtone === 'native_phone_ringtone') {
    // Play a subtle confirmation chime in WebView preview; the real phone ringtone plays natively on Android
    const previewCtx = getAudioContext();
    if (previewCtx) {
      scheduleTone(previewCtx, 659.25, 0, 0.16, vol * 0.2, 'sine');
      scheduleTone(previewCtx, 880, 0.1, 0.22, vol * 0.22, 'sine');
    }
    return;
  }

  if (ringtone === 'custom_audio' && customAudioDataUrl) {
    try {
      if (activeCustomAudioEl) {
        activeCustomAudioEl.pause();
        activeCustomAudioEl.currentTime = 0;
      }
      const audio = new Audio(customAudioDataUrl);
      audio.volume = vol;
      activeCustomAudioEl = audio;
      void audio.play().catch(() => {
        // Fallback silently if browser autoplay blocked
      });
      return;
    } catch {
      // Fallback to built-in chime below
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  const master = vol * 0.28;

  switch (ringtone) {
    case 'emerald_chime':
      scheduleTone(ctx, 523.25, 0, 0.24, master, 'sine'); // C5
      scheduleTone(ctx, 783.99, 0.13, 0.36, master * 0.95, 'sine'); // G5
      scheduleTone(ctx, 1046.5, 0.13, 0.3, master * 0.28, 'triangle'); // harmonic shimmer
      break;

    case 'royal_harp':
      scheduleTone(ctx, 659.25, 0.0, 0.22, master * 0.8, 'triangle'); // E5
      scheduleTone(ctx, 830.61, 0.08, 0.24, master * 0.85, 'triangle'); // G#5
      scheduleTone(ctx, 987.77, 0.16, 0.26, master * 0.9, 'sine'); // B5
      scheduleTone(ctx, 1318.51, 0.25, 0.42, master, 'sine'); // E6
      break;

    case 'crystal_drop':
      scheduleTone(ctx, 1174.66, 0.0, 0.16, master * 0.9, 'sine', 1567.98);
      scheduleTone(ctx, 1760.0, 0.1, 0.28, master * 0.65, 'sine');
      break;

    case 'classic_bell':
      scheduleTone(ctx, 880, 0.0, 0.2, master, 'sine');
      scheduleTone(ctx, 1760, 0.0, 0.14, master * 0.3, 'triangle');
      scheduleTone(ctx, 880, 0.22, 0.26, master * 0.95, 'sine');
      scheduleTone(ctx, 1760, 0.22, 0.18, master * 0.28, 'triangle');
      break;

    case 'radar_pulse':
      scheduleTone(ctx, 440, 0.0, 0.12, master * 0.85, 'sine', 660);
      scheduleTone(ctx, 554.37, 0.16, 0.18, master * 0.95, 'sine', 880);
      break;

    case 'marimba_pop':
      scheduleTone(ctx, 587.33, 0.0, 0.12, master, 'triangle'); // D5
      scheduleTone(ctx, 739.99, 0.09, 0.13, master * 0.95, 'triangle'); // F#5
      scheduleTone(ctx, 880.0, 0.18, 0.22, master, 'triangle'); // A5
      break;

    case 'urgent_alert':
      scheduleTone(ctx, 987.77, 0.0, 0.14, master, 'square');
      scheduleTone(ctx, 1318.51, 0.16, 0.14, master, 'square');
      scheduleTone(ctx, 987.77, 0.32, 0.14, master, 'square');
      scheduleTone(ctx, 1318.51, 0.48, 0.22, master, 'triangle');
      break;

    default:
      scheduleTone(ctx, 523.25, 0, 0.22, master, 'sine');
      scheduleTone(ctx, 783.99, 0.12, 0.3, master * 0.9, 'sine');
      break;
  }
}

export function triggerNotificationVibration(enabled: boolean, urgent = false): void {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(urgent ? [150, 70, 150, 70, 200] : [110, 50, 110]);
    }
  } catch {
    // ignore unsupported device vibration
  }
}
