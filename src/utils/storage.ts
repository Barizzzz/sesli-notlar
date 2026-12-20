import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type { VoiceNote, AppSettings, NoteColor } from '../types';

interface NotesDB extends DBSchema {
  notes: {
    key: string;
    value: VoiceNote;
    indexes: { 'by-createdAt': number };
  };
  settings: {
    key: string;
    value: AppSettings & { id: string };
  };
  audio: {
    key: string;
    value: { id: string; blob: Blob; duration: number };
  };
  /** Silinen notların izleri. Notun ölü olduğunu diğer cihazlara bildirir. */
  deleted: {
    key: string;
    value: Tombstone;
  };
}

const DB_NAME = 'voice-sticky-notes';
const DB_VERSION = 2;
const SETTINGS_KEY = 'app-settings';

export interface Tombstone {
  id: string;
  deletedAt: number;
}

let dbInstance: IDBPDatabase<NotesDB> | null = null;

export async function getDB(): Promise<IDBPDatabase<NotesDB>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<NotesDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('notes')) {
        const noteStore = db.createObjectStore('notes', { keyPath: 'id' });
        noteStore.createIndex('by-createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('audio')) {
        db.createObjectStore('audio', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('deleted')) {
        db.createObjectStore('deleted', { keyPath: 'id' });
      }
    },
  });

  return dbInstance;
}

export async function saveNote(note: VoiceNote): Promise<void> {
  const db = await getDB();
  await db.put('notes', note);
}

export async function getNote(id: string): Promise<VoiceNote | undefined> {
  const db = await getDB();
  return db.get('notes', id);
}

export async function getAllNotes(): Promise<VoiceNote[]> {
  const db = await getDB();
  const notes = await db.getAll('notes');
  return notes.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteNote(id: string, deletedAt: number = Date.now()): Promise<void> {
  const db = await getDB();
  await db.delete('notes', id);
  await db.delete('audio', id);
  // Silme kaydı: diğer cihazdaki eski kopya notu geri getirmesin.
  await db.put('deleted', { id, deletedAt });
}

/** Notu ve sesini siler, silme kaydı bırakmaz (uzak silmeyi yerelde uygulamak için). */
export async function removeNoteData(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('notes', id);
  await db.delete('audio', id);
}

export async function getTombstones(): Promise<Tombstone[]> {
  const db = await getDB();
  return db.getAll('deleted');
}

export async function saveTombstone(tombstone: Tombstone): Promise<void> {
  const db = await getDB();
  await db.put('deleted', tombstone);
}

export async function deleteTombstone(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('deleted', id);
}

export async function clearAllNotes(): Promise<void> {
  const db = await getDB();
  const notes = await db.getAll('notes');
  const now = Date.now();
  for (const note of notes) {
    await db.put('deleted', { id: note.id, deletedAt: now });
  }
  await db.clear('notes');
  await db.clear('audio');
}

export async function saveAudio(id: string, blob: Blob, duration: number): Promise<void> {
  const db = await getDB();
  await db.put('audio', { id, blob, duration });
}

export async function getAudio(id: string): Promise<{ blob: Blob; duration: number } | undefined> {
  const db = await getDB();
  const result = await db.get('audio', id);
  if (!result) return undefined;
  return { blob: result.blob, duration: result.duration };
}

export async function deleteAudio(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('audio', id);
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'tr-TR',
  maxRecordingTime: 60,
  autoSave: true,
  theme: 'system',
  fontFamily: 'caveat',
  androidCaptureMode: 'text',
  desktopWidget: true,
  weatherEnabled: true,
  weatherCity: 'Bigadiç Osmanca',
  weatherCitySet: false,
};

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', { id: SETTINGS_KEY, ...settings });
}

export async function getSettings(): Promise<AppSettings | undefined> {
  const db = await getDB();
  const result = await db.get('settings', SETTINGS_KEY);
  if (!result) return undefined;
  const { id: _id, ...settings } = result;
  return settings;
}

export function getRandomColor(): NoteColor {
  const colors: NoteColor[] = ['yellow', 'pink', 'blue', 'green', 'orange', 'purple'];
  return colors[Math.floor(Math.random() * colors.length)];
}

export function getRandomRotation(): number {
  return (Math.random() - 0.5) * 4;
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* ---------- Yedekleme (ses dahil) ---------- */

export interface ExportedNote extends VoiceNote {
  audioBase64?: string;
}

export interface ExportData {
  version: number;
  exportedAt: number;
  notes: ExportedNote[];
  settings: AppSettings | null;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, type: string): Blob {
  const byteCharacters = atob(base64.split(',')[1]);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  return new Blob([new Uint8Array(byteNumbers)], { type });
}

export async function exportNotes(includeAudio = true): Promise<ExportData> {
  const notes = await getAllNotes();
  const settings = (await getSettings()) ?? null;
  const exported: ExportedNote[] = [];

  for (const note of notes) {
    const entry: ExportedNote = { ...note };
    if (includeAudio) {
      const audio = await getAudio(note.id);
      if (audio) {
        entry.audioBase64 = await blobToBase64(audio.blob);
      }
    }
    exported.push(entry);
  }

  return {
    version: DB_VERSION,
    exportedAt: Date.now(),
    notes: exported,
    settings,
  };
}

export async function importNotes(data: ExportData): Promise<number> {
  if (!data || !Array.isArray(data.notes)) {
    throw new Error('Geçersiz içe aktarma verisi');
  }

  for (const raw of data.notes) {
    const { audioBase64, ...rest } = raw;
    const note: VoiceNote = { ...rest };
    await saveNote(note);

    if (audioBase64) {
      try {
        const mimeMatch = audioBase64.match(/^data:([^;]+);/);
        const blob = base64ToBlob(audioBase64, mimeMatch?.[1] || 'audio/webm');
        await saveAudio(note.id, blob, note.audioDuration);
      } catch (err) {
        console.warn('Ses geri yüklenemedi:', note.id, err);
      }
    }
  }

  if (data.settings) {
    await saveSettings(data.settings);
  }

  return data.notes.length;
}
