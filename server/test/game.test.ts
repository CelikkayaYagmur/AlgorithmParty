import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Result, RoomState } from "../../shared/types.js";
import { pointsFor } from "../src/game.js";
import { QUESTION_BANK } from "../src/questions/bank.js";
import { getModule, pickQuestions } from "../src/questions/index.js";
import { algorithmTrace } from "../src/questions/modules/algorithmTrace.js";
import { numericPuzzle } from "../src/questions/modules/numeric.js";
import { outputPrediction } from "../src/questions/modules/outputPrediction.js";
import type { QuestionDef, RoundQuestion } from "../src/questions/types.js";
import { RoomManager, type RoomManagerOptions } from "../src/rooms.js";
import { DIFFICULTIES, LANGUAGES, MODES } from "../../shared/types.js";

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
  const q = { def, variant: def.variants[language] ?? def.variants.any! };
  return getModule(def.mode).prepare?.(q, seeded()) ?? q;
};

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
    assert.deepEqual(ok(rooms.submitAnswer(host.playerId, 1, answerOf(state()))), { correct: true, points: 900 });
    assert.deepEqual(game().answered, [host.playerId]);
    assert.equal(game().scores[host.playerId], 900, "scoreboard updates on each submission");
    assert.equal(game().phase, "question", "still waiting for the guest");

    ok(rooms.submitAnswer(guest.playerId, 1, "-1"));
    assert.equal(game().phase, "reveal", "round ends early once everyone answered");
    const reveal = game().reveal!;
    assert.equal(reveal.correctAnswer, QUESTION_BANK.find((q) => q.id === game().question!.id)!.variants.any!.answer);
    assert.deepEqual(
      reveal.results.map((r) => [r.answer !== null, r.correct, r.points]),
      [[true, true, 900], [true, false, 0]],
    );

    // Round 2: nobody answers; the timer ends it.
    clock.advance(TIMING.revealMs);
    assert.equal(game().round, 2);
    assert.equal(game().phase, "question");
    clock.advance(ROUND_MS);
    assert.equal(game().phase, "reveal");
    assert.ok(game().reveal!.results.every((r) => r.answer === null && r.points === 0));

    // Round 3, then the match ends.
    clock.advance(TIMING.revealMs);
    assert.equal(game().round, 3);
    clock.advance(ROUND_MS);
    clock.advance(TIMING.revealMs);
    assert.equal(game().phase, "finished");
    assert.equal(game().phaseEndsAt, null);
    assert.ok(game().reveal, "last round's results stay visible on the final screen");
    assert.equal(state().status, "finished");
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
