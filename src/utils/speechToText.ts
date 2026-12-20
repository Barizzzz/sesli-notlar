import type { SpeechRecognitionResult } from '../types';

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export interface SpeechRecognitionOptions {
  language?: string;
  continuous?: boolean;
  interimResults?: boolean;
  maxAlternatives?: number;
  onResult?: (result: SpeechRecognitionResult) => void;
  onError?: (error: Error) => void;
  onEnd?: () => void;
  onStart?: () => void;
}

/** Web Speech API ve Android native köprüsünün ortak arayüzü. */
export interface SpeechRecognizerLike {
  /** `reset: false` → önceki turdan kalan metin korunur (kesintisiz dikte). */
  start(options?: { reset?: boolean }): void;
  stop(): Promise<string>;
  abort(): void;
  setLanguage(language: string): void;
  getIsListening(): boolean;
  getFinalTranscript(): string;
  destroy(): void;
}

export class SpeechRecognizer {
  private recognition: any = null;
  private options: Required<SpeechRecognitionOptions>;
  private isListening: boolean = false;
  private finalTranscriptAccumulator: string = '';
  private resetOnStart = true;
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

    this.initRecognition();
  }

  private initRecognition(): void {
    const SpeechRecognitionAPI = window.SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      throw new Error('Speech Recognition API is not supported in this browser');
    }

    this.recognition = new SpeechRecognitionAPI();
    this.recognition.lang = this.options.language;
    this.recognition.continuous = this.options.continuous;
    this.recognition.interimResults = this.options.interimResults;
    this.recognition.maxAlternatives = this.options.maxAlternatives;

    this.recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let interimTranscript = '';
      let maxConfidence = 0;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript;
        const confidence = result[0].confidence;

        if (result.isFinal) {
          finalTranscript += transcript;
          maxConfidence = Math.max(maxConfidence, confidence);
        } else {
          interimTranscript += transcript;
        }
      }

      if (finalTranscript) {
        this.finalTranscriptAccumulator += (this.finalTranscriptAccumulator ? ' ' : '') + finalTranscript.trim();
        console.log('[SpeechRecognizer] onresult final:', finalTranscript.trim(), '| accumulator:', this.finalTranscriptAccumulator);
        this.options.onResult({
          transcript: finalTranscript.trim(),
          confidence: maxConfidence,
          isFinal: true,
        });
      } else if (interimTranscript) {
        console.log('[SpeechRecognizer] onresult interim:', interimTranscript.trim());
        this.options.onResult({
          transcript: interimTranscript.trim(),
          confidence: 0,
          isFinal: false,
        });
      }
    };

    this.recognition.onerror = (event: any) => {
      const error = new Error(`Speech recognition error: ${event.error}`);
      (error as any).code = event.error;
      this.options.onError(error);
      // Resolve stop promise with error if waiting
      if (this.stopReject) {
        this.stopReject(error);
        this.stopResolve = null;
        this.stopReject = null;
      }
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this.options.onEnd();
      // Resolve stop promise with accumulated final transcript
      if (this.stopResolve) {
        console.log('[SpeechRecognizer] onend, resolving with:', this.finalTranscriptAccumulator);
        this.stopResolve(this.finalTranscriptAccumulator);
        this.stopResolve = null;
        this.stopReject = null;
      }
    };

    this.recognition.onstart = () => {
      this.isListening = true;
      if (this.resetOnStart) this.finalTranscriptAccumulator = '';
      this.options.onStart();
    };
  }

  start(options?: { reset?: boolean }): void {
    if (this.recognition && !this.isListening) {
      try {
        this.resetOnStart = options?.reset !== false;
        this.recognition.lang = this.options.language;
        this.recognition.start();
      } catch (error) {
        this.options.onError(error as Error);
      }
    }
  }

  stop(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this.recognition && this.isListening) {
        this.stopResolve = resolve;
        this.stopReject = reject;
        this.recognition.stop();
      } else {
        // Not listening, resolve immediately with accumulated transcript
        resolve(this.finalTranscriptAccumulator);
      }
    });
  }

  abort(): void {
    if (this.recognition) {
      this.recognition.abort();
      this.isListening = false;
      this.finalTranscriptAccumulator = '';
      // Reject any pending stop promise
      if (this.stopReject) {
        this.stopReject(new Error('Aborted'));
        this.stopResolve = null;
        this.stopReject = null;
      }
    }
  }

  setLanguage(language: string): void {
    this.options.language = language;
    if (this.recognition) {
      this.recognition.lang = language;
    }
  }

  getIsListening(): boolean {
    return this.isListening;
  }

  getFinalTranscript(): string {
    return this.finalTranscriptAccumulator;
  }

  destroy(): void {
    this.stop();
    this.recognition = null;
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.AndroidSpeech?.isAvailable()) return true;
  return 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window;
}

export function getSupportedLanguages(): string[] {
  return [
    'tr-TR',
    'en-US',
    'en-GB',
    'de-DE',
    'fr-FR',
    'es-ES',
    'it-IT',
    'pt-PT',
    'ru-RU',
    'ja-JP',
    'ko-KR',
    'zh-CN',
    'ar-SA',
  ];
}

export async function transcribeWithWhisper(audioBlob: Blob, apiKey: string): Promise<string> {
  const formData = new FormData();
  formData.append('file', audioBlob, 'audio.webm');
  formData.append('model', 'whisper-1');
  formData.append('language', 'tr');
  formData.append('response_format', 'text');

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(`Whisper API error: ${error.error?.message || 'Unknown error'}`);
  }

  return response.text();
}

export function createMockRecognizer(delay: number = 1000): SpeechRecognizer {
  const mockOptions: SpeechRecognitionOptions = {
    onResult: () => {},
    onError: () => {},
    onEnd: () => {},
    onStart: () => {},
  };

  const mockRecognizer = new SpeechRecognizer(mockOptions);
  (mockRecognizer as any).start = function() {
    this.isListening = true;
    this.options.onStart();
    setTimeout(() => {
      this.options.onResult({
        transcript: 'Bu bir test notudur. Sesli not alma özelliği çalışıyor.',
        confidence: 0.95,
        isFinal: true,
      });
      this.options.onEnd();
    }, delay);
  };
  (mockRecognizer as any).stop = function() {
    this.isListening = false;
  };

  return mockRecognizer;
}
