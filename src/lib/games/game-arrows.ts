import {
  ARROW_DIFFICULTY_SETUP,
  type Arrow,
  type ArrowBoard,
  type ArrowDifficulty,
  type ArrowPuzzle,
  type Cell,
  type Direction,
} from "./types";

/**
 * The rules of Arrow Clearing, as pure functions over a board.
 *
 * The game: every arrow is a winding run of cells with a head that points one way. Tap
 * it and it snakes off the board along its own route — but only if the straight run
 * from its head to the edge is empty. A blocked arrow stays put and costs a life. Clear
 * all of them to win.
 *
 * The mechanic follows "Arrows – Puzzle Escape": a full clear path means the piece
 * escapes, a blocked one costs a heart, and the puzzle is the order rather than the
 * dexterity.
 *
 * Nothing here touches React, the DOM, a timer or `Math.random` directly; the
 * generator takes an explicit `random`, so a generated puzzle can be reproduced in a
 * test. Same contract as `game-2048.ts`.
 */

/** A source of randomness in [0, 1). `Math.random` in the app; a stub in tests. */
export type Random = () => number;

/**
 * The longest arrow the generator will place.
 *
 * The ceiling of a distribution, not the length every arrow gets: each tier aims for a
 * different spread of lengths below this cap. See `ARROW_DIFFICULTY_SETUP.lengthWeights`.
 *
 * Every tier's weight array must end at this index — the cap is what the view's layout
 * and the generator's cramped-corner fallback are both sized against.
 */
export const MAX_ARROW_LENGTH = 36;

/**
 * The shortest arrow the generator will place.
 *
 * Two cells, so every piece has a head *and* a tail. A one-cell arrow renders as an
 * arrowhead floating alone with no line behind it — it reads as a stray mark rather than
 * part of the maze, and it is the one shape that made the board look unfinished.
 */
export const MIN_ARROW_LENGTH = 2;

/**
 * Picks a target length from the tier's weights.
 *
 * Weighting the length at all replaced asking for the maximum every time, which produced
 * a **barbell**: a walk either found room and ran to the cap, or was boxed in immediately
 * and stopped at one cell. Measured, that gave 6.3 single-cell and 4.6 max-length arrows
 * per board with almost nothing between them (0.2 at length 4, 0.0 at length 5) — the
 * opposite of a varied board.
 *
 * The tiling can still return a shorter run than asked for when a spot is too cramped,
 * and a run that comes out as a single cell is attached to a neighbour rather than
 * kept — see `MIN_ARROW_LENGTH`.
 */
function pickLength(weights: readonly number[], random: Random): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = random() * total;
  for (let length = 1; length < weights.length; length += 1) {
    roll -= weights[length];
    if (roll <= 0) return length;
  }
  return 1;
}

/** The unit step for each direction, in grid coordinates. */
const STEPS: Record<Direction, Cell> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
};

const ALL_DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"];

/** Whether a cell is on a board of `size` x `size`. */
export function isOnBoard(cell: Cell, size: number): boolean {
  return cell.row >= 0 && cell.row < size && cell.col >= 0 && cell.col < size;
}

/** `cell` moved one step in `direction`. May land off the board. */
export function step(cell: Cell, direction: Direction): Cell {
  const delta = STEPS[direction];
  return { row: cell.row + delta.row, col: cell.col + delta.col };
}

/**
 * Every cell the given arrows cover, as a lookup keyed by "row,col".
 *
 * Built once per query rather than scanned per cell: a board holds hundreds of arrows of
 * up to twelve cells, and `isBlocked` would otherwise walk all of them for every step of
 * every path.
 *
 * Deliberately covers **all** arrows, with no way to exclude one. It used to take a
 * `skipId` so an arrow could be checked without seeing itself; that is exactly the bug
 * that let a U-shaped piece clear straight through its own tail. See `isBlocked`.
 */
function occupancy(arrows: readonly Arrow[]): Set<string> {
  const taken = new Set<string>();
  for (const arrow of arrows) {
    for (const cell of arrow.cells) taken.add(`${cell.row},${cell.col}`);
  }
  return taken;
}


/**
 * The cells an arrow would travel through on its way out: from just past its head to
 * the board edge, in flight order. Empty when the head already sits on the edge.
 */
export function pathAhead(arrow: Arrow, size: number): Cell[] {
  const path: Cell[] = [];
  let cursor = step(arrow.cells[0], arrow.direction);
  while (isOnBoard(cursor, size)) {
    path.push(cursor);
    cursor = step(cursor, arrow.direction);
  }
  return path;
}

/**
 * Whether anything stands between this arrow and the edge.
 *
 * Two distinct obstructions, and both matter:
 *
 * - **Another arrow** anywhere on the straight run from this head to the edge.
 * - **This arrow's own tail**, when the path turns back across its own exit line.
 *
 * That second case was originally excluded, on the reasoning that "the tail follows
 * exactly where the head has already been, so a path clear for the head is clear for the
 * whole piece". That is true of a *straight* arrow and false as soon as paths can wind. A
 * U-shaped piece can point its head straight back into its own tail:
 *
 * ```
 *   ┌───────┐        The head (◀) travels left, but two of its own
 *   │       │        tail cells sit in that lane. The piece cannot
 *   ◀───────┘        leave, so tapping it must cost a life.
 * ```
 *
 * Only the cells *ahead* of the head are considered, which is what keeps a straight
 * arrow from reporting itself blocked: its tail is entirely behind it, so it never
 * appears in `pathAhead`. That is why this can check the full board rather than
 * excluding the arrow — the geometry does the exclusion for us, and no special case is
 * needed.
 */
export function isBlocked(board: ArrowBoard, arrowId: number): boolean {
  const arrow = board.arrows.find((entry) => entry.id === arrowId);
  if (!arrow) return false;

  // Every arrow, this one included: a winding tail can obstruct its own head.
  const taken = occupancy(board.arrows);
  return pathAhead(arrow, board.size).some((cell) => taken.has(`${cell.row},${cell.col}`));
}


/** Every arrow that could fly off right now. The Hint button picks from these. */
export function unblockedArrows(board: ArrowBoard): Arrow[] {
  return board.arrows.filter((arrow) => !isBlocked(board, arrow.id));
}

/**
 * Removes an arrow from the board, or returns the board unchanged when it is blocked.
 *
 * Returning the same board rather than throwing: clicking a blocked arrow is an
 * ordinary move in this game — it is how you learn the board — not an error. The
 * `cleared` flag tells the view whether to slide the piece away or shake it.
 */
export function clearArrow(
  board: ArrowBoard,
  arrowId: number,
): { board: ArrowBoard; cleared: boolean } {
  const exists = board.arrows.some((arrow) => arrow.id === arrowId);
  if (!exists) return { board, cleared: false };
  if (isBlocked(board, arrowId)) return { board, cleared: false };

  const remaining = board.arrows.filter((arrow) => arrow.id !== arrowId);
  return { board: { ...board, arrows: remaining }, cleared: true };
}

/** An empty board is a solved board. */
export function isSolved(board: ArrowBoard): boolean {
  return board.arrows.length === 0;
}

/**
 * Whether the board has arrows left but no legal move.
 *
 * This should never fire during normal play, and that is worth stating: clearing an
 * arrow only ever frees cells, so it can never block a piece that was previously
 * free. Every board reachable from a generated start is therefore still solvable. It
 * is checked anyway so that a future change — placing arrows, or moving them rather
 * than clearing them — cannot silently strand the player with no way to finish.
 */
export function isStuck(board: ArrowBoard): boolean {
  return board.arrows.length > 0 && unblockedArrows(board).length === 0;
}

/* ---------------------------------------------------------------------------------
   Level generation: tile the whole board, then peel it, repairing what will not peel.
--------------------------------------------------------------------------------- */

/** Fisher-Yates against the supplied `random`, so a shuffle is reproducible. */
function shuffled<T>(items: readonly T[], random: Random): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/*
  Generation works on flat cell indices (`row * size + col`) rather than `Cell` objects:
  a board is 2500 cells and the peel touches each lane many times, so no per-cell object
  or string is allocated until the finished board is handed back.
*/

/** The index one step from `index` in `direction`, or -1 off the board. */
function neighbour(index: number, direction: Direction, size: number): number {
  const row = Math.floor(index / size);
  const col = index % size;
  switch (direction) {
    case "up":
      return row > 0 ? index - size : -1;
    case "down":
      return row < size - 1 ? index + size : -1;
    case "left":
      return col > 0 ? index - 1 : -1;
    case "right":
      return col < size - 1 ? index + 1 : -1;
  }
}

/** The direction of the single step from `from` to the adjacent `to`. */
function directionFrom(from: number, to: number, size: number): Direction {
  const delta = to - from;
  if (delta === -size) return "up";
  if (delta === size) return "down";
  return delta === -1 ? "left" : "right";
}

/** The head's exit direction for a head-first run: the way from its second cell to its first. */
function headDirection(cells: readonly number[], size: number): Direction {
  return directionFrom(cells[1], cells[0], size);
}

/**
 * How many fresh tilings `generatePuzzle` tries before it gives up.
 *
 * An attempt fails only when the tiling strands a single cell it cannot attach to any
 * neighbour, or when the repair finds no head anywhere it can free. Both are rare
 * enough that the test sweep never needs a second attempt; the bound is there so a
 * future tuning change fails loudly rather than spinning.
 */
const GENERATION_ATTEMPTS = 8;

/**
 * How often a turning step of the tiling walk takes the free neighbour that has the
 * *fewest* free neighbours of its own, rather than a random one.
 *
 * This is the Warnsdorff rule from knight's-tour search: stepping into the most
 * cramped cell first means the walk fills nooks as it passes them instead of leaving
 * them behind as one-cell orphans. Without it, a random walk fragments the board into
 * a scatter of stubs. Not 1.0, so pieces still wander rather than all hugging walls.
 */
const SNUG = 0.7;

/**
 * Splits every cell of a `size` x `size` board into winding runs of at least
 * `MIN_ARROW_LENGTH` cells. Undefined when a stray single cell could not be attached.
 *
 * Each run starts at the most cramped free cell (fewest free neighbours, ties random),
 * so corners and pockets are taken while they can still be part of a run. It grows
 * from one end towards a length drawn from the tier's weights, carrying straight on
 * with probability `straightBias`, and grows from its other end if the first runs into
 * a wall. Runs come back in no particular order and with no head chosen: either end
 * can become the head.
 */
function tileBoard(
  size: number,
  lengthWeights: readonly number[],
  straightBias: number,
  random: Random,
): number[][] | undefined {
  const area = size * size;
  const owner = new Int32Array(area).fill(-1);
  const paths: (number[] | null)[] = [];

  const freeDegree = (index: number): number => {
    let free = 0;
    for (const direction of ALL_DIRECTIONS) {
      const next = neighbour(index, direction, size);
      if (next >= 0 && owner[next] === -1) free += 1;
    }
    return free;
  };

  /** The most cramped free cell, ties broken at random; -1 when the board is full. */
  const pickStart = (): number => {
    let best = -1;
    let bestDegree = 5;
    let ties = 0;
    for (let index = 0; index < area; index += 1) {
      if (owner[index] !== -1) continue;
      const degree = freeDegree(index);
      if (degree < bestDegree) {
        best = index;
        bestDegree = degree;
        ties = 1;
      } else if (degree === bestDegree) {
        ties += 1;
        if (random() * ties < 1) best = index;
      }
    }
    return best;
  };

  /** Grows `path` from its last cell until it reaches `target` or runs out of room. */
  const extend = (path: number[], id: number, target: number): void => {
    let heading: Direction | undefined =
      path.length >= 2
        ? directionFrom(path[path.length - 2], path[path.length - 1], size)
        : undefined;

    while (path.length < target) {
      const end = path[path.length - 1];
      // Both rolls are taken every step, so the random stream does not depend on what
      // the grid happens to look like. A seeded test stays reproducible that way.
      const goStraight = random() < straightBias;
      const goSnug = random() < SNUG;

      let next = -1;
      if (goStraight && heading) {
        const ahead = neighbour(end, heading, size);
        if (ahead >= 0 && owner[ahead] === -1) next = ahead;
      }
      if (next < 0) {
        const options = shuffled(ALL_DIRECTIONS, random)
          .map((direction) => neighbour(end, direction, size))
          .filter((cell) => cell >= 0 && owner[cell] === -1);
        if (options.length === 0) break;
        next = options[0];
        if (goSnug) {
          let fewest = 5;
          for (const option of options) {
            const degree = freeDegree(option);
            if (degree < fewest) {
              fewest = degree;
              next = option;
            }
          }
        }
      }

      heading = directionFrom(end, next, size);
      path.push(next);
      owner[next] = id;
    }
  };

  for (let start = pickStart(); start >= 0; start = pickStart()) {
    const id = paths.length;
    const path = [start];
    owner[start] = id;
    const target = pickLength(lengthWeights, random);
    extend(path, id, target);
    if (path.length < target) {
      path.reverse();
      extend(path, id, target);
    }
    paths.push(path);
  }

  /*
    Attaching the single cells the walk left behind.

    A lone cell joins the end of a neighbouring run when it touches one. When it touches
    a run in the middle, that run is cut at the touching cell and the lone cell goes on
    the end of one half — whichever cut leaves both halves at least two long. A run that
    is two cells long and touched in the middle cannot be cut that way, so the lone cell
    tries its other neighbours, and a few passes catch the cells a cut freed up.
  */
  const absorb = (loneId: number, cell: number): boolean => {
    for (const direction of shuffled(ALL_DIRECTIONS, random)) {
      const touching = neighbour(cell, direction, size);
      if (touching < 0) continue;
      const pathId = owner[touching];
      if (pathId === loneId) continue;
      const path = paths[pathId];
      if (!path) continue;

      const at = path.indexOf(touching);
      const last = path.length - 1;
      let pieces: number[][] | undefined;
      if (at === last && path.length < MAX_ARROW_LENGTH) pieces = [[...path, cell]];
      else if (at === 0 && path.length < MAX_ARROW_LENGTH) pieces = [[cell, ...path]];
      else if (last - at >= 2) pieces = [[...path.slice(0, at + 1), cell], path.slice(at + 1)];
      else if (at >= 2) pieces = [path.slice(0, at), [cell, ...path.slice(at)]];
      if (!pieces) continue;

      paths[loneId] = null;
      paths[pathId] = pieces[0];
      for (const member of pieces[0]) owner[member] = pathId;
      if (pieces[1]) {
        const newId = paths.length;
        paths.push(pieces[1]);
        for (const member of pieces[1]) owner[member] = newId;
      }
      return true;
    }
    return false;
  };

  for (let pass = 0; pass < 4; pass += 1) {
    let stranded = 0;
    for (let id = 0; id < paths.length; id += 1) {
      const path = paths[id];
      if (path && path.length === 1 && !absorb(id, path[0])) stranded += 1;
    }
    if (stranded === 0) return paths.filter((path): path is number[] => path !== null);
  }
  return undefined;
}

/** One run during the peel: head-first cells, its exit direction and the lane ahead of it. */
interface Piece {
  cells: number[];
  direction: Direction;
  /** Every cell from just past the head to the edge. */
  lane: number[];
  /** `live` is still on the board; `gone` has left; `replaced` was reversed or split. */
  state: "live" | "gone" | "replaced";
}

/**
 * Clears a board the way the rules allow, as fast as it can be done, and repairs it
 * when it jams.
 *
 * **Why a plain loop is a complete solver here.** Clearing an arrow only ever frees
 * cells, so it can never block an arrow that was free. Whatever order the free arrows
 * are taken in, everything that can ever leave eventually does: "clear anything free
 * until nothing is" reaches the same end state every time. A board is solvable exactly
 * when that loop empties it. No search, no backtracking.
 *
 * The loop is made cheap by counting rather than rescanning. Each piece keeps a count
 * of the occupied cells in its lane, and each cell keeps the pieces whose lane crosses
 * it. Removing a piece walks its own cells and decrements whoever was watching them, so
 * a whole board peels in time proportional to its lanes, not arrows squared.
 */
class Peeler {
  readonly size: number;
  readonly pieces: Piece[] = [];
  /** Piece indices in the order they left the board: a valid clearing order. */
  readonly order: number[] = [];
  /** How many pieces are still on the board. */
  live = 0;

  private readonly taken: Uint8Array;
  /** Per cell: the pieces whose lane crosses it. Entries for gone pieces are skipped. */
  private readonly watchers: number[][];
  private readonly blockers: number[] = [];
  private ready: number[] = [];

  constructor(size: number, runs: readonly { cells: number[]; direction: Direction }[]) {
    this.size = size;
    this.taken = new Uint8Array(size * size);
    this.watchers = Array.from({ length: size * size }, () => []);
    // Every cell is marked before any lane is counted, so the counts see the whole board.
    for (const run of runs) for (const cell of run.cells) this.taken[cell] = 1;
    for (const run of runs) this.add(run.cells, run.direction);
  }

  /** The cells from just past `head` to the edge in `direction`. */
  laneOf(head: number, direction: Direction): number[] {
    const lane: number[] = [];
    for (let cell = neighbour(head, direction, this.size); cell >= 0; ) {
      lane.push(cell);
      cell = neighbour(cell, direction, this.size);
    }
    return lane;
  }

  private isClear(lane: readonly number[]): boolean {
    return lane.every((cell) => this.taken[cell] === 0);
  }

  /** Puts a run on the peel. Its cells must already be marked taken. */
  private add(cells: number[], direction: Direction): void {
    const id = this.pieces.length;
    const lane = this.laneOf(cells[0], direction);
    let count = 0;
    for (const cell of lane) {
      if (this.taken[cell]) count += 1;
      this.watchers[cell].push(id);
    }
    this.pieces.push({ cells, direction, lane, state: "live" });
    this.blockers.push(count);
    this.live += 1;
    if (count === 0) this.ready.push(id);
  }

  /** Takes a live piece off the peel without freeing its cells, ready to be re-added. */
  private retire(id: number): void {
    const piece = this.pieces[id];
    for (const cell of piece.lane) {
      this.watchers[cell] = this.watchers[cell].filter((watcher) => watcher !== id);
    }
    piece.state = "replaced";
    this.live -= 1;
  }

  private remove(id: number): void {
    const piece = this.pieces[id];
    piece.state = "gone";
    this.live -= 1;
    this.order.push(id);
    for (const cell of piece.cells) {
      this.taken[cell] = 0;
      for (const watcher of this.watchers[cell]) {
        if (this.pieces[watcher].state !== "live") continue;
        this.blockers[watcher] -= 1;
        if (this.blockers[watcher] === 0) this.ready.push(watcher);
      }
    }
  }

  /**
   * Clears every piece that can leave, in waves: each wave is what was free when it
   * started. Returns how many waves ran, which is how deep the board is.
   */
  peel(): number {
    let waves = 0;
    while (this.ready.length > 0) {
      waves += 1;
      const wave = this.ready;
      this.ready = [];
      for (const id of wave) this.remove(id);
    }
    return waves;
  }

  /**
   * Unjams a stalled peel by changing one stuck piece so that some piece is free right
   * now. False when no piece can be changed that way.
   *
   * The change never adds or moves a cell, only where heads are, which is what makes
   * it safe to carry on from here: everything already peeled left through cells that
   * are exactly as occupied as they were.
   *
   * Reversing a whole piece is tried across every stuck piece first, because it keeps
   * the piece long. Only then is one split at a point where a new head would face a
   * clear lane — necessarily a turn, since a straight cut puts the other half directly
   * in front of the new head. Both halves stay at least `MIN_ARROW_LENGTH` long.
   */
  repair(random: Random): boolean {
    const stuck = shuffled(
      this.pieces.flatMap((piece, id) => (piece.state === "live" ? [id] : [])),
      random,
    );

    for (const id of stuck) {
      const reversed = [...this.pieces[id].cells].reverse();
      const direction = headDirection(reversed, this.size);
      if (this.isClear(this.laneOf(reversed[0], direction))) {
        this.retire(id);
        this.add(reversed, direction);
        return true;
      }
    }

    for (const id of stuck) {
      const { cells, direction: original } = this.pieces[id];
      const last = cells.length - 1;

      const options: (() => boolean)[] = [];
      // Cut before `at`: the back half leaves head first from `at`, the front keeps its head.
      for (let at = MIN_ARROW_LENGTH; at <= last + 1 - MIN_ARROW_LENGTH; at += 1) {
        options.push(() => {
          const back = cells.slice(at);
          const direction = headDirection(back, this.size);
          if (!this.isClear(this.laneOf(back[0], direction))) return false;
          this.retire(id);
          this.add(cells.slice(0, at), original);
          this.add(back, direction);
          return true;
        });
      }
      // Cut after `at`: the front half turns round and leaves from `at`.
      for (let at = MIN_ARROW_LENGTH - 1; at <= last - MIN_ARROW_LENGTH; at += 1) {
        options.push(() => {
          const front = cells.slice(0, at + 1).reverse();
          const direction = headDirection(front, this.size);
          if (!this.isClear(this.laneOf(front[0], direction))) return false;
          const back = cells.slice(at + 1);
          this.retire(id);
          this.add(front, direction);
          this.add(back, headDirection(back, this.size));
          return true;
        });
      }

      for (const option of shuffled(options, random)) {
        if (option()) return true;
      }
    }

    return false;
  }

  /**
   * The finished puzzle: every piece that left, with ids handed out in a shuffled order
   * so an id says nothing about when the piece can leave.
   */
  toPuzzle(random: Random): ArrowPuzzle {
    const ids = shuffled(
      this.order.map((_, index) => index + 1),
      random,
    );
    const idOf = new Map<number, number>();
    this.order.forEach((pieceIndex, position) => idOf.set(pieceIndex, ids[position]));

    const toCell = (index: number): Cell => ({
      row: Math.floor(index / this.size),
      col: index % this.size,
    });
    const arrows: Arrow[] = this.order
      .map((pieceIndex) => {
        const piece = this.pieces[pieceIndex];
        return {
          id: idOf.get(pieceIndex) ?? 0,
          cells: piece.cells.map(toCell),
          direction: piece.direction,
        };
      })
      .sort((a, b) => a.id - b.id);

    return {
      board: { size: this.size, arrows },
      solution: this.order.map((pieceIndex) => idOf.get(pieceIndex) ?? 0),
    };
  }
}

/**
 * Generates a puzzle that covers **every cell** of the board and is guaranteed solvable.
 *
 * Three steps:
 *
 * 1. **Tile.** `tileBoard` splits the whole grid into winding runs. Exit lanes are
 *    ignored entirely at this stage, which is what lets the board fill.
 * 2. **Choose heads.** Each run gets a head at a random end.
 * 3. **Peel and repair.** `Peeler` clears whatever can leave until nothing can. If
 *    pieces are left, they are jammed against each other (or themselves); one is
 *    reversed or split so that something is free, and the peel carries on. Every repair
 *    frees at least one piece, so this ends, and it ends with the board empty.
 *
 * The order the peel cleared things in is the returned `solution`.
 *
 * This replaced reverse construction ("shoot each arrow in only where its lane is clear
 * right now"), which was solvable by construction but walled in its own free space:
 * boards stopped at ~70% coverage with almost every empty cell enclosed. Checking a
 * finished board for solvability looked like it would need a search, which is why that
 * design was chosen; it does not, because the game is monotone (see `Peeler`).
 */
export function generatePuzzle(difficulty: ArrowDifficulty, random: Random): ArrowPuzzle {
  const { size, lengthWeights, straightBias } = ARROW_DIFFICULTY_SETUP[difficulty];

  for (let attempt = 0; attempt < GENERATION_ATTEMPTS; attempt += 1) {
    const runs = tileBoard(size, lengthWeights, straightBias, random);
    if (!runs) continue;

    const peeler = new Peeler(
      size,
      runs.map((run) => {
        const cells = random() < 0.5 ? run : [...run].reverse();
        return { cells, direction: headDirection(cells, size) };
      }),
    );

    peeler.peel();
    while (peeler.live > 0 && peeler.repair(random)) peeler.peel();
    if (peeler.live === 0) return peeler.toPuzzle(random);
  }

  throw new Error("Could not generate an Arrow Clearing board.");
}

/**
 * How many waves it takes to clear `board` when every free arrow is cleared at once in
 * each wave, or undefined when the board cannot be cleared.
 *
 * A measure of depth: a board clearing in 3 waves is wide open, one needing 40 waves of
 * one or two free arrows each forces a long chain of right answers. Exported so the
 * tests can compare tiers by it; nothing tunes against it yet.
 */
export function peelRounds(board: ArrowBoard): number | undefined {
  const { size } = board;
  const peeler = new Peeler(
    size,
    board.arrows.map((arrow) => ({
      cells: arrow.cells.map((cell) => cell.row * size + cell.col),
      direction: arrow.direction,
    })),
  );
  const rounds = peeler.peel();
  return peeler.live === 0 ? rounds : undefined;
}

/**
 * Replays `solution` against the puzzle and reports whether it empties the board.
 *
 * Exported because it is the assertion the generator's test makes over many random
 * boards — proving the construction argument above holds, rather than trusting the
 * comment that states it.
 */
export function solutionClearsBoard(puzzle: ArrowPuzzle): boolean {
  let board = puzzle.board;
  for (const arrowId of puzzle.solution) {
    const result = clearArrow(board, arrowId);
    if (!result.cleared) return false;
    board = result.board;
  }
  return isSolved(board);
}

/* ---------------------------------------------------------------------------------
   Scoring.
--------------------------------------------------------------------------------- */

/** Points for clearing one arrow cleanly. */
const POINTS_PER_ARROW = 100;

/** Points lost per wasted tap on a blocked arrow. */
const PENALTY_PER_MISS = 15;

/**
 * The score for a finished run: full marks per arrow cleared, less what the misses cost.
 *
 * Called on a **lost** run as well as a solved board, which is why it takes the cleared
 * count rather than reading the board: a run that ran out of lives half way still scores
 * for the arrows it got out, so the number means "how far you got".
 *
 * The points penalty is kept even though a miss now also costs a life. The life is the
 * real deterrent; this is the tie-break, so that two runs which cleared the same number
 * of arrows are separated by how cleanly they did it.
 *
 * Floored at a tenth of full marks rather than at zero, so a long fumbling run still
 * outranks a short one — clearing twenty arrows badly is more work than clearing five
 * badly, and a floor of zero would call them equal.
 */
export function scoreBoard(arrowsCleared: number, misses: number): number {
  const gross = arrowsCleared * POINTS_PER_ARROW;
  const floor = arrowsCleared * 10;
  return Math.max(floor, gross - misses * PENALTY_PER_MISS);
}
