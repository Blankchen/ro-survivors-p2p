"""畫出 wiki 卡片的通用卡面：用本專案自己的裝備圖示當主圖，每個部位一張，MVP 另有金框。
    python scripts/wiki/item-cards.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parents[2] / "ro-survivors-frontend-2026-12-02" / "assets"
SLOTS = {"weapon": (1126, "#7c4a45"), "shield": (2102, "#3f5f86"), "headgear": (2220, "#6a5a8c"), "armor": (2304, "#5c6b4a"),
         "garment": (2504, "#4b7470"), "shoes": (2404, "#86683d"), "accessory": (2604, "#8a5272")}

for slot, (item, color) in SLOTS.items():
    for suffix, edge, light in (("", "#e9e9ee", "#c9ccd6"), ("-mvp", "#f2c94c", "#d29b1f")):
        card = Image.new("RGB", (300, 400), edge)
        draw = ImageDraw.Draw(card)
        draw.rectangle((0, 0, 299, 399), outline=light, width=3)
        draw.rectangle((8, 5, 291, 20), fill="#ffffff", outline=light)
        base = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))
        for y in range(26, 392):
            k = 1.25 - .6 * (y - 26) / 366
            draw.line((7, y, 292, y), fill=tuple(min(255, int(c * k)) for c in base))
        glow = tuple(min(255, int(c * 1.45)) for c in base)
        draw.ellipse((55, 110, 245, 300), fill=glow, outline=edge, width=3)
        draw.ellipse((67, 122, 233, 288), outline=edge, width=1)
        icon = Image.open(ASSETS / f"items/{item}.png").convert("RGBA")
        box = icon.getbbox()
        icon = icon.crop(box)
        scale = min(120 // icon.width, 120 // icon.height)
        icon = icon.resize((icon.width * scale, icon.height * scale), Image.NEAREST)
        card.paste(icon, (150 - icon.width // 2, 205 - icon.height // 2), icon)
        card.quantize(64, dither=Image.Dither.NONE).save(ASSETS / f"cards/wiki-{slot}{suffix}.png", optimize=True)
