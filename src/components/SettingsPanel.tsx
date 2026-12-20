import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { AppSettings } from '../types';
import { searchCity, type WeatherLocation } from '../utils/weather';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSettingsChange: (settings: Partial<AppSettings>) => void;
  onExport: () => void;
  onImport: () => void;
}

export function SettingsPanel({
  isOpen,
  onClose,
  settings,
  onSettingsChange,
  onExport,
  onImport,
}: SettingsPanelProps) {
  if (!isOpen) return null;

  const recordingTimes = [
    { value: 30, label: '30 saniye' },
    { value: 60, label: '1 dakika' },
    { value: 120, label: '2 dakika' },
    { value: 300, label: '5 dakika' },
  ];

  const [cityQuery, setCityQuery] = useState(settings.weatherCity ?? '');
  const [cityResults, setCityResults] = useState<WeatherLocation[]>([]);
  const [citySearching, setCitySearching] = useState(false);
  const [cityError, setCityError] = useState<string | null>(null);
  const searchSeq = useRef(0);

  useEffect(() => {
    if (!isOpen || !settings.weatherEnabled) return;
    const q = cityQuery.trim();
    if (q.length < 2) {
      setCityResults([]);
      setCityError(null);
      return;
    }
    const seq = ++searchSeq.current;
    setCitySearching(true);
    setCityError(null);
    const timer = setTimeout(async () => {
      try {
        const loc = await searchCity(q);
        if (seq !== searchSeq.current) return;
        if (loc) {
          setCityResults([loc]);
        } else {
          setCityResults([]);
          setCityError('Şehir bulunamadı');
        }
      } catch {
        if (seq !== searchSeq.current) return;
        setCityResults([]);
        setCityError('Arama yapılamadı (internet gerekli)');
      } finally {
        if (seq === searchSeq.current) setCitySearching(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [cityQuery, isOpen, settings.weatherEnabled]);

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
          <h2>Ayarlar</h2>
          <button className="close-btn" onClick={onClose} aria-label="Kapat">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="panel-body">
          <div className="setting-item">
            <div className="setting-info">
              <label htmlFor="max-duration-select">Maksimum kayıt süresi</label>
              <span className="setting-desc">Tek seferde kaydedilebilecek en uzun süre</span>
            </div>
            <select
              id="max-duration-select"
              value={settings.maxRecordingTime}
              onChange={(e) => onSettingsChange({ maxRecordingTime: Number(e.target.value) })}
              className="setting-control"
            >
              {recordingTimes.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-item">
            <div className="setting-info">
              <label>Tema</label>
              <span className="setting-desc">Uygulama renk teması</span>
            </div>
            <div className="theme-options">
              {(['light', 'dark', 'system'] as const).map((mode) => (
                <button
                  key={mode}
                  className={`theme-option ${settings.theme === mode ? 'active' : ''}`}
                  onClick={() => onSettingsChange({ theme: mode })}
                >
                  {mode === 'light' ? 'Açık' : mode === 'dark' ? 'Koyu' : 'Sistem'}
                </button>
              ))}
            </div>
          </div>

          {typeof window !== 'undefined' && window.AndroidSpeech && (
          <div className="setting-item column">
            <div className="setting-info">
              <label>Android kayıt türü</label>
              <span className="setting-desc">
                Telefonda ses kaydı ile yazıya çevirme aynı anda çalışamaz.
              </span>
            </div>
            <div className="theme-options">
              {(['audio', 'text'] as const).map((mode) => (
                <button
                  key={mode}
                  className={`theme-option ${settings.androidCaptureMode === mode ? 'active' : ''}`}
                  onClick={() => onSettingsChange({ androidCaptureMode: mode })}
                >
                  {mode === 'audio' ? 'Ses kaydı' : 'Yazıya çevir'}
                </button>
              ))}
            </div>
          </div>
          )}

          {typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window && !/Android/i.test(navigator.userAgent) && (
          <div className="setting-item column">
            <div className="setting-info">
              <label>Masaüstü widget</label>
              <span className="setting-desc">
                Pencereyi masaüstüne gömülü widget olarak gösterir.
              </span>
            </div>
            <div className="theme-options">
              {([true, false] as const).map((enabled) => (
                <button
                  key={String(enabled)}
                  className={`theme-option ${settings.desktopWidget === enabled ? 'active' : ''}`}
                  onClick={() => onSettingsChange({ desktopWidget: enabled })}
                >
                  {enabled ? 'Masaüstü' : 'Pencere'}
                </button>
              ))}
            </div>
          </div>
          )}

          {typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window && !/Android/i.test(navigator.userAgent) && (
          <div className="setting-item column">
            <div className="setting-info">
              <label>Hava durumu</label>
              <span className="setting-desc">
                Saatin üzerinde seçili şehrin havasını canlı animasyonla gösterir
                (güneş, bulut, yağmur, kar, fırtına, sis). Veri: havaDurumuVeRadar.com
              </span>
            </div>
            <div className="theme-options">
              {([true, false] as const).map((enabled) => (
                <button
                  key={String(enabled)}
                  className={`theme-option ${settings.weatherEnabled === enabled ? 'active' : ''}`}
                  onClick={() => onSettingsChange({ weatherEnabled: enabled })}
                >
                  {enabled ? 'Açık' : 'Kapalı'}
                </button>
              ))}
            </div>
            {settings.weatherEnabled && (
              <div className="weather-city-picker">
                <input
                  className="weather-city-input"
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Şehir ara (ör. İstanbul)"
                  aria-label="Hava durumu şehri"
                />
                {citySearching && <span className="weather-city-hint">Aranıyor…</span>}
                {!citySearching && cityError && (
                  <span className="weather-city-hint weather-city-error">{cityError}</span>
                )}
                {!citySearching && cityResults.length > 0 && (
                  <div className="weather-city-results">
                    {cityResults.slice(0, 4).map((loc) => (
                      <button
                        key={`${loc.name}-${loc.locationId}`}
                        className={`weather-city-result ${
                          loc.name === settings.weatherCity ? 'active' : ''
                        }`}
                        onClick={() => {
                          onSettingsChange({ weatherCity: loc.name, weatherCitySet: true });
                          setCityQuery(loc.name);
                          setCityResults([]);
                        }}
                      >
                        <span>{loc.name}</span>
                        {loc.region && <small>{loc.region}</small>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          <div className="app-info">
            <div className="info-row">
              <span>Sürüm</span>
              <span>1.0.0</span>
            </div>
            <div className="info-row">
              <span>Dil</span>
              <span>Türkçe</span>
            </div>
            <div className="info-row">
              <span>Depolama</span>
              <span>Yerel (IndexedDB)</span>
            </div>
          </div>

          <div className="setting-item column">
            <div className="setting-info">
              <label>Yedekleme</label>
              <span className="setting-desc">
                Notları ve seslerini JSON dosyasına aktar ya da geri yükle.
              </span>
            </div>
            <div className="setting-actions">
              <button className="btn-secondary" onClick={onExport}>
                Dışa Aktar
              </button>
              <button className="btn-secondary" onClick={onImport}>
                İçe Aktar
              </button>
            </div>
          </div>
        </div>

        <div className="panel-footer">
          <button className="btn-primary wide" onClick={onClose}>
            Tamam
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
