export type NoteColor = 'yellow' | 'pink' | 'blue' | 'green' | 'orange' | 'purple';

export const NOTE_COLORS: NoteColor[] = ['yellow', 'pink', 'blue', 'green', 'orange', 'purple'];

export const NOTE_COLOR_STYLES: Record<NoteColor, { bg: string; border: string; shadow: string }> = {
  yellow: { bg: 'var(--color-yellow)', border: 'var(--color-yellow-dark)', shadow: 'var(--color-shadow)' },
  pink: { bg: 'var(--color-pink)', border: 'var(--color-pink-dark)', shadow: 'var(--color-shadow)' },
  blue: { bg: 'var(--color-blue)', border: 'var(--color-blue-dark)', shadow: 'var(--color-shadow)' },
  green: { bg: 'var(--color-green)', border: 'var(--color-green-dark)', shadow: 'var(--color-shadow)' },
  orange: { bg: 'var(--color-orange)', border: 'var(--color-orange-dark)', shadow: 'var(--color-shadow)' },
  purple: { bg: 'var(--color-purple)', border: 'var(--color-purple-dark)', shadow: 'var(--color-shadow)' },
};

export interface VoiceNote {
  id: string;
  text: string;
  audioDuration: number;
  /** Ses dosyası kaydedildi mi (Android'de sadece metin kaydı yapılabilir). */
  hasAudio?: boolean;
  color: NoteColor;
  rotation: number;
  isCompleted: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  language: 'tr-TR';
  maxRecordingTime: number;
  autoSave: boolean;
  theme: 'light' | 'dark' | 'system';
  fontFamily: 'caveat';
  /**
   * Android'de Google konuşma servisi ile ses kaydı aynı anda mikrofona erişemez.
   * 'audio' = ses kaydı (metin yok), 'text' = konuşmayı yazıya çevir (ses yok).
   */
  androidCaptureMode: 'audio' | 'text';
  /** Windows'ta pencereyi masaüstüne gömülü widget olarak göster. */
  desktopWidget: boolean;
  /** Saatin üzerinde hava durumu animasyonları ve sıcaklık göster. */
  weatherEnabled: boolean;
  /** Hava durumu için seçili şehir adı (ör. "İstanbul"). */
  weatherCity: string;
  /** Kullanıcı şehri elle seçti mi? (eski varsayılanı taşımak için) */
  weatherCitySet?: boolean;
}

export interface SpeechRecognitionResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

export interface NoteStackProps {
  notes: VoiceNote[];
  onNoteUpdate: (id: string, updates: Partial<VoiceNote>) => void;
  onNoteDelete: (id: string) => void;
  loadAudioBlob: (id: string) => Promise<Blob | null>;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
}

export interface NoteCardProps {
  note: VoiceNote;
  isEditing: boolean;
  onUpdate: (updates: Partial<VoiceNote>) => void;
  onDelete: () => void;
  loadAudioBlob: (id: string) => Promise<Blob | null>;
  onStartEdit: () => void;
  onEndEdit: () => void;
}
