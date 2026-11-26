"""Genera public/og-image.png 1200x630 para Open Graph (ejecutar si se cambia el diseño)."""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "og-image.png"

W, H = 1200, 630


def main() -> None:
    img = Image.new("RGB", (W, H))
    draw = ImageDraw.Draw(img)
    top = (15, 32, 74)  # #0f204a
    bottom = (30, 58, 138)  # tuvia-primary #1E3A8A
    for y in range(H):
        t = y / (H - 1) if H > 1 else 0
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b))

    font_lg = None
    font_sm = None
    for path in (
        os.path.join(os.environ.get("WINDIR", "C:\\Windows"), "Fonts", "arial.ttf"),
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.isfile(path):
            try:
                font_lg = ImageFont.truetype(path, 86)
                font_sm = ImageFont.truetype(path, 34)
                break
            except OSError:
                continue
    if font_lg is None:
        font_lg = ImageFont.load_default()
        font_sm = font_lg

    title = "Tuvia"
    subtitle = "Control de obra en México"
    tb = draw.textbbox((0, 0), title, font=font_lg)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    sb = draw.textbbox((0, 0), subtitle, font=font_sm)
    sw = sb[2] - sb[0]
    cx, cy = W // 2, H // 2
    draw.text((cx - tw // 2, cy - th // 2 - 28), title, fill=(255, 255, 255), font=font_lg)
    draw.text((cx - sw // 2, cy + 28), subtitle, fill=(200, 216, 255), font=font_sm)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG", optimize=True, compress_level=9)
    size_kb = OUT.stat().st_size / 1024
    print(f"Wrote {OUT} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
