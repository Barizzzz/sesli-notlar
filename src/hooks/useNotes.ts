import { useState, useCallback, useEffect, useRef } from 'react';
import {
  getAllNotes,
  saveNote,
  deleteNote,
  clearAllNotes,
  saveAudio,
  getAudio,
  deleteAudio,
  saveSettings,
  getSettings,
  getRandomColor,
  getRandomRotation,
  generateId,
  DEFAULT_SETTINGS,
} from '../utils/storage';
import type { VoiceNote, AppSettings } from '../types';

export interface UseNotesReturn {
  notes: VoiceNote[];
  settings: AppSettings;
  isLoading: boolean;
  error: Error | null;
  addNote: (text: string, audioBlob: Blob, audioDuration: number) => Promise<VoiceNote>;
  updateNote: (id: string, updates: Partial<VoiceNote>) => Promise<void>;
  removeNote: (id: string) => Promise<void>;
  clearNotes: () => Promise<void>;
  updateSettings: (settings: Partial<AppSettings>) => Promise<void>;
  getAudioBlob: (id: string) => Promise<Blob | null>;
  refreshNotes: () => Promise<void>;
}

export function useNotes(): UseNotesReturn {
  const [notes, setNotes] = useState<VoiceNote[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const notesRef = useRef<VoiceNote[]>([]);
  notesRef.current = notes;

  const loadNotes = useCallback(async () => {
    try {
      setIsLoading(true);
      const [loadedNotes, loadedSettings] = await Promise.all([getAllNotes(), getSettings()]);
      setNotes(loadedNotes);
      if (loadedSettings) {
        const merged = { ...DEFAULT_SETTINGS, ...loadedSettings };
        // Hava durumu şehri eski sürümde sabit "İstanbul" idi; kullanıcı
        // şehri elle seçmediyse yeni varsayılana (Bigadiç Osmanca) taşı.
        if (!loadedSettings.weatherCitySet) {
          merged.weatherCity = DEFAULT_SETTINGS.weatherCity;
        }
        setSettings(merged);
      }
    } catch (err) {
      setError(err as Error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const addNote = useCallback(
    async (text: string, audioBlob: Blob, audioDuration: number): Promise<VoiceNote> => {
      const now = Date.now();
      const newNote: VoiceNote = {
        id: generateId(),
        text: text.trim() || 'Sesli not',
        audioDuration,
        hasAudio: audioBlob.size > 0,
        color: getRandomColor(),
        rotation: getRandomRotation(),
        isCompleted: false,
        createdAt: now,
        updatedAt: now,
      };

      try {
        await saveNote(newNote);
        if (audioBlob.size > 0) {
          await saveAudio(newNote.id, audioBlob, audioDuration);
        }
        setNotes((prev) => [newNote, ...prev]);
        return newNote;
      } catch (err) {
        setError(err as Error);
        throw err;
      }
    },
    []
  );

  const updateNote = useCallback(
    async (id: string, updates: Partial<VoiceNote>): Promise<void> => {
      try {
        const existing = notesRef.current.find((n) => n.id === id)
          ?? (await getAllNotes()).find((n) => n.id === id);
        if (!existing) return;

        const updated: VoiceNote = { ...existing, ...updates, updatedAt: Date.now() };
        await saveNote(updated);
        setNotes((prev) => prev.map((n) => (n.id === id ? updated : n)));
      } catch (err) {
        setError(err as Error);
        throw err;
      }
    },
    []
  );

  const removeNote = useCallback(async (id: string): Promise<void> => {
    try {
      await deleteNote(id);
      await deleteAudio(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      setError(err as Error);
      throw err;
    }
  }, []);

  const clearNotes = useCallback(async (): Promise<void> => {
    try {
      await clearAllNotes();
      setNotes([]);
    } catch (err) {
      setError(err as Error);
      throw err;
    }
  }, []);

  const updateSettings = useCallback(
    async (newSettings: Partial<AppSettings>): Promise<void> => {
      try {
        const updatedSettings = { ...settings, ...newSettings };
        await saveSettings(updatedSettings);
        setSettings(updatedSettings);
      } catch (err) {
        setError(err as Error);
        throw err;
      }
    },
    [settings]
  );

  const getAudioBlob = useCallback(async (id: string): Promise<Blob | null> => {
    try {
      const audio = await getAudio(id);
      return audio?.blob || null;
    } catch {
      return null;
    }
  }, []);

  const refreshNotes = useCallback(async () => {
    await loadNotes();
  }, [loadNotes]);

  return {
    notes,
    settings,
    isLoading,
    error,
    addNote,
    updateNote,
    removeNote,
    clearNotes,
    updateSettings,
    getAudioBlob,
    refreshNotes,
  };
}
