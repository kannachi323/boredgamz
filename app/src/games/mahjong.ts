import { pick, seeded, shuffle, type Random } from "./random";

export type Suit = "dots" | "bamboo" | "characters";

export type Face =
  | { kind: "dots"; rank: number }
  | { kind: "bamboo"; rank: number }
  | { kind: "characters"; rank: number }
  | { kind: "wind"; name: "east" | "south" | "west" | "north" }
  | { kind: "dragon"; name: "red" | "green" | "white" }
  | { kind: "season"; name: "spring" | "summer" | "autumn" | "winter" }
  | { kind: "flower"; name: "plum" | "orchid" | "chrysanthemum" | "bamboo" };

export interface Tile {
  id: number;
  x: number;
  y: number;
  z: number;
  face: Face;
  group: string;
}

type Position = { x: number; y: number; z: number };

export type Layout = "full" | "compact";

export function positionsOf(layout: Layout): Position[] {
  const out: Position[] = [];
  const add = (x0: number, x1: number, y0: number, y1: number, z: number) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.push({ x, y, z });
  };
  if (layout === "full") {
    add(0, 12, 0, 8, 0);
    add(1, 11, 2, 6, 1);
    add(4, 8, 3, 5, 2);
  } else {
    add(0, 8, 0, 6, 0);
    add(1, 7, 1, 4, 1);
    add(3, 6, 1, 3, 2);
  }
  return out;
}

export function freeAt(positions: Position[], removed: boolean[], index: number) {
  if (removed[index]) return false;
  const tile = positions[index];
  let left = false;
  let right = false;
  for (let other = 0; other < positions.length; other++) {
    if (other === index || removed[other]) continue;
    const p = positions[other];
    if (p.z > tile.z && p.x === tile.x && p.y === tile.y) return false;
    if (p.z === tile.z && p.y === tile.y) {
      if (p.x === tile.x - 1) left = true;
      if (p.x === tile.x + 1) right = true;
    }
  }
  return !left || !right;
}

function removalOrder(positions: Position[], startRemoved: boolean[], random: Random): [number, number][] {
  const remaining = startRemoved.filter((value) => !value).length;
  for (let attempt = 0; attempt < 256; attempt++) {
    const removed = startRemoved.slice();
    const order: [number, number][] = [];
    while (order.length < remaining / 2) {
      const free = positions.map((_, index) => index).filter((index) => freeAt(positions, removed, index));
      if (free.length < 2) break;
      const first = free.splice(pick(random, free.length), 1)[0];
      const second = free[pick(random, free.length)];
      removed[first] = true;
      removed[second] = true;
      order.push([first, second]);
    }
    if (order.length === remaining / 2) return order;
  }
  throw new Error("This Mahjong layout can't be cleared.");
}

type FacePair = { a: Face; b: Face; group: string };

function standardPairs(): FacePair[] {
  const pairs: FacePair[] = [];
  for (const kind of ["characters", "dots", "bamboo"] as const) {
    for (let rank = 1; rank <= 9; rank++) {
      const face: Face = { kind, rank };
      pairs.push({ a: face, b: face, group: `${kind}-${rank}` }, { a: face, b: face, group: `${kind}-${rank}` });
    }
  }
  for (const name of ["east", "south", "west", "north"] as const) {
    const face: Face = { kind: "wind", name };
    pairs.push({ a: face, b: face, group: `wind-${name}` }, { a: face, b: face, group: `wind-${name}` });
  }
  for (const name of ["red", "green", "white"] as const) {
    const face: Face = { kind: "dragon", name };
    pairs.push({ a: face, b: face, group: `dragon-${name}` }, { a: face, b: face, group: `dragon-${name}` });
  }
  pairs.push(
    { a: { kind: "season", name: "spring" }, b: { kind: "season", name: "summer" }, group: "season" },
    { a: { kind: "season", name: "autumn" }, b: { kind: "season", name: "winter" }, group: "season" },
    { a: { kind: "flower", name: "plum" }, b: { kind: "flower", name: "orchid" }, group: "flower" },
    { a: { kind: "flower", name: "chrysanthemum" }, b: { kind: "flower", name: "bamboo" }, group: "flower" },
  );
  return pairs;
}

export function deal(layout: Layout, seed: string): Tile[] {
  const random = seeded(seed);
  const positions = positionsOf(layout);
  const order = removalOrder(positions, positions.map(() => false), random);
  const pairs = shuffle(random, standardPairs()).slice(0, order.length);
  const tiles: Tile[] = new Array(positions.length);
  order.forEach(([first, second], pairIndex) => {
    const pair = pairs[pairIndex];
    tiles[first] = { id: first, ...positions[first], face: pair.a, group: pair.group };
    tiles[second] = { id: second, ...positions[second], face: pair.b, group: pair.group };
  });
  return tiles;
}

export function reshuffle(tiles: Tile[], removed: boolean[], seed: string): Tile[] {
  const random = seeded(seed);
  const positions = tiles.map(({ x, y, z }) => ({ x, y, z }));
  const order = removalOrder(positions, removed, random);
  const byGroup = new Map<string, Face[]>();
  tiles.forEach((tile, index) => {
    if (removed[index]) return;
    byGroup.set(tile.group, [...(byGroup.get(tile.group) ?? []), tile.face]);
  });
  const pairs: FacePair[] = [];
  for (const [group, faces] of [...byGroup.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    for (let index = 0; index + 1 < faces.length; index += 2) pairs.push({ a: faces[index], b: faces[index + 1], group });
  }
  shuffle(random, pairs);
  const next = tiles.slice();
  order.forEach(([first, second], pairIndex) => {
    const pair = pairs[pairIndex];
    next[first] = { ...next[first], face: pair.a, group: pair.group };
    next[second] = { ...next[second], face: pair.b, group: pair.group };
  });
  return next;
}

export function isFree(tiles: Tile[], removed: boolean[], index: number) {
  return index >= 0 && index < tiles.length && freeAt(tiles, removed, index);
}

export function canMatch(tiles: Tile[], removed: boolean[], first: number, second: number) {
  return (
    first !== second &&
    isFree(tiles, removed, first) &&
    isFree(tiles, removed, second) &&
    tiles[first].group === tiles[second].group
  );
}

export function openPairs(tiles: Tile[], removed: boolean[]): [number, number][] {
  const free = tiles.map((_, index) => index).filter((index) => isFree(tiles, removed, index));
  const pairs: [number, number][] = [];
  for (let a = 0; a < free.length; a++) {
    for (let b = a + 1; b < free.length; b++) {
      if (tiles[free[a]].group === tiles[free[b]].group) pairs.push([free[a], free[b]]);
    }
  }
  return pairs;
}

const windNames = { east: "East wind", south: "South wind", west: "West wind", north: "North wind" };
const dragonNames = { red: "Red dragon", green: "Green dragon", white: "White dragon" };

export function faceName(face: Face) {
  if (face.kind === "dots" || face.kind === "bamboo" || face.kind === "characters") return `${face.rank} of ${face.kind}`;
  if (face.kind === "wind") return windNames[face.name];
  if (face.kind === "dragon") return dragonNames[face.name];
  return face.name.charAt(0).toUpperCase() + face.name.slice(1);
}
