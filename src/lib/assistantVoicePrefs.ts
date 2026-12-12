export type AssistantVoiceProfileId = 'warm_male' | 'warm_female' | 'clear_female' | 'calm_male';

export interface AssistantVoiceProfile {
  id: AssistantVoiceProfileId;
  name: string;
  label: string;
  gender: 'male' | 'female';
  geminiVoiceName: 'Charon' | 'Zephyr' | 'Kore' | 'Fenrir';
  sampleText: string;
}

export interface AssistantVoicePreferences {
  voiceProfile: AssistantVoiceProfileId;
  speechRate: number;
}

export const ASSISTANT_VOICE_PROFILES: readonly AssistantVoiceProfile[] = [
  {
    id: 'warm_male',
    name: 'أحمد',
    label: 'رجالي دافئ وطبيعي',
    gender: 'male',
    geminiVoiceName: 'Charon',
    sampleText: 'أهلاً بيك يا فندم، أنا جاهز أساعدك دلوقتي في تسجيل التقييمات أو استخراج أي تقرير تحبه.',
  },
  {
    id: 'warm_female',
    name: 'نور',
    label: 'نسائي ناعم وطبيعي',
    gender: 'female',
    geminiVoiceName: 'Zephyr',
    sampleText: 'أهلاً بحضرتك، صوتي دلوقتي طبيعي وواضح وجاهزة أساعدك في كل تقييمات وحدة الجودة.',
  },
  {
    id: 'clear_female',
    name: 'سارة',
    label: 'نسائي واضح وهادئ',
    gender: 'female',
    geminiVoiceName: 'Kore',
    sampleText: 'مرحباً بك في وحدة ضمان الجودة، يمكنك التحدث معي مباشرةً لتسجيل التقييم أو البحث عن أي تقرير.',
  },
  {
    id: 'calm_male',
    name: 'كريم',
    label: 'رجالي هادئ ورزين',
    gender: 'male',
    geminiVoiceName: 'Fenrir',
    sampleText: 'أهلاً بك، كل بيانات وحدة الجودة جاهزة معاك، قولّي التقييم اللي حابب نسجله النهارده.',
  },
] as const;

export const DEFAULT_ASSISTANT_VOICE_PREFS: AssistantVoicePreferences = {
  voiceProfile: 'warm_male',
  speechRate: 0.98,
};

const STORAGE_KEY = 'giza_assistant_human_voice_v1';

const VALID_PROFILE_IDS = new Set<AssistantVoiceProfileId>(
  ASSISTANT_VOICE_PROFILES.map((p) => p.id)
);

export function sanitizeAssistantVoiceProfileId(raw: unknown): AssistantVoiceProfileId {
  if (typeof raw === 'string' && VALID_PROFILE_IDS.has(raw as AssistantVoiceProfileId)) {
    return raw as AssistantVoiceProfileId;
  }
  return DEFAULT_ASSISTANT_VOICE_PREFS.voiceProfile;
}

export function sanitizeAssistantVoicePrefs(raw: unknown): AssistantVoicePreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ASSISTANT_VOICE_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const voiceProfile = sanitizeAssistantVoiceProfileId(obj.voiceProfile);
  const rawRate = Number(obj.speechRate);
  const speechRate = Number.isFinite(rawRate)
    ? Math.round(Math.min(1.15, Math.max(0.85, rawRate)) * 100) / 100
    : DEFAULT_ASSISTANT_VOICE_PREFS.speechRate;
  return { voiceProfile, speechRate };
}

export function getAssistantVoiceProfile(id?: AssistantVoiceProfileId): AssistantVoiceProfile {
  const safeId = sanitizeAssistantVoiceProfileId(id);
  return (
    ASSISTANT_VOICE_PROFILES.find((p) => p.id === safeId) ?? ASSISTANT_VOICE_PROFILES[0]
  );
}

export function loadAssistantVoicePrefs(): AssistantVoicePreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_ASSISTANT_VOICE_PREFS };
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULT_ASSISTANT_VOICE_PREFS };
    return sanitizeAssistantVoicePrefs(JSON.parse(stored));
  } catch {
    return { ...DEFAULT_ASSISTANT_VOICE_PREFS };
  }
}

export function saveAssistantVoicePrefs(
  prefs: Partial<AssistantVoicePreferences>
): AssistantVoicePreferences {
  const current = loadAssistantVoicePrefs();
  const next = sanitizeAssistantVoicePrefs({ ...current, ...prefs });
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('giza-assistant-voice-changed', { detail: next }));
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

/**
 * Cleans markdown symbols and formats numbers/percentages into natural spoken Arabic
 * so neither neural TTS nor on-device voices read punctuation or robotic tokens aloud.
 */
export function normalizeArabicForHumanSpeech(rawText: string): string {
  return rawText
    .replace(/[*_`#~|<>]/g, ' ')
    .replace(/([0-9]+(?:\.[0-9]+)?)\s*%/g, '$1 في المية')
    .replace(/\s*[•·—–]\s*/g, '، ')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Decodes base64 WAV audio into a Blob Object URL for fast, reliable playback
 * inside Android System WebView (avoids large data: URI stalls on mobile devices).
 */
export function createWavPlaybackUrl(base64Audio: string): { url: string; isObjectUrl: boolean } {
  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.atob === 'function' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      const binary = window.atob(base64Audio);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/wav' });
      return { url: URL.createObjectURL(blob), isObjectUrl: true };
    }
  } catch {
    // Fall back to standard data URI
  }
  return { url: `data:audio/wav;base64,${base64Audio}`, isObjectUrl: false };
}

export function revokeWavPlaybackUrl(url: string | null | undefined): void {
  if (!url || !url.startsWith('blob:')) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // ignore cleanup errors
  }
}
