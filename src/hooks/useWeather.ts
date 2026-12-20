import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchWeather,
  searchCity,
  WeatherError,
  type WeatherLocation,
  type WeatherSnapshot,
} from '../utils/weather';

export interface UseWeatherOptions {
  enabled: boolean;
  city: string;
}

export interface UseWeatherReturn {
  snapshot: WeatherSnapshot | null;
  loading: boolean;
  error: string | null;
  /** Şehir değişince hemen yeniden çek. */
  refresh: () => void;
}

const STORAGE_KEY = 'weather-cache-v1';
/** Hava durumu verisi bu süre boyunca taze sayılır (20 dk). */
const FRESH_MS = 20 * 60 * 1000;
/** Hata olsa bile bu süre sonra yeniden denenir (5 dk). */
const RETRY_MS = 5 * 60 * 1000;

interface CachedWeather {
  city: string;
  snapshot: WeatherSnapshot;
}

function readCache(): CachedWeather | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWeather;
    if (!parsed?.snapshot || !parsed.city) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(data: CachedWeather): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // depolama kapalıysa yoksay
  }
}

/**
 * Saat üzerindeki hava durumu için veri sağlar.
 *
 * - Açıkken ve şehir değişince internetten çeker; başarısız olursa son
 *   başarılı veriyi (varsa) göstermeye devam eder.
 * - Ağ yoksa/çevrimdışıysa sessizce son önbelleği kullanır.
 * - Saat başına bir kez tazeleme yeterlidir; 20 dakikada bir yenilenir.
 */
export function useWeather({ enabled, city }: UseWeatherOptions): UseWeatherReturn {
  const [snapshot, setSnapshot] = useState<WeatherSnapshot | null>(() => {
    const cached = readCache();
    // Önbellekteki şehir seçili şehirle uyuşmuyorsa eski veriyi gösterme.
    if (
      cached &&
      cached.city.toLocaleLowerCase('tr-TR') === city.trim().toLocaleLowerCase('tr-TR')
    ) {
      return cached.snapshot;
    }
    return null;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const cityRef = useRef(city);
  cityRef.current = city;
  const snapshotCityRef = useRef(snapshot?.city ?? null);
  snapshotCityRef.current = snapshot?.city ?? null;

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!enabled) {
      setError(null);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    const load = async (force: boolean) => {
      const targetCity = cityRef.current.trim();
      if (!targetCity) return;

      // Şehir değiştiyse eski şehrin sıcaklığını göstermeye devam etme.
      if (
        snapshotCityRef.current &&
        snapshotCityRef.current.toLocaleLowerCase('tr-TR') !==
          targetCity.toLocaleLowerCase('tr-TR')
      ) {
        setSnapshot(null);
      }

      if (!force) {
        const cached = readCache();
        if (
          cached &&
          cached.city.toLocaleLowerCase('tr-TR') === targetCity.toLocaleLowerCase('tr-TR') &&
          Date.now() - cached.snapshot.fetchedAt < FRESH_MS
        ) {
          setSnapshot(cached.snapshot);
          setError(null);
          schedule(RETRY_MS);
          return;
        }
      }

      setLoading(true);
      try {
        let loc: WeatherLocation | null = null;
        const cachedLoc = readLocationCache(targetCity);
        if (cachedLoc) {
          loc = cachedLoc;
        } else {
          loc = await searchCity(targetCity, controller.signal);
          if (loc) writeLocationCache(targetCity, loc);
        }
        if (!loc) {
          throw new WeatherError(`"${targetCity}" için konum bulunamadı`);
        }
        const snap = await fetchWeather(loc, controller.signal);
        if (cancelled) return;
        setSnapshot(snap);
        writeCache({ city: targetCity, snapshot: snap });
        setError(null);
        setLoading(false);
        schedule(FRESH_MS);
      } catch (err) {
        if (cancelled) return;
        setLoading(false);
        // Abort hatalarını kullanıcıya gösterme.
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message =
          err instanceof WeatherError
            ? err.message
            : 'Hava durumu alınamadı (internet bağlantısını kontrol edin)';
        setError(message);
        schedule(RETRY_MS);
      }
    };

    const schedule = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load(false), ms + Math.min(5000, Math.random() * 2000));
    };

    void load(tick > 0);
    // Sekme öne gelince ve periyodik olarak tazele.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    const poll = setInterval(() => void load(false), 10 * 60 * 1000);

    return () => {
      cancelled = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, city, tick]);

  return { snapshot, loading, error, refresh };
}

const LOC_KEY = 'weather-locations-v1';

interface LocCache {
  [cityKey: string]: WeatherLocation;
}

function readLocationCache(city: string): WeatherLocation | null {
  try {
    const raw = localStorage.getItem(LOC_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as LocCache;
    return all[city.toLocaleLowerCase('tr-TR')] ?? null;
  } catch {
    return null;
  }
}

function writeLocationCache(city: string, loc: WeatherLocation): void {
  try {
    const raw = localStorage.getItem(LOC_KEY);
    const all: LocCache = raw ? (JSON.parse(raw) as LocCache) : {};
    all[city.toLocaleLowerCase('tr-TR')] = loc;
    localStorage.setItem(LOC_KEY, JSON.stringify(all));
  } catch {
    // yoksay
  }
}
