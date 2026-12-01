import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { cellName } from "../games/grid";
import { sounds } from "../ui/sound";
import type { BoardProps } from "./types";

export function GomokuBoard({ state, canMove, onAct, look }: BoardProps) {
  const g = state.grid!;
  const n = g.spec.columns;
  const step = 100 / (n + 1);
  const boardRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<number | null>(null);
  const count = g.moves.length;
  const heard = useRef(count);
  const first = g.moves[0]?.seat ?? 0;

  useEffect(() => {
    if (count > heard.current) sounds.wood();
    heard.current = count;
  }, [count]);

  const pointAt = (event: ReactPointerEvent) => {
    const box = boardRef.current?.getBoundingClientRect();
    if (!box) return null;
    const x = Math.round(((event.clientX - box.left) / box.width) * (n + 1)) - 1;
    const y = Math.round(((event.clientY - box.top) / box.height) * (n + 1)) - 1;
    if (x < 0 || y < 0 || x >= n || y >= n) return null;
    const index = y * n + x;
    return g.board[index] === null ? index : null;
  };

  const stars = n === 15 ? [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]] : [[3, 3], [3, 9], [9, 3], [9, 9], [6, 6]];
  const winning = new Set(g.line ?? []);
  const colorOf = (seat: number) => (seat === first ? "is-black" : "is-white");
  const nextColor = state.turn === null ? "is-black" : colorOf(state.turn);

  return (
    <div className="board-fit board-lift">
      <div
        ref={boardRef}
        className="goban"
        data-look={look}
        style={{ "--n": n } as CSSProperties}
        role="grid"
        aria-label="Gomoku board"
        onPointerMove={(event) => setGhost(canMove ? pointAt(event) : null)}
        onPointerLeave={() => setGhost(null)}
        onClick={(event) => {
          const index = canMove ? pointAt(event) : null;
          if (index === null) return;
          setGhost(null);
          onAct({ t: "move", cell: index });
        }}
      >
        <svg className="goban__lines" viewBox="0 0 100 100" aria-hidden="true">
          <g stroke="var(--goban-line)" strokeWidth={0.18} opacity={0.85}>
            {Array.from({ length: n }, (_, i) => (
              <g key={i}>
                <line x1={step} y1={(i + 1) * step} x2={n * step} y2={(i + 1) * step} />
                <line x1={(i + 1) * step} y1={step} x2={(i + 1) * step} y2={n * step} />
              </g>
            ))}
          </g>
          {stars.map(([x, y]) => <circle key={`${x}-${y}`} cx={(x + 1) * step} cy={(y + 1) * step} r={0.7} fill="var(--goban-line)" />)}
        </svg>
        {g.board.map((cell, index) => {
          const x = index % n;
          const y = Math.floor(index / n);
          const style = { left: `${(x + 1) * step}%`, top: `${(y + 1) * step}%` };
          if (cell === null) {
            return <span key={index} data-cell={index} className="stone" style={{ ...style, width: 0, height: 0 }} aria-label={`${cellName(g.spec, index)}, empty`} />;
          }
          const classes = ["stone", colorOf(cell)];
          if (index === g.last) classes.push("is-last", "is-new");
          if (winning.has(index)) classes.push("is-winning");
          return <span key={index} data-cell={index} className={classes.join(" ")} style={style} aria-label={`${cellName(g.spec, index)}, ${cell === first ? "black" : "white"}`} />;
        })}
        {ghost !== null ? (
          <span className={`stone is-ghost ${nextColor}`} style={{ left: `${((ghost % n) + 1) * step}%`, top: `${(Math.floor(ghost / n) + 1) * step}%` }} />
        ) : null}
      </div>
    </div>
  );
}
