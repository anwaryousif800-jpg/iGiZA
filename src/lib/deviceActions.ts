interface GizaNativeToolsBridge {
  isAvailable?: () => boolean;
  saveFileBase64?: (fileName: string, mimeType: string, base64Data: string) => string;
  printHtmlAsPdf?: (htmlContent: string, jobName: string) => void;
  speakArabic?: (text: string) => void;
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

function pickBestArabicVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const arabicVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ar'));
  if (!arabicVoices.length) return null;

  // Strongly prefer neural / natural Egyptian Arabic voices (e.g. Microsoft Shakir/Salma Natural, Google Arabic)
  return (
    arabicVoices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('ar-eg') &&
        /(natural|online|shakir|salma|google|neural)/i.test(v.name)
    ) ??
    arabicVoices.find((v) => /(natural|online|neural|shakir|salma|hamed|zariyah)/i.test(v.name)) ??
    arabicVoices.find((v) => v.lang.toLowerCase().startsWith('ar-eg')) ??
    arabicVoices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ??
    arabicVoices[0]
  );
}

/**
 * Speaks Arabic text aloud on Android APK (native Android TextToSpeech) and on Windows/Web/Electron
 * (Web SpeechSynthesis with Chrome async voice-loading & warm conversational tuning).
 */
export function speakArabicOnDevice(
  text: string,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  const cleanText = text.trim();
  if (!cleanText) return false;

  stopDeviceSpeech();

  // 1. Android APK Native TextToSpeech (works offline & reliably in Android WebView)
  const nativeBridge = getNativeToolsBridge();
  if (nativeBridge && typeof nativeBridge.speakArabic === 'function') {
    try {
      callbacks?.onStart?.();
      nativeBridge.speakArabic(cleanText);
      const estimatedMs = Math.max(2800, Math.min(30_000, Math.round(cleanText.length * 88) + 650));
      activeNativeSpeechTimer = window.setTimeout(() => {
        activeNativeSpeechTimer = null;
        callbacks?.onEnd?.();
      }, estimatedMs);
      return true;
    } catch {
      // Fall through to Web Speech API
    }
  }

  // 2. Desktop Windows / Web / Electron SpeechSynthesis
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
      const bestVoice = pickBestArabicVoice(synth.getVoices());
      if (bestVoice) {
        utterance.voice = bestVoice;
        utterance.lang = bestVoice.lang;
      } else {
        utterance.lang = 'ar-EG';
      }
      // Slightly warmer, relaxed conversational pacing
      utterance.rate = 0.96;
      utterance.pitch = 0.98;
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
