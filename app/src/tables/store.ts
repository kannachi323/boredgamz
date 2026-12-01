import { joinAsAgent, type AgentCaller, type Misty, type Room } from "@misty/sdk";
import type * as Y from "yjs";
import type { GameSlug } from "../games/catalog";
import { newId } from "../games/random";
import { replay, type Action, type ActionInput, type Player, type Seat, type Setup, type Status, type TableState, type Tone } from "./model";

export interface ChatLine {
  id: string;
  by: string;
  name: string;
  tone: Tone | null;
  agent?: boolean;
  text: string;
  at: number;
}

export interface TableSummary {
  id: string;
  game: GameSlug;
  mode: string;
  bestOf: number;
  clock: string;
  seats: (Player | null)[];
  status: Status;
  turn: string | null;
  winner: string | null;
  reason: string;
  updatedAt: number;
}

export type Writer = (work: (doc: Y.Doc) => void) => void;

const LOBBY = "tables";
const CHAT_LIMIT = 200;
const rooms = new Map<string, Room>();

export function roomFor(misty: Misty, key: string): Room {
  const open = rooms.get(key);
  if (open && !open.lost) return open;
  const room = misty.room(key);
  rooms.set(key, room);
  room.onLost(() => {
    if (rooms.get(key) === room) rooms.delete(key);
  });
  return room;
}

export const tableRoom = (misty: Misty, id: string) => roomFor(misty, `table-${id}`);
export const lobbyRoom = (misty: Misty) => roomFor(misty, LOBBY);

export function personWriter(room: Room): Writer {
  return (work) => room.doc.transact(() => work(room.doc));
}

export function agentWriter(room: Room, agent: AgentCaller): Writer {
  const copy = joinAsAgent(room, agent);
  return (work) => copy.transact(work);
}

export function personPlayer(misty: Misty): Player {
  const me = misty.me();
  return { id: `u:${me.user_id}`, name: me.name, tone: (me.tone as Tone | undefined) ?? null };
}

const agentTones: Tone[] = ["blue", "green", "purple", "orange", "red", "yellow"];

export function agentPlayer(misty: Misty, agent: AgentCaller): Player {
  let hash = 0;
  for (const char of agent.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return {
    id: `a:${agent.id}`,
    name: agent.name,
    tone: agentTones[hash % agentTones.length],
    agent: true,
    owner: misty.me().user_id,
  };
}

export function readSetup(doc: Y.Doc): Setup | null {
  const setup = doc.getMap("setup").toJSON() as Partial<Setup>;
  return setup.id && setup.game ? (setup as Setup) : null;
}

export function readActions(doc: Y.Doc): Action[] {
  return doc.getArray<Action>("log").toArray();
}

export function readChat(doc: Y.Doc): ChatLine[] {
  return doc.getArray<ChatLine>("chat").toArray();
}

export function stateOf(doc: Y.Doc): TableState | null {
  const setup = readSetup(doc);
  return setup ? replay(setup, readActions(doc)) : null;
}

export function append(write: Writer, player: Player, input: ActionInput) {
  const action = { ...input, id: newId(10), by: player.id, at: Date.now() } as Action;
  write((doc) => doc.getArray<Action>("log").push([action]));
}

const CHAT_GAP = 750;

export function say(write: Writer, doc: Y.Doc, player: Player, text: string): string | null {
  const clean = text.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 240);
  if (!clean) return "Say something: the message was empty.";
  const chat = doc.getArray<ChatLine>("chat");
  for (let index = chat.length - 1; index >= 0; index--) {
    const earlier = chat.get(index);
    if (earlier.by !== player.id) continue;
    if (Date.now() - earlier.at < CHAT_GAP) return "Messages are going too quickly. Wait a moment and send it again.";
    break;
  }
  const line: ChatLine = {
    id: newId(10),
    by: player.id,
    name: player.name,
    tone: player.tone,
    ...(player.agent ? { agent: true } : {}),
    text: clean,
    at: Date.now(),
  };
  write((doc) => {
    const chat = doc.getArray<ChatLine>("chat");
    chat.push([line]);
    if (chat.length > CHAT_LIMIT) chat.delete(0, chat.length - CHAT_LIMIT);
  });
  return null;
}

export function summarize(state: TableState): TableSummary {
  const s = state.setup;
  return {
    id: s.id,
    game: s.game,
    mode: s.mode,
    bestOf: s.bestOf,
    clock: s.clock,
    seats: state.seats.map((seat) => (seat ? { ...seat } : null)),
    status: state.status,
    turn: state.turn === null ? null : (state.seats[state.turn]?.id ?? null),
    winner: state.matchWinner === null ? null : (state.seats[state.matchWinner]?.id ?? null),
    reason: state.reason,
    updatedAt: state.lastAt,
  };
}

export function publish(lobbyWrite: Writer, lobby: Room, state: TableState) {
  const summary = summarize(state);
  const tables = lobby.doc.getMap<TableSummary>("tables");
  const now = tables.get(summary.id);
  if (now && JSON.stringify(now) === JSON.stringify(summary)) return;
  lobbyWrite((doc) => doc.getMap<TableSummary>("tables").set(summary.id, summary));
}

export function prune(lobbyWrite: Writer, lobby: Room) {
  const tables = lobby.doc.getMap<TableSummary>("tables");
  const now = Date.now();
  const stale = [...tables.entries()]
    .filter(([, t]) => {
      const age = now - (t.updatedAt ?? 0);
      if (t.status === "match-over") return age > 3 * 86_400_000;
      if (t.status === "waiting" && !t.seats.some(Boolean)) return age > 86_400_000;
      return age > 14 * 86_400_000;
    })
    .map(([id]) => id);
  if (stale.length) lobbyWrite((doc) => stale.forEach((id) => doc.getMap("tables").delete(id)));
}

export interface NewTable {
  game: GameSlug;
  mode: string;
  bestOf: number;
  clock: string;
  seat?: Seat;
}

export async function createTable(
  misty: Misty,
  player: Player,
  options: NewTable,
  writers: { table: (room: Room) => Writer; lobby: (room: Room) => Writer },
): Promise<string> {
  const id = newId(10);
  const room = tableRoom(misty, id);
  await room.synced;
  const setup: Setup = {
    id,
    game: options.game,
    mode: options.mode,
    bestOf: options.bestOf,
    clock: options.clock,
    seed: newId(16),
    createdAt: Date.now(),
    createdBy: player.id,
  };
  const write = writers.table(room);
  write((doc) => {
    const map = doc.getMap("setup");
    for (const [key, value] of Object.entries(setup)) map.set(key, value);
  });
  append(write, player, { t: "sit", seat: options.seat ?? 0, player });
  const lobby = lobbyRoom(misty);
  await lobby.synced;
  const state = stateOf(room.doc);
  if (state) publish(writers.lobby(lobby), lobby, state);
  return id;
}
