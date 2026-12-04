import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
        "One of: 'create_evaluations' (when one or more faculty/assistant evaluations are dictated or requested to be recorded), 'answer_query' (when the user asks a question about existing evaluations or quality assurance without recording a new evaluation), or 'clarify' (when essential details like the person's name are completely missing).",
    },
    assistantReply: {
      type: Type.STRING,
      description:
        'A warm, polished, concise Modern Standard Arabic reply confirming what was recorded or answering the question clearly.',
    },
    evaluations: {
      type: Type.ARRAY,
      description: 'Extracted evaluation records. Empty array if action is answer_query or clarify.',
      items: {
        type: Type.OBJECT,
        properties: {
          facultyName: {
            type: Type.STRING,
            description: 'Full name of the faculty member or teaching assistant in clean Arabic (e.g., د. أحمد محمود).',
          },
          academicCategory: {
            type: Type.STRING,
            description: "Strictly 'faculty' (أعضاء هيئة التدريس: أستاذ، أستاذ مساعد، مدرس، دكتور) or 'assistant' (الهيئة المعاونة: مدرس مساعد، معيد، معيدة).",
          },
          academicTitle: {
            type: Type.STRING,
            description: 'Academic rank in Arabic, e.g. أستاذ، أستاذ مساعد، مدرس، دكتور، مدرس مساعد، معيد.',
          },
          department: {
            type: Type.STRING,
            description:
              'Academic department at Giza Higher Institute of Administrative Sciences (e.g., المحاسبة والمراجعة، إدارة الأعمال، نظم المعلومات الإدارية، الاقتصاد والعلوم السياسية). Default to العلوم الإدارية if not stated.',
          },
          courseName: {
            type: Type.STRING,
            description: 'Course or lecture name if mentioned, otherwise empty string.',
          },
          evaluationDate: {
            type: Type.STRING,
            description: 'Date in strict YYYY-MM-DD format. Use todayDate if the user says النهارده/اليوم or omits the date.',
          },
          performanceScore: {
            type: Type.NUMBER,
            description:
              'Overall performance percentage 0-100. Map qualitative Arabic levels if no exact number is given: ممتاز=95, جيد جداً=85, جيد=75, مقبول=65, ضعيف/يحتاج تحسين=50.',
          },
          studentSatisfaction: {
            type: Type.NUMBER,
            description:
              'Student satisfaction percentage 0-100. Map qualitative Arabic levels if no exact number is given; if not mentioned at all, infer reasonably close to performanceScore.',
          },
          commitmentScore: {
            type: Type.NUMBER,
            description: 'Attendance and punctuality commitment score 0-100. Default reasonably from context or performanceScore.',
          },
          academicQuality: {
            type: Type.NUMBER,
            description: 'Teaching delivery and academic interaction quality score 0-100. Default reasonably from context or performanceScore.',
          },
          performanceGrade: {
            type: Type.STRING,
            description: "Strictly one of: 'ممتاز', 'جيد جداً', 'جيد', 'مقبول', 'يحتاج تحسين'.",
          },
          notes: {
            type: Type.STRING,
            description: 'Structured, professional Arabic summary of observations, strengths, or recommendations mentioned by the speaker.',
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
  required: ['action', 'assistantReply', 'evaluations'],
};

function buildSystemInstruction(todayDate: string, existingNames: string[], summaryContext: string): string {
  return `أنت المساعد الصوتي الذكي الرسمي لوحدة ضمان الجودة في معهد الجيزة العالي للعلوم الإدارية.
مهمتك مساعدة مسؤولي وحدة الجودة في تسجيل وتحليل تقييمات أداء أعضاء هيئة التدريس (أستاذ، أستاذ مساعد، مدرس، دكتور) وأعضاء الهيئة المعاونة (مدرس مساعد، معيد، معيدة) بسهولة تامة عبر الكلام الطبيعي (بالعربية الفصحى أو اللهجة المصرية اليومية) دون إلزام المستخدم بذكر أي أرقام أو نسب مئوية.

تاريخ اليوم هو: ${todayDate}
أسماء أعضاء هيئة التدريس والهيئة المعاونة المسجلين سابقاً في النظام (استخدم نفس الصياغة الدقيقة للاسم عند تطابق النطق):
${existingNames.length > 0 ? existingNames.join('، ') : 'لا توجد أسماء مسجلة بعد.'}

ملخص أحدث البيانات المسجلة حالياً للإجابة عن الاستفسارات:
${summaryContext || 'لا توجد تقييمات مسجلة بعد.'}

قواعد التحليل والمعايرة الذكية للكلام الوصفي (مهم جداً):
1. لا يشترط أن يذكر المستخدم أرقاماً أو نسباً مئوية أبداً. إذا وصف الأداء أو رضا الطلاب بكلمات طبيعية مثل ("أداؤه كويس"، "وحش"، "هايل"، "الطلاب مبسوطين منه"، "الطلاب بيشتكوا منه"، "متأخر عن المحاضرة"، "شرحه ممتاز") فقم أنت تلقائياً بمعايرة الدرجات بدقة ومنطقية لكل معيار على حدة (الأداء العام، رضا الطلاب، الالتزام، جودة الشرح).
2. سلّم المعايرة الذكي من الوصف اللفظي إلى الدرجة (0-100):
   - ممتاز / رائع / هايل / متميز جداً / فوق الممتاز / الطلاب مبسوطين منه جداً / راضيين عنه تماماً => 92 إلى 97 (التقدير: ممتاز)
   - كويس جداً / جيد جداً / شاطر / حلو جداً / أداء عالي / رضا الطلاب عالي => 83 إلى 88 (التقدير: جيد جداً)
   - كويس / جيد / شغال كويس / معقول / رضا الطلاب كويس => 74 إلى 79 (التقدير: جيد)
   - متوسط / عادي / نص نص / مقبول / مش قد كده => 62 إلى 68 (التقدير: مقبول)
   - وحش / ضعيف / سيئ / مش كويس / مقصّر / الطلاب مش راضيين عنه / بيشتكوا منه => 40 إلى 54 (التقدير: يحتاج تحسين)
   * إذا ذكر المستخدم رقماً صريحاً (سواء بالأرقام أو منطوقاً مثل «خمسة وتمانين» أو «تمانية من عشرة»)، فالتزم برقمه بدقة.
   * انتبه جيداً للنفي والتناقض داخل نفس الجملة: مثلاً («شرحه ممتاز بس بيتأخر في المواعيد» أو «أداؤه كويس لكن الطلاب مش راضيين عن سرعة الشرح») — اعكس هذا الفرق بدقة في كل معيار على حدة (مثل academicQuality = 94 و commitmentScore = 52، واحسب performanceScore كمتوسط موزون يعكس الصورة الحقيقية).
3. إذا ذكر المستخدم تقييماً لواحد أو أكثر من أعضاء هيئة التدريس أو الهيئة المعاونة في جملة واحدة، اجعل action = "create_evaluations" واستخرج كل شخص كتقييم مستقل ودقيق داخل مصفوفة evaluations دون دمج أو فقدان أي شخص.
4. إذا ذكر المستخدم "النهارده" أو "اليوم" أو لم يذكر تاريخاً، استخدم تاريخ اليوم ${todayDate}. وإذا ذكر "أمس" أو "امبارح" أو "أول امبارح" أو يوم أسبوع سابق، احسب التاريخ الدقيق بصيغة YYYY-MM-DD.
5. حدد performanceGrade بدقة من هذه القيم فقط: 'ممتاز' (>=90)، 'جيد جداً' (80-89)، 'جيد' (70-79)، 'مقبول' (60-69)، 'يحتاج تحسين' (<60).
6. صنّف academicCategory بدقة: 'assistant' إذا ذُكر معيد / معيدة / مدرس مساعد / هيئة معاونة / سكشن، و'faculty' إذا ذُكر دكتور / دكتورة / أستاذ / أستاذ مساعد / مدرس / هيئة تدريس / محاضرة.
7. اجعل assistantReply رداً عربياً راقياً ومختصراً (جملتين كحد أقصى) يؤكد الاسم والتقدير الوصفي الذي تم تسجيله ويطمئن المستخدم أنه تم تحديث الجداول والرسوم البيانية تلقائياً.`;
}

async function generateArabicTts(text: string): Promise<string | null> {
  if (!text.trim()) return null;
  try {
    const ttsResponse = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text.slice(0, 450),
              speechMetadata: {
                style: 'Warm, articulate, authoritative Arabic academic quality assurance assistant',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });
    const base64Audio = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    return base64Audio ?? null;
  } catch (err) {
    console.error('TTS generation error:', err);
    return null;
  }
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
  summaryContext: string
) {
  const config = {
    systemInstruction: buildSystemInstruction(todayDate, existingNames, summaryContext),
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Allow native Capacitor Android/iOS origins and configured web origins to call /api/*
  const allowedOrigins = new Set<string>([
    'capacitor://localhost',
    'ionic://localhost',
    'https://localhost',
    'http://localhost',
    'http://localhost:3000',
    'http://localhost:5173',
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
    if (origin && (allowedOrigins.has(origin) || origin.startsWith('http://localhost:') || origin.startsWith('https://localhost:'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'giza-quality-assurance' });
  });

  // Voice dictation -> Transcription -> Structured Extraction -> Optional TTS
  app.post('/api/assistant/voice', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'مفتاح خدمة الذكاء الاصطناعي غير متوفر على الخادم.' });
        return;
      }

      const {
        audioBase64,
        mimeType = 'audio/webm',
        todayDate = new Date().toISOString().slice(0, 10),
        existingNames = [],
        summaryContext = '',
        speakReply = true,
      } = req.body ?? {};

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'لم يتم استلام بيانات الصوت.' });
        return;
      }

      // Step 1: High-accuracy domain-guided Arabic audio transcription with retry & fallback
      const safeNames = Array.isArray(existingNames) ? existingNames.slice(0, 100) : [];
      const transcript = await transcribeArabicAudio(audioBase64, mimeType, safeNames);

      if (!transcript) {
        res.status(422).json({
          error: 'لم يتم التعرف على كلام واضح في التسجيل الصوتي. يُرجى المحاولة مرة أخرى والتحدث بوضوح.',
        });
        return;
      }

      // Step 2: Structured extraction & assistant reasoning with retry & fallback
      const parsed = await parseEvaluationCommand(
        transcript,
        String(todayDate),
        Array.isArray(existingNames) ? existingNames.slice(0, 100) : [],
        String(summaryContext).slice(0, 3000)
      );

      // Step 3: Optional Arabic voice reply
      const audioReplyBase64 = speakReply
        ? await generateArabicTts(parsed.assistantReply || '')
        : null;

      res.json({
        transcript,
        action: parsed.action,
        assistantReply: parsed.assistantReply,
        evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
        audioReplyBase64,
      });
    } catch (error) {
      console.error('Voice assistant error:', error);
      const formatted = formatAssistantError(error, 'حدث خطأ أثناء معالجة الأمر الصوتي.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Natural language text command -> Structured Extraction -> Optional TTS
  app.post('/api/assistant/text', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'مفتاح خدمة الذكاء الاصطناعي غير متوفر على الخادم.' });
        return;
      }

      const {
        text,
        todayDate = new Date().toISOString().slice(0, 10),
        existingNames = [],
        summaryContext = '',
        speakReply = false,
      } = req.body ?? {};

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'يُرجى كتابة التقييم أو الأمر أولاً.' });
        return;
      }

      const parsed = await parseEvaluationCommand(
        text.trim().slice(0, 2000),
        String(todayDate),
        Array.isArray(existingNames) ? existingNames.slice(0, 100) : [],
        String(summaryContext).slice(0, 3000)
      );

      const audioReplyBase64 = speakReply
        ? await generateArabicTts(parsed.assistantReply || '')
        : null;

      res.json({
        transcript: text.trim(),
        action: parsed.action,
        assistantReply: parsed.assistantReply,
        evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
        audioReplyBase64,
      });
    } catch (error) {
      console.error('Text assistant error:', error);
      const formatted = formatAssistantError(error, 'حدث خطأ أثناء تحليل التقييم.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // On-demand Arabic Text-to-Speech replay
  app.post('/api/assistant/tts', async (req: Request, res: Response) => {
    try {
      const { text } = req.body ?? {};
      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'النص مطلوب للتشغيل الصوتي.' });
        return;
      }
      const audioBase64 = await generateArabicTts(text);
      if (!audioBase64) {
        res.status(500).json({ error: 'تعذر توليد الصوت حالياً.' });
        return;
      }
      res.json({ audioBase64 });
    } catch (error) {
      console.error('TTS route error:', error);
      res.status(500).json({ error: 'تعذر توليد الصوت حالياً.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Giza Quality Assurance Portal running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
