# 塔罗手记 · Web 与 MCP 开发说明

[打开网页版](https://tarot-notes.pages.dev/) · [选择使用方式](../README.md) · [插画授权](../assets/deck-v0.1/ARTWORK.md)

网页与远程 MCP 共用一个 Cloudflare Pages 站点。网页可以直接使用。ChatGPT 插件目前提供打包与验证脚本，尚未上架。

| 路径 | 用途 |
| --- | --- |
| `public/` | 网页、牌义、牌阵海报，以及浏览器内的抽牌校验与本地备用逻辑 |
| `pages.js` | 线上 Pages 的 MCP 处理器，只处理 `POST /mcp` |
| `generate.py`、`build_pages.py` | 核对牌图、读取仓库中的牌阵和工具定义，生成部署包 |
| `src/`、`wrangler.toml` | 备选 Python Worker，独立于线上 Pages 项目 |
| `instructions.md`、`package_plugin.py` | ChatGPT 插件的指令与打包脚本 |

## 在本地构建和测试

使用 Python 3.10+ 和 Node.js 22.12+。从仓库根目录进入本目录，以下命令不需要线上密钥。

```bash
cd plugin
python3 build_pages.py
node test_web.mjs
```

构建脚本核对 [78 张原图](../assets/deck-v0.1/) 的 SHA-256，再生成 `build/Tarot-Pages-MCP.zip`。网页测试在本机运行构建出的处理器，用临时测试值检查六种牌阵、回放、无效输入、服务不可用时的行为，以及 156 条正逆位解读。

仅预览界面时，可在构建后运行以下命令，打开 [本地首页](http://127.0.0.1:8000/)。

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

静态服务器不提供 MCP。网页在新牌局开始时检测到抽牌服务不可用，会改用浏览器的 Web Crypto 在本机生成随机种子。若已有服务端洗牌结果，翻牌失败时会保留这次选号，等待重试。

## 发布到 Cloudflare Pages

本项目使用 Direct Upload。将 `build/Tarot-Pages-MCP.zip` 上传到已有的 `tarot-notes` Pages 项目即可同时更新网站和 MCP。提交 Git 代码本身不会改动线上网站。不要用本目录的 `wrangler deploy` 替代 Pages 发布，该命令会部署另一套 Python Worker。

首次自建时，在 Pages 生产环境中添加加密变量 `TAROT_SECRET`，使用至少 32 个随机字节的十六进制编码，设置后重新部署。此密钥只留在服务端。更换密钥会使尚未翻开的牌局失效。不要将环境文件、密钥、私人提问或抽牌记录提交到仓库。

## MCP 接入与回放

服务地址为 `https://tarot-notes.pages.dev/mcp`，支持匿名 HTTP POST。客户端调用示例见[主文档](../README.md#接入-mcp)。可以用下方命令列出三个工具。

```bash
curl -fsS https://tarot-notes.pages.dev/mcp \\
  -H 'Content-Type: application/json' \\
  -H 'Accept: application/json, text/event-stream' \\
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

自选模式根据牌阵、时间戳和随机值构造会话，用服务端密钥派生种子。洗牌时固定顺序和正逆位，翻牌时重新计算并比对校验码。会话一小时内可重复使用，传入不同的选号会取出同一副牌中不同位置的牌。服务没有用户数据库。问题只需在本地或对话中保留。

网页收到结果后会在本机重放并检查牌位、牌名和正逆位。服务端记录时段采用北京时间。对照 Python 脚本时请保留完整整数种子和原始时段，自选另需校验码和选号顺序。仅供娱乐与自我反思。

## 构建和验证 ChatGPT 插件

部署包和插件包分别生成。下面的验证会向指定的 MCP 服务发送合成测试数据，检查会话、回放和无效参数，并使用解压后的插件脚本合成六种牌阵图片。

```bash
python3 -m pip install "Pillow>=9.1"
ORIGIN="https://tarot-notes.pages.dev"
python3 package_plugin.py "$ORIGIN"
python3 verify.py "$ORIGIN/mcp"
```

插件包为 `build/Tarot-Notes-1.2.0.zip`。脚本中的版本号指插件和服务版本，仓库发布记录见 [Releases](https://github.com/daman-ovo-0404/tarot-skill/releases)。在正式提交插件前，还需完成开发者与域名验证、核对审核资料及权限，并在 ChatGPT 内实测。打包和测试不会自动提交插件。
