#!/usr/bin/env python3
"""Prepare a fixed face-down deck, then reveal user-selected 1-based slots."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import random
import re
import tempfile

if __package__:
    from . import draw
else:
    import draw

VERSION = "pick-v1"


def shuffled_deck(seed):
    """Fix both identity and orientation before anyone chooses a number."""
    rng = random.Random(seed)
    deck = list(draw.CARDS)
    rng.shuffle(deck)
    return [(name, "正位" if rng.random() < 0.5 else "逆位") for name in deck]


def deal(spread, seed, time_factor):
    if spread not in draw.SPREADS or time_factor not in draw.TIME or type(seed) is not int:
        raise ValueError("Invalid spread, seed or time factor")
    name, raw = draw.SPREADS[spread]
    positions = [p.split(",")[0] for p in raw.split("|")]
    deck = shuffled_deck(seed)
    receipt = dict(mode=VERSION, spread=spread, spread_name=name, time_factor=time_factor,
                   positions=positions, count=len(positions), size=len(deck))
    payload = json.dumps([receipt, str(seed), deck], ensure_ascii=False,
                         sort_keys=True, separators=(",", ":")).encode("utf-8")
    receipt["commitment"] = hashlib.sha256(payload).hexdigest()
    return receipt, deck


def state_path(commitment):
    if not re.fullmatch(r"[0-9a-f]{64}", commitment):
        raise ValueError("Expected the complete SHA-256 commitment from prepare")
    return Path(tempfile.gettempdir()) / f"tarot-{VERSION}-{commitment}.json"


def prepare(spread, time_factor=None):
    seed = draw.make_seed()
    factor = draw.get_time_factor() if time_factor is None else time_factor
    receipt, _ = deal(spread, seed, factor)
    # Keep just the replay parameters locally. Never store the user's question.
    path = state_path(receipt["commitment"])
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(dict(spread=spread, seed=seed, time_factor=factor), f)
    return receipt


def reveal(spread, seed, time_factor, commitment, picks, question=""):
    receipt, deck = deal(spread, seed, time_factor)
    if receipt["commitment"] != commitment:
        raise ValueError("Deck commitment mismatch. Do not reshuffle.")
    if len(picks) != receipt["count"]:
        raise ValueError(f"Choose exactly {receipt['count']} numbers")
    if any(type(i) is not int or not 1 <= i <= len(deck) for i in picks):
        raise ValueError(f"Each number must be an integer from 1 to {len(deck)}")
    if len(set(picks)) != len(picks):
        raise ValueError("Numbers must be distinct")
    cards = []
    for position, slot in zip(receipt["positions"], picks):
        name, orientation = deck[slot - 1]
        cards.append(dict(position=position, card=name, orientation=orientation,
                          is_major=name in draw.MAJORS))
    return dict(receipt, seed=seed, question=question, picks=list(picks), cards=cards)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    start = commands.add_parser("prepare", help="Shuffle once and return a public commitment")
    start.add_argument("--spread", choices=draw.SPREADS, required=True)
    start.add_argument("--time-factor", choices=draw.TIME)
    flip = commands.add_parser("reveal", help="Use the original local deck")
    replay = commands.add_parser("replay", help="Verify a completed draw without a local session")
    replay.add_argument("--spread", choices=draw.SPREADS, required=True)
    replay.add_argument("--seed", type=int, required=True)
    replay.add_argument("--time-factor", choices=draw.TIME, required=True)
    for sub in (flip, replay):
        sub.add_argument("--commitment", required=True)
        sub.add_argument("--picks", type=int, nargs="+", required=True)
        sub.add_argument("--question", default="")
        sub.add_argument("--deck", choices=("text", "visual"), default="visual",
                         help="visual (default): include verified images and descriptions. text: omit artwork")
    args = parser.parse_args()
    path = None
    try:
        if args.command == "prepare":
            result = prepare(args.spread, args.time_factor)
        else:
            if args.command == "reveal":
                path = state_path(args.commitment)
                if not path.is_file():
                    raise ValueError("Session unavailable. Replay with the original seed or ask before a new shuffle.")
                state = json.loads(path.read_text(encoding="utf-8"))
                if not isinstance(state, dict) or set(state) != {"spread", "seed", "time_factor"}:
                    raise ValueError("Invalid session data")
            else:
                state = dict(spread=args.spread, seed=args.seed, time_factor=args.time_factor)
            result = reveal(**state, commitment=args.commitment, picks=args.picks, question=args.question)
            draw.apply_deck(result, args.deck)
        print(json.dumps(result, ensure_ascii=False, indent=2), flush=True)
        if path is not None:
            path.unlink()
    except (OSError, KeyError, TypeError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
