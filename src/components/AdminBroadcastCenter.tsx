import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Megaphone,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import {
  deleteAdminAnnouncement,
  isAdminUser,
  publishAdminAnnouncement,
  type AdminAnnouncement,
} from '../lib/firebase';
import { buildApiUrl, isNativeApiMissing } from '../lib/apiConfig';
import {
  resolveEffectiveNotificationColors,
  type NotificationPreferences,
  type NotificationThemeId,
} from '../lib/notificationPreferences';
import { GlassIcon } from './GlassIcon';

const BANNER_THEME_STYLE: Record<
  NotificationThemeId,
  { wrap: string; icon: string; badge: string; close: string }
> = {
  emerald_royal: {
    wrap: 'bg-[#FFFDF5] border-[#C8A24A]/50 text-[#064E3B]',
    icon: 'bg-[#FEF3C7] border-[#C8A24A]/40 text-[#9A7520]',
    badge: 'bg-[#064E3B] text-[#F3DC9B]',
    close: 'text-[#547166] hover:bg-[#065F46]/10',
  },
  gold_luxury: {
    wrap: 'bg-gradient-to-l from-[#FDF4D7] to-[#F7E5AE] border-[#C8A24A]/65 text-[#042F24]',
    icon: 'bg-[#064E3B] border-[#042F24]/25 text-[#F3DC9B]',
    badge: 'bg-[#064E3B] text-[#F3DC9B]',
    close: 'text-[#042F24]/75 hover:bg-[#042F24]/10',
  },
  frosted_light: {
    wrap: 'bg-white border-[#065F46]/20 text-[#064E3B]',
    icon: 'bg-[#ECFDF5] border-[#065F46]/20 text-[#065F46]',
    badge: 'bg-[#ECFDF5] text-[#065F46]',
    close: 'text-[#547166] hover:bg-[#065F46]/10',
  },
  midnight_dark: {
    wrap: 'bg-[#0F172A] border-[#34D399]/40 text-white',
    icon: 'bg-[#34D399]/18 border-[#34D399]/35 text-[#6EE7B7]',
    badge: 'bg-[#34D399]/20 text-[#6EE7B7]',
    close: 'text-slate-300 hover:bg-white/10',
  },
  ocean_sapphire: {
    wrap: 'bg-[#EFF6FF] border-[#2563EB]/30 text-[#1E3A8A]',
    icon: 'bg-[#DBEAFE] border-[#3B82F6]/30 text-[#1D4ED8]',
    badge: 'bg-[#1E3A8A] text-[#DBEAFE]',
    close: 'text-[#1E3A8A]/75 hover:bg-[#1D4ED8]/10',
  },
  crimson_alert: {
    wrap: 'bg-[#FEF2F2] border-[#DC2626]/35 text-[#7F1D1D]',
    icon: 'bg-[#FEE2E2] border-[#DC2626]/30 text-[#B91C1C]',
    badge: 'bg-[#991B1B] text-[#FEF3C7]',
    close: 'text-[#991B1B] hover:bg-[#FEE2E2]',
  },
  custom_color: {
    wrap: 'border',
    icon: 'border',
    badge: '',
    close: 'opacity-80 hover:opacity-100',
  },
};

function formatAnnouncementTime(createdAt: unknown): string {
  const sec = (createdAt as { seconds?: number } | undefined)?.seconds;
  if (!sec || !Number.isFinite(sec)) return 'الآن';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(sec * 1000));
  } catch {
    return 'الآن';
  }
}

interface AnnouncementsBannerProps {
  announcements: AdminAnnouncement[];
  dismissedIds: string[];
  onDismiss: (id: string) => void;
  onOpenAll: () => void;
  notificationPrefs?: NotificationPreferences;
}

export function AnnouncementsBanner({
  announcements,
  dismissedIds,
  onDismiss,
  onOpenAll,
  notificationPrefs,
}: AnnouncementsBannerProps) {
  if (notificationPrefs && !notificationPrefs.showTopBanner) {
    return null;
  }

  const visible = announcements.filter(
    (item) => item.active && !dismissedIds.includes(item.id)
  );
  if (visible.length === 0) return null;

  const latest = visible[0];
  const isUrgent = latest.priority === 'urgent';
  const isCustomColor = !isUrgent && notificationPrefs?.theme === 'custom_color';
  const customPalette =
    isCustomColor && notificationPrefs
      ? resolveEffectiveNotificationColors(notificationPrefs)
      : null;
  const themeStyle =
    BANNER_THEME_STYLE[notificationPrefs?.theme ?? 'emerald_royal'] ??
    BANNER_THEME_STYLE.emerald_royal;

  const customWrapStyle = customPalette
    ? {
        background:
          customPalette.useGradient && customPalette.bgColor !== customPalette.bgEndColor
            ? `linear-gradient(270deg, ${customPalette.bgColor}, ${customPalette.bgEndColor})`
            : customPalette.bgColor,
        borderColor: customPalette.accentColor,
        color: customPalette.textColor,
      }
    : undefined;

  return (
    <section
      role="status"
      aria-label="إشعار رسمي من إدارة التطبيق"
      style={customWrapStyle}
      className={`rounded-[22px] p-4 sm:p-5 border shadow-[0_14px_30px_-14px_rgba(4,47,36,0.22)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        isUrgent
          ? 'bg-[#FEF2F2] border-[#DC2626]/35 text-[#7F1D1D]'
          : themeStyle.wrap
      }`}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          style={
            customPalette
              ? {
                  backgroundColor: customPalette.isLightBg
                    ? 'rgba(6, 78, 59, 0.1)'
                    : 'rgba(255, 255, 255, 0.14)',
                  borderColor: customPalette.accentColor,
                  color: customPalette.accentColor,
                }
              : undefined
          }
          className={`w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center border ${
            isUrgent
              ? 'bg-[#FEE2E2] border-[#DC2626]/30 text-[#B91C1C]'
              : themeStyle.icon
          }`}
        >
          {isUrgent ? <AlertTriangle className="w-5 h-5" /> : <Megaphone className="w-5 h-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              style={
                customPalette
                  ? {
                      backgroundColor: customPalette.isLightBg
                        ? 'rgba(6, 78, 59, 0.12)'
                        : 'rgba(255, 255, 255, 0.16)',
                      color: customPalette.accentColor,
                    }
                  : undefined
              }
              className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-md ${
                isUrgent ? 'bg-[#DC2626] text-white' : themeStyle.badge
              }`}
            >
              {isUrgent ? 'إشعار عاجل من الإدارة' : 'رسالة من إدارة وحدة الجودة'}
            </span>
            {(notificationPrefs?.showTimestamp ?? true) && (
              <span className="text-[11px] font-semibold opacity-80 inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {formatAnnouncementTime(latest.createdAt)}
              </span>
            )}
          </div>
          <h3
            style={customPalette ? { color: customPalette.titleColor } : undefined}
            className="text-sm sm:text-base font-extrabold mt-1.5 leading-snug"
          >
            {latest.title}
          </h3>
          <p className="text-xs sm:text-[13px] leading-relaxed mt-1 opacity-90 whitespace-pre-line">
            {latest.body}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        {visible.length > 1 && (
          <button
            type="button"
            onClick={onOpenAll}
            className="px-3 py-2 rounded-xl bg-white border border-[#065F46]/18 text-[#064E3B] text-[11px] font-extrabold hover:bg-[#ECFDF5] transition-colors cursor-pointer whitespace-nowrap"
          >
            عرض الكل ({visible.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => onDismiss(latest.id)}
          aria-label="إخفاء الإشعار"
          style={customPalette ? { color: customPalette.textColor } : undefined}
          className={`p-2 rounded-xl transition-colors cursor-pointer ${
            isUrgent ? 'text-[#991B1B] hover:bg-[#FEE2E2]' : themeStyle.close
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}

interface AnnouncementsModalProps {
  open: boolean;
  announcements: AdminAnnouncement[];
  onClose: () => void;
  onMarkAllRead: () => void;
}

export function AnnouncementsModal({
  open,
  announcements,
  onClose,
  onMarkAllRead,
}: AnnouncementsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#042F24]/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="صندوق إشعارات الإدارة"
        className="w-full max-w-xl max-h-[84vh] bg-white rounded-[26px] border border-[#065F46]/15 shadow-[0_24px_56px_-18px_rgba(4,47,36,0.45)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#064E3B] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <GlassIcon variant="gold" size="sm">
              <BellRing className="w-4 h-4" />
            </GlassIcon>
            <div>
              <h2 className="text-sm font-extrabold">إشعارات ورسائل إدارة التطبيق</h2>
              <p className="text-[11px] text-[#F3DC9B]">
                آخر التنبيهات المرسلة لجميع مستخدمي منظومة وحدة الجودة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl text-white/80 hover:bg-white/12 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5 flex-1 bg-[#F7FAF8]">
          {announcements.length === 0 ? (
            <div className="text-center py-12 text-[#547166]">
              <Bell className="w-10 h-10 mx-auto mb-3 text-[#C8A24A]/70" />
              <p className="text-sm font-bold text-[#064E3B]">
                لا توجد رسائل أو إشعارات مرسلة حالياً
              </p>
              <p className="text-xs mt-1">
                ستظهر هنا فوراً أي تنبيهات أو تعليمات يرسلها مسؤول التطبيق.
              </p>
            </div>
          ) : (
            announcements.map((item) => {
              const isUrgent = item.priority === 'urgent';
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl p-4 border bg-white ${
                    isUrgent ? 'border-[#DC2626]/35' : 'border-[#065F46]/12'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        isUrgent
                          ? 'bg-[#FEE2E2] text-[#B91C1C]'
                          : 'bg-[#ECFDF5] text-[#065F46]'
                      }`}
                    >
                      {isUrgent ? 'عاجل' : 'إشعار رسمي'}
                    </span>
                    <span className="text-[11px] text-[#5F7B70]">
                      {formatAnnouncementTime(item.createdAt)}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#064E3B]">{item.title}</h3>
                  <p className="text-xs text-[#3E5C51] leading-relaxed mt-1 whitespace-pre-line">
                    {item.body}
                  </p>
                </article>
              );
            })
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-[#065F46]/10 bg-white flex items-center justify-between gap-3">
          {announcements.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                onMarkAllRead();
                onClose();
              }}
              className="text-xs font-bold text-[#065F46] hover:underline cursor-pointer"
            >
              تحديد الكل كمقروء
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-gold-glass px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

interface AdminBroadcastPanelProps {
  user: User;
  announcements: AdminAnnouncement[];
  onNotify: (msg: string) => void;
}

const QUICK_TEMPLATES: Array<{
  label: string;
  title: string;
  body: string;
  priority: 'normal' | 'urgent';
}> = [
  {
    label: 'تنبيه تحديث جديد',
    title: 'يتوفر تحديث جديد لتطبيق وحدة الجودة',
    body: 'تم إصدار نسخة محسّنة من التطبيق بتحسينات في السرعة ودقة التقييم. يُرجى تحديث التطبيق من زر «فحص تحديثات التطبيق».',
    priority: 'normal',
  },
  {
    label: 'موعد تسليم التقارير',
    title: 'تذكير بموعد مراجعة وتصدير تقييمات الأسبوع',
    body: 'نرجو من جميع أعضاء وحدة الجودة مراجعة التقييمات المسجلة وتصدير ملف إكسيل الرسمي قبل نهاية اليوم.',
    priority: 'urgent',
  },
  {
    label: 'إشعار إداري عام',
    title: 'تعليمات هامة من إدارة وحدة ضمان الجودة',
    body: 'يُرجى التأكد من تقييم الأداء التدريسي ورضا الطلاب بدقة لكل محاضرة مع توثيق الملاحظات التفصيلية.',
    priority: 'normal',
  },
];

export function AdminBroadcastPanel({
  user,
  announcements,
  onNotify,
}: AdminBroadcastPanelProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [sending, setSending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastDeliveryNote, setLastDeliveryNote] = useState<string | null>(null);

  // Double-layer guard: UI strictly renders only for the verified admin email
  if (!isAdminUser(user)) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastDeliveryNote(null);

    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (cleanTitle.length < 2 || cleanBody.length < 2) {
      setError('يُرجى كتابة عنوان ونص الرسالة (حرفان على الأقل لكل حقل).');
      return;
    }

    setSending(true);
    try {
      const announcementId = await publishAdminAnnouncement(user, {
        title: cleanTitle,
        body: cleanBody,
        priority,
      });

      // Best-effort closed-app FCM push via verified backend endpoint when backend URL is reachable
      let fcmSent = false;
      if (!isNativeApiMissing()) {
        try {
          const idToken = await user.getIdToken();
          const res = await fetch(buildApiUrl('/api/admin/broadcast-push'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              title: cleanTitle,
              body: cleanBody,
              priority,
              announcementId,
            }),
          });
          if (res.ok) {
            const payload = (await res.json()) as { pushSent?: boolean; pushed?: boolean };
            fcmSent = Boolean(payload.pushSent ?? payload.pushed);
          }
        } catch {
          // Firestore delivery already succeeded; Android closed-app checker delivers automatically
        }
      }

      setTitle('');
      setBody('');
      setPriority('normal');

      const deliveryMsg = fcmSent
        ? 'تم إرسال الإشعار فوراً لجميع المستخدمين (داخل التطبيق + دفع FCM فوري للهواتف المغلقة).'
        : 'تم إرسال الإشعار بنجاح — يصل فوراً داخل التطبيق، وخلال ثوانٍ تلقائياً على هواتف أندرويد حتى بعد «إغلاق الكل».';
      setLastDeliveryNote(deliveryMsg);
      onNotify(deliveryMsg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر إرسال الإشعار حالياً. يُرجى المحاولة مجدداً.';
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteAdminAnnouncement(id);
      setConfirmDeleteId(null);
      onNotify('تم حذف الإشعار من جميع أجهزة المستخدمين.');
    } catch {
      setError('تعذر حذف الإشعار. يُرجى المحاولة مجدداً.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Broadcast Composer Card */}
      <section className="glass-panel rounded-[26px] p-6 sm:p-7 border border-[#C8A24A]/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#065F46]/12">
          <div className="flex items-center gap-3.5">
            <GlassIcon variant="gold-mist" size="md">
              <Megaphone className="w-5 h-5" />
            </GlassIcon>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-[#064E3B]">
                  إرسال إشعار فوري لجميع المستخدمين
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#064E3B] text-[#F3DC9B]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  صلاحية المسؤول فقط
                </span>
              </div>
              <p className="text-xs text-[#4C6A5F] mt-1">
                اكتب رسالتك هنا لتصل فوراً كإشعار على هواتف جميع المستخدمين المسجّلين في التطبيق.
                هذه اللوحة مخفية تماماً عن باقي المستخدمين ومحمية على خوادم Firebase.
              </p>
            </div>
          </div>
        </div>

        {/* Quick Templates */}
        <div className="mt-5">
          <p className="text-xs font-bold text-[#4C6A5F] mb-2.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#9A7520]" />
            <span>قوالب سريعة (اختياري):</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setTitle(tpl.title);
                  setBody(tpl.body);
                  setPriority(tpl.priority);
                  setError(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#065F46]/15 text-[#064E3B] text-xs font-bold transition-colors cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="broadcast-title"
                  className="text-xs font-extrabold text-[#064E3B]"
                >
                  عنوان الإشعار
                </label>
                <span className="text-[11px] font-tabular text-[#5F7B70]">
                  {title.length}/120
                </span>
              </div>
              <input
                id="broadcast-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="مثال: تنبيه هام بخصوص تقييمات هذا الأسبوع"
                className="w-full px-4 py-3 rounded-2xl bg-white border border-[#065F46]/18 text-sm font-semibold text-[#06281F] placeholder:text-[#7E968D] focus:outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#065F46]/15"
              />
            </div>

            <div>
              <span className="block text-xs font-extrabold text-[#064E3B] mb-1.5">
                مستوى الأهمية
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPriority('normal')}
                  className={`py-3 px-3 rounded-2xl text-xs font-extrabold border transition-colors cursor-pointer ${
                    priority === 'normal'
                      ? 'bg-[#064E3B] text-[#F3DC9B] border-[#064E3B]'
                      : 'bg-white text-[#3E5C51] border-[#065F46]/18 hover:bg-[#ECFDF5]'
                  }`}
                >
                  إشعار عادي
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('urgent')}
                  className={`py-3 px-3 rounded-2xl text-xs font-extrabold border transition-colors cursor-pointer ${
                    priority === 'urgent'
                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                      : 'bg-white text-[#991B1B] border-[#DC2626]/25 hover:bg-[#FEF2F2]'
                  }`}
                >
                  عاجل ومهم
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="broadcast-body"
                className="text-xs font-extrabold text-[#064E3B]"
              >
                نص الرسالة للمستخدمين
              </label>
              <span className="text-[11px] font-tabular text-[#5F7B70]">
                {body.length}/600
              </span>
            </div>
            <textarea
              id="broadcast-body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={600}
              placeholder="اكتب الرسالة التي تريد إرسالها كإشعار لجميع مستخدمي التطبيق..."
              className="w-full px-4 py-3 rounded-2xl bg-white border border-[#065F46]/18 text-sm text-[#06281F] placeholder:text-[#7E968D] leading-relaxed focus:outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#065F46]/15 resize-y"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#DC2626]/25 text-xs font-bold text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {lastDeliveryNote && (
            <div className="p-3.5 rounded-2xl bg-[#ECFDF5] border border-[#059669]/25 text-xs font-bold text-[#065F46] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#059669]" />
              <span>{lastDeliveryNote}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-[#547166]">
              المُرسِل المعتمد: <span className="font-bold text-[#064E3B]">{user.email}</span>
            </p>
            <button
              type="submit"
              disabled={sending || title.trim().length < 2 || body.trim().length < 2}
              className="btn-gold-glass inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-sm font-extrabold disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#042F24]" />
              <span>{sending ? 'جارٍ الإرسال للمستخدمين...' : 'إرسال الإشعار للجميع الآن'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Previously Sent Broadcasts History */}
      <section className="glass-panel rounded-[26px] p-6 sm:p-7">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-extrabold text-[#064E3B] flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#9A7520]" />
            <span>سجل الإشعارات المُرسلة ({announcements.length})</span>
          </h3>
        </div>

        {announcements.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F7FAF8] p-8 text-center">
            <p className="text-sm font-bold text-[#064E3B]">لم تقم بإرسال أي إشعارات بعد</p>
            <p className="text-xs text-[#547166] mt-1">
              اكتب أول رسالة في النموذج بالأعلى وستصل للمستخدمين في الحال.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((item) => {
              const isUrgent = item.priority === 'urgent';
              const isConfirming = confirmDeleteId === item.id;
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl p-4 border bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                    isUrgent ? 'border-[#DC2626]/30' : 'border-[#065F46]/12'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                          isUrgent
                            ? 'bg-[#FEE2E2] text-[#B91C1C]'
                            : 'bg-[#ECFDF5] text-[#065F46]'
                        }`}
                      >
                        {isUrgent ? 'عاجل ومهم' : 'إشعار عادي'}
                      </span>
                      <span className="text-[11px] text-[#5F7B70]">
                        {formatAnnouncementTime(item.createdAt)}
                      </span>
                    </div>
                    <h4 className="text-sm font-extrabold text-[#064E3B]">{item.title}</h4>
                    <p className="text-xs text-[#3E5C51] leading-relaxed mt-1 whitespace-pre-line">
                      {item.body}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDelete(item.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#DC2626] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          {deletingId === item.id ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 rounded-xl bg-[#F3F4F6] text-[#374151] text-xs font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold border border-[#DC2626]/20 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
