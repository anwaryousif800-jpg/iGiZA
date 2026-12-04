# دليل التشغيل والأمان والتراجع — Security & DevOps Runbook

يغطي هذا الدليل الركائز التشغيلية الخمس (**Rollback · Observability · Tests CI/CD · Review · Backlog**) وبنود الجاهزية قبل الإطلاق.

---

## 1. التراجع السريع في دقيقة واحدة (Rollback)
### أ) التراجع في تطبيق الأندرويد (Android APK)
كل إصدار يتم بناؤه يُحفظ تلقائياً داخل صفحة **GitHub Releases** في المستودع (`anwaryousif800-jpg/IGIZA/releases`):
1. افتح صفحة **Releases** على GitHub.
2. إذا ظهر خلل في الإصدار الأخير (مثلاً `v1.0.25`)، اضغط **Edit** على الإصدار المستقر السابق (`v1.0.24`) وفعّل خيار **Set as the latest release** ثم احفظ.
3. يمكنك حذف الإصدار المعيب (`Delete release`)، وسيعود التطبيق لإرسال إشعار التحديث للإصدار المستقر فقط.

### ب) التراجع في الكود والخادم (Web / Server)
```bash
# التراجع الآمن عن آخر تعديل بدون مسح السجل
git revert HEAD
git push origin main
```
أو من لوحة استضافة الخادم (Cloud Run / Render / Railway): اختر الـ **Revision** السابق المستقر واضغط **Route 100% traffic**.

---

## 2. المراقبة والسجلات (Observability)
- **نقطة فحص الصحة (Health Check)**: `GET /api/health` تعيد حالة الخادم، زمن التشغيل `uptimeSec`، وحالة ربط Gemini API.
- **سجلات JSON منظمة (Structured Logs)**: كل طلب وخطأ في `server.ts` يُطبع بصيغة JSON موحدة تحتوي على:
  - `ts` (التوقيت)
  - `requestId` (رقم تتبّع فريد يعود أيضاً في الهيدر `X-Request-Id`)
  - `method`, `path`, `status`, `durationMs`
  - **بدون** طباعة أي مفاتيح سرية أو بيانات حساسة.

---

## 3. التحكم في التكلفة والفاتورة (Spending Guard)
- يوجد حد يومي تلقائي مدمج في `server.ts` عبر المتغير `MAX_DAILY_AI_REQUESTS` (الافتراضي `2000` طلب ذكاء اصطناعي يومياً).
- **خطوة خارجية مهمة**: من **Google Cloud Console → Billing → Budgets & alerts**، أنشئ تنبيه ميزانية (مثلاً عند 50% و80% و100% من الحد الشهري الذي تختاره).

---

## 4. النسخ الاحتياطي والاستعادة المجرّبة (Backup & Restore)
- من القائمة الجانبية داخل التطبيق:
  1. اضغط **نسخة احتياطية** لتنزيل ملف JSON يحتوي على جميع التقييمات مع رمز تحقق سلامة (`checksum`).
  2. لاستعادة النسخة على نفس الجهاز أو جهاز آخر (أو للتجربة)، اضغط **استعادة** واختر ملف الـ JSON؛ يقوم التطبيق تلقائياً بالتحقق من سلامة الملف (`checksum`)، وتنقية كل حقل، ومنع تكرار السجلات الموجودة مسبقاً.

---

## 5. حماية المستودع العام (Public GitHub Repo Safety)
- لا ترفع أبداً ملف `.env` أو ملفات `.keystore` أو `serviceAccount*.json` إلى المستودع (ملف `.gitignore` وفحص CI يمنعان ذلك تلقائياً).
- لحفظ ملف `google-services.json` أو مفتاح التوقيع بشكل خاص: استخدم **Settings → Secrets and variables → Actions** في GitHub:
  - `GOOGLE_SERVICES_JSON_BASE64`
  - `ANDROID_KEYSTORE_BASE64`
- يُنصح بتفعيل **Branch Protection** على فرع `main` لإلزام نجاح `CI Quality, Security & Tests` قبل أي دمج.
