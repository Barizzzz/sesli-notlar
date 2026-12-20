import { useState, useCallback, useRef, useEffect } from 'react';
import {
  SpeechRecognizer,
  isSpeechRecognitionSupported,
  type SpeechRecognitionOptions,
  type SpeechRecognizerLike,
} from '../utils/speechToText';
import { NativeSpeechRecognizer } from '../utils/nativeSpeech';
import type { SpeechRecognitionResult } from '../types';

export interface UseSpeechRecognitionReturn {
  isSupported: boolean;
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  confidence: number;
  error: Error | null;
  start: (options?: Partial<SpeechRecognitionOptions> & { reset?: boolean }) => void;
  stop: () => Promise<string>;
  abort: () => void;
  reset: () => void;
  setLanguage: (language: string) => void;
}

export function useSpeechRecognition(initialOptions: SpeechRecognitionOptions = {}): UseSpeechRecognitionReturn {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [confidence, setConfidence] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const [isSupported] = useState(() => isSpeechRecognitionSupported());

  const recognizerRef = useRef<SpeechRecognizerLike | null>(null);
  const finalTranscriptRef = useRef('');

  const handleResult = useCallback((result: SpeechRecognitionResult) => {
    if (result.isFinal) {
      finalTranscriptRef.current += (finalTranscriptRef.current ? ' ' : '') + result.transcript;
      setTranscript(finalTranscriptRef.current);
      setConfidence(result.confidence);
      setInterimTranscript('');
    } else {
      setInterimTranscript(result.transcript);
    }
  }, []);

  const handleError = useCallback((err: Error) => {
    setError(err);
    setIsListening(false);
  }, []);

  const handleEnd = useCallback(() => {
    setIsListening(false);
  }, []);

  const handleStart = useCallback(() => {
    setIsListening(true);
    setError(null);
  }, []);

  useEffect(() => {
    if (!isSupported) return;

    const options: SpeechRecognitionOptions = {
      language: initialOptions.language || 'tr-TR',
      continuous: initialOptions.continuous ?? true,
      interimResults: initialOptions.interimResults ?? true,
      maxAlternatives: initialOptions.maxAlternatives || 1,
      onResult: handleResult,
      onError: handleError,
      onEnd: handleEnd,
      onStart: handleStart,
    };

    // Android uygulamasında WebView'da Web Speech API yok; cihazın yerel
    // konuşma tanıma servisini kullan.
    const useNativeBridge =
      typeof window !== 'undefined' &&
      !!window.AndroidSpeech &&
      window.AndroidSpeech.isAvailable();

    recognizerRef.current = useNativeBridge
      ? new NativeSpeechRecognizer(options)
      : new SpeechRecognizer(options);

    return () => {
      recognizerRef.current?.destroy();
    };
  }, [isSupported, initialOptions.language, handleResult, handleError, handleEnd, handleStart]);

  const start = useCallback((options?: Partial<SpeechRecognitionOptions> & { reset?: boolean }) => {
    if (recognizerRef.current) {
      if (options?.language) {
        recognizerRef.current.setLanguage(options.language);
      }
      if (options?.reset !== false) {
        finalTranscriptRef.current = '';
        setTranscript('');
      }
      setInterimTranscript('');
      setConfidence(0);
      recognizerRef.current.start({ reset: options?.reset !== false });
    }
  }, []);

  const stop = useCallback(async (): Promise<string> => {
    if (recognizerRef.current) {
      const finalTranscript = await recognizerRef.current.stop();
      // Update local state with the final transcript from the recognizer
      if (finalTranscript) {
        finalTranscriptRef.current = finalTranscript;
        setTranscript(finalTranscript);
      }
      return finalTranscript;
    }
    return '';
  }, []);

  const abort = useCallback(() => {
    recognizerRef.current?.abort();
    setIsListening(false);
  }, []);

  const reset = useCallback(() => {
    finalTranscriptRef.current = '';
    setTranscript('');
    setInterimTranscript('');
    setConfidence(0);
    setError(null);
  }, []);

  const setLanguage = useCallback((language: string) => {
    recognizerRef.current?.setLanguage(language);
  }, []);

  return {
    isSupported,
    isListening,
    transcript,
    interimTranscript,
    confidence,
    error,
    start,
    stop,
    abort,
    reset,
    setLanguage,
  };
}
