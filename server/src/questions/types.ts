import type { AnswerInput, Difficulty, Language, Mode } from "../../../shared/types.js";

/**
 * A question as stored (mirrors the design doc's `questions` + `question_variants`
 * tables, so the Week 3 seed script can load these straight into PostgreSQL).
 */
export interface QuestionDef {
  id: string;
  mode: Mode;
  difficulty: Difficulty;
  title: string;
  prompt: string;
  /** Shown after the round: the "aha!" behind the answer. */
  explanation: string;
  /**
   * The language-specific part. "any" is used by language-independent questions
   * (number puzzles). A question with neither the room's language nor "any" is
   * left out of that room's pool.
   */
  variants: Partial<Record<Language | "any", QuestionVariant>>;
}

export interface QuestionVariant {
  code?: string;
  /**
   * The correct answer as text. For "algorithm_trace" it is the items in the
   * right order, separated by ", " (e.g. "1, 4, 2, 5, 8").
   */
  answer: string;
  /** "output_prediction": the choices, including the answer. */
  options?: string[];
}

/** A question resolved for one match: the room's language variant plus per-match shuffles. */
export interface RoundQuestion {
  def: QuestionDef;
  variant: QuestionVariant;
  /** Options or items in the order this match shows them. */
  shuffled?: string[];
}

/** Everything that differs between question types. Adding a type = adding a module. */
export interface ModeModule {
  mode: Mode;
  /** Per-match setup, e.g. shuffling choices. */
  prepare?(q: RoundQuestion, random: () => number): RoundQuestion;
  input(q: RoundQuestion): AnswerInput;
  /** Validates untrusted client input; returns a normalized display form, or null if invalid. */
  parseAnswer(raw: unknown, q: RoundQuestion): string | null;
  isCorrect(answer: string, q: RoundQuestion): boolean;
  /** The correct answer as shown on the reveal screen (same form as parseAnswer's output). */
  displayAnswer(q: RoundQuestion): string;
}
