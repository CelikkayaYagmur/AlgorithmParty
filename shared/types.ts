// Types shared between server and client (imported by both).
// Dependency-free on purpose.

export const LANGUAGES = ["python", "cpp"] as const;
export type Language = (typeof LANGUAGES)[number];

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const NO_CODE_MODES = [
  "output_prediction",
  "numeric_puzzle",
  "algorithm_trace",
  "robot_maze",
  "swap_sort",
  "logic_puzzle",
] as const;
/** Rounds where players write code that runs against test cases. */
export const CODE_MODES = ["classic_race", "reverse_engineering"] as const;
export const MODES = [...NO_CODE_MODES, ...CODE_MODES] as const;
export type Mode = (typeof MODES)[number];
export type CodeMode = (typeof CODE_MODES)[number];

export const isCodeMode = (mode: Mode): mode is CodeMode =>
  (CODE_MODES as readonly string[]).includes(mode);

export const VISIBILITIES = ["private", "public"] as const;
/** "public" rooms are listed on the main page for anyone to join. */
export type Visibility = (typeof VISIBILITIES)[number];

export interface RoomSettings {
  visibility: Visibility;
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
  visibility: "private",
  language: "python",
  difficulty: "beginner",
  roundCount: 5,
  roundTimeSec: 90,
  // Code rounds are opt-in so mixed groups can play without writing code.
  modes: [...NO_CODE_MODES],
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
  | { kind: "order"; items: string[] }
  /** Program a robot through a grid. Rows use "." floor, "#" wall, "S" start, "G" goal. */
  | { kind: "maze"; grid: string[] }
  /** Sort the cards by swapping neighbours; the answer is the swapped positions in order. */
  | { kind: "swaps"; cards: number[] }
  /** Write a program that reads stdin and prints the answer; judged against test cases. */
  | { kind: "code"; language: Language; starter: string; examples: CodeExample[] };

/** One Robot Maze command: move `times` squares (1–9) in a direction. */
export interface MazeCommand {
  dir: "U" | "D" | "L" | "R";
  times: number;
}

export interface CodeExample {
  input: string;
  expected: string;
}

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
  /** For code rounds, a reference solution in the room's language. */
  correctAnswer: string;
  explanation: string;
  results: RoundResult[];
  /** Code rounds: the fastest passing solution, for everyone to look at. */
  winningCode?: { playerId: string; code: string };
}

/** One round on the final screen: the question, its answer and everyone's answers. */
export interface RecapRound extends RoundReveal {
  round: number;
  question: PublicQuestion;
}

/** What others see of a player's code round, without their code. */
export interface CodeProgress {
  attempts: number;
  /** Best attempt so far. */
  passed: number;
  total: number;
  solved: boolean;
  judging: boolean;
}

export interface TestFeedback {
  hidden: boolean;
  passed: boolean;
  timedOut: boolean;
  /** Only for visible tests: */
  input?: string;
  expected?: string;
  actual?: string;
  /** Runtime error output, trimmed. */
  error?: string;
}

/** Sent only to the player who submitted. */
export interface JudgeFeedback {
  round: number;
  attempt: number;
  status: "passed" | "failed" | "compile_error" | "error";
  passed: number;
  total: number;
  tests: TestFeedback[];
  compileError?: string;
  /** Points earned by this attempt (non-zero only for the first passing one). */
  points: number;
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
  /**
   * During "reveal" (the "Round over" screen): what each player earned this
   * round. Answers stay secret until the match is over.
   */
  roundPoints: Record<string, number> | null;
  /** When "finished": every round with its correct answer, explanation and everyone's answers. */
  recap: RecapRound[] | null;
  /** Code rounds only: everyone's test progress. */
  progress: Record<string, CodeProgress> | null;
}

/** Whether an answer was right stays secret until the round ends. */
export interface AnswerFeedback {
  locked: true;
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

/** A public room as listed on the main page. */
export interface PublicRoom {
  code: string;
  /** "lobby" rooms can be joined; the others are shown as in progress. */
  status: RoomStatus;
  /** While playing: the current round (0 during the countdown) of `roundCount`. */
  round: number;
  hostNickname: string;
  playerCount: number;
  maxPlayers: number;
  language: Language;
  difficulty: Difficulty;
  roundCount: number;
  modes: Mode[];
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
  /** Start receiving the public room list ("rooms:public"); the ack has the current list. */
  "rooms:watch": (ack: (rooms: PublicRoom[]) => void) => void;
  "rooms:unwatch": () => void;
  "game:answer": (
    payload: { round: number; answer: unknown },
    ack: (res: Result<AnswerFeedback>) => void,
  ) => void;
  "game:submitCode": (
    payload: { round: number; code: string },
    ack: (res: Result<{ attempt: number }>) => void,
  ) => void;
  /** Host only, after the match is finished. */
  "game:backToLobby": (ack: (res: Result<RoomState>) => void) => void;
}

/** What this server offers; sent once on every connection. */
export interface ServerInfo {
  /** False when no judge is running: Classic Race and Reverse Engineering are hidden. */
  codeRounds: boolean;
}

export interface ServerToClientEvents {
  "server:info": (info: ServerInfo) => void;
  "room:state": (state: RoomState) => void;
  /** The public room list changed (sent to sockets that called "rooms:watch"). */
  "rooms:public": (rooms: PublicRoom[]) => void;
  // The same session was resumed from another tab; this connection is closed.
  "session:replaced": () => void;
  /** Result of this player's code submission. */
  "game:codeResult": (feedback: JudgeFeedback) => void;
}
