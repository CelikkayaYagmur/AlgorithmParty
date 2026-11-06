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
  answer: string;
}

/** Everything that differs between question types. Adding a type = adding a module. */
export interface ModeModule {
  mode: Mode;
  input: AnswerInput;
  /** Validates untrusted client input; returns a normalized display form, or null if invalid. */
  parseAnswer(raw: unknown): string | null;
  isCorrect(answer: string, expected: string): boolean;
}
