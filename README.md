# 🚗 Şəhər Sürücüsü 3D — Açıq Dünya Maşın Oyunu

Bakıdan ilhamlanan nəhəng **3D açıq dünya** şəhərində sərbəst sürüş oyunu. Mobil (Android APK) və brauzer üçün.

## 📲 APK yüklə

👉 **[Ən son APK-nı yüklə](../../releases/latest/download/SeherSurucusu3D.apk)**

və ya [Releases](../../releases) səhifəsinə keçin.

Quraşdırma: APK-nı açın → "Naməlum mənbələrə icazə ver" → Quraşdır.

## ✨ Xüsusiyyətlər

- 🏙️ **Prosedur 3D şəhər** — 100 məhəllə: göydələnlər, ofislər, yaşayış binaları, evlər, parklar
- 🔥 **Alov Qüllələri** (gecə alovlanır), 🏰 **Qız Qalası** və İçərişəhər divarları, 📡 Teleqüllə
- 🌊 **Bulvar** — palmalar, işıqlı **Ferris çarxı**, Xəzər dənizi
- 🏟️ Stadion, 🌾 ferma, 🌬️ külək turbinləri, ⛰️ dağlar, kənar avtomobil yolu
- 🚗 **6 maşın**: Səyyah, Bakı Taksi, Polis (sirena!), Qafqaz 4x4, Xəzər GT, Alov X — rəngləmə ilə
- 🚦 **Trafik** — AI maşınlar yolları izləyir, kəsişmələrdə dönür
- 🏁 **Missiyalar**: küçə yarışı, taksi sifarişləri
- 🚀 Tramplinlər, 🔥 drift xalları, 📸 sürət kameraları, 🪙 sikkələr, ⚡ nitro
- 🌗 Gecə-gündüz dövrü, ulduzlar, küçə işıqları, fənərlər
- 🗺️ Mini-xəritə, 4 kamera rejimi, sintez edilmiş mühərrik səsləri

## 🎮 İdarəetmə

**Telefon:** ◀ ▶ sükan · QAZ / ƏYLƏC pedalları · 🔥 nitro · 🅿️ əl əyləci (drift) · 📯 siqnal · (istəyə görə telefonu əyməklə sükan)

**Klaviatura:** W/↑ qaz · S/↓ əyləc · A/D sükan · Space drift · Shift nitro · H siqnal · C kamera · R bərpa · L sirena · P fasilə

## 🛠️ Texnologiyalar

React + TypeScript + Vite + Tailwind CSS + Three.js · Capacitor (Android) · GitHub Actions ilə avtomatik APK

```bash
npm install
npm run dev        # brauzerdə oyna
npm run build      # web build
npx cap sync android && cd android && ./gradlew assembleDebug   # APK
```

Hər `main` budağına push zamanı GitHub Actions avtomatik APK yığır və Releases-ə yükləyir.
