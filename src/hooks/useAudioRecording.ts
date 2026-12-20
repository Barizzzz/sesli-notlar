import { useState, useCallback, useRef, useEffect } from 'react';
import { AudioRecorder, AudioRecordingOptions } from '../utils/audioUtils';

export interface UseAudioRecordingReturn {
  isRecording: boolean;
  isPaused: boolean;
  duration: number;
  error: Error | null;
  supportedMimeType: string;
  start: (options?: Partial<AudioRecordingOptions>) => Promise<void>;
  /** Stops recording and resolves with the final audio blob (or null on failure). */
  stop: () => Promise<Blob | null>;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  getBlob: () => Blob | null;
}

export interface UseAudioRecordingOptions {
  mimeType?: string;
  audioBitsPerSecond?: number;
  maxDuration?: number;
  /** Called when the maximum duration is reached and the recorder stops itself. */
  onMaxDurationReached?: (blob: Blob, duration: number) => void;
}

export function useAudioRecording(defaultOptions: UseAudioRecordingOptions = {}): UseAudioRecordingReturn {
  const {
    mimeType: optionMimeType,
    audioBitsPerSecond = 128000,
    maxDuration = 60000,
    onMaxDurationReached,
  } = defaultOptions;

  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const [supportedMimeType] = useState(() => {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
      'audio/wav',
    ];
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return 'audio/webm';
  });

  const recorderRef = useRef<AudioRecorder | null>(null);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const stopPromiseRef = useRef<{
    resolve: (blob: Blob | null) => void;
    reject: (err: Error) => void;
  } | null>(null);
  const onMaxDurationReachedRef = useRef(onMaxDurationReached);
  const autoStoppingRef = useRef(false);
  const optionsRef = useRef({ mimeType: optionMimeType, audioBitsPerSecond, maxDuration });

  optionsRef.current = { mimeType: optionMimeType, audioBitsPerSecond, maxDuration };
  onMaxDurationReachedRef.current = onMaxDurationReached;

  const updateDuration = useCallback(() => {
    if (recorderRef.current) {
      setDuration(recorderRef.current.getDuration());
    }
  }, []);

  const clearDurationInterval = useCallback(() => {
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
  }, []);

  const handleDataAvailable = useCallback((chunk: Blob) => {
    // Chunks are collected internally
  }, []);

  const handleStop = useCallback(
    (blob: Blob, recordedDuration: number) => {
      const pending = stopPromiseRef.current;
      stopPromiseRef.current = null;
      blobRef.current = blob;
      setDuration(recordedDuration);
      setIsRecording(false);
      setIsPaused(false);
      clearDurationInterval();

      const wasAutoStop = autoStoppingRef.current;
      autoStoppingRef.current = false;

      if (pending) {
        pending.resolve(blob);
      } else if (wasAutoStop) {
        onMaxDurationReachedRef.current?.(blob, recordedDuration);
      }
    },
    [clearDurationInterval]
  );

  const handleError = useCallback(
    (err: Error) => {
      const pending = stopPromiseRef.current;
      stopPromiseRef.current = null;
      blobRef.current = null;
      setError(err);
      setIsRecording(false);
      setIsPaused(false);
      clearDurationInterval();
      pending?.reject(err);
    },
    [clearDurationInterval]
  );

  const createRecorder = useCallback(() => {
    const mimeType = optionsRef.current.mimeType || supportedMimeType;
    return new AudioRecorder({
      mimeType,
      audioBitsPerSecond: optionsRef.current.audioBitsPerSecond,
      maxDuration: optionsRef.current.maxDuration,
      onMaxDurationReached: () => {
        autoStoppingRef.current = true;
      },
      onDataAvailable: handleDataAvailable,
      onStop: handleStop,
      onError: handleError,
    });
  }, [supportedMimeType, handleDataAvailable, handleStop, handleError]);

  useEffect(() => {
    recorderRef.current = createRecorder();
    return () => {
      recorderRef.current?.destroy();
      recorderRef.current = null;
      clearDurationInterval();
      const pending = stopPromiseRef.current;
      stopPromiseRef.current = null;
      pending?.resolve(blobRef.current);
    };
  }, [createRecorder, clearDurationInterval]);

  const start = useCallback(
    async (options?: Partial<AudioRecordingOptions>) => {
      setError(null);
      blobRef.current = null;
      setDuration(0);
      autoStoppingRef.current = false;

      if (!recorderRef.current) {
        recorderRef.current = createRecorder();
      }

      try {
        await recorderRef.current.start();
        setIsRecording(true);
        setIsPaused(false);
        clearDurationInterval();
        durationIntervalRef.current = setInterval(updateDuration, 100);
      } catch (err) {
        setError(err as Error);
        throw err;
      }
    },
    [createRecorder, clearDurationInterval, updateDuration]
  );

  const stop = useCallback((): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    if (!recorder || !recorder.isRecording() && !recorder.isPaused()) {
      return Promise.resolve(blobRef.current);
    }

    return new Promise<Blob | null>((resolve, reject) => {
      stopPromiseRef.current = { resolve, reject };
      recorder.stop();
    });
  }, []);

  const pause = useCallback(() => {
    recorderRef.current?.pause();
    setIsPaused(true);
    clearDurationInterval();
  }, [clearDurationInterval]);

  const resume = useCallback(() => {
    recorderRef.current?.resume();
    setIsPaused(false);
    clearDurationInterval();
    durationIntervalRef.current = setInterval(updateDuration, 100);
  }, [clearDurationInterval, updateDuration]);

  const reset = useCallback(() => {
    const pending = stopPromiseRef.current;
    stopPromiseRef.current = null;
    pending?.resolve(blobRef.current);
    recorderRef.current?.destroy();
    recorderRef.current = createRecorder();
    blobRef.current = null;
    autoStoppingRef.current = false;
    setDuration(0);
    setIsRecording(false);
    setIsPaused(false);
    setError(null);
    clearDurationInterval();
  }, [createRecorder, clearDurationInterval]);

  const getBlob = useCallback(() => {
    return blobRef.current;
  }, []);

  return {
    isRecording,
    isPaused,
    duration,
    error,
    supportedMimeType,
    start,
    stop,
    pause,
    resume,
    reset,
    getBlob,
  };
}
