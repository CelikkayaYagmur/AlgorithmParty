import type { ModeModule } from "../types.js";

// Classic Race: write a program that passes every test; first to pass wins.
// Answers are judged asynchronously (queue + sandbox) by Match.submitCode /
// applyJudgement, so this module only describes the question to players.

/** Per test case. */
export const CODE_TIME_LIMIT_MS = 2000;
/** Code rounds get at least this long, whatever the room's round time. */
export const MIN_CODE_ROUND_MS = 180_000;
export const MAX_CODE_LENGTH = 20_000;

export const classicRace: ModeModule = {
  mode: "classic_race",

  input: (q) => ({
    kind: "code",
    language: q.language,
    starter: q.variant.code ?? "",
    // Visible tests double as the examples in the problem statement.
    examples: (q.def.tests ?? []).filter((t) => !t.hidden).map(({ input, expected }) => ({ input, expected })),
  }),

  parseAnswer: () => null,
  isCorrect: () => false,

  /** The reference solution, shown after the round. */
  displayAnswer: (q) => q.variant.answer,
};
