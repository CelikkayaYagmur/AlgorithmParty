import type { ModeModule, RoundQuestion } from "../types.js";

// "Swap Sort": sort a row of cards by swapping neighbours. The answer is the
// list of positions swapped (i swaps cards i and i+1). Sorting in the fewest
// possible swaps (= the number of out-of-order pairs) earns a bonus.
// Stored: options = the cards, answer = the minimum number of swaps.

export const SWAP_BONUS = 200;
const MAX_SWAPS = 200;

const cards = (q: RoundQuestion) => (q.variant.options ?? []).map(Number);
const parseSwaps = (answer: string) => (answer === "" ? [] : answer.split(",").map(Number));

export function inversions(values: number[]): number {
  let n = 0;
  for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) if (values[i]! > values[j]!) n++;
  return n;
}

export function applySwaps(values: number[], swaps: number[]): number[] {
  const a = [...values];
  for (const i of swaps) [a[i], a[i + 1]] = [a[i + 1]!, a[i]!];
  return a;
}

const isSorted = (a: number[]) => a.every((v, i) => i === 0 || a[i - 1]! <= v);

export const swapSort: ModeModule = {
  mode: "swap_sort",

  input: (q) => ({ kind: "swaps", cards: cards(q) }),

  parseAnswer(raw, q) {
    const last = cards(q).length - 2;
    if (!Array.isArray(raw) || raw.length > MAX_SWAPS) return null;
    if (!raw.every((i) => Number.isInteger(i) && i >= 0 && i <= last)) return null;
    return raw.join(",");
  },

  isCorrect: (answer, q) => isSorted(applySwaps(cards(q), parseSwaps(answer))),

  bonus: (answer, q) => (parseSwaps(answer).length === Number(q.variant.answer) ? SWAP_BONUS : 0),

  describe(answer, q) {
    const n = parseSwaps(answer).length;
    const sorted = isSorted(applySwaps(cards(q), parseSwaps(answer)));
    if (!sorted) return `not sorted (${n} swaps)`;
    return `${n} ${n === 1 ? "swap" : "swaps"}${n === Number(q.variant.answer) ? ", bonus" : ""}`;
  },

  displayAnswer: (q) => `${q.variant.answer} swaps (the minimum)`,
};
