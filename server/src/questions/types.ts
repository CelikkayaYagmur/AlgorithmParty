import type { AnswerInput, Difficulty, Language, Mode } from "../../../shared/types.js";
import type { TestCase } from "../judge/types.js";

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
  /** Code rounds: language-independent test cases (stdin → stdout). */
  tests?: TestCase[];
}

export interface QuestionVariant {
  /** The snippet to read (Output Prediction) or the starter template (code rounds). */
  code?: string;
  /**
   * The correct answer as text. For "algorithm_trace" it is the items in the
   * right order, separated by ", " (e.g. "1, 4, 2, 5, 8"). For code rounds it
   * is a reference solution, which must pass every test.
   */
  answer: string;
  /**
   * "output_prediction" / "logic_puzzle": the choices, including the answer.
   * "robot_maze": the grid rows. "swap_sort": the starting cards.
   */
  options?: string[];
}

/** A question resolved for one match: the room's language variant plus per-match shuffles. */
export interface RoundQuestion {
  def: QuestionDef;
  /** The room's language. */
  language: Language;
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
  /** The correct answer as shown on the reveal screen. */
  displayAnswer(q: RoundQuestion): string;
  /** Extra points for a correct answer, e.g. for using the fewest moves. */
  bonus?(answer: string, q: RoundQuestion): number;
  /** How a player's (parsed) answer reads on the reveal screen; defaults to the answer itself. */
  describe?(answer: string, q: RoundQuestion): string;
}
