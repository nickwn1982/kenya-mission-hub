"""從 LOGO 原圖自動裁切 PWA 圖示。用法：python3 scripts/make_icons.py [原圖路徑]"""
import sys
from PIL import Image, ImageDraw

SRC = sys.argv[1] if len(sys.argv) > 1 else "src-assets/logo-original.png"
OUT = "public/icons"
THEME = (185, 28, 28, 255)  # #B91C1C

im = Image.open(SRC).convert("RGBA")
w, h = im.size
# 聚焦「肯亞短宣」標題 + 孩子笑臉上緣（以 840x842 原圖比例換算，避開右上角 X 與白邊）
box = (int(w * 0.165), int(h * 0.035), int(w * 0.165) + int(w * 0.645), int(h * 0.035) + int(w * 0.645))
crop = im.crop(box).convert("RGBA")

def rounded(img, radius_ratio=0.22):
    s = img.size[0]
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * radius_ratio), fill=255)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out

def padded(img, size, pad_ratio, bg):
    canvas = Image.new("RGBA", (size, size), bg)
    inner = int(size * (1 - 2 * pad_ratio))
    canvas.alpha_composite(img.resize((inner, inner), Image.LANCZOS), (int(size * pad_ratio),) * 2)
    return canvas

for s in (192, 512):
    # any：圓角 + 透明安全邊距
    any_icon = padded(rounded(crop), s, 0.04, (0, 0, 0, 0))
    any_icon.save(f"{OUT}/icon-{s}.png", optimize=True)
    # maskable：主體落在 80% 安全區，外圍填主題紅
    padded(crop, s, 0.10, THEME).save(f"{OUT}/maskable-{s}.png", optimize=True)

# iOS：不可透明，系統自行圓角
crop.convert("RGB").resize((180, 180), Image.LANCZOS).save(f"{OUT}/apple-touch-icon.png", optimize=True)
crop.convert("RGB").resize((32, 32), Image.LANCZOS).save("public/favicon.png", optimize=True)
# App 內頁首用的小橫幅（標題區）
im.crop((int(w*0.01), int(h*0.01), int(w*0.905), int(h*0.36))).convert("RGB").resize((720, int(720 * (h*0.35) / (w*0.895))), Image.LANCZOS).save("public/icons/banner.jpg", quality=82)
print("icons ok", box)
