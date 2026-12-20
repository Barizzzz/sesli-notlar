# Sesli Notlar

Windows masaüstü widget'ı ve Android uygulaması olarak çalışan, sesle not alma uygulaması.
Vintage bir duvar saati kadranı, üzerinde canlı hava durumu sahnesi ve altında yapışkan notlar.

![Sesli Notlar saat ve hava durumu](docs/saat-hava.png)

## Özellikler

- **Sesli not**: mikrofondan kayıt → yazıya çevirme (Web Speech API / Android konuşma servisi) veya yalnızca ses kaydı.
- **Yapışkan notlar**: renkli, hafif eğik balonlar; tik atma, düzenleme, silme, sesi tekrar dinleme.
- **Vintage duvar saati**: krem kadran, canlı akrep/yelkovan/saniye kolu, cam kutulu gün penceresi.
- **Canlı hava durumu**: kadran üzerinde güneş, bulut, yağmur, kar, şimşek ve sis sahneleri; gece için ay ve yıldızlar.
  Veri kaynağı havaDurumuVeRadar.com (WetterOnline altyapısı) üzerinden alınır.
- **Masaüstü widget'ı (Windows)**: çerçevesiz, saydam, diğer pencerelerin altında duran widget; başlık buzlu cam kapsül.
- **Android ana ekran widget'ları**:
  - "Sesli Notlar" — son 3 not
  - "Sesli Notlar (Tam sayfa)" — ekrana sığdığı kadar not
- **Yerel ağ senkronizasyonu**: iki cihaz aynı Wi-Fi ağındayken notlar iki yönlü birleştirilir; internet gerekmez.
- **Yedekleme**: notları JSON olarak dışa/içe aktarma.
- **PWA**: tarayıcıda da çalışabilir (`npm run build` → `dist/`).

| Hava sahnesi (yakın) | Animasyon |
| --- | --- |
| ![Hava sahnesi](docs/hava-yakin.png) | ![Hava animasyonu](docs/hava-animasyon.gif) |

## Kurulum (kullanıcılar için)

Hazır kurulum dosyaları [Releases](https://github.com/Barizzzz/sesli-notlar/releases/latest) bölümündedir:

- **Windows**: [SesliNotlar_1.0.0_x64-setup.exe](https://github.com/Barizzzz/sesli-notlar/releases/download/v1.0.0/SesliNotlar_1.0.0_x64-setup.exe) (önerilen) veya [SesliNotlar_1.0.0_x64_en-US.msi](https://github.com/Barizzzz/sesli-notlar/releases/download/v1.0.0/SesliNotlar_1.0.0_x64_en-US.msi)
- **Android**: [SesliNotlar-android.apk](https://github.com/Barizzzz/sesli-notlar/releases/download/v1.0.0/SesliNotlar-android.apk) (arm64-v8a + armeabi-v7a)

Kurulum ve kullanım ayrıntıları: [docs/KURULUM.md](docs/KURULUM.md)

> Windows kurulum paketi imzasız olduğu için SmartScreen uyarısı verebilir:
> "Ek bilgi" → "Yine de çalıştır".
> Android APK debug anahtarıyla imzalanmıştır; "Bilinmeyen kaynaklara izin ver" gerektirir.

## Geliştirme

Gereksinimler: Node.js 18+, Rust (Tauri v2), Windows'ta WebView2, Android için JDK 17 + Android SDK/NDK.

```bash
npm install
npm run dev            # tarayıcıda geliştirme (http://localhost:5173)
npm run build          # üretim derlemesi (dist/)
npm run tauri dev      # Tauri masaüstü geliştirme
```

### Windows derlemesi

```bash
npx tauri build                 # exe + NSIS setup + MSI
# veya sadece exe:
npx tauri build --no-bundle
```

Çıktılar: `src-tauri/target/release/app.exe`,
`src-tauri/target/release/bundle/nsis/`, `src-tauri/target/release/bundle/msi/`

### Android derlemesi

```powershell
$env:JAVA_HOME="C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot"
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:NDK_HOME="$env:ANDROID_HOME\ndk\28.0.12433566"

npx tauri android build --apk --debug --target aarch64 armv7
```

APK: `src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`

## Proje yapısı

```
src/
  components/        AnalogClock, WeatherScene, NoteStack, NoteCard, SettingsPanel, ...
  hooks/             useNotes, useWeather, useAudioRecording, useSpeechRecognition, useSync
  utils/             weather, storage, lanSync, bluetoothSync, desktopWidget, androidWidget, ...
  styles/            globals, variables, components
  assets/            clock-face.png
src-tauri/
  src/               Rust tarafı (widget penceresi, LAN merkezi, Android köprüleri)
  gen/android/       Android native proje (Kotlin widget/servisler, manifest, kaynaklar)
  tauri.conf.json
scripts/             geliştirme/doğrulama yardımcıları (CDP ekran görüntüsü, hava animasyonu GIF)
docs/                ekran görüntüleri ve kurulum notları
```

### Hava durumu

- `src/utils/weather.ts`: WetterOnline API istemcisi (geocoding, release, shortcast), hava türü sınıflandırması.
- `src/hooks/useWeather.ts`: 20 dk önbellek, şehir değişince yenileme, çevrimdışı son veriyi gösterme.
- `src/components/WeatherScene.tsx`: CSS animasyonlu SVG sahneleri (gündüz/gece).
- Kadranda şehir adının ilk kelimesi gösterilir (ör. "Bigadiç Osmanca" → "Bigadiç"); tam ad erişilebilirlik metninde korunur.

## Bilinen durumlar

- Windows widget'ında notu tıklayıp klavyeyle düzenleme bazen çalışmıyor (odak sorunu).
- Android'de ses kaydı ile yazıya çevirme aynı anda kullanılamaz; Ayarlar → "Android kayıt türü" ile seçilir.
- Metne çevrilen notlarda ses dosyası saklanmaz.

## Lisans

Bu proje kişisel kullanım için geliştirilmiştir. Lisans eklenmemiştir; yeniden dağıtım için lütfen sahibiyle iletişime geçin.
