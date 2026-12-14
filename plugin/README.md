# Tarot Notes · ChatGPT plugin

Development branch. This plugin combines the bundled deck with a stateless, anonymous Cloudflare Python Worker. It provides three MCP tools over HTTP. The first version supports numbered picks in chat. A clickable widget is not included.

## Deploy

From this directory run `python3 generate.py` on Python 3.10+ after each source update. This verifies the 78 image hashes, copies the art and prepares Python modules from the same engine as the CLI. Use Wrangler 4.173.1 with Node 22+ or Workers Builds with this directory as root, that build command and `npx wrangler@4.173.1 deploy` as deploy command. Configure a Worker secret named TAROT_SECRET with at least 32 random bytes encoded as hex. Use the dashboard or Wrangler secret input, never Git. Until configured, calls return 503. Rotating the secret invalidates pending deals.

The public root serves product details, terms, support and privacy information. For domain verification add the exact portal challenge at public/.well-known/openai-apps-challenge and redeploy. Configure rate limits and review Cloudflare logging before public launch.

## Package and verify

Run `python3 package_plugin.py "$ORIGIN"` using the verified HTTPS origin without /mcp. Install Pillow 9.1+ for the test runner, then run `python3 verify.py "$ORIGIN/mcp"`. The check uses synthetic inputs, validates both draw paths against the extracted ZIP, exercises invalid picks and retries, and renders all spreads. For local testing use a disposable origin ending in .invalid and a local HTTP endpoint. Never submit the test archive.

Before review, confirm the developer identity, category, URLs, art rights and data terms, test in ChatGPT including mobile display, and add a reviewer-accessible real walkthrough in the portal. The ZIP includes five positive and three negative review scenarios. Never put credentials or verification codes in the ZIP.

## Session behavior

Commitment selects the original pick-v1 deck with its orientations. A keyed digest derives a seed from the public spread, UTC timestamp and a random nonce. No database is used. For one hour the same session can be replayed with the same or different picks. This is not a single-use or competitive draw. Never use it for wagers. Only send the requested indices. No question is needed. The code is MIT licensed. The illustrations may be distributed and displayed with this plugin only. Other rights reserved.

## Current production deployment — Cloudflare Pages

The public endpoint is https://tarot-notes.pages.dev/mcp. The Pages deployment uses pages.js and the original CLI's data via build_pages.py. The Python Worker above is an alternative target only. From plugin/ run `python3 build_pages.py`, then upload build/Tarot-Pages-MCP.zip to the existing tarot-notes Pages project. Keep TAROT_SECRET encrypted in the production environment and redeploy after changing it. Direct Upload does not sync Git commits. For verification add the portal challenge at .well-known/openai-apps-challenge in the Pages ZIP. Rebuild the plugin using `python3 package_plugin.py https://tarot-notes.pages.dev`. Test with `python3 verify.py https://tarot-notes.pages.dev/mcp`.
