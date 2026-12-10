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
  type NotificationAnimation,
  type NotificationCardStyle,
  type NotificationIconStyle,
  type NotificationPosition,
  type NotificationPreferences,
  type NotificationSize,
  type NotificationThemeId,
} from '../lib/notificationPreferences';
import { InstituteCrest } from './GlassIcon';

export interface LiveNotificationPayload {
  id: string;
  title?: string;
  message: string;
  kind: 'toast' | 'admin' | 'urgent';
  timestamp?: string;
}

interface ThemeVisualStyle {
  container: string;
  ribbonBorder: string;
  iconBox: string;
  titleColor: string;
  bodyColor: string;
  metaColor: string;
  closeBtn: string;
  progressTrack: string;
  progressFill: string;
  badgeNormal: string;
}

const THEME_STYLES: Record<NotificationThemeId, ThemeVisualStyle> = {
  emerald_royal: {
    container:
      'bg-[#064E3B] text-white border-[#F1D78C]/55 shadow-[0_18px_38px_-14px_rgba(4,47,36,0.55)]',
    ribbonBorder: 'border-r-[#F3DC9B]',
    iconBox: 'bg-white/14 border-white/25 text-[#F3DC9B]',
    titleColor: 'text-[#F8E7B1]',
    bodyColor: 'text-white/95',
    metaColor: 'text-[#F3DC9B]/80',
    closeBtn: 'text-white/75 hover:bg-white/14 hover:text-white',
    progressTrack: 'bg-white/15',
    progressFill: 'bg-[#F3DC9B]',
    badgeNormal: 'bg-white/16 text-[#F3DC9B]',
  },
  gold_luxury: {
    container:
      'bg-gradient-to-l from-[#F7E5AE] via-[#E8C86A] to-[#D4AF4A] text-[#042F24] border-[#856114]/35 shadow-[0_18px_38px_-14px_rgba(168,127,36,0.52)]',
    ribbonBorder: 'border-r-[#064E3B]',
    iconBox: 'bg-[#064E3B] border-[#042F24]/25 text-[#F3DC9B]',
    titleColor: 'text-[#042F24]',
    bodyColor: 'text-[#06281F]',
    metaColor: 'text-[#064E3B]/80',
    closeBtn: 'text-[#042F24]/70 hover:bg-[#042F24]/12 hover:text-[#042F24]',
    progressTrack: 'bg-[#042F24]/15',
    progressFill: 'bg-[#064E3B]',
    badgeNormal: 'bg-[#064E3B] text-[#F3DC9B]',
  },
  frosted_light: {
    container:
      'bg-white/97 text-[#06281F] border-[#065F46]/22 shadow-[0_18px_38px_-14px_rgba(6,78,59,0.28)]',
    ribbonBorder: 'border-r-[#065F46]',
    iconBox: 'bg-[#ECFDF5] border-[#065F46]/20 text-[#065F46]',
    titleColor: 'text-[#064E3B]',
    bodyColor: 'text-[#2B4A3F]',
    metaColor: 'text-[#547166]',
    closeBtn: 'text-[#547166] hover:bg-[#065F46]/10 hover:text-[#064E3B]',
    progressTrack: 'bg-[#065F46]/12',
    progressFill: 'bg-[#065F46]',
    badgeNormal: 'bg-[#ECFDF5] text-[#065F46]',
  },
  midnight_dark: {
    container:
      'bg-[#0F172A] text-white border-[#34D399]/45 shadow-[0_20px_42px_-14px_rgba(15,23,42,0.72)]',
    ribbonBorder: 'border-r-[#34D399]',
    iconBox: 'bg-[#34D399]/16 border-[#34D399]/35 text-[#6EE7B7]',
    titleColor: 'text-[#6EE7B7]',
    bodyColor: 'text-slate-100',
    metaColor: 'text-slate-400',
    closeBtn: 'text-slate-400 hover:bg-white/10 hover:text-white',
    progressTrack: 'bg-white/12',
    progressFill: 'bg-[#34D399]',
    badgeNormal: 'bg-[#34D399]/18 text-[#6EE7B7]',
  },
  ocean_sapphire: {
    container:
      'bg-gradient-to-l from-[#1E3A8A] to-[#1D4ED8] text-white border-[#93C5FD]/45 shadow-[0_18px_38px_-14px_rgba(30,58,138,0.58)]',
    ribbonBorder: 'border-r-[#93C5FD]',
    iconBox: 'bg-white/15 border-white/25 text-[#DBEAFE]',
    titleColor: 'text-[#DBEAFE]',
    bodyColor: 'text-white/95',
    metaColor: 'text-[#BFDBFE]/85',
    closeBtn: 'text-white/75 hover:bg-white/15 hover:text-white',
    progressTrack: 'bg-white/15',
    progressFill: 'bg-[#93C5FD]',
    badgeNormal: 'bg-white/16 text-[#DBEAFE]',
  },
  crimson_alert: {
    container:
      'bg-[#991B1B] text-white border-[#FECACA]/45 shadow-[0_18px_38px_-14px_rgba(153,27,27,0.58)]',
    ribbonBorder: 'border-r-[#FDE68A]',
    iconBox: 'bg-white/15 border-white/25 text-[#FDE68A]',
    titleColor: 'text-[#FEF3C7]',
    bodyColor: 'text-white/95',
    metaColor: 'text-[#FECACA]/85',
    closeBtn: 'text-white/75 hover:bg-white/15 hover:text-white',
    progressTrack: 'bg-white/15',
    progressFill: 'bg-[#FDE68A]',
    badgeNormal: 'bg-white/18 text-[#FEF3C7]',
  },
};

const CARD_STYLE_CLASSES: Record<NotificationCardStyle, string> = {
  modern_card: 'rounded-2xl border',
  floating_pill: 'rounded-[30px] border',
  bordered_ribbon: 'rounded-2xl border border-r-[6px]',
  glass_spotlight: 'rounded-[24px] border-2 ring-4 ring-[#D4AF4A]/25',
};

const ANIMATION_CLASSES: Record<NotificationAnimation, string> = {
  slide: 'notif-anim-slide',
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
  const theme = THEME_STYLES[prefs.theme] ?? THEME_STYLES.emerald_royal;
  const size = SIZE_CLASSES[prefs.size] ?? SIZE_CLASSES.normal;
  const cardStyleClass = CARD_STYLE_CLASSES[prefs.cardStyle] ?? CARD_STYLE_CLASSES.modern_card;
  const animClass = ANIMATION_CLASSES[prefs.animation] ?? ANIMATION_CLASSES.slide;
  const isUrgent = notification.kind === 'urgent';
  const isAdmin = notification.kind === 'admin';
  const clampedDuration = Math.max(2, Math.min(12, Math.round(prefs.durationSec)));
  const durationClass = PROGRESS_DURATION_CLASS[clampedDuration] ?? '[animation-duration:5s]';
  const ribbonExtra = prefs.cardStyle === 'bordered_ribbon' ? theme.ribbonBorder : '';

  return (
    <div
      key={notification.id}
      role="status"
      aria-live={isUrgent ? 'assertive' : 'polite'}
      className={`relative overflow-hidden w-full ${size.wrapperWidth} ${theme.container} ${cardStyleClass} ${ribbonExtra} ${animClass}`}
    >
      <div className={`${size.padding} flex items-start gap-3`}>
        {prefs.iconStyle === 'crest' ? (
          <div className="shrink-0 mt-0.5">
            {renderNotificationIcon(prefs.iconStyle, isUrgent, size.iconSize, size.crestSize)}
          </div>
        ) : (
          <div
            className={`${size.iconBox} shrink-0 border flex items-center justify-center mt-0.5 ${
              isUrgent && prefs.theme !== 'crimson_alert'
                ? 'bg-[#DC2626] border-[#FCA5A5]/60 text-white'
                : theme.iconBox
            }`}
          >
            {renderNotificationIcon(prefs.iconStyle, isUrgent, size.iconSize, size.crestSize)}
          </div>
        )}

        <div className="min-w-0 flex-1 text-right">
          {(notification.title || isUrgent || isAdmin || prefs.showTimestamp) && (
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              {isUrgent && (
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#DC2626] text-white">
                  تنبيه عاجل
                </span>
              )}
              {isAdmin && (
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${theme.badgeNormal}`}>
                  رسالة الإدارة
                </span>
              )}
              {notification.title && (
                <span className={`${size.titleText} font-extrabold leading-snug ${theme.titleColor}`}>
                  {notification.title}
                </span>
              )}
              {prefs.showTimestamp && (
                <span className={`inline-flex items-center gap-1 text-[10px] font-semibold mr-auto ${theme.metaColor}`}>
                  <Clock className="w-3 h-3" />
                  <span>{notification.timestamp || 'الآن'}</span>
                </span>
              )}
            </div>
          )}

          <p className={`${size.bodyText} font-semibold leading-relaxed ${theme.bodyColor}`}>
            {notification.message}
          </p>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="إغلاق الإشعار"
            className={`p-1.5 rounded-xl shrink-0 transition-colors cursor-pointer ${theme.closeBtn}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {prefs.showProgressBar && (
        <div className={`h-1 w-full ${theme.progressTrack}`}>
          <div
            key={`${notification.id}-bar-${clampedDuration}`}
            className={`h-full w-full ${theme.progressFill} ${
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
