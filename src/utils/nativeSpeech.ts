import type { SpeechRecognitionResult } from '../types';
import type { SpeechRecognitionOptions } from './speechToText';

declare global {
  interface Window {
    AndroidSpeech?: {
      isAvailable(): boolean;
      start(language: string): void;
      stop(): void;
      abort(): void;
      setLanguage(language: string): void;
    };
    __androidSpeech?: {
      _emit(json: string): void;
    };
  }
}

/**
 * Android WebView'da Web Speech API olmadığı için cihazın yerel
 * SpeechRecognizer servisine köprü kuran tanıyıcı.
 */
export class NativeSpeechRecognizer {
  private options: Required<SpeechRecognitionOptions>;
  private isListening = false;
  private finalTranscriptAccumulator = '';
  private stopResolve: ((transcript: string) => void) | null = null;
  private stopReject: ((error: Error) => void) | null = null;

  constructor(options: SpeechRecognitionOptions = {}) {
    this.options = {
      language: options.language || 'tr-TR',
      continuous: options.continuous ?? true,
      interimResults: options.interimResults ?? true,
      maxAlternatives: options.maxAlternatives || 1,
      onResult: options.onResult || (() => {}),
      onError: options.onError || (() => {}),
      onEnd: options.onEnd || (() => {}),
      onStart: options.onStart || (() => {}),
    };

    window.__androidSpeech = {
      _emit: (json: string) => this.handleNativeEvent(json),
    };
  }

  private handleNativeEvent(json: string): void {
    let payload: { type?: string; text?: string; confidence?: number; message?: string; code?: string };
    try {
      payload = JSON.parse(json);
    } catch {
      return;
    }

    switch (payload.type) {
      case 'start':
        this.isListening = true;
        this.options.onStart();
        break;

      case 'partial':
        if (payload.text) {
          this.options.onResult({
            transcript: payload.text,
            confidence: 0,
            isFinal: false,
          });
        }
        break;

      case 'result':
        if (payload.text) {
          this.finalTranscriptAccumulator +=
            (this.finalTranscriptAccumulator ? ' ' : '') + payload.text.trim();
          this.options.onResult({
            transcript: payload.text.trim(),
            confidence: payload.confidence ?? 0,
            isFinal: true,
          });
        }
        break;

      case 'error': {
        const error = new Error(payload.message || 'Konuşma tanıma hatası');
        (error as unknown as { code?: string }).code = payload.code || 'native-error';
        this.options.onError(error);
        break;
      }

      case 'end':
        this.isListening = false;
        this.options.onEnd();
        if (this.stopResolve) {
          this.stopResolve(this.finalTranscriptAccumulator);
          this.stopResolve = null;
          this.stopReject = null;
        }
        break;

      default:
        break;
    }
  }

  start(options?: { reset?: boolean }): void {
    if (this.isListening) return;
    if (!window.AndroidSpeech) {
      const error = new Error('Native konuşma tanıma köprüsü bulunamadı');
      this.options.onError(error);
      return;
    }

    if (options?.reset !== false) {
      this.finalTranscriptAccumulator = '';
    }
    this.isListening = true;
    window.AndroidSpeech.start(this.options.language);
  }

  stop(): Promise<string> {
    if (!window.AndroidSpeech || !this.isListening) {
      return Promise.resolve(this.finalTranscriptAccumulator);
    }

    return new Promise<string>((resolve, reject) => {
      this.stopResolve = resolve;
      this.stopReject = reject;
      window.AndroidSpeech?.stop();
    });
  }

  abort(): void {
    window.AndroidSpeech?.abort();
    this.isListening = false;
    this.finalTranscriptAccumulator = '';
    if (this.stopReject) {
      this.stopReject(new Error('Aborted'));
    }
    this.stopResolve = null;
    this.stopReject = null;
  }

  setLanguage(language: string): void {
    this.options.language = language;
    window.AndroidSpeech?.setLanguage(language);
  }

  getIsListening(): boolean {
    return this.isListening;
  }

  getFinalTranscript(): string {
    return this.finalTranscriptAccumulator;
  }

  destroy(): void {
    try {
      window.AndroidSpeech?.abort();
    } catch {
      // ignore
    }
    this.stopResolve = null;
    this.stopReject = null;
  }
}
