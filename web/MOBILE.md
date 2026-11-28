# Gölgehalka — Mobil (Google Play / App Store)

Web oyunu [Capacitor](https://capacitorjs.com) ile yerel uygulama kabuğuna sarılıdır.
Oyun kodu tektir (`src/`); `android/` ve `ios/` yalnızca kabuktur.

- Paket kimliği: `com.golgehalka.shadowring` (Unity projesindekiyle aynı)
- Yatay kilit, tam ekran, ekran açık kalır; simge ve açılış ekranı `resources/` içinden üretilir.

## Her değişiklikten sonra

```bash
cd web
npm install
npm run mobile:sync     # web'i derler, android/ ve ios/ içine kopyalar
```

## Android (Google Play)

Gerekenler: Android Studio (JDK 21 ile gelir).

```bash
npm run mobile:android  # Android Studio'da açar
```

- **Telefonda denemek:** telefonu USB ile bağlayıp ▶ Run.
- **Mağaza paketi:** Build → Generate Signed App Bundle → yeni bir anahtar deposu (keystore) oluştur → `release` → `.aab`.
  Anahtar deposunu ve şifresini kaybetmeyin; güncelleme gönderebilmek için aynısı gerekir. Depoya eklemeyin.
- Her yüklemede `android/app/build.gradle` içindeki `versionCode` bir artırılmalıdır.
- Play Console: geliştirici hesabı (tek seferlik 25 $) → uygulama oluştur → `.aab` yükle → mağaza girişi
  (metinler için `Golgehalka/Design/store-aso.md`), içerik derecelendirme, gizlilik politikası adresi.

Android Studio olmadan da deneme paketi alınabilir: GitHub'da Actions → "Android APK" → Run workflow;
bitince çalıştırma sayfasındaki `golgehalka-debug-apk` dosyasını indirip telefona kurun.

## iOS (App Store)

Gerekenler: Mac, Xcode 16+, Apple Developer hesabı (yıllık 99 $).

```bash
npm run mobile:ios      # Xcode'da açar
```

- Xcode'da App hedefi → Signing & Capabilities → Team seçin.
- Telefonda denemek: cihazı seçip ▶ Run.
- Mağaza: Product → Archive → Distribute App → App Store Connect.

## Simge / açılış ekranı

`resources/icon.png`, `icon-foreground.png`, `icon-background.png`, `splash.png` dosyalarını değiştirip:

```bash
npm run mobile:assets
```

## Bilinen eksikler

- Unity sürümündeki reklam ve uygulama içi satın alma web/mobil sürümde yoktur.
- Müzik "Heroic Age — Kevin MacLeod (CC BY 4.0)" atfı oyun içi Krediler ekranındadır; mağaza açıklamasına da eklenmelidir.
- 3B modeller Meshy üretimidir; yayın öncesi Meshy plan lisansı doğrulanmalıdır (`Golgehalka/Design/ASSET-LICENSES.md`).
