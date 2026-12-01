import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { sounds } from "../ui/sound";
import type { BoardProps } from "./types";

const files = "abcdefgh";

type Placed = { key: string; square: string; color: "w" | "b"; type: string };

function place(fen: string, last: { from: string; to: string } | null, previous: Placed[]): Placed[] {
  const board = new Chess(fen).board();
  const before = new Map(previous.map((piece) => [piece.square, piece]));
  const used = new Set<string>();
  const out: Placed[] = [];
  let fresh = 0;
  board.forEach((row, r) =>
    row.forEach((piece, f) => {
      if (!piece) return;
      const square = files[f] + (8 - r);
      let key: string | undefined;
      const same = before.get(square);
      if (same && same.color === piece.color && same.type === piece.type && !(last && square === last.to)) key = same.key;
      if (!key && last && square === last.to) {
        const moved = before.get(last.from);
        if (moved && moved.color === piece.color) key = moved.key;
      }
      if (!key || used.has(key)) key = `${piece.color}${piece.type}-${square}-${previous.length}-${fresh++}`;
      used.add(key);
      out.push({ key, square, color: piece.color, type: piece.type });
    }),
  );
  return out;
}

export function ChessBoard({ state, seat, bottom, canMove, onAct, look }: BoardProps) {
  const c = state.chess!;
  const flipped = c.white !== bottom;
  const myColor = seat === null ? null : c.white === seat ? "w" : "b";
  const game = useMemo(() => new Chess(c.fen), [c.fen]);
  const placed = useRef<Placed[]>([]);
  const pieces = useMemo(() => {
    placed.current = place(c.fen, c.last, placed.current);
    return placed.current;
  }, [c.fen, c.last]);
  const [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ square: string; x: number; y: number } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const moveCount = c.moves.length;
  const heard = useRef(moveCount);

  useEffect(() => {
    if (moveCount > heard.current) {
      const last = c.moves[moveCount - 1];
      if (last?.captured) sounds.clack();
      else sounds.wood();
    }
    heard.current = moveCount;
    setPicked(null);
  }, [moveCount, c.moves]);

  const at = (square: string) => {
    const file = files.indexOf(square[0]);
    const rank = Number(square[1]);
    const x = flipped ? 7 - file : file;
    const y = flipped ? rank - 1 : 8 - rank;
    return { x, y };
  };

  const squareAt = (clientX: number, clientY: number) => {
    const box = boardRef.current?.getBoundingClientRect();
    if (!box) return null;
    const x = Math.floor(((clientX - box.left) / box.width) * 8);
    const y = Math.floor(((clientY - box.top) / box.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    const file = flipped ? 7 - x : x;
    const rank = flipped ? y + 1 : 8 - y;
    return files[file] + rank;
  };

  const targets = useMemo(() => {
    if (!picked) return [];
    return game.moves({ square: picked as Square, verbose: true }).map((move) => ({ to: move.to, capture: Boolean(move.captured) }));
  }, [game, picked]);

  const mine = (square: string) => canMove && game.get(square as Square)?.color === myColor;

  const tryMove = (from: string, to: string) => {
    if (!targets.some((target) => target.to === to) && !game.moves({ square: from as Square, verbose: true }).some((move) => move.to === to)) return false;
    onAct({ t: "move", from, to, promotion: "q" });
    setPicked(null);
    return true;
  };

  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    const square = squareAt(event.clientX, event.clientY);
    if (!square) return;
    if (picked && picked !== square && tryMove(picked, square)) return;
    if (mine(square)) {
      setPicked(square);
      sounds.pick();
      const box = boardRef.current!.getBoundingClientRect();
      setDrag({ square, x: event.clientX - box.left, y: event.clientY - box.top });
      event.currentTarget.setPointerCapture(event.pointerId);
    } else {
      setPicked(null);
    }
  };

  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const box = boardRef.current!.getBoundingClientRect();
    setDrag({ ...drag, x: event.clientX - box.left, y: event.clientY - box.top });
  };

  const up = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const to = squareAt(event.clientX, event.clientY);
    const from = drag.square;
    setDrag(null);
    if (to && to !== from) tryMove(from, to);
  };

  const kingInCheck = c.check
    ? game.board().flat().find((piece) => piece?.type === "k" && piece.color === game.turn())?.square
    : undefined;

  const squares = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const file = flipped ? 7 - x : x;
      const rank = flipped ? y + 1 : 8 - y;
      const square = files[file] + rank;
      const light = (file + rank) % 2 === 1;
      const classes = ["chess__square", light ? "is-light" : "is-dark"];
      if (c.last && (c.last.from === square || c.last.to === square)) classes.push("is-last");
      if (picked === square) classes.push("is-picked");
      if (kingInCheck === square) classes.push("is-check");
      squares.push(
        <div key={square} className={classes.join(" ")} data-square={square}>
          {y === 7 ? <span className="chess__coord chess__coord--file">{files[file]}</span> : null}
          {x === 0 ? <span className="chess__coord chess__coord--rank">{rank}</span> : null}
        </div>,
      );
    }
  }

  return (
    <div className="board-fit board-lift">
      <div className="chess-frame" data-look={look}>
        <div
          ref={boardRef}
          className="chess"
          role="grid"
          aria-label="Chess board"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setDrag(null)}
        >
          {squares}
          {targets.map((target) => {
            const { x, y } = at(target.to);
            return <span key={target.to} className={`chess__target ${target.capture ? "is-capture" : ""}`} style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }} />;
          })}
          {pieces.map((piece) => {
            const { x, y } = at(piece.square);
            const dragging = drag?.square === piece.square;
            const style = dragging
              ? { left: `calc(${drag.x}px - 6.25%)`, top: `calc(${drag.y}px - 6.25%)` }
              : { left: `${x * 12.5}%`, top: `${y * 12.5}%` };
            return (
              <span
                key={piece.key}
                className={`chess__piece ${piece.color === myColor && canMove ? "is-mine" : ""} ${dragging ? "is-dragging" : ""}`}
                style={{ ...style, backgroundImage: `url("art/pieces/${piece.color}${piece.type.toUpperCase()}.svg")` }}
                role="img"
                aria-label={`${piece.color === "w" ? "White" : "Black"} ${pieceNames[piece.type]} on ${piece.square}`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

const pieceNames: Record<string, string> = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
