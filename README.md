# 塔罗手记 · Tarot Notes

**[打开网页版，开始抽牌 ↗](https://tarot-notes.pages.dev/)**　·　[安装 Skill](#安装-skill)　·　[接入 MCP](#接入-mcp)　·　[选择牌阵](#选择牌阵)　·　[开发与部署](plugin/README.md)

一副 78 张的插画塔罗牌，六种牌阵。你可以亲手选数字，也可以让程序代抽。翻开牌后，先看看画面里什么吸引了你，再结合牌位、正逆位和自己的问题来读。

<p align="center">
  <a href="https://tarot-notes.pages.dev/"><img src="docs/home.webp" width="31%" alt="塔罗手记首页，雾湖上的三张牌背"></a>
  <img src="docs/pick.webp" width="31%" alt="依次选中 17、3、52，分别对应过去、现在、未来">
  <img src="docs/spread.webp" width="31%" alt="翻开的三牌阵，权杖二正位、权杖骑士逆位、宝剑七正位">
</p>

## 直接查看已抽出的牌阵

[示例 · 三牌阵](https://tarot-notes.pages.dev/#v1/three/major-17.major-18r.major-19)　打开直接看牌，点牌面查看细节。网页翻完所有牌后可「复制牌阵链接」。本地视觉模式和线上 MCP 的翻牌结果也会返回 `spread_url`。链接不含问题和随机种子，任何持有链接的人都能看到牌面。它能还原画面，不能验证抽牌过程。

## 从哪里开始

| 想做的事 | 入口 | 需要什么 |
| --- | --- | --- |
| 在手机或电脑上亲手翻牌、看牌义、保存海报 | [网页版](https://tarot-notes.pages.dev/) | 浏览器，无需注册 |
| 在对话里抽牌，让 Agent 看图解读 | [本地 Skill](SKILL.md) | 支持 Agent Skills 和 Python 的客户端 |
| 给自己的 AI 客户端接入洗牌、翻牌和代抽 | [远程 MCP](#接入-mcp) | 支持远程 HTTP MCP 的客户端，无需 API 密钥 |

### 在网页上抽一组牌

1. 先想一个问题，例如「若向远方出发，我会看见什么？」可以写下来，也可以留空。
2. 左右滑动牌背切换牌阵。选「三牌阵」，点「开始洗牌」，在 1 到 78 之间依次选三个不同的数字。也可以点「输入数字」填入 `17/3/52`，或在首页点「帮我代抽」。
3. 确认后轻点牌背翻开，再点牌面放大，查看画面、牌义和留给自己的问题。每次洗牌都会重新排列牌组，相同的号码也可能抽到不同的牌。
4. 翻完后可保存海报。想和 ChatGPT 继续聊，点「交给 ChatGPT 解读」，预览并复制文字，粘贴到你选的对话中发送。

网页不会把你的问题交给抽牌服务。点「收藏到记录」后，牌阵和问题保存在当前浏览器里。海报默认隐藏问题。[隐私说明](https://tarot-notes.pages.dev/#privacy) · [使用条款](https://tarot-notes.pages.dev/#terms)

## 安装 Skill

[下载主分支源码](https://github.com/daman-ovo-0404/tarot-skill/archive/refs/heads/main.zip)并解压，或克隆本仓库。想安装指定版本可看 [Releases](https://github.com/daman-ovo-0404/tarot-skill/releases)。进入含有 `SKILL.md` 的目录。抽牌使用 Python 3.8+ 标准库，生成牌阵图片另需 Pillow 9.1 或更新版本。

```bash
# macOS / Linux，以 Claude Code 的技能目录为例
DEST="$HOME/.claude/skills/tarot"
mkdir -p "$DEST"
cp -R SKILL.md scripts references assets LICENSE "$DEST/"
python3 -m pip install "Pillow>=9.1"
```

其他客户端可将 `DEST` 改为对应的技能目录。安装本地 Skill 无需部署网站或配置 MCP。客户端需要能执行 Python，自选抽牌还需在两轮对话间保留同一临时目录。更新已有安装时，先备份本地改动，再一起更新脚本、说明和素材。

安装后，试着从一句话开始。

> 最近想换一个工作方向，想看看我在犹豫什么。用三牌阵，我想自己抽。

Agent 会先洗牌并给出校验码，等你选好号码后按顺序翻开。直接说「帮我抽一张今天的指引」也可以。[查看解读和抽牌规则](SKILL.md)

## 接入 MCP

将远程服务器地址填入客户端，选择 HTTP 传输，认证方式选「无」。

```text
https://tarot-notes.pages.dev/mcp
```

这是给客户端发送 JSON-RPC 请求的地址。直接用浏览器打开会收到 `405 POST required`。想亲手抽牌请打开[网站首页](https://tarot-notes.pages.dev/)。

| 工具 | 传入参数 | 用途 |
| --- | --- | --- |
| `tarot_prepare` | `spread` | 固定 78 张牌的顺序和正逆位，返回牌位、会话与校验码，等待用户选号 |
| `tarot_reveal` | `session`、`commitment`、`picks` | 沿用洗牌时的会话和校验码，按用户输入顺序翻牌 |
| `tarot_draw` | `spread` | 自动无放回抽牌，返回牌名、正逆位、图片和回放参数 |

例如，先用 `{"spread":"three"}` 调用 `tarot_prepare`。用户选号后，把返回的 `session`、`commitment` 原样传给 `tarot_reveal`，并传入 `"picks":[17,3,52]`。工具无需问题原文。远程会话有效期为一小时，期间可按原参数重试。请保管好会话编号，回放时完整保留 `seed` 的十进制字符串。

[ChatGPT 插件打包代码](plugin/)也在本仓库中，尚未在 ChatGPT 应用目录上架。网页版、远程 MCP 和本地 Skill 均可独立使用。

## 选择牌阵

| 参数 | 张数 | 牌位或主题 |
| --- | ---: | --- |
| `single` | 1 | 当前指引 |
| `three` | 3 | 过去、现在、未来 |
| `moon` | 4 | 新月、上弦、满月、下弦 |
| `diamond` | 5 | 核心、根源、阻力、潜力、建议 |
| `horseshoe` | 7 | 时间线、外部影响、建议与结果 |
| `celtic` | 10 | 凯尔特十字，适合梳理复杂局面 |

## 一张「月亮」，两种读法

<img src="assets/deck-v0.1/major-18.jpg" width="215" alt="月亮正位，两道石壁之间悬着满月，白袍人手边亮着一盏红灯笼。">

假如你问「我想换个工作方向，为什么迟迟没迈出第一步？」

> **画面里**，满月几乎占满两道石壁之间的天空。雾里的白袍人手边，还有一盏很小的红灯笼。
>
> **按传统牌义**，月亮常与不确定、想象和难以辨清的感受有关。
>
> **那盏灯让我想到**，你也许在等整条路都看清了才肯出发。要是眼下只需要看清下一步，这周能不能先约一位做这份工作的人，聊聊对方普通的一天？

在仓库根目录运行以下命令可以复现这张牌。文字展示的是一种读法，每次解读会随问题和你注意到的细节变化。

```bash
python3 scripts/draw.py --spread single --mode uniform --seed 3 --time-factor morning
```

## 在本地运行

以下命令在仓库根目录或已安装的技能目录内运行。网页和 MCP 用户可以跳过这一节。

### 自己抽牌

先洗牌，保存返回的完整 `commitment`，再让用户选号。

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

### 自动抽牌与旧版兼容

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

### 牌图、解读与纯文字模式

自动抽牌、`reveal` 和 `replay` 默认附上这副牌的原图信息。只有洗牌阶段的 `prepare` 保持牌面朝下。说「只要文字」或给抽牌命令加 `--deck text`，就可以关闭牌图和视觉解读。

- **展示**　本地 Skill 默认由 Agent 在本地合图并直接展示。原图通过 SHA-256 校验，合图已处理逆位。手机内联加载失败时可打开附件，最后可使用 JSON 的 `image.original_url` 查看正放原图（固定使用 v1.1.0 的同一副牌）。运行时无需访问 GitHub。
- **排版**　支持六种牌阵。凯尔特十字的核心与交叉并排，避免遮挡。系统有 Noto CJK、苹方或微软雅黑时显示中文，否则显示编号与 UP / REV，配合回复文字阅读。

```bash
python3 -m pip install "Pillow>=9.1"
python3 scripts/draw.py --spread three --mode uniform > receipt.json
python3 scripts/render.py receipt.json spread.jpg
```

已有抽牌结果时只运行最后一行。自选牌保存 reveal 或 replay 的完整视觉 JSON 即可，prepare 不生成图片。请把含问题和种子的 JSON 保存在私有目录。合图仅含牌面及位置标签。

- **解读**　解读以你的问题、传统牌义、正逆位、牌位和牌间关系为核心。图片仅供参考，有帮助时才会提及画面细节。你也可以告诉它第一眼看到了什么。若模型无法直接读图，可使用 78 张牌各自的正放原画描述，并注明来源。
- **缺图**　图片缺失或校验失败时，`visual_warning` 提示受影响的部分。保留能显示的图片和本次抽到的全部牌，不重抽。客户端不能显示图片时可改用文字描述。

## 测试与参考

在仓库根目录运行回归与统计测试。

```bash
python3 -m unittest discover -s tests -v
```

测试覆盖时段边界、抽样分布、旧记录回放、自选校验、固定编号、默认图文输出、逐张画面描述、缺图回退和正逆位旋转。解读规则见 [牌义框架](references/cards.md)、[牌间关系](references/card-relations.md) 和 [经典组合](references/combinations.md)。

网页和 MCP 的构建与测试见[开发说明](plugin/README.md)。欢迎在 [Issues](https://github.com/daman-ovo-0404/tarot-skill/issues) 反馈问题。请勿在公开反馈中附上私人提问或会话编号。

## 许可与插画

项目自有代码采用 [MITNC-1.0](LICENSE)。此前按 MIT 分发的代码仍按原授权使用。78 张牌面插画由原权利人保留版权，可随塔罗手记的 Skill、网页应用和插件一同展示与分发，其他权利保留。代码许可证不涵盖牌图，牌图授权不变。详见[插画授权说明](assets/deck-v0.1/ARTWORK.md)。

[仓库内置 JPEG 牌组](assets/deck-v0.1/) · [高清 PNG 原图包](https://github.com/daman-ovo-0404/tarot-skill/releases/tag/deck-v0.1)

塔罗手记用于娱乐、创作和自我反思。重要决定请结合实际情况。
