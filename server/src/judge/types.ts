import type { JudgeFeedback, Language } from "../../../shared/types.js";

export interface TestCase {
  input: string;
  expected: string;
  /** Hidden tests aren't shown to players, before or after they run. */
  hidden: boolean;
}

export interface JudgeRequest {
  language: Language;
  code: string;
  tests: TestCase[];
  /** Per test case. */
  timeLimitMs: number;
}

/** The judge's verdict; the game adds round, attempt and points to make a JudgeFeedback. */
export type JudgeOutcome = Pick<JudgeFeedback, "status" | "passed" | "total" | "tests" | "compileError">;

/** Anything that can judge a submission: the BullMQ queue in production, a fake in tests. */
export type Judge = (request: JudgeRequest) => Promise<JudgeOutcome>;
