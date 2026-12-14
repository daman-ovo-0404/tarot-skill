# 🔮 Tarot Skill

一个能用中文解读塔罗牌的 Agent Skill。你可以让它代抽，也可以等它洗好 78 张牌，自己选数字。支持六种牌阵、正逆位、牌面展示和结果回放。

<p align="center">
  <img src="assets/deck-v0.1/major-00.jpg" width="22%" alt="愚者">
  <img src="assets/deck-v0.1/major-17.jpg" width="22%" alt="星星">
  <img src="assets/deck-v0.1/major-18.jpg" width="22%" alt="月亮">
  <img src="assets/deck-v0.1/major-19.jpg" width="22%" alt="太阳">
</p>

**v1.0.0** · [版本发布页](https://github.com/daman-ovo-0404/tarot-skill/releases) · [使用规则](SKILL.md) · [牌阵说明](references/spreads.md)

## 从一句话开始

> 最近想换一个工作方向，想看看我在犹豫什么。用三牌阵，我想自己抽，也想看牌面。

Skill 会先洗牌并给出校验码，等你选 3 个不重复的数字。比如回复 `17、3、52`，就依次翻开第 17、3、52 张，放在过去、现在、未来三个位置。抽走一张后，剩余牌的编号不变。

直接说「帮我抽一张今天的指引」也可以。自动抽牌默认从剩余牌中等概率抽取。解读会结合你的问题、牌位和相邻牌，给出具体可尝试的行动，不按大牌比例断言人生转折。

## 安装

从 [Releases](https://github.com/daman-ovo-0404/tarot-skill/releases) 下载本版 Source code (zip) 并解压，或克隆仓库。使用 Python 3.8+，只依赖标准库。进入含有 `SKILL.md` 的目录，按所用 Agent 选择安装位置。

```bash
# 示例使用 Claude Code。Cursor 可将目标改为 "$HOME/.cursor/skills/tarot"。
DEST="$HOME/.claude/skills/tarot"
mkdir -p "$DEST"
cp -R SKILL.md scripts references assets "$DEST/"
```

其他支持 Agent Skills 的客户端可将同样的文件放入各自的技能目录。更新已有安装时，先备份本地改动，再一起更新脚本、说明和素材。客户端须能执行 Python，自选抽牌还需要在两轮对话间保留同一临时目录。

## 选择牌阵

| 参数 | 张数 | 牌位或主题 |
| --- | ---: | --- |
| `single` | 1 | 当前指引 |
| `three` | 3 | 过去、现在、未来 |
| `moon` | 4 | 新月、上弦、满月、下弦 |
| `diamond` | 5 | 核心、根源、阻力、潜力、建议 |
| `horseshoe` | 7 | 时间线、外部影响、建议与结果 |
| `celtic` | 10 | 凯尔特十字，适合梳理复杂局面 |

## 自己抽牌

在仓库或已安装的技能目录里运行以下命令。先洗牌，保存返回的完整 `commitment`，再让用户选号。

```bash
python3 scripts/self_draw.py prepare --spread three
```

将下面的校验码替换成上一步的值，按用户给出的顺序输入数字。编号范围是 1–78，数量与牌阵张数一致。

```bash
python3 scripts/self_draw.py reveal --commitment "<完整校验码>" --picks 17 3 52 --deck visual
```

- **选号前**，`pick-v1` 已经固定全部牌序和朝向。每张牌独立决定正逆，各 50%，不受时段和牌位影响。
- **选号时**，数量不对、重复或越界都可以沿用原校验码更正。临时记录只含牌阵、种子和时段，不保存问题。若临时记录被清理，单靠校验码无法恢复牌组。
- **翻牌后**，脚本清理临时记录。保存结果里的 `spread`、`seed`、`time_factor`、`commitment` 和原顺序的 `picks`，即可回放。SHA-256 校验码可核对选号前后的牌组是否一致，无法证明事前没有筛选种子。

下面是一组可以直接运行的回放示例，结果依次为圣杯骑士逆位、权杖八正位、星币八正位。

```bash
python3 scripts/self_draw.py replay --spread three --seed 123 --time-factor night \
  --commitment 45b779c7b4f1ead7984bf6a2ab766427e870a10eee3fa2d1dd1591dbc8e51c7f --picks 17 3 52
```

## 自动抽牌与旧版兼容

```bash
python3 scripts/draw.py --spread single --mode uniform
python3 scripts/draw.py --spread three --mode uniform --question "事业方向" --deck visual
python3 scripts/draw.py --spread three --mode uniform --seed 42 --time-factor night
```

| 自动模式 | 牌面抽取规则 | 时段影响 |
| --- | --- | --- |
| `uniform` | Skill 默认使用。所有剩余牌等概率 | 仅记录 |
| `limited` | 仅关键位的大牌权重乘 1.15 | 仅记录 |
| `legacy` | 关键位的大牌权重乘 60/28 | 早晨火风、午后水土、夜间大牌再乘 1.08 |

三种自动模式都无放回，正位概率一般为 60%，部分牌位为 70%。[牌阵定义](scripts/draw.py) 中每个位置的第一个数字标记关键位，第二个数字标记正位加成。自选抽牌另用独立的 50% 正位概率。

**升级注意**　Skill 会显式传 `--mode uniform`。直接运行旧命令时，省略 `--mode` 或调用 Python 函数时省略 `mode`，仍使用原加权规则和原 JSON 字段。显式指定模式时结果会附上 `mode`。

回放请保留牌阵、模式、完整整数种子和原时段。旧记录没有模式时照旧省略。时段按运行机器的本地时间划分，06–11 时为 `morning`，12–17 时为 `afternoon`，其余为 `night`。本版修复了凌晨归类，回放旧记录时仍传入当时保存的值，包括凌晨的 `afternoon`。显式种子不受问题措辞影响。

## 视觉牌面与许可

自动抽牌、`reveal` 和 `replay` 均可加 `--deck visual`。脚本校验对应文件的 SHA-256 后，在 JSON 中返回本地绝对路径 `image.path` 和旋转角度 `image.rotation_degrees`。正位为 0°，逆位为 180°。图片由客户端展示，不改变抽牌结果。

代码使用 [MIT 许可](LICENSE)。仓库内置 78 张 768 × 1152 JPEG，另有 [deck-v0.1 高清 PNG 原图包](https://github.com/daman-ovo-0404/tarot-skill/releases/tag/deck-v0.1)。视觉素材单独授权，许可尚未最终确定。

## 测试与参考

在仓库根目录运行回归与统计测试。

```bash
python3 -m unittest discover -s tests -v
```

测试覆盖时段边界、抽样分布、旧记录回放、自选校验、固定编号、牌图完整性和正逆位旋转。解读规则见 [牌义框架](references/cards.md)、[牌间关系](references/card-relations.md) 和 [经典组合](references/combinations.md)。
