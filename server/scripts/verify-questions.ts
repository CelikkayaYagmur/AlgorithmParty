// Runs every code question's reference solution (and untouched starter) in the
// real sandbox. Needs Docker and the sandbox image: npm run sandbox:build
import { LANGUAGES } from "../../shared/types.js";
import { CODE_BANK } from "../src/questions/codeBank.js";
import { REVERSE_BANK } from "../src/questions/reverseBank.js";
import { CODE_TIME_LIMIT_MS } from "../src/questions/modules/classicRace.js";
import { runInSandbox } from "../src/judge/sandbox.js";

let failures = 0;
for (const q of [...CODE_BANK, ...REVERSE_BANK]) {
  for (const language of LANGUAGES) {
    const variant = q.variants[language]!;
    const tests = q.tests!;
    const start = Date.now();
    const solution = await runInSandbox({ language, code: variant.answer, tests, timeLimitMs: CODE_TIME_LIMIT_MS });
    const starter = await runInSandbox({ language, code: variant.code!, tests, timeLimitMs: CODE_TIME_LIMIT_MS });
    const ok = solution.status === "passed" && starter.status === "failed";
    if (!ok) failures++;
    console.log(
      `${ok ? "✓" : "✗"} ${q.id.padEnd(22)} ${language.padEnd(6)} solution ${solution.passed}/${solution.total}` +
        `  starter ${starter.status === "compile_error" ? "doesn't compile" : `${starter.passed}/${starter.total}`}` +
        `  (${Date.now() - start} ms)`,
    );
    if (solution.status !== "passed") console.log(JSON.stringify(solution, null, 1).slice(0, 1500));
  }
}
console.log(failures ? `\n${failures} problem(s)` : "\nAll code questions verified.");
process.exit(failures ? 1 : 0);
