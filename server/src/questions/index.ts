import type { Difficulty, Language, Mode, PublicQuestion } from "../../../shared/types.js";
import { QUESTION_BANK } from "./bank.js";
import { algorithmTrace } from "./modules/algorithmTrace.js";
import { classicRace } from "./modules/classicRace.js";
import { logicPuzzle } from "./modules/logicPuzzle.js";
import { numericPuzzle } from "./modules/numeric.js";
import { outputPrediction } from "./modules/outputPrediction.js";
import { reverseEngineering } from "./modules/reverseEngineering.js";
import { robotMaze } from "./modules/robotMaze.js";
import { swapSort } from "./modules/swapSort.js";
import { shuffle } from "./shuffle.js";
import type { ModeModule, QuestionDef, QuestionVariant, RoundQuestion } from "./types.js";

export type { RoundQuestion } from "./types.js";

// Modes without a module are simply never picked.
const MODULES: Partial<Record<Mode, ModeModule>> = {
  numeric_puzzle: numericPuzzle,
  output_prediction: outputPrediction,
  algorithm_trace: algorithmTrace,
  classic_race: classicRace,
  robot_maze: robotMaze,
  swap_sort: swapSort,
  logic_puzzle: logicPuzzle,
  reverse_engineering: reverseEngineering,
};

export function getModule(mode: Mode): ModeModule {
  const mod = MODULES[mode];
  if (!mod) throw new Error(`No module for mode ${mode}`);
  return mod;
}

export function variantFor(def: QuestionDef, language: Language): QuestionVariant | undefined {
  return def.variants[language] ?? def.variants.any;
}

export function toPublic(q: RoundQuestion): PublicQuestion {
  return {
    id: q.def.id,
    mode: q.def.mode,
    title: q.def.title,
    prompt: q.def.prompt,
    ...(q.variant.code !== undefined && { code: q.variant.code }),
    input: getModule(q.def.mode).input(q),
  };
}

/**
 * Picks up to `count` questions matching the room settings, alternating between
 * modes so consecutive rounds feel different.
 */
export function pickQuestions(
  opts: { language: Language; difficulty: Difficulty; modes: Mode[]; count: number },
  random: () => number = Math.random,
  bank: QuestionDef[] = QUESTION_BANK,
): RoundQuestion[] {
  const byMode = new Map<Mode, RoundQuestion[]>();
  for (const def of bank) {
    const variant = variantFor(def, opts.language);
    if (!variant || def.difficulty !== opts.difficulty) continue;
    if (!opts.modes.includes(def.mode) || !MODULES[def.mode]) continue;
    byMode.set(def.mode, [...(byMode.get(def.mode) ?? []), { def, language: opts.language, variant }]);
  }
  const queues = shuffle([...byMode.values()].map((qs) => shuffle(qs, random)), random);

  const picked: RoundQuestion[] = [];
  while (picked.length < opts.count && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (next && picked.length < opts.count) picked.push(next);
    }
  }
  return picked.map((q) => getModule(q.def.mode).prepare?.(q, random) ?? q);
}
