"""Regression tests for optional artwork output (standard library only)."""
import hashlib
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import draw


class VisualDeckTests(unittest.TestCase):
    def test_all_artwork_present_and_verified(self):
        manifest = json.loads((draw.DECK_DIR / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(len(manifest["cards"]), 78)
        self.assertEqual(set(c["engine_key"] for c in manifest["cards"]), set(draw.CARDS))
        for c in manifest["cards"]:
            data = (draw.DECK_DIR / c["path"]).read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(), c["sha256"])

    def test_visual_mode_does_not_change_draw(self):
        for mode in (None, *draw.MODES):
            with self.subTest(mode=mode):
                self.check_visual_mode(mode)

    def check_visual_mode(self, mode):
        for spread in draw.SPREADS:
            for factor in draw.TIME:
                for seed in range(30):
                    plain = draw.draw_cards(spread, seed=seed, time_factor=factor, mode=mode)
                    visual = draw.attach_card_images(draw.draw_cards(spread, seed=seed, time_factor=factor, mode=mode))
                    self.assertEqual(visual.pop("deck"), "deck-v0.1")
                    for c in visual["cards"]:
                        image = c.pop("image")
                        self.assertTrue(Path(image["path"]).is_file())
                        self.assertEqual(image["rotation_degrees"], 180 if c["orientation"] == "逆位" else 0)
                    self.assertEqual(plain, visual)


if __name__ == "__main__":
    unittest.main()
