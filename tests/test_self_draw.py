"""Fixed face-down numbering, precommitted orientation, CLI lifecycle and replay."""
import json
from math import sqrt
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
import self_draw as pick


class PickTests(unittest.TestCase):
    def test_replay_fixture_and_order(self):
        token = "45b779c7b4f1ead7984bf6a2ab766427e870a10eee3fa2d1dd1591dbc8e51c7f"
        result = pick.reveal("three", 123, "night", token, [17, 3, 52])
        cards = result["cards"]
        self.assertEqual([(c["card"], c["orientation"]) for c in cards],
                         [("圣杯骑士", "逆位"), ("权杖八", "正位"), ("星币八", "正位")])
        other = pick.reveal("three", 123, "night", token, [52, 17, 3])
        for before, after in zip([cards[2], cards[0], cards[1]], other["cards"]):
            self.assertEqual(before["card"], after["card"])
            self.assertEqual(before["orientation"], after["orientation"])

    def test_spreads_and_visual(self):
        deck = pick.shuffled_deck(0)
        self.assertEqual(len(deck), 78)
        self.assertEqual(set(c for c, _ in deck), set(pick.draw.CARDS))
        for spread in pick.draw.SPREADS:
            for factor in pick.draw.TIME:
                public, original = pick.deal(spread, 0, factor)
                self.assertEqual(original, deck)
                slots = list(range(78, 78-public["count"], -1))
                args = (spread, 0, factor, public["commitment"], slots)
                text = pick.reveal(*args)
                self.assertEqual(text["picks"], slots)
                self.assertEqual([c["position"] for c in text["cards"]], public["positions"])
                self.assertEqual([c["card"] for c in text["cards"]], [deck[i-1][0] for i in slots])
                visual = pick.draw.attach_card_images(pick.reveal(*args))
                self.assertEqual(visual.pop("deck"), "deck-v0.1")
                self.assertIn("/#v1/" + spread + "/", visual.pop("spread_url"))
                for c in visual["cards"]:
                    self.assertEqual(c.pop("image")["rotation_degrees"], 180 if c["orientation"] == "逆位" else 0)
                self.assertEqual(text, visual)

    def test_reject_invalid_picks_and_changed_deck(self):
        receipt, deck = pick.deal("three", 3, "morning")
        token = receipt["commitment"]
        for bad in ([1, 1, 3], [0, 2, 3], [2, 3, 79], [1, 2], [1, 2, 3, 4], [True, 2, 3], [1.5, 2, 3]):
            with self.assertRaises(ValueError):
                pick.reveal("three", 3, "morning", token, bad)
        for s, seed, factor in (("three", 4, "morning"), ("three", 3, "night"), ("moon", 3, "morning")):
            with self.assertRaisesRegex(ValueError, "mismatch"):
                pick.reveal(s, seed, factor, token, [1, 2, 3])
        name, orientation = deck[-1]  # Even an unselected card must be committed.
        deck[-1] = (name, "逆位" if orientation == "正位" else "正位")
        with patch.object(pick, "shuffled_deck", return_value=deck), self.assertRaisesRegex(ValueError, "mismatch"):
            pick.reveal("three", 3, "morning", token, [1, 2, 3])

    def test_cli_two_turns_and_replay(self):
        with tempfile.TemporaryDirectory() as temp:
            def run(*args, success=True):
                result = subprocess.run([sys.executable, "-X", "utf8", str(SCRIPTS / "self_draw.py"), *args],
                                        env=dict(os.environ, TMPDIR=temp, TEMP=temp, TMP=temp),
                                        capture_output=True, encoding="utf-8")
                if success:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    return json.loads(result.stdout)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(result.stdout)

            receipt = run("prepare", "--spread", "three", "--time-factor", "night")
            self.assertFalse({"seed", "cards", "deck"} & receipt.keys())
            common = ["--commitment", receipt["commitment"], "--picks"]
            run("reveal", *common, "1", "1", "78", success=False)
            common.extend(["1", "13", "78"])
            result = run("reveal", *common)
            self.assertEqual(result["picks"], [1, 13, 78])
            run("reveal", *common, success=False)
            replay = run("replay", "--seed", str(result["seed"]), "--time-factor", "night",
                         "--spread", "three", *common)
            self.assertEqual(result, replay)
            self.assertEqual(result["deck"], "deck-v0.1")
            self.assertTrue(all(c["image"]["description"] for c in result["cards"]))
            plain = run("replay", "--seed", str(result["seed"]), "--time-factor", "night",
                        "--spread", "three", *common, "--deck", "text")
            result.pop("deck")
            self.assertNotIn("spread_url", plain)
            self.assertIn("/#v1/three/", result.pop("spread_url"))
            for card in result["cards"]:
                card.pop("image")
            self.assertEqual(plain, result)

    def test_fixed_slot_distribution(self):
        trials = 6000
        slots = [0, 2, 16, 51, 77]
        majors = [0]*len(slots)
        upright = [0]*len(slots)
        for seed in range(trials):
            deck = pick.shuffled_deck(seed)
            for j, i in enumerate(slots):
                name, face = deck[i]
                majors[j] += name in pick.draw.MAJORS
                upright[j] += face == "正位"
        for counts, p in ((majors, 22/78), (upright, 0.5)):
            for count in counts:
                self.assertLessEqual(abs(count - trials*p), 5*sqrt(trials*p*(1-p)) + 1)


if __name__ == "__main__":
    unittest.main()
