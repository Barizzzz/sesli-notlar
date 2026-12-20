# Sesli Notlar — Kurulum ve Kullanım

## Kurulum dosyaları

| Platform | Dosya | Not |
| --- | --- | --- |
| Windows | `SesliNotlar_1.0.0_x64-setup.exe` | Önerilen (NSIS) |
| Windows | `SesliNotlar_1.0.0_x64_en-US.msi` | Alternatif (MSI) |
| Android | `SesliNotlar-android.apk` | arm64-v8a + armeabi-v7a |

Kurulum dosyaları GitHub Releases bölümündedir.

### Windows

Çift tıklayıp sihirbazı takip edin. Paket imzasız olduğu için SmartScreen uyarısı
verebilir: **"Ek bilgi" → "Yine de çalıştır"**.

### Android

APK'yı telefona kopyalayın, "Bilinmeyen kaynaklardan yüklemeye izin ver" iznini
verin ve dosyaya dokunup yükleyin. Debug anahtarıyla imzalandığı için yeni APK
eski sürümün üzerine kurulabilir (veriler korunur).

## Masaüstü widget'ı (Windows)

- Uygulama açıldığında pencere masaüstü katmanında (diğer uygulamaların altında)
  çerçevesiz durur; başlık buzlu cam kapsüldür, alt kısım saydamdır.
- Başlığın üstünde widget genişliğinde vintage duvar saati bulunur; akrep,
  yelkovan ve saniye kolu gerçek saate göre hareket eder.
- Saatin III rakamının solundaki küçük daire üzerinde cam kutulu gün penceresi
  vardır; bugünün gün sayısını gösterir.
- Saatin merkezinin altında HTC hava durumu widget'ından esinlenen canlı hava
  sahnesi bulunur: güneş ışınları döner, bulutlar süzülür, yağmur damlaları
  düşer, kar taneleri savrulur, şimşek çakar, sis katmanları sürüklenir; gece
  ise ay ve yıldızlar görünür. Sahne eski halinin iki katı büyüklüktedir.
- Sahnenin altında şehir, sıcaklık ve kısa hava açıklaması yazar. Şehir adı
  "Bigadiç Osmanca" gibi iki kelimeyse kadranda ilk kelime ("Bigadiç") ve
  sıcaklık gösterilir; tam ad ayarlarda ve ekran okuyucu metninde korunur.
- Hava verisi havaDurumuVeRadar.com (WetterOnline altyapısı) üzerinden alınır;
  internet gerekir. Ayarlar → Hava durumu bölümünden açılıp kapatılabilir veya
  şehir aranıp değiştirilebilir.
- Ayarlar → "Masaüstü widget" ile masaüstü widget'ı / normal pencere arasında
  geçiş yapılabilir.
- Widget'ın alt sınırı görev çubuğunun üst hizasına kadar uzanır.

## Android ana ekran widget'ları

Widget seçicide iki seçenek vardır:

- **Sesli Notlar** — son 3 not
- **Sesli Notlar (Tam sayfa)** — daha büyük görünüm, ekrana sığdığı kadar not

Widget'lar içerik değişince birkaç saniye içinde, ayrıca 10–15 dakikalık
güvenlik ağı zamanlayıcısıyla merkezle eşitlenir. Başlıktaki ⟳ düğmesi widget'ı
elle yeniler. Widget'tan tik atma ve "+ Yeni not" düğmesi uygulamayla çalışır;
atılan tik uygulama kapalıyken bile merkeze hemen gönderilir.

## Senkronizasyon nasıl çalışır

- İki cihaz aynı Wi-Fi ağında olmalıdır.
- Windows uygulaması açıkken yerel ağda bir merkez (port 8787) sunar.
- Telefon uygulaması açıldığında bu merkezi otomatik bulur ve bağlanır.
- Notlar iki yönlü birleştirilir; silmeler "silme kaydı" ile diğer cihaza da
  yansır.
- İnternet gerekmez.
- Bir cihazda değişiklik olduğunda merkezdeki içerik sürümü anında artar; açık
  uygulamalar bunu ~3 saniyede fark eder.

## Bilinen durumlar

- Windows widget'ında notu tıklayıp klavyeyle düzenleme bazen çalışmıyor (odak
  sorunu; açık madde). Silme, tikleme, sesli not alma ve senkronizasyon çalışıyor.
- Android'de ses kaydı ile yazıya çevirme aynı anda kullanılamaz; Ayarlar →
  "Android kayıt türü" ile seçilir.
- Metne çevrilen notlarda ses dosyası saklanmaz; Android "Ses kaydı" modunda
  ses korunur.

## Yedekleme

Dışa Aktar ve İçe Aktar düğmeleri Ayarlar → Yedekleme bölümündedir.
