import { useState, useCallback, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useAudioRecording } from '../hooks/useAudioRecording';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { formatDuration } from '../utils/storage';

interface RecordButtonProps {
  onRecordingComplete?: (text: string, audioBlob: Blob, duration: number) => void;
  /** Maximum recording duration in milliseconds. */
  maxDuration?: number;
  language?: string;
  /**
   * Android'de konuşma tanıma (metin) ile ses kaydı aynı mikrofonu paylaşamaz.
   * 'audio' → ses kaydedilir, 'text' → konuşma yazıya çevrilir.
   * Masaüstü/tarayıcıda ikisi birden çalışır ve bu ayar yok sayılır.
   */
  captureMode?: 'audio' | 'text';
}

/** How long to wait for the speech recognizer to flush its final result. */
const STT_STOP_TIMEOUT_MS = 3500;

export function RecordButton({
  onRecordingComplete,
  maxDuration = 60000,
  language = 'tr-TR',
  captureMode = 'audio',
}: RecordButtonProps) {
  const [state, setState] = useState<'idle' | 'recording' | 'processing' | 'preview'>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [localDuration, setLocalDuration] = useState(0);

  const stateRef = useRef(state);
  stateRef.current = state;

  /** Cihazın native konuşma tanıma köprüsü var mı (Android uygulaması). */
  const [isNativeSpeech] = useState(
    () =>
      typeof window !== 'undefined' &&
      !!window.AndroidSpeech &&
      window.AndroidSpeech.isAvailable()
  );

  /** Android + ses modu: mikrofonu yalnızca kayıt alır, STT başlatılmaz. */
  const audioOnly = isNativeSpeech && captureMode === 'audio';
  /** Android + metin modu: mikrofonu yalnızca STT alır, kayıt yapılmaz. */
  const textOnly = isNativeSpeech && captureMode === 'text';

  const speechActiveRef = useRef(false);
  const recordingActiveRef = useRef(false);
  const speechStartedRef = useRef(false);
  /** Kullanıcı kaydı durdurdu mu (otomatik devam döngüsünü kapır). */
  const stopRequestedRef = useRef(false);

  const recordingStartedAtRef = useRef<number | null>(null);
  const localTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopLocalTimer = useCallback(() => {
    if (localTimerRef.current) {
      clearInterval(localTimerRef.current);
      localTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopLocalTimer, [stopLocalTimer]);

  const {
    isPaused,
    duration: recorderDuration,
    error: recordingError,
    start: startRecording,
    stop: stopRecording,
    pause,
    resume,
    reset: resetRecording,
  } = useAudioRecording({
    maxDuration,
    onMaxDurationReached: (blob) => {
      // Recorder stopped itself because the limit was reached; the blob is already final.
      void finishRecording(true, blob);
    },
  });

  const duration = textOnly ? localDuration : recorderDuration;

  const {
    isListening,
    transcript: sttTranscript,
    interimTranscript,
    error: sttError,
    start: startSTT,
    stop: stopSTT,
    reset: resetSTT,
    setLanguage,
  } = useSpeechRecognition({ language });

  const audioBlobRef = useRef<Blob | null>(null);
  const transcriptRef = useRef('');
  transcriptRef.current = transcript;

  useEffect(() => {
    setLanguage(language);
  }, [language, setLanguage]);

  useEffect(() => {
    if (recordingError) {
      setError(`Kayıt hatası: ${recordingError.message}`);
    }
  }, [recordingError]);

  useEffect(() => {
    if (sttError) {
      const code = (sttError as Error & { code?: string }).code;
      if (textOnly && code === 'cancelled') {
        // Kullanıcı geri tuşuna bastı → dikteyi bitir.
        stopRequestedRef.current = true;
        if (stateRef.current === 'recording') {
          void finishRecording(false, undefined, true);
        }
        return;
      }
      setError(`Tanıma hatası: ${sttError.message}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sttError, textOnly]);

  useEffect(() => {
    const finalText = sttTranscript || interimTranscript;
    if (finalText) {
      setTranscript(finalText);
    }
  }, [sttTranscript, interimTranscript]);

  /**
   * Transitions recording -> preview. Accepts an optional already-resolved blob
   * (used when the recorder stopped itself on max duration).
   */
  const finishRecording = useCallback(
    async (autoStopped: boolean, stoppedBlob?: Blob | null, cancelled = false) => {
      if (stateRef.current !== 'recording') return;
      setState('processing');
      stopLocalTimer();

      // Stop the microphone immediately; the blob resolves when MediaRecorder finishes.
      const blobPromise = stoppedBlob
        ? Promise.resolve(stoppedBlob)
        : recordingActiveRef.current
          ? stopRecording()
          : Promise.resolve(null);
      recordingActiveRef.current = false;

      // Ask the recognizer for its final text, but never hang on it.
      const sttPromise = speechActiveRef.current
        ? stopSTT()
            .then((text) => text)
            .catch(() => '')
        : Promise.resolve(transcriptRef.current);
      speechActiveRef.current = false;
      const timeout = new Promise<string>((resolve) =>
        setTimeout(() => resolve(''), STT_STOP_TIMEOUT_MS)
      );
      const [finalTranscript, blob] = await Promise.all([
        Promise.race([sttPromise, timeout]),
        blobPromise.catch(() => null),
      ]);

      const hasText = (finalTranscript || transcriptRef.current).trim().length > 0;
      if ((blob && blob.size > 0) || hasText) {
        audioBlobRef.current = blob ?? null;
        setTranscript((current) => finalTranscript || current);
        setShowTranscript(false);
        setState('preview');
      } else {
        if (!cancelled) {
          setError(textOnly ? 'Konuşma algılanamadı, tekrar deneyin' : 'Ses kaydedilemedi');
        }
        setState('idle');
      }
    },
    [textOnly, stopLocalTimer, stopRecording, stopSTT]
  );

  // Android metin modunda Google'ın ses ekranı açılır; sonuç gelince önizlemeye geç.
  useEffect(() => {
    if (!textOnly) return;
    if (isListening) {
      speechStartedRef.current = true;
      return;
    }
    if (stateRef.current === 'recording' && speechStartedRef.current) {
      speechStartedRef.current = false;
      void finishRecording(false);
    }
  }, [textOnly, isListening, finishRecording]);

  const handleStart = useCallback(async () => {
    if (stateRef.current !== 'idle') return;
    setError(null);
    setTranscript('');
    setShowTranscript(false);
    resetSTT();
    resetRecording();
    stopLocalTimer();
    speechStartedRef.current = false;
    stopRequestedRef.current = false;
    setLocalDuration(0);

    try {
      if (textOnly) {
        // Android metin modu: mikrofon yalnızca konuşma tanımaya ayrılır.
        startSTT();
        speechActiveRef.current = true;
        recordingStartedAtRef.current = Date.now();
        localTimerRef.current = setInterval(() => {
          if (recordingStartedAtRef.current) {
            setLocalDuration((Date.now() - recordingStartedAtRef.current) / 1000);
          }
        }, 200);
      } else if (audioOnly) {
        // Android ses modu: mikrofon yalnızca kayda ayrılır, STT başlatılmaz.
        await startRecording();
        recordingActiveRef.current = true;
      } else {
        // Masaüstü/tarayıcı: ses kaydı ve canlı metin birlikte çalışır.
        await startRecording();
        recordingActiveRef.current = true;
        startSTT();
        speechActiveRef.current = true;
      }
      setState('recording');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt başlatılamadı');
      setState('idle');
    }
  }, [textOnly, audioOnly, startRecording, startSTT, resetSTT, resetRecording, stopLocalTimer]);

  const handleStop = useCallback(async () => {
    if (stateRef.current !== 'recording') return;
    stopRequestedRef.current = true;
    await finishRecording(false);
  }, [finishRecording]);

  const handlePause = useCallback(() => {
    pause();
  }, [pause]);

  const handleResume = useCallback(() => {
    resume();
  }, [resume]);

  const handleSave = useCallback(async () => {
    const blob = audioBlobRef.current;
    const text = transcript.trim();

    if (!isNativeSpeech && text.length === 0 && (!blob || blob.size === 0)) {
      setError('Ses verisi bulunamadı');
      return;
    }

    try {
      setState('processing');
      // Metne çevrilmiş notlarda sesi saklamıyoruz. Android ses modunda
      // (audioOnly) metin olmasa da ses korunur.
      const keepAudio = !!blob && blob.size > 0 && (audioOnly || text.length === 0);
      await onRecordingComplete?.(
        text,
        keepAudio ? blob! : new Blob([], { type: 'audio/webm' }),
        keepAudio ? duration : 0
      );
      setState('idle');
      audioBlobRef.current = null;
      setTranscript('');
      setLocalDuration(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not kaydedilemedi');
      setState('preview');
    }
  }, [duration, onRecordingComplete, transcript]);

  const handleDiscard = useCallback(() => {
    audioBlobRef.current = null;
    setTranscript('');
    setShowTranscript(false);
    stopLocalTimer();
    setLocalDuration(0);
    resetRecording();
    resetSTT();
    setState('idle');
  }, [resetRecording, resetSTT, stopLocalTimer]);

  const handleEditTranscript = useCallback(() => {
    setShowTranscript(true);
  }, []);

  /** Android metin modunda: önizlemedeki metni koruyup yeni bir dikte turu başlat. */
  const handleContinueDictation = useCallback(() => {
    if (stateRef.current !== 'preview') return;
    setError(null);
    setState('recording');
    speechStartedRef.current = false;
    stopRequestedRef.current = false;
    startSTT({ reset: false });
    speechActiveRef.current = true;
    recordingStartedAtRef.current = Date.now();
    localTimerRef.current = setInterval(() => {
      if (recordingStartedAtRef.current) {
        setLocalDuration((Date.now() - recordingStartedAtRef.current) / 1000);
      }
    }, 200);
  }, [startSTT]);

  const handleTranscriptChange = useCallback((newText: string) => {
    setTranscript(newText);
  }, []);

  if (state === 'idle') {
    return (
      <motion.button
        className="record-btn-main"
        onClick={handleStart}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        aria-label="Yeni sesli not kaydet"
        title="Yeni sesli not kaydet"
      >
        <div className="record-btn-inner">
          <motion.div
            className="record-icon"
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="12" r="8" />
            </svg>
          </motion.div>
          <span className="record-label">Yeni Sesli Not</span>
        </div>
        <motion.div
          className="pulse-ring"
          animate={{ scale: [0.8, 1.5], opacity: [0.5, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
      </motion.button>
    );
  }

  if (state === 'recording' || state === 'processing') {
    return (
      <motion.div
        className="record-btn-recording"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <div className="recording-timer">
          <span className="timer-label">
            {state === 'processing' ? 'İşleniyor...' : textOnly ? 'Dinleniyor...' : 'Kayıt'}
          </span>
          <span className="timer-value">{formatDuration(duration)}</span>
          {state === 'recording' && (
            <motion.span
              className="recording-dot"
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1, repeat: Infinity }}
            />
          )}
        </div>

        <div className="recording-controls">
          {state === 'recording' && !isPaused && !textOnly && (
            <motion.button
              className="control-btn pause"
              onClick={handlePause}
              whileTap={{ scale: 0.9 }}
              aria-label="Duraklat"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
            </motion.button>
          )}

          {state === 'recording' && isPaused && !textOnly && (
            <motion.button
              className="control-btn resume"
              onClick={handleResume}
              whileTap={{ scale: 0.9 }}
              aria-label="Devam et"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            </motion.button>
          )}

          <motion.button
            className={`control-btn stop ${state === 'processing' ? 'disabled' : ''}`}
            onClick={state === 'recording' ? handleStop : undefined}
            disabled={state === 'processing'}
            whileTap={{ scale: 0.9 }}
            aria-label={state === 'recording' ? 'Durdur ve işle' : 'İşleniyor...'}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="12" height="16" rx="2" />
            </svg>
          </motion.button>
        </div>

        {state === 'recording' && (sttTranscript || interimTranscript) && (
          <motion.div
            className="live-transcript"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <span className="transcript-label">Canlı metin:</span>
            <p className="transcript-text handwriting">
              {interimTranscript || sttTranscript}
            </p>
          </motion.div>
        )}
      </motion.div>
    );
  }

  if (state === 'preview') {
    return (
      <motion.div
        className="record-btn-preview"
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
      >
        <div className="preview-header">
          <h3>Önizleme</h3>
          <span className="preview-duration">{formatDuration(duration)}</span>
        </div>

        <div className="preview-transcript">
          <label htmlFor="transcript-edit" className="sr-only">
            Not metni
          </label>
          {showTranscript ? (
            <textarea
              id="transcript-edit"
              value={transcript}
              onChange={(e) => handleTranscriptChange(e.target.value)}
              onBlur={() => setShowTranscript(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  setShowTranscript(false);
                }
              }}
              className="transcript-edit"
              placeholder="Not metnini düzenleyin..."
              rows={3}
              autoFocus
            />
          ) : (
            <div
              className="transcript-display handwriting"
              onClick={handleEditTranscript}
              role="button"
              tabIndex={0}
              title="Düzenlemek için tıklayın"
            >
              {transcript || '<Metin bulunamadı - elle ekleyin>'}
            </div>
          )}
        </div>

        <div className="preview-actions">
          <motion.button
            className="action-btn discard"
            onClick={handleDiscard}
            whileTap={{ scale: 0.95 }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <span>İptal</span>
          </motion.button>

          {textOnly && (
            <motion.button
              className="action-btn continue"
              onClick={handleContinueDictation}
              whileTap={{ scale: 0.95 }}
              title="Kaldığın yerden konuşmaya devam et"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3z" />
                <path d="M19 11a7 7 0 0 1-14 0H3a9 9 0 0 0 8 8.94V22h2v-2.06A9 9 0 0 0 21 11h-2z" />
              </svg>
              <span>Devam</span>
            </motion.button>
          )}

          <motion.button
            className="action-btn save"
            onClick={handleSave}
            whileTap={{ scale: 0.95 }}
            disabled={!transcript.trim() && !audioBlobRef.current}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            <span>Kaydet</span>
          </motion.button>
        </div>

        {error && (
          <motion.div
            className="error-message"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{error}</span>
          </motion.div>
        )}
      </motion.div>
    );
  }

  return null;
}
