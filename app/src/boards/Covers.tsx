import type { GameSlug } from "../games/catalog";
import { MahjongFace } from "./MahjongFace";

function ChessCover() {
  return (
    <div className="cover cover--chess">
      <div className="cover__squares">
        {Array.from({ length: 12 }, (_, index) => (
          <i key={index} className={(index + Math.floor(index / 4)) % 2 ? "is-dark" : "is-light"} />
        ))}
      </div>
      <img src="art/pieces/wN.svg" alt="" className="cover__piece cover__piece--knight" />
      <img src="art/pieces/bK.svg" alt="" className="cover__piece cover__piece--king" />
    </div>
  );
}

function ConnectFourCover() {
  const red = new Set(["4-0", "4-1", "4-2", "2-2"]);
  const yellow = new Set(["3-1", "3-2", "4-4"]);
  return (
    <div className="cover cover--c4">
      <svg viewBox="0 0 140 105" aria-hidden="true">
        <rect x="25" y="14" width="90" height="78" rx="8" fill="#3f6ee0" />
        {Array.from({ length: 30 }, (_, index) => {
          const column = index % 6;
          const row = Math.floor(index / 6);
          const key = `${row}-${column}`;
          const fill = red.has(key) ? "#e8452f" : yellow.has(key) ? "#f7cd3b" : "#141b33";
          return <circle key={key} cx={34 + column * 14.5} cy={24 + row * 14.5} r={5.5} fill={fill} />;
        })}
      </svg>
    </div>
  );
}

function GomokuCover() {
  const stones: [number, number, "b" | "w"][] = [[56, 46, "b"], [70, 34, "w"], [70, 58, "b"], [84, 46, "w"], [84, 70, "b"], [42, 34, "w"], [98, 82, "b"]];
  return (
    <div className="cover cover--gomoku">
      <svg viewBox="0 0 140 105" aria-hidden="true">
        <defs>
          <radialGradient id="cover-b" cx=".34" cy=".3"><stop offset="0" stopColor="#6b6e74" /><stop offset=".7" stopColor="#111214" /></radialGradient>
          <radialGradient id="cover-w" cx=".34" cy=".3"><stop offset="0" stopColor="#fff" /><stop offset=".8" stopColor="#d9d5ca" /></radialGradient>
        </defs>
        {Array.from({ length: 9 }, (_, index) => (
          <g key={index} stroke="#3d2a12" strokeWidth=".5">
            <line x1={14 + index * 14} y1="0" x2={14 + index * 14} y2="105" />
            <line x1="0" y1={10 + index * 12} x2="140" y2={10 + index * 12} />
          </g>
        ))}
        {stones.map(([x, y, color]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={6.3} fill={`url(#cover-${color})`} />)}
      </svg>
    </div>
  );
}

function TicTacToeCover() {
  return (
    <div className="cover cover--ttt">
      <svg viewBox="0 0 140 105" fill="none" strokeLinecap="round" aria-hidden="true">
        <g stroke="#3a2c1e" strokeWidth="2.5">
          <path d="M57 14 C56 50 58 75 57 92" />
          <path d="M84 13 C85 50 83 75 84 93" />
          <path d="M32 39 C60 38 90 40 108 39" />
          <path d="M31 66 C60 67 90 65 109 66" />
        </g>
        <g stroke="#2b3f8c" strokeWidth="3.5">
          <path d="M37 19l13 13M50 19l-13 13M91 72l13 13M104 72l-13 13" />
        </g>
        <circle cx="70" cy="52" r="8" stroke="#c2412d" strokeWidth="3.5" />
      </svg>
    </div>
  );
}

function MahjongCover() {
  return (
    <div className="cover cover--mahjong">
      <div className="cover__tiles">
        <span><MahjongFace face={{ kind: "characters", rank: 1 }} /></span>
        <span><MahjongFace face={{ kind: "dragon", name: "red" }} /></span>
        <span><MahjongFace face={{ kind: "dots", rank: 5 }} /></span>
        <span><MahjongFace face={{ kind: "dragon", name: "green" }} /></span>
      </div>
    </div>
  );
}

export function GameCover({ game }: { game: GameSlug }) {
  if (game === "chess") return <ChessCover />;
  if (game === "connect-four") return <ConnectFourCover />;
  if (game === "gomoku") return <GomokuCover />;
  if (game === "tictactoe") return <TicTacToeCover />;
  return <MahjongCover />;
}
