import {
  getAssistantVoiceProfile,
  loadAssistantVoicePrefs,
  normalizeArabicForHumanSpeech,
  type AssistantVoiceProfileId,
} from './assistantVoicePrefs';

interface GizaNativeToolsBridge {
  isAvailable?: () => boolean;
  saveFileBase64?: (fileName: string, mimeType: string, base64Data: string) => string;
  printHtmlAsPdf?: (htmlContent: string, jobName: string) => void;
  speakArabic?: (text: string) => void;
  speakArabicWithProfile?: (text: string, profileId: string, speechRate: number) => void;
  stopSpeaking?: () => void;
}

function getNativeToolsBridge(): GizaNativeToolsBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { GizaNativeTools?: GizaNativeToolsBridge }).GizaNativeTools;
  return bridge ?? null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return arrayBufferToBase64(buffer);
}

/**
 * Cross-platform file downloader that works reliably on:
 * - Android Capacitor APK (writes directly to MediaStore Downloads/GizaQuality + opens chooser)
 * - Windows Desktop PWA / Electron / Desktop & Mobile Web browsers (deferred URL revoke)
 */
export async function saveExportFile(
  blob: Blob,
  filename: string,
  fallbackMime = 'application/octet-stream'
): Promise<{ ok: boolean; savedNative: boolean }> {
  const mime = blob.type || fallbackMime;
  const nativeBridge = getNativeToolsBridge();

  if (nativeBridge && typeof nativeBridge.saveFileBase64 === 'function') {
    try {
      const base64 = await blobToBase64(blob);
      const rawRes = nativeBridge.saveFileBase64(filename, mime, base64);
      try {
        const parsed = JSON.parse(rawRes) as { ok?: boolean };
        if (parsed.ok) {
          return { ok: true, savedNative: true };
        }
      } catch {
        return { ok: true, savedNative: true };
      }
    } catch {
      // Fall through to browser download fallback
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    // Keep anchor & blob URL alive long enough for Chromium / Edge / Electron download manager
    window.setTimeout(() => {
      try {
        document.body.removeChild(link);
      } catch {
        // ignore if already removed
      }
      URL.revokeObjectURL(url);
    }, 10_000);
    return { ok: true, savedNative: false };
  } catch {
    return { ok: false, savedNative: false };
  }
}

/**
 * Prints an HTML report or exports it as PDF across Android APK (native Android PrintManager)
 * and Windows / Desktop / Web browsers (isolated hidden print iframe).
 */
export function printHtmlDocument(html: string, jobName: string): boolean {
  const safeHtml = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');

  const nativeBridge = getNativeToolsBridge();
  if (nativeBridge && typeof nativeBridge.printHtmlAsPdf === 'function') {
    try {
      nativeBridge.printHtmlAsPdf(safeHtml, jobName);
      return true;
    } catch {
      // Fall through to iframe print fallback
    }
  }

  try {
    const existingFrame = document.getElementById('giza-print-iframe');
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'giza-print-iframe';
    iframe.setAttribute('sandbox', 'allow-modals allow-same-origin');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const frameWin = iframe.contentWindow;
    const frameDoc = frameWin?.document;
    if (frameDoc && frameWin) {
      let printed = false;
      const runPrint = () => {
        if (printed) return;
        printed = true;
        try {
          frameWin.focus();
          frameWin.print();
        } catch {
          window.print();
        }
      };

      iframe.onload = () => window.setTimeout(runPrint, 180);
      frameDoc.open();
      frameDoc.write(safeHtml);
      frameDoc.close();
      // Fallback timer if onload already fired synchronously
      window.setTimeout(runPrint, 450);
      return true;
    }

    window.print();
    return true;
  } catch {
    try {
      window.print();
      return true;
    } catch {
      return false;
    }
  }
}

let activeNativeSpeechTimer: number | null = null;

export function stopDeviceSpeech(): void {
  if (activeNativeSpeechTimer !== null) {
    window.clearTimeout(activeNativeSpeechTimer);
    activeNativeSpeechTimer = null;
  }

  if (activeNativeEndListener && typeof window !== 'undefined') {
    window.removeEventListener('giza-native-tts-ended', activeNativeEndListener);
    activeNativeEndListener = null;
  }

  const nativeBridge = getNativeToolsBridge();
  if (nativeBridge && typeof nativeBridge.stopSpeaking === 'function') {
    try {
      nativeBridge.stopSpeaking();
    } catch {
      // ignore native stop error
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore web TTS cancel error
    }
  }
}

let activeNativeEndListener: (() => void) | null = null;

function scoreArabicVoice(voice: SpeechSynthesisVoice, desiredGender: 'male' | 'female'): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  // Strongly prefer Neural / Online / Natural human voices (Microsoft Natural, Google Neural, Apple Enhanced)
  if (/(natural|neural|wavenet|online|enhanced|premium)/i.test(name)) score += 120;
  if (/google/i.test(name)) score += 55;
  if (!voice.localService) score += 40; // Cloud neural voices sound dramatically more human than local SAPI5

  // Prefer Egyptian Arabic, then Saudi/Levantine/Modern Standard
  if (lang.startsWith('ar-eg')) score += 45;
  else if (lang.startsWith('ar-sa') || lang.startsWith('ar-jo') || lang.startsWith('ar-ae')) score += 20;

  // Match requested male/female human persona
  const isMaleHint = /(shakir|hamed|tarik|maged|bassel|omar|jamal|fahed|laith|male|ard|arc)/i.test(name);
  const isFemaleHint = /(salma|zariyah|laila|mariam|amina|fatima|rana|hana|female|arz|are)/i.test(name);
  if (desiredGender === 'male') {
    if (isMaleHint) score += 40;
    else if (isFemaleHint) score -= 20;
  } else {
    if (isFemaleHint) score += 40;
    else if (isMaleHint) score -= 20;
  }

  // Heavily penalize legacy robotic desktop/offline synthesizers
  if (/(naayf|hoda|espeak|compact|eloquence|festival|mbrola)/i.test(name)) {
    score -= 90;
  }

  return score;
}

function pickBestArabicVoice(
  voices: SpeechSynthesisVoice[],
  profileId?: AssistantVoiceProfileId
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const arabicVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ar'));
  if (!arabicVoices.length) return null;

  const profile = getAssistantVoiceProfile(profileId);
  return [...arabicVoices].sort(
    (a, b) => scoreArabicVoice(b, profile.gender) - scoreArabicVoice(a, profile.gender)
  )[0];
}

/**
 * Speaks Arabic text aloud on Android APK (native Android Google Neural TextToSpeech)
 * and on Windows/Web/Electron (Web SpeechSynthesis prioritizing Natural Online neural voices).
 */
export function speakArabicOnDevice(
  text: string,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
    voiceProfile?: AssistantVoiceProfileId;
  }
): boolean {
  const cleanText = normalizeArabicForHumanSpeech(text);
  if (!cleanText) return false;

  stopDeviceSpeech();

  const savedPrefs = loadAssistantVoicePrefs();
  const profileId = callbacks?.voiceProfile ?? savedPrefs.voiceProfile;
  const profile = getAssistantVoiceProfile(profileId);
  const speechRate = savedPrefs.speechRate;

  // 1. Android APK Native Human-Neural TextToSpeech (prefers Google neural ar-EG / ar-XA voices)
  const nativeBridge = getNativeToolsBridge();
  if (
    nativeBridge &&
    (typeof nativeBridge.speakArabicWithProfile === 'function' ||
      typeof nativeBridge.speakArabic === 'function')
  ) {
    try {
      callbacks?.onStart?.();
      let finished = false;
      const finishOnce = () => {
        if (finished) return;
        finished = true;
        if (activeNativeSpeechTimer !== null) {
          window.clearTimeout(activeNativeSpeechTimer);
          activeNativeSpeechTimer = null;
        }
        if (activeNativeEndListener) {
          window.removeEventListener('giza-native-tts-ended', activeNativeEndListener);
          activeNativeEndListener = null;
        }
        callbacks?.onEnd?.();
      };

      activeNativeEndListener = finishOnce;
      window.addEventListener('giza-native-tts-ended', finishOnce);

      if (typeof nativeBridge.speakArabicWithProfile === 'function') {
        nativeBridge.speakArabicWithProfile(cleanText, profileId, speechRate);
      } else {
        nativeBridge.speakArabic?.(cleanText);
      }

      // Safety fallback timer in case native UtteranceProgressListener does not fire on older ROMs
      const estimatedMs = Math.max(3200, Math.min(35_000, Math.round(cleanText.length * 95) + 1200));
      activeNativeSpeechTimer = window.setTimeout(finishOnce, estimatedMs);
      return true;
    } catch {
      // Fall through to Web Speech API
    }
  }

  // 2. Desktop Windows / Web / Electron SpeechSynthesis (prioritizes Microsoft/Google Natural Online voices)
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onError?.();
    return false;
  }

  const synth = window.speechSynthesis;

  const startUtterance = () => {
    try {
      synth.cancel();
      synth.resume();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const bestVoice = pickBestArabicVoice(synth.getVoices(), profileId);
      if (bestVoice) {
        utterance.voice = bestVoice;
        utterance.lang = bestVoice.lang;
      } else {
        utterance.lang = 'ar-EG';
      }
      // Natural human cadence tuned by voice persona
      utterance.rate = speechRate;
      utterance.pitch = profile.gender === 'female' ? 1.02 : 0.96;
      utterance.volume = 1.0;
      utterance.onstart = () => callbacks?.onStart?.();
      utterance.onend = () => callbacks?.onEnd?.();
      utterance.onerror = () => callbacks?.onError?.();
      callbacks?.onStart?.();
      synth.speak(utterance);
    } catch {
      callbacks?.onError?.();
    }
  };

  // Chromium browsers often load voices asynchronously on first use
  const existingVoices = synth.getVoices();
  if (existingVoices.length > 0) {
    startUtterance();
    return true;
  }

  let started = false;
  const runOnce = () => {
    if (started) return;
    started = true;
    synth.removeEventListener?.('voiceschanged', runOnce);
    startUtterance();
  };
  synth.addEventListener?.('voiceschanged', runOnce);
  window.setTimeout(runOnce, 300);
  return true;
}
