"""Linkteki saatin fotoğrafından sabit akrep/yelkovanı temizler.

- Eller, merkez deliğine bağlı koyu bileşendir (rakamlarla karışmaz).
- Maske genişletilip Telea inpainting ile krem kadran dokusuyla doldurulur.
- Kadran dairesi dışı saydam yapılır; sonuç `src/assets/clock-face.png`.
"""
import math
from collections import deque

import cv2
import numpy as np
from PIL import Image

SRC = "clock-ref.jpg"
OUT_PNG = "src/assets/clock-face.png"
OUT_DEBUG = "clock-face-debug.png"

img = cv2.imread(SRC, cv2.IMREAD_COLOR)
h, w = img.shape[:2]
bgr = img.astype(np.float32)
lum = 0.299 * bgr[:, :, 2] + 0.587 * bgr[:, :, 1] + 0.114 * bgr[:, :, 0]

# Clock geometry from earlier analysis: bounding box of non-white pixels.
nonwhite = lum < 235
ys, xs = np.where(nonwhite)
cx = (xs.min() + xs.max()) / 2.0
cy = (ys.min() + ys.max()) / 2.0
outer_r = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2.0
print("center=(%.1f, %.1f) outer_r=%.1f" % (cx, cy, outer_r))

yy, xx = np.mgrid[0:h, 0:w]
r = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)

# 1) Koyu pikseller (kadran içi). Rakamlar merkezle bağlantısızdır.
dark = (lum < 140) & (r < outer_r * 0.75)

# 2) Merkeze bağlı bileşenleri bul (eller + merkez deliği).
visited = np.zeros_like(dark, dtype=bool)
hand_mask = np.zeros_like(dark, dtype=bool)
for y in range(h):
    for x in range(w):
        if not dark[y, x] or visited[y, x]:
            continue
        dq = deque([(y, x)])
        visited[y, x] = True
        pix = []
        touches_center = False
        while dq:
            cy2, cx2 = dq.popleft()
            pix.append((cx2, cy2))
            if math.hypot(cx2 - cx, cy2 - cy) < 30:
                touches_center = True
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy2 + dy, cx2 + dx
                    if 0 <= ny < h and 0 <= nx < w and dark[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        dq.append((ny, nx))
        if touches_center and len(pix) > 80:
            for (px, py) in pix:
                hand_mask[py, px] = True

print("hand mask pixels:", int(hand_mask.sum()))

# 3) Merkez deliği + kenar halesi için maskeyi genişlet.
mask = (hand_mask.astype(np.uint8) * 255)
hub = ((r < 46)).astype(np.uint8) * 255
mask = cv2.bitwise_or(mask, hub)
kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
mask = cv2.dilate(mask, kernel, iterations=1)

# 4) Inpaint.
inpainted = cv2.inpaint(img, mask, 6, cv2.INPAINT_TELEA)

# 5) Saydam-radyal kırpma.
pad = 6
radius = outer_r + pad
size = int(round(radius * 2))
x0 = int(round(cx - radius))
y0 = int(round(cy - radius))
crop = inpainted[y0:y0 + size, x0:x0 + size].copy()
rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
alpha = np.zeros((size, size), dtype=np.uint8)
cyy, cxx = np.mgrid[0:size, 0:size]
rr = np.sqrt((cxx - radius) ** 2 + (cyy - radius) ** 2)
alpha[rr <= radius - 2] = 255
rgba = np.dstack([rgb, alpha])

# 6) Çıkışı 800 px'e küçült (widget ~304 px genişlikte gösteriyor).
pil = Image.fromarray(rgba, "RGBA")
pil = pil.resize((800, 800), Image.LANCZOS)
pil.save(OUT_PNG)
print("saved", OUT_PNG, pil.size)

# Hata ayıklama: maskeyi ve sonucu kaydet.
dbg = img.copy()
dbg[mask > 0] = (0, 0, 255)
cv2.imwrite(OUT_DEBUG, dbg)
cv2.imwrite("clock-face-inpainted.png", inpainted)

# Kalan koyu piksel sayısı (eller bölgesinde).
lum2 = 0.299 * inpainted[:, :, 2] + 0.587 * inpainted[:, :, 1] + 0.114 * inpainted[:, :, 0]
inner_dark = (lum2 < 120) & (r > 60) & (r < outer_r * 0.72)
print("remaining dark inside hand zone:", int(inner_dark.sum()))
