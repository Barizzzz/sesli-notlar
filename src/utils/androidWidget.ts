/**
 * Android ana ekran widget'ı köprüsü.
 *
 * Native widget WebView'ın IndexedDB'sini okuyamaz; bu yüzden not listesinin kısa
 * bir kopyası `AndroidWidget.update()` ile native tarafa (SharedPreferences)
 * yazılır. Widget'ta basılan tik / "yeni not" istekleri sıraya girer ve uygulama
 * öne geldiğinde `consumePendingActions()` ile alınıp burada uygulanır.
 */
import type { VoiceNote } from '../types';

declare global {
  interface Window {
    AndroidWidget?: {
      update(json: string): void;
      consumePendingActions(): string;
    };
    __widgetActionsReady?: () => void;
  }
}

export interface WidgetAction {
  type: 'toggle' | 'record';
  noteId?: string;
  isCompleted?: boolean;
}

export function hasAndroidWidget(): boolean {
  return typeof window !== 'undefined' && !!window.AndroidWidget;
}

function toSnapshot(notes: VoiceNote[], hubUrl?: string | null): string {
  return JSON.stringify({
    hubUrl: hubUrl ?? undefined,
    notes: notes.map((note) => ({
      id: note.id,
      text: note.text,
      color: note.color,
      isCompleted: note.isCompleted,
      updatedAt: note.updatedAt,
    })),
  });
}

/** Not listesinin güncel kopyasını widget'a yaz. */
export function pushWidgetSnapshot(notes: VoiceNote[], hubUrl?: string | null): void {
  if (!hasAndroidWidget()) return;
  try {
    window.AndroidWidget?.update(toSnapshot(notes, hubUrl));
  } catch {
    // widget köprüsü yoksa yoksay
  }
}

/** Widget'ta biriken istekleri al (ve native tarafta temizle). */
export function consumeWidgetActions(): WidgetAction[] {
  if (!hasAndroidWidget()) return [];
  try {
    const raw = window.AndroidWidget?.consumePendingActions() ?? '[]';
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WidgetAction[]) : [];
  } catch {
    return [];
  }
}
