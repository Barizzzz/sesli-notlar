import { useState, useCallback, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Header } from './components/Header';
import { NoteStack } from './components/NoteStack';
import { RecordButton } from './components/RecordButton';
import { AnalogClock } from './components/AnalogClock';
import { SettingsPanel } from './components/SettingsPanel';
import { SyncPanel } from './components/SyncPanel';
import { useNotes } from './hooks/useNotes';
import { useSync } from './hooks/useSync';
import { useWeather } from './hooks/useWeather';
import { exportNotes, importNotes } from './utils/storage';
import { attachWidget, detachWidget, isTauriDesktop } from './utils/desktopWidget';
import {
  consumeWidgetActions,
  pushWidgetSnapshot,
} from './utils/androidWidget';
import type { VoiceNote, AppSettings } from './types';
import './styles/variables.css';
import './styles/globals.css';
import './styles/components.css';

function App() {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const {
    notes,
    settings,
    isLoading,
    addNote,
    updateNote,
    removeNote,
    updateSettings,
    getAudioBlob,
    refreshNotes,
  } = useNotes();

  const sync = useSync(notes, refreshNotes);
  const [themeApplied, setThemeApplied] = useState(false);
  const [widgetAttached, setWidgetAttached] = useState(false);
  // Hava durumu yalnızca saat görünürken (masaüstü widget'ı) çekilir.
  const weather = useWeather({
    enabled: settings.weatherEnabled && widgetAttached,
    city: settings.weatherCity,
  });

  // Masaüstü uygulamasında pencereyi masaüstü widget'ı olarak göm.
  useEffect(() => {
    const desktop = isTauriDesktop();
    if (!desktop) return;
    if (!settings.desktopWidget) {
      void detachWidget().then(() => setWidgetAttached(false));
      return;
    }
    void attachWidget().then(setWidgetAttached);
  }, [settings.desktopWidget]);

  useEffect(() => {
    if (sync.state.connectedHubUrl) {
      void sync.syncNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Android ana ekran widget'ı: notların kısa kopyasını native tarafa yaz.
  useEffect(() => {
    if (!isLoading) pushWidgetSnapshot(notes, sync.state.connectedHubUrl);
  }, [notes, isLoading, sync.state.connectedHubUrl]);

  // Widget'ta basılan tik / yeni not isteklerini uygula.
  useEffect(() => {
    const applyActions = async () => {
      const actions = consumeWidgetActions();
      for (const action of actions) {
        if (action.type === 'toggle' && action.noteId) {
          await updateNote(action.noteId, { isCompleted: !!action.isCompleted });
        } else if (action.type === 'record') {
          document
            .querySelector<HTMLButtonElement>('.record-btn-main')
            ?.click();
        }
      }
      if (actions.length > 0) {
        // Tikler yerel olarak uygulandı; hemen merkeze de yay ki widget
        // yenilemesi eski kopyayı geri getirmesin.
        await sync.syncNow();
      }
    };
    window.__widgetActionsReady = () => {
      void applyActions();
    };
    void applyActions();
    return () => {
      delete window.__widgetActionsReady;
    };
  }, [updateNote]);

  useEffect(() => {
    const isDark =
      settings.theme === 'dark' ||
      (settings.theme === 'system' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    setThemeApplied(true);
  }, [settings.theme]);

  const handleNoteUpdate = useCallback(
    async (id: string, updates: Partial<VoiceNote>) => {
      await updateNote(id, updates);
    },
    [updateNote]
  );

  const handleNoteDelete = useCallback(
    async (id: string) => {
      // Tarayıcının confirm() penceresi masaüstü widget'ında görünmüyor;
      // onayı uygulama içi panelde soruyoruz.
      setPendingDeleteId(id);
    },
    []
  );

  const confirmDelete = useCallback(async () => {
    if (!pendingDeleteId) return;
    await removeNote(pendingDeleteId);
    setPendingDeleteId(null);
  }, [pendingDeleteId, removeNote]);

  const handleSettingsChange = useCallback(
    async (newSettings: Partial<AppSettings>) => {
      await updateSettings(newSettings);
    },
    [updateSettings]
  );

  const handleExport = useCallback(async () => {
    const data = await exportNotes(true);
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    a.href = url;
    a.download = `sesli-notlar-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImport = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const count = await importNotes(data);
        await refreshNotes();
        setErrorMsg(`${count} not içe aktarıldı`);
      } catch {
        setErrorMsg('İçe aktarma hatası: Geçersiz dosya formatı');
      }
    };
    input.click();
  }, [refreshNotes]);

  return (
    <div
      className={`app-container ${widgetAttached ? 'widget-mode' : ''}`}
      data-theme-ready={themeApplied ? 'true' : 'false'}
    >
      <div className="widget-frame">
        {widgetAttached && (
          <AnalogClock
            className="widget-clock"
            weather={
              settings.weatherEnabled && weather.snapshot
                ? {
                    kind: weather.snapshot.kind,
                    isNight: weather.snapshot.isNight,
                    label: weather.snapshot.label,
                    tempC: weather.snapshot.tempC,
                    city: weather.snapshot.city,
                  }
                : null
            }
          />
        )}

        <Header
          onSettingsClick={() => setSettingsOpen(true)}
          onSyncClick={() => setSyncOpen(true)}
          syncActive={sync.isConnected}
          isWidget={widgetAttached}
          onRefresh={() => void sync.syncNow()}
          syncing={sync.state.isSyncing}
        />

        <main className="content">
          <NoteStack
            notes={notes}
            onNoteUpdate={handleNoteUpdate}
            onNoteDelete={handleNoteDelete}
            loadAudioBlob={getAudioBlob}
            editingId={editingId}
            setEditingId={setEditingId}
            isLoading={isLoading}
          />
        </main>

        <RecordButton
          onRecordingComplete={addNote}
          maxDuration={settings.maxRecordingTime * 1000}
          language="tr-TR"
          captureMode={settings.androidCaptureMode}
        />

        <AnimatePresence>
          {pendingDeleteId && (
            <motion.div
              className="modal-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingDeleteId(null)}
            >
              <motion.div
                className="modal-panel confirm-panel"
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="panel-header">
                  <h2>Notu sil</h2>
                </div>
                <div className="panel-body">
                  <p className="panel-desc">
                    Bu not silinsin mi? Diğer cihazlardan da kaldırılır.
                  </p>
                  <div className="panel-actions">
                    <button
                      className="btn-secondary"
                      onClick={() => setPendingDeleteId(null)}
                    >
                      Vazgeç
                    </button>
                    <button className="btn-primary" onClick={() => void confirmDelete()}>
                      Sil
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {settingsOpen && (
            <SettingsPanel
              isOpen={settingsOpen}
              settings={settings}
              onClose={() => setSettingsOpen(false)}
              onSettingsChange={handleSettingsChange}
              onExport={handleExport}
              onImport={handleImport}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {syncOpen && (
            <SyncPanel
              isOpen={syncOpen}
              onClose={() => setSyncOpen(false)}
              state={sync.state}
              onPair={sync.pair}
              onConnect={sync.connect}
              onSyncNow={sync.syncNow}
              onForget={sync.forget}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {errorMsg && (
            <motion.div
              className="error-toast"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
            >
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg(null)} aria-label="Kapat">×</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default App;
