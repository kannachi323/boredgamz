import type { Identity, Misty, Room } from "@misty/sdk";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type * as Y from "yjs";
import type { ActionInput, Player, TableState } from "./model";
import {
  append,
  lobbyRoom,
  personWriter,
  prune,
  publish,
  readChat,
  say,
  stateOf,
  tableRoom,
  type ChatLine,
  type TableSummary,
} from "./store";

export interface MistyContextValue {
  misty: Misty;
  me: Player;
}

export const MistyContext = createContext<MistyContextValue | null>(null);

export function useMisty() {
  const value = useContext(MistyContext);
  if (!value) throw new Error("BoredGamz runs inside Misty.");
  return value;
}

function useDocVersion(doc: Y.Doc) {
  const [store] = useState(() => {
    let version = 0;
    return {
      subscribe(listener: () => void) {
        const bump = () => {
          version += 1;
          listener();
        };
        doc.on("update", bump);
        return () => doc.off("update", bump);
      },
      get: () => version,
    };
  });
  return useSyncExternalStore(store.subscribe, store.get);
}

function useSynced(room: Room) {
  const [synced, setSynced] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    let live = true;
    setSynced(false);
    setError(null);
    room.synced.then(
      () => live && setSynced(true),
      (reason: unknown) => live && setError(reason instanceof Error ? reason : new Error("The table couldn't be opened.")),
    );
    const off = room.onLost((lost) => live && setError(lost));
    return () => {
      live = false;
      off();
    };
  }, [room]);
  return { synced, error };
}

export function useLobby() {
  const { misty } = useMisty();
  const room = useMemo(() => lobbyRoom(misty), [misty]);
  const { synced, error } = useSynced(room);
  const version = useDocVersion(room.doc);
  useEffect(() => {
    if (synced) prune(personWriter(room), room);
  }, [room, synced]);
  const tables = useMemo(() => {
    void version;
    return [...room.doc.getMap<TableSummary>("tables").values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [room, version]);
  return { tables, synced, error };
}

export interface Watcher {
  client: number;
  identity: Identity;
  hover: number | string | null;
}

export function useWatchers(room: Room) {
  const [watchers, setWatchers] = useState<Watcher[]>([]);
  useEffect(() => {
    room.awareness.setLocalStateField("table", true);
    const read = () => {
      const seen = new Map<string, Watcher>();
      for (const [client, value] of room.awareness.getStates()) {
        if (client === room.doc.clientID) continue;
        const identity = room.identity(client);
        if (!identity) continue;
        const presence = (value as { presence?: { hover?: number | string } }).presence;
        const key = identity.agent ? `a:${identity.agent.id}` : `u:${identity.user_id}`;
        seen.set(key, { client, identity, hover: presence?.hover ?? null });
      }
      setWatchers([...seen.values()]);
    };
    read();
    room.awareness.on("change", read);
    return () => room.awareness.off("change", read);
  }, [room]);
  return watchers;
}

export function useTable(id: string) {
  const { misty, me } = useMisty();
  const room = useMemo(() => tableRoom(misty, id), [misty, id]);
  const lobby = useMemo(() => lobbyRoom(misty), [misty]);
  const { synced, error } = useSynced(room);
  const version = useDocVersion(room.doc);
  const state = useMemo<TableState | null>(() => {
    void version;
    return stateOf(room.doc);
  }, [room, version]);
  const chat = useMemo<ChatLine[]>(() => {
    void version;
    return readChat(room.doc);
  }, [room, version]);

  const refreshLobby = useCallback(() => {
    const next = stateOf(room.doc);
    if (next) void lobby.synced.then(() => publish(personWriter(lobby), lobby, next));
  }, [lobby, room]);

  useEffect(() => {
    if (synced) refreshLobby();
  }, [synced, refreshLobby, state?.lastAt]);

  const act = useCallback(
    (input: ActionInput) => {
      append(personWriter(room), me, input);
      refreshLobby();
    },
    [me, room, refreshLobby],
  );

  const send = useCallback((text: string) => say(personWriter(room), room.doc, me, text), [me, room]);

  useEffect(() => {
    if (!state || state.status !== "playing" || state.deadline === null) return;
    const seated = state.seats.some((seat) => seat?.id === me.id);
    if (!seated) return;
    const wait = Math.max(0, state.deadline - Date.now() + 400);
    const timer = window.setTimeout(() => act({ t: "flag" }), wait);
    return () => window.clearTimeout(timer);
  }, [act, me.id, state]);

  return { room, synced, error, state, chat, act, send };
}
