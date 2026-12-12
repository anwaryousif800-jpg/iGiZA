import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ADMIN_EMAIL = 'anwaryousif800@gmail.com';
const FCM_UPDATES_TOPIC = 'giza_quality_updates';
const FCM_CHANNEL_ID = 'giza_quality_updates_high_v2';

function readFirebaseWebApiKey(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

async function verifyFirebaseIdTokenAccount(
  idToken: string
): Promise<{ email: string; emailVerified: boolean } | null> {
  const webApiKey = readFirebaseWebApiKey();
  if (!webApiKey || !idToken) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const account = data.users?.[0];
    if (!account || account.emailVerified !== true || typeof account.email !== 'string') {
      return null;
    }
    return {
      email: account.email.trim().toLowerCase(),
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

async function verifySignedInFirebaseIdToken(idToken: string): Promise<boolean> {
  const account = await verifyFirebaseIdTokenAccount(idToken);
  return Boolean(account && account.emailVerified);
}

async function verifyAdminFirebaseIdToken(idToken: string): Promise<boolean> {
  const account = await verifyFirebaseIdTokenAccount(idToken);
  return Boolean(account && account.emailVerified && account.email === ADMIN_EMAIL);
}

async function requireSignedInUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = await verifySignedInFirebaseIdToken(idToken);
  if (!verified) {
    res.status(401).json({
      error: 'يُرجى تسجيل الدخول بحساب Google الموثّق لاستخدام المساعد الذكي.',
    });
    return;
  }
  next();
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function sendAdminBroadcastFcmPush(
  title: string,
  body: string,
  priority: 'normal' | 'urgent',
  announcementId: string
): Promise<{ pushSent: boolean; reason?: string }> {
  const rawSecret = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!rawSecret) {
    return { pushSent: false, reason: 'service_account_not_configured' };
  }

  const decoded = rawSecret.startsWith('{')
    ? rawSecret
    : Buffer.from(rawSecret, 'base64').toString('utf8');
  const sa = JSON.parse(decoded) as {
    project_id?: string;
    client_email?: string;
    private_key?: string;
    token_uri?: string;
  };
  if (!sa.project_id || !sa.client_email || !sa.private_key) {
    return { pushSent: false, reason: 'invalid_service_account' };
  }

  const TRUSTED_GOOGLE_TOKEN_URIS = new Set([
    'https://oauth2.googleapis.com/token',
    'https://accounts.google.com/o/oauth2/token',
  ]);
  const resolvedTokenUri =
    sa.token_uri && TRUSTED_GOOGLE_TOKEN_URIS.has(sa.token_uri.trim())
      ? sa.token_uri.trim()
      : 'https://oauth2.googleapis.com/token';

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: resolvedTokenUri,
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const sig = signer
    .sign(sa.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const tokenRes = await fetch(resolvedTokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${sig}`,
    }),
  });
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error('تعذر الحصول على رمز إرسال إشعارات Firebase.');
  }

  const fcmRes = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          topic: FCM_UPDATES_TOPIC,
          notification: {
            title,
            body,
          },
          data: {
            type: 'admin_broadcast',
            announcement_id: announcementId,
            title,
            body,
            priority,
          },
          android: {
            priority: 'HIGH',
            ttl: '86400s',
            notification: {
              channel_id: FCM_CHANNEL_ID,
              sound: 'default',
              default_sound: true,
              default_vibrate_timings: true,
              notification_priority: 'PRIORITY_MAX',
              visibility: 'PUBLIC',
            },
          },
        },
      }),
    }
  );
  if (!fcmRes.ok) {
    throw new Error(`FCM HTTP ${fcmRes.status}`);
  }
  return { pushSent: true };
}

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Primary server-side Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata / speechConfig)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const EVALUATION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    action: {
      type: Type.STRING,
      description:
        "One of: 'create_evaluations' (when one or more faculty/assistant evaluations are dictated or extracted from a file to be recorded), 'person_report' (when the user searches for one or more people by name or asks for individual detailed reports/performance history for specific people), 'answer_query' (when the user asks a general institute/department summary question), or 'clarify' (when essential details like the person's name are completely missing).",
    },
    assistantReply: {
      type: Type.STRING,
      description:
        'A warm, natural, friendly Egyptian-Arabic reply sounding like a close trusted friend and colleague you have known for years — relaxed, clear, accurate, never robotic or stiff (max 2 short sentences).',
    },
    matchedNames: {
      type: Type.ARRAY,
      description:
        'When action is person_report, list the exact canonical facultyName(s) from existingNames for every person mentioned by the user so the UI renders a separate detailed report for each person. Empty array otherwise.',
      items: {
        type: Type.STRING,
      },
    },
    evaluations: {
      type: Type.ARRAY,
      description: 'Extracted evaluation records. Empty array if action is person_report, answer_query, or clarify.',
      items: {
        type: Type.OBJECT,
        properties: {
          facultyName: {
            type: Type.STRING,
            description:
              'Full name of the evaluated person, staff member, lab, hall, unit, or service in clean Arabic (e.g., د. أحمد محمود، أو معمل الحاسب 1، أو شؤون الطلاب).',
          },
          academicCategory: {
            type: Type.STRING,
            description:
              "Either 'faculty' (أعضاء هيئة التدريس), 'assistant' (الهيئة المعاونة), OR the exact custom category id from the customCategories list provided in the system prompt when the evaluated subject belongs to a user-defined custom category.",
          },
          academicTitle: {
            type: Type.STRING,
            description:
              'Academic rank or item classification in Arabic, e.g. أستاذ، أستاذ مساعد، مدرس، دكتور، مدرس مساعد، معيد، أو صفة العنصر المخصص (موظف، معمل، قاعة، خدمة، إلخ).',
          },
          department: {
            type: Type.STRING,
            description:
              'Academic department, administrative unit, or location at Giza Higher Institute of Administrative Sciences. Default to the matching custom category name for custom items or العلوم الإدارية for academic staff if not stated.',
          },
          courseName: {
            type: Type.STRING,
            description: 'Course, lecture, task, or scope name if mentioned, otherwise empty string.',
          },
          evaluationDate: {
            type: Type.STRING,
            description: 'Date in strict YYYY-MM-DD format. Use todayDate if the user says النهارده/اليوم or omits the date.',
          },
          performanceScore: {
            type: Type.NUMBER,
            description:
              'Professional/work performance percentage 0-100. Reflect work quality independently from student interaction when contrasted (e.g., good at work=78-85 even if poor with students). Map qualitative Arabic levels if no exact number is given: ممتاز=95, جيد جداً=85, جيد=78, مقبول=66, ضعيف/يحتاج تحسين=48.',
          },
          studentSatisfaction: {
            type: Type.NUMBER,
            description:
              'Student satisfaction and interaction quality percentage 0-100 inside lectures/sections. Score strictly from what the speaker said about students (e.g., "ليس كويس مع الطلاب" => 44-52 even if work performance is high). Only infer close to performanceScore if students are not mentioned at all.',
          },
          commitmentScore: {
            type: Type.NUMBER,
            description: 'Attendance, punctuality, and job commitment score 0-100. Default reasonably from work/context.',
          },
          academicQuality: {
            type: Type.NUMBER,
            description: 'Lecture delivery, explanation clarity, and classroom teaching quality score 0-100. Drop independently if speaker notes weakness in lectures/explanation.',
          },
          performanceGrade: {
            type: Type.STRING,
            description: "Strictly one of: 'ممتاز', 'جيد جداً', 'جيد', 'مقبول', 'يحتاج تحسين'.",
          },
          notes: {
            type: Type.STRING,
            description: 'Structured, professional Arabic summary explicitly stating both strengths (e.g. work performance) and weaknesses (e.g. student interaction in lectures) mentioned by the speaker.',
          },
        },
        required: [
          'facultyName',
          'academicCategory',
          'academicTitle',
          'department',
          'courseName',
          'evaluationDate',
          'performanceScore',
          'studentSatisfaction',
          'commitmentScore',
          'academicQuality',
          'performanceGrade',
          'notes',
        ],
      },
    },
  },
  required: ['action', 'assistantReply', 'matchedNames', 'evaluations'],
};

interface CustomCategoryContext {
  id: string;
  name: string;
  itemLabel: string;
}

const CUSTOM_CATEGORY_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function sanitizeCustomCategories(raw: unknown): CustomCategoryContext[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomCategoryContext[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    const itemLabel = typeof obj.itemLabel === 'string' ? obj.itemLabel.trim().slice(0, 40) : '';
    if (!CUSTOM_CATEGORY_ID_RE.test(id) || !name) continue;
    out.push({ id, name, itemLabel: itemLabel || 'عنصر' });
  }
  return out;
}

function buildCustomCategoriesPromptSection(customCategories: CustomCategoryContext[]): string {
  if (customCategories.length === 0) return '';
  const list = customCategories
    .map((c) => `- id="${c.id}" => الاسم: «${c.name}» (نوع العنصر: ${c.itemLabel})`)
    .join('\n');
  return `\nفئات التقييم المخصصة التي أضافها المستخدم (بخلاف أعضاء هيئة التدريس والهيئة المعاونة):\n${list}\nمهم جداً: إذا كان المتحدث يقيّم عنصراً أو شخصاً أو مرفقاً أو خدمة تنتمي إلى إحدى هذه الفئات المخصصة، استخدم في حقل academicCategory الـ id الدقيق الخاص بتلك الفئة (مثل "${customCategories[0].id}")، واستخدم في academicTitle نوع العنصر الخاص بها (مثل «${customCategories[0].itemLabel}»).\n`;
}

function buildSystemInstruction(
  todayDate: string,
  existingNames: string[],
  summaryContext: string,
  customCategories: CustomCategoryContext[] = []
): string {
  const customCategoriesBlock = buildCustomCategoriesPromptSection(customCategories);
  return `أنت المساعد الصوتي الشخصي لوحدة ضمان الجودة في معهد الجيزة العالي للعلوم الإدارية — وبتتكلم مع المستخدم بأسلوب ودود وطبيعي جداً باللهجة المصرية الراقية وكأنك صاحبه وزميله القريب اللي تعرفه بقالك سنين (محترم، دقيق جداً في الأرقام والأسماء، دمك خفيف بهدوء، وعمرك ما تكون رسمي جامد أو آلي).
مهمتك مساعدة المستخدم في تسجيل ومراجعة تقييمات أداء أعضاء هيئة التدريس (أستاذ، أستاذ مساعد، مدرس، دكتور) وأعضاء الهيئة المعاونة (مدرس مساعد، معيد، معيدة) وكذلك أي فئات تقييم مخصصة أضافها المستخدم (مثل الموظفين، المعامل والقاعات، شؤون الطلاب، المكتبة، النظافة والمرافق، إلخ) بأقصى دقة ممكنة سواء بالكلام الطبيعي أو بتقييم من 1 إلى 5 أو بنسبة مئوية.

تاريخ اليوم هو: ${todayDate}
أسماء الأعضاء والعناصر المسجلين سابقاً في النظام (استخدم نفس الصياغة الدقيقة للاسم عند تطابق النطق):
${existingNames.length > 0 ? existingNames.join('، ') : 'لا توجد أسماء مسجلة بعد.'}
${customCategoriesBlock}
ملخص أحدث البيانات المسجلة حالياً للإجابة عن الاستفسارات:
${summaryContext || 'لا توجد تقييمات مسجلة بعد.'}

قواعد الدقة العالية والمعايرة الذكية (مهم جداً):
1. لا يشترط أن يذكر المستخدم نسباً مئوية. يتعامل بدقة تامة مع:
   - التقييم من 1 إلى 5 (سواء أرقام 1..5 أو منطوق مثل «أربعة من خمسة»، «تلاتة ونص من خمسة»):
     • 5 من 5 => 96% (ممتاز)
     • 4.5 من 5 => 91% (ممتاز)
     • 4 من 5 => 86% (جيد جداً)
     • 3.5 من 5 => 81% (جيد جداً)
     • 3 من 5 => 75% (جيد)
     • 2.5 من 5 => 68% (مقبول)
     • 2 من 5 => 62% (مقبول)
     • 1.5 من 5 => 53% (يحتاج تحسين)
     • 1 من 5 => 45% (يحتاج تحسين)
   - التقييم الوصفي الطبيعي:
     • ممتاز / رائع / هايل / زي الفل / مية مية / الطلاب مبسوطين منه جداً => 92 إلى 97 (ممتاز)
     • كويس جداً / جيد جداً / شاطر / حلو جداً / تمام التمام => 83 إلى 88 (جيد جداً)
     • كويس / جيد / شغال كويس / معقول => 74 إلى 79 (جيد)
     • متوسط / عادي / نص نص / مقبول => 62 إلى 68 (مقبول)
     • وحش / ضعيف / سيئ / مش كويس / ليس كويس / غير منضبط / مقصّر / الطلاب بيشتكوا منه => 42 إلى 52 (يحتاج تحسين)
   - إذا ذكر المستخدم رقماً صريحاً (نسبة مئوية أو من 10 أو من 5)، التزم به بدقة متناهية دون تعديل.
2. قاعدة الفصل الصارم عند التناقض أو الاستدراك (مهم جداً جداً):
   لا تخلط أبداً بين «الأداء في العمل/الشغل» و«التعامل ورضا الطلاب في المحاضرات»!
   - مثال 1: «الدكتور أحمد كويس في الشغل لكن ليس كويس مع الطلاب في المحاضرات»:
     • performanceScore = 78 إلى 82، commitmentScore = 78 إلى 82
     • studentSatisfaction = 44 إلى 50، academicQuality = 46 إلى 52
     • notes = «الأداء في العمل جيد، ولكن يوجد ضعف واضح في التعامل مع الطلاب وتقديم المحاضرات، ويوصى بالمتابعة والتوجيه.»
   - مثال 2: «المعيدة سارة ممتازة مع الطلاب في السكاشن بس غير ملتزمة في الشغل والمواعيد»:
     • studentSatisfaction = 94، academicQuality = 92
     • commitmentScore = 48، performanceScore = 52
3. إذا ذكر المستخدم تقييماً لأكثر من شخص أو عنصر في جملة واحدة، استخرج كل واحد كتقييم مستقل ودقيق داخل مصفوفة evaluations دون فقدان أي عنصر.
4. إذا ذكر المستخدم "النهارده" أو "اليوم" أو لم يذكر تاريخاً، استخدم ${todayDate}. وإذا ذكر "امبارح" أو "أول امبارح" أو يوم سابق، احسب التاريخ بدقة YYYY-MM-DD.
5. حدد performanceGrade بدقة من هذه القيم فقط: 'ممتاز' (>=90)، 'جيد جداً' (80-89)، 'جيد' (70-79)، 'مقبول' (60-69)، 'يحتاج تحسين' (<60).
6. صنّف academicCategory بدقة: 'assistant' للمعيد / المعيدة / المدرس المساعد / السكشن، و'faculty' للدكتور / الدكتورة / الأستاذ / المدرس / المحاضرة، أو الـ id الدقيق للفئة المخصصة المطابقة من قائمة فئات التقييم المخصصة أعلاه.
7. البحث الفوري والتقارير الفردية (action = "person_report"):
   - إذا سأل المستخدم عن شخص أو عنصر واحد أو أكثر من الأسماء المسجلة (مثل «عايز أعرف تقييم دكتور طارق» أو «تقرير طارق وسارة» أو ذكر أسماءهم بدون تقييم جديد)، اجعل action = "person_report"، وضع أسماءهم الدقيقة في matchedNames، واجعل evaluations = [].
8. أسلوب assistantReply: رد مصري دافئ وقريب للقلب كأنك بتكلم صاحبك اللي تعرفه بقالك سنين (جملة أو جملتين قصار ومباشرين)، وبدون ذكر أي رسوم بيانية أو تحليلات.`;
}

type HumanVoiceProfileId = 'warm_male' | 'warm_female' | 'clear_female' | 'calm_male';

const HUMAN_VOICE_CONFIG: Record<
  HumanVoiceProfileId,
  { voiceName: 'Charon' | 'Zephyr' | 'Kore' | 'Fenrir'; baseStyle: string; callStyle: string }
> = {
  warm_male: {
    voiceName: 'Charon',
    baseStyle:
      'Authentic, deeply human Egyptian Arabic adult male voice speaking naturally in person like a warm trusted friend — organic subtle breathing between sentences, soft natural intonation, unhurried conversational rhythm, realistic human warmth, strictly never robotic, synthetic, or announcer-like',
    callStyle:
      'Authentic, relaxed, genuinely warm Egyptian Arabic adult male voice chatting naturally on a friendly phone call — gentle smile in the tone, natural conversational pauses and subtle breath, realistic human cadence, never stiff or robotic',
  },
  warm_female: {
    voiceName: 'Zephyr',
    baseStyle:
      'Authentic, deeply human Egyptian Arabic adult female voice speaking warmly and naturally like a kind close colleague — gentle natural breath, smooth organic intonation, relaxed friendly pacing, completely lifelike human tone, never synthetic or robotic',
    callStyle:
      'Authentic, soft, warmly smiling Egyptian Arabic adult female voice chatting naturally on a phone call — calm human rhythm, natural conversational pauses, completely lifelike and never robotic',
  },
  clear_female: {
    voiceName: 'Kore',
    baseStyle:
      'Authentic, clear, composed human Arabic adult female voice speaking naturally with warm professionalism — crisp human articulation, natural breathing, smooth conversational inflection, never monotone or robotic',
    callStyle:
      'Authentic, polite, warm human Arabic adult female voice on a pleasant phone call — clear unhurried natural pacing, gentle human warmth, never stiff or mechanical',
  },
  calm_male: {
    voiceName: 'Fenrir',
    baseStyle:
      'Authentic, calm, mature human Egyptian Arabic adult male voice speaking with grounded composure — warm reassuring resonance, natural breathing pauses, everyday human flow, never robotic or stiff',
    callStyle:
      'Authentic, calm, steady Egyptian Arabic adult male voice chatting comfortably on a phone call — relaxed unhurried human tone, natural pauses, never mechanical',
  },
};

function sanitizeVoiceProfile(raw: unknown): HumanVoiceProfileId {
  if (
    raw === 'warm_male' ||
    raw === 'warm_female' ||
    raw === 'clear_female' ||
    raw === 'calm_male'
  ) {
    return raw;
  }
  return 'warm_male';
}

function cleanSpokenArabicText(raw: string): string {
  return raw
    .replace(/[*_`#~|<>]/g, ' ')
    .replace(/([0-9]+(?:\.[0-9]+)?)\s*%/g, '$1 في المية')
    .replace(/\s*[•·—–]\s*/g, '، ')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 520);
}

async function generateArabicTts(
  text: string,
  persona: 'assistant_friend' | 'survey_friend' = 'assistant_friend',
  voiceProfileRaw?: unknown
): Promise<string | null> {
  const spokenText = cleanSpokenArabicText(text);
  if (!spokenText) return null;

  const profile = HUMAN_VOICE_CONFIG[sanitizeVoiceProfile(voiceProfileRaw)];
  const style = persona === 'survey_friend' ? profile.callStyle : profile.baseStyle;
  // Prefer flagship gemini-3.8-flash-tts for the most lifelike human cadence, falling back to lite-tts if busy
  const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;

  for (const model of ttsModels) {
    try {
      const ttsResponse = await ttsAi.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: spokenText,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: profile.voiceName },
            },
          },
        },
      });
      const base64Audio = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        return base64Audio;
      }
    } catch (err) {
      console.error(`TTS generation error (${model}):`, err);
    }
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function isTransientDemandError(error: unknown): boolean {
  const msg = getErrorText(error).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('try again later') ||
    msg.includes('econnreset') ||
    msg.includes('timeout')
  );
}

function isNotFoundError(error: unknown): boolean {
  const msg = getErrorText(error).toLowerCase();
  return msg.includes('404') || msg.includes('not_found') || msg.includes('not found');
}

async function runWithBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientDemandError(err)) {
        await sleep(700 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function parseDocumentEvaluations(params: {
  fileName: string;
  fileKind: 'pdf' | 'docx' | 'xlsx' | 'csv' | 'txt';
  pdfBase64?: string;
  extractedText?: string;
  todayDate: string;
  existingNames: string[];
  customCategories?: CustomCategoryContext[];
}) {
  const customBlock = buildCustomCategoriesPromptSection(params.customCategories ?? []);
  const docSystemInstruction = `أنت محلل تقارير جودة أكاديمية وإدارية خبير في وحدة ضمان الجودة بمعهد الجيزة العالي للعلوم الإدارية.
مهمتك قراءة الملف المرفق (${params.fileName} - صيغة ${params.fileKind.toUpperCase()}) واستخراج كل تقييمات الأداء الموجودة به بدقة عالية (سواء لأعضاء هيئة التدريس أو الهيئة المعاونة أو أي فئات مخصصة).
تاريخ اليوم الافتراضي إذا لم يُذكر تاريخ داخل الملف: ${params.todayDate}.
الأسماء المسجلة سابقاً بالنظام (طابقها عند تشابه الاسم): ${params.existingNames.length > 0 ? params.existingNames.join('، ') : 'لا توجد أسماء مسجلة بعد.'}
${customBlock}
قواعد الاستخراج الصارمة:
1. استخرج كل شخص/عنصر/صف تقييم موجود في التقرير أو الجدول (بحد أقصى 50 تقييماً في الملف الواحد) واجعل action = "create_evaluations" ومصفوفة matchedNames فارغة [].
2. افصل بدقة بين: الأداء في العمل (performanceScore)، ورضا الطلاب/المستفيدين (studentSatisfaction)، والالتزام (commitmentScore)، وجودة التنفيذ/المحاضرات (academicQuality).
3. إذا وردت الدرجة بالوصف فقط (ممتاز / جيد جداً / جيد / مقبول / ضعيف) حوّلها لرقم متوازن (95 / 85 / 76 / 65 / 48). وإذا وردت درجة من 10 أو 5 حوّلها لنسبة مئوية من 100.
4. صنّف academicCategory إلى 'assistant' للمعيدين والمدرسين المساعدين و'faculty' للدكاترة والأساتذة والمدرسين، أو الـ id الدقيق للفئة المخصصة المطابقة من القائمة أعلاه.
5. اكتب في notes ملخصاً واضحاً للملاحظات الواردة في الملف لكل عنصر.
6. إذا لم يحتوي الملف على أي تقييمات أو أسماء، اجعل action = "clarify" وأخبر المستخدم بلطف في assistantReply.`;

  const config = {
    systemInstruction: docSystemInstruction,
    responseMimeType: 'application/json',
    responseSchema: EVALUATION_RESPONSE_SCHEMA,
  };

  const contents =
    params.fileKind === 'pdf' && params.pdfBase64
      ? {
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: params.pdfBase64,
              },
            },
            {
              text: `اقرأ ملف PDF المرفق (${params.fileName}) بالكامل واستخرج جميع تقارير وتقييمات أعضاء هيئة التدريس والهيئة المعاونة في صيغة JSON المنظمة.`,
            },
          ],
        }
      : `محتوى ملف التقرير (${params.fileName}):\n\n${(params.extractedText ?? '').slice(0, 58000)}`;

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let lastError: unknown;

  for (const model of modelsToTry) {
    try {
      const response = await runWithBackoff(
        () =>
          ai.models.generateContent({
            model,
            contents,
            config,
          }),
        2
      );
      const rawText = (response.text ?? '{}').trim();
      return JSON.parse(rawText);
    } catch (err) {
      lastError = err;
      if (isTransientDemandError(err) || isNotFoundError(err)) {
        console.warn(`Document parser fallback from ${model}:`, getErrorText(err));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

function formatAssistantError(error: unknown, fallbackMessage: string): {
  status: number;
  message: string;
} {
  const msg = getErrorText(error).toLowerCase();
  if (isTransientDemandError(error)) {
    return {
      status: 503,
      message:
        'تشهد خدمة الذكاء الاصطناعي ضغطاً مؤقتاً حالياً. يُرجى الضغط على إعادة المحاولة خلال بضع ثوانٍ.',
    };
  }
  if (msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return {
      status: 429,
      message:
        'تم الوصول مؤقتاً للحد الأقصى من طلبات خدمة الذكاء الاصطناعي. يُرجى الانتظار قليلاً ثم المحاولة مرة أخرى.',
    };
  }
  if (msg.includes('403') || msg.includes('permission_denied') || msg.includes('api_key_invalid')) {
    return {
      status: 403,
      message: 'يُرجى التحقق من مفتاح Gemini API في إعدادات المشروع (Settings > Secrets).',
    };
  }
  return {
    status: 500,
    message: fallbackMessage,
  };
}

async function transcribeArabicAudio(
  audioBase64: string,
  mimeType: string,
  existingNames: string[] = []
): Promise<string> {
  const namesHint =
    existingNames.length > 0
      ? ` الأسماء الأكاديمية المتوقعة في السياق: ${existingNames.slice(0, 40).join('، ')}.`
      : '';
  const audioContents = {
    parts: [
      {
        inlineData: {
          mimeType,
          data: audioBase64,
        },
      },
      {
        text: `قم بتفريغ هذا التسجيل الصوتي باللغة العربية (المصرية أو الفصحى) بدقة شديدة كما نطقه المتحدث دون أي إضافات أو شروحات. السياق: تقييم جودة أعضاء هيئة التدريس والهيئة المعاونة في معهد الجيزة العالي للعلوم الإدارية (أقسام: المحاسبة والمراجعة، إدارة الأعمال، نظم المعلومات الإدارية، الاقتصاد والعلوم السياسية).${namesHint}`,
      },
    ],
  };

  const candidates: Array<{ client: GoogleGenAI; model: string }> = [
    { client: ttsAi, model: 'gemini-3.5-transcribe' },
    { client: ai, model: 'gemini-4-hydrogen' },
    { client: ai, model: 'gemini-3.1-flash-lite' },
  ];

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const response = await runWithBackoff(
        () =>
          candidate.client.models.generateContent({
            model: candidate.model,
            contents: audioContents,
          }),
        1
      );
      const text = (response.text ?? '').trim();
      if (text) return text;
    } catch (err) {
      lastError = err;
      if (isNotFoundError(err) || isTransientDemandError(err)) {
        console.warn(`Audio transcription fallback from ${candidate.model}:`, getErrorText(err));
        continue;
      }
      throw err;
    }
  }

  if (lastError) throw lastError;
  return '';
}

async function parseEvaluationCommand(
  userText: string,
  todayDate: string,
  existingNames: string[],
  summaryContext: string,
  customCategories: CustomCategoryContext[] = []
) {
  const config = {
    systemInstruction: buildSystemInstruction(
      todayDate,
      existingNames,
      summaryContext,
      customCategories
    ),
    responseMimeType: 'application/json',
    responseSchema: EVALUATION_RESPONSE_SCHEMA,
  };

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let lastError: unknown;

  for (const model of modelsToTry) {
    try {
      const response = await runWithBackoff(
        () =>
          ai.models.generateContent({
            model,
            contents: userText,
            config,
          }),
        2
      );
      const rawText = (response.text ?? '{}').trim();
      return JSON.parse(rawText);
    } catch (err) {
      lastError = err;
      if (isTransientDemandError(err) || isNotFoundError(err)) {
        console.warn(`Evaluation parser fallback from ${model}:`, getErrorText(err));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

// Sliding-window in-memory rate limiter & daily AI budget guard (Checklist #11 & #14)
interface RateBucket {
  timestamps: number[];
}
const apiRateBuckets = new Map<string, RateBucket>();
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AUDIO_BASE64_LENGTH = 8 * 1024 * 1024; // ~6MB audio binary cap
const MAX_DAILY_AI_REQUESTS = (() => {
  const v = Number(process.env.MAX_DAILY_AI_REQUESTS ?? '2000');
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 2000;
})();

let dailyBudgetState = {
  day: new Date().toISOString().slice(0, 10),
  count: 0,
};

function checkAndIncrementDailyBudget(): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (dailyBudgetState.day !== today) {
    dailyBudgetState = { day: today, count: 0 };
  }
  if (dailyBudgetState.count >= MAX_DAILY_AI_REQUESTS) {
    return false;
  }
  dailyBudgetState.count += 1;
  return true;
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0])?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const key = `${req.baseUrl || req.path}:${clientIp}`;
    const now = Date.now();
    const bucket = apiRateBuckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

    if (bucket.timestamps.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - bucket.timestamps[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `تم تجاوز الحد المسموح من الطلبات مؤقتاً. يُرجى المحاولة بعد ${retryAfterSec} ثانية.`,
      });
      return;
    }

    bucket.timestamps.push(now);
    apiRateBuckets.set(key, bucket);

    // Periodic memory hygiene
    if (apiRateBuckets.size > 5000) {
      for (const [k, b] of apiRateBuckets.entries()) {
        if (b.timestamps.every((t) => now - t >= windowMs)) {
          apiRateBuckets.delete(k);
        }
      }
    }
    next();
  };
}

function logEvent(level: 'info' | 'warn' | 'error', payload: Record<string, unknown>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'giza-quality-assurance',
    ...payload,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline HTTP Security Headers (iframe-safe for AI Studio preview)
  app.use((req, res, next) => {
    const requestId = crypto.randomUUID();
    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');

    // Structured API Observability Logging & No-Store Protection for sensitive API responses
    if (req.path.startsWith('/api')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      const startedAt = Date.now();
      res.on('finish', () => {
        logEvent(res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info', {
          requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - startedAt,
        });
      });
    }
    next();
  });

  app.use(express.json({ limit: '12mb' }));

  // Strict Origin Allowlist CORS (Checklist #04 — zero wildcard *)
  const allowedOrigins = new Set<string>([
    'capacitor://localhost',
    'ionic://localhost',
    'https://localhost',
    'http://localhost',
    'http://localhost:3000',
    'http://localhost:5173',
    'https://anwaryousif800-jpg.github.io',
  ]);
  if (process.env.APP_URL) {
    allowedOrigins.add(process.env.APP_URL.replace(/\/+$/, ''));
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const origin of process.env.ALLOWED_ORIGINS.split(',')) {
      const trimmed = origin.trim().replace(/\/+$/, '');
      if (trimmed) allowedOrigins.add(trimmed);
    }
  }

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const isSameHostOrigin =
      Boolean(origin && host) &&
      (origin === `https://${host}` || origin === `http://${host}`);
    const isAllowedOrigin =
      !origin ||
      isSameHostOrigin ||
      allowedOrigins.has(origin) ||
      origin.startsWith('http://localhost:') ||
      origin.startsWith('https://localhost:');

    if (origin && isAllowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    } else if (origin && !isAllowedOrigin) {
      res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
      return;
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Apply general & AI-specific Rate Limits (Checklist #11)
  app.use('/api', createRateLimiter(80, 60_000));
  const aiRateLimiter = createRateLimiter(25, 60_000);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'giza-quality-assurance',
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // Voice dictation -> Transcription -> Structured Extraction -> Optional TTS (Verified Firebase Auth required)
  app.post('/api/assistant/voice', aiRateLimiter, requireSignedInUser, async (req: Request, res: Response) => {
    try {
      const {
        audioBase64,
        mimeType = 'audio/webm',
        todayDate = new Date().toISOString().slice(0, 10),
        existingNames = [],
        summaryContext = '',
        customCategories = [],
        speakReply = true,
        voiceProfile,
      } = req.body ?? {};

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'لم يتم استلام بيانات الصوت.' });
        return;
      }
      if (audioBase64.length > MAX_AUDIO_BASE64_LENGTH) {
        res.status(413).json({ error: 'حجم التسجيل الصوتي أكبر من الحد المسموح. يُرجى التسجيل لمدة أقصر.' });
        return;
      }
      const cleanMime =
        typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
      if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
        res.status(400).json({ error: 'صيغة الملف الصوتي غير مدعومة.' });
        return;
      }
      const safeMime = cleanMime;
      const safeTodayDate =
        typeof todayDate === 'string' && ISO_DATE_RE.test(todayDate)
          ? todayDate
          : new Date().toISOString().slice(0, 10);

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'خدمة الذكاء الاصطناعي غير مهيأة على الخادم حالياً.' });
        return;
      }
      if (!checkAndIncrementDailyBudget()) {
        res.status(429).json({
          error: 'تم الوصول إلى الحد اليومي المخصص لطلبات الذكاء الاصطناعي. يُرجى المحاولة غداً.',
        });
        return;
      }

      // Step 1: High-accuracy domain-guided Arabic audio transcription with retry & fallback
      const safeNames = Array.isArray(existingNames)
        ? existingNames.filter((n): n is string => typeof n === 'string').slice(0, 100)
        : [];
      const safeCustomCategories = sanitizeCustomCategories(customCategories);
      const transcript = await transcribeArabicAudio(audioBase64, safeMime, safeNames);

      if (!transcript) {
        res.status(422).json({
          error: 'لم يتم التعرف على كلام واضح في التسجيل الصوتي. يُرجى المحاولة مرة أخرى والتحدث بوضوح.',
        });
        return;
      }

      // Step 2: Structured extraction & assistant reasoning with retry & fallback
      const parsed = await parseEvaluationCommand(
        transcript,
        safeTodayDate,
        safeNames,
        typeof summaryContext === 'string' ? summaryContext.slice(0, 3000) : '',
        safeCustomCategories
      );

      // Step 3: Optional Arabic human voice reply
      const audioReplyBase64 = speakReply
        ? await generateArabicTts(parsed.assistantReply || '', 'assistant_friend', voiceProfile)
        : null;

      res.json({
        transcript,
        action: parsed.action,
        assistantReply: parsed.assistantReply,
        matchedNames: Array.isArray(parsed.matchedNames) ? parsed.matchedNames : [],
        evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
        audioReplyBase64,
      });
    } catch (error) {
      logEvent('error', {
        requestId: res.locals.requestId,
        route: '/api/assistant/voice',
        message: getErrorText(error).slice(0, 300),
      });
      const formatted = formatAssistantError(error, 'حدث خطأ أثناء معالجة الأمر الصوتي.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Natural language text command -> Structured Extraction -> Optional TTS (Verified Firebase Auth required)
  app.post('/api/assistant/text', aiRateLimiter, requireSignedInUser, async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'خدمة الذكاء الاصطناعي غير مهيأة على الخادم حالياً.' });
        return;
      }
      if (!checkAndIncrementDailyBudget()) {
        res.status(429).json({
          error: 'تم الوصول إلى الحد اليومي المخصص لطلبات الذكاء الاصطناعي. يُرجى المحاولة غداً.',
        });
        return;
      }

      const {
        text,
        todayDate = new Date().toISOString().slice(0, 10),
        existingNames = [],
        summaryContext = '',
        customCategories = [],
        speakReply = false,
        voiceProfile,
      } = req.body ?? {};

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'يُرجى كتابة التقييم أو الأمر أولاً.' });
        return;
      }

      const safeTodayDate =
        typeof todayDate === 'string' && ISO_DATE_RE.test(todayDate)
          ? todayDate
          : new Date().toISOString().slice(0, 10);
      const safeNames = Array.isArray(existingNames)
        ? existingNames.filter((n): n is string => typeof n === 'string').slice(0, 100)
        : [];
      const safeCustomCategories = sanitizeCustomCategories(customCategories);

      const parsed = await parseEvaluationCommand(
        text.trim().slice(0, 2000),
        safeTodayDate,
        safeNames,
        typeof summaryContext === 'string' ? summaryContext.slice(0, 3000) : '',
        safeCustomCategories
      );

      const audioReplyBase64 = speakReply
        ? await generateArabicTts(parsed.assistantReply || '', 'assistant_friend', voiceProfile)
        : null;

      res.json({
        transcript: text.trim().slice(0, 2000),
        action: parsed.action,
        assistantReply: parsed.assistantReply,
        matchedNames: Array.isArray(parsed.matchedNames) ? parsed.matchedNames : [],
        evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
        audioReplyBase64,
      });
    } catch (error) {
      logEvent('error', {
        requestId: res.locals.requestId,
        route: '/api/assistant/text',
        message: getErrorText(error).slice(0, 300),
      });
      const formatted = formatAssistantError(error, 'حدث خطأ أثناء تحليل التقييم.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Document import (PDF / Word / Excel / CSV / TXT) -> Structured Extraction (Verified Firebase Auth required)
  app.post('/api/assistant/document', aiRateLimiter, requireSignedInUser, async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'خدمة الذكاء الاصطناعي غير مهيأة على الخادم حالياً.' });
        return;
      }
      if (!checkAndIncrementDailyBudget()) {
        res.status(429).json({
          error: 'تم الوصول إلى الحد اليومي المخصص لطلبات الذكاء الاصطناعي. يُرجى المحاولة غداً.',
        });
        return;
      }

      const {
        fileName = 'report',
        fileKind = 'txt',
        pdfBase64,
        extractedText,
        todayDate = new Date().toISOString().slice(0, 10),
        existingNames = [],
        customCategories = [],
        speakReply = false,
        voiceProfile,
      } = req.body ?? {};

      const allowedKinds = new Set(['pdf', 'docx', 'xlsx', 'csv', 'txt']);
      if (typeof fileKind !== 'string' || !allowedKinds.has(fileKind)) {
        res.status(400).json({ error: 'صيغة الملف غير مدعومة.' });
        return;
      }

      const safeFileName =
        typeof fileName === 'string' && fileName.trim()
          ? fileName.trim().slice(0, 140)
          : `report.${fileKind}`;

      const safeTodayDate =
        typeof todayDate === 'string' && ISO_DATE_RE.test(todayDate)
          ? todayDate
          : new Date().toISOString().slice(0, 10);

      const safeNames = Array.isArray(existingNames)
        ? existingNames.filter((n): n is string => typeof n === 'string').slice(0, 100)
        : [];
      const safeCustomCategories = sanitizeCustomCategories(customCategories);

      if (fileKind === 'pdf') {
        if (typeof pdfBase64 !== 'string' || pdfBase64.length < 32) {
          res.status(400).json({ error: 'لم يتم استلام محتوى ملف PDF بشكل صحيح.' });
          return;
        }
        if (pdfBase64.length > 8_800_000) {
          res.status(413).json({ error: 'حجم ملف PDF يتجاوز الحد المسموح (6 ميجابايت).' });
          return;
        }
        const headerBytes = Buffer.from(pdfBase64.slice(0, 16), 'base64').toString('ascii');
        if (!headerBytes.startsWith('%PDF-')) {
          res.status(400).json({ error: 'الملف المرفوع ليس ملف PDF صالحاً.' });
          return;
        }
      } else {
        if (typeof extractedText !== 'string' || !extractedText.trim()) {
          res.status(400).json({ error: 'لم يتم العثور على نص مقروء داخل الملف.' });
          return;
        }
      }

      const parsed = await parseDocumentEvaluations({
        fileName: safeFileName,
        fileKind: fileKind as 'pdf' | 'docx' | 'xlsx' | 'csv' | 'txt',
        pdfBase64: fileKind === 'pdf' ? pdfBase64 : undefined,
        extractedText: fileKind !== 'pdf' ? String(extractedText).slice(0, 58000) : undefined,
        todayDate: safeTodayDate,
        existingNames: safeNames,
        customCategories: safeCustomCategories,
      });

      const evaluations = Array.isArray(parsed.evaluations) ? parsed.evaluations.slice(0, 50) : [];
      const assistantReply =
        typeof parsed.assistantReply === 'string' && parsed.assistantReply.trim()
          ? parsed.assistantReply.trim()
          : evaluations.length > 0
            ? `تمت قراءة ملف «${safeFileName}» واستخراج ${evaluations.length} تقييم جاهز للمراجعة والاعتماد.`
            : `لم يتم العثور على تقييمات واضحة داخل ملف «${safeFileName}».`;

      const audioReplyBase64 = speakReply
        ? await generateArabicTts(assistantReply, 'assistant_friend', voiceProfile)
        : null;

      res.json({
        transcript: `استيراد ملف: ${safeFileName}`,
        action: evaluations.length > 0 ? 'create_evaluations' : 'clarify',
        assistantReply,
        matchedNames: [],
        evaluations,
        audioReplyBase64,
      });
    } catch (error) {
      logEvent('error', {
        requestId: res.locals.requestId,
        route: '/api/assistant/document',
        message: getErrorText(error).slice(0, 300),
      });
      const formatted = formatAssistantError(error, 'حدث خطأ أثناء قراءة وتحليل الملف.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // On-demand Arabic Text-to-Speech replay (Verified Firebase Auth required)
  app.post('/api/assistant/tts', aiRateLimiter, requireSignedInUser, async (req: Request, res: Response) => {
    try {
      if (!checkAndIncrementDailyBudget()) {
        res.status(429).json({
          error: 'تم الوصول إلى الحد اليومي المخصص لطلبات الذكاء الاصطناعي. يُرجى المحاولة غداً.',
        });
        return;
      }
      const { text, persona, voiceProfile } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'النص مطلوب للتشغيل الصوتي.' });
        return;
      }
      const safePersona = persona === 'survey_friend' ? 'survey_friend' : 'assistant_friend';
      const audioBase64 = await generateArabicTts(
        text.trim().slice(0, 520),
        safePersona,
        voiceProfile
      );
      if (!audioBase64) {
        res.status(500).json({ error: 'تعذر توليد الصوت حالياً.' });
        return;
      }
      res.json({ audioBase64 });
    } catch (error) {
      logEvent('error', {
        requestId: res.locals.requestId,
        route: '/api/assistant/tts',
        message: getErrorText(error).slice(0, 300),
      });
      res.status(500).json({ error: 'تعذر توليد الصوت حالياً.' });
    }
  });

  // Admin-Only check whether closed-app FCM push service account is configured
  app.get('/api/admin/push-status', aiRateLimiter, async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedAdmin = await verifyAdminFirebaseIdToken(idToken);
    if (!verifiedAdmin) {
      res.status(403).json({ error: 'هذه الصلاحية مخصصة لمسؤول النظام فقط.' });
      return;
    }
    res.json({
      fcmConfigured: Boolean((process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim()),
    });
  });

  // Admin-Only Broadcast Push Notification (server-verified Firebase ID Token -> FCM HTTP v1)
  app.post('/api/admin/broadcast-push', aiRateLimiter, async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verifiedAdmin = await verifyAdminFirebaseIdToken(idToken);
      if (!verifiedAdmin) {
        res.status(403).json({ error: 'هذه الصلاحية مخصصة لمسؤول النظام فقط.' });
        return;
      }

      const { title, body, priority = 'normal', announcementId = '' } = req.body ?? {};
      const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 120) : '';
      const cleanBody = typeof body === 'string' ? body.trim().slice(0, 600) : '';
      const cleanPriority = priority === 'urgent' ? 'urgent' : 'normal';
      const cleanId =
        typeof announcementId === 'string' ? announcementId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';

      if (cleanTitle.length < 2 || cleanBody.length < 2) {
        res.status(400).json({ error: 'يُرجى إدخال عنوان ومحتوى الرسالة بشكل صحيح.' });
        return;
      }

      const result = await sendAdminBroadcastFcmPush(cleanTitle, cleanBody, cleanPriority, cleanId);
      res.json({ ok: true, pushed: result.pushSent, ...result });
    } catch (error) {
      logEvent('error', {
        requestId: res.locals.requestId,
        route: '/api/admin/broadcast-push',
        message: getErrorText(error).slice(0, 300),
      });
      res.status(500).json({ error: 'تم حفظ الإشعار في التطبيق، وتعذر إرسال دفع FCM حالياً.' });
    }
  });

  // Safe Global Error Handler (Checklist #10 — never expose stack traces or raw internals to clients)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    logEvent('error', {
      requestId: res.locals.requestId,
      route: req.path,
      message: getErrorText(err).slice(0, 300),
    });
    if (res.headersSent) return;
    res.status(400).json({
      error: 'تعذر معالجة الطلب. يُرجى التحقق من البيانات والمحاولة مرة أخرى.',
    });
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    if (process.env.DISABLE_HMR === 'true') {
      app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) {
            next();
            return;
          }
          const patched = transformed.code
            .replace(
              /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
              '/* HMR WebSocket disabled via DISABLE_HMR=true */'
            )
            .replace(
              /else throw new SendBeforeConnectError\([^)]*\);/g,
              'else return;'
            );
          res.type('application/javascript; charset=utf-8').send(patched);
        } catch {
          next();
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Giza Quality Assurance Portal running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
