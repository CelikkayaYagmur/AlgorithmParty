import {
  isCodeMode,
  type AnswerFeedback,
  type CodeProgress,
  type GamePhase,
  type GameState,
  type JudgeFeedback,
  type Result,
  type RecapRound,
  type RoundReveal,
} from "../../shared/types.js";
import type { JudgeOutcome, JudgeRequest } from "./judge/types.js";
import { getModule, toPublic, type RoundQuestion } from "./questions/index.js";
import {
  CODE_TIME_LIMIT_MS,
  MAX_CODE_LENGTH,
  MIN_CODE_ROUND_MS,
} from "./questions/modules/classicRace.js";

export interface Timing {
  /** "3, 2, 1" before the first round. */
  countdownMs: number;
  /** Results screen between rounds. */
  revealMs: number;
  /** Code rounds last at least this long. */
  minCodeRoundMs?: number;
}

export const DEFAULT_TIMING: Timing = {
  countdownMs: 3_000,
  revealMs: 5_000,
  minCodeRoundMs: MIN_CODE_ROUND_MS,
};

// Kahoot-style: a correct answer is worth 500–1000 depending on speed.
const BASE_POINTS = 500;
const SPEED_POINTS = 500;

export function pointsFor(elapsedMs: number, roundMs: number): number {
  const remaining = Math.min(Math.max(1 - elapsedMs / roundMs, 0), 1);
  return BASE_POINTS + Math.round(SPEED_POINTS * remaining);
}

interface Submission {
  answer: string;
  correct: boolean;
  points: number;
  timeMs: number;
}

/** A player's code round: any number of attempts, one judged at a time. */
interface CodeEntry {
  attempts: number;
  judging: boolean;
  /** When the attempt being judged was submitted; scoring uses this, not the judge's finish time. */
  pendingSubmittedAt: number;
  pendingCode: string;
  best: number;
  total: number;
  solved: boolean;
  solvedTimeMs: number | null;
  points: number;
  solvedCode: string | null;
}

/**
 * One match: a fixed list of rounds, driven by the server clock. Pure logic:
 * the caller passes `now` and decides when to call advance().
 */
export class Match {
  private phase: GamePhase = "countdown";
  private round = 0;
  private phaseEndsAt: number | null;
  private phaseDurationMs: number | null;
  private questionStartedAt = 0;
  private submissions = new Map<string, Submission>();
  private code = new Map<string, CodeEntry>();
  /** Finished rounds, for the recap at the end. Holds the live maps, so late judge results still count. */
  private history: { question: RoundQuestion; submissions: Map<string, Submission>; code: Map<string, CodeEntry> }[] = [];
  private scores = new Map<string, number>();

  constructor(
    private readonly questions: RoundQuestion[],
    private readonly roundMs: number,
    private readonly timing: Timing,
    now: number,
  ) {
    if (questions.length === 0) throw new Error("A match needs at least one question");
    this.phaseDurationMs = timing.countdownMs;
    this.phaseEndsAt = now + timing.countdownMs;
  }

  get isFinished() {
    return this.phase === "finished";
  }

  get deadline() {
    return this.phaseEndsAt;
  }

  submit(playerId: string, round: unknown, rawAnswer: unknown, now: number): Result<AnswerFeedback> {
    if (this.phase !== "question" || round !== this.round) return fail("This round is over");
    if (this.isCodeRound()) return fail("This round is answered with code");
    if (this.submissions.has(playerId)) return fail("You already answered");
    if (this.phaseEndsAt !== null && now > this.phaseEndsAt) return fail("Time's up");

    const question = this.current();
    const mod = getModule(question.def.mode);
    const answer = mod.parseAnswer(rawAnswer, question);
    // An unreadable answer doesn't use up the player's attempt.
    if (answer === null) return fail("That's not a valid answer");

    const timeMs = now - this.questionStartedAt;
    const correct = mod.isCorrect(answer, question);
    const points = correct ? pointsFor(timeMs, this.roundMs) + (mod.bonus?.(answer, question) ?? 0) : 0;
    this.submissions.set(playerId, { answer, correct, points, timeMs });
    this.scores.set(playerId, (this.scores.get(playerId) ?? 0) + points);
    // Don't tell the player whether they were right: that's for the reveal.
    return { ok: true, data: { locked: true } };
  }

  /**
   * Starts judging a code attempt. Returns what to send to the judge; the result
   * comes back through applyJudgement().
   */
  submitCode(
    playerId: string,
    round: unknown,
    code: unknown,
    now: number,
  ): Result<{ attempt: number; request: JudgeRequest }> {
    if (this.phase !== "question" || round !== this.round) return fail("This round is over");
    if (!this.isCodeRound()) return fail("This round isn't a code round");
    if (this.phaseEndsAt !== null && now > this.phaseEndsAt) return fail("Time's up");
    if (typeof code !== "string" || code.trim().length === 0) return fail("Write some code first");
    if (code.length > MAX_CODE_LENGTH) return fail("That code is too long");

    const entry = this.codeEntry(playerId);
    if (entry.solved) return fail("You already solved it");
    if (entry.judging) return fail("Your last attempt is still being judged");

    entry.attempts++;
    entry.judging = true;
    entry.pendingSubmittedAt = now;
    entry.pendingCode = code;
    const question = this.current();
    return {
      ok: true,
      data: {
        attempt: entry.attempts,
        request: {
          language: question.language,
          code,
          tests: question.def.tests ?? [],
          timeLimitMs: CODE_TIME_LIMIT_MS,
        },
      },
    };
  }

  /**
   * Records a judge result. Accepted even after the timer ran out, as long as it
   * is still the same round: the attempt was submitted in time.
   */
  applyJudgement(playerId: string, round: number, attempt: number, outcome: JudgeOutcome): JudgeFeedback | null {
    const entry = this.code.get(playerId);
    if (round !== this.round || !entry?.judging || entry.attempts !== attempt) return null;

    entry.judging = false;
    entry.best = Math.max(entry.best, outcome.passed);
    entry.total = outcome.total;
    let points = 0;
    if (outcome.status === "passed" && !entry.solved) {
      entry.solved = true;
      entry.solvedTimeMs = entry.pendingSubmittedAt - this.questionStartedAt;
      entry.solvedCode = entry.pendingCode;
      points = pointsFor(entry.solvedTimeMs, this.currentRoundMs());
      entry.points = points;
      this.scores.set(playerId, (this.scores.get(playerId) ?? 0) + points);
    }
    return { round, attempt, ...outcome, points };
  }

  /** True when every player still connected is done, so the round can end early. */
  everyoneAnswered(connectedPlayerIds: string[]): boolean {
    if (this.phase !== "question" || connectedPlayerIds.length === 0) return false;
    const done = this.isCodeRound()
      ? (id: string) => this.code.get(id)?.solved === true
      : (id: string) => this.submissions.has(id);
    return connectedPlayerIds.every(done);
  }

  /** Moves to the next phase. `playerIds` are the players currently in the room. */
  advance(now: number): void {
    switch (this.phase) {
      case "countdown":
        this.startQuestion(1, now);
        break;
      case "question":
        this.phase = "reveal";
        this.setDeadline(now, this.timing.revealMs);
        break;
      case "reveal":
        this.history.push({ question: this.current(), submissions: this.submissions, code: this.code });
        if (this.round < this.questions.length) {
          this.startQuestion(this.round + 1, now);
        } else {
          this.phase = "finished";
          this.phaseEndsAt = null;
          this.phaseDurationMs = null;
        }
        break;
      case "finished":
        break;
    }
  }

  toState(playerIds: string[]): GameState {
    const showQuestion = this.phase === "question" || this.phase === "reveal";
    const codeRound = this.round > 0 && this.isCodeRound();
    return {
      phase: this.phase,
      round: this.round,
      roundCount: this.questions.length,
      phaseEndsAt: this.phaseEndsAt,
      phaseDurationMs: this.phaseDurationMs,
      question: showQuestion ? toPublic(this.current()) : null,
      answered: this.phase !== "question"
        ? []
        : codeRound
          ? [...this.code].filter(([, e]) => e.solved).map(([id]) => id)
          : [...this.submissions.keys()],
      scores: Object.fromEntries(playerIds.map((id) => [id, this.visibleScore(id)])),
      // Points only between rounds; the answers come in the recap at the end.
      roundPoints: this.phase === "reveal"
        ? Object.fromEntries(playerIds.map((id) => [id, this.roundPoints(id)]))
        : null,
      recap: this.phase === "finished"
        ? this.history.map((h, i): RecapRound => ({
            round: i + 1,
            question: toPublic(h.question),
            ...this.buildReveal(h, playerIds),
          }))
        : null,
      progress: codeRound && showQuestion ? this.progress(playerIds) : null,
    };
  }

  /** False before the first question (round 0), when there is no current question. */
  /** Points earned in the current round (including code rounds). */
  private roundPoints(playerId: string): number {
    return (this.submissions.get(playerId)?.points ?? 0) + (this.code.get(playerId)?.points ?? 0);
  }

  /** During a question, scores leave out this round's points until the round ends. */
  private visibleScore(playerId: string): number {
    const total = this.scores.get(playerId) ?? 0;
    return this.phase === "question" ? total - this.roundPoints(playerId) : total;
  }

  private isCodeRound(): boolean {
    return this.round > 0 && isCodeMode(this.current().def.mode);
  }

  private currentRoundMs(): number {
    return this.isCodeRound() ? Math.max(this.roundMs, this.timing.minCodeRoundMs ?? 0) : this.roundMs;
  }

  private codeEntry(playerId: string): CodeEntry {
    let entry = this.code.get(playerId);
    if (!entry) {
      const total = this.current().def.tests?.length ?? 0;
      entry = {
        attempts: 0, judging: false, pendingSubmittedAt: 0, pendingCode: "",
        best: 0, total, solved: false, solvedTimeMs: null, points: 0, solvedCode: null,
      };
      this.code.set(playerId, entry);
    }
    return entry;
  }

  private progress(playerIds: string[]): Record<string, CodeProgress> {
    const total = this.current().def.tests?.length ?? 0;
    return Object.fromEntries(
      playerIds.map((id) => {
        const e = this.code.get(id);
        return [
          id,
          { attempts: e?.attempts ?? 0, passed: e?.best ?? 0, total, solved: e?.solved ?? false, judging: e?.judging ?? false },
        ];
      }),
    );
  }

  private current(): RoundQuestion {
    return this.questions[this.round - 1]!;
  }

  private startQuestion(round: number, now: number) {
    this.phase = "question";
    this.round = round;
    // New maps (not cleared): the old ones live on in the history for the recap.
    this.submissions = new Map();
    this.code = new Map();
    this.questionStartedAt = now;
    this.setDeadline(now, this.currentRoundMs());
  }

  private setDeadline(now: number, durationMs: number) {
    this.phaseDurationMs = durationMs;
    this.phaseEndsAt = now + durationMs;
  }

  private buildReveal(
    round: { question: RoundQuestion; submissions: Map<string, Submission>; code: Map<string, CodeEntry> },
    playerIds: string[],
  ): RoundReveal {
    const { question, submissions, code } = round;
    const base = {
      correctAnswer: getModule(question.def.mode).displayAnswer(question),
      explanation: question.def.explanation,
    };
    if (isCodeMode(question.def.mode)) {
      const solvers = playerIds
        .map((id) => [id, code.get(id)] as const)
        .filter(([, e]) => e?.solved)
        .sort(([, a], [, b]) => a!.solvedTimeMs! - b!.solvedTimeMs!);
      const winner = solvers[0];
      return {
        ...base,
        results: playerIds.map((playerId) => {
          const e = code.get(playerId);
          const answer = !e || e.attempts === 0
            ? null
            : e.solved
              ? `solved (${e.attempts} ${e.attempts === 1 ? "try" : "tries"})`
              : e.judging
                ? "judging…"
                : `${e.best}/${e.total} tests`;
          return { playerId, answer, correct: e?.solved ?? false, points: e?.points ?? 0, timeMs: e?.solvedTimeMs ?? null };
        }),
        ...(winner && { winningCode: { playerId: winner[0], code: winner[1]!.solvedCode! } }),
      };
    }
    const mod = getModule(question.def.mode);
    return {
      ...base,
      results: playerIds.map((playerId) => {
        const s = submissions.get(playerId);
        return {
          playerId,
          answer: s ? (mod.describe?.(s.answer, question) ?? s.answer) : null,
          correct: s?.correct ?? false,
          points: s?.points ?? 0,
          timeMs: s?.timeMs ?? null,
        };
      }),
    };
  }
}

function fail<T>(error: string): Result<T> {
  return { ok: false, error };
}
