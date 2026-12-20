import { useState, useCallback, useEffect, useRef } from 'react';
import type { VoiceNote } from '../types';
import {
  DEFAULT_HUB_PORT,
  clearHubUrl,
  discoverHubs,
  fetchSnapshot,
  fetchHubVersion,
  getHubInfo,
  getSavedHubUrl,
  isAndroidApp,
  normalizeHubUrl,
  pingHub,
  pushSnapshot,
  saveHubUrl,
  type HubInfo,
} from '../utils/lanSync';
import { mergeVoiceNotes } from '../utils/syncUtils';
import {
  deleteTombstone,
  getTombstones,
  removeNoteData,
  saveNote,
  saveTombstone,
  type Tombstone,
} from '../utils/storage';

const AUTO_SYNC_INTERVAL_MS = 60 * 1000;
const DISCOVERY_INTERVAL_MS = 20 * 1000;
/** Merkez içeriği değişti mi diye yoklama aralığı (hafif istek). */
const VERSION_POLL_INTERVAL_MS = 3 * 1000;

export interface SyncState {
  hubInfo: HubInfo;
  /** Bu cihaz diğer cihazlar için merkez (hub) adresi. */
  localHubUrl: string | null;
  /** Bağlı olduğumuz uzak merkez adresi. */
  connectedHubUrl: string | null;
  discoveredHubs: string[];
  isSyncing: boolean;
  lastSyncTime: number | null;
  error: string | null;
}

export interface UseSyncReturn {
  state: SyncState;
  isConnected: boolean;
  connect: (hubUrl: string) => Promise<void>;
  pair: () => Promise<void>;
  syncNow: () => Promise<void>;
  forget: () => void;
}

export function useSync(notes: VoiceNote[], refreshNotes: () => Promise<void>): UseSyncReturn {
  const [state, setState] = useState<SyncState>({
    hubInfo: { port: DEFAULT_HUB_PORT, localIp: null },
    localHubUrl: null,
    connectedHubUrl: getSavedHubUrl(),
    discoveredHubs: [],
    isSyncing: false,
    lastSyncTime: null,
    error: null,
  });

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const connectedRef = useRef<string | null>(state.connectedHubUrl);
  connectedRef.current = state.connectedHubUrl;
  const localHubRef = useRef<string | null>(null);
  const syncingRef = useRef(false);
  /** Senkron sürerken gelen elle yenileme isteği; bitince tekrar çalıştırılır. */
  const pendingSyncRef = useRef(false);
  const syncNowRef = useRef<(() => Promise<void>) | null>(null);
  /** En son görülen merkez içerik sürümü. */
  const hubVersionRef = useRef<number | null>(null);

  // Bu cihazın merkez bilgisini al.
  useEffect(() => {
    let cancelled = false;
    void getHubInfo().then((info) => {
      if (cancelled) return;
      const localUrl = info.localIp ? `http://${info.localIp}:${info.port}` : null;
      localHubRef.current = localUrl;
      setState((s) => ({
        ...s,
        hubInfo: info,
        localHubUrl: localUrl,
      }));

      // Masaüstü uygulaması merkezi kendisi sunar; kendi merkezine bağlanır.
      // Telefon ise ağda bulduğu masaüstü merkezine bağlanır.
      if (localUrl && !connectedRef.current && !isAndroidApp()) {
        connectedRef.current = localUrl;
        saveHubUrl(localUrl);
        setState((s) => ({ ...s, connectedHubUrl: localUrl }));
        void syncNowRef.current?.();
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const syncNow = useCallback(async () => {
    const hubUrl = connectedRef.current;
    if (!hubUrl) {
      setState((s) => ({ ...s, error: 'Önce bir cihaz bağlayın.' }));
      return;
    }
    if (syncingRef.current) {
      // Elle basılan yenileme senkron sürerken geldiyse kaybolmasın.
      pendingSyncRef.current = true;
      return;
    }
    syncingRef.current = true;
    setState((s) => ({ ...s, isSyncing: true, error: null }));

    try {
      // Önce diğer cihazın gönderdiği listeyi al, onunla birleştir, sonra birleşmiş
      // listeyi merkeze yaz. Böylece iki cihazın notları da korunur.
      const remote = await fetchSnapshot(hubUrl);
      const localTombstones = await getTombstones();
      const remoteTombstones = (remote?.tombstones as Tombstone[] | undefined) ?? [];
      let merged = notesRef.current;
      let mergedTombstones = localTombstones;
      let hasChanges = false;
      if (remote) {
        const result = mergeVoiceNotes(
          notesRef.current,
          remote.notes as VoiceNote[],
          localTombstones,
          remoteTombstones
        );
        merged = result.mergedNotes;
        mergedTombstones = result.mergedTombstones;
        hasChanges = result.hasChanges;
      }

      if (hasChanges) {
        // Yerelde silinmesi gereken notlar: uzak listede olmayan veya silme
        // kaydı daha yeni olanlar.
        const mergedIds = new Set(merged.map((n) => n.id));
        for (const note of notesRef.current) {
          if (!mergedIds.has(note.id)) {
            await removeNoteData(note.id);
          }
        }
        for (const tomb of localTombstones) {
          if (!mergedTombstones.some((t) => t.id === tomb.id)) {
            await deleteTombstone(tomb.id);
          }
        }
        for (const note of merged) {
          await saveNote(note);
        }
        for (const tomb of mergedTombstones) {
          await saveTombstone(tomb);
        }
        await refreshNotes();
      }

      const pushed = await pushSnapshot(hubUrl, {
        notes: merged as unknown[],
        tombstones: mergedTombstones as unknown[],
        exportedAt: Date.now(),
      });
      if (!pushed) throw new Error('Merkeze bağlanılamadı.');

      // Kendi gönderimimizin oluşturduğu sürümü not et; poll döngüsü hemen
      // tekrar senkron başlatmasın.
      const seen = await fetchHubVersion(hubUrl);
      if (seen !== null) hubVersionRef.current = seen;

      setState((s) => ({
        ...s,
        isSyncing: false,
        lastSyncTime: Date.now(),
        error: null,
      }));
    } catch (err) {
      setState((s) => ({
        ...s,
        isSyncing: false,
        error: err instanceof Error ? err.message : 'Senkronizasyon başarısız oldu.',
      }));
    } finally {
      syncingRef.current = false;
      if (pendingSyncRef.current) {
        pendingSyncRef.current = false;
        void syncNowRef.current?.();
      }
    }
  }, [refreshNotes]);

  syncNowRef.current = syncNow;

  const connect = useCallback(
    async (input: string) => {
      const hubUrl = normalizeHubUrl(input);
      if (!hubUrl) {
        setState((s) => ({ ...s, error: 'Geçerli bir adres girin.' }));
        return;
      }

      setState((s) => ({ ...s, error: null }));
      const ok = await pingHub(hubUrl);
      if (!ok) {
        setState((s) => ({
          ...s,
          error: `Cihaz bulunamadı: ${hubUrl}. Aynı Wi-Fi ağında olduğunuzdan emin olun.`,
        }));
        return;
      }

      saveHubUrl(hubUrl);
      connectedRef.current = hubUrl;
      setState((s) => ({ ...s, connectedHubUrl: hubUrl }));
      await syncNow();
    },
    [syncNow]
  );

  const pair = useCallback(async () => {
    setState((s) => ({ ...s, error: null, discoveredHubs: [] }));
    const found = await discoverHubs();
    setState((s) => ({ ...s, discoveredHubs: found }));

    if (found.length === 0) {
      setState((s) => ({
        ...s,
        error: 'Ağdaki diğer cihaz bulunamadı. Diğer cihazın uygulamasını açın veya adresi elle girin.',
      }));
      return;
    }

    const candidates = found.filter((url) => url !== state.localHubUrl);
    const target = candidates[0];
    if (!target) {
      setState((s) => ({ ...s, error: 'Yalnızca bu cihaz bulundu.' }));
      return;
    }
    await connect(target);
  }, [connect, state.localHubUrl]);

  const forget = useCallback(() => {
    clearHubUrl();
    connectedRef.current = null;
    setState((s) => ({
      ...s,
      connectedHubUrl: null,
      lastSyncTime: null,
      error: null,
    }));
  }, []);

  // Otomatik keşif (yalnızca Tauri / aynı ağ).
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const found = await discoverHubs();
      if (cancelled) return;
      setState((s) => {
        if (s.discoveredHubs.join('|') === found.join('|')) return s;
        return { ...s, discoveredHubs: found };
      });

      // Henüz bağlı değilsek ve ağda bir masaüstü merkezi bulduysak
      // kendiliğinden bağlan (telefon tarafı).
      if (!connectedRef.current) {
        const ownUrl = localHubRef.current;
        const candidate = found.find((url) => url !== ownUrl);
        if (candidate) {
          setState((s) => ({ ...s, error: null }));
          const ok = await pingHub(candidate);
          if (ok && !connectedRef.current) {
            saveHubUrl(candidate);
            connectedRef.current = candidate;
            setState((s) => ({ ...s, connectedHubUrl: candidate }));
            await syncNowRef.current?.();
          }
        }
      }
    };
    void run();
    const timer = setInterval(() => void run(), DISCOVERY_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Periyodik ve görünürlük değişiminde otomatik senkronizasyon.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (!connectedRef.current) return;
      void syncNow();
    }, AUTO_SYNC_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible' && connectedRef.current) {
        void syncNow();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [syncNow]);

  // Merkez içeriğini sık aralıkla yokla: başka cihaz bir not ekledi/sildi/değiştirdi
  // ise sürüm artar ve bu cihaz anında senkron olur.
  useEffect(() => {
    const poll = async () => {
      const hubUrl = connectedRef.current;
      if (!hubUrl) return;
      const version = await fetchHubVersion(hubUrl);
      if (version === null) return;
      if (hubVersionRef.current === null) {
        // İlk gözlem: mevcut içeriği hemen çek.
        hubVersionRef.current = version;
        void syncNow();
        return;
      }
      if (version !== hubVersionRef.current) {
        hubVersionRef.current = version;
        void syncNow();
      }
    };
    void poll();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void poll();
    }, VERSION_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [syncNow]);

  // Yerel değişiklik olduğunda (not ekleme/silme/düzenleme) kısa süre sonra yay.
  const notesSignature = notes.map((n) => `${n.id}:${n.updatedAt}`).join('|');
  useEffect(() => {
    if (!connectedRef.current) return;
    const timer = setTimeout(() => void syncNow(), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notesSignature]);

  return {
    state,
    isConnected: !!state.connectedHubUrl,
    connect,
    pair,
    syncNow,
    forget,
  };
}
