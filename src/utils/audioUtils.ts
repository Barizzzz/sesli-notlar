export interface AudioRecordingOptions {
  mimeType?: string;
  audioBitsPerSecond?: number;
  maxDuration?: number;
  /** Called when maxDuration is reached (before the recorder stops itself). */
  onMaxDurationReached?: () => void;
  onDataAvailable?: (chunk: Blob) => void;
  onStop?: (blob: Blob, duration: number) => void;
  onError?: (error: Error) => void;
}

export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: BlobPart[] = [];
  private startTime: number = 0;
  private options: Required<AudioRecordingOptions>;
  private durationInterval: ReturnType<typeof setInterval> | null = null;
  private pausedAt: number = 0;
  private pausedTotal: number = 0;

  constructor(options: AudioRecordingOptions = {}) {
    this.options = {
      mimeType: options.mimeType || this.getSupportedMimeType(),
      audioBitsPerSecond: options.audioBitsPerSecond || 128000,
      maxDuration: options.maxDuration || 60000,
      onMaxDurationReached: options.onMaxDurationReached || (() => {}),
      onDataAvailable: options.onDataAvailable || (() => {}),
      onStop: options.onStop || (() => {}),
      onError: options.onError || (() => {}),
    };
  }

  private getSupportedMimeType(): string {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
      'audio/wav',
    ];

    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return 'audio/webm';
  }

  async start(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 44100,
        },
      });

      this.chunks = [];
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: this.options.mimeType,
        audioBitsPerSecond: this.options.audioBitsPerSecond,
      });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.chunks.push(event.data);
          this.options.onDataAvailable(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.options.mimeType });
        const duration = this.getDuration();
        this.options.onStop(blob, duration);
        this.cleanup();
      };

      this.mediaRecorder.onerror = (event) => {
        this.options.onError(new Error(`Recording error: ${(event as any).error?.name || 'Unknown'}`));
        this.cleanup();
      };

      this.mediaRecorder.start(100);
      this.startTime = Date.now();
      this.pausedAt = 0;
      this.pausedTotal = 0;
      this.startDurationTimer();
    } catch (error) {
      this.options.onError(error as Error);
      throw error;
    }
  }

  stop(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }

  pause(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause();
      this.pausedAt = Date.now();
      this.clearDurationTimer();
    }
  }

  resume(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      this.mediaRecorder.resume();
      if (this.pausedAt) {
        this.pausedTotal += Date.now() - this.pausedAt;
        this.pausedAt = 0;
      }
      this.startDurationTimer();
    }
  }

  getDuration(): number {
    if (this.startTime === 0) return 0;
    const now = Date.now();
    const paused = this.pausedTotal + (this.pausedAt ? now - this.pausedAt : 0);
    return Math.max(0, (now - this.startTime - paused) / 1000);
  }

  getState(): RecordingState | null {
    return this.mediaRecorder?.state || null;
  }

  isRecording(): boolean {
    return this.mediaRecorder?.state === 'recording';
  }

  isPaused(): boolean {
    return this.mediaRecorder?.state === 'paused';
  }

  private cleanup(): void {
    this.clearDurationTimer();
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    this.mediaRecorder = null;
    this.startTime = 0;
    this.pausedAt = 0;
    this.pausedTotal = 0;
  }

  private clearDurationTimer(): void {
    if (this.durationInterval) {
      clearInterval(this.durationInterval);
      this.durationInterval = null;
    }
  }

  private startDurationTimer(): void {
    this.clearDurationTimer();
    this.durationInterval = setInterval(() => {
      if (this.getDuration() * 1000 >= this.options.maxDuration) {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
          this.options.onMaxDurationReached();
        }
        this.stop();
      }
    }, 100);
  }

  destroy(): void {
    this.stop();
    this.cleanup();
  }
}

export function createAudioPlayer(blob: Blob): HTMLAudioElement {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  return audio;
}

export function revokeAudioUrl(audio: HTMLAudioElement): void {
  if (audio.src.startsWith('blob:')) {
    URL.revokeObjectURL(audio.src);
  }
}

export async function getAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.addEventListener('loadedmetadata', () => {
      URL.revokeObjectURL(url);
      resolve(audio.duration);
    });
    audio.addEventListener('error', () => {
      URL.revokeObjectURL(url);
      resolve(0);
    });
  });
}

export function visualizeAudio(audioElement: HTMLAudioElement, canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const source = audioCtx.createMediaElementSource(audioElement);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  source.connect(analyser);
  analyser.connect(audioCtx.destination);

  const bufferLength = analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);

  const draw = () => {
    requestAnimationFrame(draw);
    analyser.getByteFrequencyData(dataArray);

    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const barWidth = canvas.width / bufferLength;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      const barHeight = (dataArray[i] / 255) * canvas.height;
      const hue = (i / bufferLength) * 360;
      ctx.fillStyle = `hsl(${hue}, 70%, 50%)`;
      ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
      x += barWidth;
    }
  };

  draw();
}

export function stopVisualization(audioElement: HTMLAudioElement): void {
  // The audio context will be garbage collected when audio element is removed
}
