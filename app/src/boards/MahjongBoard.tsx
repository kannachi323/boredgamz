import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { faceName, isFree } from "../games/mahjong";
import { sounds } from "../ui/sound";
import { MahjongFace } from "./MahjongFace";
import type { BoardProps } from "./types";

export function MahjongBoard({ state, seat, canMove, onAct }: BoardProps) {
  const m = state.mahjong!;
  const board = m.shared || seat === null ? 0 : seat;
  const tiles = m.tiles[board];
  const removed = m.removed[board];
  const hint = seat === null ? null : m.hint[seat];
  const feltRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [picked, setPicked] = useState<number | null>(null);
  const [shaking, setShaking] = useState<number | null>(null);
  const [going, setGoing] = useState<number[]>([]);
  const before = useRef(removed);

  useLayoutEffect(() => {
    const felt = feltRef.current;
    if (!felt) return;
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(felt);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const gone = removed.flatMap((value, index) => (value && !before.current[index] ? [index] : []));
    before.current = removed;
    if (!gone.length) return;
    sounds.clack();
    setGoing(gone);
    setPicked((current) => (current !== null && removed[current] ? null : current));
    const timer = window.setTimeout(() => setGoing([]), 460);
    return () => window.clearTimeout(timer);
  }, [removed]);

  const columns = Math.max(...tiles.map((tile) => tile.x)) + 1;
  const rows = Math.max(...tiles.map((tile) => tile.y)) + 1;
  const tw = Math.max(16, Math.min((box.width - 64) / (columns + 0.4), ((box.height - 64) / (rows + 0.4)) * 0.76));
  const th = tw / 0.76;

  const choose = (index: number) => {
    if (!canMove) return;
    if (!isFree(tiles, removed, index)) {
      setShaking(index);
      window.setTimeout(() => setShaking(null), 300);
      return;
    }
    if (picked === null || picked === index) {
      setPicked(picked === index ? null : index);
      sounds.pick();
      return;
    }
    if (tiles[picked].group === tiles[index].group) {
      onAct({ t: "pair", a: picked, b: index });
      setPicked(null);
    } else {
      setPicked(index);
      sounds.pick();
    }
  };

  return (
    <div ref={feltRef} className="felt">
      {box.width ? (
        <div
          className="mj"
          style={
            {
              "--tw": `${tw - 3}px`,
              "--th": `${th - 3}px`,
              width: columns * tw,
              height: rows * th,
              left: (box.width - columns * tw) / 2,
              top: (box.height - rows * th) / 2,
            } as CSSProperties
          }
        >
          {tiles.map((tile, index) => {
            const out = going.includes(index);
            if (removed[index] && !out) return null;
            const free = isFree(tiles, removed, index);
            const classes = ["mj-tile"];
            if (!free && !out) classes.push("is-blocked");
            if (picked === index) classes.push("is-picked");
            if (hint?.includes(index)) classes.push("is-hint");
            if (out) classes.push("is-going");
            if (shaking === index) classes.push("is-shaking");
            return (
              <button
                key={index}
                type="button"
                data-tile={index}
                className={classes.join(" ")}
                style={
                  {
                    left: tile.x * tw - tile.z * tw * 0.13,
                    top: tile.y * th - tile.z * th * 0.12,
                    zIndex: tile.z * 100 + tile.y * 10 + tile.x,
                    "--turn": `${((index * 37) % 30) - 15}deg`,
                  } as CSSProperties
                }
                aria-label={`${faceName(tile.face)}${free ? "" : ", blocked"}`}
                onClick={() => choose(index)}
              >
                <span className="mj-tile__body">
                  <MahjongFace face={tile.face} />
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

