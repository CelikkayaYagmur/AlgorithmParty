// Types shared between server and client (imported by both).
// Dependency-free on purpose.

export const LANGUAGES = ["python", "cpp"] as const;
export type Language = (typeof LANGUAGES)[number];

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

// MVP ships with no-code modes only.
export const MODES = ["output_prediction", "numeric_puzzle", "algorithm_trace"] as const;
export type Mode = (typeof MODES)[number];

export interface RoomSettings {
  language: Language;
  difficulty: Difficulty;
  roundCount: number;
  roundTimeSec: number;
  modes: Mode[];
}

export const SETTINGS_LIMITS = {
  roundCount: { min: 3, max: 8 },
  roundTimeSec: { min: 30, max: 300 },
} as const;

export const DEFAULT_SETTINGS: RoomSettings = {
  language: "python",
  difficulty: "beginner",
  roundCount: 5,
  roundTimeSec: 90,
  modes: [...MODES],
};

export const NICKNAME_MAX_LENGTH = 20;
export const MAX_PLAYERS = 20;

export type RoomStatus = "lobby" | "playing" | "finished";

export interface Player {
  id: string;
  nickname: string;
  isHost: boolean;
  // False while the player's seat is held during a reconnect grace period.
  connected: boolean;
}

// ---- Game ----

export type GamePhase = "countdown" | "question" | "reveal" | "finished";

/** How the player answers; each mode module on the client renders one of these. */
export type AnswerInput =
  | { kind: "number" }
  /** Pick one; the answer is the chosen option's text. */
  | { kind: "choice"; options: string[] }
  /** Put every item in order; the answer is the items as an array. */
  | { kind: "order"; items: string[] };

/** A question as players see it: never includes the answer. */
export interface PublicQuestion {
  id: string;
  mode: Mode;
  title: string;
  prompt: string;
  code?: string;
  input: AnswerInput;
}

export interface RoundResult {
  playerId: string;
  /** Display form of what they answered, null if they didn't answer. */
  answer: string | null;
  correct: boolean;
  points: number;
  /** Time from question start to submission. */
  timeMs: number | null;
}

export interface RoundReveal {
  correctAnswer: string;
  explanation: string;
  results: RoundResult[];
}

export interface GameState {
  phase: GamePhase;
  /** 1-based; 0 during the opening countdown. */
  round: number;
  roundCount: number;
  /** Server clock (epoch ms) when the current phase ends; null when finished. */
  phaseEndsAt: number | null;
  /** Full length of the current phase, for progress bars. */
  phaseDurationMs: number | null;
  question: PublicQuestion | null;
  /** Players who have answered the current question (answers stay hidden). */
  answered: string[];
  /** Total score per player id. */
  scores: Record<string, number>;
  /** Set during "reveal", and kept for the last round when "finished". */
  reveal: RoundReveal | null;
}

export interface AnswerFeedback {
  correct: boolean;
  points: number;
}

// What every client in the room receives on each change.
export interface RoomState {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: Player[];
  game: GameState | null;
  /** Server clock when this state was sent, so clients can correct for clock skew. */
  serverTime: number;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

// Returned to a player when they enter a room. The token is secret to that
// player and lets them take their seat back after a refresh or dropped connection.
export interface Session {
  code: string;
  playerId: string;
  token: string;
}

export interface JoinedRoom {
  state: RoomState;
  session: Session;
}

export interface ClientToServerEvents {
  "room:create": (
    payload: { nickname: string; settings?: Partial<RoomSettings> },
    ack: (res: Result<JoinedRoom>) => void,
  ) => void;
  "room:join": (
    payload: { code: string; nickname: string },
    ack: (res: Result<JoinedRoom>) => void,
  ) => void;
  "room:resume": (
    payload: { code: string; token: string },
    ack: (res: Result<JoinedRoom>) => void,
  ) => void;
  "room:updateSettings": (
    payload: Partial<RoomSettings>,
    ack: (res: Result<RoomState>) => void,
  ) => void;
  "room:start": (ack: (res: Result<RoomState>) => void) => void;
  "room:leave": () => void;
  "game:answer": (
    payload: { round: number; answer: unknown },
    ack: (res: Result<AnswerFeedback>) => void,
  ) => void;
  /** Host only, after the match is finished. */
  "game:backToLobby": (ack: (res: Result<RoomState>) => void) => void;
}

export interface ServerToClientEvents {
  "room:state": (state: RoomState) => void;
  // The same session was resumed from another tab; this connection is closed.
  "session:replaced": () => void;
}
