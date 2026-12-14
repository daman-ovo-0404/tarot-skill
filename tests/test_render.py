import importlib.util
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import draw
import render
import self_draw


@unittest.skipUnless(importlib.util.find_spec("PIL"), "optional Pillow")
class RenderTests(unittest.TestCase):
    def test_spreads(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "sheet.jpg"
            for key in draw.SPREADS:
                result = draw.attach_card_images(draw.draw_cards(key, seed=123))
                render.render(result, out)
                with Image.open(out) as sheet:
                    self.assertEqual(sheet.format, "JPEG")
                    sheet.verify()

    def test_reveal_and_rotation(self):
        from PIL import Image, ImageChops, ImageStat
        receipt, _ = self_draw.deal("single", 123, "night")
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "sheet.jpg"
            with self.assertRaises(ValueError):
                render.render(receipt, out)
            result = self_draw.reveal("single", 123, "night", receipt["commitment"], [1])
            result["cards"][0]["orientation"] = "逆位"
            draw.attach_card_images(result)
            render.render(result, out)
            with Image.open(out) as sheet:
                tile = sheet.crop((12, 10, 300, 442))
            with Image.open(result["cards"][0]["image"]["path"]) as source:
                expected = source.resize(tile.size).rotate(180)
            self.assertLess(max(ImageStat.Stat(ImageChops.difference(tile, expected)).mean), 12)
