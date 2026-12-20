import { useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import { NoteCard } from './NoteCard';
import type { NoteStackProps } from '../types';

interface NoteStackViewProps extends NoteStackProps {
  isLoading: boolean;
}

export function NoteStack({
  notes,
  onNoteUpdate,
  onNoteDelete,
  loadAudioBlob,
  editingId,
  setEditingId,
  isLoading,
}: NoteStackViewProps) {
  const handleStartEdit = useCallback(
    (id: string) => {
      setEditingId(id);
    },
    [setEditingId]
  );

  const handleEndEdit = useCallback(() => {
    setEditingId(null);
  }, [setEditingId]);

  if (isLoading) {
    return (
      <div className="note-stack">
        <div className="empty-state">Yükleniyor...</div>
      </div>
    );
  }

  return (
    <div className="note-stack">
      <AnimatePresence initial={false} mode="popLayout">
        {notes.map((note) => (
          <NoteCard
            key={note.id}
            note={note}
            isEditing={editingId === note.id}
            onUpdate={(updates) => onNoteUpdate(note.id, updates)}
            onDelete={() => onNoteDelete(note.id)}
            loadAudioBlob={loadAudioBlob}
            onStartEdit={() => handleStartEdit(note.id)}
            onEndEdit={handleEndEdit}
          />
        ))}
      </AnimatePresence>

      {notes.length === 0 && (
        <div className="empty-state">
          <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <p className="handwriting empty-title">Henüz not yok</p>
          <p className="empty-sub">
            Aşağıdaki butona basın, konuşun,<br />
            tekrar basınca not kaydedilir.
          </p>
        </div>
      )}
    </div>
  );
}
