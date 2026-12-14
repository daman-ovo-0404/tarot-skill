"""Offline spread rendering from an existing visual receipt. Never draw cards."""
import argparse
import json
from pathlib import Path
import sys

import draw

# Grid coordinates in half-cell units. Keep crossing cards separately readable.
LAYOUTS = {
    "single": [(0, 0)],
    "three": [(0, 0), (2, 0), (4, 0)],
    "moon": [(0, 0), (2, 0), (2, 2), (0, 2)],
    "diamond": [(2, 2), (2, 4), (0, 2), (4, 2), (2, 0)],
    "horseshoe": [(0, 4), (0, 2), (1, 0), (3, 0), (5, 0), (6, 2), (6, 4)],
    "celtic": [(2, 3), (4, 3), (3, 1), (3, 5), (0, 3), (6, 3),
               (8, 6), (8, 4), (8, 2), (8, 0)],
}


def label_font():
    from PIL import ImageFont
    for name in ("NotoSansCJK-Regular.ttc", "NotoSerifCJK-Bold.ttc",
                 "PingFang.ttc", "msyh.ttc"):
        try:
            return ImageFont.truetype(name, 23), True
        except OSError:
            pass
    try:
        return ImageFont.truetype("DejaVuSans.ttf", 24), False
    except OSError:
        return ImageFont.load_default(), False


def render(receipt, output):
    from PIL import Image, ImageDraw
    coords = LAYOUTS[receipt["spread"]]
    cards = receipt.get("cards", [])
    if len(cards) != len(coords) or receipt.get("deck") != "deck-v0.1":
        raise ValueError("Expected a completed visual draw")
    # Only read repository artwork, never a path supplied in a receipt.
    checked = {"cards": [dict(card=c["card"], orientation=c["orientation"]) for c in cards]}
    draw.attach_card_images(checked, allow_partial=True)
    width = 312 * (2 + max(x for x, y in coords)) // 2
    height = 494 * (2 + max(y for x, y in coords)) // 2
    sheet = Image.new("RGB", (width, height), "#1c1920")
    pen = ImageDraw.Draw(sheet)
    font, chinese = label_font()
    for i, ((x, y), card, item) in enumerate(zip(coords, cards, checked["cards"]), 1):
        left, top = x * 156 + 12, y * 247 + 10
        info = item.get("image")
        if info:
            with Image.open(info["path"]) as source:
                tile = source.convert("RGB").resize((288, 432), Image.Resampling.LANCZOS)
            if info["rotation_degrees"] == 180:
                tile = tile.transpose(Image.Transpose.ROTATE_180)
            sheet.paste(tile, (left, top))
        else:
            pen.rectangle((left, top, left + 287, top + 431), outline="#978975")
        label = f"{i:02}  {card['position']} · {card['card']} {card['orientation']}"
        if not chinese:
            label = f"{i:02}  " + ("REV" if card["orientation"] == "逆位" else "UP")
        pen.text((left + 144, top + 454), label, font=font, anchor="mm", fill="#f3e3c8")
    sheet.save(output, format="JPEG", quality=86, optimize=True, progressive=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        render(json.loads(args.receipt.read_text(encoding="utf-8")), args.output)
    except (ImportError, KeyError, ValueError, OSError) as exc:
        sys.exit(f"Render failed: {exc}. Keep the original receipt, do not redraw.")
