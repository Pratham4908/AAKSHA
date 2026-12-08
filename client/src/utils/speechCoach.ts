// Zero-cost local Web Speech API engine for Voice Guidance & optional Voice Shutter Commands

class SpeechCoachManager {
  private lastSpokenAt = 0;
  private lastPhrase = '';

  isSynthesisSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  speak(text: string, opts?: { force?: boolean; minCooldownMs?: number }): boolean {
    if (!this.isSynthesisSupported() || !text.trim()) return false;
    const now = Date.now();
    const cooldown = opts?.minCooldownMs ?? 5500;

    if (!opts?.force) {
      if (now - this.lastSpokenAt < cooldown) return false;
      if (text.trim() === this.lastPhrase && now - this.lastSpokenAt < 14000) return false;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;
      utterance.pitch = 1.0;
      utterance.volume = 0.95;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.startsWith('en') && v.name.toLowerCase().includes('natural')) ||
        voices.find((v) => v.lang.startsWith('en'));
      if (preferred) utterance.voice = preferred;

      window.speechSynthesis.speak(utterance);
      this.lastSpokenAt = now;
      this.lastPhrase = text.trim();
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    if (this.isSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  }
}

export const speechCoach = new SpeechCoachManager();

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isVoiceRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startVoiceCommandListener(callbacks: {
  onCapture: () => void;
  onNextPose: () => void;
  onAnalyze: () => void;
  onError?: (err: string) => void;
}): () => void {
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Rec) {
    callbacks.onError?.('Voice recognition is not supported in this browser (try Chrome or Edge).');
    return () => {};
  }

  let stopped = false;
  const recognition = new Rec();
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.lang = 'en-US';

  recognition.onresult = (event) => {
    const lastIdx = event.results.length - 1;
    if (lastIdx < 0) return;
    const transcript = event.results[lastIdx][0]?.transcript?.toLowerCase() || '';
    if (/\b(capture|take photo|shoot|cheese|snap)\b/.test(transcript)) {
      callbacks.onCapture();
    } else if (/\b(next pose|change pose|another pose)\b/.test(transcript)) {
      callbacks.onNextPose();
    } else if (/\b(coach|analyze|check light|help)\b/.test(transcript)) {
      callbacks.onAnalyze();
    }
  };

  recognition.onerror = (ev) => {
    if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
      callbacks.onError?.(`Voice command error: ${ev.error}`);
    }
  };

  recognition.onend = () => {
    if (!stopped) {
      try {
        recognition.start();
      } catch {
        // Ignore restart race
      }
    }
  };

  try {
    recognition.start();
  } catch (err) {
    callbacks.onError?.(err instanceof Error ? err.message : 'Unable to start microphone listener.');
  }

  return () => {
    stopped = true;
    try {
      recognition.stop();
    } catch {
      // Ignore stop error
    }
  };
}
