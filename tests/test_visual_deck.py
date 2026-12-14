"""Regression tests for default artwork output (standard library only)."""
import hashlib
import json
from pathlib import Path
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import draw


class VisualDeckTests(unittest.TestCase):
    def test_all_artwork_present_and_verified(self):
        manifest = json.loads((draw.DECK_DIR / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(len(manifest["cards"]), 78)
        self.assertEqual(set(c["engine_key"] for c in manifest["cards"]), set(draw.CARDS))
        self.assertEqual(len({c["description"] for c in manifest["cards"]}), 78)
        for c in manifest["cards"]:
            self.assertTrue(c["description"].strip())
            data = (draw.DECK_DIR / c["path"]).read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(), c["sha256"])

    def test_default_cli_and_text_opt_out(self):
        for mode in (None, *draw.MODES):
            cmd = [sys.executable, "-X", "utf8", str(Path(draw.__file__)), "--spread", "single",
                   "--seed", "3", "--time-factor", "morning"]
            if mode:
                cmd.extend(["--mode", mode])
            plain = json.loads(subprocess.check_output(cmd + ["--deck", "text"]))
            self.assertEqual(plain, draw.draw_cards("single", "", 3, "morning", mode=mode))
            visual = json.loads(subprocess.check_output(cmd))
            self.assertEqual(visual, draw.attach_card_images(plain))
            if mode == "uniform":
                moon = visual["cards"][0]
                self.assertEqual((moon["card"], moon["orientation"]), ("月亮", "正位"))
                self.assertIn("灯笼", moon["image"]["description"])

    def test_partial_deck_preserves_unaffected_images(self):
        original = draw.draw_cards("three", "", 123, "night")
        with tempfile.TemporaryDirectory() as temp:
            deck = Path(temp)
            src = draw.DECK_DIR
            shutil.copy(src / "manifest.json", deck)
            # The first image is valid, the second corrupt and the last absent.
            shutil.copy(src / "major-03.jpg", deck)
            (deck / "major-19.jpg").write_bytes(b"wrong checksum")
            result = draw.draw_cards("three", "", 123, "night")
            with self.assertRaisesRegex(ValueError, "checksum mismatch"):
                draw.attach_card_images(result, deck)
            self.assertEqual(original, result)
            draw.attach_card_images(result, deck, allow_partial=True)
            warning = result.pop("visual_warning")
            self.assertIn("太阳", warning)
            self.assertIn("星币七", warning)
            self.assertEqual(result.pop("deck"), "deck-v0.1")
            self.assertTrue(result["cards"][0].pop("image")["description"])
            self.assertEqual(original, result)

    def test_cli_without_usable_manifest(self):
        with tempfile.TemporaryDirectory() as temp:
            # Run the real CLIs against an isolated, incomplete installation.
            root = Path(temp)
            scripts = root / "scripts"
            scripts.mkdir()
            for name in ("draw.py", "self_draw.py"):
                shutil.copy(Path(draw.__file__).with_name(name), scripts)

            def run(name, *args):
                return json.loads(subprocess.check_output(
                    [sys.executable, "-X", "utf8", str(scripts / name), *args],
                    env=dict(os.environ, TMPDIR=temp, TEMP=temp, TMP=temp)))

            # Recover an automatically seeded draw using its returned metadata.
            auto = run("draw.py", "--spread", "diamond", "--mode", "uniform")
            self.assertTrue(auto.pop("visual_warning"))
            self.assertEqual(auto, draw.draw_cards("diamond", "", auto["seed"],
                                                    auto["time_factor"], mode="uniform"))
            deck = root / "assets" / "deck-v0.1"
            deck.mkdir(parents=True)
            (deck / "manifest.json").write_text("not json", encoding="utf-8")
            receipt = run("self_draw.py", "prepare", "--spread", "three")
            self.assertNotIn("cards", receipt)
            args = ["--commitment", receipt["commitment"], "--picks", "17", "3", "52"]
            picked = run("self_draw.py", "reveal", *args)
            self.assertTrue(picked.pop("visual_warning"))
            replay = run("self_draw.py", "replay", "--spread", "three", "--seed", str(picked["seed"]),
                         "--time-factor", picked["time_factor"], "--deck", "text", *args)
            self.assertEqual(picked, replay)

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
                    url = visual.pop("spread_url")
                    self.assertTrue(url.startswith("https://tarot-notes.pages.dev/#v1/" + spread + "/"))
                    self.assertEqual(len(url.split("/")[-1].split(".")), len(plain["cards"]))
                    for c in visual["cards"]:
                        image = c.pop("image")
                        self.assertTrue(Path(image["path"]).is_file())
                        self.assertEqual(image["rotation_degrees"], 180 if c["orientation"] == "逆位" else 0)
                    self.assertEqual(plain, visual)


if __name__ == "__main__":
    unittest.main()
