/**
 * Hava durumu istemcisi.
 *
 * Veri kaynağı: https://www.havadurumuveradar.com/ (WetterOnline altyapısı).
 * Sitenin kendi kullandığı genel API uçları doğrudan çağrılır; bu uçlar
 * CORS'a açıktır (`Access-Control-Allow-Origin: *`) ve internet dışında
 * hiçbir anahtar gerektirmez.
 *
 * Akış:
 *   1) Şehir adı → `search/geocoding` ile konum kimliği (location_id) ve
 *      koordinatlar bulunur.
 *   2) `blending/release/latest/v1` ile güncel veri sürümü alınır.
 *   3) `blending/shortcast/v1` ile anlık hava + saatlik tahmin çekilir.
 *
 * Sonuç, saatin üzerinde gösterilecek sade bir `WeatherSnapshot`'a indirgenir.
 */

const GEO_BASE = 'https://api-app.wetteronline.de';
const WEB_BASE = 'https://api-web.wo-cloud.com';
/**
 * Sitenin genel istemci anahtarları. Sunucu bu değerleri birebir beklediği
 * için URL'ye ham (encode edilmeden) eklenir; `=` işareti kodlanırsa istek
 * 401/403 ile reddedilir.
 */
const APP_KEY = 'cHdhOnNCcDlyQnprcHhrOTMrPWA=';
const DATA_KEY = 'd293ZWI6QzhMNFRINmVUbkRoVWFqYg==';

/** Ham `weather_condition_image` / `symbol` değerlerinden sadeleştirilmiş hava türü. */
export type WeatherKind =
  | 'sunny'
  | 'partly'
  | 'cloudy'
  | 'overcast'
  | 'rain'
  | 'shower'
  | 'snow'
  | 'sleet'
  | 'storm'
  | 'fog';

export interface WeatherSnapshot {
  /** Sadeleştirilmiş hava türü (animasyon seçimi için). */
  kind: WeatherKind;
  /** Gece mi? (ay/yıldız sahnesi için) */
  isNight: boolean;
  /** Ekranda gösterilecek kısa Türkçe açıklama, ör. "Parçalı bulutlu". */
  label: string;
  /** Sıcaklık (°C). */
  tempC: number;
  /** Hissedilen sıcaklık (°C), varsa. */
  feelsC?: number;
  /** Rüzgâr hızı (km/sa), varsa. */
  windKmh?: number;
  /** Yağış olasılığı (0..1), varsa. */
  precipProb?: number;
  /** Şehir adı. */
  city: string;
  /** Verinin çekildiği an (ms). */
  fetchedAt: number;
  /** Hava durumunun geçerli olduğu an (ms). */
  observedAt: number;
}

export interface WeatherLocation {
  name: string;
  region?: string;
  lat: number;
  lon: number;
  timezone: string;
  locationId: string;
  gridLat: string;
  gridLon: string;
  altitude: number;
}

export class WeatherError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WeatherError';
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new WeatherError(`Hava servisi yanıt vermedi (${res.status})`);
  }
  return (await res.json()) as T;
}

interface GeoResult {
  geoObject: {
    displayName: { primaryName: string; secondaryNames?: string[] };
    normalizedName?: string;
    latitude: number;
    longitude: number;
    altitude?: number;
    timeZone: string;
    geoObjectKey?: string;
  };
  contentKeys: {
    forecastKey: { location_id: string };
    nowcastKey?: { woGridKey: { gridLatitude: string; gridLongitude: string } };
    astroKey?: { woGridKey: { gridLatitude: string; gridLongitude: string } };
  };
}

/** Şehir adıyla konum arar (ilk sonucu döndürür). */
export async function searchCity(
  name: string,
  signal?: AbortSignal
): Promise<WeatherLocation | null> {
  const q = name.trim();
  if (!q) return null;
  const url =
    `${GEO_BASE}/search/geocoding?av=2&c=${APP_KEY}` +
    `&language=tr&region=TR&name=${encodeURIComponent(q)}` +
    `&application=pwa&mv=11`;
  const list = await getJson<GeoResult[]>(url, signal);
  if (!Array.isArray(list) || list.length === 0) return null;
  const first = list[0];
  return toLocation(first, q);
}

function toLocation(item: GeoResult, query?: string): WeatherLocation {
  const go = item.geoObject;
  const grid =
    item.contentKeys.nowcastKey?.woGridKey ?? item.contentKeys.astroKey?.woGridKey;
  const lat = roundTo(go.latitude, 0.02);
  const lon = roundTo(go.longitude, 0.016);
  // Kullanıcı "Bigadiç Osmanca" gibi mahalle/bölge adıyla aradıysa ve sonuç
  // tek bir yerleşim döndüyse, kullanıcının yazdığı adı koru; aksi halde
  // "Osmanca" gibi başka illerde de bulunan adlar karışabilir.
  const primary = go.displayName.primaryName;
  const trimmedQuery = query?.trim() ?? '';
  const label =
    trimmedQuery && trimmedQuery.toLocaleLowerCase('tr-TR') !== primary.toLocaleLowerCase('tr-TR')
      ? trimmedQuery
      : primary;
  return {
    name: label,
    region: go.displayName.secondaryNames?.find((s) => s !== go.displayName.primaryName),
    lat,
    lon,
    timezone: go.timeZone,
    locationId: item.contentKeys.forecastKey.location_id,
    gridLat: grid?.gridLatitude ?? String(lat),
    gridLon: grid?.gridLongitude ?? String(lon),
    altitude: Math.round((go.altitude ?? 0) / 50) * 50,
  };
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

interface ReleaseResponse {
  release?: string;
}

/** Güncel veri sürümünü alır. */
export async function fetchRelease(signal?: AbortSignal): Promise<string> {
  const data = await getJson<ReleaseResponse>(
    `${WEB_BASE}/blending/release/latest/v1?c=${DATA_KEY}`,
    signal
  );
  if (!data.release) throw new WeatherError('Hava verisi sürümü alınamadı');
  return data.release;
}

interface ShortcastResponse {
  current?: RawCurrent;
  nowcast_trend?: { description?: string; items?: RawHour[] };
  hours?: RawHour[];
}

interface RawCurrent {
  date?: string;
  symbol?: string;
  weather_condition_image?: string;
  air_temperature?: { celsius?: number; fahrenheit?: number };
  apparent_temperature?: { celsius?: number };
  humidity?: number;
  precipitation?: { probability?: number; type?: string };
  wind?: { speed?: { kilometer_per_hour?: { value?: string | number } } };
}

interface RawHour {
  date?: string;
  symbol?: string;
  weather_condition_image?: string;
  air_temperature?: { celsius?: number };
  precipitation?: { probability?: number; type?: string };
}

/** Konum için anlık hava durumunu çeker. */
export async function fetchWeather(
  loc: WeatherLocation,
  signal?: AbortSignal
): Promise<WeatherSnapshot> {
  const release = await fetchRelease(signal);
  const params =
    `c=${DATA_KEY}&language=tr` +
    `&timezone=${encodeURIComponent(loc.timezone)}` +
    `&location_id=${encodeURIComponent(loc.locationId)}` +
    `&latitude=${loc.lat}&longitude=${loc.lon}` +
    `&astro_latitude=${loc.gridLat}&astro_longitude=${loc.gridLon}` +
    `&altitude=${loc.altitude}` +
    `&grid_latitude=${loc.gridLat}&grid_longitude=${loc.gridLon}` +
    `&release_version=${encodeURIComponent(release)}`;
  const data = await getJson<ShortcastResponse>(
    `${WEB_BASE}/blending/shortcast/v1?${params}`,
    signal
  );
  const current = data.current;
  if (!current) throw new WeatherError('Anlık hava verisi bulunamadı');

  const temp = current.air_temperature?.celsius;
  if (typeof temp !== 'number') throw new WeatherError('Sıcaklık bilgisi yok');

  const symbol = current.symbol ?? '';
  const image = current.weather_condition_image ?? '';
  const nowcastItems = data.nowcast_trend?.items ?? [];
  const upcoming = (data.hours ?? []).slice(0, 6);

  const { kind, label: autoLabel, isNight } = classifyWeather({
    symbol,
    image,
    nowcastDescription: data.nowcast_trend?.description,
    nowcastItems,
    upcoming,
    tempC: temp,
  });

  // WetterOnline'un kendi Türkçe açıklaması varsa onu kullan (ör. "Parçalı
  // Bulutlu"); yoksa sembolden türettiğimiz etikete düş.
  const apiDesc = data.nowcast_trend?.description?.trim();
  const label =
    apiDesc && kind !== 'storm' ? capitalizeTr(apiDesc) : autoLabel;

  let precipProb = current.precipitation?.probability;
  if (typeof precipProb !== 'number') {
    const next = upcoming.find((h) => typeof h.precipitation?.probability === 'number');
    if (next) precipProb = next.precipitation?.probability;
  }

  const windRaw = current.wind?.speed?.kilometer_per_hour?.value;
  const windKmh = windRaw != null ? Number(windRaw) : undefined;

  return {
    kind,
    isNight,
    label,
    tempC: Math.round(temp),
    feelsC:
      typeof current.apparent_temperature?.celsius === 'number'
        ? Math.round(current.apparent_temperature.celsius)
        : undefined,
    windKmh: Number.isFinite(windKmh) ? windKmh : undefined,
    precipProb: typeof precipProb === 'number' ? precipProb : undefined,
    city: loc.name,
    fetchedAt: Date.now(),
    observedAt: parseDate(current.date) ?? Date.now(),
  };
}

function parseDate(value?: string): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

interface ClassifyInput {
  symbol: string;
  image: string;
  nowcastDescription?: string;
  nowcastItems: RawHour[];
  upcoming: RawHour[];
  tempC: number;
}

/**
 * Ham veriyi sade hava türüne indirger.
 *
 * WetterOnline sembolleri: ilk harf gündüz/gece (`s` güneşli, `w` az bulutlu,
 * `b` parçalı bulutlu, `m` çok bulutlu/kapalı), ardından yağış kodu gelir:
 * `r` yağmur, `s` kar, `g` fırtına, `n` karla karışık yağmur. Ör. `bwr1__`
 * parçalı bulutlu + hafif yağmur.
 */
function classifyWeather(input: ClassifyInput): {
  kind: WeatherKind;
  label: string;
  isNight: boolean;
} {
  const { symbol, image, nowcastDescription, nowcastItems, upcoming, tempC } = input;
  const desc = normalize(nowcastDescription ?? '');
  const sym = symbol.toLowerCase();
  const img = image.toLowerCase();

  // Gece mi? `weather_condition_image` "night"/"cloudy_night" der; yoksa
  // sembolün ilk harfi `m` (mond) gece demektir (ms = gündüz az bulutlu).
  const isNight = img.includes('night') || (sym.startsWith('m') && !sym.startsWith('ms'));

  // Önümüzdeki saatlerde yağış/kar/fırtına var mı?
  const upcomingTypes = new Set<string>();
  for (const h of [...nowcastItems.slice(0, 4), ...upcoming.slice(0, 3)]) {
    const t = h.precipitation?.type;
    if (t) upcomingTypes.add(t.toLowerCase());
    const s = (h.symbol ?? '').toLowerCase();
    if (s.includes('g')) upcomingTypes.add('storm');
    if (s.includes('sn')) upcomingTypes.add('snow');
  }

  // Sembol gövdesi: ilk 2 harf (ör. "so","wb","bw","bd","mb","md","mw","nb",
  // "nm","nn","ns") ve devamındaki yağış harfleri.
  //   s/w/b/m = güneş / az bulut / parçalı / çok bulut;  m başta = gece
  //   n = sis;  r = yağmur;  sn = kar;  g = gök gürültüsü;  gr = donan yağmur
  const body = sym.slice(0, 2);
  const rest = sym.slice(2);

  // Fırtına: sembolde g (gök gürültüsü) ya da açıklamada fırtına/şimşek.
  const stormSymbol =
    rest.includes('g') ||
    desc.includes('gök gürült') ||
    desc.includes('fırtına') ||
    desc.includes('şimşek');
  if (stormSymbol) {
    return { kind: 'storm', label: 'Gök gürültülü sağanak', isNight };
  }

  // Donan yağmur / karla karışık yağmur.
  if (rest.includes('gr')) {
    return { kind: 'sleet', label: 'Donan yağmur', isNight };
  }

  // Kar: sembolde sn ya da açıklamada kar.
  if (rest.includes('sn') || desc.includes('kar yağ') || desc.includes('kar yağış')) {
    return { kind: 'snow', label: 'Kar yağışlı', isNight };
  }

  // Yağmur / sağanak: sembolde r (veya s = karla karışık yağmur) ya da
  // açıklamada yağmur/sağanak.
  const rainSymbol = rest.includes('r') || rest.includes('s');
  const rainDesc =
    desc.includes('yağmur') || desc.includes('sağanak') || desc.includes('yağış');
  if (rainSymbol || rainDesc) {
    // Sağanak: "bws1" gibi tekli/sağanak; sürekli yağmur: "bwr1" gibi.
    const heavy = /[23]/.test(rest);
    if (desc.includes('sağanak') || /s[123]/.test(rest)) {
      return { kind: 'shower', label: heavy ? 'Kuvvetli sağanak' : 'Sağanak yağışlı', isNight };
    }
    // Sıcaklık sıfır civarındaysa karla karışık yağmur.
    if (tempC <= 1 && rest.includes('s')) {
      return { kind: 'sleet', label: 'Karla karışık yağmur', isNight };
    }
    return { kind: 'rain', label: heavy ? 'Kuvvetli yağmurlu' : 'Yağmurlu', isNight };
  }

  // Sis: n ile başlayan semboller (nb, nm, nn, ns) ya da açıklamada sis/pus.
  if (body.startsWith('n') || desc.includes('sis') || desc.includes('pus') || img.includes('fog')) {
    return { kind: 'fog', label: 'Sisli', isNight };
  }

  // Açık / az bulutlu / parçalı / kapalı.
  const isClearDay = body === 'so' || body === 'ms';
  const isClearNight = body === 'mo' || body === 'mm';
  if ((isClearDay || isClearNight) && !desc.includes('bulut') && !desc.includes('kapalı')) {
    return {
      kind: 'sunny',
      label: isNight ? 'Açık' : 'Güneşli',
      isNight,
    };
  }
  if (body === 'wb' || body === 'mb') {
    return { kind: 'partly', label: isNight ? 'Az bulutlu' : 'Az bulutlu', isNight };
  }
  if (body === 'bw' || body === 'mw' || img === 'cloudy' || img === 'cloudy_night') {
    return { kind: 'partly', label: 'Parçalı bulutlu', isNight };
  }
  if (body === 'bd' || body === 'md' || img === 'overcast' || desc.includes('kapalı')) {
    return { kind: 'overcast', label: 'Kapalı', isNight };
  }
  if (img === 'sunny' || img === 'night') {
    return { kind: 'sunny', label: isNight ? 'Açık' : 'Güneşli', isNight };
  }

  // Yedek: sıcaklığa göre makul bir varsayılan.
  if (tempC <= 0) return { kind: 'partly', label: 'Soğuk ve parçalı bulutlu', isNight };
  return { kind: 'partly', label: 'Parçalı bulutlu', isNight };
}

function normalize(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizeTr(text: string): string {
  if (!text) return text;
  return text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);
}
