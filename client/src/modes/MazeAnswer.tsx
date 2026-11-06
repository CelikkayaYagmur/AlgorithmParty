"use client";

import { useState } from "react";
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
      if (cell === undefined || cell === "#") return { path, crash: `${r},${c}`, end: null };
      path.add(`${r},${c}`);
    }
  }
  return { path, crash: null, end: `${r},${c}` };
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
  // Where to draw the robot: where the program ends (nowhere if it crashed).
  const robotAt = crash ? null : program.length === 0 ? startKey : end;

  function add(dir: MazeCommand["dir"]) {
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
        className="grid aspect-square w-full max-w-xs gap-1 rounded-xl bg-background p-2"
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
                  key === crash
                    ? "bg-steel"
                    : wall
                      ? "bg-navy"
                      : onPath
                        ? "bg-steel/50"
                        : "bg-surface"
                }`}
              >
                {key === robotAt ? "🤖" : key === crash ? "💥" : cell === "G" ? "🏁" : cell === "S" ? (
                  <span className="text-xs text-muted">start</span>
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
              className={`${area} rounded-lg border border-line bg-surface py-2 text-xl font-bold transition hover:border-accent disabled:opacity-50`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-line p-2">
          {program.length === 0 ? (
            <span className="px-1 text-sm text-muted">Tap the arrows to program the robot</span>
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
          {crash && <span className="ml-2 text-danger">💥 the robot crashes</span>}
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
