import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import {
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  LANGUAGES,
  MAX_PLAYERS,
  MODES,
  NICKNAME_MAX_LENGTH,
  SETTINGS_LIMITS,
  VISIBILITIES,
  isCodeMode,
  type AnswerFeedback,
  type JudgeFeedback,
  type JoinedRoom,
  type PublicRoom,
  type Player,
  type Result,
  type RoomSettings,
  type RoomState,
  type RoomStatus,
} from "../../shared/types.js";
import { DEFAULT_TIMING, Match, type Timing } from "./game.js";
import type { JudgeOutcome, JudgeRequest } from "./judge/types.js";
import { QUESTION_BANK } from "./questions/bank.js";
import { pickQuestions } from "./questions/index.js";
import type { QuestionDef } from "./questions/types.js";

// In-memory room store. Pure logic, no sockets, so it is easy to test.
// Later this state moves to Redis (see design doc).

interface Room {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  hostId: string;
  // Insertion order = join order; used to pick the next host.
  players: Map<string, RoomPlayer>;
  game: Match | null;
  createdAt: number;
}

interface RoomPlayer {
  id: string;
  nickname: string;
  token: string;
  connected: boolean;
}

// No 0/O, 1/I/L so codes are easy to read aloud.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

const ok = <T>(data: T): Result<T> => ({ ok: true, data });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

export interface RoomManagerOptions {
  now?: () => number;
  timing?: Timing;
  /** Overrides the room's round time (tests only). */
  roundMsOverride?: number;
  /** The question pool; defaults to the built-in bank. */
  questions?: QuestionDef[];
  /** Code rounds need a judge (queue + worker); without one they're never picked. */
  codeRounds?: boolean;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private roomOfPlayer = new Map<string, string>();
  private readonly now: () => number;
  private readonly timing: Timing;
  private readonly roundMsOverride: number | undefined;
  private readonly questions: QuestionDef[];
  private readonly codeRounds: boolean;

  constructor(opts: RoomManagerOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.timing = opts.timing ?? DEFAULT_TIMING;
    this.roundMsOverride = opts.roundMsOverride;
    this.questions = opts.questions ?? QUESTION_BANK;
    this.codeRounds = opts.codeRounds ?? false;
  }

  createRoom(nickname: unknown, settings: unknown = {}): Result<JoinedRoom> {
    const name = validateNickname(nickname);
    if (!name.ok) return name;

    const merged = mergeSettings(DEFAULT_SETTINGS, settings);
    if (!merged.ok) return merged;

    const player = newPlayer(name.data);
    const room: Room = {
      code: this.generateCode(),
      status: "lobby",
      settings: merged.data,
      hostId: player.id,
      players: new Map([[player.id, player]]),
      game: null,
      createdAt: this.now(),
    };
    this.rooms.set(room.code, room);
    this.roomOfPlayer.set(player.id, room.code);
    return ok({ state: this.state(room), session: session(room, player) });
  }

  joinRoom(code: unknown, nickname: unknown): Result<JoinedRoom> {
    const room = this.findRoom(code);
    if (!room) return fail("Room not found");
    if (room.status !== "lobby") return fail("Game already started");
    if (room.players.size >= MAX_PLAYERS) return fail("Room is full");

    const name = validateNickname(nickname);
    if (!name.ok) return name;
    const taken = [...room.players.values()].some(
      (p) => p.nickname.toLowerCase() === name.data.toLowerCase(),
    );
    if (taken) return fail("Nickname already taken in this room");

    const player = newPlayer(name.data);
    room.players.set(player.id, player);
    this.roomOfPlayer.set(player.id, room.code);
    return ok({ state: this.state(room), session: session(room, player) });
  }

  /** Takes a seat back with the session token. Works in any room status. */
  resume(code: unknown, token: unknown): Result<JoinedRoom> {
    const room = this.findRoom(code);
    if (!room || typeof token !== "string") return fail("Session expired");
    const player = [...room.players.values()].find((p) => tokensMatch(p.token, token));
    if (!player) return fail("Session expired");

    player.connected = true;
    return ok({ state: this.state(room), session: session(room, player) });
  }

  /** Keeps the seat but marks the player offline. Returns the new state to broadcast. */
  markDisconnected(playerId: string): RoomState | null {
    const room = this.getRoomOf(playerId);
    const player = room?.players.get(playerId);
    if (!room || !player) return null;
    player.connected = false;
    this.endRoundIfEveryoneAnswered(room);
    return this.state(room);
  }

  isConnected(playerId: string): boolean {
    return this.getRoomOf(playerId)?.players.get(playerId)?.connected ?? false;
  }

  updateSettings(playerId: string, patch: unknown): Result<RoomState> {
    const room = this.getRoomOf(playerId);
    if (!room) return fail("You are not in a room");
    if (room.hostId !== playerId) return fail("Only the host can change settings");
    if (room.status !== "lobby") return fail("Settings are locked once the game starts");

    const merged = mergeSettings(room.settings, patch);
    if (!merged.ok) return merged;
    room.settings = merged.data;
    return ok(this.state(room));
  }

  startGame(playerId: string): Result<RoomState> {
    const room = this.getRoomOf(playerId);
    if (!room) return fail("You are not in a room");
    if (room.hostId !== playerId) return fail("Only the host can start the game");
    if (room.status !== "lobby") return fail("Game already started");

    const { language, difficulty, roundCount, roundTimeSec } = room.settings;
    const modes = room.settings.modes.filter((m) => this.codeRounds || !isCodeMode(m));
    if (modes.length === 0) {
      return fail("Code rounds aren't available: the judge isn't running on this server.");
    }
    const questions = pickQuestions(
      { language, difficulty, modes, count: roundCount },
      Math.random,
      this.questions,
    );
    if (questions.length === 0) {
      return fail("No questions for these settings yet. Try another difficulty or mode.");
    }
    const roundMs = this.roundMsOverride ?? roundTimeSec * 1000;
    room.game = new Match(questions, roundMs, this.timing, this.now());
    room.status = "playing";
    return ok(this.state(room));
  }

  submitAnswer(playerId: string, round: unknown, answer: unknown): Result<AnswerFeedback> {
    const room = this.getRoomOf(playerId);
    if (!room?.game) return fail("No game in progress");
    const res = room.game.submit(playerId, round, answer, this.now());
    if (res.ok) this.endRoundIfEveryoneAnswered(room);
    return res;
  }

  submitCode(
    playerId: string,
    round: unknown,
    code: unknown,
  ): Result<{ attempt: number; request: JudgeRequest; roomCode: string }> {
    const room = this.getRoomOf(playerId);
    if (!room?.game) return fail("No game in progress");
    const res = room.game.submitCode(playerId, round, code, this.now());
    return res.ok ? ok({ ...res.data, roomCode: room.code }) : res;
  }

  /** Applies a finished judgement; null if it no longer applies (round over, player gone). */
  applyJudgement(playerId: string, round: number, attempt: number, outcome: JudgeOutcome): JudgeFeedback | null {
    const room = this.getRoomOf(playerId);
    if (!room?.game) return null;
    const feedback = room.game.applyJudgement(playerId, round, attempt, outcome);
    if (feedback) this.endRoundIfEveryoneAnswered(room);
    return feedback;
  }

  /** Called when a phase deadline passes. Returns true if the room changed. */
  tick(code: string): boolean {
    const room = this.rooms.get(code);
    const deadline = room?.game?.deadline;
    // Ignore stale timers: the phase may have already ended early.
    if (!room?.game || deadline == null || this.now() < deadline) return false;
    this.advance(room);
    return true;
  }

  /** Host only: after a finished match, go back to the lobby for another one. */
  backToLobby(playerId: string): Result<RoomState> {
    const room = this.getRoomOf(playerId);
    if (!room) return fail("You are not in a room");
    if (room.hostId !== playerId) return fail("Only the host can do that");
    if (room.status !== "finished") return fail("The match isn't over yet");
    room.status = "lobby";
    room.game = null;
    return ok(this.state(room));
  }

  /**
   * Public rooms with someone still connected (not just seats held for players
   * who dropped). Joinable rooms (lobby, not full) first, then games in
   * progress; newest first within each.
   */
  listPublic(): PublicRoom[] {
    const joinable = (r: Room) => r.status === "lobby" && r.players.size < MAX_PLAYERS;
    return [...this.rooms.values()]
      .filter((r) => r.settings.visibility === "public" && [...r.players.values()].some((p) => p.connected))
      .filter((r) => r.status !== "lobby" || r.players.size < MAX_PLAYERS)
      .sort((a, b) => Number(joinable(b)) - Number(joinable(a)) || b.createdAt - a.createdAt)
      .map((r) => ({
        code: r.code,
        status: r.status,
        round: r.game?.toState([]).round ?? 0,
        hostNickname: r.players.get(r.hostId)?.nickname ?? "?",
        playerCount: r.players.size,
        maxPlayers: MAX_PLAYERS,
        language: r.settings.language,
        difficulty: r.settings.difficulty,
        roundCount: r.game?.toState([]).roundCount ?? r.settings.roundCount,
        modes: [...r.settings.modes],
      }));
  }

  getState(code: string): RoomState | null {
    const room = this.rooms.get(code);
    return room ? this.state(room) : null;
  }

  /** When the room's current phase ends (server clock), if a timer is needed. */
  getDeadline(code: string): number | null {
    return this.rooms.get(code)?.game?.deadline ?? null;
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
      // Earliest-joined player who is online; anyone if all are offline.
      const players = [...room.players.values()];
      room.hostId = (players.find((p) => p.connected) ?? players[0]!).id;
    }
    this.endRoundIfEveryoneAnswered(room);
    return { code: room.code, state: this.state(room) };
  }

  private advance(room: Room) {
    room.game!.advance(this.now());
    if (room.game!.isFinished) room.status = "finished";
  }

  private endRoundIfEveryoneAnswered(room: Room) {
    const connected = [...room.players.values()].filter((p) => p.connected).map((p) => p.id);
    if (room.game?.everyoneAnswered(connected)) this.advance(room);
  }

  // Never includes tokens: this goes to every player in the room.
  private state(room: Room): RoomState {
    const players: Player[] = [...room.players.values()].map((p) => ({
      id: p.id,
      nickname: p.nickname,
      isHost: p.id === room.hostId,
      connected: p.connected,
    }));
    return {
      code: room.code,
      status: room.status,
      settings: { ...room.settings },
      players,
      game: room.game?.toState([...room.players.keys()]) ?? null,
      serverTime: this.now(),
    };
  }

  private findRoom(code: unknown): Room | undefined {
    return typeof code === "string" ? this.rooms.get(code.trim().toUpperCase()) : undefined;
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

function newPlayer(nickname: string): RoomPlayer {
  return { id: randomUUID(), nickname, token: randomBytes(24).toString("base64url"), connected: true };
}

function tokensMatch(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function session(room: Room, player: RoomPlayer) {
  return { code: room.code, playerId: player.id, token: player.token };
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

  if ("visibility" in patch) {
    if (!isOneOf(VISIBILITIES, patch.visibility)) return fail("Invalid visibility");
    next.visibility = patch.visibility;
  }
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
