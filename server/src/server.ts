import { createServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { Timing } from "./game.js";
import type { Judge, JudgeOutcome } from "./judge/types.js";
import type { QuestionDef } from "./questions/types.js";
import { RoomManager } from "./rooms.js";
import type {
  ClientToServerEvents,
  JoinedRoom,
  Result,
  ServerToClientEvents,
} from "../../shared/types.js";

interface SocketData {
  // Set once this connection has a seat in a room.
  playerId?: string | undefined;
  roomCode?: string | undefined;
}

type GameServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

export interface GameServerOptions {
  /** Allowed web origin(s) for the client. */
  clientOrigin: string | string[] | RegExp;
  /** How long a disconnected player's seat is held before they are removed. */
  reconnectGraceMs?: number;
  timing?: Timing;
  /** Overrides every room's round time (tests only). */
  roundMsOverride?: number;
  /** The question pool; defaults to the built-in bank. */
  questions?: QuestionDef[];
  /** Judges code submissions. Without one, code rounds are switched off. */
  judge?: Judge;
}

const NOT_SEATED = { ok: false, error: "You are not in a room" } as const;
/** Socket.IO room for everyone looking at the public room list. */
const PUBLIC_LIST = "public-rooms";
const ALREADY_SEATED = { ok: false, error: "You are already in a room" } as const;

export function createGameServer({
  clientOrigin,
  reconnectGraceMs = 30_000,
  timing,
  roundMsOverride,
  questions,
  judge,
}: GameServerOptions) {
  // Plain HTTP is only a health check for the host; everything else is Socket.IO.
  const httpServer = createServer((req, res) => {
    const healthy = req.url === "/healthz";
    res.writeHead(healthy ? 200 : 404, { "content-type": "text/plain" }).end(healthy ? "ok" : "not found");
  });
  // CORS headers only bind browsers on HTTP polling, and WebSocket connections
  // skip CORS entirely, so check the Origin header of every connection too.
  // No Origin header means it isn't a browser (tests, scripts): let it through.
  const originAllowed = (origin: string | undefined) =>
    origin === undefined ||
    (clientOrigin instanceof RegExp
      ? clientOrigin.test(origin)
      : (Array.isArray(clientOrigin) ? clientOrigin : [clientOrigin]).includes(origin));
  const io: GameServer = new Server(httpServer, {
    cors: { origin: clientOrigin },
    allowRequest: (req, cb) => cb(null, originAllowed(req.headers.origin)),
  });
  const rooms = new RoomManager({
    ...(timing && { timing }),
    ...(roundMsOverride !== undefined && { roundMsOverride }),
    ...(questions && { questions }),
    codeRounds: judge !== undefined,
  });

  // The live connection for each seated player, and pending removals for offline ones.
  const socketOf = new Map<string, GameSocket>();
  const graceTimers = new Map<string, NodeJS.Timeout>();
  // One timer per room for the current game phase (countdown, question, reveal).
  const phaseTimers = new Map<string, NodeJS.Timeout>();

  // Re-send the public list to watchers whenever it actually changes.
  let lastPublicList = "[]";
  function publishPublicList() {
    const list = rooms.listPublic();
    const json = JSON.stringify(list);
    if (json === lastPublicList) return;
    lastPublicList = json;
    io.to(PUBLIC_LIST).emit("rooms:public", list);
  }

  /** Sends the room's current state to everyone in it and re-arms its phase timer. */
  function publish(code: string) {
    publishPublicList();
    clearTimeout(phaseTimers.get(code));
    phaseTimers.delete(code);

    const state = rooms.getState(code);
    if (!state) return; // room is gone
    io.to(code).emit("room:state", state);

    const deadline = rooms.getDeadline(code);
    if (deadline !== null) {
      const timer = setTimeout(() => {
        phaseTimers.delete(code);
        if (rooms.tick(code)) publish(code);
      }, Math.max(deadline - Date.now(), 0));
      phaseTimers.set(code, timer);
    }
  }

  function ack<T>(cb: unknown, res: Result<T>) {
    if (typeof cb === "function") cb(res);
  }

  function seat(socket: GameSocket, { session }: JoinedRoom) {
    socket.data.playerId = session.playerId;
    socket.data.roomCode = session.code;
    socketOf.set(session.playerId, socket);
    socket.join(session.code);
    publish(session.code);
  }

  function unseat(socket: GameSocket) {
    const { playerId, roomCode } = socket.data;
    if (playerId && socketOf.get(playerId) === socket) socketOf.delete(playerId);
    if (roomCode) socket.leave(roomCode);
    socket.data.playerId = undefined;
    socket.data.roomCode = undefined;
  }

  function removePlayer(playerId: string) {
    clearTimeout(graceTimers.get(playerId));
    graceTimers.delete(playerId);
    const left = rooms.leave(playerId);
    if (left) publish(left.code);
  }

  io.on("connection", (socket: GameSocket) => {
    socket.emit("server:info", { codeRounds: judge !== undefined });

    socket.on("room:create", (payload, cb) => {
      const res = socket.data.playerId
        ? ALREADY_SEATED
        : rooms.createRoom(payload?.nickname, payload?.settings);
      if (res.ok) seat(socket, res.data);
      ack(cb, res);
    });

    socket.on("room:join", (payload, cb) => {
      const res = socket.data.playerId
        ? ALREADY_SEATED
        : rooms.joinRoom(payload?.code, payload?.nickname);
      if (res.ok) seat(socket, res.data);
      ack(cb, res);
    });

    socket.on("room:resume", (payload, cb) => {
      const res = socket.data.playerId
        ? ALREADY_SEATED
        : rooms.resume(payload?.code, payload?.token);
      if (res.ok) {
        const { playerId } = res.data.session;
        clearTimeout(graceTimers.get(playerId));
        graceTimers.delete(playerId);

        // Same session open elsewhere (duplicated tab, or the old connection of a
        // refreshed page not yet closed): the newest connection wins.
        const previous = socketOf.get(playerId);
        if (previous && previous !== socket) {
          unseat(previous);
          previous.emit("session:replaced");
          previous.disconnect(true);
        }
        seat(socket, res.data);
      }
      ack(cb, res);
    });

    socket.on("room:updateSettings", (patch, cb) => {
      const { playerId, roomCode } = socket.data;
      const res = playerId ? rooms.updateSettings(playerId, patch) : NOT_SEATED;
      if (res.ok) publish(roomCode!);
      ack(cb, res);
    });

    socket.on("room:start", (cb) => {
      const { playerId, roomCode } = socket.data;
      const res = playerId ? rooms.startGame(playerId) : NOT_SEATED;
      if (res.ok) publish(roomCode!);
      ack(cb, res);
    });

    socket.on("game:answer", (payload, cb) => {
      const { playerId, roomCode } = socket.data;
      const res = playerId ? rooms.submitAnswer(playerId, payload?.round, payload?.answer) : NOT_SEATED;
      // Answer the submitter first, then update everyone's scoreboard.
      ack(cb, res);
      if (res.ok) publish(roomCode!);
    });

    socket.on("game:submitCode", (payload, cb) => {
      const { playerId } = socket.data;
      const res = playerId && judge ? rooms.submitCode(playerId, payload?.round, payload?.code) : NOT_SEATED;
      if (!res.ok) return ack(cb, res);

      const { attempt, request, roomCode } = res.data;
      const round = payload.round;
      ack(cb, { ok: true, data: { attempt } });
      publish(roomCode); // everyone sees "judging…"

      judge!(request)
        .catch((e: unknown): JudgeOutcome => {
          console.error("Judge failed:", e);
          return { status: "error", passed: 0, total: request.tests.length, tests: [], compileError: "The judge couldn't run your code. Try again." };
        })
        .then((outcome) => {
          const feedback = rooms.applyJudgement(playerId!, round, attempt, outcome);
          if (!feedback) return;
          socketOf.get(playerId!)?.emit("game:codeResult", feedback);
          publish(roomCode);
        });
    });

    socket.on("game:backToLobby", (cb) => {
      const { playerId, roomCode } = socket.data;
      const res = playerId ? rooms.backToLobby(playerId) : NOT_SEATED;
      if (res.ok) publish(roomCode!);
      ack(cb, res);
    });

    socket.on("rooms:watch", (cb) => {
      socket.join(PUBLIC_LIST);
      if (typeof cb === "function") cb(rooms.listPublic());
    });

    socket.on("rooms:unwatch", () => {
      socket.leave(PUBLIC_LIST);
    });

    socket.on("room:leave", () => {
      const { playerId } = socket.data;
      if (!playerId) return;
      unseat(socket);
      removePlayer(playerId);
    });

    socket.on("disconnect", () => {
      const { playerId, roomCode } = socket.data;
      // Not seated, or this connection was already replaced by a newer one.
      if (!playerId || socketOf.get(playerId) !== socket) return;
      unseat(socket);

      if (rooms.markDisconnected(playerId)) publish(roomCode!);
      graceTimers.set(
        playerId,
        setTimeout(() => {
          graceTimers.delete(playerId);
          if (!rooms.isConnected(playerId)) removePlayer(playerId);
        }, reconnectGraceMs),
      );
    });
  });

  httpServer.on("close", () => {
    graceTimers.forEach(clearTimeout);
    phaseTimers.forEach(clearTimeout);
  });

  return { httpServer, io };
}
