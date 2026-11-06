import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Result, RoomState } from "../../shared/types.js";
import { pointsFor } from "../src/game.js";
import { QUESTION_BANK } from "../src/questions/bank.js";
import { pickQuestions } from "../src/questions/index.js";
import { numericPuzzle } from "../src/questions/modules/numeric.js";
import { RoomManager } from "../src/rooms.js";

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

/** A room with a host and one guest, on a fake clock. */
function setup(settings: object = { roundCount: 3 }) {
  let now = 1_000_000;
  const rooms = new RoomManager({ now: () => now, timing: TIMING, roundMsOverride: ROUND_MS });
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
    assert.equal(numericPuzzle.parseAnswer("5,050"), "5050");
    assert.equal(numericPuzzle.parseAnswer(" 5 050 "), "5050");
    assert.equal(numericPuzzle.parseAnswer(45), "45");
    assert.equal(numericPuzzle.parseAnswer("-3"), "-3");
    assert.equal(numericPuzzle.parseAnswer("007"), "7");
    for (const bad of ["", "abc", "1e9", "4 5x", null, {}, [1]]) {
      assert.equal(numericPuzzle.parseAnswer(bad), null, `should reject ${JSON.stringify(bad)}`);
    }
    assert.ok(numericPuzzle.isCorrect("5050", "5050"));
    assert.ok(!numericPuzzle.isCorrect("5051", "5050"));
  });
});

describe("question picking", () => {
  test("filters by difficulty, never repeats, and caps at what's available", () => {
    const picked = pickQuestions({ language: "cpp", difficulty: "advanced", modes: ["numeric_puzzle"], count: 50 });
    const advanced = QUESTION_BANK.filter((q) => q.difficulty === "advanced");
    assert.equal(picked.length, advanced.length);
    assert.equal(new Set(picked.map((q) => q.def.id)).size, picked.length);
    assert.ok(picked.every((q) => q.def.difficulty === "advanced"));
  });

  test("modes without a module yet are skipped", () => {
    assert.deepEqual(
      pickQuestions({ language: "python", difficulty: "beginner", modes: ["output_prediction"], count: 5 }),
      [],
    );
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
    const { rooms, host, state } = setup({ modes: ["algorithm_trace"] });
    err(rooms.startGame(host.playerId), "no questions");
    assert.equal(state().status, "lobby");
  });

  test("short pool: the match uses as many rounds as there are questions", () => {
    const { rooms, host, game } = setup({ roundCount: 8, difficulty: "advanced" });
    ok(rooms.startGame(host.playerId));
    assert.equal(game().roundCount, QUESTION_BANK.filter((q) => q.difficulty === "advanced").length);
  });
});
