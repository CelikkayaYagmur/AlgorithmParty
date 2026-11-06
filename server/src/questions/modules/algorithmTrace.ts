import { shuffle } from "../shuffle.js";
import type { ModeModule, RoundQuestion } from "../types.js";

// "Algorithm Trace": put items in the order an algorithm produces them
// ("the array after bubble sort's first pass", "BFS visiting order").
// The stored answer is the items in the right order, joined by ", ".

const SEPARATOR = " → ";
const correctOrder = (q: RoundQuestion) => q.variant.answer.split(", ");

export const algorithmTrace: ModeModule = {
  mode: "algorithm_trace",

  prepare(q, random) {
    const items = correctOrder(q);
    // Never start in the solved order.
    let shuffled = shuffle(items, random);
    for (let i = 0; i < 10 && shuffled.join() === items.join(); i++) shuffled = shuffle(items, random);
    return { ...q, shuffled };
  },

  input: (q) => ({ kind: "order", items: q.shuffled ?? correctOrder(q) }),

  // Must use every item exactly once.
  parseAnswer(raw, q) {
    const items = correctOrder(q);
    if (!Array.isArray(raw) || raw.length !== items.length) return null;
    if (!raw.every((x) => typeof x === "string")) return null;
    if ([...raw].sort().join("\u0000") !== [...items].sort().join("\u0000")) return null;
    return raw.join(SEPARATOR);
  },

  isCorrect: (answer, q) => answer === correctOrder(q).join(SEPARATOR),

  displayAnswer: (q) => correctOrder(q).join(SEPARATOR),
};
