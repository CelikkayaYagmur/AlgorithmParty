import type { ModeModule } from "../types.js";

const NUMBER = /^-?\d+(\.\d+)?$/;

// "Number Puzzle": a single number, solved in your head.
export const numericPuzzle: ModeModule = {
  mode: "numeric_puzzle",

  input: () => ({ kind: "number" }),

  parseAnswer(raw) {
    if (typeof raw !== "string" && typeof raw !== "number") return null;
    // Accept "5,050", "5 050" and "5_050".
    const text = String(raw).trim().replace(/[\s,_]/g, "");
    if (text.length === 0 || text.length > 30 || !NUMBER.test(text)) return null;
    return String(Number(text));
  },

  isCorrect: (answer, q) => Number(answer) === Number(q.variant.answer),

  displayAnswer: (q) => q.variant.answer,
};
