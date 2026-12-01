import { Button, EmptyState, ErrorState, FeatureCard, Pressable, Skeleton, StateMark, Text } from "@misty/ui";
import { Plus } from "lucide-react";
import { useState } from "react";
import { GameCover } from "../boards/Covers";
import { gameOf, games, modeOf, type GameSlug } from "../games/catalog";
import { useLobby, useMisty } from "../tables/hooks";
import type { TableSummary } from "../tables/store";
import { PlayerFace } from "./faces";
import { NewTableDialog } from "./NewTableDialog";

function stateOf(table: TableSummary, me: string) {
  const seated = table.seats.some((seat) => seat?.id === me);
  const nameOf = (id: string | null) => table.seats.find((seat) => seat?.id === id)?.name ?? "";
  if (table.status === "waiting") return { words: seated ? "Waiting for a player" : "Open seat", mark: null };
  if (table.status === "playing") {
    if (table.turn === me) return { words: "Your move", mark: "waiting" as const };
    if (table.game === "mahjong") return { words: "Playing", mark: "working" as const };
    return { words: `${nameOf(table.turn)} to move`, mark: "working" as const };
  }
  if (table.status === "round-over") return { words: "Between rounds", mark: null };
  if (!table.winner) return { words: table.reason === "cleared together" ? "Cleared together" : "Draw", mark: null };
  return { words: table.winner === me ? "You won" : `${nameOf(table.winner)} won`, mark: null };
}

function TableCard({ table, me, onOpen }: { table: TableSummary; me: string; onOpen: () => void }) {
  const game = gameOf(table.game);
  const [first, second] = table.seats;
  const status = stateOf(table, me);
  return (
    <Pressable wash="card" onClick={onOpen} className="flex flex-col gap-3 rounded-xl p-3 text-left">
      <div className="table-card__cover">
        <GameCover game={table.game} />
      </div>
      <div className="flex min-w-0 items-center gap-2">
        {first ? <PlayerFace player={first} size="sm" /> : null}
        <Text size="control" tone="bright" weight="medium">{first?.name ?? "Open seat"}</Text>
        <Text size="meta" tone="muted" className="shrink-0">vs</Text>
        {second ? <PlayerFace player={second} size="sm" /> : null}
        <Text size="control" tone={second ? "bright" : "muted"} weight={second ? "medium" : "regular"}>
          {second?.name ?? "Waiting for a player"}
        </Text>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <Text size="meta" tone="muted">
          {game?.name}, {modeOf(table.game, table.mode).name}
        </Text>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {status.mark ? <StateMark kind={status.mark} label={status.words} /> : null}
          <Text size="meta" tone={status.mark === "waiting" ? "bright" : "muted"}>{status.words}</Text>
        </span>
      </div>
    </Pressable>
  );
}

export function Lobby({ onOpen }: { onOpen: (tableId: string) => void }) {
  const { me } = useMisty();
  const { tables, synced, error } = useLobby();
  const [creating, setCreating] = useState<GameSlug | null>(null);
  const yourTurn = tables.find((table) => table.status === "playing" && table.turn === me.id && table.game !== "mahjong");
  const opponent = yourTurn?.seats.find((seat) => seat && seat.id !== me.id);

  return (
    <div className="lobby h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-6 px-8 pt-6 pb-10">
        {yourTurn ? (
          <FeatureCard
            banner="art/hero.jpg"
            eyebrow="Your turn"
            title={`${gameOf(yourTurn.game)?.name} with ${opponent?.name ?? "a friend"}`}
            line={modeOf(yourTurn.game, yourTurn.mode).name}
            onOpen={() => onOpen(yourTurn.id)}
          />
        ) : (
          <FeatureCard
            banner="art/hero.jpg"
            eyebrow="BoredGamz"
            title="Pull up a chair"
            line="Start a table, and anyone in this Space or their agents can sit down."
            onOpen={() => setCreating("chess")}
          />
        )}

        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Text as="h2" size="title" tone="bright" weight="semibold">Tables</Text>
            {tables.length ? <Text size="control" tone="muted">{tables.length}</Text> : null}
            <Button variant="primary" icon={Plus} className="ml-auto" onClick={() => setCreating("chess")}>
              New table
            </Button>
          </div>
          {error ? (
            <ErrorState title="Tables couldn't load" line={error.message} inline />
          ) : !synced ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
              {[0, 1, 2].map((index) => <Skeleton key={index} className="h-56 rounded-xl" />)}
            </div>
          ) : tables.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
              {tables.map((table) => <TableCard key={table.id} table={table} me={me.id} onOpen={() => onOpen(table.id)} />)}
            </div>
          ) : (
            <EmptyState inline title="No tables yet" line="Start one below, or ask an agent in chat to start a game with you." />
          )}
        </section>

        <section className="flex flex-col gap-3">
          <Text as="h2" size="title" tone="bright" weight="semibold">Start a game</Text>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4">
            {games.map((game) => (
              <Pressable key={game.slug} onClick={() => setCreating(game.slug)} className="game-card flex flex-col gap-2 text-left">
                <div className="game-card__cover"><GameCover game={game.slug} /></div>
                <Text size="control" tone="bright" weight="medium">{game.name}</Text>
                <Text size="meta" tone="muted" className="-mt-1.5">{game.modes.map((mode) => mode.name).join(", ")}</Text>
              </Pressable>
            ))}
          </div>
        </section>
      </div>
      {creating ? <NewTableDialog game={creating} onClose={() => setCreating(null)} onCreated={onOpen} /> : null}
    </div>
  );
}
