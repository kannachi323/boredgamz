import { Button, ChoiceGroup, ChoiceList, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, Field, OptionSelect, Text, notify } from "@misty/ui";
import { useState, type ReactNode } from "react";
import { gameOf, games, type GameSlug } from "../games/catalog";
import { useMisty } from "../tables/hooks";
import { createTable, personWriter } from "../tables/store";

function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Text size="meta" tone="muted" weight="medium">{label}</Text>
      {children}
    </div>
  );
}

export function NewTableDialog({
  game: initialGame,
  onClose,
  onCreated,
}: {
  game: GameSlug;
  onClose: () => void;
  onCreated: (tableId: string) => void;
}) {
  const { misty, me } = useMisty();
  const [slug, setSlug] = useState<GameSlug>(initialGame);
  const game = gameOf(slug)!;
  const [mode, setMode] = useState(game.modes[0].id);
  const [bestOf, setBestOf] = useState(game.series?.[1]?.value ?? "1");
  const [clock, setClock] = useState(game.defaultClock ?? "off");
  const [seat, setSeat] = useState<"first" | "second">("first");
  const [busy, setBusy] = useState(false);

  const pickGame = (next: string) => {
    const picked = gameOf(next)!;
    setSlug(picked.slug);
    setMode(picked.modes[0].id);
    setBestOf(picked.series?.[1]?.value ?? "1");
    setClock(picked.defaultClock ?? "off");
  };

  const create = async () => {
    setBusy(true);
    try {
      const id = await createTable(
        misty,
        me,
        {
          game: slug,
          mode,
          bestOf: game.series ? Number(bestOf) : 1,
          clock: game.clocks ? clock : "off",
          seat: seat === "first" ? 0 : 1,
        },
        { table: personWriter, lobby: personWriter },
      );
      onCreated(id);
      onClose();
    } catch (reason) {
      notify({ message: reason instanceof Error ? reason.message : "The table couldn't be made.", tone: "danger" });
      setBusy(false);
    }
  };

  const seatLabels = slug === "chess" ? ["White", "Black"] : slug === "gomoku" ? ["Black", "White"] : ["First", "Second"];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>New table</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <Field label="Game">
            <OptionSelect value={slug} options={games.map((item) => ({ value: item.slug, label: item.name }))} onValueChange={pickGame} />
          </Field>
          <Part label="Mode">
            <ChoiceList
              label="Mode"
              options={game.modes.map((item) => ({ value: item.id, label: item.name, description: item.detail }))}
              selected={[mode]}
              onSelect={setMode}
            />
          </Part>
          {game.series ? (
            <Part label="Match">
              <ChoiceGroup label="Match" value={bestOf} options={game.series} onChange={setBestOf} fill />
            </Part>
          ) : null}
          {game.clocks ? (
            <Part label="Move clock">
              <ChoiceGroup label="Move clock" value={clock} options={game.clocks} onChange={setClock} fill />
            </Part>
          ) : null}
          {game.together ? null : (
            <Part label="You play">
              <ChoiceGroup
                label="You play"
                value={seat}
                options={[
                  { value: "first", label: seatLabels[0] },
                  { value: "second", label: seatLabels[1] },
                ]}
                onChange={setSeat}
                fill
              />
            </Part>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void create()}>Create table</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
