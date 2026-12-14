"""Draw contract, deterministic replay and fixed-seed distribution checks."""

import hashlib
import importlib.util
import json
from math import comb, sqrt
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[1] / "scripts" / "draw.py"
SPEC = importlib.util.spec_from_file_location("draw", PATH)
draw = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(draw)


class DrawTests(unittest.TestCase):
    def test_draw_contract(self):
        a = draw.draw_cards("three", "事业", 123, "night")
        self.assertEqual(a, draw.draw_cards("three", "事业", 123, "night"))
        self.assertEqual([c["card"] for c in a["cards"]], ["女皇", "太阳", "星币七"])
        h = draw.draw_cards("horseshoe", seed=7, time_factor="morning")
        cards = [c["card"] for c in h["cards"]]
        self.assertEqual(len(cards), 7)
        self.assertEqual(len(cards), len(set(cards)))
        self.assertEqual(h["cards"][0]["position"], "远期过去")
        self.assertEqual(h["cards"][-1]["position"], "结果")

    def test_all_hours_and_override(self):
        expected = ["night", "morning", "afternoon", "night"]
        for hour in range(24):
            self.assertEqual(draw.get_time_factor(hour), expected[hour // 6])
        with patch.object(draw, "datetime") as clock:
            clock.now.return_value.hour = 3
            self.assertEqual(draw.draw_cards("single", seed=0)["time_factor"], "night")
            self.assertEqual(draw.draw_cards("single", "", 0, "afternoon")["time_factor"], "afternoon")

    def test_legacy_snapshots(self):
        # Digest generated with the original draw.py at 08e96bb. Includes all JSON fields.
        rows = []
        for spread in sorted(draw.SPREADS):
            for factor in sorted(draw.TIME):
                for seed in (0, 7, 123, 2**64 - 1):
                    old = draw.draw_cards(spread, "事业", seed, factor)
                    rows.append(old)
                    explicit = draw.draw_cards(spread, "事业", seed, factor, mode="legacy")
                    self.assertEqual(explicit.pop("mode"), "legacy")
                    self.assertEqual(explicit, old)
        digest = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
        self.assertEqual(digest, "bb6d2beac98883e8950a69db0af095a532d3281c8cc35e33f6da0f4d5929813f")

    def test_all_modes_replay_and_no_replacement(self):
        for spread, (_, raw) in draw.SPREADS.items():
            for mode in draw.MODES:
                for factor in draw.TIME:
                    result = draw.draw_cards(spread, "问题", time_factor=factor, mode=mode)
                    self.assertEqual(result["mode"], mode)
                    self.assertEqual(result, draw.draw_cards(spread, "问题", result["seed"], factor, mode=mode))
                    cards = result["cards"]
                    self.assertEqual([c["position"] for c in cards], [p.split(",")[0] for p in raw.split("|")])
                    self.assertEqual(len({c["card"] for c in cards}), len(cards))
                    for c in cards:
                        self.assertEqual(c["is_major"], c["card"] in draw.MAJORS)
        with self.assertRaises(ValueError):
            draw.draw_cards("single", mode="unsupported")

    def test_metadata_only_time_and_orientation_stream(self):
        for spread in draw.SPREADS:
            for seed in range(20):
                old = draw.draw_cards(spread, "", seed, "night")
                for mode in ("uniform", "limited"):
                    cards = [draw.draw_cards(spread, "", seed, f, mode=mode)["cards"] for f in draw.TIME]
                    self.assertTrue(all(row == cards[0] for row in cards))
                    self.assertEqual([c["orientation"] for c in cards[0]],
                                     [c["orientation"] for c in old["cards"]])

    def test_cli_modes(self):
        for mode in (None, *draw.MODES):
            cmd = [sys.executable, "-X", "utf8", str(PATH), "--spread", "three", "--seed", "0",
                   "--time-factor", "afternoon", "--json-only"]
            if mode:
                cmd.extend(["--mode", mode])
            data = json.loads(subprocess.check_output(cmd, encoding="utf-8"))
            self.assertEqual(data, draw.draw_cards("three", "", 0, "afternoon", mode=mode))
            visual = json.loads(subprocess.check_output(cmd + ["--deck", "visual"], encoding="utf-8"))
            self.assertEqual(visual, draw.attach_card_images(data))


class DistributionTests(unittest.TestCase):
    def check_rate(self, hits, trials, target):
        # Regression guard with fixed integer seeds. Allow 5 standard errors plus rounding.
        self.assertLessEqual(abs(hits - trials * target), 5 * sqrt(trials * target * (1 - target)) + 1)

    def test_first_key_probability(self):
        trials = 20000
        for mode, factor, major, minor in [
            ("uniform", "night", 22, 56),
            ("limited", "night", 22 * 1.15, 56),
            ("legacy", "morning", (12 * 1.08 + 10) * 60 / 28, 28 * 2.08),
            ("legacy", "afternoon", (10 * 1.08 + 12) * 60 / 28, 28 * 2.08),
            ("legacy", "night", 22 * 1.08 * 60 / 28, 56),
        ]:
            with self.subTest(mode=mode, factor=factor):
                hits = sum(draw.draw_cards("single", "", i, factor, mode=mode)["cards"][0]["is_major"]
                           for i in range(trials))
                self.check_rate(hits, trials, major / (major + minor))

    def test_uniform_spreads_and_orientations(self):
        trials = 6000
        for spread, (_, raw) in draw.SPREADS.items():
            slots = raw.split("|")
            n = len(slots)
            major, up = [0] * n, [0] * n
            high = 0
            for i in range(trials):
                cards = draw.draw_cards(spread, "", i, "night", mode="uniform")["cards"]
                high += 2 * sum(c["is_major"] for c in cards) > n
                for j, c in enumerate(cards):
                    major[j] += c["is_major"]
                    up[j] += c["orientation"] == "正位"
            for j, slot in enumerate(slots):
                with self.subTest(spread=spread, position=j + 1):
                    self.check_rate(major[j], trials, 22 / 78)
                    self.check_rate(up[j], trials, 0.7 if slot.endswith(",1") else 0.6)
            expected = sum(comb(22, k) * comb(56, n - k)
                           for k in range(n // 2 + 1, n + 1)) / comb(78, n)
            self.check_rate(high, trials, expected)

    def test_limited_key_only(self):
        # The first position in 'three' is ordinary. The second is a key
        # position, so its probability is conditional on the first draw.
        trials = 20000
        first = second = 0
        for seed in range(trials):
            cards = draw.draw_cards("three", "", seed, "morning", mode="limited")["cards"]
            first += cards[0]["is_major"]
            second += cards[1]["is_major"]
        p = 22 / 78
        self.check_rate(first, trials, p)
        self.check_rate(second, trials, p * 21 * 1.15 / (21 * 1.15 + 56)
                        + (1 - p) * 22 * 1.15 / (22 * 1.15 + 55))


if __name__ == "__main__":
    unittest.main()
