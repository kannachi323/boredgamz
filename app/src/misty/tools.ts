import { agentOfCall, joinAsAgent, registerTool, type AgentCaller, type Misty, type PageToolOptions, type Room } from "@misty/sdk";
import { gameOf, type GameSlug } from "../games/catalog";
import { seatOf, type ActionInput, type Player, type Seat, type TableState } from "../tables/model";
import {
  agentPlayer,
  agentWriter,
  append,
  createTable,
  lobbyRoom,
  personPlayer,
  personWriter,
  publish,
  say,
  stateOf,
  tableRoom,
  type TableSummary,
  type Writer,
} from "../tables/store";
import { moveWords, parseMove, viewOf, type TableView } from "../tables/view";
import { TOOL_SPECS, type ToolName } from "./tool_specs";

type Input = Record<string, unknown>;

interface Actor {
  player: Player;
  agent: AgentCaller | null;
  writer(room: Room): Writer;
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

function actorFor(misty: Misty, options: PageToolOptions): Actor {
  const agent = options.agent ?? agentOfCall(options);
  if (!agent) return { player: personPlayer(misty), agent: null, writer: personWriter };
  return { player: agentPlayer(misty, agent), agent, writer: (room) => agentWriter(room, agent) };
}

async function openTable(misty: Misty, id: unknown) {
  if (typeof id !== "string" || !id.trim()) throw new Error("Name the table by its id; list_tables gives them.");
  const room = tableRoom(misty, id.trim());
  await room.synced;
  const state = stateOf(room.doc);
  if (!state) throw new Error(`There is no table ${id} in this Space. list_tables shows the tables there are.`);
  return { room, state };
}

function current(room: Room): TableState {
  const state = stateOf(room.doc);
  if (!state) throw new Error("The table is gone.");
  return state;
}

function progress(state: TableState) {
  return [
    state.status,
    state.round,
    state.grid?.moves.length ?? 0,
    state.chess?.moves.length ?? 0,
    state.chess?.drawOffer ?? "",
    state.mahjong ? state.mahjong.pairs.join() + state.mahjong.hints.join() : "",
    state.seats.map((seat) => seat?.id ?? "").join(),
    state.ready.join(),
  ].join("|");
}

function targetOf(state: TableState, input: ActionInput): string | null {
  if (input.t === "move" && state.grid && typeof input.cell === "number") {
    return state.grid.spec.kind === "connect-four" ? `[data-column="${input.cell}"]` : `[data-cell="${input.cell}"]`;
  }
  if (input.t === "move" && input.to) return `[data-square="${input.to}"]`;
  if (input.t === "pair") return `[data-tile="${input.b}"]`;
  return null;
}

function hoverOf(input: ActionInput): number | string | null {
  if (input.t === "move") return input.to ?? (typeof input.cell === "number" ? input.cell : null);
  if (input.t === "pair") return input.b;
  return null;
}

export async function registerTools(misty: Misty, show: (tableId: string | null) => void) {
  const lobby = lobbyRoom(misty);

  const refresh = (actor: Actor, room: Room) => {
    const state = stateOf(room.doc);
    if (state) void lobby.synced.then(() => publish(actor.writer(lobby), lobby, state));
  };

  const act = async (actor: Actor, room: Room, input: ActionInput, options: PageToolOptions, doing?: string) => {
    const before = current(room);
    show(before.setup.id);
    const target = targetOf(before, input);
    if (target && options.point) {
      await frame();
      await frame();
      const element = document.querySelector(target);
      if (element) options.point(element, doing);
    }
    if (actor.agent) joinAsAgent(room, actor.agent).setPresence({ hover: hoverOf(input) });
    append(actor.writer(room), actor.player, input);
    refresh(actor, room);
    const after = current(room);
    if (progress(after) === progress(before)) return null;
    return after;
  };

  const seated = (state: TableState, actor: Actor): Seat => {
    const seat = seatOf(state, actor.player.id);
    if (seat === null) throw new Error("You aren't seated at this table. join_table takes an open seat.");
    return seat;
  };

  const handlers: Record<ToolName, (input: Input, options: PageToolOptions) => Promise<unknown>> = {
    async list_tables(_input, options) {
      const actor = actorFor(misty, options);
      await lobby.synced;
      const tables = [...lobby.doc.getMap<TableSummary>("tables").values()]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((t) => ({
          table: t.id,
          game: gameOf(t.game)?.name ?? t.game,
          mode: gameOf(t.game)?.modes.find((mode) => mode.id === t.mode)?.name ?? t.mode,
          status: t.status === "waiting" ? "waiting for a player" : t.status.replace("-", " "),
          players: t.seats.filter((seat): seat is Player => Boolean(seat)).map((seat) => (seat.agent ? `${seat.name} (agent)` : seat.name)),
          open_seat: t.status === "waiting" && t.seats.some((seat) => !seat),
          you_are_seated: t.seats.some((seat) => seat?.id === actor.player.id),
          your_turn: t.turn === actor.player.id,
        }));
      return { tables };
    },

    async create_table(input, options) {
      const actor = actorFor(misty, options);
      const game = gameOf(String(input.game ?? ""));
      if (!game) throw new Error("Pick a game: chess, connect-four, gomoku, tictactoe or mahjong.");
      const mode = game.modes.find((item) => item.id === input.mode)?.id ?? game.modes[0].id;
      const bestOf = game.series && typeof input.best_of === "number" ? input.best_of : 1;
      const clock = game.clocks && typeof input.move_clock === "string" ? input.move_clock : "off";
      const seat: Seat = input.seat === 2 ? 1 : 0;
      const id = await createTable(misty, actor.player, { game: game.slug as GameSlug, mode, bestOf, clock, seat }, {
        table: actor.writer,
        lobby: actor.writer,
      });
      show(id);
      return viewOf(current(tableRoom(misty, id)), actor.player.id);
    },

    async join_table(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      if (seatOf(state, actor.player.id) !== null) return viewOf(state, actor.player.id);
      const seat = ([0, 1] as Seat[]).find((index) => !state.seats[index] || state.left[index]);
      if (seat === undefined || state.status === "playing") throw new Error("Both seats are taken. read_table lets you watch it.");
      const after = await act(actor, room, { t: "sit", seat, player: actor.player }, options);
      if (!after) throw new Error("The seat was taken just now. list_tables shows tables with an open seat.");
      return viewOf(after, actor.player.id);
    },

    async read_table(input, options) {
      const actor = actorFor(misty, options);
      const { state } = await openTable(misty, input.table);
      show(state.setup.id);
      return viewOf(state, actor.player.id);
    },

    async wait_for_turn(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      show(state.setup.id);
      const seconds = typeof input.seconds === "number" ? Math.min(110, Math.max(5, input.seconds)) : 45;
      const start = progress(state);
      const ready = (now: TableState) => {
        if (now.mahjong) return progress(now) !== start || now.status !== "playing";
        if (now.status === "playing") return viewOf(now, actor.player.id).your_turn;
        return now.status !== "waiting" && progress(now) !== start;
      };
      if (state.status === "playing" && (state.mahjong || viewOf(state, actor.player.id).your_turn)) return viewOf(state, actor.player.id);
      return await new Promise<TableView>((resolve, reject) => {
        const finish = () => {
          room.doc.off("update", check);
          window.clearTimeout(timer);
          options.signal.removeEventListener("abort", stop);
          resolve(viewOf(current(room), actor.player.id));
        };
        const check = () => {
          const now = stateOf(room.doc);
          if (now && ready(now)) finish();
        };
        const stop = () => {
          room.doc.off("update", check);
          window.clearTimeout(timer);
          reject(new Error("Stopped waiting."));
        };
        const timer = window.setTimeout(finish, seconds * 1000);
        room.doc.on("update", check);
        options.signal.addEventListener("abort", stop, { once: true });
      });
    },

    async play_move(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      const seat = seated(state, actor);
      if (state.status !== "playing") throw new Error("No round is being played. play_again starts the next one once both players are ready.");
      if (!state.mahjong && state.turn !== seat) throw new Error(`It's ${state.seats[state.turn ?? 0]?.name ?? "the other player"}'s turn. wait_for_turn waits for yours.`);
      const parsed = parseMove(state, String(input.move ?? ""));
      if (typeof parsed === "string") throw new Error(parsed);
      const words = moveWords(state, parsed);
      const after = await act(actor, room, parsed, options, words ? `Playing ${words}` : "Playing");
      if (!after) throw new Error(state.mahjong ? "Those two tiles aren't a free matching pair. read_table lists the pairs you can take." : "That move wasn't accepted. read_table shows the legal moves.");
      return viewOf(after, actor.player.id);
    },

    async mahjong_hint(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      seated(state, actor);
      if (!state.mahjong) throw new Error("Hints are for Mahjong.");
      const after = await act(actor, room, { t: "hint" }, options);
      if (!after) throw new Error("No hints are left, or no pair is open.");
      return viewOf(after, actor.player.id);
    },

    async offer_draw(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      seated(state, actor);
      const after = await act(actor, room, { t: "draw-offer" }, options);
      if (!after) throw new Error("A draw can be offered in chess after your own move, once per offer.");
      return viewOf(after, actor.player.id);
    },

    async answer_draw(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      seated(state, actor);
      const after = await act(actor, room, { t: input.accept ? "draw-accept" : "draw-decline" }, options);
      if (!after) throw new Error("There is no draw offer from your opponent.");
      return viewOf(after, actor.player.id);
    },

    async resign(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      seated(state, actor);
      const after = await act(actor, room, { t: "resign" }, options);
      if (!after) throw new Error("No round is being played.");
      return viewOf(after, actor.player.id);
    },

    async play_again(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      seated(state, actor);
      const after = await act(actor, room, { t: "ready" }, options);
      if (!after) throw new Error("The round isn't over, or a player has left the table.");
      return viewOf(after, actor.player.id);
    },

    async say(input, options) {
      const actor = actorFor(misty, options);
      const { room } = await openTable(misty, input.table);
      const text = String(input.text ?? "");
      const refused = say(actor.writer(room), room.doc, actor.player, text);
      if (refused) throw new Error(refused);
      return { said: text.trim().slice(0, 240) };
    },

    async leave_table(input, options) {
      const actor = actorFor(misty, options);
      const { room, state } = await openTable(misty, input.table);
      seated(state, actor);
      const after = await act(actor, room, { t: "leave" }, options);
      return viewOf(after ?? current(room), actor.player.id);
    },
  };

  await Promise.all(
    TOOL_SPECS.map((spec) =>
      registerTool({
        name: spec.name,
        title: spec.title,
        description: spec.description,
        inputSchema: spec.inputSchema,
        outputSchema: spec.outputSchema,
        annotations: spec.annotations,
        phrase: spec.phrase,
        execute: (input: Input, options) => handlers[spec.name](input, options),
      }),
    ),
  );
}
