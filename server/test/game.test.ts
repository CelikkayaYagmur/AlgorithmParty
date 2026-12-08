import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Result, RoomState } from "../../shared/types.js";
import { pointsFor } from "../src/game.js";
import type { JudgeOutcome } from "../src/judge/types.js";
import { QUESTION_BANK } from "../src/questions/bank.js";
import { getModule, pickQuestions } from "../src/questions/index.js";
import { algorithmTrace } from "../src/questions/modules/algorithmTrace.js";
import { numericPuzzle } from "../src/questions/modules/numeric.js";
import { outputPrediction } from "../src/questions/modules/outputPrediction.js";
import { logicPuzzle } from "../src/questions/modules/logicPuzzle.js";
import { MAZE_BONUS, robotMaze } from "../src/questions/modules/robotMaze.js";
import { SWAP_BONUS, applySwaps, inversions, swapSort } from "../src/questions/modules/swapSort.js";
import type { QuestionDef, RoundQuestion } from "../src/questions/types.js";
import { RoomManager, type RoomManagerOptions } from "../src/rooms.js";
import { DIFFICULTIES, LANGUAGES, MODES, isCodeMode } from "../../shared/types.js";

const TIMING = { countdownMs: 3_000, revealMs: 5_000 };
const ROUND_MS = 10_000;

function ok<T>(res: Result<T>): T {
  assert.ok(res.ok, `expected ok, got: ${!res.ok && res.error}`);
  return res.data;
}
function err<T>(res: Result<T>, includes: string) {
  assert.ok(!res.ok, "expected an error");
  assert.match(res.error, new RegExp(includes, "i"));
}
const answerOf = (state: RoomState) =>
  QUESTION_BANK.find((q) => q.id === state.game!.question!.id)!.variants.any!.answer;

/** Deterministic "random" for repeatable shuffles. */
function seeded(seed = 42) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

const byId = (id: string) => QUESTION_BANK.find((q) => q.id === id)!;
const round = (id: string, language: "python" | "cpp" = "python"): RoundQuestion => {
  const def = byId(id);
  const q = { def, language, variant: def.variants[language] ?? def.variants.any! };
  return getModule(def.mode).prepare?.(q, seeded()) ?? q;
};

/** Runs the clock until the match is over (for checking the recap). */
function finish(game: () => { phase: string }, clock: { advance(ms: number): void }) {
  for (let i = 0; i < 50 && game().phase !== "finished"; i++) clock.advance(10 * 60_000);
}

/** A room with a host and one guest, on a fake clock. Number puzzles only, so answers are easy to look up. */
function setup(settings: object = {}, opts: RoomManagerOptions = {}) {
  let now = 1_000_000;
  const rooms = new RoomManager({ now: () => now, timing: TIMING, roundMsOverride: ROUND_MS, ...opts });
  settings = { roundCount: 3, modes: ["numeric_puzzle"], ...settings };
  const host = ok(rooms.createRoom("Host", settings)).session;
  const guest = ok(rooms.joinRoom(host.code, "Guest")).session;
  const state = () => rooms.getState(host.code)!;
  const game = () => state().game!;
  const clock = {
    /** Moves time without the phase timer firing (as if it's about to). */
    skip(ms: number) {
      now += ms;
    },
    /** Moves time and fires the phase timer. */
    advance(ms: number) {
      now += ms;
      rooms.tick(host.code);
    },
  };
  return { rooms, host, guest, state, game, clock };
}

describe("scoring", () => {
  test("correct answers earn 500–1000 points by speed", () => {
    assert.equal(pointsFor(0, 10_000), 1000);
    assert.equal(pointsFor(5_000, 10_000), 750);
    assert.equal(pointsFor(10_000, 10_000), 500);
    assert.equal(pointsFor(99_000, 10_000), 500);
  });
});

describe("number puzzle module", () => {
  test("normalizes and validates answers", () => {
    const q = round("num-gauss");
    assert.deepEqual(numericPuzzle.input(q), { kind: "number" });
    assert.equal(numericPuzzle.parseAnswer("5,050", q), "5050");
    assert.equal(numericPuzzle.parseAnswer(" 5 050 ", q), "5050");
    assert.equal(numericPuzzle.parseAnswer(45, q), "45");
    assert.equal(numericPuzzle.parseAnswer("-3", q), "-3");
    assert.equal(numericPuzzle.parseAnswer("007", q), "7");
    for (const bad of ["", "abc", "1e9", "4 5x", null, {}, [1]]) {
      assert.equal(numericPuzzle.parseAnswer(bad, q), null, `should reject ${JSON.stringify(bad)}`);
    }
    assert.ok(numericPuzzle.isCorrect("5050", q));
    assert.ok(!numericPuzzle.isCorrect("5051", q));
  });
});

describe("output prediction module", () => {
  test("offers the language's options shuffled, accepts only an offered option", () => {
    const py = round("out-int-div", "python");
    const cpp = round("out-int-div", "cpp");
    assert.match(py.variant.code!, /print/);
    assert.match(cpp.variant.code!, /cout/);

    const input = outputPrediction.input(py);
    assert.equal(input.kind, "choice");
    assert.deepEqual([...(input as { options: string[] }).options].sort(), [...py.variant.options!].sort());

    assert.equal(outputPrediction.parseAnswer("3 2", py), "3 2");
    assert.equal(outputPrediction.parseAnswer("3.4 2", py), "3.4 2");
    assert.equal(outputPrediction.parseAnswer("something else", py), null);
    assert.equal(outputPrediction.parseAnswer(3, py), null);
    assert.ok(outputPrediction.isCorrect("3 2", py));
    assert.ok(!outputPrediction.isCorrect("3 3", py));
  });
});

describe("algorithm trace module", () => {
  test("items start shuffled; the answer must be a full permutation; order decides", () => {
    const q = round("trace-bfs");
    const input = algorithmTrace.input(q) as { kind: string; items: string[] };
    assert.equal(input.kind, "order");
    assert.notDeepEqual(input.items, ["A", "B", "D", "C", "E", "F"], "never starts solved");
    assert.deepEqual([...input.items].sort(), ["A", "B", "C", "D", "E", "F"]);

    const right = ["A", "B", "D", "C", "E", "F"];
    assert.equal(algorithmTrace.parseAnswer(right, q), "A → B → D → C → E → F");
    assert.ok(algorithmTrace.isCorrect(algorithmTrace.parseAnswer(right, q)!, q));
    const wrong = algorithmTrace.parseAnswer(["A", "B", "C", "D", "E", "F"], q)!;
    assert.ok(!algorithmTrace.isCorrect(wrong, q));
    assert.equal(algorithmTrace.displayAnswer(q), "A → B → D → C → E → F");

    for (const bad of [["A", "B"], ["A", "A", "D", "C", "E", "F"], ["A", "B", "D", "C", "E", "X"], "A,B", null]) {
      assert.equal(algorithmTrace.parseAnswer(bad, q), null, `should reject ${JSON.stringify(bad)}`);
    }
  });
});

describe("question bank", () => {
  test("every question is well-formed for its mode", () => {
    assert.equal(new Set(QUESTION_BANK.map((q) => q.id)).size, QUESTION_BANK.length, "ids are unique");
    for (const q of QUESTION_BANK) {
      assert.doesNotThrow(() => getModule(q.mode), q.id);
      if (q.mode === "output_prediction") {
        for (const lang of LANGUAGES) {
          const v = q.variants[lang];
          assert.ok(v?.code, `${q.id} has ${lang} code`);
          assert.equal(new Set(v.options).size, 4, `${q.id}/${lang} has 4 distinct options`);
          assert.ok(v.options!.includes(v.answer), `${q.id}/${lang} options include the answer`);
        }
      } else if (isCodeMode(q.mode)) {
        for (const lang of LANGUAGES) {
          const v = q.variants[lang];
          assert.ok(v?.code && v.answer, `${q.id} has a ${lang} starter and reference solution`);
        }
        const tests = q.tests ?? [];
        assert.ok(tests.some((t) => !t.hidden), `${q.id} has visible examples`);
        assert.ok(tests.some((t) => t.hidden), `${q.id} has hidden tests`);
      } else {
        assert.ok(q.variants.any, `${q.id} is language-independent`);
      }
      if (q.mode === "algorithm_trace") {
        const items = q.variants.any!.answer.split(", ");
        assert.equal(new Set(items).size, items.length, `${q.id} items are unique`);
        assert.ok(items.length >= 4, `${q.id} has enough items to be interesting`);
      }
    }
  });

  test("each difficulty × language × mode has at least 2 questions", () => {
    for (const difficulty of DIFFICULTIES) {
      for (const language of LANGUAGES) {
        for (const mode of MODES) {
          const n = pickQuestions({ language, difficulty, modes: [mode], count: 99 }).length;
          assert.ok(n >= 2, `${difficulty}/${language}/${mode} has only ${n}`);
        }
      }
    }
  });
});

describe("question picking", () => {
  test("filters by difficulty, never repeats, and caps at what's available", () => {
    const picked = pickQuestions({ language: "cpp", difficulty: "advanced", modes: ["numeric_puzzle"], count: 50 });
    const advanced = QUESTION_BANK.filter((q) => q.difficulty === "advanced" && q.mode === "numeric_puzzle");
    assert.equal(picked.length, advanced.length);
    assert.equal(new Set(picked.map((q) => q.def.id)).size, picked.length);
    assert.ok(picked.every((q) => q.def.difficulty === "advanced"));
  });

  test("alternates modes so back-to-back rounds differ", () => {
    for (let seed = 1; seed < 20; seed++) {
      const picked = pickQuestions(
        { language: "python", difficulty: "beginner", modes: [...MODES], count: 6 },
        seeded(seed),
      );
      assert.equal(picked.length, 6);
      for (let i = 1; i < picked.length; i++) {
        assert.notEqual(picked[i]!.def.mode, picked[i - 1]!.def.mode, `seed ${seed}, round ${i + 1}`);
      }
    }
  });

  test("uses the room language's variant", () => {
    const picked = pickQuestions({ language: "cpp", difficulty: "advanced", modes: ["output_prediction"], count: 9 });
    assert.ok(picked.length > 0 && picked.every((q) => q.variant.code?.includes("cout")));
  });
});

describe("match flow", () => {
  test("countdown → question → reveal → … → finished → lobby", () => {
    const { rooms, host, guest, state, game, clock } = setup();

    ok(rooms.startGame(host.playerId));
    assert.equal(state().status, "playing");
    assert.equal(game().phase, "countdown");
    assert.equal(game().round, 0);
    assert.equal(game().roundCount, 3);

    clock.advance(2_999);
    assert.equal(game().phase, "countdown", "must not advance before the deadline");
    clock.advance(1);
    assert.equal(game().phase, "question");
    assert.equal(game().round, 1);
    assert.deepEqual(Object.keys(game().question!).sort(), ["id", "input", "mode", "prompt", "title"]);

    // Host answers right after 2s, guest answers wrong.
    clock.advance(2_000);
    assert.deepEqual(ok(rooms.submitAnswer(host.playerId, 1, answerOf(state()))), { locked: true });
    assert.deepEqual(game().answered, [host.playerId]);
    assert.equal(game().scores[host.playerId], 0, "points stay hidden until the reveal");
    assert.ok(!JSON.stringify(state()).includes('"correct"'), "nothing says whether the answer was right");
    assert.equal(game().phase, "question", "still waiting for the guest");

    const round1 = game().question!.id;
    ok(rooms.submitAnswer(guest.playerId, 1, "-1"));
    assert.equal(game().phase, "reveal", "round ends early once everyone answered");
    assert.equal(game().scores[host.playerId], 900, "points show up when the round ends");
    assert.deepEqual(game().roundPoints, { [host.playerId]: 900, [guest.playerId]: 0 });
    const between = JSON.stringify(state());
    assert.ok(!between.includes(byId(round1).explanation), "no explanation between rounds");
    assert.ok(!between.includes('"correct"') && game().recap === null, "no answers between rounds");

    // Round 2: nobody answers; the timer ends it.
    clock.advance(TIMING.revealMs);
    assert.equal(game().round, 2);
    assert.equal(game().phase, "question");
    clock.advance(ROUND_MS);
    assert.equal(game().phase, "reveal");
    assert.deepEqual(game().roundPoints, { [host.playerId]: 0, [guest.playerId]: 0 });

    // Round 3, then the match ends.
    clock.advance(TIMING.revealMs);
    assert.equal(game().round, 3);
    clock.advance(ROUND_MS);
    clock.advance(TIMING.revealMs);
    assert.equal(game().phase, "finished");
    assert.equal(game().phaseEndsAt, null);
    assert.equal(state().status, "finished");
    // Everything is revealed at the end, round by round.
    const recap = game().recap!;
    assert.deepEqual(recap.map((r) => r.round), [1, 2, 3]);
    assert.equal(recap[0]!.question.id, round1);
    assert.equal(recap[0]!.correctAnswer, byId(round1).variants.any!.answer);
    assert.equal(recap[0]!.explanation, byId(round1).explanation);
    assert.deepEqual(
      recap[0]!.results.map((r) => [r.answer !== null, r.correct, r.points]),
      [[true, true, 900], [true, false, 0]],
    );
    assert.ok(recap[1]!.results.every((r) => r.answer === null && r.points === 0), "round 2: nobody answered");
    assert.deepEqual(game().scores, { [host.playerId]: 900, [guest.playerId]: 0 });

    err(rooms.joinRoom(host.code, "Late"), "already started");
    err(rooms.backToLobby(guest.playerId), "only the host");
    ok(rooms.backToLobby(host.playerId));
    assert.equal(state().status, "lobby");
    assert.equal(state().game, null);
    ok(rooms.updateSettings(host.playerId, { roundCount: 4 }));
  });

  test("answer rules: one attempt, invalid input is free, late and wrong-round answers rejected", () => {
    const { rooms, host, guest, state, game, clock } = setup();
    ok(rooms.startGame(host.playerId));
    err(rooms.submitAnswer(host.playerId, 0, "1"), "round is over");
    clock.advance(TIMING.countdownMs);

    err(rooms.submitAnswer(host.playerId, 1, "not a number"), "not a valid answer");
    err(rooms.submitAnswer(host.playerId, 2, "1"), "round is over");
    ok(rooms.submitAnswer(host.playerId, 1, "1"));
    err(rooms.submitAnswer(host.playerId, 1, answerOf(state())), "already answered");

    // Past the deadline but before the timer fired: still rejected.
    clock.skip(ROUND_MS + 1);
    err(rooms.submitAnswer(guest.playerId, 1, "1"), "time's up");
    assert.equal(game().phase, "question");
  });

  test("disconnected players aren't waited for; leaving mid-round can end it", () => {
    const { rooms, host, guest, game, clock } = setup();
    const third = ok(rooms.joinRoom(host.code, "Third")).session;
    ok(rooms.startGame(host.playerId));
    clock.advance(TIMING.countdownMs);

    rooms.markDisconnected(guest.playerId);
    ok(rooms.submitAnswer(host.playerId, 1, "1"));
    assert.equal(game().phase, "question", "Third hasn't answered");
    rooms.leave(third.playerId);
    assert.equal(game().phase, "reveal", "only answered players remain");
    assert.deepEqual(Object.keys(game().scores).length, 2);
  });

  test("players leaving or dropping during the countdown is fine", () => {
    const { rooms, host, guest, game, clock } = setup();
    ok(rooms.startGame(host.playerId));
    rooms.markDisconnected(guest.playerId);
    rooms.leave(guest.playerId);
    assert.equal(game().phase, "countdown");
    clock.advance(TIMING.countdownMs);
    assert.equal(game().phase, "question");
  });

  test("can't start without questions for the settings", () => {
    const onlyAdvanced: QuestionDef[] = QUESTION_BANK.filter((q) => q.difficulty === "advanced");
    const { rooms, host, state } = setup({ difficulty: "beginner" }, { questions: onlyAdvanced });
    err(rooms.startGame(host.playerId), "no questions");
    assert.equal(state().status, "lobby");
  });

  test("short pool: the match uses as many rounds as there are questions", () => {
    const { rooms, host, game } = setup({ roundCount: 8, difficulty: "advanced" });
    ok(rooms.startGame(host.playerId));
    assert.equal(
      game().roundCount,
      QUESTION_BANK.filter((q) => q.difficulty === "advanced" && q.mode === "numeric_puzzle").length,
    );
  });
});

describe("classic race (code rounds)", () => {
  const PASS: JudgeOutcome = { status: "passed", passed: 5, total: 5, tests: [] };
  const FAIL: JudgeOutcome = { status: "failed", passed: 2, total: 5, tests: [] };
  const codeSetup = (opts: RoomManagerOptions = {}) =>
    setup(
      { modes: ["classic_race"], roundCount: 3, language: "cpp" },
      { codeRounds: true, timing: { ...TIMING, minCodeRoundMs: 0 }, ...opts },
    );

  test("without a judge, code rounds are never played", () => {
    const { rooms, host } = setup({ modes: ["classic_race"] });
    err(rooms.startGame(host.playerId), "judge isn't running");
    const mixed = setup({ modes: ["classic_race", "numeric_puzzle"], roundCount: 5 });
    ok(mixed.rooms.startGame(mixed.host.playerId));
    mixed.clock.advance(TIMING.countdownMs);
    assert.equal(mixed.game().question!.mode, "numeric_puzzle");
  });

  test("players see the starter and visible tests only; the judge gets every test", () => {
    const { rooms, host, game, clock } = codeSetup();
    ok(rooms.startGame(host.playerId));
    clock.advance(TIMING.countdownMs);
    const q = game().question!;
    assert.equal(q.mode, "classic_race");
    assert.equal(q.input.kind, "code");
    const input = q.input as Extract<typeof q.input, { kind: "code" }>;
    assert.equal(input.language, "cpp");
    assert.match(input.starter, /int main/);
    const def = byId(q.id);
    assert.equal(input.examples.length, def.tests!.filter((t) => !t.hidden).length);
    assert.ok(!JSON.stringify(game()).includes(def.variants.cpp!.answer), "reference solution stays secret");

    const { request } = ok(rooms.submitCode(host.playerId, 1, "int main(){}"));
    assert.equal(request.tests.length, def.tests!.length);
    assert.equal(request.language, "cpp");
  });

  test("one attempt judged at a time; retries allowed; points use submission time", () => {
    const { rooms, host, guest, game, clock } = codeSetup();
    ok(rooms.startGame(host.playerId));
    clock.advance(TIMING.countdownMs);

    err(rooms.submitAnswer(host.playerId, 1, "5"), "answered with code");
    err(rooms.submitCode(host.playerId, 1, "   "), "write some code");
    const a1 = ok(rooms.submitCode(host.playerId, 1, "attempt one"));
    assert.equal(a1.attempt, 1);
    err(rooms.submitCode(host.playerId, 1, "too soon"), "still being judged");
    assert.equal(game().progress![host.playerId]!.judging, true);

    const f1 = rooms.applyJudgement(host.playerId, 1, 1, FAIL)!;
    assert.deepEqual([f1.status, f1.passed, f1.points], ["failed", 2, 0]);
    assert.deepEqual(game().progress![host.playerId], { attempts: 1, passed: 2, total: 5, solved: false, judging: false });

    // Submitted at +5s, judged 3s later: scored as +5s.
    clock.advance(5_000);
    const a2 = ok(rooms.submitCode(host.playerId, 1, "attempt two"));
    clock.skip(3_000);
    const f2 = rooms.applyJudgement(host.playerId, 1, a2.attempt, PASS)!;
    assert.equal(f2.points, pointsFor(5_000, ROUND_MS));
    assert.equal(game().scores[host.playerId], 0, "code points also wait for the reveal");
    err(rooms.submitCode(host.playerId, 1, "again"), "already solved");
    assert.deepEqual(game().answered, [host.playerId]);
    assert.equal(game().phase, "question", "guest hasn't solved it yet");

    // Stale or duplicate results are ignored.
    assert.equal(rooms.applyJudgement(host.playerId, 1, a2.attempt, PASS), null);
    assert.equal(rooms.applyJudgement(guest.playerId, 1, 1, PASS), null);

    // Guest solves: everyone's done, round ends; the fastest solution is shown.
    const g = ok(rooms.submitCode(guest.playerId, 1, "guest code"));
    rooms.applyJudgement(guest.playerId, 1, g.attempt, PASS);
    assert.equal(game().phase, "reveal");
    const id = game().question!.id;
    finish(game, clock);
    const recap = game().recap![0]!;
    assert.deepEqual(recap.winningCode, { playerId: host.playerId, code: "attempt two" });
    assert.equal(recap.correctAnswer, byId(id).variants.cpp!.answer);
    assert.deepEqual(recap.results.map((r) => r.answer), ["solved (2 tries)", "solved (1 try)"]);
  });

  test("reverse engineering: plays like a code round and never shows the rule during it", () => {
    const { rooms, host, game, clock } = codeSetup();
    ok(rooms.updateSettings(host.playerId, { modes: ["reverse_engineering"] }));
    ok(rooms.startGame(host.playerId));
    clock.advance(TIMING.countdownMs);
    const q = game().question!;
    assert.equal(q.mode, "reverse_engineering");
    const def = byId(q.id);
    const seen = JSON.stringify(game());
    assert.ok(!seen.includes(JSON.stringify(def.explanation).slice(1, -1)), "rule stays secret");
    assert.ok(!seen.includes(JSON.stringify(def.variants.cpp!.answer).slice(1, -1)), "solution stays secret");
    const input = q.input as Extract<typeof q.input, { kind: "code" }>;
    assert.ok(input.examples.length >= 6, "enough examples to work out the rule");

    const a = ok(rooms.submitCode(host.playerId, 1, "my guess"));
    assert.equal(a.request.tests.length, def.tests!.length);
    assert.ok(rooms.applyJudgement(host.playerId, 1, a.attempt, PASS)!.points > 0);
    finish(game, clock);
    assert.equal(game().recap![0]!.explanation, def.explanation);
  });

  test("a result that arrives after time's up still counts if submitted in time", () => {
    const { rooms, host, game, clock } = codeSetup();
    ok(rooms.startGame(host.playerId));
    clock.advance(TIMING.countdownMs);
    clock.advance(ROUND_MS - 1_000);
    const a = ok(rooms.submitCode(host.playerId, 1, "last second"));
    clock.advance(1_000);
    assert.equal(game().phase, "reveal");
    assert.equal(game().roundPoints![host.playerId], 0, "still being judged");

    clock.skip(500);
    const f = rooms.applyJudgement(host.playerId, 1, a.attempt, PASS)!;
    assert.equal(f.points, pointsFor(ROUND_MS - 1_000, ROUND_MS));
    assert.equal(game().roundPoints![host.playerId], f.points, "round points update live");
    err(rooms.submitCode(host.playerId, 1, "too late"), "round is over");
    finish(game, clock);
    assert.equal(game().recap![0]!.results[0]!.answer, "solved (1 try)", "the recap includes the late result");
  });

  test("code rounds get at least the minimum round time", () => {
    const { rooms, host, game, clock } = setup(
      { modes: ["classic_race"] },
      { codeRounds: true, timing: { ...TIMING, minCodeRoundMs: 180_000 } },
    );
    ok(rooms.startGame(host.playerId));
    clock.advance(TIMING.countdownMs);
    assert.equal(game().phaseDurationMs, 180_000);
  });
});

describe("beginner game modes", () => {
  const STEP = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] } as const;
  /** Independent BFS: fewest straight-line commands (1–9 squares) from S to G. */
  function fewestCommands(grid: string[]): number {
    const start = grid.findIndex((r) => r.includes("S"));
    const key = (r: number, c: number) => `${r},${c}`;
    const dist = new Map([[key(start, grid[start]!.indexOf("S")), 0]]);
    const queue: [number, number][] = [[start, grid[start]!.indexOf("S")]];
    while (queue.length) {
      const [r, c] = queue.shift()!;
      if (grid[r]![c] === "G") return dist.get(key(r, c))!;
      for (const [dr, dc] of Object.values(STEP)) {
        for (let n = 1, rr = r + dr, cc = c + dc; n <= 9; n++, rr += dr, cc += dc) {
          const cell = grid[rr]?.[cc];
          if (cell === undefined || cell === "#") break;
          if (!dist.has(key(rr, cc))) {
            dist.set(key(rr, cc), dist.get(key(r, c))! + 1);
            queue.push([rr, cc]);
          }
        }
      }
    }
    return Infinity;
  }

  test("every maze's stored program is valid and as short as possible", () => {
    for (const q of QUESTION_BANK.filter((q) => q.mode === "robot_maze")) {
      const rq = round(q.id);
      assert.ok(robotMaze.isCorrect(q.variants.any!.answer, rq), `${q.id}: stored program reaches the flag`);
      const length = q.variants.any!.answer.split(" ").length;
      assert.equal(length, fewestCommands(q.variants.any!.options!), `${q.id}: stored program is minimal`);
    }
  });

  test("robot maze: crashes, overshooting and bonus", () => {
    const q = round("maze-shortcut"); // S..#... / shortest ↓4 →5 ↓2 ←5
    const parse = (p: [string, number][]) => robotMaze.parseAnswer(p.map(([dir, times]) => ({ dir, times })), q)!;
    const best = parse([["D", 4], ["R", 5], ["D", 2], ["L", 5]]);
    assert.equal(best, "↓4 →5 ↓2 ←5");
    assert.ok(robotMaze.isCorrect(best, q));
    assert.equal(robotMaze.bonus!(best, q), MAZE_BONUS);
    assert.match(robotMaze.describe!(best, q), /4 commands, bonus/);

    const longer = parse([["D", 4], ["R", 5], ["D", 1], ["D", 1], ["L", 5]]);
    assert.ok(robotMaze.isCorrect(longer, q));
    assert.equal(robotMaze.bonus!(longer, q), 0);

    assert.ok(!robotMaze.isCorrect(parse([["R", 3]]), q), "walking into a wall crashes");
    assert.ok(!robotMaze.isCorrect(parse([["U", 1]]), q), "leaving the grid crashes");
    assert.ok(!robotMaze.isCorrect(parse([["D", 4], ["R", 5], ["D", 2], ["L", 4]]), q), "must stop on the flag");
    for (const bad of [[], [{ dir: "X", times: 1 }], [{ dir: "U", times: 0 }], [{ dir: "U", times: 10 }], "↓4"]) {
      assert.equal(robotMaze.parseAnswer(bad, q), null, `rejects ${JSON.stringify(bad)}`);
    }
  });

  test("every swap puzzle's minimum is its inversion count", () => {
    for (const q of QUESTION_BANK.filter((q) => q.mode === "swap_sort")) {
      const cards = q.variants.any!.options!.map(Number);
      assert.equal(Number(q.variants.any!.answer), inversions(cards), q.id);
    }
  });

  test("swap sort: must end sorted; minimum swaps earns the bonus", () => {
    const q = round("swap-four"); // [3, 1, 4, 2], minimum 3
    assert.deepEqual(swapSort.input(q), { kind: "swaps", cards: [3, 1, 4, 2] });
    // 3 1 4 2 → 1 3 4 2 → 1 3 2 4 → 1 2 3 4
    const best = swapSort.parseAnswer([0, 2, 1], q)!;
    assert.deepEqual(applySwaps([3, 1, 4, 2], [0, 2, 1]), [1, 2, 3, 4]);
    assert.ok(swapSort.isCorrect(best, q));
    assert.equal(swapSort.bonus!(best, q), SWAP_BONUS);
    assert.equal(swapSort.describe!(best, q), "3 swaps, bonus");

    const wasteful = swapSort.parseAnswer([0, 0, 0, 2, 1], q)!;
    assert.ok(swapSort.isCorrect(wasteful, q));
    assert.equal(swapSort.bonus!(wasteful, q), 0);
    assert.ok(!swapSort.isCorrect(swapSort.parseAnswer([0], q)!, q));
    assert.equal(swapSort.describe!(swapSort.parseAnswer([0], q)!, q), "not sorted (1 swaps)");
    for (const bad of [[3], [-1], [0.5], "0,1", null]) assert.equal(swapSort.parseAnswer(bad, q), null);
  });

  test("logic puzzles use choices when they have options, a number otherwise", () => {
    const river = round("logic-river");
    assert.equal(logicPuzzle.input(river).kind, "choice");
    assert.ok(logicPuzzle.isCorrect(logicPuzzle.parseAnswer("7", river)!, river));
    assert.equal(logicPuzzle.parseAnswer("8", river), null, "not one of the options");
    const snail = round("logic-snail");
    assert.equal(logicPuzzle.input(snail).kind, "number");
    assert.ok(logicPuzzle.isCorrect(logicPuzzle.parseAnswer(" 8 ", snail)!, snail));
    for (const q of QUESTION_BANK.filter((q) => q.mode === "logic_puzzle" && q.variants.any!.options)) {
      assert.ok(q.variants.any!.options!.includes(q.variants.any!.answer), `${q.id} options include the answer`);
    }
  });

  test("bonus points are added to correct answers in a match", () => {
    const { rooms, host, game, clock } = setup({ modes: ["swap_sort"], difficulty: "beginner" });
    ok(rooms.startGame(host.playerId));
    clock.advance(TIMING.countdownMs);
    const cards = (game().question!.input as { cards: number[] }).cards;
    // Bubble sort's swaps are always the minimum.
    const swapsList: number[] = [];
    const a = [...cards];
    for (let pass = 0; pass < a.length; pass++)
      for (let i = 0; i + 1 < a.length; i++)
        if (a[i]! > a[i + 1]!) {
          [a[i], a[i + 1]] = [a[i + 1]!, a[i]!];
          swapsList.push(i);
        }
    ok(rooms.submitAnswer(host.playerId, 1, swapsList));
    clock.advance(ROUND_MS);
    assert.equal(game().roundPoints![host.playerId], pointsFor(0, ROUND_MS) + SWAP_BONUS);
    finish(game, clock);
    const result = game().recap![0]!.results.find((r) => r.playerId === host.playerId)!;
    assert.equal(result.points, pointsFor(0, ROUND_MS) + SWAP_BONUS);
    assert.match(result.answer!, /bonus/);
  });
});

describe("public rooms", () => {
  test("only public rooms that can still be joined are listed, newest first", () => {
    let now = 1_000;
    const rooms = new RoomManager({ now: () => now, timing: TIMING, roundMsOverride: ROUND_MS });
    const priv = ok(rooms.createRoom("Private", {})).session;
    now += 1;
    const a = ok(rooms.createRoom("Ana", { visibility: "public", language: "cpp" })).session;
    now += 1;
    const b = ok(rooms.createRoom("Bo", { visibility: "public", difficulty: "advanced" })).session;
    void priv;

    assert.deepEqual(rooms.listPublic().map((r) => r.code), [b.code, a.code]);
    const listed = rooms.listPublic().find((r) => r.code === a.code)!;
    assert.deepEqual(
      { host: listed.hostNickname, players: listed.playerCount, language: listed.language },
      { host: "Ana", players: 1, language: "cpp" },
    );
    assert.ok(!JSON.stringify(rooms.listPublic()).includes("token"), "no secrets in the list");

    ok(rooms.joinRoom(a.code, "Cem"));
    assert.equal(rooms.listPublic().find((r) => r.code === a.code)!.playerCount, 2);

    ok(rooms.startGame(b.playerId));
    assert.deepEqual(rooms.listPublic().map((r) => [r.code, r.status]), [[a.code, "lobby"], [b.code, "playing"]],
      "started games stay listed, after the joinable ones");

    // Everyone dropped (seats only held for reconnects): not worth joining.
    rooms.markDisconnected(a.playerId);
    const guest = [...(rooms.getState(a.code)!.players)].find((p) => p.nickname === "Cem")!;
    rooms.markDisconnected(guest.id);
    assert.deepEqual(rooms.listPublic().map((r) => r.code), [b.code], "abandoned rooms aren't listed");
    ok(rooms.resume(a.code, a.token));
    assert.equal(rooms.listPublic().length, 2, "back once someone reconnects");

    ok(rooms.updateSettings(a.playerId, { visibility: "private" }));
    assert.deepEqual(rooms.listPublic().map((r) => r.code), [b.code], "made private: gone");
    err(rooms.updateSettings(a.playerId, { visibility: "secret" }), "visibility");
  });
});
