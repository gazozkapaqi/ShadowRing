#!/usr/bin/env bash
# Unity projesindeki ham Meshy GLB'lerini (8-10 MB) web için küçültür (~0.3-0.8 MB):
# 1024px WebP doku + meshopt sıkıştırma. Çıktı: web/public/models
# Kullanım: cd web && bash tools/optimize-assets.sh
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=../ShadowRing/Assets
OUT=public/models
mkdir -p "$OUT"
GT="npx gltf-transform"

opt() { # in out size
  [ -f "$2" ] && return 0
  $GT optimize "$1" "$2" --texture-compress webp --texture-size "$3" \
      --compress meshopt --simplify false --flatten false --join false >/dev/null
  echo "ok $(basename "$2") $(du -k "$2" | cut -f1)KB"
}

HEROES="baldric borin elwin faelyn kael milo pip ravox sylwen"
for h in $HEROES; do
  opt "$SRC/Models/Rigged/${h}_idle.glb" "$OUT/${h}.glb" 1024
  # saldırı dosyasından yalnızca animasyon lazım: dokuyu 8px'e indir
  opt "$SRC/Models/Rigged/${h}_attack.glb" "$OUT/${h}_attack.glb" 8
done
for e in malketh molgroth shroud_king; do
  opt "$SRC/Models/Rigged/${e}_walk.glb" "$OUT/${e}.glb" 1024
done
for e in void_spawn wolfrider bloodclaw sky_terror stone_behemoth morwen zarok; do
  opt "$SRC/Models/Characters/${e}.glb" "$OUT/${e}.glb" 1024
done
for m in act1_trees act1_watchtower act2_gate act2_wall act3_rocks act3_spire tier1_base tier2_base tier3_base; do
  opt "$SRC/Models/Env/${m}.glb" "$OUT/${m}.glb" 1024
done

cp -n "$SRC"/Audio/*.wav "$SRC"/Audio/*.mp3 public/audio/
cp -n "$SRC"/Textures/*.jpg public/textures/
cp -n ../Golgehalka/Localization/*.json public/locales/
du -sh public
