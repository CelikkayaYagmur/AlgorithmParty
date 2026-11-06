"use client";

import { useEffect, useRef, useState } from "react";

// The darker beige band at the bottom of every page: a labyrinth, freshly
// generated to fit the screen, with robots roaming through it and chasing each
// other. When two robots run into each other they bounce back, and the square
// where they hit flashes.
// Wherever the page has free space above the band, it rises like mountains; it
// measures the cards on the page and stays clear of them, so the shape follows
// each page's real layout (never a mirror image).
// Purely decorative: ignored by screen readers and clicks, and still (no
// animation) for people who prefer reduced motion.

const BASE_ROWS = 7; // the band's height under the content (odd: walls and corridors alternate)
const PEAK_ROWS = 8; // how far the mountains can rise above the base (even, so the total stays odd)
const ROWS = BASE_ROWS + PEAK_ROWS;
const CELL_PX = 28;
const CLEARANCE_PX = 48; // mountains stay this far from any card or text
/** What the mountains must stay clear of. */
const OBSTACLES = "main section, main header, main h1, main p";
const TICK_MS = 260;
const BUMP_TICKS = 3;
const TRAIL = 3;
const LOOP_CHANCE = 0.25; // extra openings so robots have loops to meet in
const CHASE_CHANCE = 0.6; // at a junction, how often a robot heads for the nearest other robot
// One colour per robot (its body and its trail), so each is easy to follow.
// Warm and distinct so they stand out against the steel-blue walls. No red.
const COLORS = ["#2b6f9c", "#d9a521", "#e08a3c", "#a8743a", "#5f8a6a", "#7d4f8c", "#1f7a75", "#3d3d3d"];

type Dir = [number, number];
const DIRS: Dir[] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

interface Robot {
  r: number;
  c: number;
  dir: Dir;
  trail: string[];
}

interface World {
  cols: number;
  /** The column heights the maze was carved for; a new maze only when they change. */
  shape: string;
  /** Squares that belong to the band (the mountain shape); the rest is empty sky. */
  inside: boolean[][];
  walls: boolean[][];
  robots: Robot[];
  bumps: { key: string; ttl: number }[];
}

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)]!;
const key = (r: number, c: number) => `${r},${c}`;

/**
 * A random mountain range across the whole width: a handful of peaks with
 * random spots, heights and widths, in rows above the base. Generated once per
 * width so the skyline stays put while the page changes underneath it.
 */
function makeRidge(cols: number): number[] {
  const peaks = Array.from({ length: Math.max(3, Math.round(cols / 9)) }, () => ({
    at: Math.random() * cols,
    height: PEAK_ROWS * (0.4 + Math.random() * 0.6),
    width: 4 + Math.random() * 5, // wide enough to slope up gradually
  }));
  return Array.from({ length: cols }, (_, c) => {
    const ridge = Math.max(...peaks.map((p) => p.height * Math.exp(-(((c - p.at) / p.width) ** 2))));
    return Math.max(0, Math.round(ridge + (Math.random() - 0.5) * 1.5));
  });
}

/**
 * How many rows each column may rise before it comes within CLEARANCE_PX of
 * something on the page. `baseTop` is the page Y where the base rows start.
 */
function ceilings(cols: number, left: number, cellPx: number, baseTop: number): number[] {
  const boxes = [...document.querySelectorAll(OBSTACLES)]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ left: r.left - CLEARANCE_PX, right: r.right + CLEARANCE_PX, bottom: r.bottom + scrollY + CLEARANCE_PX }));
  return Array.from({ length: cols }, (_, c) => {
    const x0 = left + c * cellPx;
    const x1 = x0 + cellPx;
    const room = Math.min(
      PEAK_ROWS * cellPx,
      ...boxes.filter((b) => b.right > x0 && b.left < x1).map((b) => baseTop - b.bottom),
    );
    return Math.max(0, Math.floor(room / cellPx));
  });
}

/**
 * Mountains step down at most one row per column on either side, so a peak cut
 * short by a nearby card tapers off like a hillside instead of ending in a
 * straight cliff. Only ever lowers columns, so the clearance from cards holds.
 */
function smoothSlopes(heights: number[]): number[] {
  const h = [...heights];
  for (let c = 1; c < h.length; c++) h[c] = Math.min(h[c]!, h[c - 1]! + 1);
  for (let c = h.length - 2; c >= 0; c--) h[c] = Math.min(h[c]!, h[c + 1]! + 1);
  return h;
}

/**
 * Corridors run on odd rows and columns, walls on the even ones in between. If
 * the shape's edge landed on a corridor row or column, that square couldn't be
 * a corridor and would turn into a second wall line next to the real one. So:
 * rises come in steps of 2 rows (the top edge is always an even "wall" row),
 * and odd columns take the lower of their neighbours (side edges are always
 * on even "wall" columns). The edge is then exactly one wall thick.
 */
function alignToGrid(extra: number[]): number[] {
  const even = extra.map((e) => e - (e % 2));
  return even.map((e, c) => (c % 2 === 1 ? Math.min(even[c - 1] ?? e, even[c + 1] ?? e) : e));
}

/** A random labyrinth inside the shape: depth-first carving on odd squares, plus a few extra openings. */
function carveMaze(inside: boolean[][]): boolean[][] {
  const rows = inside.length;
  const cols = inside[0]!.length;
  const walls = Array.from({ length: rows }, () => Array.from({ length: cols }, () => true));
  // A corridor square needs the shape around it, so the shape's edge stays a wall.
  const carveable = (r: number, c: number) =>
    r > 0 && r < rows - 1 && c > 0 && c < cols - 1 &&
    [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].every(([dr, dc]) => inside[r + dr!]?.[c + dc!]);
  const start: [number, number] = [rows - 2, 1];
  const stack: [number, number][] = [start];
  walls[start[0]]![start[1]] = false;
  while (stack.length) {
    const [r, c] = stack[stack.length - 1]!;
    const next = DIRS.map(([dr, dc]) => [r + dr * 2, c + dc * 2, dr, dc] as const).filter(
      ([nr, nc]) => carveable(nr, nc) && walls[nr]![nc],
    );
    if (next.length === 0) {
      stack.pop();
      continue;
    }
    const [nr, nc, dr, dc] = pick(next);
    walls[r + dr]![c + dc] = false;
    walls[nr]![nc] = false;
    stack.push([nr, nc]);
  }
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const between = (r % 2 === 1) !== (c % 2 === 1); // a wall between two corridor squares
      const joins = r % 2 === 1 ? !walls[r]![c - 1] && !walls[r]![c + 1] : !walls[r - 1]![c] && !walls[r + 1]![c];
      if (walls[r]![c] && between && joins && Math.random() < LOOP_CHANCE) walls[r]![c] = false;
    }
  }
  return walls;
}

function createWorld(cols: number, heights: number[]): World {
  const inside = Array.from({ length: ROWS }, (_, r) => heights.map((h) => r >= ROWS - h));
  const walls = carveMaze(inside);
  const open: [number, number][] = [];
  walls.forEach((row, r) => row.forEach((w, c) => !w && open.push([r, c])));
  const count = Math.min(8, Math.max(3, Math.round(cols / 7)));
  const robots: Robot[] = [];
  const taken = new Set<string>();
  while (robots.length < count && taken.size < open.length) {
    const [r, c] = pick(open);
    if (taken.has(key(r, c))) continue;
    taken.add(key(r, c));
    robots.push({ r, c, dir: pick(DIRS), trail: [] });
  }
  return { cols, shape: heights.join(), inside, walls, robots, bumps: [] };
}

const isOpen = (w: World, r: number, c: number) => w.walls[r]?.[c] === false;

/**
 * Where a robot wants to go. At a junction it usually heads for the nearest
 * other robot (so they keep running into each other); otherwise it keeps going
 * or turns at random, and turns back at dead ends.
 */
function chooseDir(w: World, robot: Robot): Dir {
  const options = DIRS.filter(([dr, dc]) => isOpen(w, robot.r + dr, robot.c + dc));
  const forward = options.filter(([dr, dc]) => !(dr === -robot.dir[0] && dc === -robot.dir[1]));
  if (forward.length === 0) return options[0] ?? robot.dir;
  if (forward.length > 1 && Math.random() < CHASE_CHANCE) {
    const others = w.robots.filter((o) => o !== robot);
    const distance = (r: number, c: number) => Math.min(...others.map((o) => Math.abs(o.r - r) + Math.abs(o.c - c)));
    return forward.reduce((best, d) =>
      distance(robot.r + d[0], robot.c + d[1]) < distance(robot.r + best[0], robot.c + best[1]) ? d : best,
    );
  }
  const straight = forward.find(([dr, dc]) => dr === robot.dir[0] && dc === robot.dir[1]);
  return straight && Math.random() < 0.65 ? straight : pick(forward);
}

/** One step for every robot. Robots heading into the same square (or into each other) bounce back. */
function step(w: World): World {
  const plans = w.robots.map((robot) => {
    const dir = chooseDir(w, robot);
    return { robot, dir, to: key(robot.r + dir[0], robot.c + dir[1]), from: key(robot.r, robot.c) };
  });
  const bumps = w.bumps.map((b) => ({ ...b, ttl: b.ttl - 1 })).filter((b) => b.ttl > 0);

  // Head-on: two robots aiming at the same square, or swapping squares.
  const blocked = plans.map((plan, i) =>
    plans.some((other, j) => j !== i && (other.to === plan.to || (other.to === plan.from && other.from === plan.to))),
  );
  // A robot that stays put blocks its square too; repeat until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    const occupied = new Set(plans.filter((_, i) => blocked[i]).map((p) => p.from));
    plans.forEach((plan, i) => {
      if (!blocked[i] && occupied.has(plan.to)) {
        blocked[i] = true;
        changed = true;
      }
    });
  }

  const robots = plans.map((plan, i) => {
    if (blocked[i]) {
      bumps.push({ key: plan.to, ttl: BUMP_TICKS });
      // Bounce: stay put and turn around.
      return { ...plan.robot, dir: [-plan.dir[0], -plan.dir[1]] as Dir };
    }
    const [r, c] = [plan.robot.r + plan.dir[0], plan.robot.c + plan.dir[1]];
    return { r, c, dir: plan.dir, trail: [plan.from, ...plan.robot.trail].slice(0, TRAIL) };
  });
  return { ...w, robots, bumps };
}

export function MazeFooter() {
  const ref = useRef<HTMLDivElement>(null);
  // The random parts of the skyline, kept per width so re-measuring doesn't reshuffle them.
  const ridge = useRef<{ cols: number; heights: number[]; rough: number[] } | null>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [cellPx, setCellPx] = useState(CELL_PX);

  // Fit the band to the page: re-measure when the window or the page content
  // changes size, and carve a new labyrinth only if the skyline changed.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        let cols = Math.max(9, Math.floor(box.width / CELL_PX));
        if (cols % 2 === 0) cols--;
        const cell = box.width / cols;
        if (ridge.current?.cols !== cols) {
          ridge.current = { cols, heights: makeRidge(cols), rough: Array.from({ length: cols }, () => Math.floor(Math.random() * 3)) };
        }
        const { heights: peaks, rough } = ridge.current;
        const baseTop = box.top + scrollY + PEAK_ROWS * cell;
        const room = ceilings(cols, box.left, cell, baseTop);
        // Where a card limits a peak, rough up its top (0–2 rows) so it doesn't end in a flat roof.
        const limited = peaks.map((h, c) => (h > room[c]! ? Math.max(0, room[c]! - rough[c]!) : h));
        const heights = alignToGrid(smoothSlopes(limited)).map((h) => BASE_ROWS + h);
        setCellPx(cell);
        setWorld((w) => (w?.cols === cols && w.shape === heights.join() ? w : createWorld(cols, heights)));
      });
    };
    // Size changes of the band or the page...
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(document.body);
    // ...and any change to the page content. On short pages (the game screens)
    // the page always fills the window, so a bigger card appearing (countdown →
    // question) doesn't change any size the ResizeObserver sees.
    // Watch the whole page (each page has its own <main>), but not the maze itself.
    const footer = el.closest("footer");
    const mutations = new MutationObserver((records) => {
      if (records.some((r) => !footer?.contains(r.target))) measure();
    });
    mutations.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", measure);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setWorld((w) => (w ? step(w) : w)), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const robotAt = new Map(world?.robots.map((robot, i) => [key(robot.r, robot.c), i]));
  const trailAt = new Map(world?.robots.flatMap((robot, i) => robot.trail.map((k) => [k, i] as const)));
  const bumpAt = new Set(world?.bumps.map((b) => b.key));

  return (
    // The base of the band starts 6rem below the content; the mountains reach up
    // from there into the empty margins (negative margin), behind nothing clickable.
    <footer
      aria-hidden
      className="pointer-events-none w-full"
      style={{ marginTop: `calc(6rem - ${PEAK_ROWS * cellPx}px)` }}
    >
      <div ref={ref}>
        {world ? (
          <div className="grid" style={{ gridTemplateColumns: `repeat(${world.cols}, minmax(0, 1fr))` }}>
            {world.walls.flatMap((row, r) =>
              row.map((wall, c) => {
                const k = key(r, c);
                if (!world.inside[r]![c]) return <div key={k} className="aspect-square" />;
                const robot = robotAt.get(k);
                const trail = trailAt.get(k);
                return (
                  <div key={k} className="aspect-square bg-background-deep p-0.5">
                    <div
                      className={`grid size-full place-items-center rounded-sm text-xs transition-colors duration-200 ${
                        wall ? "bg-steel" : bumpAt.has(k) ? "animate-pulse bg-[#d9a521]/70" : "bg-maze-path"
                      }`}
                      // The trail tints the road in its robot's colour.
                      style={
                        trail !== undefined && !wall && !bumpAt.has(k)
                          ? { backgroundImage: `linear-gradient(${COLORS[trail % COLORS.length]}66, ${COLORS[trail % COLORS.length]}66)` }
                          : undefined
                      }
                    >
                      {robot !== undefined ? (
                        <span
                          className="size-[80%] rounded-full shadow-sm ring-2 ring-cream"
                          style={{ backgroundColor: COLORS[robot % COLORS.length] }}
                        />
                      ) : null}
                    </div>
                  </div>
                );
              }),
            )}
          </div>
        ) : (
          // Same space before the first measurement, so the page doesn't jump.
          <div style={{ height: `${ROWS * CELL_PX}px` }} />
        )}
      </div>
    </footer>
  );
}
