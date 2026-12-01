export type GridKind = "tictactoe" | "connect-four" | "gomoku";
export type Seat = 0 | 1;
export type Cell = Seat | null;

export interface GridSpec {
  kind: GridKind;
  rows: number;
  columns: number;
  connect: number;
  exact: boolean;
  misere: boolean;
}

export function gridSpec(kind: GridKind, mode: string): GridSpec {
  const spec = (rows: number, columns: number, connect: number, extra: Partial<GridSpec> = {}): GridSpec => ({
    kind, rows, columns, connect, exact: false, misere: false, ...extra,
  });
  if (kind === "tictactoe") {
    if (mode === "four-square") return spec(4, 4, 3);
    if (mode === "misere") return spec(3, 3, 3, { misere: true });
    return spec(3, 3, 3);
  }
  if (kind === "connect-four") {
    if (mode === "quick") return spec(5, 6, 4);
    if (mode === "connect-five") return spec(7, 8, 5);
    return spec(6, 7, 4);
  }
  if (mode === "compact") return spec(13, 13, 5);
  return spec(15, 15, 5, { exact: mode === "exact" });
}

export function emptyBoard(spec: GridSpec): Cell[] {
  return Array(spec.rows * spec.columns).fill(null);
}

export function landing(spec: GridSpec, board: Cell[], position: number): number | null {
  if (spec.kind === "connect-four") {
    if (position < 0 || position >= spec.columns) return null;
    for (let row = spec.rows - 1; row >= 0; row--) {
      const index = row * spec.columns + position;
      if (board[index] === null) return index;
    }
    return null;
  }
  if (position < 0 || position >= board.length || board[position] !== null) return null;
  return position;
}

const directions = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

export function lineThrough(spec: GridSpec, board: Cell[], index: number): number[] | null {
  const seat = board[index];
  if (seat === null) return null;
  const row = Math.floor(index / spec.columns);
  const column = index % spec.columns;
  for (const [dr, dc] of directions) {
    const cells = [index];
    for (const sign of [1, -1]) {
      let r = row + dr * sign;
      let c = column + dc * sign;
      while (r >= 0 && r < spec.rows && c >= 0 && c < spec.columns && board[r * spec.columns + c] === seat) {
        cells.push(r * spec.columns + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (cells.length >= spec.connect && (!spec.exact || cells.length === spec.connect)) return cells;
  }
  return null;
}

export function cellName(spec: GridSpec, index: number) {
  const row = Math.floor(index / spec.columns);
  const column = index % spec.columns;
  if (spec.kind === "connect-four") return `column ${column + 1}`;
  return `${String.fromCharCode(65 + column)}${spec.rows - row}`;
}

export function parseCell(spec: GridSpec, text: string): number | null {
  const clean = text.trim().toUpperCase();
  if (spec.kind === "connect-four") {
    const column = Number(clean.replace(/[^0-9]/g, ""));
    return Number.isInteger(column) && column >= 1 && column <= spec.columns ? column - 1 : null;
  }
  const match = /^([A-Z])\s*(\d{1,2})$/.exec(clean);
  if (!match) return null;
  const column = match[1].charCodeAt(0) - 65;
  const row = spec.rows - Number(match[2]);
  if (column < 0 || column >= spec.columns || row < 0 || row >= spec.rows) return null;
  return row * spec.columns + column;
}

export function boardText(spec: GridSpec, board: Cell[], marks: [string, string]) {
  const lines: string[] = [];
  for (let row = 0; row < spec.rows; row++) {
    const cells = board.slice(row * spec.columns, (row + 1) * spec.columns).map((cell) => (cell === null ? "." : marks[cell]));
    lines.push(spec.kind === "connect-four" ? cells.join(" ") : `${String(spec.rows - row).padStart(2)} ${cells.join(" ")}`);
  }
  const footer = Array.from({ length: spec.columns }, (_, column) =>
    spec.kind === "connect-four" ? String(column + 1) : String.fromCharCode(65 + column),
  ).join(" ");
  lines.push(spec.kind === "connect-four" ? footer : `   ${footer}`);
  return lines.join("\n");
}
