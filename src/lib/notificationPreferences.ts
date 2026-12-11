import { resolveChannelStorageKey } from './appUpdater';

export type NotificationThemeId =
  | 'emerald_royal'
  | 'gold_luxury'
  | 'frosted_light'
  | 'midnight_dark'
  | 'ocean_sapphire'
  | 'crimson_alert'
  | 'custom_color';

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

export type NotificationAnimation =
  | 'slide'
  | 'slide_bottom'
  | 'slide_right'
  | 'slide_left'
  | 'circle_reveal'
  | 'pop'
  | 'fade'
  | 'bounce';

export type NotificationVisualEffect =
  | 'none'
  | 'pulse_circle'
  | 'ripple_waves'
  | 'shimmer_sweep';

export type NotificationSize = 'compact' | 'normal' | 'large';

export type NotificationRingtoneId =
  | 'emerald_chime'
  | 'royal_harp'
  | 'crystal_drop'
  | 'classic_bell'
  | 'radar_pulse'
  | 'marimba_pop'
  | 'oriental_oud'
  | 'glass_chord'
  | 'soft_whistle'
  | 'urgent_alert'
  | 'system_default'
  | 'native_phone_ringtone'
  | 'custom_audio'
  | 'silent';

export type PhoneLockScreenMode = 'public' | 'private';
export type PhoneVibrationPattern = 'normal' | 'strong' | 'gentle' | 'off';
export type PhoneColorFillMode = 'full_card' | 'inner_card' | 'system_stock';

export interface NotificationColorPalette {
  bgColor: string;
  bgEndColor: string;
  titleColor: string;
  textColor: string;
  accentColor: string;
  useGradient: boolean;
  isLightBg: boolean;
}

export interface NotificationPreferences {
  theme: NotificationThemeId;
  customBgColor: string;
  customBgEndColor: string;
  useCustomGradient: boolean;
  customTitleColor: string;
  customTextColor: string;
  customAccentColor: string;
  cardStyle: NotificationCardStyle;
  iconStyle: NotificationIconStyle;
  position: NotificationPosition;
  animation: NotificationAnimation;
  visualEffect: NotificationVisualEffect;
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
  phoneColorFillMode: PhoneColorFillMode;
  colorizeServiceBar: boolean;
  phoneCustomLayout: boolean;
  phoneShowLogo: boolean;
  phoneLockScreenMode: PhoneLockScreenMode;
  phoneVibrationPattern: PhoneVibrationPattern;
  phoneBadgeText: string;
  serviceStatusText: string;
  nativeRingtoneUri: string;
  nativeRingtoneName: string;
}

export const THEME_COLOR_PALETTES: Record<
  Exclude<NotificationThemeId, 'custom_color'>,
  Omit<NotificationColorPalette, 'isLightBg'>
> = {
  emerald_royal: {
    bgColor: '#064E3B',
    bgEndColor: '#04664A',
    titleColor: '#F8E7B1',
    textColor: '#FFFFFF',
    accentColor: '#F3DC9B',
    useGradient: true,
  },
  gold_luxury: {
    bgColor: '#D4AF4A',
    bgEndColor: '#F3DC9B',
    titleColor: '#042F24',
    textColor: '#06281F',
    accentColor: '#064E3B',
    useGradient: true,
  },
  frosted_light: {
    bgColor: '#FFFFFF',
    bgEndColor: '#F0FAF5',
    titleColor: '#064E3B',
    textColor: '#1E3A30',
    accentColor: '#065F46',
    useGradient: true,
  },
  midnight_dark: {
    bgColor: '#0F172A',
    bgEndColor: '#1E293B',
    titleColor: '#6EE7B7',
    textColor: '#F8FAFC',
    accentColor: '#34D399',
    useGradient: true,
  },
  ocean_sapphire: {
    bgColor: '#1E3A8A',
    bgEndColor: '#1D4ED8',
    titleColor: '#DBEAFE',
    textColor: '#FFFFFF',
    accentColor: '#93C5FD',
    useGradient: true,
  },
  crimson_alert: {
    bgColor: '#991B1B',
    bgEndColor: '#B91C1C',
    titleColor: '#FEF3C7',
    textColor: '#FFFFFF',
    accentColor: '#FDE68A',
    useGradient: true,
  },
};

export interface QuickColorSwatch {
  id: string;
  label: string;
  bgColor: string;
  bgEndColor: string;
  titleColor: string;
  textColor: string;
  accentColor: string;
}

export const QUICK_FULL_COLOR_SWATCHES: readonly QuickColorSwatch[] = [
  {
    id: 'emerald',
    label: 'زمردي',
    bgColor: '#064E3B',
    bgEndColor: '#047857',
    titleColor: '#F8E7B1',
    textColor: '#FFFFFF',
    accentColor: '#F3DC9B',
  },
  {
    id: 'royal_blue',
    label: 'أزرق ملكي',
    bgColor: '#1D4ED8',
    bgEndColor: '#2563EB',
    titleColor: '#DBEAFE',
    textColor: '#FFFFFF',
    accentColor: '#93C5FD',
  },
  {
    id: 'deep_navy',
    label: 'كحلي ليلي',
    bgColor: '#0F172A',
    bgEndColor: '#1E293B',
    titleColor: '#6EE7B7',
    textColor: '#FFFFFF',
    accentColor: '#34D399',
  },
  {
    id: 'violet',
    label: 'بنفسجي',
    bgColor: '#6D28D9',
    bgEndColor: '#7C3AED',
    titleColor: '#EDE9FE',
    textColor: '#FFFFFF',
    accentColor: '#DDD6FE',
  },
  {
    id: 'crimson',
    label: 'أحمر قرمزي',
    bgColor: '#B91C1C',
    bgEndColor: '#DC2626',
    titleColor: '#FEF3C7',
    textColor: '#FFFFFF',
    accentColor: '#FDE68A',
  },
  {
    id: 'rose_pink',
    label: 'وردي غامق',
    bgColor: '#BE185D',
    bgEndColor: '#DB2777',
    titleColor: '#FCE7F3',
    textColor: '#FFFFFF',
    accentColor: '#FBCFE8',
  },
  {
    id: 'teal',
    label: 'فيروزي',
    bgColor: '#0F766E',
    bgEndColor: '#0D9488',
    titleColor: '#CCFBF1',
    textColor: '#FFFFFF',
    accentColor: '#99F6E4',
  },
  {
    id: 'sky_cyan',
    label: 'سماوي',
    bgColor: '#0369A1',
    bgEndColor: '#0284C7',
    titleColor: '#E0F2FE',
    textColor: '#FFFFFF',
    accentColor: '#BAE6FD',
  },
  {
    id: 'amber_orange',
    label: 'برتقالي دافئ',
    bgColor: '#C2410C',
    bgEndColor: '#EA580C',
    titleColor: '#FFEDD5',
    textColor: '#FFFFFF',
    accentColor: '#FED7AA',
  },
  {
    id: 'gold',
    label: 'ذهبي فاخر',
    bgColor: '#CA8A04',
    bgEndColor: '#EAB308',
    titleColor: '#FFFBEB',
    textColor: '#FFFFFF',
    accentColor: '#FEF08A',
  },
  {
    id: 'forest',
    label: 'أخضر غابات',
    bgColor: '#15803D',
    bgEndColor: '#16A34A',
    titleColor: '#DCFCE7',
    textColor: '#FFFFFF',
    accentColor: '#BBF7D0',
  },
  {
    id: 'indigo',
    label: 'نيلي عميق',
    bgColor: '#3730A3',
    bgEndColor: '#4F46E5',
    titleColor: '#E0E7FF',
    textColor: '#FFFFFF',
    accentColor: '#C7D2FE',
  },
  {
    id: 'chocolate',
    label: 'بني قهوة',
    bgColor: '#5C3A21',
    bgEndColor: '#7C4D2B',
    titleColor: '#FDE68A',
    textColor: '#FFFFFF',
    accentColor: '#FCD34D',
  },
  {
    id: 'obsidian',
    label: 'أسود فحمي',
    bgColor: '#111827',
    bgEndColor: '#1F2937',
    titleColor: '#F9FAFB',
    textColor: '#F3F4F6',
    accentColor: '#F3DC9B',
  },
  {
    id: 'mint_light',
    label: 'نعناعي فاتح',
    bgColor: '#D1FAE5',
    bgEndColor: '#A7F3D0',
    titleColor: '#064E3B',
    textColor: '#0F172A',
    accentColor: '#047857',
  },
  {
    id: 'cream_gold',
    label: 'كريمي ذهبي',
    bgColor: '#FEF3C7',
    bgEndColor: '#FDE68A',
    titleColor: '#78350F',
    textColor: '#0F172A',
    accentColor: '#92400E',
  },
];

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  theme: 'emerald_royal',
  customBgColor: '#064E3B',
  customBgEndColor: '#04664A',
  useCustomGradient: true,
  customTitleColor: '#F8E7B1',
  customTextColor: '#FFFFFF',
  customAccentColor: '#F3DC9B',
  cardStyle: 'modern_card',
  iconStyle: 'bell',
  position: 'bottom-left',
  animation: 'slide',
  visualEffect: 'pulse_circle',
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
  phoneColorFillMode: 'full_card',
  colorizeServiceBar: true,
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
  id: Exclude<NotificationThemeId, 'custom_color'>;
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
  {
    id: 'emerald_chime',
    label: 'نغمة الزمرد الهادئة',
    description: 'رنة دافئة بنغمتين متناغمتين (مدمجة في الهاتف)',
  },
  {
    id: 'royal_harp',
    label: 'قيثارة ملكية',
    description: 'سلم موسيقي صاعد ناعم وأنيق (مدمجة في الهاتف)',
  },
  {
    id: 'crystal_drop',
    label: 'قطرة كريستال',
    description: 'رنة زجاجية صافية وسريعة (مدمجة في الهاتف)',
  },
  {
    id: 'classic_bell',
    label: 'جرس رسمي',
    description: 'جرس إداري مزدوج واضح (مدمجة في الهاتف)',
  },
  {
    id: 'radar_pulse',
    label: 'نبض ذكي',
    description: 'نبضتان عصريتان خفيفتان (مدمجة في الهاتف)',
  },
  {
    id: 'marimba_pop',
    label: 'نغمة خشبية مرحة',
    description: 'إيقاع ماريمبا لطيف وخفيف (مدمجة في الهاتف)',
  },
  {
    id: 'oriental_oud',
    label: 'وتر شرقي هادئ',
    description: 'نغمة عربية دافئة مميزة وأنيقة (مدمجة في الهاتف)',
  },
  {
    id: 'glass_chord',
    label: 'كورد زجاجي فاخر',
    description: 'تناغم ثلاثي ناعم ومريح للأذن (مدمجة في الهاتف)',
  },
  {
    id: 'soft_whistle',
    label: 'صفارة لطيفة',
    description: 'رنة سريعة واضحة ومحببة (مدمجة في الهاتف)',
  },
  {
    id: 'urgent_alert',
    label: 'تنبيه عاجل قوي',
    description: 'نغمات سريعة للفت الانتباه فوراً (مدمجة في الهاتف)',
  },
  {
    id: 'system_default',
    label: 'نغمة الهاتف الافتراضية',
    description: 'استخدام نغمة الإشعارات الافتراضية لجهازك',
  },
  {
    id: 'silent',
    label: 'صامت (بدون صوت)',
    description: 'إظهار الإشعار على الهاتف بصرياً فقط',
  },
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
    label: 'زمردي كامل',
    description: 'إشعار أخضر بالكامل + نغمة الزمرد',
    patch: {
      theme: 'emerald_royal',
      customBgColor: '#064E3B',
      customBgEndColor: '#04664A',
      customTitleColor: '#F8E7B1',
      customTextColor: '#FFFFFF',
      customAccentColor: '#F3DC9B',
      phoneColorFillMode: 'full_card',
      colorizeServiceBar: true,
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
    label: 'ذهبي ملكي',
    description: 'ذهبي بارز + قيثارة ملكية + ارتداد',
    patch: {
      theme: 'custom_color',
      customBgColor: '#B45309',
      customBgEndColor: '#D97706',
      customTitleColor: '#FEF3C7',
      customTextColor: '#FFFFFF',
      customAccentColor: '#FDE68A',
      phoneColorFillMode: 'full_card',
      colorizeServiceBar: true,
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
    label: 'ليلي كحلي',
    description: 'داكن بالكامل + وتر شرقي هادئ',
    patch: {
      theme: 'midnight_dark',
      customBgColor: '#0F172A',
      customBgEndColor: '#1E293B',
      customTitleColor: '#6EE7B7',
      customTextColor: '#F8FAFC',
      customAccentColor: '#34D399',
      phoneColorFillMode: 'full_card',
      colorizeServiceBar: true,
      cardStyle: 'floating_pill',
      iconStyle: 'bell',
      position: 'top-left',
      animation: 'pop',
      size: 'normal',
      ringtone: 'oriental_oud',
      durationSec: 5,
      showProgressBar: true,
    },
  },
  {
    id: 'high_priority',
    label: 'أحمر عاجل',
    description: 'أحمر كامل + تنبيه قوي + حجم كبير',
    patch: {
      theme: 'crimson_alert',
      customBgColor: '#991B1B',
      customBgEndColor: '#B91C1C',
      customTitleColor: '#FEF3C7',
      customTextColor: '#FFFFFF',
      customAccentColor: '#FDE68A',
      phoneColorFillMode: 'full_card',
      colorizeServiceBar: true,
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
    id: 'royal_violet',
    label: 'بنفسجي عصري',
    description: 'بنفسجي كامل + كورد زجاجي فاخر',
    patch: {
      theme: 'custom_color',
      customBgColor: '#6D28D9',
      customBgEndColor: '#7C3AED',
      customTitleColor: '#EDE9FE',
      customTextColor: '#FFFFFF',
      customAccentColor: '#DDD6FE',
      phoneColorFillMode: 'full_card',
      colorizeServiceBar: true,
      cardStyle: 'modern_card',
      iconStyle: 'sparkles',
      position: 'bottom-right',
      animation: 'slide',
      size: 'normal',
      ringtone: 'glass_chord',
      durationSec: 5,
      showProgressBar: true,
    },
  },
];

// ============================================================================
// Hex Color Sanitization, Auto-Contrast & Resolution Helpers
// ============================================================================

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback.toUpperCase();
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function getHexColorLuminance(hex: string): number {
  const clean = sanitizeHexColor(hex, '#064E3B');
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLightHexColor(hex: string): boolean {
  return getHexColorLuminance(hex) > 0.58;
}

export function deriveAutoContrastColors(bgHex: string): {
  titleColor: string;
  textColor: string;
  accentColor: string;
} {
  const light = isLightHexColor(bgHex);
  if (light) {
    return {
      titleColor: '#06281F',
      textColor: '#0F172A',
      accentColor: '#065F46',
    };
  }
  return {
    titleColor: '#FEF3C7',
    textColor: '#FFFFFF',
    accentColor: '#F3DC9B',
  };
}

export function resolveEffectiveNotificationColors(
  prefs: Pick<
    NotificationPreferences,
    | 'theme'
    | 'customBgColor'
    | 'customBgEndColor'
    | 'useCustomGradient'
    | 'customTitleColor'
    | 'customTextColor'
    | 'customAccentColor'
  >
): NotificationColorPalette {
  if (prefs.theme !== 'custom_color') {
    const preset = THEME_COLOR_PALETTES[prefs.theme] ?? THEME_COLOR_PALETTES.emerald_royal;
    return {
      bgColor: preset.bgColor,
      bgEndColor: preset.bgEndColor,
      titleColor: preset.titleColor,
      textColor: preset.textColor,
      accentColor: preset.accentColor,
      useGradient: prefs.useCustomGradient,
      isLightBg: isLightHexColor(preset.bgColor),
    };
  }

  const bgColor = sanitizeHexColor(prefs.customBgColor, DEFAULT_NOTIFICATION_PREFERENCES.customBgColor);
  const bgEndColor = sanitizeHexColor(prefs.customBgEndColor, bgColor);
  const auto = deriveAutoContrastColors(bgColor);
  const titleColor = sanitizeHexColor(prefs.customTitleColor, auto.titleColor);
  const textColor = sanitizeHexColor(prefs.customTextColor, auto.textColor);
  const accentColor = sanitizeHexColor(prefs.customAccentColor, auto.accentColor);

  return {
    bgColor,
    bgEndColor,
    titleColor,
    textColor,
    accentColor,
    useGradient: Boolean(prefs.useCustomGradient),
    isLightBg: isLightHexColor(bgColor),
  };
}

const VALID_THEMES = new Set<string>([
  ...NOTIFICATION_THEMES.map((t) => t.id),
  'custom_color',
]);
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
const VALID_ANIMATIONS = new Set<string>([
  'slide',
  'slide_bottom',
  'slide_right',
  'slide_left',
  'circle_reveal',
  'pop',
  'fade',
  'bounce',
]);
const VALID_VISUAL_EFFECTS = new Set<string>([
  'none',
  'pulse_circle',
  'ripple_waves',
  'shimmer_sweep',
]);
const VALID_SIZES = new Set<string>(['compact', 'normal', 'large']);
const VALID_RINGTONES = new Set<string>([
  ...BUILTIN_RINGTONES.map((r) => r.id),
  'native_phone_ringtone',
  'custom_audio',
]);
const VALID_LOCKSCREEN_MODES = new Set<string>(['public', 'private']);
const VALID_VIBRATION_PATTERNS = new Set<string>(['normal', 'strong', 'gentle', 'off']);
const VALID_FILL_MODES = new Set<string>(['full_card', 'inner_card', 'system_stock']);

export const NOTIFICATION_PREFS_STORAGE_KEY = resolveChannelStorageKey(
  'giza_notification_prefs_v1'
);

export const MAX_CUSTOM_AUDIO_BYTES = 500 * 1024; // 500 KB limit for fast localStorage & Android MediaStore import

export function sanitizeNotificationPreferences(
  raw: Partial<NotificationPreferences> | null | undefined
): NotificationPreferences {
  const input = raw ?? {};
  const theme =
    typeof input.theme === 'string' && VALID_THEMES.has(input.theme)
      ? (input.theme as NotificationThemeId)
      : DEFAULT_NOTIFICATION_PREFERENCES.theme;

  const basePalette =
    theme !== 'custom_color'
      ? (THEME_COLOR_PALETTES[theme] ?? THEME_COLOR_PALETTES.emerald_royal)
      : THEME_COLOR_PALETTES.emerald_royal;

  const customBgColor = sanitizeHexColor(input.customBgColor, basePalette.bgColor);
  const customBgEndColor = sanitizeHexColor(
    input.customBgEndColor,
    theme === 'custom_color' ? customBgColor : basePalette.bgEndColor
  );
  const autoContrast = deriveAutoContrastColors(customBgColor);
  const customTitleColor = sanitizeHexColor(
    input.customTitleColor,
    theme === 'custom_color' ? autoContrast.titleColor : basePalette.titleColor
  );
  const customTextColor = sanitizeHexColor(
    input.customTextColor,
    theme === 'custom_color' ? autoContrast.textColor : basePalette.textColor
  );
  const customAccentColor = sanitizeHexColor(
    input.customAccentColor,
    theme === 'custom_color' ? autoContrast.accentColor : basePalette.accentColor
  );
  const useCustomGradient =
    typeof input.useCustomGradient === 'boolean'
      ? input.useCustomGradient
      : DEFAULT_NOTIFICATION_PREFERENCES.useCustomGradient;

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
  const visualEffect =
    typeof input.visualEffect === 'string' && VALID_VISUAL_EFFECTS.has(input.visualEffect)
      ? (input.visualEffect as NotificationVisualEffect)
      : DEFAULT_NOTIFICATION_PREFERENCES.visualEffect;
  const size =
    typeof input.size === 'string' && VALID_SIZES.has(input.size)
      ? (input.size as NotificationSize)
      : DEFAULT_NOTIFICATION_PREFERENCES.size;

  const customAudioDataUrl =
    typeof input.customAudioDataUrl === 'string' &&
    /^data:audio\/(mpeg|mp3|wav|ogg|webm|mp4|aac|x-m4a);base64,/i.test(input.customAudioDataUrl) &&
    input.customAudioDataUrl.length <= 750_000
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
  if (ringtone === 'custom_audio' && !customAudioDataUrl && !nativeRingtoneUri) {
    ringtone = DEFAULT_NOTIFICATION_PREFERENCES.ringtone;
  }
  if (ringtone === 'native_phone_ringtone' && !nativeRingtoneUri) {
    ringtone = DEFAULT_NOTIFICATION_PREFERENCES.ringtone;
  }

  let phoneColorFillMode: PhoneColorFillMode = DEFAULT_NOTIFICATION_PREFERENCES.phoneColorFillMode;
  if (typeof input.phoneColorFillMode === 'string' && VALID_FILL_MODES.has(input.phoneColorFillMode)) {
    phoneColorFillMode = input.phoneColorFillMode as PhoneColorFillMode;
  } else if (input.phoneCustomLayout === false) {
    phoneColorFillMode = 'system_stock';
  }

  const colorizeServiceBar =
    typeof input.colorizeServiceBar === 'boolean'
      ? input.colorizeServiceBar
      : DEFAULT_NOTIFICATION_PREFERENCES.colorizeServiceBar;

  const phoneCustomLayout = phoneColorFillMode !== 'system_stock';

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
    customBgColor,
    customBgEndColor,
    useCustomGradient,
    customTitleColor,
    customTextColor,
    customAccentColor,
    cardStyle,
    iconStyle,
    position,
    animation,
    visualEffect,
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
    phoneColorFillMode,
    colorizeServiceBar,
    phoneCustomLayout,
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
      if (lite.ringtone === 'custom_audio' && !lite.nativeRingtoneUri) {
        lite.ringtone = 'emerald_chime';
      }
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
    const name = prefs.customAudioName || prefs.nativeRingtoneName;
    return name ? `نغمتك: ${name}` : 'نغمة مخصصة';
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
  importCustomRingtoneAudio?: (dataUrl: string, displayName: string) => string;
  previewNativeRingtone?: (ringtoneId: string, nativeUriStr: string) => void;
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
  const resolved = resolveEffectiveNotificationColors(clean);
  return JSON.stringify({
    theme: clean.theme,
    bgColor: resolved.bgColor,
    bgEndColor: resolved.bgEndColor,
    customBgColor: resolved.bgColor,
    customBgEndColor: resolved.bgEndColor,
    useCustomGradient: resolved.useGradient,
    customTitleColor: resolved.titleColor,
    customTextColor: resolved.textColor,
    customAccentColor: resolved.accentColor,
    phoneColorFillMode: clean.phoneColorFillMode,
    colorizeServiceBar: clean.colorizeServiceBar,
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

export function importCustomAudioToNativePhone(
  dataUrl: string,
  displayName: string
): { ok: boolean; uri: string } {
  const bridge = getNativeNotifBridge();
  if (!bridge || typeof bridge.importCustomRingtoneAudio !== 'function') {
    return { ok: false, uri: '' };
  }
  try {
    const uri = String(bridge.importCustomRingtoneAudio(dataUrl, displayName) || '').trim();
    if (/^(content|android\.resource):\/\//i.test(uri)) {
      return { ok: true, uri };
    }
  } catch {
    // ignore native import error
  }
  return { ok: false, uri: '' };
}

export function previewRingtoneOnNativePhone(
  ringtoneId: NotificationRingtoneId,
  nativeUriStr = ''
): boolean {
  const bridge = getNativeNotifBridge();
  if (!bridge || typeof bridge.previewNativeRingtone !== 'function') {
    return false;
  }
  try {
    bridge.previewNativeRingtone(ringtoneId, nativeUriStr);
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
  customAudioDataUrl = '',
  nativeRingtoneUri = ''
): void {
  const vol = Math.max(0, Math.min(1, volumePercent / 100));
  if (ringtone === 'silent' || vol <= 0.01) return;

  // On Android APK, preview the exact native ringtone directly through RingtoneManager when selected
  if (
    (ringtone === 'system_default' || ringtone === 'native_phone_ringtone') &&
    previewRingtoneOnNativePhone(ringtone, nativeRingtoneUri)
  ) {
    return;
  }

  if (ringtone === 'system_default' || ringtone === 'native_phone_ringtone') {
    const previewCtx = getAudioContext();
    if (previewCtx) {
      scheduleTone(previewCtx, 659.25, 0, 0.16, vol * 0.2, 'sine');
      scheduleTone(previewCtx, 880, 0.1, 0.22, vol * 0.22, 'sine');
    }
    return;
  }

  if (ringtone === 'custom_audio') {
    if (customAudioDataUrl) {
      try {
        if (activeCustomAudioEl) {
          activeCustomAudioEl.pause();
          activeCustomAudioEl.currentTime = 0;
        }
        const audio = new Audio(customAudioDataUrl);
        audio.volume = vol;
        activeCustomAudioEl = audio;
        void audio.play().catch(() => {
          previewRingtoneOnNativePhone('custom_audio', nativeRingtoneUri);
        });
        return;
      } catch {
        // Fallback below
      }
    }
    if (nativeRingtoneUri && previewRingtoneOnNativePhone('custom_audio', nativeRingtoneUri)) {
      return;
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  const master = vol * 0.28;

  switch (ringtone) {
    case 'emerald_chime':
      scheduleTone(ctx, 523.25, 0, 0.24, master, 'sine');
      scheduleTone(ctx, 783.99, 0.13, 0.36, master * 0.95, 'sine');
      scheduleTone(ctx, 1046.5, 0.13, 0.3, master * 0.28, 'triangle');
      break;

    case 'royal_harp':
      scheduleTone(ctx, 659.25, 0.0, 0.22, master * 0.8, 'triangle');
      scheduleTone(ctx, 830.61, 0.08, 0.24, master * 0.85, 'triangle');
      scheduleTone(ctx, 987.77, 0.16, 0.26, master * 0.9, 'sine');
      scheduleTone(ctx, 1318.51, 0.25, 0.42, master, 'sine');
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
      scheduleTone(ctx, 587.33, 0.0, 0.12, master, 'triangle');
      scheduleTone(ctx, 739.99, 0.09, 0.13, master * 0.95, 'triangle');
      scheduleTone(ctx, 880.0, 0.18, 0.22, master, 'triangle');
      break;

    case 'oriental_oud':
      // Hijaz-inspired warm plucked Arabic motif: D5 -> Eb5 -> F#5 -> G5
      scheduleTone(ctx, 587.33, 0.0, 0.16, master * 0.9, 'triangle');
      scheduleTone(ctx, 622.25, 0.11, 0.16, master * 0.9, 'triangle');
      scheduleTone(ctx, 739.99, 0.22, 0.2, master * 0.95, 'triangle');
      scheduleTone(ctx, 783.99, 0.34, 0.38, master, 'sine');
      break;

    case 'glass_chord':
      // Lush major-7th crystal chord bloom
      scheduleTone(ctx, 523.25, 0.0, 0.42, master * 0.72, 'sine');
      scheduleTone(ctx, 659.25, 0.04, 0.4, master * 0.72, 'sine');
      scheduleTone(ctx, 783.99, 0.08, 0.38, master * 0.78, 'sine');
      scheduleTone(ctx, 987.77, 0.12, 0.44, master * 0.82, 'triangle');
      break;

    case 'soft_whistle':
      scheduleTone(ctx, 1046.5, 0.0, 0.15, master * 0.85, 'sine', 1396.91);
      scheduleTone(ctx, 1396.91, 0.16, 0.24, master * 0.9, 'sine', 1567.98);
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
