import { meaning } from "./public/meanings.js";
import { readingPrompt } from "./public/share.js";
import { readFileSync } from "node:fs";
import { prepare, reveal, draw, spreadHash, readSpread } from "./public/engine.js";
import worker from "./build/_worker.js";
import { strict as assert } from "node:assert";
const tests = [];
const api = async (path, init) => {
  assert.equal(path, "/mcp");
  const { params } = JSON.parse(init.body);
  assert(!("question" in params.arguments));
  const response = await worker.fetch(new Request("https://preview.invalid" + path, init), {
    TAROT_SECRET: "dummy-test-only-secret-01234567891",
  });
  const data = (await response.clone().json()).result?.structuredContent;
  if (data?.cards) assert.equal(data.spread_url, "https://preview.invalid/" + spreadHash(data));
  else assert(!data?.spread_url);
  return response;
};
for (const hash of ["#v1/three/major-01", "#v1/single/major-99", "#v1/single/../x",
  "#v1/three/major-00.major-00r.major-01", "#v1/__proto__/major-10", "#v1/single/major-00/a"])
  assert.throws(() => readSpread(hash));
const offline = async () =>
  new Response("<html>preview</html>", { status: 404 });
for (const local of [true, false]) {
  globalThis.fetch = local ? offline : api;
  for (const s of [
    "single",
    "moon",
    "three",
    "diamond",
    "horseshoe",
    "celtic",
  ]) {
    const a = await prepare(s);
    assert.equal(!!a.local, local);
    assert(!("seed" in a) && !("cards" in a));
    const picks = [78, 2, 3, 17, 6, 32, 22, 11, 1, 61].slice(0, a.count);
    await assert.rejects(reveal(a, picks.slice(1)));
    await assert.rejects(
      reveal(
        a,
        picks.map(() => 79),
      ),
    );
    await assert.rejects(reveal({ ...a, commitment: "5".repeat(64) }, picks));
    const b = await reveal(a, picks);
    assert.equal(b.commitment, a.commitment);
    assert.deepEqual(b, await reveal(JSON.parse(JSON.stringify(a)), picks));
    const c = await draw(s);
    for (const r of [b, c]) {
      assert.equal(!!r.local, local);
      assert(r.cards.every((c) => c.image.original_url.startsWith("deck/")));
      const restored = readSpread(spreadHash(r));
      assert.deepEqual(restored.cards, r.cards);
      assert.equal(restored.mode, "snapshot");
      assert(!("question" in restored || "seed" in restored || "session" in restored));
      tests.push(r);
    }
    if (!local) {
      globalThis.fetch = offline;
      await assert.rejects(reveal(a, picks), /重试/);
      globalThis.fetch = api;
    }
  }
}
const { cards } = JSON.parse(
  readFileSync(new URL("../assets/deck-v0.1/manifest.json", import.meta.url)),
);
assert.equal(cards.length, 78);
for (const { engine_key } of cards) {
  const pair = ["正位", "逆位"].map((o) => meaning(engine_key, o));
  for (const entry of pair) {
    assert.notEqual(entry.keywords, "自由联想");
    assert(entry.text && entry.question);
  }
  assert.notEqual(pair[0].text, pair[1].text);
}
for (const r of tests) {
  const prompt = readingPrompt(r, "测试问题");
  assert(prompt.includes("测试问题"));
  for (const c of r.cards)
    assert(prompt.includes(c.card + "（" + c.orientation + "）"));
}
console.log(tests.length, "draws verified, 156 interpretations checked");
