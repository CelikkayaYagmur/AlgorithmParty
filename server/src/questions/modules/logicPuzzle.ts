import type { ModeModule } from "../types.js";
import { numericPuzzle } from "./numeric.js";
import { outputPrediction } from "./outputPrediction.js";

// "Logic Puzzle": classic riddles (river crossing, balance scale, …). Answered
// with a choice when the question has options, otherwise with a number.

const pick = (q: Parameters<ModeModule["input"]>[0]) =>
  q.variant.options?.length ? outputPrediction : numericPuzzle;

export const logicPuzzle: ModeModule = {
  mode: "logic_puzzle",
  prepare: (q, random) => (q.variant.options?.length ? outputPrediction.prepare!(q, random) : q),
  input: (q) => pick(q).input(q),
  parseAnswer: (raw, q) => pick(q).parseAnswer(raw, q),
  isCorrect: (answer, q) => pick(q).isCorrect(answer, q),
  displayAnswer: (q) => q.variant.answer,
};
