import { useState } from 'react';
import { motion } from 'framer-motion';
import type { SyncState } from '../hooks/useSync';

interface SyncPanelProps {
  isOpen: boolean;
  onClose: () => void;
  state: SyncState;
  onPair: () => Promise<void>;
  onConnect: (hubUrl: string) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onForget: () => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export function SyncPanel({
  isOpen,
  onClose,
  state,
  onPair,
  onConnect,
  onSyncNow,
  onForget,
}: SyncPanelProps) {
  const [manualUrl, setManualUrl] = useState('');

  if (!isOpen) return null;

  return (
    <motion.div
      className="modal-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="modal-panel"
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <h2>Cihaz Senkronizasyonu</h2>
          <button className="close-btn" onClick={onClose} aria-label="Kapat">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="panel-body">
          <p className="panel-desc">
            Bilgisayar ve telefonunuz aynı Wi-Fi ağındayken eşleştirin. Notlar her iki cihazda
            da birleştirilir.
          </p>

          {state.localHubUrl && (
            <div className="sync-device">
              <div>
                <span className="sync-device-name">Bu cihaz</span>
                <p className="sync-address">{state.localHubUrl}</p>
              </div>
              <span className="sync-device-state ok">Açık</span>
            </div>
          )}

          {state.error && <div className="panel-note error">{state.error}</div>}

          {state.connectedHubUrl ? (
            <>
              <div className="sync-device">
                <div>
                  <span className="sync-device-name">Bağlı cihaz</span>
                  <p className="sync-address">{state.connectedHubUrl}</p>
                </div>
                <span className="sync-device-state ok">Bağlı</span>
              </div>

              {state.lastSyncTime && (
                <p className="sync-time">Son senkronizasyon: {formatTime(state.lastSyncTime)}</p>
              )}

              <div className="panel-actions">
                <button className="btn-secondary" onClick={onForget} disabled={state.isSyncing}>
                  Bağlantıyı Kes
                </button>
                <button
                  className="btn-primary"
                  onClick={() => void onSyncNow()}
                  disabled={state.isSyncing}
                >
                  {state.isSyncing ? 'Senkronize ediliyor...' : 'Şimdi Senkronize Et'}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                className="btn-primary wide"
                onClick={() => void onPair()}
                disabled={state.isSyncing}
              >
                {state.isSyncing ? 'Aranıyor...' : 'Ağdaki Cihazı Bul ve Bağlan'}
              </button>

              {state.discoveredHubs.length > 0 && (
                <div className="hub-list">
                  {state.discoveredHubs.map((url) => (
                    <button
                      key={url}
                      className="hub-item"
                      onClick={() => void onConnect(url)}
                      disabled={state.isSyncing}
                    >
                      {url}
                    </button>
                  ))}
                </div>
              )}

              <div className="manual-connect">
                <input
                  className="setting-control manual-input"
                  placeholder="Örn. 192.168.1.20"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && manualUrl.trim()) void onConnect(manualUrl);
                  }}
                />
                <button
                  className="btn-secondary"
                  onClick={() => void onConnect(manualUrl)}
                  disabled={!manualUrl.trim() || state.isSyncing}
                >
                  Bağlan
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
