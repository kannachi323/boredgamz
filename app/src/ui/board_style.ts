import { useSyncExternalStore } from "react";
import type { GameSlug } from "../games/catalog";

export const boardStyles: Partial<Record<GameSlug, { id: string; label: string }[]>> = {
  chess: [
    { id: "wood", label: "Wood" },
    { id: "sage", label: "Sage" },
    { id: "slate", label: "Slate" },
    { id: "paper", label: "Paper" },
  ],
  gomoku: [
    { id: "kaya", label: "Kaya" },
    { id: "walnut", label: "Walnut" },
    { id: "slate", label: "Slate" },
  ],
};

const listeners = new Set<() => void>();
const key = (game: GameSlug) => `boredgamz-board-${game}`;

function read(game: GameSlug) {
  const styles = boardStyles[game];
  if (!styles) return "";
  try {
    const saved = localStorage.getItem(key(game));
    return styles.some((style) => style.id === saved) ? saved! : styles[0].id;
  } catch {
    return styles[0].id;
  }
}

export function setBoardStyle(game: GameSlug, style: string) {
  try {
    localStorage.setItem(key(game), style);
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

export function useBoardStyle(game: GameSlug) {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => read(game),
  );
}
