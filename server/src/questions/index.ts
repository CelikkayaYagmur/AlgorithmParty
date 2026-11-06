import type { Difficulty, Language, Mode, PublicQuestion } from "../../../shared/types.js";
import { QUESTION_BANK } from "./bank.js";
import { numericPuzzle } from "./modules/numeric.js";
import type { ModeModule, QuestionDef, QuestionVariant } from "./types.js";

// Modes without a module yet are simply never picked.
const MODULES: Partial<Record<Mode, ModeModule>> = {
  numeric_puzzle: numericPuzzle,
};

export function getModule(mode: Mode): ModeModule {
  const mod = MODULES[mode];
  if (!mod) throw new Error(`No module for mode ${mode}`);
  return mod;
}

/** A question resolved for one room's language. */
export interface RoundQuestion {
  def: QuestionDef;
  variant: QuestionVariant;
}

export function variantFor(def: QuestionDef, language: Language): QuestionVariant | undefined {
  return def.variants[language] ?? def.variants.any;
}

export function toPublic({ def, variant }: RoundQuestion): PublicQuestion {
  return {
    id: def.id,
    mode: def.mode,
    title: def.title,
    prompt: def.prompt,
    ...(variant.code !== undefined && { code: variant.code }),
    input: getModule(def.mode).input,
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
    byMode.set(def.mode, [...(byMode.get(def.mode) ?? []), { def, variant }]);
  }
  const queues = shuffle([...byMode.values()].map((qs) => shuffle(qs, random)), random);

  const picked: RoundQuestion[] = [];
  while (picked.length < opts.count && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (next && picked.length < opts.count) picked.push(next);
    }
  }
  return picked;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
