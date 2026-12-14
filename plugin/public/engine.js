// Browser adapter for the public Pages MCP tools. The user's question never enters this module.
// CPython MT19937 and the bundled deck below correspond to pages.js + deck-v0.1, release 1.2.0.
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
const CARDS = [
  "愚者",
  "魔术师",
  "女祭司",
  "女皇",
  "皇帝",
  "教皇",
  "恋人",
  "战车",
  "力量",
  "隐士",
  "命运之轮",
  "正义",
  "倒吊人",
  "死神",
  "节制",
  "恶魔",
  "高塔",
  "星星",
  "月亮",
  "太阳",
  "审判",
  "世界",
  "权杖Ace",
  "权杖二",
  "权杖三",
  "权杖四",
  "权杖五",
  "权杖六",
  "权杖七",
  "权杖八",
  "权杖九",
  "权杖十",
  "权杖侍从",
  "权杖骑士",
  "权杖皇后",
  "权杖国王",
  "圣杯Ace",
  "圣杯二",
  "圣杯三",
  "圣杯四",
  "圣杯五",
  "圣杯六",
  "圣杯七",
  "圣杯八",
  "圣杯九",
  "圣杯十",
  "圣杯侍从",
  "圣杯骑士",
  "圣杯皇后",
  "圣杯国王",
  "宝剑Ace",
  "宝剑二",
  "宝剑三",
  "宝剑四",
  "宝剑五",
  "宝剑六",
  "宝剑七",
  "宝剑八",
  "宝剑九",
  "宝剑十",
  "宝剑侍从",
  "宝剑骑士",
  "宝剑皇后",
  "宝剑国王",
  "星币Ace",
  "星币二",
  "星币三",
  "星币四",
  "星币五",
  "星币六",
  "星币七",
  "星币八",
  "星币九",
  "星币十",
  "星币侍从",
  "星币骑士",
  "星币皇后",
  "星币国王",
];

const SPREADS = {
  single: ["单张牌", "当前指引,1,0"],
  three: ["三牌阵", "过去,0,0|现在,1,0|未来,0,1"],
  diamond: ["五牌阵", "核心,1,0|根源,0,0|阻力,0,0|潜力,0,0|建议,1,1"],
  moon: ["月亮牌阵", "新月,1,0|上弦,0,0|满月,1,0|下弦,0,0"],
  horseshoe: [
    "马蹄形",
    "远期过去,0,0|近期过去,0,0|当前,1,0|近期未来,0,0|外部影响,1,0|建议,0,1|结果,1,1",
  ],
  celtic: [
    "凯尔特十字",
    "核心,1,0|交叉,0,0|意识目标,0,0|根基过去,0,0|近期过去,1,0|近期未来,0,0|自我,0,0|环境,0,0|希望与恐惧,0,0|结果,1,1",
  ],
};

const ART = {
  愚者: [
    "major-00.jpg",
    "白衣人站在云海上方的崖边，肩上的木棍挑着一个红布包，脚边的白狗仰起了头。",
  ],
  魔术师: [
    "major-01.jpg",
    "白衣人一手指天，一手指向石台上的五角星圆盘，头顶悬着一道横放的八字形光带。",
  ],
  女祭司: [
    "major-02.jpg",
    "黑白两根石柱之间，披着薄纱的人双手扶着膝上的卷轴，脚边立着一弯亮白的新月。",
  ],
  女皇: [
    "major-03.jpg",
    "坐在石座上的人怀抱金色麦穗，长长的白纱沿台阶垂落，身旁的河流蜿蜒伸向远山。",
  ],
  皇帝: [
    "major-04.jpg",
    "红色披风从石座两侧铺到台阶上，椅背上雕着两个朝向相反的羊头。",
  ],
  教皇: [
    "major-05.jpg",
    "白袍人手握长杖坐在两根石柱之间，台阶下跪着两个人，中间交叠着一红一白两把钥匙。",
  ],
  恋人: [
    "major-06.jpg",
    "一黑一白两个人影隔着崖间的窄缝相向而立，左侧开满红花的枝条伸到两人上方。",
  ],
  战车: [
    "major-07.jpg",
    "车前一黑一白两只狮身兽并排踏出水花，车上人肩头的蓝布向画面右侧飘起。",
  ],
  力量: [
    "major-08.jpg",
    "白狮伏在草丛里，闭着眼仰起头，白袍人一手托着它的下巴，一手轻覆在鼻梁上。",
  ],
  隐士: [
    "major-09.jpg",
    "拄着木杖的人站在崖边，把一盏印着六角星的灯伸向云海，暖光映亮了袖口。",
  ],
  命运之轮: [
    "major-10.jpg",
    "一尊人面狮身像伏在巨轮顶端，轮下一条白蛇从云雾里探出头，蛇身弯成弧线。",
  ],
  正义: [
    "major-11.jpg",
    "披着红布的人一手竖起长剑，另一手提着天平，两只空托盘悬在同一高度。",
  ],
  倒吊人: [
    "major-12.jpg",
    "白衣人的一只脚踝被绳索系在横梁上，另一条腿屈起，倒垂的头后正好有一圈金光。",
  ],
  死神: [
    "major-13.jpg",
    "白马上的人举着一面印有白玫瑰的黑旗，前景的岩石上搁着一顶王冠，旁边散落着白色花瓣。",
  ],
  节制: [
    "major-14.jpg",
    "长着白翼的人一脚踩着岩石，一脚踏进水中，壶口倾出一线金光，落入另一只手托着的碗里。",
  ],
  恶魔: [
    "major-15.jpg",
    "头生双角的黑袍人摊开双手，垂下的铁链连着两个跪地者的颈环，中段松松地垂到地面。",
  ],
  高塔: [
    "major-16.jpg",
    "一道闪电劈中海上的石塔，圆形塔顶在火光里向右翻飞，两个白色人影从塔身两侧坠落。",
  ],
  星星: [
    "major-17.jpg",
    "星光下的人倾斜手里的两只陶罐，一股水在湖面激起涟漪，另一股沿着岸边的青苔流下。",
  ],
  月亮: [
    "major-18.jpg",
    "两道石壁之间悬着一轮满月，下方的白袍人背向观者，手边的红灯笼在雾里发亮。",
  ],
  太阳: [
    "major-19.jpg",
    "白马在向日葵丛中抬起前蹄，马背上的人仰头张开双臂，手里的长红旗向左飘展。",
  ],
  审判: [
    "major-20.jpg",
    "空中的白衣人吹着系有红布的号角，水面上五个人从各自的石框里探出身子，仰头朝天。",
  ],
  世界: [
    "major-21.jpg",
    "点缀着白花和红果的椭圆藤环里，一个人悬空张开双臂，两手各握一根竖直的细杖。",
  ],
  权杖Ace: [
    "wands-01.jpg",
    "一根木枝从发亮的云层中直直伸出，顶端的红芽映在一轮淡橙色的圆日里。",
  ],
  权杖二: [
    "wands-02.jpg",
    "白袍人站在两根系着红绸的木杖之间，掌心托着一颗绘有陆地轮廓的球。",
  ],
  权杖三: [
    "wands-03.jpg",
    "白袍人立在崖边，手握三根木杖中最高的一根，远处水面上散着几艘红帆船。",
  ],
  权杖四: [
    "wands-04.jpg",
    "白花和红果串成的两道花链一前一后垂在木杖间，两个白衣人各自高举一只手。",
  ],
  权杖五: [
    "wands-05.jpg",
    "五个白衣人从不同方向探身伸出木杖，杖身在画面中央交错成网。",
  ],
  权杖六: [
    "wands-06.jpg",
    "白马抬起一只前蹄，骑马人高举的木杖顶端系着一圈绿叶和两条飘向身后的红带。",
  ],
  权杖七: [
    "wands-07.jpg",
    "白袍人站在高处，双手斜握一根系着红带的长杖，下方六根木杖从雾里斜指向上。",
  ],
  权杖八: [
    "wands-08.jpg",
    "八根开着小红花的枝条在河谷上空平行斜指右下方，尾端的红纱向左飘开。",
  ],
  权杖九: [
    "wands-09.jpg",
    "白袍人双手扶着木杖，上臂的布条染着一抹红，身旁八根木杖等距排开。",
  ],
  权杖十: [
    "wands-10.jpg",
    "白袍人弯腰背着两捆用红绳扎紧的木杖，远处一条窄路蜿蜒通向雾中的城门。",
  ],
  权杖侍从: [
    "wands-11.jpg",
    "挎着布包的白衣人仰起脸，手里细枝顶端的几片橙色嫩叶正对着淡淡的日光。",
  ],
  权杖骑士: [
    "wands-12.jpg",
    "白马向右腾跃，两只前蹄悬在空中，骑马人的红披风向左铺展开来。",
  ],
  权杖皇后: [
    "wands-13.jpg",
    "白衣人端坐在石座上，手中的向日葵开在肩头，一只黑猫蹲在脚边仰着头。",
  ],
  权杖国王: [
    "wands-14.jpg",
    "白狮卧在石座右侧，另一侧的小蜥蜴在长着红叶的木杖旁抬起了头。",
  ],
  圣杯Ace: [
    "cups-01.jpg",
    "白鸽在石杯上方展开双翼，五股清水从杯沿落下，在水面漾开一圈圈涟漪。",
  ],
  圣杯二: [
    "cups-02.jpg",
    "两个披着浅色长袍的人隔水相对，手中托起的两只银色杯子之间留着一道窄缝。",
  ],
  圣杯三: [
    "cups-03.jpg",
    "三个白袍人朝淡粉色的光轮高高举杯，脚边的白花丛里垂着紫葡萄。",
  ],
  圣杯四: [
    "cups-04.jpg",
    "树下的人托腮坐在三只杯子后方，一只手从右侧雾中伸出，托着第四只杯子。",
  ],
  圣杯五: [
    "cups-05.jpg",
    "披深灰斗篷的人低头面向岸边倒着的三只杯子，身后还有两只直立在草坡上。",
  ],
  圣杯六: [
    "cups-06.jpg",
    "圆形门洞前，站着的人递出一只盛着白花的杯子，跪坐的人伸手去接。",
  ],
  圣杯七: [
    "cups-07.jpg",
    "七只杯子悬在云层间，中间一排的两只杯子里，一边探出白龙，一边耸立着城堡。",
  ],
  圣杯八: [
    "cups-08.jpg",
    "八只杯子在浅水里排成两行，白袍人背对杯子，肩挑红色包袱拄杖前行。",
  ],
  圣杯九: [
    "cups-09.jpg",
    "白袍人仰面靠坐，双手垂在扶手外侧，身后九只杯子沿弧形墙顶依次排开。",
  ],
  圣杯十: [
    "cups-10.jpg",
    "十只银色杯子在空中排成拱形，岸边四人面向湖水，其中一人高高举起双臂。",
  ],
  圣杯侍从: [
    "cups-11.jpg",
    "一条小鱼带着水珠跃出杯口，端杯的人俯身向前，另一只手抬到嘴边。",
  ],
  圣杯骑士: [
    "cups-12.jpg",
    "白马抬起前蹄踏过浅水，马背上的人摊开手掌，掌心端端正正托着一只杯子。",
  ],
  圣杯皇后: [
    "cups-13.jpg",
    "戴冠的人低头捧着带盖的杯子，杯身和石椅侧面都刻着扇贝纹。",
  ],
  圣杯国王: [
    "cups-14.jpg",
    "白浪拍打着石座的底部，端坐的人一手举杯，另一手握着顶端形似花苞的长杖。",
  ],
  宝剑Ace: [
    "swords-01.jpg",
    "一顶银冠悬在云间的剑尖上方，冠沿右侧垂下一根挂着青果的枝条。",
  ],
  宝剑二: [
    "swords-02.jpg",
    "白衣人蒙眼坐在水边，双臂交叠在胸前，两把剑向两侧分开，右上方悬着一弯月。",
  ],
  宝剑三: [
    "swords-03.jpg",
    "灰蓝色的雨幕里，一颗红心悬在远山上方，几道裂纹从红心中央向两边分岔。",
  ],
  宝剑四: [
    "swords-04.jpg",
    "白衣人双手交叠仰卧在石台上，三把剑悬在上方，另一把横在石台侧面。",
  ],
  宝剑五: [
    "swords-05.jpg",
    "近处的白衣人俯身伸手，左后方两个人背对画面走向浓雾，脚下映着淡淡的倒影。",
  ],
  宝剑六: [
    "swords-06.jpg",
    "小船上一人站着划桨，一人低头坐着，船头六把剑的倒影随水波起伏。",
  ],
  宝剑七: [
    "swords-07.jpg",
    "白衣人赤脚向左迈步，衣摆向右飘起，身后的帐篷前有一缕烟从火堆里升起。",
  ],
  宝剑八: [
    "swords-08.jpg",
    "蒙眼的人仰头朝向右上方的淡橙色日轮，前方两把剑之间的水面映着一道亮光。",
  ],
  宝剑九: [
    "swords-09.jpg",
    "床上的人低头捧着脸，背后九把剑在暗墙上从上到下排开，窗外月亮正圆。",
  ],
  宝剑十: [
    "swords-10.jpg",
    "深色衣袍裹着伏在地上的人影，远山间露出半轮橙红色的太阳，微光映在近处的积水里。",
  ],
  宝剑侍从: [
    "swords-11.jpg",
    "白衣人站在悬崖边面向右侧，身前的剑竖直向上，层层薄纱向左飘展。",
  ],
  宝剑骑士: [
    "swords-12.jpg",
    "白马迎面奔来，前蹄腾空，骑马人的白色披风随风向画面右侧展开。",
  ],
  宝剑皇后: [
    "swords-13.jpg",
    "石椅上的人侧脸朝向画面左侧，另一侧的手掌向上摊开，头纱也朝那边飘去。",
  ],
  宝剑国王: [
    "swords-14.jpg",
    "戴冠的人正面端坐在石椅上，竖直的剑正好遮住面部中央，肩上的白纱向右飘起。",
  ],
  星币Ace: [
    "pentacles-01.jpg",
    "白袍人掌心托起一枚金色圆币，下方的月洞门框住了雾中层层起伏的田垄。",
  ],
  星币二: [
    "pentacles-02.jpg",
    "白袍人单脚立在圆石上，白色飘带绕着一高一低的两枚圆币，交叠成横躺的八字。",
  ],
  星币三: [
    "pentacles-03.jpg",
    "石拱门下，三人围着摊开的图纸，一人执笔，一人伸手指向图面，另一人捧着纸卷。",
  ],
  星币四: [
    "pentacles-04.jpg",
    "石座上的人双臂交叉，把一枚圆币抱在胸前，两只赤脚各压着一枚竖立的圆币。",
  ],
  星币五: [
    "pentacles-05.jpg",
    "两人低头走过雪地，身旁高高的尖拱窗里，五枚星形图案透出暖黄的光。",
  ],
  星币六: [
    "pentacles-06.jpg",
    "白袍人一手提着两盘齐平的天平，另一只手指尖下，两枚小圆币正落向左边摊开的手掌。",
  ],
  星币七: [
    "pentacles-07.jpg",
    "白袍人双手交叠撑在锄柄上，低头朝向藤蔓间的七枚圆币。",
  ],
  星币八: [
    "pentacles-08.jpg",
    "石台前的人举起小锤，凿尖抵着圆币中央，右边的木柱上竖排着七枚圆币。",
  ],
  星币九: [
    "pentacles-09.jpg",
    "白袍人一手扶着缠满葡萄藤的石柱，另一只手上立着一只弯喙的鸟。",
  ],
  星币十: [
    "pentacles-10.jpg",
    "月洞门前，孩子伸手碰到一只白狗的鼻尖，另一只白狗蜷在衣摆旁。",
  ],
  星币侍从: [
    "pentacles-11.jpg",
    "背着布包的人把圆币举到眼前，脚边成行的绿苗一直延伸到雾里。",
  ],
  星币骑士: [
    "pentacles-12.jpg",
    "黑马四蹄落在翻过的田地里，马背上的人面朝右方，单手托着一枚圆币。",
  ],
  星币皇后: [
    "pentacles-13.jpg",
    "戴着叶冠的人双手扶着膝上的圆币，一只白兔蹲在衣摆旁，仰起头来。",
  ],
  星币国王: [
    "pentacles-14.jpg",
    "葡萄藤沿着石椅两侧垂下，戴冠的人一手握着圆头长杖，一手搭在圆币上。",
  ],
};

// The local signing key lives only for this page's lifetime. Neither the key nor
// the seed accompanies the public commitment sent back to the UI by prepare().
let localKey;
let requestId = 0;
const checkFailed = () => Error("牌局校验未通过，已保留原来的选牌。");
const expired = () => Error("这副牌已超过一小时，请重新洗牌。");

function layout(spread) {
  if (typeof spread !== "string" || !Object.hasOwn(SPREADS, spread)) {
    throw Error("请选择一个有效的牌阵。");
  }
  const [spread_name, raw] = SPREADS[spread];
  const rows = raw.split("|").map((s) => s.split(","));
  return { spread, spread_name, rows, positions: rows.map((row) => row[0]) };
}

function timeFactor(stamp) {
  const hour = (Math.floor(stamp / 3600) + 8) % 24;
  return hour < 6 || hour >= 18 ? "night" : hour < 12 ? "morning" : "afternoon";
}

async function localSeed(session) {
  if (!crypto.subtle) throw Error("请在安全连接或 localhost 上洗牌。");
  localKey ??= crypto.subtle.generateKey(
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign"],
  );
  return BigInt(
    "0x" +
      hex(
        await crypto.subtle.sign("HMAC", await localKey, enc.encode(session)),
      ),
  );
}

async function deal({ spread, spread_name, positions }, seed, time_factor) {
  const rng = pythonRandom(seed);
  const deck = CARDS.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng.below(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const cards = deck.map((c) => [c, rng.float() < 0.5 ? "正位" : "逆位"]);
  // Field order matches the original pick-v1 sort_keys=True commitment.
  const receipt = {
    count: positions.length,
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
  return { receipt, cards };
}

function autoDeal({ rows }, seed) {
  const rng = pythonRandom(seed),
    deck = CARDS.slice();
  return rows.map((row) => [
    deck.splice(Math.floor(rng.float() * deck.length), 1)[0],
    rng.float() < (row[2] === "1" ? 0.7 : 0.6) ? "正位" : "逆位",
  ]);
}

function decorate(positions, chosen) {
  return chosen.map(([card, orientation], i) => ({
    position: positions[i],
    card,
    orientation,
    is_major: CARDS.indexOf(card) < 22,
    image: {
      original_url: "deck/" + ART[card][0],
      description: ART[card][1],
      rotation_degrees: orientation === "逆位" ? 180 : 0,
    },
  }));
}

// Null indicates an unavailable API (including plain static preview servers).
// Never replace an accepted response that failed a consistency check.
async function call(name, args) {
  if (
    globalThis.location?.protocol === "file:" ||
    globalThis.navigator?.onLine === false
  )
    return null;
  const id = ++requestId;
  const ctrl = new AbortController();
  const deadline = setTimeout(
    () => ctrl.abort(),
    name === "reveal" ? 9000 : 3000,
  );
  let body;
  try {
    const response = await fetch("/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      signal: ctrl.signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: { name: "tarot_" + name, arguments: args },
      }),
    });
    if (!response.ok) return null;
    body = await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(deadline);
  }
  if (body?.result?.isError || body?.error) {
    const message = body.error?.message || body.result.content?.[0]?.text || "";
    if (/expired/i.test(message)) throw expired();
    if (/mismatch|invalid session/i.test(message)) throw checkFailed();
    throw Error("服务暂时无法处理，请稍后重试。");
  }
  const data = body?.result?.structuredContent;
  if (!data) return null;
  if (body.id !== id || body.jsonrpc !== "2.0") throw checkFailed();
  return data;
}

function validateRemote(data, spread, expected) {
  if (
    data.spread !== spread ||
    data.deck !== "deck-v0.1" ||
    !["morning", "afternoon", "night"].includes(data.time_factor) ||
    !Array.isArray(data.cards) ||
    data.cards.length !== expected.length ||
    !data.cards.every(
      (c, i) =>
        c?.position === expected[i].position &&
        c.card === expected[i].card &&
        c.orientation === expected[i].orientation,
    )
  ) {
    throw checkFailed();
  }
}

function remoteSeed(data) {
  if (typeof data.seed !== "string" || !/^[0-9]{1,78}$/.test(data.seed))
    throw checkFailed();
  return BigInt(data.seed);
}

export async function prepare(spread) {
  const setup = layout(spread);
  const remote = await call("prepare", { spread });
  if (remote) {
    checkPrepared(remote, setup);
    return remote;
  }
  const stamp = Math.floor(Date.now() / 1000);
  const session = [spread, stamp, random()].join(".");
  const { receipt } = await deal(
    setup,
    await localSeed(session),
    timeFactor(stamp),
  );
  return { ...receipt, session, expires_in_seconds: 3600, local: true };
}

function checkPrepared(p, setup) {
  if (
    p.spread !== setup.spread ||
    p.mode !== "pick-v1" ||
    p.size !== 78 ||
    p.count !== setup.positions.length ||
    !/^[a-z]+\.[0-9]{10}\.[a-f0-9]{32}$/.test(p.session) ||
    p.session.split(".")[0] !== setup.spread ||
    !/^[a-f0-9]{64}$/.test(p.commitment) ||
    "seed" in p ||
    "cards" in p ||
    JSON.stringify(p.positions) !== JSON.stringify(setup.positions) ||
    timeFactor(Number(p.session.split(".")[1])) !== p.time_factor
  )
    throw checkFailed();
}

export async function reveal(prepared, picks) {
  const setup = layout(prepared?.spread);
  checkPrepared(prepared, setup);
  if (
    !Array.isArray(picks) ||
    picks.length !== setup.positions.length ||
    new Set(picks).size !== picks.length ||
    Array.from(picks).some((n) => !Number.isInteger(n) || n < 1 || n > 78)
  ) {
    throw Error(
      "请从 1 到 78 选 " + setup.positions.length + " 个不重复的数字。",
    );
  }
  const { session, commitment, time_factor, local } = prepared;
  const slots = picks.slice();
  if (
    local &&
    Math.floor(Date.now() / 1000) - Number(session.split(".")[1]) > 3600
  )
    throw expired();
  const remote = local
    ? null
    : await call("reveal", { session, commitment, picks: slots });
  if (!local && !remote)
    throw Error("暂时无法翻牌。请恢复连接后重试，原来的选牌会保留。");
  const seed = local ? await localSeed(session) : remoteSeed(remote);
  const { receipt, cards } = await deal(setup, seed, time_factor);
  if (receipt.commitment !== commitment) throw checkFailed();
  const chosen = decorate(
    setup.positions,
    slots.map((n) => cards[n - 1]),
  );
  if (remote) {
    if (
      remote.mode !== "pick-v1" ||
      remote.commitment !== commitment ||
      remote.time_factor !== time_factor ||
      JSON.stringify(remote.picks) !== JSON.stringify(slots)
    )
      throw checkFailed();
    validateRemote(remote, setup.spread, chosen);
  }
  return {
    ...receipt,
    picks: slots,
    seed: seed.toString(),
    deck: "deck-v0.1",
    cards: chosen,
    ...(local ? { local: true } : {}),
  };
}

export async function draw(spread) {
  const setup = layout(spread);
  const remote = await call("draw", { spread });
  const seed = remote ? remoteSeed(remote) : BigInt("0x" + random());
  const cards = decorate(setup.positions, autoDeal(setup, seed));
  if (remote) {
    if (remote.mode !== "uniform") throw checkFailed();
    validateRemote(remote, spread, cards);
  }
  return {
    spread,
    spread_name: setup.spread_name,
    time_factor: remote?.time_factor ?? timeFactor(Date.now() / 1000),
    mode: "uniform",
    seed: seed.toString(),
    deck: "deck-v0.1",
    cards,
    ...(remote ? {} : { local: true }),
  };
}

// v1 uses the stable deck-v0.1 artwork filenames, never the shuffled slots.
const cardById = new Map(CARDS.map(name => [ART[name][0].slice(0, -4), name]));

export function spreadHash(receipt) {
  const ids = receipt.cards.map(({card, orientation}) =>
    ART[card][0].slice(0, -4) + (orientation === "逆位" ? "r" : "")
  );
  return "#v1/" + receipt.spread + "/" + ids.join(".");
}

export function readSpread(hash) {
  if (hash.length > 180) throw Error("牌阵链接过长");
  const [version, spread, codes, extra] = hash.split("/");
  if (version !== "#v1" || !codes || extra !== undefined)
    throw Error("牌阵链接格式不正确");
  const { spread_name, positions } = layout(spread);
  const seen = new Set();
  const chosen = codes.split(".").map(code => {
    const reversed = code.endsWith("r");
    const card = cardById.get(reversed ? code.slice(0, -1) : code);
    if (!card || seen.has(card)) throw Error("牌面无效或重复");
    seen.add(card);
    return [card, reversed ? "逆位" : "正位"];
  });
  if (chosen.length !== positions.length) throw Error("牌数与牌阵不符");
  return {spread, spread_name, mode: "snapshot", deck: "deck-v0.1",
          cards: decorate(positions, chosen)};
}
