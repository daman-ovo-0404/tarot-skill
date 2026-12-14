// Standalone Pages runtime. The build supplies the same deck and schemas as the CLI.
const enc = new TextEncoder();
const hex = (b) =>
  Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, "0")).join(
    "",
  );
const digest = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(16)));
// Match CPython Random's unsigned integer seeding and 53-bit random().
function pythonRandom(seed) {
  const words = [];
  do {
    words.push(Number(seed & 0xffffffffn));
    seed >>= 32n;
  } while (seed);
  const a = new Uint32Array(624);
  a[0] = 19650218;
  for (let i = 1; i < 624; i++)
    a[i] = Math.imul(1812433253, a[i - 1] ^ (a[i - 1] >>> 30)) + i;
  let i = 1;
  for (let k = 0; k < 1247; k++) {
    const j = k % words.length,
      first = k < 624;
    a[i] =
      (a[i] ^
        Math.imul(a[i - 1] ^ (a[i - 1] >>> 30), first ? 1664525 : 1566083941)) +
      (first ? words[j] + j : -i);
    if (++i === 624) {
      a[0] = a[623];
      i = 1;
    }
  }
  a[0] = 0x80000000;
  let index = 624;
  function next() {
    if (index === 624) {
      for (let k = 0; k < 624; k++) {
        const y = (a[k] & 0x80000000) | (a[(k + 1) % 624] & 0x7fffffff);
        a[k] = a[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      index = 0;
    }
    let y = a[index++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    return (y ^ (y >>> 18)) >>> 0;
  }
  return {
    float: () =>
      ((next() >>> 5) * 67108864 + (next() >>> 6)) / 9007199254740992,
    below(n) {
      let k;
      do {
        k = next() >>> Math.clz32(n);
      } while (k >= n);
      return k;
    },
  };
}
async function run(name, args, env, origin) {
  const reveal = name === "tarot_reveal",
    auto = name === "tarot_draw";
  const schema = TOOLS.find((t) => t.name === name).inputSchema;
  if (
    !args ||
    Object.keys(args).length !== schema.required.length ||
    !schema.required.every((f) => Object.hasOwn(args, f))
  )
    throw Error("Invalid fields");
  const now = Math.floor(Date.now() / 1000);
  let spread = args.spread,
    stamp = now,
    seed,
    session;
  if (reveal) {
    session = args.session;
    if (
      typeof session !== "string" ||
      !new RegExp(schema.properties.session.pattern).test(session)
    )
      throw Error("Invalid session");
    const parts = session.split(".");
    spread = parts[0];
    stamp = Number(parts[1]);
    if (stamp > now || now - stamp > 3600)
      throw Error("Session expired. Ask before shuffling again.");
  }
  if (typeof spread !== "string" || !Object.hasOwn(SPREADS, spread))
    throw Error("Unknown spread");
  if (auto) seed = BigInt("0x" + random());
  else {
    session ??= [spread, stamp, random()].join(".");
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(env.TAROT_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    seed = BigInt(
      "0x" + hex(await crypto.subtle.sign("HMAC", key, enc.encode(session))),
    );
  }
  const rng = pythonRandom(seed),
    deck = [...CARDS],
    hour = (Math.floor(stamp / 3600) + 8) % 24;
  const [spread_name, raw] = SPREADS[spread],
    rows = raw.split("|").map((s) => s.split(",")),
    positions = rows.map((r) => r[0]);
  const time_factor =
    hour < 6 || hour >= 18 ? "night" : hour < 12 ? "morning" : "afternoon";
  let receipt, chosen;
  if (auto) {
    receipt = { spread, spread_name, time_factor, mode: "uniform" };
    chosen = rows.map((row) => [
      deck.splice(Math.floor(rng.float() * deck.length), 1)[0],
      rng.float() < (row[2] === "1" ? 0.7 : 0.6) ? "正位" : "逆位",
    ]);
  } else {
    for (let i = 77; i > 0; i--) {
      let j = rng.below(i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const cards = deck.map((c) => [c, rng.float() < 0.5 ? "正位" : "逆位"]);
    // Field order matches json.dumps(sort_keys=True) for pick-v1.
    receipt = {
      count: rows.length,
      mode: "pick-v1",
      positions,
      size: 78,
      spread,
      spread_name,
      time_factor,
    };
    receipt.commitment = await digest(
      JSON.stringify([receipt, seed.toString(), cards]),
    );
    if (!reveal) return { ...receipt, session, expires_in_seconds: 3600 };
    if (args.commitment !== receipt.commitment)
      throw Error("Commitment mismatch. Do not reshuffle.");
    const picks = args.picks;
    if (
      !Array.isArray(picks) ||
      picks.length !== rows.length ||
      picks.some((n) => !Number.isInteger(n) || n < 1 || n > 78) ||
      new Set(picks).size !== picks.length
    )
      throw Error("Choose " + rows.length + " distinct numbers from 1 to 78");
    receipt.picks = picks;
    chosen = picks.map((i) => cards[i - 1]);
  }
  receipt.seed = seed.toString();
  receipt.deck = "deck-v0.1";
  receipt.cards = chosen.map(([card, orientation], i) => ({
    position: positions[i],
    card,
    orientation,
    is_major: CARDS.indexOf(card) < 22,
    image: {
      original_url: origin + "/deck/" + ART[card][0],
      description: ART[card][1],
      rotation_degrees: orientation === "逆位" ? 180 : 0,
    },
  }));
  const codes = receipt.cards.map(({card, orientation}) =>
    ART[card][0].slice(0, -4) + (orientation === "逆位" ? "r" : "")
  );
  receipt.spread_url = origin + "/#v1/" + spread + "/" + codes.join(".");
  return receipt;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== "/mcp") return env.ASSETS.fetch(req);
    const origin = req.headers.get("origin");
    if (
      origin &&
      ![
        url.origin,
        "https://chatgpt.com",
        "https://platform.openai.com",
      ].includes(origin)
    )
      return new Response("Forbidden", { status: 403 });
    if (req.method !== "POST")
      return new Response("POST required", {
        status: 405,
        headers: { Allow: "POST" },
      });
    if (!/^application\/json(;|$)/i.test(req.headers.get("content-type") || ""))
      return new Response("Expected JSON", { status: 415 });
    const fail = (code, message, id = null) =>
      Response.json({ jsonrpc: "2.0", id, error: { code, message } });
    let body = "",
      msg;
    if (Number(req.headers.get("content-length")) > 16384)
      return new Response(null, { status: 413 });
    if (req.body)
      for await (const chunk of req.body.pipeThrough(new TextDecoderStream())) {
        body += chunk;
        if (body.length > 16384) return new Response(null, { status: 413 });
      }
    try {
      msg = JSON.parse(body);
    } catch {
      return fail(-32700, "Parse error");
    }
    if (msg?.jsonrpc !== "2.0" || typeof msg.method !== "string")
      return fail(-32600, "Invalid request");
    const { id, method, params: p = {} } = msg;
    if (id === undefined) return new Response(null, { status: 202 });
    if (!p || typeof p !== "object" || Array.isArray(p))
      return fail(-32602, "Invalid params", id);
    let result;
    if (method === "initialize")
      result = {
        protocolVersion: ["2025-03-26", "2025-06-18", "2025-11-25"].includes(
          p.protocolVersion,
        )
          ? p.protocolVersion
          : "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "tarot-skill", version: "1.2.0" },
      };
    else if (method === "tools/list") result = { tools: TOOLS };
    else if (method === "ping") result = {};
    else if (method === "tools/call") {
      if (!TOOLS.some((t) => t.name === p.name))
        return fail(-32602, "Unknown tool", id);
      if (!env.TAROT_SECRET || env.TAROT_SECRET.length < 32)
        return new Response("Service not configured", { status: 503 });
      try {
        const data = await run(p.name, p.arguments, env, url.origin);
        result = {
          content: [{ type: "text", text: JSON.stringify(data) }],
          structuredContent: data,
        };
      } catch (e) {
        result = {
          isError: true,
          content: [{ type: "text", text: e.message }],
        };
      }
    } else return fail(-32601, "Method not found", id);
    return Response.json(
      { jsonrpc: "2.0", id, result },
      { headers: { "Cache-Control": "no-store" } },
    );
  },
};
