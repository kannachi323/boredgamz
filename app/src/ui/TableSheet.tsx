import type { Member } from "@misty/sdk";
import {
  Button,
  ChannelMessage,
  ChannelMessageText,
  DropdownMenu,
  DropdownMenuContent,
  EmptyState,
  ErrorState,
  FaceStack,
  IconButton,
  LivePointer,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
  MessageComposer,
  MessageComposerSend,
  PaneLoading,
  QuestionPanel,
  StateMark,
  Surface,
  Text,
  notify,
  useNow,
} from "@misty/ui";
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronsRight, Flag, Handshake, Lightbulb, MessageCircle, Palette, UserPlus, Volume2, VolumeX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChessBoard } from "../boards/ChessBoard";
import { ConnectFourBoard } from "../boards/ConnectFourBoard";
import { GomokuBoard } from "../boards/GomokuBoard";
import { MahjongBoard } from "../boards/MahjongBoard";
import { TicTacToeBoard } from "../boards/TicTacToeBoard";
import type { BoardProps } from "../boards/types";
import { gameOf, tableTitle, type GameSlug } from "../games/catalog";
import { emptyBoard } from "../games/grid";
import { openPairs } from "../games/mahjong";
import { useMisty, useTable, useWatchers, type Watcher } from "../tables/hooks";
import { bankLeft, other, seatOf, type ActionInput, type Seat, type TableState } from "../tables/model";
import type { ChatLine } from "../tables/store";
import { resultLine } from "../tables/view";
import { identityPlayer, itemTone, PlayerFace } from "./faces";
import { boardStyles, setBoardStyle, useBoardStyle } from "./board_style";
import { setSound, sounds, useSound } from "./sound";

const sideNames: Record<string, [string, string]> = {
  chess: ["White", "Black"],
  "connect-four": ["Red", "Yellow"],
  gomoku: ["Black", "White"],
  tictactoe: ["X", "O"],
};

function sideOf(state: TableState, seat: Seat) {
  const names = sideNames[state.setup.game];
  if (!names) return "";
  if (state.chess) return state.chess.white === seat ? names[0] : names[1];
  if (state.setup.game === "connect-four") return names[seat];
  const first: Seat = state.grid?.moves[0]?.seat ?? (state.round % 2 === 1 ? 0 : 1);
  return seat === first ? names[0] : names[1];
}

function clockText(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : `0:${String(seconds).padStart(2, "0")}`;
}

function Board(props: BoardProps) {
  const game = props.state.setup.game;
  if (game === "chess") return <ChessBoard {...props} />;
  if (game === "connect-four") return <ConnectFourBoard {...props} />;
  if (game === "gomoku") return <GomokuBoard {...props} />;
  if (game === "tictactoe") return <TicTacToeBoard {...props} />;
  return <MahjongBoard {...props} />;
}

function SeatCard({ state, seat, me, now, onSit }: { state: TableState; seat: Seat; me: string; now: number; onSit?: () => void }) {
  const player = state.seats[seat];
  if (!player || state.left[seat]) {
    return (
      <Surface tone="faint" radius="xl" className="flex h-16 items-center gap-3 px-3">
        <Text size="control" tone="muted">{player ? `${player.name} left` : "Open seat"}</Text>
        {onSit ? <Button size="sm" variant="secondary" className="ml-auto" onClick={onSit}>Sit here</Button> : null}
      </Surface>
    );
  }
  const turn = state.status === "playing" && state.turn === seat;
  const thinking = turn && player.agent;
  const bank = bankLeft(state, seat, now);
  const series = state.setup.bestOf > 1 && state.grid;
  const countdown = turn && state.deadline !== null && !state.chess ? state.deadline - now : null;
  let line = sideOf(state, seat);
  if (state.mahjong) line = `${state.mahjong.pairs[seat]} ${state.mahjong.pairs[seat] === 1 ? "pair" : "pairs"}`;
  return (
    <Surface tone="faint" radius="xl" className="p-1">
      <Surface tone={turn ? "active" : undefined} radius="lg" className="flex h-14 items-center gap-3 px-2">
        <PlayerFace player={player} />
        <div className="flex min-w-0 flex-col">
          <Text size="control" tone="bright" weight="medium">
            {player.id === me ? `${player.name} (you)` : player.name}
          </Text>
          <span className="flex items-center gap-1.5">
            {thinking ? <StateMark kind="working" label="Thinking" /> : null}
            <Text size="meta" tone="muted">{thinking ? "Thinking" : line}</Text>
          </span>
        </div>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {countdown !== null ? <Text size="control" tone={countdown < 6000 ? "danger" : "bright"} className="tabular-nums">{clockText(countdown)}</Text> : null}
          {series ? <Text size="title" tone="bright" weight="semibold" className="tabular-nums">{state.score[seat]}</Text> : null}
          {bank !== null ? (
            <Surface tone={turn && !player.agent ? "inverse" : "faint"} radius="lg" className="grid h-10 min-w-20 place-items-center px-3">
              <Text size="title" weight="medium" tone={bank < 20_000 ? "danger" : undefined} className="tabular-nums">{clockText(bank)}</Text>
            </Surface>
          ) : null}
        </span>
      </Surface>
    </Surface>
  );
}

function ChessExtras({ state }: { state: TableState }) {
  const c = state.chess!;
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [c.moves.length]);
  const captured = c.moves.filter((move) => move.captured);
  return (
    <div className="flex min-h-0 flex-col gap-2 px-2">
      {captured.length ? (
        <div className="flex flex-wrap">
          {captured.map((move, index) => (
            <img key={index} src={`art/pieces/${move.color === "w" ? "b" : "w"}${move.captured!.toUpperCase()}.svg`} alt="" className="-mr-2 size-6" />
          ))}
        </div>
      ) : null}
      <Text size="meta" tone="muted" weight="medium">Moves</Text>
      <div ref={listRef} className="grid max-h-64 grid-cols-[2rem_1fr_1fr] gap-y-0.5 overflow-y-auto">
        {Array.from({ length: Math.ceil(c.moves.length / 2) }, (_, row) => (
          <MoveRow key={row} number={row + 1} white={c.moves[row * 2]?.san} black={c.moves[row * 2 + 1]?.san} last={c.moves.length - 1} index={row * 2} />
        ))}
      </div>
    </div>
  );
}

function MoveRow({ number, white, black, last, index }: { number: number; white?: string; black?: string; last: number; index: number }) {
  return (
    <>
      <Text size="meta" tone="muted" className="tabular-nums">{number}</Text>
      <Text size="control" tone={last === index ? "bright" : "default"} weight={last === index ? "medium" : "regular"}>{white ?? ""}</Text>
      <Text size="control" tone={last === index + 1 ? "bright" : "default"} weight={last === index + 1 ? "medium" : "regular"}>{black ?? ""}</Text>
    </>
  );
}

function MahjongExtras({ state, seat, now }: { state: TableState; seat: Seat | null; now: number }) {
  const m = state.mahjong!;
  const board = m.shared || seat === null ? 0 : seat;
  const left = m.removed[board].filter((removed) => !removed).length;
  const open = openPairs(m.tiles[board], m.removed[board]).length;
  const rows: [string, ReactNode][] = [
    ["Tiles left", left],
    ["Open pairs", open],
  ];
  if (!m.shared && seat !== null) rows.push(["Their tiles", m.removed[other(seat)].filter((removed) => !removed).length]);
  if (m.reshuffles[board]) rows.push(["Reshuffles", m.reshuffles[board]]);
  if (m.endsAt && state.status === "playing") rows.push(["Time", clockText(m.endsAt - now)]);
  return (
    <div className="flex flex-col gap-1 px-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex h-8 items-center">
          <Text size="meta" tone="muted">{label}</Text>
          <Text size="control" tone="bright" className="ml-auto tabular-nums">{value}</Text>
        </div>
      ))}
    </div>
  );
}

function ResignButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <Button variant={armed ? "danger" : "secondary"} icon={Flag} widthOf={[label, `Confirm ${label.toLowerCase()}`]} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? `Confirm ${label.toLowerCase()}` : label}
    </Button>
  );
}

function TableChat({ chat, me, onSend }: { chat: ChatLine[]; me: string; onSend: (text: string) => string | null }) {
  const [draft, setDraft] = useState("");
  const [refused, setRefused] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chat.length]);
  const send = () => {
    const problem = onSend(draft);
    setRefused(problem);
    if (!problem) setDraft("");
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div ref={listRef} className="flex min-h-0 flex-1 flex-col justify-end overflow-y-auto">
        <div className="min-h-0">
          {chat.length === 0 ? (
            <div className="px-3 py-2"><Text size="meta" tone="muted">Say hi to the table.</Text></div>
          ) : (
            chat.map((line, index) => {
              const grouped = index > 0 && chat[index - 1].by === line.by && line.at - chat[index - 1].at < 120_000;
              const when = new Date(line.at);
              const time = when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
              return (
                <ChannelMessage
                  key={line.id}
                  name={line.by === me ? `${line.name}` : line.name}
                  avatar={<PlayerFace player={line} size="sm" />}
                  time={time}
                  shortTime={time}
                  dateTime={when.toISOString()}
                  grouped={grouped}
                >
                  <ChannelMessageText>{line.text}</ChannelMessageText>
                </ChannelMessage>
              );
            })
          )}
        </div>
      </div>
      {refused ? <Text size="meta" tone="danger" wrap className="px-3">{refused}</Text> : null}
      <MessageComposer
        variant="card"
        inputProps={{
          value: draft,
          placeholder: "Message the table",
          maxLength: 240,
          rows: 1,
          onChange: (event) => {
            setDraft(event.target.value);
            setRefused(null);
          },
          onKeyDown: (event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          },
        }}
        end={<MessageComposerSend label="Send" disabled={!draft.trim()} onClick={send} />}
      />
    </div>
  );
}

function InviteMenu({ game, tableId }: { game: string; tableId: string }) {
  const { misty, me } = useMisty();
  const [members, setMembers] = useState<Member[] | null>(null);
  const load = () => {
    if (members) return;
    misty.members.list().then(
      (list) => setMembers(list.filter((member) => `u:${member.user_id}` !== me.id)),
      () => setMembers([]),
    );
  };
  const invite = (member: Member) => {
    misty.chat.notify(member.user_id, `${me.name} saved you a seat at ${game}`, { path: "/table", params: { id: tableId } }).then(
      () => notify({ message: `Invited ${member.name}` }),
      () => notify({ message: `${member.name} couldn't be invited.`, tone: "danger" }),
    );
  };
  return (
    <DropdownMenu modal={false} onOpenChange={(open) => open && load()}>
      <MenuTrigger iconOnly label="Invite someone" icon={UserPlus} />
      <DropdownMenuContent align="end" width="md">
        {members === null ? (
          <MenuItem label="Finding people" disabled />
        ) : members.length ? (
          members.map((member) => <MenuItem key={member.user_id} label={member.name} onSelect={() => invite(member)} />)
        ) : (
          <MenuItem label="Nobody else is in this Space yet" disabled />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AgentPointers({ watchers, stage }: { watchers: Watcher[]; stage: HTMLElement | null }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!stage) return;
    const observer = new ResizeObserver(() => setTick((n) => n + 1));
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stage]);
  if (!stage) return null;
  const box = stage.getBoundingClientRect();
  return (
    <>
      {watchers.map((watcher) => {
        if (!watcher.identity.agent || watcher.hover === null) return null;
        const target =
          stage.querySelector(`[data-square="${watcher.hover}"]`) ??
          stage.querySelector(`[data-tile="${watcher.hover}"]`) ??
          stage.querySelector(`[data-cell="${watcher.hover}"]`) ??
          stage.querySelector(`[data-column="${watcher.hover}"]`);
        if (!target) return null;
        const rect = target.getBoundingClientRect();
        const player = identityPlayer(watcher.identity);
        return (
          <LivePointer
            key={watcher.client}
            name={player.name}
            tone={itemTone(player.tone)}
            left={rect.left - box.left + rect.width / 2}
            top={rect.top - box.top + rect.height / 2}
            face={<PlayerFace player={player} size="glyph" />}
          />
        );
      })}
    </>
  );
}

function replayed(state: TableState, upTo: number): TableState {
  const g = state.grid!;
  const moves = g.moves.slice(0, upTo + 1);
  const board = emptyBoard(g.spec);
  for (const move of moves) board[move.index] = move.seat;
  return { ...state, grid: { ...g, board, moves, last: upTo >= 0 ? moves[upTo].index : null, line: null } };
}

function StyleMenu({ game }: { game: GameSlug }) {
  const look = useBoardStyle(game);
  const styles = boardStyles[game];
  if (!styles) return null;
  return (
    <DropdownMenu modal={false}>
      <MenuTrigger iconOnly label="Board style" icon={Palette} />
      <DropdownMenuContent align="end" width="sm">
        <MenuRadioGroup value={look} onValueChange={(value) => setBoardStyle(game, value)}>
          {styles.map((style) => <MenuRadioItem key={style.id} value={style.id} label={style.label} />)}
        </MenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ReplayBar({ total, shown, onShow }: { total: number; shown: number | null; onShow: (index: number | null) => void }) {
  const at = shown ?? total - 1;
  return (
    <div className="flex items-center gap-1 px-2">
      <Text size="meta" tone="muted" className="tabular-nums">{shown === null ? `Moves ${total}` : `Move ${at + 1} of ${total}`}</Text>
      <span className="ml-auto flex items-center">
        <IconButton label="Previous move" disabled={at < 0} onClick={() => onShow(at - 1)}><ChevronLeft /></IconButton>
        <IconButton label="Next move" disabled={shown === null} onClick={() => onShow(at + 1 >= total - 1 ? null : at + 1)}><ChevronRight /></IconButton>
        <IconButton label="Back to the game" disabled={shown === null} onClick={() => onShow(null)}><ChevronsRight /></IconButton>
      </span>
    </div>
  );
}

function turnWords(state: TableState, seat: Seat | null) {
  if (state.status === "waiting") return { words: "Waiting for a player", mine: false };
  if (state.status !== "playing") return { words: resultLine(state, seat) ?? "", mine: false };
  if (state.mahjong) return { words: state.mahjong.message, mine: false };
  if (state.turn === null) return { words: "", mine: false };
  const player = state.seats[state.turn];
  if (state.turn === seat) return { words: state.chess?.check ? "Check. Your move" : "Your move", mine: true };
  if (player?.agent) return { words: `${player.name} is thinking`, mine: false };
  return { words: `${player?.name ?? "They"} to move`, mine: false };
}

export function TableSheet({ tableId, onOpen }: { tableId: string; onOpen: (tableId: string | null) => void }) {
  const { me } = useMisty();
  const { room, synced, error, state, chat, act, send } = useTable(tableId);
  const watchers = useWatchers(room);
  const now = useNow("second");
  const sound = useSound();
  const [chatOpen, setChatOpen] = useState(true);
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const finished = useRef<string | null>(null);
  const [replay, setReplay] = useState<number | null>(null);
  const look = useBoardStyle(state?.setup.game ?? "chess");
  const moveCount = state?.grid?.moves.length ?? 0;
  const round = state?.round ?? 0;

  useEffect(() => setReplay(null), [moveCount, round]);

  const seat = state ? seatOf(state, me.id) : null;
  const resultKey = state && state.status !== "playing" && state.status !== "waiting" ? `${state.round}-${state.status}` : null;

  useEffect(() => {
    if (!state || !resultKey || finished.current === resultKey) return;
    const first = finished.current === null;
    finished.current = resultKey;
    if (first) return;
    const winner = state.status === "match-over" ? state.matchWinner : state.winner;
    if ((winner !== null && winner === seat) || state.reason === "cleared together") sounds.win();
    else if (winner !== null && seat !== null) sounds.lose();
  }, [resultKey, seat, state]);

  if (error) {
    return <ErrorState title="This table couldn't open" line={error.message} action={{ label: "Back to tables", onClick: () => onOpen(null), variant: "secondary" }} />;
  }
  if (!synced) return <PaneLoading label="Opening the table" />;
  if (!state) {
    return <EmptyState title="This table is gone" line="It may have been cleared away." action={{ label: "Back to tables", onClick: () => onOpen(null) }} />;
  }

  const game = gameOf(state.setup.game)!;
  const bottom: Seat = seat ?? (state.chess ? state.chess.white : 0);
  const top = other(bottom);
  const playing = state.status === "playing";
  const reviewing = replay !== null && Boolean(state.grid);
  const canMove = !reviewing && playing && seat !== null && (Boolean(state.mahjong) || state.turn === seat);
  const shown = reviewing ? replayed(state, replay) : state;
  const openSeat = ([0, 1] as Seat[]).find((index) => !state.seats[index] || (state.left[index] && !playing));
  const sit = seat === null && openSeat !== undefined && !playing ? () => act({ t: "sit", seat: openSeat, player: me }) : undefined;
  const onAct = (input: ActionInput) => act(input);
  const seated = new Set(state.seats.map((player) => player?.id));
  const watching = watchers.filter((watcher) => !seated.has(watcher.identity.agent ? `a:${watcher.identity.agent.id}` : `u:${watcher.identity.user_id}`));
  const turn = reviewing ? { words: replay < 0 ? "Before the first move" : `Reviewing move ${replay + 1}`, mine: false } : turnWords(state, seat);
  const drawOffer = state.chess?.drawOffer ?? null;
  const over = state.status === "round-over" || state.status === "match-over";
  const winner = state.status === "match-over" ? state.matchWinner : state.winner;
  const mahjongShared = Boolean(state.mahjong?.shared);
  const iWon = winner !== null && winner === seat;

  return (
    <div className={`sheet-glow relative grid h-full min-h-0 ${chatOpen ? "grid-cols-[16.5rem_minmax(0,1fr)_18rem] max-[72rem]:grid-cols-[0_minmax(0,1fr)_17rem]" : "grid-cols-[0_minmax(0,1fr)_18rem]"}`}>
      <div className="absolute top-3 left-3 z-10">
        <Button variant="quiet" icon={ArrowLeft} onClick={() => onOpen(null)}>Tables</Button>
      </div>
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1">
        {watching.length ? (
          <FaceStack
            people={watching.map((watcher) => {
              const player = identityPlayer(watcher.identity);
              return { id: String(watcher.client), name: player.name, face: <PlayerFace player={player} size="sm" /> };
            })}
            label={`${watching.length} watching`}
          />
        ) : null}
        <IconButton label={sound ? "Turn sound off" : "Turn sound on"} onClick={() => setSound(!sound)}>
          {sound ? <Volume2 /> : <VolumeX />}
        </IconButton>
        <StyleMenu game={state.setup.game} />
        <InviteMenu game={game.name} tableId={tableId} />
        <IconButton label={chatOpen ? "Hide chat" : "Show chat"} onClick={() => setChatOpen(!chatOpen)} className="max-[72rem]:hidden">
          <MessageCircle />
        </IconButton>
      </div>

      <aside className={`flex min-h-0 min-w-0 flex-col pt-14 pb-3 pl-3 ${chatOpen ? "max-[72rem]:hidden" : "hidden"}`}>
        <TableChat chat={chat} me={me.id} onSend={send} />
      </aside>

      <main ref={setStage} className="board-stage relative grid min-h-0 min-w-0 place-items-center px-3 pt-14 pb-3">
        <div className="pointer-events-none absolute top-3 right-0 left-0 flex justify-center">
          {turn.words ? (
            <Surface tone={turn.mine ? "inverse" : "faint"} radius="lg" className="flex h-8 items-center gap-2 px-3">
              {state.turn !== null && state.seats[state.turn]?.agent && playing ? <StateMark kind="working" label="Thinking" /> : null}
              <Text size="meta" weight={turn.mine ? "medium" : "regular"}>{turn.words}</Text>
            </Surface>
          ) : null}
        </div>
        {state.mahjong ? (
          <div className="relative h-full w-full">
            {state.status === "waiting" ? null : <Board state={shown} seat={seat} bottom={bottom} canMove={canMove} onAct={onAct} look={look} />}
          </div>
        ) : state.grid || state.chess ? (
          <Board state={shown} seat={seat} bottom={bottom} canMove={canMove} onAct={onAct} look={look} />
        ) : (
          <div className="board-fit grid place-items-center opacity-40">
            <img src="art/icon.png" alt="" className="size-24 rounded-3xl" />
          </div>
        )}
        <AgentPointers watchers={watchers} stage={stage} />

        <div className="absolute right-0 bottom-4 left-0 z-10 flex justify-center px-6">
          {state.status === "waiting" ? (
            <QuestionPanel
              label="Waiting for a player"
              title={seat === null ? "A seat is open" : "Waiting for a player"}
              actions={
                sit ? (
                  <Button variant="primary" onClick={sit}>Sit down</Button>
                ) : seat !== null ? (
                  <Button variant="quiet" onClick={() => act({ t: "leave" })}>Leave seat</Button>
                ) : null
              }
            >
              <Text size="meta" tone="muted" wrap>
                Anyone in this Space can sit down, or ask an agent in chat to join this table.
              </Text>
            </QuestionPanel>
          ) : drawOffer !== null && seat !== null && drawOffer !== seat && playing ? (
            <QuestionPanel
              label="Draw offer"
              title={`${state.seats[drawOffer]?.name ?? "Your opponent"} offers a draw`}
              actions={
                <>
                  <Button variant="primary" onClick={() => act({ t: "draw-accept" })}>Accept draw</Button>
                  <Button variant="quiet" onClick={() => act({ t: "draw-decline" })}>Play on</Button>
                </>
              }
            />
          ) : over ? (
            <QuestionPanel
              label="Result"
              title={mahjongShared ? (state.reason === "cleared together" ? "The garden is clear" : "The garden wasn't cleared") : winner === null ? "Draw" : iWon ? (state.status === "match-over" && state.setup.bestOf > 1 ? "You win the match" : "You win") : `${state.seats[winner]?.name ?? "They"} wins${state.status === "match-over" && state.setup.bestOf > 1 ? " the match" : ""}`}
              aside={state.setup.bestOf > 1 && state.grid ? `${state.score[bottom]} to ${state.score[top]}` : undefined}
              actions={
                seat !== null && !state.left[0] && !state.left[1] ? (
                  <>
                    <Button variant="primary" disabled={state.ready[seat]} widthOf={["Play again", "Next round", "Waiting for them"]} onClick={() => act({ t: "ready" })}>
                      {state.ready[seat] ? "Waiting for them" : state.status === "round-over" ? "Next round" : "Play again"}
                    </Button>
                    <Button variant="quiet" onClick={() => act({ t: "leave" })}>Leave table</Button>
                  </>
                ) : (
                  <Button variant="secondary" onClick={() => onOpen(null)}>Back to tables</Button>
                )
              }
            >
              {state.reason ? <Text size="meta" tone="muted">{resultLine(state, seat)}</Text> : null}
            </QuestionPanel>
          ) : null}
        </div>
      </main>

      <aside className="flex min-h-0 min-w-0 flex-col justify-center gap-2 pt-14 pr-4 pb-4">
        <div className="flex flex-col px-2 pb-1">
          <Text size="page" tone="bright" weight="semibold">{game.name}</Text>
          <Text size="meta" tone="muted">{tableTitle(state.setup.game, state.setup.mode, state.setup.bestOf, state.setup.clock)}</Text>
        </div>
        <SeatCard state={state} seat={top} me={me.id} now={now} onSit={sit && openSeat === top ? sit : undefined} />
        {state.chess && state.round > 0 ? <ChessExtras state={state} /> : null}
        {state.grid && state.grid.moves.length ? <ReplayBar total={state.grid.moves.length} shown={reviewing ? replay : null} onShow={setReplay} /> : null}
        {state.mahjong && state.round > 0 ? <MahjongExtras state={state} seat={seat} now={now} /> : null}
        {playing && seat !== null ? (
          <div className="flex flex-wrap gap-2 px-2 py-1">
            {state.chess ? (
              <Button variant="secondary" icon={Handshake} disabled={drawOffer !== null || state.turn === seat || state.chess.moves.length === 0} onClick={() => act({ t: "draw-offer" })}>
                {drawOffer === seat ? "Draw offered" : "Offer draw"}
              </Button>
            ) : null}
            {state.mahjong ? (
              <Button variant="secondary" icon={Lightbulb} disabled={state.mahjong.hints[seat] <= 0} onClick={() => act({ t: "hint" })}>
                {`Hint, ${state.mahjong.hints[seat]} left`}
              </Button>
            ) : null}
            <ResignButton label={mahjongShared ? "Give up" : "Resign"} onConfirm={() => act({ t: "resign" })} />
          </div>
        ) : null}
        <SeatCard state={state} seat={bottom} me={me.id} now={now} onSit={sit && openSeat === bottom ? sit : undefined} />
      </aside>
    </div>
  );
}

