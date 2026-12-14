import { prepare, reveal, draw, readSpread, spreadHash } from "./engine.js";
import { makePoster, readingPrompt } from "./share.js";
import { meaning } from "./meanings.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const byAction = (a) => $('[data-do="' + a + '"]');
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
const pretty = (name) => name.replace("Ace", "首牌");
const pathFor = (c) =>
  /^deck\/[a-z]+-\d{2}\.jpg$/.test(c.image.original_url)
    ? c.image.original_url
    : "";
const topic = $("#question"),
  fan = $(".fan"),
  dlg = $("dialog"),
  panel = $("#content");
const spreads = [
  ["single", "单张牌", "当前指引", "给今天一个观察的角度"],
  [
    "three",
    "三牌阵",
    "过去　·　现在　·　未来",
    "看一件事如何走到今天，又可能怎样发展",
  ],
  [
    "moon",
    "月亮牌阵",
    "新月　·　上弦　·　满月　·　下弦",
    "从意图到行动，回看一个月的变化",
  ],
  [
    "diamond",
    "五牌阵",
    "核心　·　根源　·　阻力　·　潜力　·　建议",
    "找出卡住你的地方和可以动手的第一步",
  ],
  [
    "horseshoe",
    "马蹄形",
    "七张牌，沿时间看清转变",
    "沿时间线梳理内外影响和下一步",
  ],
  [
    "celtic",
    "凯尔特十字",
    "十张牌，看见局面与内心",
    "把复杂处境拆开，看看环境、期待和顾虑",
  ],
];
const HISTORY = "tarot-notes:saved:1";
let idx = 1,
  screen = "home",
  prepared = null,
  picks = [],
  receipt = null,
  question = "",
  busy = false,
  opened = new Set(),
  stamp = 0;
let audio = null,
  sound = false,
  toastTimer,
  posterURL,
  posterBlob,
  posterCount = 0;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const ticks = $(".ticks");
for (let i = -7; i <= 7; i++) {
  const mark = document.createElementNS("http://www.w3.org/2000/svg", "use");
  mark.setAttribute("href", "#arc-unit");
  mark.setAttribute("transform", "rotate(" + i * 12 + " 160 150)");
  ticks.append(mark);
  const ray = document.createElementNS(mark.namespaceURI, "path");
  ray.setAttribute("d", "M160 67v61");
  ray.setAttribute("transform", "rotate(" + (i * 12 + 6) + " 160 150)");
  ray.setAttribute("opacity", ".74");
  ticks.append(ray);
}
function pulseLight() {
  if (reduced.matches || !Element.prototype.animate) return;
  $(".glint").animate(
    [
      { opacity: 0.1 },
      { opacity: 1, transform: "scale(1.8,1.18)", offset: 0.46 },
      { opacity: 0.5 },
    ],
    { duration: 1400, easing: "ease-out" },
  );
}
function placeNumber(n) {
  if (reduced.matches || !Element.prototype.animate) return;
  const target = $('#slots [data-n="' + n + '"]');
  const start = $('#numbers [data-n="' + n + '"]').getBoundingClientRect();
  const dest = target.getBoundingClientRect();
  if (dest.bottom < 0) return;
  const x = start.left + start.width / 2 - dest.left - dest.width / 2;
  const y = start.top + start.height / 2 - dest.top - dest.height / 2;
  target.animate(
    [
      {
        transform:
          "translate(" + x + "px," + y + "px) scale(.54) rotate(-9deg)",
        opacity: 0.68,
      },
      { transform: "translate(0,-4px) scale(1.04) rotate(2deg)", offset: 0.8 },
      { transform: "none" },
    ],
    { duration: 435, easing: "cubic-bezier(.24,.58,.27,1)" },
  );
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const chime = (tone = 0) => {
  if (!audio || !sound) return;
  const t = audio.currentTime;
  for (const [i, freq] of [
    [0, 440],
    [1, 660],
    [2, 880],
  ]) {
    const wave = audio.createOscillator(),
      gain = audio.createGain();
    wave.type = "sine";
    wave.frequency.value = freq * 2 ** (tone / 12);
    const start = t + 0.055 * i;
    gain.gain.setValueAtTime(0.00001, start);
    gain.gain.exponentialRampToValueAtTime(0.038 / (i + 1), start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.00001, start + 1.45);
    wave.connect(gain).connect(audio.destination);
    wave.start(start);
    wave.stop(start + 1.5);
  }
};
function notice(text) {
  clearTimeout(toastTimer);
  $("#toast").textContent = text;
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 3500);
}
function show(title, html) {
  $("#dialog-title").textContent = title;
  panel.innerHTML = html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function close() {
  dlg.close();
}
dlg.addEventListener("click", (e) => {
  if (e.target === dlg) close();
});
dlg.onclose = () => {
  posterCount++;
  if (posterURL) {
    URL.revokeObjectURL(posterURL);
    posterURL = null;
    posterBlob = null;
  }
  if (Object.hasOwn(pages, location.hash.slice(1)))
    history.replaceState(null, "", location.pathname + location.search);
};
function go(s) {
  if (dlg.open) close();
  screen = s;
  document.body.classList.remove("unveiled");
  document.body.classList.toggle("inner", s !== "home");
  $$("main>section").forEach((el) => (el.hidden = el.id !== s));
  scrollTo(0, 0);
}
function select(i) {
  idx = (i + spreads.length) % spreads.length;
  const [id, title, description] = spreads[idx];
  $("#spread").textContent = title;
  $("#positions").textContent = description;
  const n = [1, 3, 4, 5, 7, 10][idx];
  const list = Array.from({ length: n }, (_, i) => i - (n - 1) / 2).sort(
    (a, b) => Math.abs(b) - Math.abs(a),
  );
  fan.innerHTML = list
    .map((i) => {
      const scale = n > 5 ? 0.83 : n > 3 ? 0.9 : 1;
      const k = n === 1 ? 0 : (2 * i) / (n - 1);
      return (
        '<img src="back.webp" alt="" ' +
        (id === "three"
          ? ""
          : 'style="--x:' +
            k * (n > 5 ? 106 : 88) +
            "%;--a:" +
            k * 15 +
            "deg;--y:" +
            (Math.abs(k) * 5 + (1 - scale) * 45) +
            "%;width:calc(var(--card)*" +
            scale +
            ");height:" +
            scale * 100 +
            '%"') +
        ">"
      );
    })
    .join("");
  pulseLight();
  fan.setAttribute("aria-label", title + "，点击更换牌阵");
}
function startOver(clear = false) {
  if (location.hash.startsWith("#v1/")) history.replaceState(null, "", location.pathname);
  if (clear) topic.value = "";
  picks = [];
  receipt = null;
  prepared = null;
  opened.clear();
  go("home");
}
function home() {
  if (screen === "result" && receipt.mode === "snapshot") return startOver(true);
  if (screen === "home") return;
  if (screen === "choose" || (screen === "result" && !saved())) {
    show(
      "返回首页？",
      "<p>" +
        (screen === "choose"
          ? "离开后这次洗牌和已选数字将不会保留。"
          : "这次抽牌还没有收藏，离开后将无法找回。") +
        '</p><div class="row"><button class="outline" data-do="close">留下</button><button data-do="leave" class="cta">返回首页</button></div>',
    );
  } else startOver(true);
}
async function begin(auto) {
  if (busy) return;
  busy = true;
  question = topic.value.trim();
  picks = [];
  opened.clear();
  const label = byAction("prepare").querySelector("span");
  label.textContent = auto ? "正在抽牌…" : "正在洗牌…";
  fan.classList.add("loading");
  pulseLight();
  topic.readOnly = true;
  const startTime = Date.now();
  try {
    const data = await (auto
      ? draw(spreads[idx][0])
      : prepare(spreads[idx][0]));
    if (!reduced.matches)
      await wait(Math.max(0, 1030 - (Date.now() - startTime)));
    if (auto) {
      result(data);
      return;
    }
    prepared = data;
    $("#select-title").textContent = prepared.spread_name;
    $("#numbers").innerHTML = Array.from(
      { length: 78 },
      (_, i) =>
        '<button data-do="pick" data-n="' +
        (i + 1) +
        '" aria-label="第 ' +
        (i + 1) +
        ' 张">' +
        (i + 1) +
        "</button>",
    ).join("");
    $$("#numbers button").forEach((el, i) =>
      el.style.setProperty("--delay", Math.floor(i / 8) * 21 + "ms"),
    );
    $(".check").textContent =
      (data.local ? "本地洗牌" : "洗牌校验码") +
      " · " +
      data.commitment.slice(0, 12) +
      "…";
    updatePicks();
    go("choose");
  } catch (e) {
    notice(e.message);
  } finally {
    label.textContent = "开始洗牌";
    fan.classList.remove("loading");
    topic.readOnly = false;
    busy = false;
  }
}
function updatePicks() {
  const n = picks.length,
    max = prepared.count;
  $("#step").textContent =
    n === max
      ? "已选齐 " + n + " 张，确认后依次翻牌"
      : "从 1 到 78 选 " +
        max +
        " 张，下一张看「" +
        prepared.positions[n] +
        "」";
  const slots = $("#slots");
  slots.dataset.size = max;
  slots.toggleAttribute("data-many", max > 5);
  slots.innerHTML = prepared.positions
    .map((pos, i) => {
      const value = picks[i];
      const attr = value
        ? 'data-do="pick" data-n="' +
          value +
          '" aria-label="取消 ' +
          esc(pos) +
          " " +
          value +
          '"'
        : 'disabled aria-label="' +
          esc(pos) +
          ' 待选" class="' +
          (n === i ? "next" : "") +
          '"';
      return (
        "<label><button " +
        attr +
        ">" +
        (value || i + 1) +
        "</button><span>" +
        esc(pos) +
        "</span></label>"
      );
    })
    .join("");
  for (const b of $$("#numbers button")) {
    const slot = picks.indexOf(+b.dataset.n);
    b.setAttribute("aria-pressed", String(slot >= 0));
    b.textContent = b.dataset.n;
    if (slot >= 0)
      b.insertAdjacentHTML("beforeend", "<sup>" + (slot + 1) + "</sup>");
  }
  const confirm = byAction("reveal");
  confirm.disabled = n !== max;
  confirm.textContent = "确认选牌　" + n + " / " + max;
  if (n === max)
    requestAnimationFrame(() => {
      if (confirm.getBoundingClientRect().bottom > innerHeight - 8)
        confirm.scrollIntoView({
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
          block: "center",
        });
    });
}
function inputPicks() {
  show(
    "按顺序输入数字",
    "<p>输入 " +
      prepared.count +
      ' 个不同的数字，范围为 1 至 78。可用空格、逗号或斜杠分隔。</p><form id="manual"><input type="text" class="manual-field" maxlength="100" autocomplete="off" aria-label="选牌数字" placeholder="例如 17 / 3 / 52"><p class="error" role="alert"></p><button class="cta">选好数字</button></form>',
  );
  const field = $(".manual-field");
  field.value = picks.join(" / ");
  field.focus();
  $("#manual").onsubmit = (e) => {
    e.preventDefault();
    const raw = field.value
        .normalize("NFKC")
        .trim()
        .split(/[\s/,、;]+/),
      v = raw.map(Number);
    let err = "";
    if (raw.some((x) => !/^\d{1,2}$/.test(x)) || v.some((x) => x < 1 || x > 78))
      err = "每个数字都应是 1 到 78 之间的整数。";
    else if (new Set(v).size !== v.length) err = "数字不能重复，请换一个号码。";
    else if (v.length !== prepared.count)
      err =
        "这个牌阵需要 " +
        prepared.count +
        " 个数字，当前是 " +
        v.length +
        " 个。";
    if (err) {
      $(".error").textContent = err;
      return;
    }
    picks = v;
    updatePicks();
    close();
  };
}
async function confirm() {
  busy = true;
  const b = byAction("reveal");
  b.disabled = true;
  b.textContent = "正在排牌…";
  try {
    const data = await reveal(prepared, picks);
    result(data);
  } catch (e) {
    notice(e.message);
    updatePicks();
  } finally {
    busy = false;
  }
}
// Move each numbered position into its place in the new spread. The parent
// carries the motion, leaving each card free to flip while it settles.
function dealFrom(origins) {
  if (!origins.length) return;
  const targets = $$(".tarot").map((button) => ({
    button,
    rect: button.querySelector(".tile").getBoundingClientRect(),
  }));
  targets.forEach(({ button, rect }, i) => {
    const from = origins[i] ?? origins[0];
    if (rect.top >= innerHeight) return;
    const scale = Math.min(0.96, Math.max(0.23, from.width / rect.width));
    const x = from.left + from.width / 2 - rect.left - rect.width / 2;
    const y = Math.max(
      -rect.top,
      from.top + from.height / 2 - rect.top - rect.height / 2,
    );
    button.animate(
      [
        {
          transform:
            "translate(" +
            x +
            "px," +
            y +
            "px) scale(" +
            scale +
            ") rotate(" +
            ((i % 3) - 1) * 5 +
            "deg)",
          opacity: 0,
        },
        { opacity: 1, offset: 0.28 },
        { transform: "none", opacity: 1 },
      ],
      {
        duration: 630,
        delay: Math.min(i, 6) * 61,
        easing: "cubic-bezier(.22,.7,.2,1)",
        fill: "backwards",
      },
    );
  });
}
function result(data, historyEntry) {
  const origins =
    historyEntry || reduced.matches || !Element.prototype.animate
      ? []
      : $$(screen === "choose" ? "#slots button" : ".fan img:last-child").map(
          (el) => el.getBoundingClientRect(),
        );
  receipt = data;
  $("#result [data-do=proof]").textContent = data.mode === "snapshot" ? "链接说明" : "抽牌凭证";
  stamp = historyEntry?.time || Date.now();
  opened.clear();
  question = historyEntry?.question ?? question;
  $("#result h1").textContent = data.spread_name;
  $("#topic").textContent = question || "";
  const el = $("#spread-result");
  el.dataset.size = data.cards.length;
  el.innerHTML = data.cards
    .map(
      (c, i) =>
        '<button class="tarot" data-do="flip" data-n="' +
        i +
        '" aria-label="翻开第 ' +
        (i + 1) +
        " 张，" +
        esc(c.position) +
        '"><b>' +
        esc(c.position) +
        '</b><div class="tile"><img src="back.webp" alt=""><span class="' +
        (c.orientation === "逆位" ? "rev" : "") +
        '"><img src="' +
        pathFor(c) +
        '" alt=""></span></div><em>' +
        (data.picks ? "第 " + data.picks[i] + " 张" : "点击翻牌") +
        "</em></button>",
    )
    .join("");
  for (const img of $$(".tile span img"))
    img.onerror = () => {
      img.parentNode.textContent = "牌图暂不可用";
    };
  $("#flipall").hidden = false;
  $("#after").hidden = true;
  $("#reveal-info").textContent = "轻点牌背翻开，再点牌面查看牌义";
  go("result");
  dealFrom(origins);
  if (historyEntry) data.cards.forEach((_, i) => flip(i, true));
}
function flip(i, restored = false) {
  const c = receipt.cards[i];
  if (opened.has(i)) {
    detail(i);
    return;
  }
  opened.add(i);
  const b = $$(".tarot")[i];
  b.classList.add("open");
  if (!restored && (!busy || opened.size === receipt.cards.length))
    pulseLight();
  b.setAttribute(
    "aria-label",
    "查看" + c.position + "，" + c.card + c.orientation,
  );
  b.querySelector("em").innerHTML =
    esc(pretty(c.card)) + " <small>" + esc(c.orientation) + "</small>";
  if (opened.size === receipt.cards.length) {
    document.body.classList.add("unveiled");
    $("#flipall").hidden = true;
    $("#after").hidden = false;
    $("#reveal-info").textContent = (receipt.mode === "snapshot" ? "已还原牌阵 · " : "") + "轻点任意牌面，查看画面与牌义";
    refreshSave();
  }
}
function detail(i) {
  const c = receipt.cards[i],
    m = meaning(c.card, c.orientation);
  show(
    pretty(c.card) + " · " + c.orientation,
    '<img class="info" alt="' +
      esc(c.card) +
      '" src="' +
      pathFor(c) +
      '" ' +
      (c.orientation === "逆位" ? 'style="transform:rotate(180deg)"' : "") +
      '><p class="key">' +
      esc(c.position) +
      "　|　" +
      esc(m.keywords) +
      "</p><p>" +
      esc(m.text) +
      '</p><p class="reflect">' +
      esc(m.question) +
      "</p><details><summary>画面描述（正放）</summary><p>" +
      esc(c.image.description) +
      "</p></details>" +
      (opened.size > 1
        ? '<div class="row"><button class="link" data-do="detail-prev" data-n="' +
          i +
          '">上一张</button>　<button class="link" data-do="detail-next" data-n="' +
          i +
          '">下一张</button></div>'
        : ""),
  );
}
function proof() {
  const r = screen === "choose" ? prepared : receipt;
  if (r.mode === "snapshot")
    return show("链接说明", "<p>这里显示链接中的牌序和正逆位。没有重新洗牌，也没有原始抽牌凭证。链接可以编辑，请勿将它用作抽牌证明。</p>");
  const items = [
    ["牌阵", r.spread],
    ["模式", r.mode],
    ["时段（北京时间）", r.time_factor],
    ["选牌顺序", r.picks?.join(" / ")],
    ["种子", r.seed],
    ["洗牌校验码", r.commitment],
  ];
  show(
    "抽牌凭证",
    "<p>" +
      (r.local
        ? "本次使用本机随机数和同一套抽牌算法。"
        : "本次由塔罗手记云端抽牌服务生成。") +
      (r.mode === "pick-v1"
        ? "洗牌时已固定牌序与正逆位。" +
          (r.seed
            ? "可用原版脚本核对结果。"
            : "请在一小时内选完，翻牌后公开种子。")
        : "代抽采用等概率无放回抽取，正位概率按牌位为 60% 或 70%。") +
      "</p>" +
      items
        .filter((x) => x[1])
        .map(([k, v]) => "<p>" + k + "<code>" + esc(v) + "</code></p>")
        .join("") +
      '<a href="https://github.com/daman-ovo-0404/tarot-skill#readme" target="_blank" rel="noopener">查看抽牌算法</a>',
  );
}
function records() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}
const sameReading = (other) =>
  receipt.mode === "snapshot"
    ? other.mode === "snapshot" && spreadHash(other) === spreadHash(receipt)
    : other.seed === receipt.seed;
const saved = () => records().some((r) => sameReading(r.receipt));
function refreshSave() {
  byAction("save").textContent = saved() ? "取消收藏" : "收藏到记录";
}
function changeSaved() {
  const list = records(),
    remove = saved();
  if (!remove && list.length >= 50) {
    notice("最多可收藏 50 组，请先移除旧记录。");
    return;
  }
  try {
    localStorage.setItem(
      HISTORY,
      JSON.stringify(
        remove
          ? list.filter((x) => !sameReading(x.receipt))
          : [{ time: stamp, receipt, question }, ...list],
      ),
    );
    refreshSave();
    notice(remove ? "已从本机移除" : "已将问题与牌阵收藏到本机");
  } catch {
    notice("无法写入本机存储，请先保存海报。");
  }
}
function historyView() {
  const list = records();
  show(
    "抽牌记录",
    "<p>" +
      (list.length
        ? "仅保存在当前浏览器，点击记录重温牌阵。"
        : "还没有收藏。翻开所有牌后，点「收藏到记录」即可保留问题和牌阵。记录仅保存在当前浏览器。") +
      "</p>" +
      list
        .map(
          ({ receipt: r, question: q, time }, i) =>
            '<button data-do="restore" data-n="' +
            i +
            '" class="entry"><img alt="" src="' +
            pathFor(r.cards[0]) +
            '"><span><b>' +
            esc(q || r.spread_name) +
            "</b><small>" +
            esc(r.spread_name) +
            " · " +
            new Date(time).toLocaleString("zh-CN", {
              month: "numeric",
              day: "numeric",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }) +
            "</small></span>" +
            icon("next") +
            "</button>",
        )
        .join(""),
  );
}
function restore(n) {
  const item = records()[n];
  if (!item) return;
  if (screen === "choose" || (screen === "result" && !saved())) {
    show(
      "打开收藏？",
      '<p>打开收藏将离开当前未保存的牌局。</p><div class="row"><button class="outline" data-do="close">留下</button><button class="cta" data-do="replace" data-n="' +
        n +
        '">打开收藏</button></div>',
    );
  } else result(item.receipt, item);
}
function prompt() {
  show(
    "交给 ChatGPT 解读",
    '<p>预览并复制这段文字，粘贴到你想继续的对话里。你可以先修改或删掉问题。</p><textarea id="reading" aria-label="解读文字" spellcheck="false"></textarea><div class="row"><button class="cta" data-do="copy">' +
      icon("copy") +
      '复制解读文字</button><a class="outline" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">打开 ChatGPT ↗</a></div><p id="copied" role="status"></p>',
  );
  $("#reading").value = readingPrompt(receipt, question);
}
async function copy() {
  const field = $("#reading");
  let ok = false;
  try {
    await navigator.clipboard.writeText(field.value);
    ok = true;
  } catch {
    field.focus();
    field.select();
    try {
      ok = document.execCommand("copy");
    } catch {}
  }
  if ($("#copied"))
    $("#copied").textContent = ok
      ? "已复制。可以切回刚才的对话，粘贴后发送。"
      : "请长按文字，全选并复制。";
}
function poster() {
  show(
    "保存牌阵",
    '<div id="render"></div>' +
      (question
        ? '<label><input type="checkbox" id="include">海报包含我的问题</label>'
        : "") +
      '<div class="row" id="downloads"></div>',
  );
  if ($("#include")) $("#include").onchange = paint;
  paint();
}
async function paint() {
  const id = ++posterCount;
  $("#render").textContent = "正在生成海报…";
  $("#downloads").innerHTML = "";
  try {
    const blob = await makePoster(
      receipt,
      $("#include")?.checked ? question : "",
    );
    if (id !== posterCount || !$("#render")) return;
    if (posterURL) URL.revokeObjectURL(posterURL);
    posterURL = URL.createObjectURL(blob);
    posterBlob = blob;
    $("#render").innerHTML =
      '<img id="poster-image" alt="牌阵海报，长按可保存" src="' +
      posterURL +
      '"><div>也可以长按图片保存</div>';
    $("#downloads").innerHTML =
      '<a class="cta" href="' +
      posterURL +
      '" download="Tarot-' +
      stamp +
      '.jpg">' +
      icon("download") +
      "下载图片</a>" +
      (navigator.canShare?.({ files: [file()] })
        ? '<button class="outline" data-do="share">分享图片</button>'
        : "");
  } catch (e) {
    if (id === posterCount && $("#render"))
      $("#render").textContent = "合图失败，请检查网络后重试。原牌阵已保留。";
  }
}
const file = () =>
  new File([posterBlob], "Tarot-" + stamp + ".jpg", { type: "image/jpeg" });
const pages = {
  help: [
    "使用帮助",
    '<h3>选一个牌阵</h3><p>左右切换，或点牌背看全部六种牌阵。你可以把问题写下来，也可以只在心里想一想。</p><h3>自己选，或交给牌组</h3><p>点「开始洗牌」，从 1 到 78 选不重复的数字。顺序对应每个牌位，点已选号码可取消。也可以直接点「帮我代抽」。</p><h3>从牌图开始看</h3><p>轻点翻牌，再点一次看牌义。翻完后可保存海报，或复制问题、牌位和画面描述，到 ChatGPT 继续聊。页面不会自动发送你的问题。</p><p>仅供娱乐和自我反思，重要决定请结合现实情况。</p><div class="row"><button class="link" data-do="privacy">隐私</button><button class="link" data-do="terms">条款</button><button class="link" data-do="support">支持</button></div>',
  ],
  privacy: [
    "隐私说明",
    '<p>洗牌服务仅接收牌阵类型、随机会话编号、校验码及选牌数字。问题只在当前页面处理。服务端在请求期间处理参数，不保存请求正文，不设用户数据库，不向广告商提供数据。会话编号一小时后失效。请不要分享未翻牌的会话编号。</p><p>点「收藏到记录」后，问题和牌阵会保存在这台设备的浏览器中，直到你取消收藏或清除网站数据。下载的海报默认不带问题。选用复制解读文字时，问题会进入剪贴板，你可以在复制前删除它。</p><p>Cloudflare 提供计算和图片托管，可能处理 IP 地址及请求元数据，按其<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">隐私政策</a>保留网络安全日志。你主动发给 ChatGPT 的内容按 <a href="https://openai.com/policies/privacy-policy/" target="_blank" rel="noopener">OpenAI 政策</a>处理。</p><button class="link" data-do="support">隐私联系</button>',
  ],
  terms: [
    "使用条款",
    "<p>塔罗手记供娱乐、创作和自我反思使用。牌面无法预测结果，也不能代替专业意见。自选牌局一小时后失效，超时后请自行决定是否重新洗牌。</p><p>代码按 MIT 许可发布。牌图仅获授权随本应用及插件分发和展示，其他权利保留。</p>",
  ],
  support: [
    "支持与隐私联系",
    '<p>塔罗手记由 daman-ovo-0404 维护。请在 <a href="https://github.com/daman-ovo-0404/tarot-skill/issues" target="_blank" rel="noopener">GitHub 项目反馈页</a>提交问题。页面公开可见，请删除聊天内容、会话编号及个人信息。</p>',
  ],
};
function listSpreads() {
  show(
    "选择牌阵",
    spreads
      .map(
        ([, name, , desc], i) =>
          '<button class="option ' +
          (i === idx ? "active" : "") +
          '" data-do="select" data-n="' +
          i +
          '"><span><b>' +
          name +
          "</b><small>" +
          desc +
          "</small></span>" +
          (i === idx ? icon("star") : icon("next")) +
          "</button>",
      )
      .join(""),
  );
}
async function toggleAudio() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
    sound = !sound;
    const b = byAction("audio");
    b.setAttribute("aria-pressed", String(sound));
    b.querySelector("small").textContent = sound ? "on" : "off";
    chime(2);
    notice(sound ? "已开启翻牌音效" : "已关闭音效");
  } catch {
    notice("当前浏览器无法播放音效");
  }
}
const actions = {
  home,
  close,
  history: historyView,
  audio: toggleAudio,
  spreads: listSpreads,
  select: (i) => {
    select(i);
    close();
  },
  prev: () => select(idx - 1),
  next: () => select(idx + 1),
  prepare: () => begin(false),
  auto: () => begin(true),
  manual: inputPicks,
  pick: (n) => {
    if (picks.includes(n)) picks = picks.filter((i) => i !== n);
    else if (picks.length < prepared.count) picks.push(n);
    else return notice("已选齐，先点一个号码取消选择。");
    updatePicks();
    if (picks.includes(n)) placeNumber(n);
  },
  proof,
  reveal: confirm,
  flip,
  flipall: async () => {
    busy = true;
    for (const [i] of receipt.cards.entries())
      if (!opened.has(i)) {
        flip(i);
        chime(i % 5);
        if (!reduced.matches) await wait(118);
      }
    busy = false;
  },
  link: async () => {
    const link = location.origin + "/" + spreadHash(receipt);
    try {
      await navigator.clipboard.writeText(link);
      notice("已复制牌阵链接，不含问题。持有链接的人可以查看牌面。");
    } catch {
      show("复制牌阵链接", '<p>长按复制。链接不含问题，持有链接的人可以查看牌面。</p><textarea readonly>' + esc(link) + '</textarea>');
    }
  },
  save: changeSaved,
  restore,
  replace: (n) => {
    const r = records()[n];
    if (r) result(r.receipt, r);
  },
  reset: () => {
    if (saved()) startOver(true);
    else home();
  },
  leave: () => startOver(screen !== "choose"),
  prompt,
  copy,
  poster,
  share: async () => {
    try {
      await navigator.share({ files: [file()] });
    } catch (e) {
      if (e.name !== "AbortError")
        $("#render div").textContent = "请改用下载图片。";
    }
  },
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-do]");
  if (!b || busy || b.disabled) return;
  const a = b.dataset.do,
    n = Number(b.dataset.n);
  if (["prepare", "auto", "flip", "pick", "next", "prev", "select"].includes(a))
    chime(a === "flip" ? 4 : 0);
  if (Object.hasOwn(pages, a)) return show(...pages[a]);
  if (a.startsWith("detail-")) {
    const order = [...opened].sort((a, b) => a - b);
    return detail(
      order[
        (order.indexOf(n) + (a === "detail-prev" ? -1 : 1) + order.length) %
          order.length
      ],
    );
  }
  await actions[a]?.(n);
});
document.addEventListener("keydown", (e) => {
  if (busy || dlg.open || screen !== "home" || e.target === topic) return;
  if (e.key === "ArrowLeft") select(idx - 1);
  if (e.key === "ArrowRight") select(idx + 1);
});
let startX = 0,
  startY = 0,
  swiped = false;
fan.ontouchstart = (e) => {
  startX = e.touches[0].clientX;
  startY = e.touches[0].clientY;
  swiped = false;
};
fan.ontouchmove = (e) => {
  if (busy || reduced.matches || e.touches.length !== 1) return;
  const dx = e.touches[0].clientX - startX;
  const dy = e.touches[0].clientY - startY;
  if (Math.abs(dy) > Math.abs(dx)) return;
  const t = Math.max(-1, Math.min(1, dx / 115));
  fan.style.transform = "translateX(" + t * 22 + "px) rotate(" + t * 5 + "deg)";
};
fan.ontouchcancel = () => fan.style.removeProperty("transform");
fan.ontouchend = (e) => {
  fan.style.removeProperty("transform");
  const delta = e.changedTouches[0].clientX - startX;
  if (
    !busy &&
    Math.abs(delta) > 48 &&
    Math.abs(e.changedTouches[0].clientY - startY) < 50
  ) {
    swiped = true;
    select(idx + (delta > 0 ? -1 : 1));
    chime();
  }
};
fan.addEventListener("click", (e) => {
  if (swiped) {
    swiped = false;
    e.stopPropagation();
  }
});
topic.onkeydown = (e) => {
  if (e.key === "Enter" && !e.isComposing) topic.blur();
};
function onHash() {
  const target = location.hash.slice(1);
  if (target.startsWith("v1/")) {
    if (busy || screen === "choose" || (screen === "result" && receipt.mode !== "snapshot" && !saved()))
      return notice("已保留当前牌局。请在新标签页打开牌阵链接。");
    try {
      const data = readSpread(location.hash);
      result(data, {question: ""});
    } catch {
      show("无法还原牌阵", "<p>请检查链接是否完整。没有重新抽牌。</p>");
    }
    return;
  }
  if (Object.hasOwn(pages, target)) show(...pages[target]);
}
window.addEventListener("hashchange", onHash);
onHash();
