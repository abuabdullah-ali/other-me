"""Prepares the city photos for the page.

For each photo in photos-original this writes public/photos/<id>.jpg and
public/scenes/<id>.jpg. A scene file is not a picture. Its colours say, for each
point: red = sky, green = a window that can light up, blue = how near it is.
It also notes in data/photos.json where to look and which photos are evening ones.

Needs: pip install onnxruntime opencv-contrib-python-headless numpy
Run:   python scripts/make-scenes.py            (only what is missing)
       python scripts/make-scenes.py porto      (these again)
"""
import json
import sys
import urllib.request
from pathlib import Path

import cv2
import numpy as np
import onnxruntime

ROOT = Path(__file__).resolve().parent.parent
MODEL = "https://github.com/isl-org/MiDaS/releases/download/v2_1/model-f6b98070.onnx"  # MIT licence
SIZE = 1600


def depth_of(image, session):
    """How near each point is, from 0 (far) to 1 (near)."""
    x = cv2.cvtColor(cv2.resize(image, (384, 384), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB) / 255
    x = ((x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).astype(np.float32).transpose(2, 0, 1)[None]
    d = session.run(None, {session.get_inputs()[0].name: x})[0].squeeze()
    d = (d - d.min()) / (d.max() - d.min())
    return cv2.resize(d, image.shape[1::-1], interpolation=cv2.INTER_CUBIC).clip(0, 1)


def joined_to(edge, mask):
    """The parts of a mask that reach the first (0) or last (-1) row."""
    _, labels = cv2.connectedComponents(mask.astype(np.uint8))
    reached = np.unique(labels[edge])
    return np.isin(labels, reached[reached > 0])


def thin_parts(gray, land):
    """Spires and masts that stand on the skyline, which are too thin for the depth model."""
    row = np.ones((1, 15), np.uint8)
    t = np.maximum(cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, row), cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, row))
    t = cv2.morphologyEx((t > 12).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 1)))
    t = cv2.morphologyEx(t, cv2.MORPH_OPEN, np.ones((25, 1)))
    _, labels = cv2.connectedComponents(t)
    touching = np.unique(labels[cv2.dilate(land.astype(np.uint8), np.ones((25, 5))) > 0])
    return np.isin(labels, touching[touching > 0])


def sky_of(image, depth):
    h, w = depth.shape
    small, near = cv2.resize(image, (w // 2, h // 2)), cv2.resize(depth, (w // 2, h // 2))
    marks = np.full(near.shape, cv2.GC_PR_BGD, np.uint8)
    marks[near < 0.09] = cv2.GC_PR_FGD
    marks[near > 0.3] = cv2.GC_BGD
    top = near[: max(2, h // 40)]
    if (top < 0.15).mean() < 0.25:
        return np.zeros((h, w), np.float32)  # The photo shows no sky.
    marks[: top.shape[0]][top < 0.15] = cv2.GC_FGD
    cv2.setRNGSeed(1)
    cv2.grabCut(small, marks, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    sky = joined_to(0, (marks == cv2.GC_FGD) | (marks == cv2.GC_PR_FGD))
    sky = ~joined_to(-1, ~sky)  # Dark clouds are sky too.
    sky = cv2.ximgproc.guidedFilter(image.astype(np.float32) / 255, cv2.resize(sky.astype(np.float32), (w, h)), 8, 1e-4)
    sky = cv2.dilate(((sky - 0.15) / 0.7).clip(0, 1), np.ones((5, 5)))
    thin = thin_parts(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), sky < 0.47) & (sky > 0.12)
    sky *= 1 - (cv2.GaussianBlur(thin.astype(np.float32), (0, 0), 0.8) * 1.3).clip(0, 1)
    # A river that looks like sky is not sky.
    return sky * cv2.dilate(joined_to(0, sky > 0.35).astype(np.uint8), np.ones((5, 5)))


def windows_of(image, sky):
    """Small dark shapes on brighter walls, but not leaves and not ripples."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    dark = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, np.ones((13, 11), np.uint8)).astype(np.float32) / 255
    hue, strength, _ = cv2.split(cv2.cvtColor(image, cv2.COLOR_BGR2HSV))
    leaves = cv2.GaussianBlur(((hue > 32) & (hue < 85) & (strength > 50)).astype(np.float32), (0, 0), 3)
    w = ((dark - 0.14) * 4).clip(0, 1) * (1 - cv2.dilate(sky, np.ones((9, 9)))) * (1 - leaves)
    _, labels, stats, _ = cv2.connectedComponentsWithStats((w > 0.24).astype(np.uint8))
    good = (stats[:, 2] <= 1.6 * stats[:, 3]) & (stats[:, 4] >= 5) & (stats[:, 4] < 2600)
    good[0] = False
    return w * good[labels]


def main():
    originals, wanted = ROOT / "photos-original", sys.argv[1:]
    credits = json.loads((ROOT / "data/photos.json").read_text())
    todo = [i for i in credits if (originals / f"{i}.jpg").exists() and (i in wanted if wanted else not (ROOT / f"public/scenes/{i}.jpg").exists())]
    model = originals / "midas.onnx"
    if not model.exists():
        urllib.request.urlretrieve(MODEL, model)
    session = onnxruntime.InferenceSession(str(model))
    for folder in ("photos", "scenes"):
        (ROOT / "public" / folder).mkdir(exist_ok=True)
    for city in todo:
        image = cv2.imread(str(originals / f"{city}.jpg"))
        scale = SIZE / max(image.shape[1], image.shape[0])
        if scale < 1:
            image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        depth = depth_of(image, session)
        sky = sky_of(image, depth)
        windows = windows_of(image, sky)
        land = sky < 0.5
        # Look at the highest thing on the skyline, but never at the very edge.
        height = np.where(land.any(0), image.shape[0] - land.argmax(0), 0).astype(np.float32)
        w = len(height)
        focus = (w // 4 + height[w // 4 : w * 3 // 4].argmax()) / w
        brightness = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).mean() / 255
        credits[city] |= {"shape": round(image.shape[1] / image.shape[0], 3), "focus": round(float(focus), 2), "evening": bool(brightness < 0.3)}
        cv2.imwrite(str(ROOT / f"public/photos/{city}.jpg"), image, [cv2.IMWRITE_JPEG_QUALITY, 78, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
        scene = np.dstack([depth, windows, sky]) * 255
        cv2.imwrite(str(ROOT / f"public/scenes/{city}.jpg"), scene.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
        print(city, credits[city]["focus"], f"sky {1 - land.mean():.0%}", "evening" if credits[city]["evening"] else "", flush=True)
    (ROOT / "data/photos.json").write_text(json.dumps(credits, indent=1, ensure_ascii=False) + "\n")


main()
