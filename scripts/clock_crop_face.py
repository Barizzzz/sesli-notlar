"""Saat görselinden dış kahverengi çerçeveyi kırpar; yalnızca krem kadran kalır.

Ölçümler (clock-face-original.png, 800x800): kadran merkezi (391.57, 400.05),
krem kadranın yarıçapı ~290 px. Kırpma köşeleri daire dışında kaldığı için
dairesel saydam maske uygulanır; böylece dış çerçeveden hiçbir kalıntı kalmaz.
"""
import numpy as np
from PIL import Image

SRC = "src/assets/clock-face-original.png"
OUT = "src/assets/clock-face.png"
CX, CY = 391.57, 400.05
FACE_R = 290.0
SIZE = 800

img = Image.open(SRC).convert("RGBA")
x0, y0 = CX - FACE_R, CY - FACE_R
x1, y1 = CX + FACE_R, CY + FACE_R
src = img.crop((int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))))
out = src.resize((SIZE, SIZE), Image.LANCZOS)

arr = np.asarray(out).astype(np.float32)
yy, xx = np.mgrid[0:SIZE, 0:SIZE]
rr = np.sqrt((xx - (SIZE - 1) / 2.0) ** 2 + (yy - (SIZE - 1) / 2.0) ** 2)
# Dairesel maske: r<=397 tam opak, 397..399.5 arası yumuşak kenar, dışı saydam.
alpha = np.clip((399.5 - rr) / 2.5, 0.0, 1.0) * 255.0
arr[:, :, 3] = np.minimum(arr[:, :, 3], alpha)
res = Image.fromarray(arr.astype(np.uint8), "RGBA")
res.save(OUT)
print("saved", OUT, res.size, "crop box", (round(x0), round(y0), round(x1), round(y1)))

chk = np.asarray(res).astype(np.float32)
lum = 0.299 * chk[:, :, 0] + 0.587 * chk[:, :, 1] + 0.114 * chk[:, :, 2]
a = chk[:, :, 3]
print("corner alpha:", int(a[0, 0]), int(a[0, SIZE - 1]), int(a[SIZE - 1, 0]), int(a[SIZE - 1, SIZE - 1]))
print("outer band (r 390..397) lum mean:", round(float(lum[(rr > 390) & (rr < 397)].mean()), 1),
      "darkfrac:", round(float((lum[(rr > 390) & (rr < 397)] < 90).mean()), 3))
