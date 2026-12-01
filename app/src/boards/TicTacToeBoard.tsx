import { useEffect, useRef, type CSSProperties } from "react";
import { cellName } from "../games/grid";
import { sounds } from "../ui/sound";
import type { BoardProps } from "./types";

function wobble(index: number, salt: number) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return (value - Math.floor(value) - 0.5) * 6;
}

export function TicTacToeBoard({ state, canMove, onAct }: BoardProps) {
  const g = state.grid!;
  const n = g.spec.columns;
  const size = 300;
  const cell = size / n;
  const count = g.moves.length;
  const heard = useRef(count);
  const shownFrom = useRef<{ round: number; moves: number }>({ round: state.round, moves: count });
  if (shownFrom.current.round !== state.round) shownFrom.current = { round: state.round, moves: 0 };
  const still = shownFrom.current.moves;
  const first = g.moves[0]?.seat ?? 0;

  useEffect(() => {
    if (count > heard.current) sounds.pen();
    heard.current = count;
  }, [count]);

  const center = (index: number) => ({ x: (index % n) * cell + cell / 2, y: Math.floor(index / n) * cell + cell / 2 });
  const r = cell * 0.3;

  const grid = [];
  for (let i = 1; i < n; i++) {
    const p = i * cell;
    grid.push(<path key={`v${i}`} className={`ink ink--grid ${still ? "is-still" : ""}`} style={{ animationDelay: `${i * 0.08}s` }} d={`M${p} 22 C ${p - 2} ${size * 0.4}, ${p + 2} ${size * 0.66}, ${p} ${size - 22}`} />);
    grid.push(<path key={`h${i}`} className={`ink ink--grid ${still ? "is-still" : ""}`} style={{ animationDelay: `${0.16 + i * 0.08}s` }} d={`M22 ${p} C ${size * 0.4} ${p - 3}, ${size * 0.66} ${p + 3}, ${size - 22} ${p}`} />);
  }

  const marks = g.moves.map((move, index) => {
    const { x, y } = center(move.index);
    const drawn = index < still ? "is-still" : "";
    if (move.seat === first) {
      return (
        <g key={index}>
          <path className={`ink ink--x ${drawn}`} d={`M${x - r + wobble(index, 1)} ${y - r + wobble(index, 2)} L${x + r + wobble(index, 3)} ${y + r + wobble(index, 4)}`} />
          <path className={`ink ink--x ${drawn}`} style={{ animationDelay: "0.2s" }} d={`M${x + r + wobble(index, 5)} ${y - r + wobble(index, 6)} L${x - r + wobble(index, 7)} ${y + r + wobble(index, 8)}`} />
        </g>
      );
    }
    return (
      <path
        key={index}
        className={`ink ink--o ${drawn}`}
        d={`M${x + r} ${y} C ${x + r} ${y + r * 0.63}, ${x + r * 0.57} ${y + r}, ${x} ${y + r} C ${x - r * 0.6} ${y + r}, ${x - r} ${y + r * 0.6}, ${x - r} ${y} C ${x - r} ${y - r * 0.63}, ${x - r * 0.53} ${y - r}, ${x + 2} ${y - r} C ${x + r * 0.6} ${y - r}, ${x + r} ${y - r * 0.57}, ${x + r * 1.03} ${y + 4}`}
      />
    );
  });

  let strike = null;
  if (g.line && g.line.length >= 2) {
    const sorted = [...g.line].sort((a, b) => a - b);
    const a = center(sorted[0]);
    const b = center(sorted[sorted.length - 1]);
    const dx = (b.x - a.x) * 0.18;
    const dy = (b.y - a.y) * 0.18;
    strike = <line className="ink ink--strike" x1={a.x - dx} y1={a.y - dy} x2={b.x + dx} y2={b.y + dy} />;
  }

  return (
    <div className="board-fit board-lift">
      <div className="ttt" style={{ "--columns": n } as CSSProperties}>
        <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          {grid}
          {marks}
          {strike}
        </svg>
        <div className="ttt__cells">
          {g.board.map((value, index) => (
            <button
              key={index}
              type="button"
              className="ttt__cell"
              data-cell={index}
              disabled={!canMove || value !== null}
              aria-label={`${cellName(g.spec, index)}, ${value === null ? "empty" : value === first ? "X" : "O"}`}
              onClick={() => onAct({ t: "move", cell: index })}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
