import {
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  LANGUAGES,
  MAX_PLAYERS,
  MODES,
  NICKNAME_MAX_LENGTH,
  SETTINGS_LIMITS,
  type Player,
  type Result,
  type RoomSettings,
  type RoomState,
  type RoomStatus,
} from "../../shared/types.js";

// In-memory room store. Pure logic, no sockets, so it is easy to test.
// Later this state moves to Redis (see design doc).

interface Room {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  hostId: string;
  // Insertion order = join order; used to pick the next host.
  players: Map<string, { id: string; nickname: string }>;
}

// No 0/O, 1/I/L so codes are easy to read aloud.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

const ok = <T>(data: T): Result<T> => ({ ok: true, data });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

export class RoomManager {
  private rooms = new Map<string, Room>();
  private roomOfPlayer = new Map<string, string>();

  createRoom(
    playerId: string,
    nickname: unknown,
    settings: unknown = {},
  ): Result<RoomState> {
    if (this.roomOfPlayer.has(playerId)) return fail("You are already in a room");

    const name = validateNickname(nickname);
    if (!name.ok) return name;

    const merged = mergeSettings(DEFAULT_SETTINGS, settings);
    if (!merged.ok) return merged;

    const code = this.generateCode();
    const room: Room = {
      code,
      status: "lobby",
      settings: merged.data,
      hostId: playerId,
      players: new Map([[playerId, { id: playerId, nickname: name.data }]]),
    };
    this.rooms.set(code, room);
    this.roomOfPlayer.set(playerId, code);
    return ok(toState(room));
  }

  joinRoom(playerId: string, code: unknown, nickname: unknown): Result<RoomState> {
    if (this.roomOfPlayer.has(playerId)) return fail("You are already in a room");
    if (typeof code !== "string") return fail("Invalid room code");

    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return fail("Room not found");
    if (room.status !== "lobby") return fail("Game already started");
    if (room.players.size >= MAX_PLAYERS) return fail("Room is full");

    const name = validateNickname(nickname);
    if (!name.ok) return name;
    const taken = [...room.players.values()].some(
      (p) => p.nickname.toLowerCase() === name.data.toLowerCase(),
    );
    if (taken) return fail("Nickname already taken in this room");

    room.players.set(playerId, { id: playerId, nickname: name.data });
    this.roomOfPlayer.set(playerId, room.code);
    return ok(toState(room));
  }

  updateSettings(playerId: string, patch: unknown): Result<RoomState> {
    const room = this.getRoomOf(playerId);
    if (!room) return fail("You are not in a room");
    if (room.hostId !== playerId) return fail("Only the host can change settings");
    if (room.status !== "lobby") return fail("Settings are locked once the game starts");

    const merged = mergeSettings(room.settings, patch);
    if (!merged.ok) return merged;
    room.settings = merged.data;
    return ok(toState(room));
  }

  startGame(playerId: string): Result<RoomState> {
    const room = this.getRoomOf(playerId);
    if (!room) return fail("You are not in a room");
    if (room.hostId !== playerId) return fail("Only the host can start the game");
    if (room.status !== "lobby") return fail("Game already started");

    room.status = "playing";
    return ok(toState(room));
  }

  /** Removes the player. Returns the room's new state, or null if the room is now gone. */
  leave(playerId: string): { code: string; state: RoomState | null } | null {
    const room = this.getRoomOf(playerId);
    if (!room) return null;

    room.players.delete(playerId);
    this.roomOfPlayer.delete(playerId);

    if (room.players.size === 0) {
      this.rooms.delete(room.code);
      return { code: room.code, state: null };
    }
    if (room.hostId === playerId) {
      // Next player in join order becomes host.
      room.hostId = room.players.keys().next().value!;
    }
    return { code: room.code, state: toState(room) };
  }

  getRoomCodeOf(playerId: string): string | undefined {
    return this.roomOfPlayer.get(playerId);
  }

  private getRoomOf(playerId: string): Room | undefined {
    const code = this.roomOfPlayer.get(playerId);
    return code ? this.rooms.get(code) : undefined;
  }

  private generateCode(): string {
    for (;;) {
      let code = "";
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
  }
}

function toState(room: Room): RoomState {
  const players: Player[] = [...room.players.values()].map((p) => ({
    ...p,
    isHost: p.id === room.hostId,
  }));
  return { code: room.code, status: room.status, settings: { ...room.settings }, players };
}

function validateNickname(raw: unknown): Result<string> {
  if (typeof raw !== "string") return fail("Nickname is required");
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length === 0) return fail("Nickname is required");
  if (name.length > NICKNAME_MAX_LENGTH) {
    return fail(`Nickname must be at most ${NICKNAME_MAX_LENGTH} characters`);
  }
  return ok(name);
}

// Client input is untrusted: check every field that was sent.
function mergeSettings(base: RoomSettings, raw: unknown): Result<RoomSettings> {
  if (raw === undefined) return ok({ ...base });
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return fail("Invalid settings");
  }
  const patch = raw as Record<string, unknown>;
  const next: RoomSettings = { ...base, modes: [...base.modes] };

  if ("language" in patch) {
    if (!isOneOf(LANGUAGES, patch.language)) return fail("Invalid language");
    next.language = patch.language;
  }
  if ("difficulty" in patch) {
    if (!isOneOf(DIFFICULTIES, patch.difficulty)) return fail("Invalid difficulty");
    next.difficulty = patch.difficulty;
  }
  if ("roundCount" in patch) {
    const { min, max } = SETTINGS_LIMITS.roundCount;
    if (!isIntInRange(patch.roundCount, min, max)) {
      return fail(`Round count must be between ${min} and ${max}`);
    }
    next.roundCount = patch.roundCount;
  }
  if ("roundTimeSec" in patch) {
    const { min, max } = SETTINGS_LIMITS.roundTimeSec;
    if (!isIntInRange(patch.roundTimeSec, min, max)) {
      return fail(`Round time must be between ${min} and ${max} seconds`);
    }
    next.roundTimeSec = patch.roundTimeSec;
  }
  if ("modes" in patch) {
    const modes = patch.modes;
    if (!Array.isArray(modes) || modes.length === 0 || !modes.every((m) => isOneOf(MODES, m))) {
      return fail("Pick at least one valid mode");
    }
    next.modes = [...new Set(modes)];
  }
  return ok(next);
}

function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}
