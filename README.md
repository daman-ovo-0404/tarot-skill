# 🔮 Tarot Skill

AI 塔罗占卜 Agent Skill，为 Cursor / Claude Code / OpenClaw 等 AI agent 提供专业级塔罗解读能力。

## 特性

- **78 张完整牌义**：韦特 + 托特 + 现代心理塔罗三大系统融合，每张大阿卡纳含心理原型与托特视角
- **可选原创视觉牌面**：内置 78 张抽象电影感牌图，可随随机抽牌输出对应图片与旋转角度，不改变抽牌逻辑。
- **6 种牌阵**：单张 / 三牌阵 / 五牌阵 / 月亮牌阵 / 马蹄形 / 凯尔特十字
- **牌间关系理论体系**：愚人之旅 / 数字旅程 / 牌性（Elemental Dignities）/ 对位牌 / 宫廷牌关系网 / 生命之树，覆盖所有可能的牌对组合
- **可复现抽牌**：`scripts/draw.py` 用系统随机字节、时间与问题生成种子，再由 Python `random.Random` 无放回抽牌。支持均匀、有限权重与旧版模式。
- **解读方法论**：四维透镜模型 / 牌间关系推理 / 叙事弧串联 / 反巴纳姆检验
- **语言约束与安全边界**：禁用巴纳姆废话清单、自伤信号处理协议

## 文件结构

```
SKILL.md                        # 主技能文档（工作流 + 解读方法论 + 输出格式）
references/
  cards.md                      # 78 张牌义（~1100 行）
  card-relations.md             # 牌间关系理论体系（6 套理论 / 2 层架构）
  combinations.md               # 经典牌间组合 + 花色集中/密度规则
  spreads.md                    # 6 种牌阵布局与解读顺序
assets/deck-v0.1/               # 78 张优化 JPEG + 可校验映射
scripts/
  draw.py                       # 可复现抽牌脚本（Python 3）
  self_draw.py                  # 固定牌背编号自选、翻牌与回放
```

## 快速使用

### 作为 Agent Skill 安装

将本仓库内容放入 agent 的 skills 目录：

```bash
# Cursor
cp -r . ~/.cursor/skills/tarot/

# Claude Code
cp -r . ~/.claude/skills/tarot/

# OpenClaw agents
cp -r . ~/.agents/skills/tarot/
```

### 抽牌脚本

```bash
# 单张今日指引
python3 scripts/draw.py --mode uniform --spread single

# 三牌阵 + 问题
python3 scripts/draw.py --mode uniform --spread three --question "事业方向"

# 凯尔特十字
python3 scripts/draw.py --mode uniform --spread celtic --question "感情"

# 指定种子复现
python3 scripts/draw.py --mode uniform --spread three --question "事业" --seed 42 --time-factor night
```

Skill 默认显式传 `--mode uniform`。各模式仅调整牌面抽样，正位概率均沿用原牌位设置（一般 60%，标记位 70%）。

| 模式 | 大阿卡纳相对权重 | 时段影响 |
| --- | --- | --- |
| `uniform` | 所有剩余牌等概率 | 仅记录 |
| `limited` | 关键位 1.15，其余 1 | 仅记录 |
| `legacy` | 关键位 60/28，其余 1 | 早晨火风、午后水土、夜间大牌再乘 1.08 |

关键位是 `SPREADS` 中每个位置的第一个数字标记，第二个数字独立控制正位概率。时段用运行机器本地小时，06–11 为 morning，12–17 为 afternoon，18–23 和 00–05 为 night。显式 `--time-factor` 优先。

复现请保留牌阵、模式、原始整数种子和时段。问题随结果返回，显式给定种子后不会再参与随机过程。新命令显式传模式时，结果包含 `mode`。为兼容旧调用，CLI 省略 `--mode` 或 Python `draw_cards` 省略关键字参数 `mode` 时使用 legacy 并保留原 JSON 结构。重放旧记录时照用保存的时段，包括旧版凌晨的 afternoon。

运行回归与统计测试（Python 3.8+，标准库）用 `python3 -m unittest discover -s tests -v`。

### 像线下一样自己抽

先洗牌，给出 78 个固定编号。用户选几个数，就按输入顺序翻开对应的牌。三牌阵选 3 个，其他牌阵按各自张数。每张牌的朝向在洗牌时独立确定，正逆各 50%。不再进行牌位、时段或正位加权。

```bash
python3 scripts/self_draw.py prepare --spread three
# 向用户展示完整 commitment，等待用户选号。以下为选择 17、3、52 的示例。
python3 scripts/self_draw.py reveal --commitment "<上一步的完整校验码>" --picks 17 3 52
```

`prepare` 只公开牌阵、时段、张数、版本和校验码等信息。临时目录里按校验码暂存种子、时段和牌阵，不保存问题。两轮须在同一用户、同一临时目录运行。输错编号可以修正，不会换牌。成功翻牌后清理临时记录，请保留输出供回放。未完成的记录可能留在临时目录，系统清理后无法凭校验码单独恢复。

`pick-v1` 按固定种子生成整副牌，SHA-256 校验码绑定版本、牌阵、时段、种子、完整牌序和正逆位。对照选号前公布的校验码可检查前后一致性，无法证明洗牌者此前没有挑选种子。需要图片时给 reveal 或 replay 加 `--deck visual`。回放例子使用测试中的已知记录。

```bash
python3 scripts/self_draw.py replay --spread three --seed 123 --time-factor night --commitment 45b779c7b4f1ead7984bf6a2ab766427e870a10eee3fa2d1dd1591dbc8e51c7f --picks 17 3 52
```

### 可选视觉牌面

```bash
python3 scripts/draw.py --mode uniform --spread three --question "事业方向" --deck visual
```

原有默认文本输出保持不变。开启视觉模式后，每张牌新增 `image.path`（本地图像绝对路径）及 `image.rotation_degrees`（正位 0 / 逆位 180），结果新增 `deck`。Agent 应把实际抽中的图像按牌阵顺序展示给用户（按 rotation_degrees 处理正逆位），解读继续使用既有牌义及牌间关系，不依赖模型视觉能力。

内置 JPEG 为 768 × 1152，供模型读取与展示；[完整 1024 × 1536 PNG 原图包](https://github.com/daman-ovo-0404/tarot-skill/releases/tag/deck-v0.1) 为独立预发布。牌面为初版设计，非印刷成品。视觉素材许可与代码 MIT 许可分开，暂未最终确定。

## 许可

MIT
