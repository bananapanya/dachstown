/** 화물의 밑변이 갑판·화차·인부의 손에 닿는다. 마침표는 투명 도트다. */
type Names = [string, string];
type Good = { name: Names; colors: string[]; pixels: string[] };
type Trade = { shop: Names; incoming: Good; outgoing: Good };

// 짙은 외곽선, 그늘, 재질색, 하이라이트, 끈이나 표식 순서.
function good(name: Names, palette: string, pixels: string[]): Good {
  return { name, colors: palette.split(" "), pixels };
}

export const trades: Trade[] = [
  {
    shop: ["석기 작업터", "Flint knapper"],
    incoming: good(["부싯돌", "Flint"], "292d40 4b5269 8296a6 c3e5de 509eaa", [
      "...0....", "..030...", ".03210..", ".02100..", "0321030.", "02103210", ".0012100", "...0000.",
    ]),
    outgoing: good(["무두질한 가죽", "Tanned hides"], "372431 85462e c78049 f2bc77 b84c32", [
      ".00..00.", ".230220.", "..3220..", ".032220.", "03224220", ".122421.", ".10..10.", ".0....0.",
    ]),
  },
  {
    shop: ["손맷돌", "Hand quern"],
    incoming: good(["토기", "Earthenware"], "432b36 924c37 c6734e f9c58c 387f89", [
      "..0330..", "...21...", "..0220..", ".032210.", "03222210", "03444410", ".122210.", "..0000..",
    ]),
    outgoing: good(["밀가루 포대", "Flour sack"], "493337 957351 dabb80 fde7ac b45632", [
      "..0303..", "...440..", "..03210.", ".0332210", ".0322210", "03222210", "02222110", ".000000.",
    ]),
  },
  {
    shop: ["직조 공방", "Weaver’s loom"],
    incoming: good(["양모", "Fleece"], "3b3542 8b8793 d3c8b6 fff0cf 37898b", [
      "..00.00.", ".0330330", "03334320", "03224230", ".2324220", "03224210", ".1224110", "..00000.",
    ]),
    outgoing: good(["모직물", "Wool cloth"], "36253e 6e344f ba526d f0a79c e39b47", [
      "........", "..00000.", ".0332430", "03212420", "02311410", ".000000.", "03222240", ".000000.",
    ]),
  },
  {
    shop: ["활판 인쇄소", "Letterpress shop"],
    incoming: good(["종이 묶음", "Paper ream"], "393244 9993a1 e4d8bb fff4d3 378c90", [
      "........", "....0000", "..033430", "03334320", "02242210", "03334320", "01141110", ".000000.",
    ]),
    outgoing: good(["제본한 책", "Bound books"], "352737 873f37 bd5843 ffe2ad d49846", [
      "........", ".000000.", "02422420", "01333330", ".000000.", "02422240", "01333330", ".000000.",
    ]),
  },
  {
    shop: ["철강 압연소", "Steel rolling mill"],
    incoming: good(["석탄", "Coal"], "201e31 3b3a4b 596278 8ca3ae 31838d", [
      "........", "...00...", "..0320..", ".001100.", "03210320", "02102110", "04444440", ".000000.",
    ]),
    outgoing: good(["강철 코일", "Steel coil"], "282a39 555b70 94a5af ebebd9 c8773a", [
      "..00000.", ".0322430", "03211240", "02103140", "02101240", "03211240", ".0222410", "..00000.",
    ]),
  },
  {
    shop: ["회로 조립 라인", "Circuit assembly line"],
    incoming: good(["실리콘 웨이퍼", "Silicon wafers"], "242c47 505684 888dc9 d6e2ff 48b6ba", [
      "...000...", "..03230..", ".0321320.", ".3213220.", ".2132210.", "..32210..", "044444440", ".0111110.",
    ]),
    outgoing: good(["회로 기판", "Circuit boards"], "1a3338 22695d 68b88b d6f1bf edac52", [
      ".........", ".0000000.", "042222240", "012001210", "042004240", "012332210", "044141440", ".0000000.",
    ]),
  },
  {
    shop: ["유도 충전소", "Induction charger"],
    incoming: good(["재생 합금", "Recycled alloy"], "293048 58657a 93afb4 d6efe2 42b3b7", [
      ".........", "...0000..", "..033320.", ".0112110.", "..000000.", ".03303320", "044104410", ".0000000.",
    ]),
    outgoing: good(["에너지 셀", "Energy cell"], "2d2a49 544480 977dc4 e6dcff f1a652", [
      "...000...", "..03330..", "..01410..", ".0322230.", ".0244210.", ".0244210.", ".0322230.", "..00000..",
    ]),
  },
];

const stamps = new WeakMap<Good, HTMLCanvasElement[]>();

/** 작은 원본을 낮·밤에 한 번씩만 그려서 장면과 확대 표찰이 함께 쓴다. */
export function stamp(goods: Good, night: boolean) {
  let pair = stamps.get(goods);
  if (!pair) {
    pair = [];
    stamps.set(goods, pair);
  }
  const key = Number(night);
  if (pair[key]) return pair[key];
  const canvas = document.createElement("canvas");
  canvas.width = goods.pixels[0].length;
  canvas.height = goods.pixels.length;
  const ctx = canvas.getContext("2d")!;
  const colors = goods.colors.map((hex) => {
    if (!night) return "#" + hex;
    const rgb = [0, 2, 4].map((at, i) => Math.round(parseInt(hex.slice(at, at + 2), 16) * [0.74, 0.8, 0.9][i]));
    return `rgb(${rgb.join(",")})`;
  });
  goods.pixels.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      ctx.fillStyle = colors[Number(row[x])];
      ctx.fillRect(x, y, 1, 1);
    }
  });
  pair[key] = canvas;
  return canvas;
}
