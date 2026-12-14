# 🔮 Tarot Skill

一个能用中文解读塔罗牌的 Agent Skill。你可以让它代抽，也可以等它洗好 78 张牌，自己选数字。支持六种牌阵。翻牌后先看图，再从画面细节和传统牌义两方面解读。

<p align="center">
  <img src="assets/deck-v0.1/major-00.jpg" width="22%" alt="愚者">
  <img src="assets/deck-v0.1/major-17.jpg" width="22%" alt="星星">
  <img src="assets/deck-v0.1/major-18.jpg" width="22%" alt="月亮">
  <img src="assets/deck-v0.1/major-19.jpg" width="22%" alt="太阳">
</p>

**v1.1.1** · [版本发布页](https://github.com/daman-ovo-0404/tarot-skill/releases) · [使用规则](SKILL.md) · [牌阵说明](references/spreads.md)

## 从一句话开始

> 最近想换一个工作方向，想看看我在犹豫什么。用三牌阵，我想自己抽。

Skill 会先洗牌并给出校验码，等你选 3 个不重复的数字。比如回复 `17、3、52`，就依次翻开第 17、3、52 张，放在过去、现在、未来三个位置。抽走一张后，剩余牌的编号不变。

直接说「帮我抽一张今天的指引」也可以。自动抽牌默认从剩余牌中等概率抽取。解读会结合你的问题、牌位和相邻牌，给出具体可尝试的行动，不按大牌比例断言人生转折。

## 一张「月亮」，两种读法

<img src="assets/deck-v0.1/major-18.jpg" width="215" alt="月亮正位，两道石壁之间悬着满月，白袍人手边亮着一盏红灯笼。">

假如你问「我想换个工作方向，为什么迟迟没迈出第一步？」

> **画面里**，满月几乎占满两道石壁之间的天空。雾里的白袍人手边，还有一盏很小的红灯笼。
>
> **按传统牌义**，月亮常与不确定、想象和难以辨清的感受有关。
>
> **那盏灯让我想到**，你也许在等整条路都看清了才肯出发。要是眼下只需要看清下一步，这周能不能先约一位做这份工作的人，聊聊对方普通的一天？

这张牌可用下面的命令复现。文字展示的是一种读法，每次解读会随问题和你注意到的细节变化。

```bash
python3 scripts/draw.py --spread single --mode uniform --seed 3 --time-factor morning
```

## 安装

从 [Releases](https://github.com/daman-ovo-0404/tarot-skill/releases) 下载本版 Source code (zip) 并解压，或克隆仓库。使用 Python 3.8+，抽牌只依赖标准库，合图另需 Pillow ≥ 9.1。进入含有 `SKILL.md` 的目录，按所用 Agent 选择安装位置。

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
python3 scripts/self_draw.py reveal --commitment "<完整校验码>" --picks 17 3 52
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
python3 scripts/draw.py --spread three --mode uniform --question "事业方向"
python3 scripts/draw.py --spread three --mode uniform --seed 42 --time-factor night --deck text
```

| 自动模式 | 牌面抽取规则 | 时段影响 |
| --- | --- | --- |
| `uniform` | Skill 默认使用。所有剩余牌等概率 | 仅记录 |
| `limited` | 仅关键位的大牌权重乘 1.15 | 仅记录 |
| `legacy` | 关键位的大牌权重乘 60/28 | 早晨火风、午后水土、夜间大牌再乘 1.08 |

三种自动模式都无放回，正位概率一般为 60%，部分牌位为 70%。[牌阵定义](scripts/draw.py) 中每个位置的第一个数字标记关键位，第二个数字标记正位加成。自选抽牌另用独立的 50% 正位概率。

**升级注意**　Skill 自动抽牌会显式传 `--mode uniform`。脚本省略 `--mode` 时仍用原加权算法。自 v1.1.0 起，命令行默认增加图片信息。依赖旧文字 JSON 的调用请加 `--deck text`，原有 `--json-only` 调用也保留文字输出，显式 `--deck` 优先。Python 的 `draw_cards()` 和 `reveal()` 仍只返回抽牌数据。

回放请保留牌阵、模式、完整整数种子和原时段。旧记录没有模式时照旧省略。时段按运行机器的本地时间划分，06–11 时为 `morning`，12–17 时为 `afternoon`，其余为 `night`。回放旧记录时仍传入当时保存的值，包括凌晨的 `afternoon`。显式种子不受问题措辞影响。

## 牌图、解读与纯文字模式

自动抽牌、`reveal` 和 `replay` 默认附上这副牌的原图信息。只有洗牌阶段的 `prepare` 保持牌面朝下。说「只要文字」或给抽牌命令加 `--deck text`，就可以关闭牌图和视觉解读。

- **展示**　v1.1.1 默认由 Agent 在本地合图并直接展示。原图通过 SHA-256 校验，合图已处理逆位。手机内联加载失败时可打开附件，最后可使用 JSON 的 `image.original_url` 查看正放原图（固定使用 v1.1.0 的同一副牌）。运行时无需访问 GitHub。
- **排版**　支持六种牌阵。凯尔特十字的核心与交叉并排，避免遮挡。系统有 Noto CJK、苹方或微软雅黑时显示中文，否则显示编号与 UP / REV，配合回复文字阅读。

```bash
python3 -m pip install "Pillow>=9.1"
python3 scripts/draw.py --spread three --mode uniform > receipt.json
python3 scripts/render.py receipt.json spread.jpg
```

已有抽牌结果时只运行最后一行。自选牌保存 reveal 或 replay 的完整视觉 JSON 即可，prepare 不生成图片。请把含问题和种子的 JSON 保存在私有目录。合图仅含牌面及位置标签。

- **解读**　Agent 会从实际牌面挑选与问题有关的细节，区分画面观察、意象联想和传统牌义。你也可以告诉它第一眼看到了什么。若模型无法直接读图，可使用 78 张牌各自的正放原画描述，并注明来源。
- **缺图**　图片缺失或校验失败时，`visual_warning` 提示受影响的部分。保留能显示的图片和本次抽到的全部牌，不重抽。客户端不能显示图片时可改用文字描述。

## 许可

代码使用 [MIT 许可](LICENSE)。仓库内置 78 张 768 × 1152 JPEG，另有 [deck-v0.1 高清 PNG 原图包](https://github.com/daman-ovo-0404/tarot-skill/releases/tag/deck-v0.1)。视觉素材单独授权，许可尚未最终确定。

## 测试与参考

在仓库根目录运行回归与统计测试。

```bash
python3 -m unittest discover -s tests -v
```

测试覆盖时段边界、抽样分布、旧记录回放、自选校验、固定编号、默认图文输出、逐张画面描述、缺图回退和正逆位旋转。解读规则见 [牌义框架](references/cards.md)、[牌间关系](references/card-relations.md) 和 [经典组合](references/combinations.md)。
