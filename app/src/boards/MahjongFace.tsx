import type { Face } from "../games/mahjong";

const numerals = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const winds = { east: "東", south: "南", west: "西", north: "北" };
const seasons = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
const flowers = { plum: "梅", orchid: "蘭", chrysanthemum: "菊", bamboo: "竹" };

const layouts: Record<number, [number, number][]> = {
  1: [[20, 26]],
  2: [[20, 14], [20, 38]],
  3: [[11, 12], [20, 26], [29, 40]],
  4: [[12, 14], [28, 14], [12, 38], [28, 38]],
  5: [[12, 12], [28, 12], [20, 26], [12, 40], [28, 40]],
  6: [[12, 11], [28, 11], [12, 26], [28, 26], [12, 41], [28, 41]],
  7: [[10, 9], [20, 13], [30, 17], [13, 31], [27, 31], [13, 43], [27, 43]],
  8: [[12, 8], [28, 8], [12, 20], [28, 20], [12, 32], [28, 32], [12, 44], [28, 44]],
  9: [[10, 10], [20, 10], [30, 10], [10, 26], [20, 26], [30, 26], [10, 42], [20, 42], [30, 42]],
};

const ink = { blue: "#1d5fb0", green: "#1f7a42", red: "#c0281c", black: "#1b1a19", navy: "#1d3f9c" };

function Glyph({ text, color, size = 30, y = 38 }: { text: string; color: string; size?: number; y?: number }) {
  return (
    <text x="20" y={y} textAnchor="middle" fontSize={size} fontWeight={700} fill={color} fontFamily="'Songti SC', 'Noto Serif CJK SC', serif">
      {text}
    </text>
  );
}

export function MahjongFace({ face }: { face: Face }) {
  let art;
  if (face.kind === "characters") {
    art = (
      <>
        <Glyph text={numerals[face.rank]} color={ink.navy} size={18} y={22} />
        <Glyph text="萬" color={ink.red} size={20} y={46} />
      </>
    );
  } else if (face.kind === "dots") {
    const radius = face.rank === 1 ? 11 : face.rank > 6 ? 4.6 : 6;
    art = layouts[face.rank].map(([x, y], index) => {
      const color = index % 3 === 0 ? ink.blue : index % 3 === 1 ? ink.green : ink.red;
      return (
        <g key={index}>
          <circle cx={x} cy={y} r={radius} fill={color} />
          <circle cx={x} cy={y} r={radius * 0.45} fill="#fffdf6" />
          <circle cx={x} cy={y} r={radius * 0.2} fill={index % 3 === 1 ? ink.red : ink.blue} />
        </g>
      );
    });
  } else if (face.kind === "bamboo") {
    const tall = face.rank > 6 ? 10 : 14;
    art = layouts[face.rank].map(([x, y], index) => (
      <g key={index} transform={`translate(${x} ${y})`}>
        <rect x={-2.6} y={-tall / 2} width={5.2} height={tall} rx={2.2} fill={face.rank === 1 || index % 4 === 3 ? ink.red : ink.green} />
        <rect x={-2.6} y={-0.6} width={5.2} height={1.2} fill="#0e4d27" opacity={0.6} />
      </g>
    ));
  } else if (face.kind === "wind") {
    art = <Glyph text={winds[face.name]} color={ink.black} />;
  } else if (face.kind === "dragon") {
    art =
      face.name === "white" ? (
        <>
          <rect x="8" y="9" width="24" height="34" rx="3" fill="none" stroke="#2b56b8" strokeWidth="2.5" />
          <rect x="12" y="13" width="16" height="26" rx="2" fill="none" stroke="#2b56b8" strokeWidth="1.2" />
        </>
      ) : (
        <Glyph text={face.name === "red" ? "中" : "發"} color={face.name === "red" ? ink.red : ink.green} />
      );
  } else if (face.kind === "season") {
    art = <Glyph text={seasons[face.name]} color={ink.green} />;
  } else {
    art = <Glyph text={flowers[face.name]} color={ink.red} />;
  }
  return (
    <svg className="mj-face" viewBox="0 0 40 52" aria-hidden="true">
      {art}
    </svg>
  );
}
