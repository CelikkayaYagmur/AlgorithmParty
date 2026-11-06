import { shuffle } from "../shuffle.js";
import type { ModeModule } from "../types.js";

// "Output Prediction": a short snippet, "what does it print?", multiple choice.
export const outputPrediction: ModeModule = {
  mode: "output_prediction",

  prepare: (q, random) => ({ ...q, shuffled: shuffle(q.variant.options ?? [], random) }),

  input: (q) => ({ kind: "choice", options: q.shuffled ?? q.variant.options ?? [] }),

  // Must be exactly one of the offered options.
  parseAnswer: (raw, q) =>
    typeof raw === "string" && (q.variant.options ?? []).includes(raw) ? raw : null,

  isCorrect: (answer, q) => answer === q.variant.answer,

  displayAnswer: (q) => q.variant.answer,
};
