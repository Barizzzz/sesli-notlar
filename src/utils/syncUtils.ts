import type { VoiceNote } from '../types';
import type { Tombstone } from './storage';

/**
 * İki cihazın not listelerini birleştirir.
 *
 * Her not için son işlem kazanır:
 * - Notun son güncelleme zamanı ile silme kaydının zamanı karşılaştırılır.
 * - Silme daha yeniyse not listeden düşer ve silme kaydı korunur; eski kopya
 *   diğer cihazdan gelip notu diriltemez.
 * - Not daha yeniyse not yaşar, silme kaydı düşer.
 */
export function mergeVoiceNotes(
  localNotes: VoiceNote[],
  remoteNotes: VoiceNote[],
  localTombstones: Tombstone[] = [],
  remoteTombstones: Tombstone[] = []
): {
  mergedNotes: VoiceNote[];
  mergedTombstones: Tombstone[];
  hasChanges: boolean;
} {
  const noteMap = new Map<string, VoiceNote>();
  const tombstoneMap = new Map<string, Tombstone>();
  let hasChanges = false;

  const noteTime = (note: VoiceNote) => note.updatedAt || note.createdAt || 0;

  for (const note of localNotes) {
    noteMap.set(note.id, { ...note });
  }
  for (const tomb of localTombstones) {
    tombstoneMap.set(tomb.id, { ...tomb });
  }

  for (const remoteNote of remoteNotes) {
    const localNote = noteMap.get(remoteNote.id);
    const tomb = tombstoneMap.get(remoteNote.id);
    if (!localNote) {
      noteMap.set(remoteNote.id, { ...remoteNote });
      hasChanges = true;
    } else {
      if (noteTime(remoteNote) > noteTime(localNote)) {
        noteMap.set(remoteNote.id, { ...remoteNote });
        hasChanges = true;
      }
    }
    // Yalnızca uzakta bulunan not, yerel silme kaydından eskiyse diriltilmez.
    if (tomb && tomb.deletedAt >= noteTime(remoteNote)) {
      if (noteMap.delete(remoteNote.id)) hasChanges = true;
    }
  }

  for (const remoteTomb of remoteTombstones) {
    const existing = tombstoneMap.get(remoteTomb.id);
    if (!existing || remoteTomb.deletedAt > existing.deletedAt) {
      tombstoneMap.set(remoteTomb.id, { ...remoteTomb });
      hasChanges = true;
    }
  }

  // Son karar: her not için silme kaydı daha yeniyse notu ele.
  for (const [id, tomb] of tombstoneMap) {
    const note = noteMap.get(id);
    if (note && tomb.deletedAt >= noteTime(note)) {
      if (noteMap.delete(id)) hasChanges = true;
    } else if (note) {
      // Not daha yeni: silme kaydı geçersiz.
      if (tombstoneMap.delete(id)) hasChanges = true;
    }
  }

  const mergedNotes = Array.from(noteMap.values()).sort((a, b) => b.createdAt - a.createdAt);
  const mergedTombstones = Array.from(tombstoneMap.values());
  return { mergedNotes, mergedTombstones, hasChanges };
}
