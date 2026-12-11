import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Megaphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  resolveEffectiveNotificationColors,
  type NotificationAnimation,
  type NotificationCardStyle,
  type NotificationIconStyle,
  type NotificationPosition,
  type NotificationPreferences,
  type NotificationSize,
} from '../lib/notificationPreferences';
import { InstituteCrest } from './GlassIcon';

export interface LiveNotificationPayload {
  id: string;
  title?: string;
  message: string;
  kind: 'toast' | 'admin' | 'urgent';
  timestamp?: string;
}

const CARD_STYLE_CLASSES: Record<NotificationCardStyle, string> = {
  modern_card: 'rounded-2xl border',
  floating_pill: 'rounded-[30px] border',
  bordered_ribbon: 'rounded-2xl border border-r-[6px]',
  glass_spotlight: 'rounded-[24px] border-2 ring-4 ring-[#D4AF4A]/25',
};

const ANIMATION_CLASSES: Record<NotificationAnimation, string> = {
  slide: 'notif-anim-slide',
  slide_bottom: 'notif-anim-slide-bottom',
  slide_right: 'notif-anim-slide-right',
  slide_left: 'notif-anim-slide-left',
  circle_reveal: 'notif-anim-circle-reveal',
  pop: 'notif-anim-pop',
  fade: 'notif-anim-fade',
  bounce: 'notif-anim-bounce',
};

const SIZE_CLASSES: Record<
  NotificationSize,
  {
    wrapperWidth: string;
    padding: string;
    iconBox: string;
    iconSize: string;
    crestSize: number;
    titleText: string;
    bodyText: string;
  }
> = {
  compact: {
    wrapperWidth: 'max-w-[330px]',
    padding: 'px-3.5 py-2.5',
    iconBox: 'w-8 h-8 rounded-xl',
    iconSize: 'w-4 h-4',
    crestSize: 28,
    titleText: 'text-xs',
    bodyText: 'text-[11px]',
  },
  normal: {
    wrapperWidth: 'max-w-[420px]',
    padding: 'px-4 py-3.5',
    iconBox: 'w-10 h-10 rounded-2xl',
    iconSize: 'w-4.5 h-4.5',
    crestSize: 34,
    titleText: 'text-[13px]',
    bodyText: 'text-xs',
  },
  large: {
    wrapperWidth: 'max-w-[500px]',
    padding: 'px-5 py-4',
    iconBox: 'w-12 h-12 rounded-2xl',
    iconSize: 'w-5 h-5',
    crestSize: 40,
    titleText: 'text-sm',
    bodyText: 'text-[13px]',
  },
};

const FIXED_POSITION_CLASSES: Record<NotificationPosition, string> = {
  'top-right': 'top-4 right-3 sm:right-6 items-start',
  'top-center': 'top-4 left-1/2 -translate-x-1/2 items-center',
  'top-left': 'top-4 left-3 sm:left-6 items-end',
  'bottom-right': 'bottom-4 right-3 sm:right-6 items-start',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2 items-center',
  'bottom-left': 'bottom-4 left-3 sm:left-6 items-end',
};

const PROGRESS_DURATION_CLASS: Record<number, string> = {
  2: '[animation-duration:2s]',
  3: '[animation-duration:3s]',
  4: '[animation-duration:4s]',
  5: '[animation-duration:5s]',
  6: '[animation-duration:6s]',
  7: '[animation-duration:7s]',
  8: '[animation-duration:8s]',
  9: '[animation-duration:9s]',
  10: '[animation-duration:10s]',
  11: '[animation-duration:11s]',
  12: '[animation-duration:12s]',
};

function renderNotificationIcon(
  iconStyle: NotificationIconStyle,
  isUrgent: boolean,
  iconSizeClass: string,
  crestSize: number
) {
  if (iconStyle === 'crest') {
    return <InstituteCrest size={crestSize} />;
  }
  if (isUrgent && iconStyle !== 'megaphone') {
    return <AlertTriangle className={iconSizeClass} />;
  }
  switch (iconStyle) {
    case 'megaphone':
      return <Megaphone className={iconSizeClass} />;
    case 'sparkles':
      return <Sparkles className={iconSizeClass} />;
    case 'check':
      return <CheckCircle2 className={iconSizeClass} />;
    case 'bell':
    default:
      return <BellRing className={iconSizeClass} />;
  }
}

interface NotificationCardPreviewProps {
  notification: LiveNotificationPayload;
  prefs: NotificationPreferences;
  onDismiss?: () => void;
  isPreview?: boolean;
}

export function NotificationCardPreview({
  notification,
  prefs,
  onDismiss,
  isPreview = false,
}: NotificationCardPreviewProps) {
  const palette = resolveEffectiveNotificationColors(prefs);
  const size = SIZE_CLASSES[prefs.size] ?? SIZE_CLASSES.normal;
  const cardStyleClass = CARD_STYLE_CLASSES[prefs.cardStyle] ?? CARD_STYLE_CLASSES.modern_card;
  const animClass = ANIMATION_CLASSES[prefs.animation] ?? ANIMATION_CLASSES.slide;
  const isUrgent = notification.kind === 'urgent';
  const isAdmin = notification.kind === 'admin';
  const clampedDuration = Math.max(2, Math.min(12, Math.round(prefs.durationSec)));
  const durationClass = PROGRESS_DURATION_CLASS[clampedDuration] ?? '[animation-duration:5s]';

  const cardBg =
    palette.useGradient && palette.bgColor !== palette.bgEndColor
      ? `linear-gradient(270deg, ${palette.bgColor}, ${palette.bgEndColor})`
      : palette.bgColor;

  return (
    <div
      key={notification.id}
      role="status"
      aria-live={isUrgent ? 'assertive' : 'polite'}
      style={{
        background: cardBg,
        color: palette.textColor,
        borderColor: palette.accentColor,
        borderRightColor:
          prefs.cardStyle === 'bordered_ribbon' ? palette.accentColor : palette.accentColor,
      }}
      className={`relative overflow-hidden w-full shadow-[0_18px_38px_-14px_rgba(15,23,42,0.45)] ${size.wrapperWidth} ${cardStyleClass} ${animClass}`}
    >
      {/* Optional Visual Effects Layer (Ripple Waves / Shimmer Sweep) */}
      {prefs.visualEffect === 'ripple_waves' && (
        <div
          aria-hidden="true"
          style={{ color: palette.accentColor }}
          className="absolute inset-0 pointer-events-none overflow-hidden"
        >
          <span className="notif-fx-ripple-wave" />
          <span className="notif-fx-ripple-wave notif-fx-ripple-wave-delayed" />
        </div>
      )}
      {prefs.visualEffect === 'shimmer_sweep' && (
        <span aria-hidden="true" className="notif-fx-shimmer-bar" />
      )}

      <div className={`${size.padding} relative z-10 flex items-start gap-3`}>
        {prefs.iconStyle === 'crest' ? (
          <div className="relative shrink-0 mt-0.5">
            {renderNotificationIcon(prefs.iconStyle, isUrgent, size.iconSize, size.crestSize)}
            {prefs.visualEffect === 'pulse_circle' && (
              <span aria-hidden="true" className="notif-fx-pulse-ring" />
            )}
          </div>
        ) : (
          <div
            style={
              isUrgent
                ? { backgroundColor: '#DC2626', borderColor: '#FCA5A5', color: '#FFFFFF' }
                : {
                    backgroundColor: palette.isLightBg
                      ? 'rgba(6, 78, 59, 0.1)'
                      : 'rgba(255, 255, 255, 0.14)',
                    borderColor: palette.accentColor,
                    color: palette.accentColor,
                  }
            }
            className={`relative ${size.iconBox} shrink-0 border flex items-center justify-center mt-0.5`}
          >
            {renderNotificationIcon(prefs.iconStyle, isUrgent, size.iconSize, size.crestSize)}
            {prefs.visualEffect === 'pulse_circle' && (
              <span aria-hidden="true" className="notif-fx-pulse-ring" />
            )}
          </div>
        )}

        <div className="min-w-0 flex-1 text-right">
          {(notification.title || isUrgent || isAdmin || prefs.showTimestamp) && (
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              {isUrgent && (
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-[#DC2626] text-white">
                  تنبيه عاجل
                </span>
              )}
              {isAdmin && (
                <span
                  style={{
                    color: palette.accentColor,
                  }}
                  className="text-[10px] font-extrabold"
                >
                  رسالة الإدارة ·
                </span>
              )}
              {notification.title && (
                <span
                  style={{ color: palette.titleColor }}
                  className={`${size.titleText} font-extrabold leading-snug`}
                >
                  {notification.title}
                </span>
              )}
              {prefs.showTimestamp && (
                <span
                  style={{ color: palette.accentColor }}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold mr-auto opacity-90"
                >
                  <Clock className="w-3 h-3" />
                  <span>{notification.timestamp || 'الآن'}</span>
                </span>
              )}
            </div>
          )}

          <p
            style={{ color: palette.textColor }}
            className={`${size.bodyText} font-semibold leading-relaxed`}
          >
            {notification.message}
          </p>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="إغلاق الإشعار"
            style={{ color: palette.textColor }}
            className="p-1.5 rounded-xl shrink-0 opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {prefs.showProgressBar && (
        <div
          className={`h-1 w-full ${palette.isLightBg ? 'bg-black/10' : 'bg-white/15'}`}
        >
          <div
            key={`${notification.id}-bar-${clampedDuration}`}
            style={{ backgroundColor: palette.accentColor }}
            className={`h-full w-full ${
              isPreview ? 'w-3/4 opacity-90' : `notif-progress-bar ${durationClass}`
            }`}
          />
        </div>
      )}
    </div>
  );
}

interface CustomNotificationOverlayProps {
  notification: LiveNotificationPayload | null;
  prefs: NotificationPreferences;
  onDismiss: () => void;
}

export function CustomNotificationOverlay({
  notification,
  prefs,
  onDismiss,
}: CustomNotificationOverlayProps) {
  if (!notification) return null;

  const positionClass =
    FIXED_POSITION_CLASSES[prefs.position] ?? FIXED_POSITION_CLASSES['bottom-left'];

  return (
    <div
      className={`fixed z-50 flex flex-col w-[calc(100vw-1.5rem)] sm:w-auto pointer-events-none no-print ${positionClass}`}
    >
      <div className="pointer-events-auto w-full flex justify-center">
        <NotificationCardPreview
          notification={notification}
          prefs={prefs}
          onDismiss={onDismiss}
        />
      </div>
    </div>
  );
}
