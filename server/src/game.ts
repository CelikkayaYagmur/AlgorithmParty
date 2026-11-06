import type {
  AnswerFeedback,
  GamePhase,
  GameState,
  Result,
  RoundReveal,
} from "../../shared/types.js";
import { getModule, toPublic, type RoundQuestion } from "./questions/index.js";

export interface Timing {
  /** "3, 2, 1" before the first round. */
  countdownMs: number;
  /** Results screen between rounds. */
  revealMs: number;
}

export const DEFAULT_TIMING: Timing = { countdownMs: 3_000, revealMs: 8_000 };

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
  private scores = new Map<string, number>();
  private reveal: RoundReveal | null = null;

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
    if (this.submissions.has(playerId)) return fail("You already answered");
    if (this.phaseEndsAt !== null && now > this.phaseEndsAt) return fail("Time's up");

    const question = this.current();
    const mod = getModule(question.def.mode);
    const answer = mod.parseAnswer(rawAnswer, question);
    // An unreadable answer doesn't use up the player's attempt.
    if (answer === null) return fail("That's not a valid answer");

    const timeMs = now - this.questionStartedAt;
    const correct = mod.isCorrect(answer, question);
    const points = correct ? pointsFor(timeMs, this.roundMs) : 0;
    this.submissions.set(playerId, { answer, correct, points, timeMs });
    this.scores.set(playerId, (this.scores.get(playerId) ?? 0) + points);
    return { ok: true, data: { correct, points } };
  }

  /** True when every player still connected has answered, so the round can end early. */
  everyoneAnswered(connectedPlayerIds: string[]): boolean {
    return (
      this.phase === "question" &&
      connectedPlayerIds.length > 0 &&
      connectedPlayerIds.every((id) => this.submissions.has(id))
    );
  }

  /** Moves to the next phase. `playerIds` are the players currently in the room. */
  advance(now: number, playerIds: string[]): void {
    switch (this.phase) {
      case "countdown":
        this.startQuestion(1, now);
        break;
      case "question":
        this.phase = "reveal";
        this.reveal = this.buildReveal(playerIds);
        this.setDeadline(now, this.timing.revealMs);
        break;
      case "reveal":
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
    return {
      phase: this.phase,
      round: this.round,
      roundCount: this.questions.length,
      phaseEndsAt: this.phaseEndsAt,
      phaseDurationMs: this.phaseDurationMs,
      question: showQuestion ? toPublic(this.current()) : null,
      answered: this.phase === "question" ? [...this.submissions.keys()] : [],
      scores: Object.fromEntries(playerIds.map((id) => [id, this.scores.get(id) ?? 0])),
      reveal: this.phase === "reveal" || this.phase === "finished" ? this.reveal : null,
    };
  }

  private current(): RoundQuestion {
    return this.questions[this.round - 1]!;
  }

  private startQuestion(round: number, now: number) {
    this.phase = "question";
    this.round = round;
    this.submissions.clear();
    this.reveal = null;
    this.questionStartedAt = now;
    this.setDeadline(now, this.roundMs);
  }

  private setDeadline(now: number, durationMs: number) {
    this.phaseDurationMs = durationMs;
    this.phaseEndsAt = now + durationMs;
  }

  private buildReveal(playerIds: string[]): RoundReveal {
    const question = this.current();
    return {
      correctAnswer: getModule(question.def.mode).displayAnswer(question),
      explanation: question.def.explanation,
      results: playerIds.map((playerId) => {
        const s = this.submissions.get(playerId);
        return {
          playerId,
          answer: s?.answer ?? null,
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
