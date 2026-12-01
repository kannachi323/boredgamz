import { Chess } from "chess.js";
import type { GameSlug } from "../games/catalog";
import { emptyBoard, gridSpec, landing, lineThrough, type Cell, type GridKind, type GridSpec, type Seat } from "../games/grid";
import { canMatch, deal, openPairs, reshuffle, type Layout, type Tile } from "../games/mahjong";

export type { Seat };

export type Tone = "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "gray";

export interface Player {
  id: string;
  name: string;
  tone: Tone | null;
  agent?: boolean;
  owner?: string;
}

export interface Setup {
  id: string;
  game: GameSlug;
  mode: string;
  bestOf: number;
  clock: string;
  seed: string;
  createdAt: number;
  createdBy: string;
}

type Base = { id: string; by: string; at: number };

export type Action = Base &
  (
    | { t: "sit"; seat: Seat; player: Player }
    | { t: "leave" }
    | { t: "move"; cell?: number; from?: string; to?: string; promotion?: string }
    | { t: "pair"; a: number; b: number }
    | { t: "hint" }
    | { t: "resign" }
    | { t: "draw-offer" }
    | { t: "draw-accept" }
    | { t: "draw-decline" }
    | { t: "flag" }
    | { t: "ready" }
  );

export type ActionInput = Action extends infer A ? (A extends Action ? Omit<A, keyof Base> : never) : never;

export type Status = "waiting" | "playing" | "round-over" | "match-over";

export interface GridState {
  spec: GridSpec;
  board: Cell[];
  moves: { index: number; seat: Seat }[];
  last: number | null;
  line: number[] | null;
}

export interface ChessMove {
  from: string;
  to: string;
  san: string;
  captured?: string;
  color: "w" | "b";
}

export interface ChessState {
  fen: string;
  white: Seat;
  moves: ChessMove[];
  last: { from: string; to: string } | null;
  check: boolean;
  drawOffer: Seat | null;
  bank: [number, number] | null;
  increment: number;
}

export interface MahjongState {
  shared: boolean;
  tiles: [Tile[], Tile[]];
  removed: [boolean[], boolean[]];
  removedBy: number[];
  pairs: [number, number];
  hints: [number, number];
  hint: [[number, number] | null, [number, number] | null];
  reshuffles: [number, number];
  message: string;
  endsAt: number | null;
  startedAt: number;
}

export interface TableState {
  setup: Setup;
  seats: [Player | null, Player | null];
  left: [boolean, boolean];
  status: Status;
  round: number;
  score: [number, number];
  winner: Seat | null;
  matchWinner: Seat | null;
  reason: string;
  turn: Seat | null;
  turnSince: number;
  deadline: number | null;
  ready: [boolean, boolean];
  lastAt: number;
  grid: GridState | null;
  chess: ChessState | null;
  mahjong: MahjongState | null;
}

const FIRST_MOVE_WINDOW = 30_000;
const HINTS = 3;

const chessClocks: Record<string, [number, number] | null> = {
  blitz: [180_000, 2_000],
  rapid: [600_000, 0],
  classical: [900_000, 10_000],
  untimed: null,
};

export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export function seatOf(state: TableState, playerId: string): Seat | null {
  if (state.seats[0]?.id === playerId) return 0;
  if (state.seats[1]?.id === playerId) return 1;
  return null;
}

function initial(setup: Setup): TableState {
  return {
    setup,
    seats: [null, null],
    left: [false, false],
    status: "waiting",
    round: 0,
    score: [0, 0],
    winner: null,
    matchWinner: null,
    reason: "",
    turn: null,
    turnSince: setup.createdAt,
    deadline: null,
    ready: [false, false],
    lastAt: setup.createdAt,
    grid: null,
    chess: null,
    mahjong: null,
  };
}

export function replay(setup: Setup, actions: Action[]): TableState {
  const state = initial(setup);
  const engine: { chess: Chess | null } = { chess: null };

  const isAgent = (seat: Seat | null) => seat !== null && Boolean(state.seats[seat]?.agent);
  const bestOf = setup.game === "chess" || setup.game === "mahjong" ? 1 : Math.max(1, setup.bestOf);

  const movesBy = (seat: Seat) => {
    if (!state.chess) return 0;
    const color = state.chess.white === seat ? "w" : "b";
    return state.chess.moves.filter((move) => move.color === color).length;
  };

  const refreshDeadline = () => {
    state.deadline = null;
    if (state.status !== "playing") return;
    if (state.mahjong) {
      state.deadline = state.mahjong.endsAt;
      return;
    }
    if (state.turn === null || isAgent(state.turn)) return;
    if (state.grid) {
      const seconds = Number(setup.clock);
      if (Number.isFinite(seconds) && seconds > 0) state.deadline = state.turnSince + seconds * 1000;
      return;
    }
    if (state.chess?.bank) {
      state.deadline = state.turnSince + (movesBy(state.turn) === 0 ? FIRST_MOVE_WINDOW : state.chess.bank[state.turn]);
    }
  };

  const startRound = (at: number) => {
    state.round += 1;
    state.status = "playing";
    state.winner = null;
    state.reason = "";
    state.ready = [false, false];
    state.turnSince = at;
    const first: Seat = state.round % 2 === 1 ? 0 : 1;
    if (setup.game === "chess") {
      const chess = new Chess();
      engine.chess = chess;
      const clock = chessClocks[setup.mode] ?? null;
      state.chess = {
        fen: chess.fen(),
        white: first,
        moves: [],
        last: null,
        check: false,
        drawOffer: null,
        bank: clock ? [clock[0], clock[0]] : null,
        increment: clock ? clock[1] : 0,
      };
      state.turn = first;
    } else if (setup.game === "mahjong") {
      const layout: Layout = setup.mode === "garden" ? "full" : "compact";
      const tiles = deal(layout, `${setup.seed}:${state.round}`);
      const shared = setup.mode !== "duel";
      const duration = setup.mode === "garden" ? 12 * 60_000 : setup.mode === "duel" ? 8 * 60_000 : 0;
      state.mahjong = {
        shared,
        tiles: [tiles, tiles],
        removed: [tiles.map(() => false), tiles.map(() => false)],
        removedBy: tiles.map(() => -1),
        pairs: [0, 0],
        hints: [HINTS, HINTS],
        hint: [null, null],
        reshuffles: [0, 0],
        message: "Find two free matching tiles",
        endsAt: duration ? at + duration : null,
        startedAt: at,
      };
      state.turn = null;
    } else {
      const spec = gridSpec(setup.game as GridKind, setup.mode);
      state.grid = { spec, board: emptyBoard(spec), moves: [], last: null, line: null };
      state.turn = first;
    }
    refreshDeadline();
  };

  const endRound = (winner: Seat | null, reason: string) => {
    state.winner = winner;
    state.reason = reason;
    state.turn = null;
    state.deadline = null;
    state.ready = [false, false];
    if (state.chess) state.chess.drawOffer = null;
    if (winner !== null) state.score[winner] += 1;
    const needed = Math.floor(bestOf / 2) + 1;
    if (winner !== null && state.score[winner] >= needed) {
      state.status = "match-over";
      state.matchWinner = winner;
    } else if (bestOf === 1) {
      state.status = "match-over";
      state.matchWinner = winner;
    } else {
      state.status = "round-over";
    }
  };

  const resetMatch = () => {
    state.score = [0, 0];
    state.round = 0;
    state.matchWinner = null;
    state.winner = null;
    state.reason = "";
    state.status = "waiting";
    state.turn = null;
    state.deadline = null;
    state.ready = [false, false];
  };

  const timedOut = (at: number) => state.deadline !== null && at > state.deadline;

  const finishMahjongOnTime = () => {
    const m = state.mahjong!;
    if (m.shared) {
      endRound(null, "time ran out");
      return;
    }
    const left0 = m.removed[0].filter((removed) => !removed).length;
    const left1 = m.removed[1].filter((removed) => !removed).length;
    endRound(left0 < left1 ? 0 : left1 < left0 ? 1 : null, left0 === left1 ? "level on tiles" : "fewer tiles left");
  };

  const loseOnTime = () => {
    if (state.mahjong) finishMahjongOnTime();
    else if (state.turn !== null) endRound(other(state.turn), "on time");
  };

  for (const action of actions) {
    const at = action.at;
    if (!Number.isFinite(at)) continue;
    const seat = seatOf(state, action.by);
    let accepted = false;

    switch (action.t) {
      case "sit": {
        if (action.player?.id !== action.by || seat !== null) break;
        if (action.seat !== 0 && action.seat !== 1) break;
        const taken = state.seats[action.seat];
        if (taken && !state.left[action.seat]) break;
        if (state.status === "playing") break;
        if (taken && state.left[action.seat]) resetMatch();
        state.seats[action.seat] = {
          id: action.player.id,
          name: String(action.player.name).slice(0, 40) || "Player",
          tone: action.player.tone ?? null,
          ...(action.player.agent ? { agent: true, owner: action.player.owner } : {}),
        };
        state.left[action.seat] = false;
        accepted = true;
        if (state.seats[0] && state.seats[1] && state.status === "waiting") startRound(at);
        break;
      }
      case "leave": {
        if (seat === null) break;
        accepted = true;
        if (state.status === "playing") {
          state.left[seat] = true;
          if (state.mahjong?.shared) endRound(null, "left the table");
          else endRound(other(seat), "left the table");
          state.status = "match-over";
          state.matchWinner = state.mahjong?.shared ? null : other(seat);
        } else {
          state.seats[seat] = null;
          state.left[seat] = false;
          if (state.status !== "waiting") resetMatch();
        }
        break;
      }
      case "move": {
        if (state.status !== "playing" || seat === null || seat !== state.turn) break;
        if (timedOut(at)) {
          loseOnTime();
          accepted = true;
          break;
        }
        if (state.grid && typeof action.cell === "number") {
          const g = state.grid;
          const index = landing(g.spec, g.board, action.cell);
          if (index === null) break;
          g.board = g.board.slice();
          g.board[index] = seat;
          g.moves = [...g.moves, { index, seat }];
          g.last = index;
          accepted = true;
          const line = lineThrough(g.spec, g.board, index);
          if (line) {
            g.line = line;
            endRound(g.spec.misere ? other(seat) : seat, g.spec.misere ? "made three in a row" : "in a row");
          } else if (g.board.every((cell) => cell !== null)) {
            endRound(null, "board full");
          } else {
            state.turn = other(seat);
            state.turnSince = at;
          }
        } else if (state.chess && engine.chess && action.from && action.to) {
          const c = state.chess;
          const chess = engine.chess;
          let move;
          try {
            move = chess.move({ from: action.from, to: action.to, promotion: action.promotion || "q" });
          } catch {
            move = null;
          }
          if (!move) break;
          accepted = true;
          if (c.bank && !isAgent(seat) && movesBy(seat) > 0) {
            const left = c.bank[seat] - (at - state.turnSince);
            c.bank = seat === 0 ? [left + c.increment, c.bank[1]] : [c.bank[0], left + c.increment];
          }
          c.moves = [...c.moves, { from: move.from, to: move.to, san: move.san, captured: move.captured, color: move.color }];
          c.last = { from: move.from, to: move.to };
          c.fen = chess.fen();
          c.check = chess.inCheck();
          if (c.drawOffer !== null && c.drawOffer !== seat) c.drawOffer = null;
          if (chess.isCheckmate()) endRound(seat, "checkmate");
          else if (chess.isStalemate()) endRound(null, "stalemate");
          else if (chess.isThreefoldRepetition()) endRound(null, "repetition");
          else if (chess.isInsufficientMaterial()) endRound(null, "insufficient material");
          else if (chess.isDrawByFiftyMoves()) endRound(null, "fifty-move rule");
          else {
            state.turn = other(seat);
            state.turnSince = at;
          }
        }
        break;
      }
      case "pair": {
        const m = state.mahjong;
        if (!m || state.status !== "playing" || seat === null) break;
        if (timedOut(at)) {
          finishMahjongOnTime();
          accepted = true;
          break;
        }
        const board: Seat = m.shared ? 0 : seat;
        if (!canMatch(m.tiles[board], m.removed[board], action.a, action.b)) break;
        accepted = true;
        const removed = m.removed[board].slice();
        removed[action.a] = true;
        removed[action.b] = true;
        m.removed = board === 0 ? (m.shared ? [removed, removed] : [removed, m.removed[1]]) : [m.removed[0], removed];
        if (m.shared) {
          m.removedBy = m.removedBy.slice();
          m.removedBy[action.a] = seat;
          m.removedBy[action.b] = seat;
        }
        m.pairs = seat === 0 ? [m.pairs[0] + 1, m.pairs[1]] : [m.pairs[0], m.pairs[1] + 1];
        m.hint = seat === 0 ? [null, m.hint[1]] : [m.hint[0], null];
        if (removed.every(Boolean)) {
          endRound(m.shared ? null : seat, m.shared ? "cleared together" : "cleared the board first");
          break;
        }
        if (!openPairs(m.tiles[board], removed).length) {
          const count = m.reshuffles[board] + 1;
          const tiles = reshuffle(m.tiles[board], removed, `${setup.seed}:${state.round}:${board}:${count}`);
          m.tiles = m.shared ? [tiles, tiles] : board === 0 ? [tiles, m.tiles[1]] : [m.tiles[0], tiles];
          m.reshuffles = board === 0 ? [count, m.reshuffles[1]] : [m.reshuffles[0], count];
          m.message = m.shared
            ? "No pairs were left, so the open tiles were reshuffled"
            : `No pairs were left for ${state.seats[seat]?.name ?? "a player"}, so their open tiles were reshuffled`;
        } else {
          m.message = m.shared ? "The garden is opening up" : `${state.seats[seat]?.name ?? "A player"} cleared a pair`;
        }
        break;
      }
      case "hint": {
        const m = state.mahjong;
        if (!m || state.status !== "playing" || seat === null || m.hints[seat] <= 0) break;
        const board: Seat = m.shared ? 0 : seat;
        const pair = openPairs(m.tiles[board], m.removed[board])[0];
        if (!pair) break;
        accepted = true;
        m.hints = seat === 0 ? [m.hints[0] - 1, m.hints[1]] : [m.hints[0], m.hints[1] - 1];
        m.hint = seat === 0 ? [pair, m.hint[1]] : [m.hint[0], pair];
        break;
      }
      case "resign": {
        if (state.status !== "playing" || seat === null) break;
        accepted = true;
        if (state.mahjong?.shared) endRound(null, "gave up");
        else endRound(other(seat), "resigned");
        break;
      }
      case "draw-offer": {
        const c = state.chess;
        if (!c || state.status !== "playing" || seat === null || c.drawOffer !== null) break;
        if (c.moves.length === 0 || seat === state.turn) break;
        c.drawOffer = seat;
        accepted = true;
        break;
      }
      case "draw-accept": {
        const c = state.chess;
        if (!c || state.status !== "playing" || seat === null || c.drawOffer !== other(seat)) break;
        accepted = true;
        endRound(null, "draw agreed");
        break;
      }
      case "draw-decline": {
        const c = state.chess;
        if (!c || state.status !== "playing" || seat === null || c.drawOffer !== other(seat)) break;
        c.drawOffer = null;
        accepted = true;
        break;
      }
      case "flag": {
        if (state.status !== "playing" || state.deadline === null || at < state.deadline) break;
        accepted = true;
        loseOnTime();
        break;
      }
      case "ready": {
        if (seat === null || (state.status !== "round-over" && state.status !== "match-over")) break;
        if (!state.seats[0] || !state.seats[1] || state.left[0] || state.left[1]) break;
        state.ready = seat === 0 ? [true, state.ready[1]] : [state.ready[0], true];
        accepted = true;
        if (state.ready[0] && state.ready[1]) {
          if (state.status === "match-over") resetMatch();
          startRound(at);
        }
        break;
      }
    }

    if (accepted) {
      state.lastAt = Math.max(state.lastAt, at);
      refreshDeadline();
    }
  }

  return state;
}

export function bankLeft(state: TableState, seat: Seat, now: number): number | null {
  const c = state.chess;
  if (!c?.bank) return null;
  if (state.status !== "playing" || state.turn !== seat || state.seats[seat]?.agent) return c.bank[seat];
  const white = c.white === seat ? "w" : "b";
  if (!c.moves.some((move) => move.color === white)) return c.bank[seat];
  return Math.max(0, c.bank[seat] - (now - state.turnSince));
}

export function isOver(state: TableState) {
  return state.status === "round-over" || state.status === "match-over";
}
