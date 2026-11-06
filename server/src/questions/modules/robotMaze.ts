import type { MazeCommand } from "../../../../shared/types.js";
import type { ModeModule, RoundQuestion } from "../types.js";

// "Robot Maze": program a robot with arrow commands to reach the flag. Each
// command moves 1–9 squares in one direction; walls and edges crash it, and it
// must stop exactly on the flag. Using the fewest commands earns a bonus.
// Stored: options = grid rows, answer = a shortest program like "→3 ↓2".

export const MAZE_BONUS = 200;
const MAX_COMMANDS = 40;
const ARROW: Record<MazeCommand["dir"], string> = { U: "↑", D: "↓", L: "←", R: "→" };
const DIR_OF = Object.fromEntries(Object.entries(ARROW).map(([d, a]) => [a, d])) as Record<string, MazeCommand["dir"]>;
const STEP: Record<MazeCommand["dir"], [number, number]> = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };

const grid = (q: RoundQuestion) => q.variant.options ?? [];

export function formatProgram(program: MazeCommand[]): string {
  return program.map((c) => `${ARROW[c.dir]}${c.times}`).join(" ");
}

function parseProgram(text: string): MazeCommand[] {
  return text.split(" ").filter(Boolean).map((t) => ({ dir: DIR_OF[t[0]!]!, times: Number(t.slice(1)) }));
}

/** True if the program ends exactly on the goal without hitting a wall or edge. */
export function reachesGoal(rows: string[], program: MazeCommand[]): boolean {
  let r = rows.findIndex((row) => row.includes("S"));
  let c = rows[r]?.indexOf("S") ?? -1;
  if (r < 0) return false;
  for (const { dir, times } of program) {
    const [dr, dc] = STEP[dir];
    for (let i = 0; i < times; i++) {
      r += dr;
      c += dc;
      const cell = rows[r]?.[c];
      if (cell === undefined || cell === "#") return false;
    }
  }
  return rows[r]![c] === "G";
}

export const robotMaze: ModeModule = {
  mode: "robot_maze",

  input: (q) => ({ kind: "maze", grid: grid(q) }),

  parseAnswer(raw) {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_COMMANDS) return null;
    const program: MazeCommand[] = [];
    for (const cmd of raw) {
      if (typeof cmd !== "object" || cmd === null) return null;
      const { dir, times } = cmd as Record<string, unknown>;
      if (dir !== "U" && dir !== "D" && dir !== "L" && dir !== "R") return null;
      if (!Number.isInteger(times) || (times as number) < 1 || (times as number) > 9) return null;
      program.push({ dir, times: times as number });
    }
    return formatProgram(program);
  },

  isCorrect: (answer, q) => reachesGoal(grid(q), parseProgram(answer)),

  bonus: (answer, q) =>
    parseProgram(answer).length <= parseProgram(q.variant.answer).length ? MAZE_BONUS : 0,

  describe(answer, q) {
    const n = parseProgram(answer).length;
    const best = n <= parseProgram(q.variant.answer).length && reachesGoal(grid(q), parseProgram(answer));
    return `${answer} (${n} ${n === 1 ? "command" : "commands"}${best ? ", bonus" : ""})`;
  },

  displayAnswer: (q) => `${q.variant.answer} (${parseProgram(q.variant.answer).length} commands)`,
};
