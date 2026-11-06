"use client";

import { useEffect, useState } from "react";
import type { MazeCommand } from "@shared/types";
import { Button } from "@/components/ui";
import type { AnswerProps } from "./index";

const ARROWS: { dir: MazeCommand["dir"]; label: string; area: string }[] = [
  { dir: "U", label: "↑", area: "[grid-area:up]" },
  { dir: "L", label: "←", area: "[grid-area:left]" },
  { dir: "D", label: "↓", area: "[grid-area:down]" },
  { dir: "R", label: "→", area: "[grid-area:right]" },
];
const ARROW = { U: "↑", D: "↓", L: "←", R: "→" } as const;
const STEP = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] } as const;

/** Squares the robot passes through, and where it crashes (if it does). */
function trace(grid: string[], program: MazeCommand[]) {
  let r = grid.findIndex((row) => row.includes("S"));
  let c = grid[r]!.indexOf("S");
  const path = new Set<string>();
  for (const { dir, times } of program) {
    for (let i = 0; i < times; i++) {
      r += STEP[dir][0];
      c += STEP[dir][1];
      const cell = grid[r]?.[c];
      // Stops on the last square it reached safely.
      if (cell === undefined || cell === "#")
        return { path, crash: `${r},${c}`, end: `${r - STEP[dir][0]},${c - STEP[dir][1]}` };
      path.add(`${r},${c}`);
    }
  }
  return { path, crash: null, end: `${r},${c}` };
}

/** The player: a plain navy dot. */
function Dot({ escaped = false }: { escaped?: boolean }) {
  return (
    <span
      className={`block rounded-full bg-foreground shadow-md ring-2 ring-background transition-all duration-300 ${
        escaped ? "size-[45%] opacity-70" : "size-[70%]"
      }`}
    />
  );
}

/** The exit: a jagged black hole broken into the floor, with a few thin cracks. */
function EscapeHole({ children }: { children?: React.ReactNode }) {
  return (
    <span className="relative grid size-full place-items-center">
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full" aria-hidden>
        {/* Thin, branching cracks in the floor around the hole */}
        <g stroke="#3b3b3b" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.75">
          <path d="M31 9 L35 6 L38 6 M35 6 L36 2" />
          <path d="M33 30 L36 34 L39 35" />
          <path d="M7 31 L4 34 M5 33 L2 32" />
        </g>
        {/* The hole: an irregular opening, darkest in the middle */}
        <path
          d="M19 4 L24 7 L30 6 L33 12 L36 17 L33 22 L35 28 L29 32 L24 36 L18 33 L12 35 L8 29 L4 24 L7 18 L5 12 L11 8 Z"
          fill="#111"
        />
        <path d="M19 10 L25 12 L29 18 L27 25 L21 29 L14 27 L11 21 L13 14 Z" fill="#000" />
      </svg>
      <span className="relative grid size-full place-items-center">{children}</span>
    </span>
  );
}

/**
 * Tap arrows to add commands; tapping the same arrow again makes the move one
 * square longer. The planned path is drawn on the grid as you go.
 */
export function MazeAnswer({ question, disabled, onSubmit }: AnswerProps) {
  const grid = question.input.kind === "maze" ? question.input.grid : [];
  const [program, setProgram] = useState<MazeCommand[]>([]);
  const { path, crash, end } = trace(grid, program);
  const startRow = grid.findIndex((row) => row.includes("S"));
  const startKey = `${startRow},${grid[startRow]?.indexOf("S")}`;
  // Where to draw the dot: where the program ends.
  const robotAt = program.length === 0 ? startKey : end;
  // A tap towards a wall or edge is refused (briefly shown), so the plan never crashes.
  const [blocked, setBlocked] = useState<MazeCommand["dir"] | null>(null);
  useEffect(() => {
    if (!blocked) return;
    const id = setTimeout(() => setBlocked(null), 1200);
    return () => clearTimeout(id);
  }, [blocked]);

  function add(dir: MazeCommand["dir"]) {
    const [r, c] = (robotAt ?? startKey).split(",").map(Number) as [number, number];
    const next = grid[r + STEP[dir][0]]?.[c + STEP[dir][1]];
    if (next === undefined || next === "#") {
      setBlocked(dir);
      return;
    }
    setBlocked(null);
    setProgram((p) => {
      const last = p[p.length - 1];
      if (last?.dir === dir && last.times < 9) return [...p.slice(0, -1), { dir, times: last.times + 1 }];
      return [...p, { dir, times: 1 }];
    });
  }
  function undo() {
    setProgram((p) => {
      const last = p[p.length - 1];
      if (!last) return p;
      return last.times > 1 ? [...p.slice(0, -1), { ...last, times: last.times - 1 }] : p.slice(0, -1);
    });
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div
        className={`grid aspect-square w-full gap-1 rounded-xl bg-background p-2 ${
          (grid[0]?.length ?? 0) > 8 ? "max-w-sm" : "max-w-xs"
        }`}
        style={{ gridTemplateColumns: `repeat(${grid[0]?.length ?? 1}, minmax(0, 1fr))` }}
        aria-label="Maze"
      >
        {grid.flatMap((row, r) =>
          [...row].map((cell, c) => {
            const key = `${r},${c}`;
            const wall = cell === "#";
            const onPath = path.has(key);
            return (
              <div
                key={key}
                className={`grid aspect-square place-items-center rounded-md text-sm sm:text-base ${
                  cell === "G" ? "relative z-10" : ""
                } ${
                  key === crash
                    ? "bg-surface ring-2 ring-inset ring-danger"
                    : wall
                      ? "bg-maze-wall"
                      : onPath
                        ? "bg-maze-trail"
                        : "bg-surface"
                }`}
              >
                {cell === "G" ? (
                  <EscapeHole>{key === robotAt && <Dot escaped />}</EscapeHole>
                ) : key === robotAt ? (
                  <Dot />
                ) : cell === "S" ? (
                  <span className="text-[10px] text-muted sm:text-xs">start</span>
                ) : null}
              </div>
            );
          }),
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3">
        <div className="grid w-40 grid-cols-3 gap-1.5 [grid-template-areas:'._up_.''left_down_right']">
          {ARROWS.map(({ dir, label, area }) => (
            <button
              key={dir}
              type="button"
              disabled={disabled}
              onClick={() => add(dir)}
              aria-label={`Move ${label}`}
              className={`${area} rounded-lg border bg-surface py-2 text-xl font-bold transition hover:border-accent disabled:opacity-50 ${
                blocked === dir ? "animate-[shake_0.3s] border-danger text-danger" : "border-line"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-line p-2">
          {program.length === 0 ? (
            <span className="px-1 text-sm text-muted">Tap the arrows to guide the dot</span>
          ) : (
            program.map((cmd, i) => (
              <span key={i} className="rounded-md bg-accent px-2 py-1 font-mono text-sm font-bold text-accent-fg">
                {ARROW[cmd.dir]}
                {cmd.times}
              </span>
            ))
          )}
        </div>
        <p className="text-sm text-muted">
          {program.length} {program.length === 1 ? "command" : "commands"}
          {blocked ? (
            <span role="status" className="ml-2 text-danger">
              Can&rsquo;t go that way: wall ahead
            </span>
          ) : (
            crash && <span className="ml-2 text-danger">the dot hits a wall</span>
          )}
        </p>

        <div className="flex gap-2">
          <Button type="button" disabled={disabled || program.length === 0} onClick={() => onSubmit(program)} className="flex-1">
            Submit
          </Button>
          <Button type="button" variant="ghost" disabled={disabled || program.length === 0} onClick={undo}>
            Undo
          </Button>
          <Button type="button" variant="ghost" disabled={disabled || program.length === 0} onClick={() => setProgram([])}>
            Clear
          </Button>
        </div>
      </div>
    </div>
  );
}
