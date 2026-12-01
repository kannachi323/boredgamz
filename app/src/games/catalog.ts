export type GameSlug = "chess" | "connect-four" | "gomoku" | "tictactoe" | "mahjong";

export interface GameMode {
  id: string;
  name: string;
  detail: string;
}

export interface Choice<T extends string> {
  value: T;
  label: string;
}

export interface GameDefinition {
  slug: GameSlug;
  name: string;
  modes: GameMode[];
  series?: Choice<string>[];
  clocks?: Choice<string>[];
  defaultClock?: string;
  together?: boolean;
}

const series = (...values: number[]): Choice<string>[] =>
  values.map((value) => ({ value: String(value), label: value === 1 ? "Single" : `Best of ${value}` }));

const moveClocks: Choice<string>[] = [
  { value: "off", label: "Off" },
  { value: "15", label: "15s" },
  { value: "30", label: "30s" },
  { value: "60", label: "60s" },
];

export const games: GameDefinition[] = [
  {
    slug: "chess",
    name: "Chess",
    modes: [
      { id: "blitz", name: "Blitz", detail: "3 minutes and 2 seconds a move" },
      { id: "rapid", name: "Rapid", detail: "10 minutes" },
      { id: "classical", name: "Classical", detail: "15 minutes and 10 seconds a move" },
      { id: "untimed", name: "Correspondence", detail: "No clock, play at your own pace" },
    ],
  },
  {
    slug: "connect-four",
    name: "Connect Four",
    modes: [
      { id: "classic", name: "Classic", detail: "6 by 7, four to win" },
      { id: "quick", name: "Quick", detail: "5 by 6, four to win" },
      { id: "connect-five", name: "Connect Five", detail: "7 by 8, five to win" },
    ],
    series: series(1, 3, 5, 7),
    clocks: moveClocks,
    defaultClock: "30",
  },
  {
    slug: "gomoku",
    name: "Gomoku",
    modes: [
      { id: "freestyle", name: "Freestyle", detail: "15 by 15, five or more in a row" },
      { id: "exact", name: "Exact Five", detail: "15 by 15, six in a row doesn't count" },
      { id: "compact", name: "Compact", detail: "13 by 13, five or more in a row" },
    ],
    series: series(1, 3, 5),
    clocks: moveClocks.filter((clock) => clock.value !== "15"),
    defaultClock: "off",
  },
  {
    slug: "tictactoe",
    name: "Tic-Tac-Toe",
    modes: [
      { id: "classic", name: "Classic", detail: "3 by 3, three in a row" },
      { id: "four-square", name: "Four Square", detail: "4 by 4, three in a row" },
      { id: "misere", name: "Misère", detail: "3 by 3, three in a row loses" },
    ],
    series: series(1, 3, 5, 7),
    clocks: moveClocks,
    defaultClock: "off",
  },
  {
    slug: "mahjong",
    name: "Mahjong",
    together: true,
    modes: [
      { id: "garden", name: "Shared Garden", detail: "Clear 144 tiles together in 12 minutes" },
      { id: "duel", name: "Mirror Duel", detail: "Race to clear the same 72 tiles in 8 minutes" },
      { id: "zen", name: "Zen", detail: "Clear 72 tiles together, no clock" },
    ],
  },
];

export function gameOf(slug: string | undefined) {
  return games.find((game) => game.slug === slug);
}

export function modeOf(slug: GameSlug, mode: string) {
  const game = gameOf(slug)!;
  return game.modes.find((item) => item.id === mode) ?? game.modes[0];
}

export function tableTitle(slug: GameSlug, mode: string, bestOf: number, clock: string) {
  const parts = [modeOf(slug, mode).name];
  if (bestOf > 1) parts.push(`best of ${bestOf}`);
  if (clock && clock !== "off") parts.push(`${clock} seconds a move`);
  return parts.join(", ");
}
