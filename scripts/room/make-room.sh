#!/bin/sh
# Draws every light and stage of the room, then packs them for the page.
# It takes about an hour on four processor cores. Drawings that exist are kept.
#   pip install bpy OpenEXR numpy pillow
set -e
cd "$(dirname "$0")"
mkdir -p models drawings
for name in SheenChair DiffuseTransmissionPlant GlassVaseFlowers; do
  [ -f "models/$name.glb" ] || curl -fsSL -o "models/$name.glb" "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/$name/glTF-Binary/$name.glb"
done
{
  for stage in 0 1 2 3 4 5; do
    for layer in sky far sun0 sun1 sun2 sun3 lamp; do
      [ "$layer" = lamp ] && [ "$stage" -gt 3 ] || echo "$stage $layer"
    done
  done
  printf '%s\n' '0 sun1f' '0 lampf' 'blank far' 'blank sun1f' 'blank lampf'
} | xargs -P 2 -L 1 sh -c '[ -f "drawings/$0-$1.exr" ] || python3 scene.py "drawings/$0-$1.exr" "$0" "$1" 100 30 2 half'
python3 encode.py
