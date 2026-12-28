"""Packs the drawings of the room into public/room, as pictures the page can load."""
import os

import numpy as np
import OpenEXR
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "room")
NAMES = {"0-sun1f": "sunfar", "0-lampf": "lampfar", "blank-far": "wall-far", "blank-sun1f": "wall-sunfar", "blank-lampf": "wall-lampfar"}
# The brightest value each kind of drawing can hold. The shader in room.js undoes this.
BRIGHTEST = [("sunfar", 0.5), ("lampfar", 0.4), ("sky", 1.0), ("far", 0.25), ("sun", 6.0), ("lamp", 1.6)]


def save(pixels, name, quality):
    Image.fromarray(pixels.astype("uint8")).convert("RGB").save(os.path.join(OUT, name + ".webp"), quality=quality, method=6)


os.makedirs(OUT, exist_ok=True)
for file in sorted(os.listdir(os.path.join(HERE, "drawings"))):
    name = NAMES.get(file[:-4], file[:-4])
    picture = OpenEXR.File(os.path.join(HERE, "drawings", file)).channels()["RGBA"].pixels.astype(np.float32)
    top = next(value for key, value in BRIGHTEST if key in name)
    light = np.sqrt(np.clip(picture[..., :3] / top, 0, 1)) * 255
    save((light + np.random.rand(*light.shape)).clip(0, 255), name, 84)  # a little noise hides bands
    if name.endswith("-sky"):  # the holes in this drawing are the window glass
        save((1 - picture[..., 3].clip(0, 1)) * 255, name.replace("sky", "glass"), 86)
