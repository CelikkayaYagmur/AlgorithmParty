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

// What every client in the room receives on each change.
export interface RoomState {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: Player[];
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
}

export interface ServerToClientEvents {
  "room:state": (state: RoomState) => void;
  // The same session was resumed from another tab; this connection is closed.
  "session:replaced": () => void;
}
