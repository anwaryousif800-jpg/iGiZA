import { resolveChannelStorageKey } from './appUpdater';

export type PageTransitionEffect =
  | 'auto_mix'
  | 'from_top'
  | 'from_bottom'
  | 'from_right'
  | 'from_left'
  | 'circle_reveal'
  | 'zoom_pop'
  | 'none';

export type ConcretePageTransition = Exclude<PageTransitionEffect, 'auto_mix'>;

export type MotionSpeed = 'snappy' | 'smooth' | 'cinematic';

export interface MotionPreferences {
  enabled: boolean;
  pageTransition: PageTransitionEffect;
  speed: MotionSpeed;
  floatingCircles: boolean;
  tapRippleCircle: boolean;
  transitionHalo: boolean;
  cardEntrance: boolean;
}

export const MOTION_PREFS_STORAGE_KEY = resolveChannelStorageKey('giza_motion_effects_v1');

export const DEFAULT_MOTION_PREFERENCES: MotionPreferences = {
  enabled: true,
  pageTransition: 'auto_mix',
  speed: 'smooth',
  floatingCircles: true,
  tapRippleCircle: true,
  transitionHalo: true,
  cardEntrance: true,
};

export interface PageTransitionMeta {
  id: PageTransitionEffect;
  label: string;
  hint: string;
}

export const PAGE_TRANSITION_OPTIONS: readonly PageTransitionMeta[] = [
  {
    id: 'auto_mix',
    label: 'متنوع تلقائي (الكل)',
    hint: 'يبدّل بين فوق وتحت ويمين ويسار ودائرة تلقائياً',
  },
  {
    id: 'from_top',
    label: 'نزول من فوق',
    hint: 'دخول انسيابي ناعم من أعلى الشاشة',
  },
  {
    id: 'from_bottom',
    label: 'صعود من تحت',
    hint: 'ارتفاع سلس وجميل من أسفل الشاشة',
  },
  {
    id: 'from_right',
    label: 'انزلاق من اليمين',
    hint: 'حركة جانبية من يمين الشاشة للداخل',
  },
  {
    id: 'from_left',
    label: 'انزلاق من العرض (اليسار)',
    hint: 'حركة جانبية من يسار الشاشة للداخل',
  },
  {
    id: 'circle_reveal',
    label: 'دائرة تظهر وتختفي',
    hint: 'تفتّح دائري متوسع يظهر المحتوى ويختفي بدائرة',
  },
  {
    id: 'zoom_pop',
    label: 'تكبير مرن وحيوي',
    hint: 'ظهور بتكبير ناعم وارتداد لطيف',
  },
  {
    id: 'none',
    label: 'ثابت بدون حركة',
    hint: 'تبديل فوري بدون تأثيرات انتقال',
  },
];

export const MOTION_SPEED_OPTIONS: readonly {
  id: MotionSpeed;
  label: string;
  hint: string;
  durationSec: number;
}[] = [
  { id: 'snappy', label: 'سريع وخفيف', hint: 'استجابة فورية 0.24 ثانية', durationSec: 0.24 },
  { id: 'smooth', label: 'متوازن وناعم', hint: 'سلاسة مثالية 0.38 ثانية', durationSec: 0.38 },
  { id: 'cinematic', label: 'سينمائي واضح', hint: 'حركة ممتدة وواضحة 0.56 ثانية', durationSec: 0.56 },
];

export interface MotionPresetMeta {
  id: string;
  label: string;
  description: string;
  patch: Partial<MotionPreferences>;
}

export const MOTION_STYLE_PRESETS: readonly MotionPresetMeta[] = [
  {
    id: 'dynamic_mix',
    label: 'حركات متنوعة كاملة',
    description: 'فوق + تحت + يمين + يسار + دائرة مع كل المؤثرات',
    patch: {
      enabled: true,
      pageTransition: 'auto_mix',
      speed: 'smooth',
      floatingCircles: true,
      tapRippleCircle: true,
      transitionHalo: true,
      cardEntrance: true,
    },
  },
  {
    id: 'magic_circle',
    label: 'دائرة تظهر وتختفي',
    description: 'تفتّح دائري ساحر + دوائر خلفية ودائرة لمس',
    patch: {
      enabled: true,
      pageTransition: 'circle_reveal',
      speed: 'cinematic',
      floatingCircles: true,
      tapRippleCircle: true,
      transitionHalo: true,
      cardEntrance: true,
    },
  },
  {
    id: 'side_glide',
    label: 'انزلاق جانبي أنيق',
    description: 'دخول ناعم من اليمين بسرعة خفيفة ومتزنة',
    patch: {
      enabled: true,
      pageTransition: 'from_right',
      speed: 'snappy',
      floatingCircles: true,
      tapRippleCircle: true,
      transitionHalo: false,
      cardEntrance: true,
    },
  },
  {
    id: 'calm_minimal',
    label: 'هادئ بدون مؤثرات',
    description: 'إيقاف الحركات للتركيز الكامل وتوفير البطارية',
    patch: {
      enabled: false,
      pageTransition: 'none',
      speed: 'snappy',
      floatingCircles: false,
      tapRippleCircle: false,
      transitionHalo: false,
      cardEntrance: false,
    },
  },
];

const VALID_TRANSITIONS = new Set<string>(PAGE_TRANSITION_OPTIONS.map((o) => o.id));
const VALID_SPEEDS = new Set<string>(MOTION_SPEED_OPTIONS.map((o) => o.id));

export const AUTO_MIX_SEQUENCE: readonly ConcretePageTransition[] = [
  'from_top',
  'from_right',
  'circle_reveal',
  'from_bottom',
  'from_left',
  'zoom_pop',
];

export function resolveTransitionForStep(
  effect: PageTransitionEffect,
  stepIndex: number
): ConcretePageTransition {
  if (effect !== 'auto_mix') return effect;
  const idx = Math.abs(Math.floor(stepIndex)) % AUTO_MIX_SEQUENCE.length;
  return AUTO_MIX_SEQUENCE[idx];
}

export function getMotionDurationSec(speed: MotionSpeed): number {
  return MOTION_SPEED_OPTIONS.find((s) => s.id === speed)?.durationSec ?? 0.38;
}

export function getPageTransitionLabel(effect: PageTransitionEffect): string {
  return PAGE_TRANSITION_OPTIONS.find((o) => o.id === effect)?.label ?? 'متنوع تلقائي';
}

export function sanitizeMotionPreferences(
  raw: Partial<MotionPreferences> | null | undefined
): MotionPreferences {
  const input = raw ?? {};
  const enabled =
    typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_MOTION_PREFERENCES.enabled;
  const pageTransition =
    typeof input.pageTransition === 'string' && VALID_TRANSITIONS.has(input.pageTransition)
      ? (input.pageTransition as PageTransitionEffect)
      : DEFAULT_MOTION_PREFERENCES.pageTransition;
  const speed =
    typeof input.speed === 'string' && VALID_SPEEDS.has(input.speed)
      ? (input.speed as MotionSpeed)
      : DEFAULT_MOTION_PREFERENCES.speed;

  return {
    enabled,
    pageTransition,
    speed,
    floatingCircles:
      typeof input.floatingCircles === 'boolean'
        ? input.floatingCircles
        : DEFAULT_MOTION_PREFERENCES.floatingCircles,
    tapRippleCircle:
      typeof input.tapRippleCircle === 'boolean'
        ? input.tapRippleCircle
        : DEFAULT_MOTION_PREFERENCES.tapRippleCircle,
    transitionHalo:
      typeof input.transitionHalo === 'boolean'
        ? input.transitionHalo
        : DEFAULT_MOTION_PREFERENCES.transitionHalo,
    cardEntrance:
      typeof input.cardEntrance === 'boolean'
        ? input.cardEntrance
        : DEFAULT_MOTION_PREFERENCES.cardEntrance,
  };
}

export function loadMotionPreferences(): MotionPreferences {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_MOTION_PREFERENCES };
    const raw = window.localStorage.getItem(MOTION_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MOTION_PREFERENCES };
    return sanitizeMotionPreferences(JSON.parse(raw) as Partial<MotionPreferences>);
  } catch {
    return { ...DEFAULT_MOTION_PREFERENCES };
  }
}

export function saveMotionPreferences(prefs: MotionPreferences): MotionPreferences {
  const clean = sanitizeMotionPreferences(prefs);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MOTION_PREFS_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function getPageTransitionMotionVariants(
  transition: ConcretePageTransition,
  durationSec: number
): {
  initial: Record<string, string | number>;
  animate: Record<string, string | number>;
  exit: Record<string, string | number>;
  transition: Record<string, unknown>;
} {
  const ease = [0.22, 1, 0.36, 1];
  switch (transition) {
    case 'from_top':
      return {
        initial: { opacity: 0, y: -38, scale: 0.985 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: 22, scale: 0.99 },
        transition: { duration: durationSec, ease },
      };
    case 'from_bottom':
      return {
        initial: { opacity: 0, y: 42, scale: 0.985 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -22, scale: 0.99 },
        transition: { duration: durationSec, ease },
      };
    case 'from_right':
      return {
        initial: { opacity: 0, x: 52, scale: 0.985 },
        animate: { opacity: 1, x: 0, scale: 1 },
        exit: { opacity: 0, x: -34, scale: 0.99 },
        transition: { duration: durationSec, ease },
      };
    case 'from_left':
      return {
        initial: { opacity: 0, x: -52, scale: 0.985 },
        animate: { opacity: 1, x: 0, scale: 1 },
        exit: { opacity: 0, x: 34, scale: 0.99 },
        transition: { duration: durationSec, ease },
      };
    case 'circle_reveal':
      return {
        initial: {
          opacity: 0.25,
          scale: 0.96,
          clipPath: 'circle(4% at 50% 42%)',
        },
        animate: {
          opacity: 1,
          scale: 1,
          clipPath: 'circle(145% at 50% 42%)',
        },
        exit: {
          opacity: 0,
          scale: 0.97,
          clipPath: 'circle(2% at 50% 42%)',
        },
        transition: { duration: Math.min(0.68, durationSec * 1.18), ease },
      };
    case 'zoom_pop':
      return {
        initial: { opacity: 0, scale: 0.91 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 1.03 },
        transition: {
          type: 'spring',
          stiffness: durationSec <= 0.26 ? 380 : durationSec <= 0.4 ? 280 : 210,
          damping: 24,
          mass: 0.85,
        },
      };
    case 'none':
    default:
      return {
        initial: { opacity: 1 },
        animate: { opacity: 1 },
        exit: { opacity: 1 },
        transition: { duration: 0.01 },
      };
  }
}
