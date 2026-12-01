import { Chess } from "chess.js";
import { gameOf, modeOf } from "../games/catalog";
import { boardText, cellName, landing, parseCell, type Seat } from "../games/grid";
import { faceName, isFree, openPairs } from "../games/mahjong";
import { bankLeft, other, seatOf, type ActionInput, type TableState } from "./model";

export interface TableView {
  table: string;
  game: string;
  mode: string;
  status: "waiting for a player" | "playing" | "round over" | "match over";
  players: { seat: number; name: string; agent: boolean; you: boolean; left: boolean }[];
  you_are_seated: boolean;
  your_turn: boolean;
  to_move: string | null;
  round: number;
  score: number[];
  result: string | null;
  board: string;
  last_move: string | null;
  legal_moves: string[];
  how_to_move: string;
  clock_seconds: { you: number | null; opponent: number | null } | null;
  seconds_to_move: number | null;
  draw_offer: "from you" | "from your opponent" | null;
  tiles_left: number | null;
  hints_left: number | null;
}

const statusWords = {
  waiting: "waiting for a player",
  playing: "playing",
  "round-over": "round over",
  "match-over": "match over",
} as const;

export function resultLine(state: TableState, seat: Seat | null): string | null {
  if (state.status === "playing" || state.status === "waiting") return null;
  const name = (s: Seat | null) => (s === null ? "" : (state.seats[s]?.name ?? "Player"));
  const winner = state.status === "match-over" ? state.matchWinner : state.winner;
  if (state.mahjong?.shared) {
    return state.reason === "cleared together" ? "Cleared together" : `Not cleared: ${state.reason}`;
  }
  if (winner === null) return `Draw, ${state.reason}`;
  const who = winner === seat ? "You win" : `${name(winner)} wins`;
  return `${who}${state.reason ? `, ${state.reason}` : ""}`;
}

export function viewOf(state: TableState, playerId: string, now = Date.now()): TableView {
  const seat = seatOf(state, playerId);
  const game = gameOf(state.setup.game)!;
  const view: TableView = {
    table: state.setup.id,
    game: game.name,
    mode: modeOf(state.setup.game, state.setup.mode).name,
    status: statusWords[state.status],
    players: state.seats.flatMap((player, index) =>
      player ? [{ seat: index + 1, name: player.name, agent: Boolean(player.agent), you: index === seat, left: state.left[index] }] : [],
    ),
    you_are_seated: seat !== null,
    your_turn: state.status === "playing" && seat !== null && (state.turn === seat || Boolean(state.mahjong)),
    to_move: state.turn === null ? null : (state.seats[state.turn]?.name ?? null),
    round: state.round,
    score: [...state.score],
    result: resultLine(state, seat),
    board: "",
    last_move: null,
    legal_moves: [],
    how_to_move: "",
    clock_seconds: null,
    seconds_to_move: state.deadline === null ? null : Math.max(0, Math.round((state.deadline - now) / 1000)),
    draw_offer: null,
    tiles_left: null,
    hints_left: null,
  };

  if (state.grid) {
    const g = state.grid;
    const marks: [string, string] =
      g.spec.kind === "tictactoe" ? ["X", "O"] : g.spec.kind === "gomoku" ? ["B", "W"] : ["R", "Y"];
    view.board = `${boardText(g.spec, g.board, marks)}\nSeat 1 plays ${marks[0]}, seat 2 plays ${marks[1]}.`;
    view.last_move = g.last === null ? null : cellName(g.spec, g.last);
    if (g.spec.kind === "connect-four") {
      view.legal_moves = Array.from({ length: g.spec.columns }, (_, column) => column)
        .filter((column) => landing(g.spec, g.board, column) !== null)
        .map((column) => String(column + 1));
      view.how_to_move = "Name a column number, such as 4.";
    } else {
      const empty = g.board.flatMap((cell, index) => (cell === null ? [cellName(g.spec, index)] : []));
      view.legal_moves = g.spec.kind === "gomoku" && empty.length > 40 ? [] : empty;
      view.how_to_move = `Name an empty point by its column letter and row number, such as ${cellName(g.spec, Math.floor(g.board.length / 2))}.`;
    }
  }

  if (state.chess) {
    const c = state.chess;
    const board = new Chess(c.fen);
    view.board = `${board.ascii()}\nFEN ${c.fen}\nYou play ${seat === null ? "nothing" : c.white === seat ? "white (upper case)" : "black (lower case)"}.`;
    const lastMove = c.moves[c.moves.length - 1];
    view.last_move = lastMove ? lastMove.san : null;
    view.legal_moves = state.status === "playing" ? board.moves() : [];
    view.how_to_move = "Give the move in standard algebraic notation, such as Nf3, or as squares, such as g1f3.";
    if (c.bank && seat !== null) {
      const mine = bankLeft(state, seat, now);
      const theirs = bankLeft(state, other(seat), now);
      view.clock_seconds = { you: mine === null ? null : Math.round(mine / 1000), opponent: theirs === null ? null : Math.round(theirs / 1000) };
    }
    if (c.drawOffer !== null && seat !== null) view.draw_offer = c.drawOffer === seat ? "from you" : "from your opponent";
  }

  if (state.mahjong) {
    const m = state.mahjong;
    const board = m.shared || seat === null ? 0 : seat;
    const tiles = m.tiles[board];
    const removed = m.removed[board];
    const free = tiles.map((_, index) => index).filter((index) => isFree(tiles, removed, index));
    view.board = free.map((index) => `${index}: ${faceName(tiles[index].face)}`).join("\n");
    view.legal_moves = openPairs(tiles, removed).map(([a, b]) => `${a},${b}`);
    view.how_to_move = "Name two free tiles that match by their numbers, such as 12,40. Seasons match seasons and flowers match flowers.";
    view.tiles_left = removed.filter((value) => !value).length;
    view.hints_left = seat === null ? null : m.hints[seat];
  }

  return view;
}

export function parseMove(state: TableState, text: string): ActionInput | string {
  const clean = text.trim();
  if (state.grid) {
    const g = state.grid;
    const position = parseCell(g.spec, clean);
    if (position === null) return `${clean} isn't a point on this board. ${g.spec.kind === "connect-four" ? "Name a column number." : "Use a column letter and row number."}`;
    const cell = position;
    if (landing(g.spec, g.board, cell) === null) return g.spec.kind === "connect-four" ? "That column is full." : "That point is taken.";
    return { t: "move", cell };
  }
  if (state.chess) {
    const board = new Chess(state.chess.fen);
    const uci = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i.exec(clean.replace(/[-\s]/g, ""));
    try {
      const move = uci
        ? board.move({ from: uci[1].toLowerCase(), to: uci[2].toLowerCase(), promotion: uci[3]?.toLowerCase() ?? "q" })
        : board.move(clean);
      return { t: "move", from: move.from, to: move.to, promotion: move.promotion };
    } catch {
      return `${clean} isn't a legal move here. read_table lists the legal moves.`;
    }
  }
  if (state.mahjong) {
    const ids = clean.split(/[^0-9]+/).filter(Boolean).map(Number);
    if (ids.length !== 2) return "Name two tiles by their numbers, such as 12,40.";
    return { t: "pair", a: ids[0], b: ids[1] };
  }
  return "This table has no game yet.";
}

export function moveWords(state: TableState, input: ActionInput) {
  if (input.t !== "move" && input.t !== "pair") return input.t;
  if (state.grid && input.t === "move" && typeof input.cell === "number") {
    const index = landing(state.grid.spec, state.grid.board, input.cell);
    return index === null ? "" : cellName(state.grid.spec, index);
  }
  if (state.chess && input.t === "move" && input.from && input.to) {
    try {
      return new Chess(state.chess.fen).move({ from: input.from, to: input.to, promotion: input.promotion ?? "q" }).san;
    } catch {
      return `${input.from} to ${input.to}`;
    }
  }
  if (state.mahjong && input.t === "pair") {
    const tiles = state.mahjong.tiles[0];
    return tiles[input.a] ? faceName(tiles[input.a].face) : "a pair";
  }
  return "";
}
