# دليل تحويل التطبيق إلى تطبيق موبايل أصلي (Android APK & iOS IPA)

تم تجهيز هذا المشروع مسبقاً بإعدادات **Capacitor** و**CORS** و**ربط سيرفر الذكاء الاصطناعي (`VITE_API_BASE_URL`)** ليكون جاهزاً للتحويل المباشر إلى تطبيق أندرويد وآيفون حقيقي.

---

## الخطوة 1: تشغيل خادم الذكاء الاصطناعي (`server.ts`) في الخلفية
مفتاح `GEMINI_API_KEY` يبقى دائماً على الخادم وليس داخل ملف الـ APK:
1. اضغط **Publish** من Google AI Studio (أو ارفع المشروع على **Render.com** أو **Railway**).
2. أضف متغير البيئة `GEMINI_API_KEY` بمفتاحك من [Google AI Studio](https://aistudio.google.com/apikey).
3. انسخ رابط الخادم الناتج (مثال: `https://giza-quality-api.run.app`).

---

## الخطوة 2: ربط واجهة الموبايل برابط الخادم
في ملف `.env` داخل مجلد المشروع على جهازك، أضف السطر التالي:
```env
VITE_API_BASE_URL="https://giza-quality-api.run.app"
```
*(استبدل الرابط برابط خادمك الفعلي من الخطوة 1).*

---

## الخطوة 3: استخراج ملف Android APK
تأكد من تثبيت **Node.js** و**Android Studio** ثم نفّذ هذه الأوامر داخل مجلد المشروع:
```bash
npm install
npm install @capacitor/android
npm run build
npx cap add android
npx cap sync android
```

### تفعيل إذن الميكروفون للأندرويد:
افتح الملف `android/app/src/main/AndroidManifest.xml` وتأكد من وجود هذه الصلاحيات قبل `<application>`:
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
```

### تفعيل Firebase وتسجيل دخول Google داخل الأندرويد:
1. افتح لوحة **Firebase Console** لمشروعك، أضف تطبيق Android بنفس المعرّف: `edu.giza.quality.assistant`.
2. أضف بصمة **SHA-1** الخاصة بجهازك، ثم حمّل ملف `google-services.json` وضعه داخل مجلد `android/app/`.

### بناء ملف الـ APK:
```bash
npm run mobile:android
```
سيفتح المشروع في **Android Studio** -> اختر من القائمة العلوية:
**Build > Build Bundle(s) / APK(s) > Build APK(s)**
وستجد ملف `app-debug.apk` جاهزاً للتثبيت على أي هاتف أندرويد!

---

## الخطوة 4: استخراج نسخة iOS (للآيفون)
على جهاز **Mac** مثبت عليه **Xcode** (أو عبر خدمة سحابية مثل **Codemagic.io**):
```bash
npm install @capacitor/ios
npm run build
npx cap add ios
npx cap sync ios
npm run mobile:ios
```
أضف إذن الميكروفون في `ios/App/App/Info.plist`:
```xml
<key>NSMicrophoneUsageDescription</key>
<string>يحتاج التطبيق إلى الميكروفون للتحدث مع المساعد الصوتي لتسجيل تقييمات وحدة الجودة.</string>
```
ثم اختر **Product > Archive** من Xcode لتصدير ملف التطبيق.
