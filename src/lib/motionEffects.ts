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
  speed: 'snappy',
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
    hint: 'يبدّل بين فوق وتحت ويمين ويسار ودائرة بخفة فائقة',
  },
  {
    id: 'from_top',
    label: 'نزول من فوق',
    hint: 'دخول انسيابي خفيف وسريع من أعلى الشاشة',
  },
  {
    id: 'from_bottom',
    label: 'صعود من تحت',
    hint: 'ارتفاع ناعم وخفيف من أسفل الشاشة',
  },
  {
    id: 'from_right',
    label: 'انزلاق من اليمين',
    hint: 'حركة جانبية سلسة من يمين الشاشة',
  },
  {
    id: 'from_left',
    label: 'انزلاق من العرض (اليسار)',
    hint: 'حركة جانبية سلسة من يسار الشاشة',
  },
  {
    id: 'circle_reveal',
    label: 'دائرة تظهر وتختفي',
    hint: 'تفتّح دائري خفيف ومُحسّن لجميع الأجهزة',
  },
  {
    id: 'zoom_pop',
    label: 'تكبير مرن وخفيف',
    hint: 'ظهور فوري بتكبير لطيف بدون أي ثِقل',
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
  { id: 'snappy', label: 'فائق الخفة (موصى به)', hint: 'سريع وفوري 0.18 ثانية لكل الأجهزة', durationSec: 0.18 },
  { id: 'smooth', label: 'متوازن وناعم', hint: 'حركة ناعمة 0.26 ثانية', durationSec: 0.26 },
  { id: 'cinematic', label: 'واضح وهادئ', hint: 'حركة ممتدة 0.36 ثانية', durationSec: 0.36 },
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
    label: 'خفيف ومتنوع (موصى به)',
    description: 'فوق + تحت + يمين + عرض + دائرة بأعلى سرعة وأقل استهلاك',
    patch: {
      enabled: true,
      pageTransition: 'auto_mix',
      speed: 'snappy',
      floatingCircles: true,
      tapRippleCircle: true,
      transitionHalo: true,
      cardEntrance: true,
    },
  },
  {
    id: 'magic_circle',
    label: 'دائرة تظهر وتختفي',
    description: 'تفتّح دائري ناعم مع دوائر خلفية ودائرة لمس خفيفة',
    patch: {
      enabled: true,
      pageTransition: 'circle_reveal',
      speed: 'smooth',
      floatingCircles: true,
      tapRippleCircle: true,
      transitionHalo: true,
      cardEntrance: true,
    },
  },
  {
    id: 'ultra_light_all',
    label: 'خفيف جداً للأجهزة الضعيفة',
    description: 'انتقالات سريعة بدون دوائر خلفية لتوفير البطارية والسرعة القصوى',
    patch: {
      enabled: true,
      pageTransition: 'from_right',
      speed: 'snappy',
      floatingCircles: false,
      tapRippleCircle: true,
      transitionHalo: false,
      cardEntrance: true,
    },
  },
  {
    id: 'calm_minimal',
    label: 'ثابت بدون مؤثرات',
    description: 'إيقاف كامل للحركات للتركيز الكامل',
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
  return MOTION_SPEED_OPTIONS.find((s) => s.id === speed)?.durationSec ?? 0.18;
}

export function getPageTransitionClassName(transition: ConcretePageTransition): string {
  switch (transition) {
    case 'from_top':
      return 'page-enter-from-top';
    case 'from_bottom':
      return 'page-enter-from-bottom';
    case 'from_right':
      return 'page-enter-from-right';
    case 'from_left':
      return 'page-enter-from-left';
    case 'circle_reveal':
      return 'page-enter-circle-reveal';
    case 'zoom_pop':
      return 'page-enter-zoom-pop';
    case 'none':
    default:
      return '';
  }
}

/**
 * Detects budget/low-power devices or users requesting reduced motion/data saver
 * so background visual layers stay feather-light automatically on every device.
 */
export function isConstrainedDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    if (nav.connection?.saveData) return true;
    if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 4) {
      return true;
    }
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 && nav.deviceMemory <= 4) {
      return true;
    }
  } catch {
    // ignore capability probe errors
  }
  return false;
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
        initial: { opacity: 0, y: -18 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0 },
        transition: { duration: durationSec, ease },
      };
    case 'from_bottom':
      return {
        initial: { opacity: 0, y: 18 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0 },
        transition: { duration: durationSec, ease },
      };
    case 'from_right':
      return {
        initial: { opacity: 0, x: 22 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0 },
        transition: { duration: durationSec, ease },
      };
    case 'from_left':
      return {
        initial: { opacity: 0, x: -22 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0 },
        transition: { duration: durationSec, ease },
      };
    case 'circle_reveal':
      return {
        initial: {
          opacity: 0.4,
          scale: 0.97,
          clipPath: 'circle(12% at 50% 42%)',
        },
        animate: {
          opacity: 1,
          scale: 1,
          clipPath: 'circle(145% at 50% 42%)',
        },
        exit: {
          opacity: 0,
        },
        transition: { duration: Math.min(0.42, durationSec * 1.15), ease },
      };
    case 'zoom_pop':
      return {
        initial: { opacity: 0, scale: 0.96 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0 },
        transition: { duration: durationSec, ease },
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
