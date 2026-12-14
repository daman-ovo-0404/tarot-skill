#!/usr/bin/env python3
"""塔罗抽牌：无放回、可选权重、可复现 JSON。"""

import argparse, hashlib, json, os, random, time
from datetime import datetime
from pathlib import Path

MAJORS = (
    "愚者 魔术师 女祭司 女皇 皇帝 教皇 恋人 战车 力量 隐士 命运之轮 正义 "
    "倒吊人 死神 节制 恶魔 高塔 星星 月亮 太阳 审判 世界"
).split()
SUITS = {"权杖": "火", "圣杯": "水", "宝剑": "风", "星币": "土"}
RANKS = "Ace 二 三 四 五 六 七 八 九 十 侍从 骑士 皇后 国王".split()
MINORS = [f"{s}{r}" for s in SUITS for r in RANKS]
ELEMENTS = dict(zip(MAJORS, "风 风 水 土 火 土 风 水 火 土 火 风 水 水 火 土 火 风 水 火 火 土".split()))
ELEMENTS.update({c: SUITS[c[:2]] for c in MINORS})
CARDS = MAJORS + MINORS

SPREADS = {
    "single": ("单张牌", "当前指引,1,0"),
    "three": ("三牌阵", "过去,0,0|现在,1,0|未来,0,1"),
    "diamond": ("五牌阵", "核心,1,0|根源,0,0|阻力,0,0|潜力,0,0|建议,1,1"),
    "moon": ("月亮牌阵", "新月,1,0|上弦,0,0|满月,1,0|下弦,0,0"),
    "horseshoe": (
        "马蹄形",
        "远期过去,0,0|近期过去,0,0|当前,1,0|近期未来,0,0|外部影响,1,0|建议,0,1|结果,1,1",
    ),
    "celtic": (
        "凯尔特十字",
        "核心,1,0|交叉,0,0|意识目标,0,0|根基过去,0,0|近期过去,1,0|近期未来,0,0|"
        "自我,0,0|环境,0,0|希望与恐惧,0,0|结果,1,1",
    ),
}
TIME = {"morning": ("火", "风"), "afternoon": ("水", "土"), "night": ("major",)}
MODES = ("uniform", "limited", "legacy")
LIMITED_MAJOR_WEIGHT = 1.15


def make_seed(question=""):
    data = os.urandom(32) + str(time.time_ns()).encode() + question.encode()
    return int(hashlib.sha256(data).hexdigest()[:16], 16)


def get_time_factor(hour=None):
    h = datetime.now().hour if hour is None else hour
    if 6 <= h < 12:
        return "morning"
    if 12 <= h < 18:
        return "afternoon"
    return "night"


def weight(card, key, boosted):
    major = card in MAJORS
    base = (60 / 28) if int(key) * major else 1.0
    hit = ("major" in boosted) * major + (ELEMENTS[card] in boosted)
    return base * (1.08 if hit else 1.0)


def draw_cards(spread_key, question="", seed=None, time_factor=None, *, mode=None):
    """Omitting mode preserves the original weighted API and JSON contract."""
    if mode is not None and mode not in MODES:
        raise ValueError(f"Unknown draw mode: {mode}")
    spread_name, raw = SPREADS[spread_key]
    final_seed = make_seed(question) if seed is None else seed
    final_factor = get_time_factor() if time_factor is None else time_factor
    rng, pool, boosted, cards = random.Random(final_seed), list(CARDS), TIME[final_factor], []
    for item in raw.split("|"):
        name, key, upright = item.split(",")
        # One selection and one orientation RNG call per position, in that order.
        if mode is None or mode == "legacy":
            weights = [weight(c, key, boosted) for c in pool]
        elif mode == "limited" and key == "1":
            weights = [LIMITED_MAJOR_WEIGHT if c in MAJORS else 1.0 for c in pool]
        else:
            weights = None
        picked = rng.choices(pool, weights=weights, k=1)[0]
        pool.remove(picked)
        card = {
            "position": name,
            "card": picked,
            "orientation": "正位" if rng.random() < (0.7 if int(upright) else 0.6) else "逆位",
            "is_major": picked in MAJORS,
        }
        cards.append(card)
    result = {
        "seed": final_seed,
        "spread": spread_key,
        "spread_name": spread_name,
        "question": question,
        "time_factor": final_factor,
        "cards": cards,
    }
    if mode is not None:
        result["mode"] = mode
    return result


DECK_DIR = Path(__file__).resolve().parent.parent / "assets" / "deck-v0.1"


def _card_image(card, entry, deck_dir):
    image_path = (deck_dir / entry["path"]).resolve()
    if image_path.parent != deck_dir or not image_path.is_file():
        raise ValueError(f"Card artwork missing: {card['card']}")
    if hashlib.sha256(image_path.read_bytes()).hexdigest() != entry["sha256"]:
        raise ValueError(f"Card artwork checksum mismatch: {card['card']}")
    image = {
        "path": str(image_path),
        "original_url": ("https://raw.githubusercontent.com/daman-ovo-0404/"
                         "tarot-skill/v1.1.0/assets/deck-v0.1/" + image_path.name),
        "rotation_degrees": 180 if card["orientation"] == "逆位" else 0,
    }
    # Older manifests still provide usable artwork without a description.
    if isinstance(entry.get("description"), str) and entry["description"].strip():
        image["description"] = entry["description"]
    return image


def attach_card_images(result, deck_dir=DECK_DIR, *, allow_partial=False):
    """Verify artwork after drawing. The CLI can keep other cards if one file fails."""
    deck_dir = Path(deck_dir).resolve()
    manifest = json.loads((deck_dir / "manifest.json").read_text(encoding="utf-8"))
    if not isinstance(manifest, dict) or not isinstance(manifest.get("cards"), list):
        raise ValueError("Invalid deck manifest")
    entries = {entry["engine_key"]: entry for entry in manifest["cards"]}
    if len(manifest["cards"]) != len(CARDS) or set(entries) != set(CARDS):
        raise ValueError("Deck manifest must match all 78 tarot engine keys")
    images, missing = [], []
    for card in result["cards"]:
        try:
            images.append((card, _card_image(card, entries[card["card"]], deck_dir)))
        except (OSError, ValueError, KeyError, TypeError, RuntimeError):
            if not allow_partial:
                raise
            missing.append(card["card"])
    for card, image in images:
        card["image"] = image
    if images:
        result["deck"] = "deck-v0.1"
    if not missing and images and result.get("spread") in SPREADS:
        codes = [Path(image["path"]).stem + ("r" if image["rotation_degrees"] else "")
                 for _, image in images]
        result["spread_url"] = ("https://tarot-notes.pages.dev/#v1/" +
                                result["spread"] + "/" + ".".join(codes))
    if missing:
        result["visual_warning"] = "牌图缺失或校验失败，已保留原结果。涉及 " + "、".join(missing)
    return result


def apply_deck(result, deck):
    """Keep the original draw and replay metadata even if the deck is unavailable."""
    if deck == "visual":
        try:
            attach_card_images(result, allow_partial=True)
        except (OSError, ValueError, KeyError, TypeError, RuntimeError):
            result["visual_warning"] = "无法读取或校验牌图清单，已保留原抽牌结果。"
    return result


def main():
    parser = argparse.ArgumentParser(description="塔罗牌抽牌脚本")
    parser.add_argument("--spread", required=True, choices=SPREADS)
    parser.add_argument("--question", default="")
    parser.add_argument("--seed", type=int)
    parser.add_argument("--time-factor", choices=TIME)
    parser.add_argument("--mode", choices=MODES,
                        help="uniform: equal cards, limited: 1.15x major on key positions, "
                             "legacy: original weights (default when --mode is omitted)")
    parser.add_argument("--json-only", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--deck", choices=("text", "visual"),
                        help="visual (default): include verified images and descriptions. text: omit artwork")
    args = parser.parse_args()
    result = draw_cards(args.spread, args.question, args.seed, args.time_factor, mode=args.mode)
    # Preserve old --json-only callers. An explicit --deck takes precedence.
    apply_deck(result, args.deck or ("text" if args.json_only else "visual"))
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
