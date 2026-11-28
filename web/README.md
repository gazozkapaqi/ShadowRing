# Gölgehalka — Web (Three.js)

Unity projesindeki kule savunma oyununun tarayıcıda çalışan, gerçek 3B sürümü.
Oyun verisi (9 kahraman, 10 düşman, 18 bölüm, dalgalar, ekonomi) `ShadowRing/Assets/Scripts`
ve `Golgehalka/Design/balance-v1.md` ile birebir aynıdır; görsel katman baştan yazıldı.

## Çalıştırma

```bash
cd web
npm install
npm run dev      # http://localhost:5173
npm run build    # statik çıktı: web/dist (herhangi bir statik sunucuya / GitHub Pages'e atılabilir)
```

## Unity sürümünden farklar

| | Unity | Web |
|---|---|---|
| Zemin | Boyanmış 2B harita (tek resim) | Prosedürel 3B arazi: tepeler, doku karışımı (çim/toprak/kaya/kar/lav) |
| Kamera | Sabit ortografik | Perspektif; kaydır / yakınlaş / döndür |
| Işık | Tek yönlü ışık | Güneş + gökyüzü IBL, yumuşak gölgeler, ACES ton eşleme, bloom, vinyet |
| Bitki örtüsü | Serpiştirilmiş model | 150 bin rüzgârda sallanan çim tutamı, prosedürel orman, kayalar |
| Atmosfer | — | Perdeye göre sis, polen / kar / kor parçacıkları |
| Efektler | Küp/küre mermiler | Ok, balta, mızrak, büyü, zehir; parçacık patlamaları, dinamik ışık, zincir şimşek |
| Kahraman yetenekleri | "Faz 2" (yok) | Zincir şimşek, yavaşlatma, zehir, kritik, aura, altın bonusu, zırh delme |

## Yapı

- `src/data.js` — kahraman/düşman/bölüm/tema verisi
- `src/world.js` — render, arazi, bitki örtüsü, gökyüzü, post-process
- `src/game.js` — kuleler, düşmanlar, mermiler, dalgalar, ortam olayları
- `src/fx.js` — parçacıklar ve ışık havuzu · `src/ui.js` — HUD/menü (7 dil) · `src/audio.js`
- `tools/optimize-assets.sh` — Unity'deki ham GLB'leri (~600 MB) web için küçültür (~13 MB)

Modeller Meshy üretimi stilize karakterlerdir; dünya gerçekçi ışıkla çizilse de karakterlerin
kendisi çizgi-film tarzında kalır. Daha gerçekçi karakter için modellerin yeniden üretilmesi gerekir.
