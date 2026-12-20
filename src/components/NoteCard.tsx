import { useState, useRef, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import type { NoteCardProps } from '../types';
import { NOTE_COLOR_STYLES } from '../types';
import { formatDuration, formatDate } from '../utils/storage';

export function NoteCard({
  note,
  isEditing,
  onUpdate,
  onDelete,
  loadAudioBlob,
  onStartEdit,
  onEndEdit,
}: NoteCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [draft, setDraft] = useState(note.text);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const colorStyles = NOTE_COLOR_STYLES[note.color];

  useEffect(() => {
    setDraft(note.text);
  }, [note.text]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const handlePlayAudio = useCallback(async () => {
    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
      return;
    }

    const blob = await loadAudioBlob(note.id);
    if (!blob) {
      onUpdate({ audioDuration: 0 });
      return;
    }

    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioRef.current = audio;

    audio.addEventListener('ended', () => {
      setIsPlaying(false);
      URL.revokeObjectURL(url);
    });
    audio.addEventListener('error', () => {
      setIsPlaying(false);
      URL.revokeObjectURL(url);
    });

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      URL.revokeObjectURL(url);
    }
  }, [isPlaying, loadAudioBlob, note.id, onUpdate]);

  const handleTextChange = useCallback((text: string) => {
    setDraft(text);
  }, []);

  const commitText = useCallback(() => {
    const next = draft.trim();
    if (next && next !== note.text) {
      onUpdate({ text: next });
    } else {
      setDraft(note.text);
    }
    onEndEdit();
  }, [draft, note.text, onEndEdit, onUpdate]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commitText();
      }
      if (e.key === 'Escape') {
        setDraft(note.text);
        onEndEdit();
      }
    },
    [commitText, note.text, onEndEdit]
  );

  return (
    <motion.article
      className={`note-card ${note.isCompleted ? 'completed' : ''}`}
      style={{
        backgroundColor: colorStyles.bg,
        borderColor: colorStyles.border,
        rotate: `${note.rotation}deg`,
      }}
      initial={{ opacity: 0, scale: 0.85, y: 30 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      layout
    >
      <label className="note-checkbox" title="Tamamlandı olarak işaretle">
        <input
          type="checkbox"
          checked={note.isCompleted}
          onChange={(e) => onUpdate({ isCompleted: e.target.checked })}
          aria-label="Notu tamamla"
        />
        <span className="note-checkbox-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
      </label>

      <div className="note-body">
        <button
          className="note-delete"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label="Notu sil"
          title="Notu sil"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        <div className="note-content">
          {isEditing ? (
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => handleTextChange(e.target.value)}
              onBlur={commitText}
              onKeyDown={handleKeyDown}
              className="note-textarea handwriting"
              placeholder="Notunuzu yazın..."
              rows={3}
              spellCheck={false}
            />
          ) : (
            <p
              className="note-text handwriting"
              onClick={onStartEdit}
              title="Düzenlemek için tıklayın"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onStartEdit();
              }}
            >
              {note.text || '<boş not>'}
            </p>
          )}
        </div>

        <footer className="note-footer">
          <span className="note-date">{formatDate(note.createdAt)}</span>

          <button
            className={`note-play ${isPlaying ? 'playing' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              void handlePlayAudio();
            }}
            aria-label={isPlaying ? 'Durdur' : 'Sesli notu dinle'}
            title={isPlaying ? 'Durdur' : 'Sesli notu dinle'}
            disabled={note.hasAudio === false}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              {isPlaying ? (
                <>
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </>
              ) : (
                <path d="M8 5v14l11-7z" />
              )}
            </svg>
            {note.audioDuration > 0 && <span>{formatDuration(note.audioDuration)}</span>}
          </button>
        </footer>
      </div>

    </motion.article>
  );
}
