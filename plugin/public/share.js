// All user text stays on-device. No session tokens or question in image URLs.
const layouts = {
  single: [632, 1, [[0, 0]]],
  three: [
    328,
    3,
    [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
  ],
  moon: [
    414,
    2,
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  ],
  diamond: [
    304,
    3,
    [
      [1, 1],
      [1, 2],
      [0, 1],
      [2, 1],
      [1, 0],
    ],
  ],
  horseshoe: [
    302,
    3,
    [
      [0, 2],
      [0, 1],
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
      [2, 2],
    ],
  ],
  celtic: [
    234,
    4,
    [
      [1, 1],
      [1, 2],
      [1, 0],
      [1, 3],
      [0, 1.5],
      [2, 1.5],
      [3, 3],
      [3, 2],
      [3, 1],
      [3, 0],
    ],
  ],
};
const serif =
  '"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC",serif';
const latin = 'Georgia, "Times New Roman", serif';
const ivory = "#fff4db",
  gold = "#e7c795",
  quiet = "#c6bfad",
  rule = "#8c7957";

function spreadLayout(receipt) {
  const spec = layouts[receipt?.spread];
  if (
    !Array.isArray(receipt?.cards) ||
    !Array.isArray(spec) ||
    spec[2].length !== receipt.cards.length
  )
    throw new Error("请先翻开完整的牌阵。");
  return spec;
}

export function readingPrompt(receipt, question = "") {
  spreadLayout(receipt);
  const topic = String(question).trim();
  const lines = receipt.cards.map(
    ({ position, card, orientation, image }, i) => {
      const detail = image?.description?.trim();
      return [
        i + 1 + "．" + position + "｜" + card + "（" + orientation + "）",
        detail,
      ]
        .filter(Boolean)
        .join("　");
    },
  );
  return [
    "我已经抽好了" +
      receipt.spread_name +
      "，请直接用中文解读这一组牌，保留原本的顺序和正逆位，不要重新抽牌。",
    topic
      ? "我想问的是「" + topic + "」"
      : "我没有设定具体问题，想先看看牌面中有哪些值得留意的主题。",
    lines.join("\n"),
    "文字描述的是牌图正放时的画面。请从每张牌的具体细节出发，联系牌位、传统牌义和正逆位，说说你的理解。请区分画面与联想，未提供的细节不要补写。",
    (lines.length > 1 ? "也请聊聊几张牌之间的呼应与矛盾。" : "") +
      "把它当作一次自我探索，用可能性来表达，别断言未来或替我做决定。最后给我一个这周可以试的小行动，留一个问题让我自己想想。",
  ].join("\n\n");
}

async function cardImage(card) {
  const path = new URL(card.image.original_url, location.href).pathname;
  if (!/^\/deck\/(major|wands|cups|swords|pentacles)-\d\d\.jpg$/.test(path))
    throw new Error("牌图路径无效，请检查牌阵。");
  const image = new Image();
  image.referrerPolicy = "no-referrer";
  return new Promise((resolve, reject) => {
    const fail = () => {
      clearTimeout(timer);
      reject(
        new Error("「" + card.card + "」的牌图没能加载，请稍后重试保存。"),
      );
    };
    const timer = setTimeout(fail, 18000);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = fail;
    image.src = path;
  });
}

function questionLines(ctx, question) {
  const text = String(question).replace(/\s+/gu, " ").trim();
  if (!text) return [];
  const chars =
    typeof Intl.Segmenter === "function"
      ? Array.from(
          new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(text),
          (s) => s.segment,
        )
      : Array.from(text);
  const lines = [];
  let line = "";
  for (const char of chars) {
    if (ctx.measureText(line + char).width > 965) {
      if (lines.length === 1) {
        lines.push(line + "…");
        return lines;
      }
      lines.push(line);
      line = "";
    }
    line += char;
  }
  if (line) lines.push(line);
  return lines;
}

function star(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(0.05 * r, -0.05 * r, r, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.fill();
  ctx.restore();
}

export async function makePoster(receipt, question = "") {
  const [w, cols, positions] = spreadLayout(receipt);
  const images = await Promise.all(receipt.cards.map(cardImage));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("当前浏览器不支持生成海报。");
  ctx.font = "38px " + serif;
  const q = questionLines(ctx, question);
  const W = 1200,
    mid = W / 2,
    h = w * 1.5;
  const gap = cols === 4 ? 38 : cols === 3 ? 42 : 80;
  const top = 256 + (q.length ? 24 + q.length * 55 : 0);
  const row = h + 168;
  const bottom = top + Math.max(...positions.map((p) => p[1])) * row + h + 95;
  const H = bottom + 218;
  canvas.width = W;
  canvas.height = H;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const shade = ctx.createRadialGradient(
    mid,
    H * 0.35,
    30,
    mid,
    H * 0.45,
    H * 0.7,
  );
  shade.addColorStop(0, "#1b2941");
  shade.addColorStop(0.65, "#0b1425");
  shade.addColorStop(1, "#070e1b");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  function line(x, y, x1, y1, opacity = 0.8) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rule;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  }
  function label(str, x, y, size, color = ivory, font = serif, width = W) {
    ctx.fillStyle = color;
    ctx.font = size + "px " + font;
    ctx.fillText(str, x, y, width);
  }
  ctx.strokeStyle = rule;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(33, 33, W - 66, H - 66);
  for (const x of [33, W - 33])
    for (const y of [33, H - 33]) star(ctx, x, y, 14);
  for (const x of [mid - 176, mid + 176]) {
    line(x - 99, 100, x + 99, 100);
    star(ctx, x, 100, 11);
  }
  // Three stages of the moon.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(mid + side * 50, 100);
    ctx.scale(side, 1);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(0, 0, 14, -Math.PI / 2, Math.PI / 2);
    ctx.bezierCurveTo(9, 11, 9, -11, 0, -14);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(mid, 100, 18, 0, 2 * Math.PI);
  ctx.fillStyle = gold;
  ctx.fill();
  label(Array.from(receipt.spread_name).join(" "), mid, 183, 66);
  q.forEach((s, i) => label(s, mid, 265 + i * 55, 38, quiet, serif, 1024));
  const cx = (col) => mid + (col - (cols - 1) / 2) * (w + gap);
  if (receipt.spread === "celtic") {
    const x = (cx(2) + cx(3)) / 2;
    line(x, top, x, bottom, 0.56);
  }
  if (receipt.spread === "horseshoe") {
    const y = top + 1.5 * row + h * 0.5;
    ctx.strokeStyle = rule;
    ctx.beginPath();
    ctx.arc(mid, y, 65, 0, 2 * Math.PI);
    ctx.stroke();
    line(mid, y - 143, mid, y + 143, 0.6);
    star(ctx, mid, y, 44);
  }
  ctx.imageSmoothingQuality = "high";
  receipt.cards.forEach(({ position, card, orientation }, i) => {
    const [col, r] = positions[i];
    const x = cx(col),
      y = top + r * row;
    ctx.save();
    ctx.translate(x, y + h * 0.5);
    if (orientation === "逆位") ctx.rotate(Math.PI);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-w * 0.5 - 6, -h * 0.5 - 6, w + 12, h + 12);
    ctx.drawImage(images[i], -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
    const size = cols === 4 ? 33 : cols === 3 ? 39 : 43;
    label(
      String(i + 1).padStart(2, "0") + " · " + position,
      x,
      y + h + 46,
      size - 4,
      gold,
      serif,
      w,
    );
    label(
      card.replace(/Ace$/, "首牌") + " · " + orientation,
      x,
      y + h + 99,
      size,
      ivory,
      serif,
      w + 10,
    );
  });
  line(109, bottom + 55, mid - 25, bottom + 55);
  line(mid + 25, bottom + 55, W - 109, bottom + 55);
  star(ctx, mid, bottom + 55, 15);
  label("塔 罗 手 记   ·   T A R O T   N O T E S", mid, bottom + 105, 31, gold);
  label("tarot-notes.pages.dev", mid, bottom + 152, 29, quiet, latin);
  try {
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("生成海报失败，请重试。")),
        "image/jpeg",
        0.95,
      ),
    );
  } finally {
    canvas.width = canvas.height = 1;
  }
}
