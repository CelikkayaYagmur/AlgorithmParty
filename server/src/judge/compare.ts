import type { TestFeedback } from "../../../shared/types.js";
import type { JudgeOutcome, TestCase } from "./types.js";

/** One test run as reported by the sandbox runner. */
export interface SandboxRun {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timeMs: number;
  timedOut: boolean;
}

const SHOWN_CHARS = 500;

/** Trailing spaces on each line and trailing blank lines don't matter. */
export function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trimEnd();
}

const clip = (s: string) => (s.length > SHOWN_CHARS ? `${s.slice(0, SHOWN_CHARS)}…` : s);

function errorText(run: SandboxRun): string | undefined {
  if (run.timedOut) return "Time limit exceeded";
  if (run.exitCode === -9 || run.exitCode === 137) return "Killed (memory limit?)";
  if (run.exitCode !== 0) {
    const lastLines = run.stderr.trim().split("\n").slice(-4).join("\n");
    return `Runtime error (exit code ${run.exitCode})${lastLines ? `\n${lastLines}` : ""}`;
  }
  return undefined;
}

/** Compares sandbox output with the expected answers. Runs outside the sandbox. */
export function grade(tests: TestCase[], runs: SandboxRun[]): JudgeOutcome {
  const feedback: TestFeedback[] = tests.map((test, i) => {
    const run = runs[i];
    if (!run) return { hidden: test.hidden, passed: false, timedOut: false, error: "Skipped after a time-out" };
    const error = errorText(run);
    const passed = !error && normalizeOutput(run.stdout) === normalizeOutput(test.expected);
    return {
      hidden: test.hidden,
      passed,
      timedOut: run.timedOut,
      ...(!test.hidden && {
        input: clip(test.input),
        expected: clip(normalizeOutput(test.expected)),
        actual: clip(normalizeOutput(run.stdout)),
      }),
      ...(error !== undefined && { error: test.hidden ? error.split("\n")[0]! : clip(error) }),
    };
  });
  const passed = feedback.filter((t) => t.passed).length;
  return {
    status: passed === tests.length ? "passed" : "failed",
    passed,
    total: tests.length,
    tests: feedback,
  };
}
