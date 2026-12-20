import { motion } from 'framer-motion';

interface HeaderProps {
  onSettingsClick: () => void;
  onSyncClick: () => void;
  syncActive: boolean;
  isWidget?: boolean;
  /** Bağlı cihazlarla hemen senkronize et (yenile). */
  onRefresh?: () => void;
  syncing?: boolean;
}

export function Header({
  onSettingsClick,
  onSyncClick,
  syncActive,
  isWidget,
  onRefresh,
  syncing,
}: HeaderProps) {
  return (
    <motion.header
      className={`app-header ${isWidget ? 'widget-drag' : ''}`}
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <h1
        className="app-title handwriting"
        data-tauri-drag-region={isWidget ? 'true' : undefined}
      >
        Sesli Notlar
      </h1>

      <div className="header-actions">
        {onRefresh && (
          <button
            className={`icon-btn ${syncing ? 'spin' : ''}`}
            onClick={onRefresh}
            title={syncing ? 'Senkronize ediliyor...' : 'Şimdi yenile'}
            aria-label="Şimdi yenile"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          </button>
        )}

        <button
          className={`icon-btn ${syncActive ? 'active' : ''}`}
          onClick={onSyncClick}
          title={syncActive ? 'Cihaz senkronizasyonu bağlı' : 'Cihaz senkronizasyonu'}
          aria-label="Cihaz senkronizasyonu"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M7 7h10v10" />
            <path d="M7 17L17 7" />
            <circle cx="7" cy="7" r="2" fill="currentColor" stroke="none" />
            <circle cx="17" cy="17" r="2" fill="currentColor" stroke="none" />
          </svg>
        </button>

        <button
          className="icon-btn"
          onClick={onSettingsClick}
          title="Ayarlar"
          aria-label="Ayarlar"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
    </motion.header>
  );
}
