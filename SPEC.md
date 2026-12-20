# Sesli Sticky Notes Widget - Teknik Şartname

## 📋 Proje Özeti
Windows ve Mobil (Android/iOS) platformlarda çalışan, aynı tasarıma sahip bir **sesli not alma widget'ı**. Telefon ekranı oranında (9:16) sticky notes kartları yığını olarak görünür. Kullanıcı sesle not alır, bu metne çevrilir ve her notun başında işaretlenebilir bir checkbox (tik kutucuğu) bulunur.

---

## 🎯 Temel Gereksinimler

### 1. Görsel Tasarım
- **En Boy Oranı**: 9:16 (Telefon ekranı formatı)
  - Örnek: 360×640px, 405×720px, 540×960px
- **Sticky Notes Kartları**: 
  - Hafif gölgeli, kağıt dokusundaki kartlar
  - Rastgele hafif açıyla (rotation) yerleştirilmiş
  - Üst üste yığınlanmış (z-index) görünüm
  - Her kart: sol üstte checkbox, sağ üstte sil butonu, ortada metin
- **Renk Paleti**: 
  - Pastel sarı, pembe, mavi, yeşil, turuncu (klasik sticky note renkleri)
  - Her yeni not rastgele bir renk alır
- **Tipografi**: El yazısı fontu (örn: "Patrick Hand", "Caveat", "Amatic SC")

### 2. Sesli Not Alma Akışı
```
[Yeni Not Butonu] → [Kayıt Başlar] → [Kullanıcı Konuşur] → [Durdur Butonu] 
→ [STT İşlemi] → [Yeni Kart Oluşur] → [Kart Yığınına Eklenir]
```

### 3. Kart İçeriği
- ☐ **Checkbox** (sol üst) - Tamamlandığında tik atılır, metin üstü çizili olur
- **Metin** (orta) - STT sonucu, düzenlenebilir olmalı (tıklayınca input'a dönüşür)
- 🗑 **Sil Butonu** (sağ üst) - Kartı siler
- 🎤 **Tekrar Dinle** (alt) - Orijinal ses kayıtnı oynatır

### 4. Ses Özellikleri
- **STT (Speech-to-Text)**: Web Speech API (Chrome/Edge) veya Whisper API
- **Kayıt Süresi**: Maksimum 60 saniye
- **Ses Formatı**: WebM/Opus (tarayıcı uyumlu)
- **Oynatma**: HTML5 `<audio>` element ile

---

## 🛠 Teknoloji Seçenekleri

| Seçenek | Windows | Mobil | Avantaj | Dezavantaj |
|---------|---------|-------|---------|------------|
| **PWA (Progressive Web App)** | ✅ | ✅ | Tek kod tabanı, store gerektirmez | Widget entegrasyonu zayıf |
| **Tauri v2** | ✅ | ✅ (beta) | Küçük boyut, Rust backend, native | Mobil henüz beta |
| **Electron + Capacitor** | ✅ | ✅ | Olgun ekosistem | Büyük bundle boyutu |
| **Flutter** | ✅ | ✅ | Tek kod, performanslı | Dart öğrenme eğrisi |
| **React Native + Windows** | ✅ | ✅ | Native performans | Windows desteği karmaşık |

### 🎯 Öneri: **Tauri v2 + React + TypeScript**
- Windows widget (WebView2) için mükemmel
- Mobil için Tauri v2 beta ama ilerliyor
- Tek kod tabanı, Rust backend ile native erişim
- Küçük boyut (~5-10MB)

### Alternatif: **PWA + Windows WebView2 Wrapper**
- En hızlı geliştirme
- Windows'ta `msedge-webview2` ile widget gibi davranır
- Mobilde "Add to Home Screen" ile widget hissı

---

## 📁 Proje Yapısı (Tauri v2 Önerisi)

```
voice-sticky-notes/
├── src/
│   ├── components/
│   │   ├── NoteCard.tsx          # Tek not kartı
│   │   ├── NoteStack.tsx         # Kart yığını
│   │   ├── RecordButton.tsx      # Kayıt butonu
│   │   ├── AudioPlayer.tsx       # Ses oynatıcı
│   │   └── ColorPicker.tsx       # Not rengi seçici
│   ├── hooks/
│   │   ├── useSpeechRecognition.ts
│   │   ├── useAudioRecording.ts
│   │   └── useNotes.ts           # Not state yönetimi
│   ├── stores/
│   │   └── notesStore.ts         # Zustand/Redux store
│   ├── types/
│   │   └── index.ts              # TypeScript tipleri
│   ├── utils/
│   │   ├── speechToText.ts       # STT yardımcıları
│   │   ├── audioUtils.ts         # Ses işleme
│   │   └── storage.ts            # LocalStorage/IndexedDB
│   ├── styles/
│   │   ├── globals.css
│   │   └── variables.css
│   ├── App.tsx
│   └── main.tsx
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── commands.rs           # Tauri komutları
│   │   └── audio.rs              # Ses işleme (opsiyonel)
│   ├── tauri.conf.json
│   └── Cargo.toml
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

---

## 🔧 Veri Modeli

```typescript
interface VoiceNote {
  id: string;                    // UUID
  text: string;                  // STT metni
  audioBlob: Blob | string;      // Ses verisi (base64 veya IndexedDB ref)
  audioDuration: number;         // Saniye cinsinden
  color: NoteColor;              // Kart rengi
  rotation: number;              // -3deg ile +3deg arası
  position: { x: number; y: number }; // Ekrandaki pozisyon
  isCompleted: boolean;          // Checkbox durumu
  createdAt: Date;
  updatedAt: Date;
}

type NoteColor = 'yellow' | 'pink' | 'blue' | 'green' | 'orange' | 'purple';

interface AppSettings {
  language: 'tr-TR' | 'en-US' | 'auto';
  maxRecordingTime: number;      // Default: 60
  autoSave: boolean;
  theme: 'light' | 'dark' | 'system';
}
```

---

## 🎨 UI/UX Detayları

### Ekran Düzeni (9:16 Container)
```
┌─────────────────────┐  ← 360px
│  🎤 Yeni Sesli Not  │  ← Fixed header (60px)
├─────────────────────┤
│                     │
│    ╭─────────╮      │
│    │  ☐ Not  │      │  ← NoteStack (flex, relative)
│    │  Metni  │      │     Kartlar absolute positioned
│    │     🗑  │      │
│    ╰─────────╯      │
│      ╭─────────╮    │
│      │  ☐ Başka│    │
│      │  Not... │    │
│      ╰─────────╯    │
│                     │
├─────────────────────┤
│  ⚙️  🌙  📊  🗑️     │  ← Bottom toolbar (50px)
└─────────────────────┘  ← 640px
```

### Animasyonlar
- **Kart Eklenme**: `scale(0) → scale(1.05) → scale(1)` + `rotate(random)`
- **Kart Silinme**: `scale(1) → scale(0)` + `opacity: 0`
- **Checkbox Tik**: `scale(0) → scale(1.2) → scale(1)` + checkmark draw SVG
- **Kayıt Butonu**: Pulse animasyonu (kayıt sırasında)

### Responsive Breakpoints
- **Mobil**: 360×640 - 430×932 (tam ekran)
- **Tablet**: 540×960 - 768×1366 (orta boy)
- **Windows Widget**: 360×640 - 480×854 (sabit boyutlu pencere)

---

## 🔌 Platform Spesifik Entegrasyonlar

### Windows Widget (WebView2)
- `msedge-webview2` runtime gerekli (Windows 10/11'de varsayılan)
- Kayıt defteri: `HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run` ile autostart
- Widget panel entegrasyonu: Windows 11 Widgets Board (özel URI scheme)
- Sistem tepsisi (system tray) ikonu
- Global hotkey: `Win+Alt+N` → Yeni not

### Mobil (PWA/Capacitor/Tauri)
- **PWA**: `manifest.json` + Service Worker + "Add to Home Screen"
- **Capacitor**: Native iOS/Android build, microphone permission handling
- **Tauri Mobile**: Native Rust backend, platform-specific permissions
- Arka plan kayıt: Foreground service (Android) / Background modes (iOS)

---

## 📦 Depolama Stratejisi

| Veri Türü | Depolama | Neden |
|-----------|----------|-------|
| Not metinleri + metadata | IndexedDB (idb) | Yapısal sorgulama, büyük veri |
| Ses dosyaları | IndexedDB (Blob) veya File System Access API | Büyük binary veriler |
| Ayarlar | LocalStorage | Küçük, basit key-value |
| Geçici kayıt | Memory (state) | Performans |

---

## 🗓 Geliştirme Aşamaları

### Faz 1: MVP (Hafta 1-2)
- [ ] Proje iskeleti (Vite + React + TS + Tauri)
- [ ] Temel UI: 9:16 container, NoteCard, NoteStack
- [ ] Ses kaydı (MediaRecorder API)
- [ ] Web Speech API ile STT (Chrome/Edge)
- [ ] LocalStorage/IndexedDB persist
- [ ] Checkbox + silme + renk atama

### Faz 2: Polish (Hafta 3)
- [ ] Animasyonlar (Framer Motion)
- [ ] El yazısı fontları
- [ ] Ses oynatma
- [ ] Metin düzenleme (inline edit)
- [ ] Sürükle-bırak ile sıralama
- [ ] Klavye kısayolları

### Faz 3: Platform (Hafta 4)
- [ ] Windows: WebView2 wrapper, autostart, tray, hotkey
- [ ] Mobil: PWA manifest, Capacitor/Tauri mobile build
- [ ] İzin yönetimi (mikrofon)
- [ ] Offline çalışma (Service Worker)

### Faz 4: Gelişmiş (Hafta 5+)
- [ ] Whisper API entegrasyonu (daha iyi STT)
- [ ] Bulut senkronizasyonu (Firebase/Supabase)
- [ ] Etiketleme / arama
- [ ] Dışa aktarma (TXT, PDF, Markdown)
- [ ] Widget boyutlandırma

---

## 🧪 Test Senaryoları

| Senaryo | Beklenen Sonuç |
|---------|----------------|
| Mikrofon izni verilmezse | Kullanıcıya izin isteği, graceful degradation |
| 60sn dolduğunda | Otomatik durdur, STT başlat |
| STT hata verirse | "Tanıyamadı" yazısı, manuel düzenleme imkanı |
| Uygulama kapanırken kayıt devam ediyorsa | Kayıt durdurulur, kaydedilir |
| 100+ not varsa | Virtual scrolling / lazy render |
| Farklı dillerde konuşulursa | `lang` parametresi ile tanıma |

---

## 📝 Notlar ve Kararlar

> **Tarih**: 2025-XX-XX
> **Karar**: Tauri v2 + React + TypeScript seçildi.
> **Gerekçe**: Windows'ta native widget hissi (WebView2), mobilde Tauri v2 beta ama geleceğe yatırım, tek kod tabanı, küçük boyut.

> **Alternatif**: Hızlı MVP için PWA (Vite + React) ile başlayıp, sonra Tauri'ye migrate edilebilir.

---

## 🚀 Sonraki Adımlar

1. **Teknoloji kararı ver** (Tauri vs PWA vs Electron)
2. **Proje iskeleti kur** (`npm create tauri-app` veya `npm create vite@latest`)
3. **Temel UI bileşenlerini kodla**
4. **Ses kaydı + STT entegrasyonu**
5. **Persist layer (IndexedDB)**
6. **Platform-specific build**

---

*Hazırlayan: AI Assistant*  
*Tarih: 2025*  
*Versiyon: 1.0 (Taslak)*