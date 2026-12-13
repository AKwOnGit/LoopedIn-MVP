# Generates public/samples/maya-homework.png (fake data). Needs Python 3 + Pillow and the
# Caveat font (SIL OFL) at scripts/fonts/Caveat.ttf.
# Run: python3 scripts/make-sample.py scripts/fonts/Caveat.ttf public/samples/maya-homework.png
import random, sys, os
from PIL import Image, ImageDraw, ImageFont

random.seed(7)
W = H = 1200
img = Image.new("RGB", (W, H), "#FBFAF4")
d = ImageDraw.Draw(img)
for y in range(150, H, 52):
    d.line([(0, y), (W, y)], fill="#C9D9EE", width=2)          # ruled lines
d.line([(110, 0), (110, H)], fill="#E7A9A9", width=3)           # margin line
f = ImageFont.truetype(sys.argv[1], 44)
fs = ImageFont.truetype(sys.argv[1], 30)
ink = "#1F2F5C"

def fallback_font():
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
              "/Library/Fonts/Arial Unicode.ttf", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
              "C:/Windows/Fonts/arial.ttf"]:
        if os.path.exists(p):
            return ImageFont.truetype(p, 30)
    return ImageFont.load_default()
arrowf = fallback_font()

def w(x, y, t, font=f, col=ink):
    x += random.randint(-2, 2); y += random.randint(-3, 3)
    parts = t.split("→")
    for i, p in enumerate(parts):
        d.text((x, y), p, font=font, fill=col); x += d.textlength(p, font=font)
        if i < len(parts) - 1:
            d.text((x + 2, y + 12), "→", font=arrowf, fill=col); x += d.textlength("→", font=arrowf) + 10

w(130, 40, "Name: Maya  ·  Grade 9 Math — Homework 3.3  ·  Nov 30", fs)
lines = [
    "1.  −7 + 4 = −3",
    "2.  (−6)(−3) = 18",
    "3.  Expand 3(x − 4) = 3x − 4",
    "4.  Expand −2(x + 5) = −2x − 10",
    "5.  Solve 2x + 5 = 17     2x = 12 → x = 6",
    "6.  Solve 3x − 7 = 11     3x = 4 → x = 4/3",
    "7.  Slope of (1, 2) and (3, 8):   m = 6/2 = 3",
    "8.  Tickets cost $12 each and one popcorn costs $5.",
    "     The total is $41. Write an equation for x tickets.",
    "     12 + 5x = 41",
]
y = 163
for i, t in enumerate(lines):
    w(130, y, t)
    y += 52 * (2 if i <= 6 else 1)
d.text((W - 330, H - 60), "sample — fake data", font=fs, fill="#C0392B")
img.save(sys.argv[2])
