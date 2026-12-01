import { useEffect, useRef, useState, type CSSProperties } from "react";
import { landing } from "../games/grid";
import { sounds } from "../ui/sound";
import type { BoardProps } from "./types";

const colorOf = (seat: number) => (seat === 0 ? "is-red" : "is-yellow");

export function ConnectFourBoard({ state, seat, canMove, onAct }: BoardProps) {
  const g = state.grid!;
  const { rows, columns } = g.spec;
  const [hover, setHover] = useState<number | null>(null);
  const count = g.moves.length;
  const seen = useRef(count);
  const [fresh, setFresh] = useState<number | null>(null);

  useEffect(() => {
    if (count > seen.current) {
      setFresh(count - 1);
      const row = Math.floor(g.moves[count - 1].index / columns);
      const timer = window.setTimeout(sounds.clack, (280 + row * 60) * 0.8);
      seen.current = count;
      return () => window.clearTimeout(timer);
    }
    seen.current = count;
    setFresh(null);
  }, [count, g.moves, columns]);

  const winning = new Set(g.line ?? []);
  const holes = [];
  for (let i = 0; i < rows * columns; i++) {
    const cx = 50 + (i % columns) * 100;
    const cy = 50 + Math.floor(i / columns) * 100;
    holes.push({ i, cx, cy });
  }

  return (
    <div className="c4" style={{ "--columns": columns, "--rows": rows } as CSSProperties}>
      <div
        className="c4__hover"
        style={{ left: `calc(${hover ?? 0} * 100% / ${columns})`, opacity: canMove && hover !== null ? 1 : 0 }}
        aria-hidden="true"
      >
        <span className={`disc ${colorOf(seat ?? 0)}`} />
      </div>
      <div className="c4__grid board-lift">
        <div className="c4__discs">
          {g.moves.map((move, index) => {
            const row = Math.floor(move.index / columns);
            const column = move.index % columns;
            const dropping = index === fresh;
            const style = {
              left: `calc(${column + 0.1} * 100% / ${columns})`,
              top: `calc(${row + 0.1} * 100% / ${rows})`,
              "--drop-from": `-${(row + 1.3) * 125}%`,
              "--drop-time": `${0.28 + row * 0.06}s`,
            } as CSSProperties;
            return <span key={index} className={`disc ${colorOf(move.seat)} ${dropping ? "is-dropping" : ""} ${winning.has(move.index) ? "is-winning" : ""}`} style={style} />;
          })}
        </div>
        <svg className="c4__rack" viewBox={`0 0 ${columns * 100} ${rows * 100}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="c4-rack" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#4f7ee8" />
              <stop offset="1" stopColor="#2e56c2" />
            </linearGradient>
            <radialGradient id="c4-rim" cx=".5" cy=".5" r=".5">
              <stop offset=".78" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity=".35" />
            </radialGradient>
            <mask id="c4-holes">
              <rect width={columns * 100} height={rows * 100} fill="#fff" />
              {holes.map(({ i, cx, cy }) => <circle key={i} cx={cx} cy={cy} r={40} fill="#000" />)}
            </mask>
          </defs>
          <rect width={columns * 100} height={rows * 100} rx={22} fill="url(#c4-rack)" mask="url(#c4-holes)" />
          {holes.map(({ i, cx, cy }) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r={43} fill="none" stroke="#21449f" strokeWidth={6} opacity={0.8} />
              <circle cx={cx} cy={cy} r={40} fill="url(#c4-rim)" />
            </g>
          ))}
          <rect x={3} y={3} width={columns * 100 - 6} height={rows * 100 - 6} rx={20} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={3} />
        </svg>
        <div className="c4__columns" onPointerLeave={() => setHover(null)}>
          {Array.from({ length: columns }, (_, column) => {
            const open = landing(g.spec, g.board, column) !== null;
            return (
              <button
                key={column}
                type="button"
                className="c4__column"
                data-column={column}
                disabled={!canMove || !open}
                aria-label={`Drop in column ${column + 1}${open ? "" : ", full"}`}
                onPointerEnter={() => setHover(column)}
                onClick={() => onAct({ t: "move", cell: column })}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
