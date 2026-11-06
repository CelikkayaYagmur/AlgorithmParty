// Types shared between server and client.
// Kept dependency-free so they can later move to a shared package.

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
}

// What every client in the room receives on each change.
export interface RoomState {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: Player[];
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export interface ClientToServerEvents {
  "room:create": (
    payload: { nickname: string; settings?: Partial<RoomSettings> },
    ack: (res: Result<RoomState>) => void,
  ) => void;
  "room:join": (
    payload: { code: string; nickname: string },
    ack: (res: Result<RoomState>) => void,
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
}
